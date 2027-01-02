// Breakwater's optional two-player relay. The host browser owns simulation state.
// Start with node server.cjs. For a trusted LAN, set HOST to the PC's LAN address.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes, randomInt } = require('node:crypto')

const files = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/cqb.html', 'text/html; charset=utf-8'],
  ['/cqb/style.css', 'text/css; charset=utf-8'],
  ['/interface.css', 'text/css; charset=utf-8'],
  ['/squad.css', 'text/css; charset=utf-8'],
  ['/operations.css', 'text/css; charset=utf-8'],
  ['/display.woff2', 'font/woff2'],
  ['/THREE-LICENSE.txt', 'text/plain; charset=utf-8'],
  ['/Barlow-LICENSE.txt', 'text/plain; charset=utf-8'],
  ...[
    'three.min',
    'world',
    'aircraft',
    'game',
    'tracers',
    'gunner',
    'rescue',
    'marksman',
    'airlift',
    'isles',
    'fleet',
    'atmosphere',
    'multiplayer',
    'interface',
    'lobby',
    'operations',
    'field-map',
    'pathfinder',
    'pier',
    'supplies',
    'impacts',
    'infantry',
    'hands',
    'carrier-deck',
    'carrier',
    'story',
    'field-senses',
    'ground',
    'submarine',
    'air-director',
    // Close quarters
    'cqb/start',
    'cqb/peerjs.min',
    'cqb/textures',
    'cqb/voices',
    'cqb/util',
    'cqb/weapons',
    'cqb/actions',
    'cqb/wounds',
    'cqb/hitbox',
    'cqb/net',
    'cqb/audio',
    'cqb/goodboy',
    'cqb/places',
    'cqb/props',
    'cqb/map',
    'cqb/models',
    'cqb/sidearm',
    'cqb/people',
    'cqb/bots',
    'cqb/team',
    'cqb/range',
    'cqb/condition',
    'cqb/player',
    'cqb/ui',
    'cqb/post',
    'cqb/main',
  ].map((name) => ['/' + name + '.js', 'text/javascript; charset=utf-8']),
])
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const maxBody = 32 * 1024
const lifetime = 20_000

function reject(status, message) {
  throw Object.assign(new Error(message), { status })
}
function checkSnapshot(data) {
  let budget = 4096
  function check(value, depth) {
    if (depth > 10 || --budget < 0) reject(400, 'Snapshot too complex')
    if (value === null || typeof value === 'boolean') return
    if (typeof value === 'number' && Math.abs(value) <= 1e9) return
    if (typeof value === 'string' && value.length <= 256) return
    if (typeof value !== 'object') reject(400, 'Invalid snapshot value')
    for (const key of Object.keys(value)) {
      if (key.length > 64 || ['__proto__', 'prototype', 'constructor'].includes(key))
        reject(400, 'Invalid snapshot field')
      check(value[key], depth + 1)
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) reject(400, 'Expected snapshot object')
  check(data, 0)
}
function player(now) {
  return { token: randomBytes(24).toString('hex'), last: now, data: null }
}
function createServer() {
  const rooms = new Map()
  const traffic = new Map()
  function expire(now) {
    for (const [code, room] of rooms) {
      if (now - room.host.last >= lifetime) rooms.delete(code)
      else if (room.guest && now - room.guest.last >= lifetime) room.guest = null
    }
    for (const [ip, row] of traffic) {
      if (now - row.start >= 1000) traffic.delete(ip)
    }
  }
  function relay(action, body) {
    const now = performance.now()
    expire(now)
    if (!body || typeof body !== 'object' || Array.isArray(body)) reject(400, 'Expected JSON object')
    if (action === '/api/create') {
      if (rooms.size >= 128) reject(503, 'Room limit reached')
      let code
      do {
        code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
      } while (rooms.has(code))
      const host = player(now)
      rooms.set(code, { host, guest: null, generation: 0 })
      return { code, token: host.token, role: 'host' }
    }
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
    const room = rooms.get(code)
    if (!room) reject(404, 'Room closed or code not found')
    if (action === '/api/join') {
      if (room.guest) reject(409, 'Room is full')
      room.guest = player(now)
      room.generation++
      return { code, token: room.guest.token, role: 'guest' }
    }
    const host = body.token === room.host.token
    const self = host ? room.host : room.guest
    if (!self || body.token !== self.token) reject(403, 'Session expired')
    if (action === '/api/leave') {
      if (host) rooms.delete(code)
      else room.guest = null
      return { ok: true }
    }
    checkSnapshot(body.data)
    self.last = now
    self.data = body.data
    const peer = host ? room.guest : room.host
    return {
      connected: !!peer,
      peer: peer?.data ?? null,
      age: peer ? Math.floor(now - peer.last) : null,
      generation: room.generation,
    }
  }
  const server = http.createServer({ requestTimeout: 10_000, headersTimeout: 5000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Frame-Options', 'DENY')
    function json(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    const route = req.url.split('?')[0]
    if (req.method === 'GET' || req.method === 'HEAD') {
      const name = route === '/' ? '/index.html' : route
      if (!files.has(name)) return json(404, { error: 'Not found' })
      fs.readFile(path.join(__dirname, name.slice(1)), (err, contents) => {
        if (err) return json(404, { error: 'Not found' })
        res.writeHead(200, { 'Content-Type': files.get(name), 'Content-Length': contents.length })
        res.end(req.method === 'HEAD' ? undefined : contents)
      })
      return
    }
    if (
      req.method !== 'POST' ||
      !['/api/create', '/api/join', '/api/leave', '/api/sync'].includes(route)
    )
      return json(404, { error: 'Not found' })
    const origin = req.headers.origin
    if (origin && origin !== 'http://' + req.headers.host && origin !== 'https://' + req.headers.host)
      return json(403, { error: 'Use the game server address' })
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return json(415, { error: 'Expected application/json' })
    const ip = req.socket.remoteAddress
    const now = performance.now()
    let row = traffic.get(ip)
    if (!row || now - row.start >= 1000) {
      row = { start: now, count: 0 }
      traffic.set(ip, row)
    }
    if (++row.count > 120) return json(429, { error: 'Too many updates' })
    const chunks = []
    let bytes = 0
    req.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes <= maxBody) chunks.push(chunk)
      else if (!res.writableEnded) {
        res.setHeader('Connection', 'close')
        json(413, { error: 'Snapshot too large' })
      }
    })
    req.on('end', () => {
      if (res.writableEnded) return
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        json(200, relay(route, body))
      } catch (err) {
        json(err.status || 400, { error: err.status ? err.message : 'Invalid JSON' })
      }
    })
  })
  server.maxConnections = 256
  const timer = setInterval(() => expire(performance.now()), 5000)
  timer.unref()
  server.once('close', () => clearInterval(timer))
  return server
}

module.exports = { createServer }
if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1'
  const server = createServer()
  server.on('error', (err) => {
    console.error('Breakwater could not start:', err.message)
    process.exitCode = 1
  })
  server.listen(Number(process.env.PORT || 8080), host, () => {
    const port = server.address().port
    console.log(
      'Breakwater listening at http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port,
    )
    if (host === '0.0.0.0') {
      for (const nic of Object.values(require('node:os').networkInterfaces()).flat()) {
        if (nic.family === 'IPv4' && !nic.internal)
          console.log('LAN: http://' + nic.address + ':' + port)
      }
    }
  })
}
