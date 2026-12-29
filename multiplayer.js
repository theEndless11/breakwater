// Two-pilot play. Both browsers own their flight controls. Only the room leader
// resolves hits, waves, hull damage and the convoy. The relay stores the latest
// snapshot, so fire events are sequenced and repeated to cover missed polls.
const coop = (() => {
  const peer = heli.clone()
  const peerBody = peer.children[heli.children.indexOf(body)]
  const blades = peerBody.children[body.children.indexOf(rotor)]
  const tailBlades = peerBody.children[body.children.indexOf(tail)]
  peer.children.filter((child) => child !== peerBody).forEach((child) => peer.remove(child))
  scene.add(peer)
  peer.visible = false
  const goal = V()
  let room = null,
    epoch = 0,
    generation = 0,
    round = 0,
    timer,
    lastOK = 0
  let remote = null,
    world = null,
    final = null,
    shots = [],
    shotId = 0,
    received = 0,
    lastHit = -1
  let pingId = 0,
    remotePing = 0,
    outgoing = null,
    expires = 0,
    lastPilotAt = 0
  const api = {
    role: '',
    code: '',
    phase: 'offline',
    connected: false,
    mission: 0,
    error: '',
    latency: 0,
    peer,
    mark: null,
    get active() {
      return api.phase === 'playing'
    },
    get guest() {
      return api.active && api.role === 'guest'
    },
    get jamming() {
      return api.active && peer.visible && remote?.jam === true
    },
    get servicing() {
      if (!api.active || !peer.visible || !remote || !number(remote.speed) || remote.speed >= 14)
        return false
      const [x, y, z] = remote.pos
      return y <= 58 && Math.hypot(x - pads[2].p.x, z - pads[2].p.z) < 56
    },
    create: (mission = 0) => enter('create', {}, mission),
    join: (code) => enter('join', { code: String(code).trim().toUpperCase() }, 0),
    start,
    leave,
    frame,
    shot,
    end,
    ping,
  }

  const number = (n) => Number.isFinite(n)
  const vector = (a, length) => Array.isArray(a) && a.length === length && a.every(number)
  const validPoint = (p) =>
    vector(p, 3) && Math.abs(p[0]) <= 380 && p[1] >= 0 && p[1] <= 190 && Math.abs(p[2]) <= 940
  const validPilot = (p) => validPoint(p?.pos) && number(p.yaw) && number(p.roll) && number(p.pitch)
  const validDrone = (d) =>
    d === null || (vector(d, 9) && Math.abs(d[0]) < 2000 && Math.abs(d[2]) < 2000)
  const validWorld = (w) =>
    w &&
    vector(w.stats, 6) &&
    vector(w.ship, 3) &&
    Array.isArray(w.drones) &&
    w.drones.length === enemies.length &&
    w.drones.every(validDrone)
  const modeOK = (m) => m === 0 || m === 1 || m === 4

  async function post(route, payload) {
    const controller = new AbortController()
    const abort = setTimeout(() => controller.abort(), 4000)
    try {
      const res = await fetch('/api/' + route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
        body: JSON.stringify(payload),
        keepalive: route === 'leave',
      })
      const data = await res.json()
      if (!res.ok) {
        const err = new Error(data.error || 'Room not available.')
        err.closed = res.status >= 400 && res.status < 500 && res.status !== 429
        throw err
      }
      return data
    } finally {
      clearTimeout(abort)
    }
  }
  async function enter(route, payload, mission) {
    if (room || api.phase === 'connecting') return false
    if (!/^https?:$/.test(location.protocol)) {
      api.error = 'Open the game through its server to play co-op.'
      return false
    }
    const id = ++epoch
    api.error = ''
    api.phase = 'connecting'
    try {
      const result = await post(route, payload)
      if (id !== epoch) {
        post('leave', result).catch(() => {})
        return false
      }
      room = { code: result.code, token: result.token }
      api.code = result.code
      api.role = result.role
      api.mission = modeOK(mission) ? mission : 0
      api.phase = 'waiting'
      lastOK = performance.now()
      await poll(id)
      return id === epoch && !!room
    } catch (err) {
      if (id !== epoch) return false
      api.phase = 'offline'
      api.error = err.closed ? err.message : 'Could not reach the co-op server.'
      return false
    }
  }
  function leave(reason = '') {
    const old = room
    const inMission = api.active || api.phase === 'ended'
    epoch++
    clearTimeout(timer)
    room = null
    api.role = ''
    api.code = ''
    api.connected = false
    api.phase = 'offline'
    api.error = typeof reason === 'string' ? reason : ''
    api.latency = 0
    generation = round = 0
    resetFlight()
    if (inMission) {
      keys.clear()
      if (gain) gain.gain.value = 0
      $('menu').hidden = false
      $('hud').hidden = true
      choose(mode)
    }
    if (old) return post('leave', old).catch(() => {})
    return Promise.resolve()
  }
  function resetFlight() {
    remote = world = final = outgoing = api.mark = null
    peer.visible = false
    lastPilotAt = 0
    shots = []
    shotId = received = pingId = remotePing = expires = 0
    lastHit = -1
  }
  function launch(mission, id) {
    resetFlight()
    round = id
    api.mission = mission
    api.phase = 'playing'
    choose(mission)
    deploy()
    heli.position.x = api.guest ? 9 : -9
  }
  function start(mission = api.mission) {
    if (api.role !== 'host' || !api.connected || !['ready', 'ended'].includes(api.phase)) return false
    launch(modeOK(mission) ? mission : api.mission, round + 1)
    return true
  }
  function end(result) {
    if (!api.active || !['won', 'lost'].includes(result)) return
    final = { result, world: snapshot(), reason: supply.failure || '' }
    api.phase = 'ended'
    peer.visible = false
    api.mark = null
  }
  function shot(target, heading = yaw) {
    if (!api.active) return
    shots.push([++shotId, enemies.indexOf(target), elapsed, heading, ...heli.position.toArray()])
    if (shots.length > 12) shots.shift()
  }
  function ping(position) {
    if (!api.active || !position) return
    const point = position.toArray()
    if (point.every(number)) outgoing = [++pingId, ...point]
  }
  function snapshot() {
    return {
      stats: [elapsed, hp, shipHP, kills, wave, nextWaveAt],
      ship: ship.position.toArray(),
      drones: enemies.map((d) =>
        d.visible ? [...d.position.toArray(), ...d.quaternion.toArray(), d.hp, Number(d.warn)] : null,
      ),
    }
  }
  function data() {
    const m = { phase: api.phase, round, mission: api.mission }
    if (api.active) {
      m.pilot = {
        pos: heli.position.toArray(),
        yaw,
        roll: bank,
        pitch,
        speed: velocity.length(),
        jam: counterActive > 0,
        shots,
        ping: outgoing,
      }
      if (api.role === 'host') m.world = snapshot()
    }
    if (final) {
      m.result = final.result
      m.reason = final.reason
      if (api.role === 'host') m.world = final.world
    }
    return m
  }
  function applyWorld(w, initial = false) {
    const oldHP = hp,
      oldShip = shipHP,
      oldWave = wave
    world = w
    ;[elapsed, hp, shipHP, kills, wave, nextWaveAt] = w.stats
    if (!initial && hp < oldHP) {
      hurt = 0.55
      kick = 0.65
      noiseHit(0.36, 830, 0.59, heli.position)
      tone(112, 0.3, 0.24)
    }
    if (!initial && shipHP < oldShip) announce('SHIP HIT  /  ' + shipHP + '%')
    if (!initial && wave > oldWave) announce('Wave ' + wave)
    if (initial) ship.position.fromArray(w.ship)
    enemies.forEach((d, i) => {
      const e = w.drones[i]
      if (!e) {
        if (!initial && d.visible) {
          breakDrone(d.position)
          fx(d.position)
        }
        d.visible = false
        return
      }
      if (!d.visible || initial) {
        d.position.fromArray(e)
        d.quaternion.fromArray(e, 3).normalize()
      }
      d.visible = true
      d.hp = e[7]
      d.warn = !!e[8]
    })
  }
  function receiveShot(event) {
    if (!vector(event, 7)) return
    const [id, index, at, heading, ...from] = event
    if (!Number.isInteger(id) || id <= received || !Number.isInteger(index)) return
    received = id
    const d = enemies[index]
    if (!d?.visible || !validPoint(from)) return
    const origin = V().fromArray(from)
    const delta = d.position.clone().sub(origin)
    // Reject stale triggers, invalid locks and fire faster than the local cannon.
    // Leave a small distance/angle margin for the delayed target snapshot.
    if (
      at - lastHit < 0.11 ||
      Math.abs(elapsed - at) > 2.5 ||
      delta.length() > 450 ||
      delta.normalize().dot(V(-Math.sin(heading), 0, -Math.cos(heading))) < 0.83
    )
      return
    lastHit = at
    fx(origin, d.position)
    scatter(d.position, 4, 14)
    if (api.role === 'host' && --d.hp === 0) {
      breakDrone(d.position)
      fx(d.position)
      d.visible = false
      kills++
      if (lockTarget === d) {
        lockTarget = null
        $('target').hidden = true
      }
    }
  }
  function receive(m) {
    if (!m || !modeOK(m.mission) || !Number.isSafeInteger(m.round)) return
    if (api.role === 'guest') {
      api.mission = m.mission
      if (m.phase === 'playing' && m.round > round && validWorld(m.world)) launch(m.mission, m.round)
    }
    if (!api.active || m.round !== round) return
    if (m.phase === 'ended' && ['won', 'lost'].includes(m.result)) {
      if (api.guest && validWorld(m.world)) {
        applyWorld(m.world)
        if (m.reason) supply.failure = 'Lead aircraft out of fuel.'
        stop(m.result)
      } else if (api.role === 'host' && m.result === 'lost') {
        supply.failure = 'Wing aircraft out of fuel.'
        stop('lost')
      }
      return
    }
    if (m.phase !== 'playing' || !validPilot(m.pilot)) return
    remote = m.pilot
    lastPilotAt = performance.now()
    if (!peer.visible) {
      peer.position.fromArray(remote.pos)
      peer.rotation.y = remote.yaw
    }
    peer.visible = true
    if (api.guest && validWorld(m.world)) applyWorld(m.world, !world)
    if (Array.isArray(remote.shots)) remote.shots.slice(-12).forEach(receiveShot)
    if (vector(remote.ping, 4) && remote.ping[0] > remotePing) {
      remotePing = remote.ping[0]
      api.mark = V().fromArray(remote.ping, 1)
      expires = performance.now() + 7000
      tone(880, 0.2, 0.1)
    }
  }
  async function poll(id) {
    if (id !== epoch || !room) return
    const begin = performance.now()
    try {
      const reply = await post('sync', { ...room, data: data() })
      if (id !== epoch) return
      lastOK = performance.now()
      api.latency = Math.round(lastOK - begin)
      api.error = ''
      const changed = generation !== 0 && reply.generation !== generation
      generation = reply.generation
      if ((api.active || api.phase === 'ended') && (!reply.connected || changed)) {
        leave('Your partner left the room.')
        return
      }
      // The relay retains the last snapshot during a brief network interruption.
      // Avoid replaying old jammer/position data as if it were still live.
      api.connected = !!reply.connected
      if (api.connected && reply.age > 3000) {
        api.error = 'Waiting for partner…'
        peer.visible = false
        if (!api.active) api.connected = false
      }
      if (['ready', 'waiting'].includes(api.phase)) api.phase = api.connected ? 'ready' : 'waiting'
      if (api.connected && reply.age <= 3000) receive(reply.peer)
    } catch (err) {
      if (id !== epoch) return
      if (err.closed || performance.now() - lastOK > 11000) {
        leave(err.closed ? err.message : 'Connection lost. Open a new room to continue.')
        return
      }
      api.error = 'Reconnecting…'
    }
    if (id === epoch && room)
      timer = setTimeout(
        () => poll(id),
        api.error ? 800 : api.active ? 80 : api.phase === 'ended' ? 220 : 420,
      )
  }
  const q = new T.Quaternion()
  function frame(dt) {
    if (!api.active || state !== 'play') {
      peer.visible = false
      return
    }
    const now = performance.now(),
      factor = 1 - Math.exp(-dt * 15)
    if (api.mark && now > expires) api.mark = null
    if (now - lastPilotAt > 3000) peer.visible = false
    if (peer.visible && remote) {
      peer.position.lerp(goal.fromArray(remote.pos), factor)
      const gap = remote.yaw - peer.rotation.y
      peer.rotation.y += Math.atan2(Math.sin(gap), Math.cos(gap)) * factor
      peerBody.rotation.x = T.MathUtils.damp(peerBody.rotation.x, remote.pitch, 15, dt)
      peerBody.rotation.z = T.MathUtils.damp(peerBody.rotation.z, remote.roll, 15, dt)
      blades.rotation.y = rotor.rotation.y
      tailBlades.rotation.x = tail.rotation.x
      dot(peer.position, '#71edff')
    }
    if (api.guest && world) {
      ship.position.lerp(goal.fromArray(world.ship), factor)
      world.drones.forEach((p, i) => {
        if (!p) return
        enemies[i].position.lerp(goal.fromArray(p), factor)
        enemies[i].quaternion.slerp(q.fromArray(p, 3).normalize(), factor)
      })
    }
  }
  addEventListener('pagehide', () => {
    if (room) leave()
  })
  return api
})()
