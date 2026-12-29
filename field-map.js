// Heading-up street map. World north is -Z, and Three.js yaw increases to the left.
const fieldMap = (() => {
  const tau = Math.PI * 2,
    rim = 88,
    scale = rim / 30
  const canvas = document.createElement('canvas')
  canvas.id = 'fieldMap'
  canvas.width = canvas.height = 440
  canvas.style.cssText =
    'position:absolute;left:3vw;bottom:4vh;width:min(19vw,25vh,220px);height:auto;pointer-events:none'
  canvas.setAttribute('aria-label', 'Local map, 30 metre radius')
  const ctx = canvas.getContext('2d')
  ctx.setTransform(2, 0, 0, 2, 220, 220)
  const cone = ctx.createLinearGradient(0, -rim, 0, 0)
  cone.addColorStop(0, '#a2ece500')
  cone.addColorStop(1, '#a2ece566')
  const directions = ['N', 'E', 'S', 'W']
  let pending

  function start() {
    pending = 1
    ctx.clearRect(-110, -110, 220, 220)
    ops.layer.appendChild(canvas)
  }
  function circle(r, color) {
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, tau)
    ctx.strokeStyle = color
    ctx.stroke()
  }
  function compass(yaw) {
    ctx.save()
    ctx.rotate(yaw)
    ctx.strokeStyle = '#a1c6cf91'
    ctx.beginPath()
    for (let i = 0; i < 48; i++) {
      if (i % 12) {
        ctx.moveTo(0, -92)
        ctx.lineTo(0, i % 3 ? -95 : -100)
      }
      ctx.rotate(tau / 48)
    }
    ctx.stroke()
    ctx.restore()
    ctx.font = 'bold 13px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let i = 0; i < 4; i++) {
      const angle = yaw + (i * tau) / 4
      ctx.fillStyle = i ? '#b6cdd3' : '#ffca79'
      ctx.fillText(directions[i], Math.sin(angle) * 98, -Math.cos(angle) * 98)
    }
  }
  function update({ dt, p, yaw, obstacles, squad, scan, goal, truck, caches, route = [] }) {
    pending += dt
    if (pending < 1 / 30) return
    pending = 0
    ctx.clearRect(-110, -110, 220, 220)
    if (ops.down('Tab')) {
      // The overview stays north-up so players can match signs to the route.
      ctx.save()
      ctx.fillStyle = '#05151ff5'
      ctx.fillRect(-108, -108, 216, 216)
      ctx.strokeStyle = '#72969f'
      ctx.lineWidth = 0.55
      ctx.strokeRect(-108, -108, 216, 216)
      ctx.scale(1.72, 1.72)
      ctx.translate(-34, 0)
      ctx.fillStyle = '#203b46'
      ctx.fillRect(-14, -56, 28, 112)
      for (const o of obstacles) {
        ctx.fillStyle = o.h < 1.5 ? '#546f79' : '#809399'
        ctx.fillRect(o.x - o.w, o.z - o.d, 2 * o.w, 2 * o.d)
      }
      ctx.strokeStyle = '#89fcd2'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(p.x, p.z)
      for (const q of route) ctx.lineTo(q.x, q.z)
      ctx.stroke()
      for (const q of caches) {
        ctx.fillStyle = '#57f9ff'
        ctx.fillRect(q.x - 1.8, q.z - 0.52, 3.6, 1.04)
        ctx.fillRect(q.x - 0.52, q.z - 1.8, 1.04, 3.6)
      }
      ctx.fillStyle = '#091d28'
      ctx.fillRect(28, -59, 65, 118)
      ctx.font = 'bold 3.9px monospace'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const names =
        mode === 5
          ? [
              [12, 'Market'],
              [-31, 'Transit'],
              [-53, 'North Pier'],
            ]
          : mode === 7
            ? [
                [11, 'Checkpoint 1'],
                [-16, 'Checkpoint 2'],
                [-46, 'North Pier'],
              ]
            : [
                [22, 'Power'],
                [-6, 'Bridge'],
                [-24, 'Comms'],
              ]
      for (const [z, name] of names) {
        ctx.fillStyle = Math.abs(goal.z - z) < 0.5 ? '#c7ff94' : '#b5c9d3'
        ctx.fillText(name, 33, z)
      }
      ctx.fillStyle = '#fff'
      ctx.fillText('N ↑', -22, -54)
      ctx.fillText('▲  You', 33, 39)
      ctx.fillStyle = '#70f5ff'
      ctx.fillText('+  Supplies', 33, 46)
      ctx.fillStyle = '#c7ff94'
      ctx.fillText('◆  Objective', 33, 53)
      ctx.textAlign = 'center'
      ctx.font = 'bold 7px monospace'
      ctx.fillText('◆', goal.x, goal.z)
      ctx.translate(p.x, p.z)
      ctx.rotate(-yaw)
      ctx.fillStyle = '#fff'
      ctx.fillText('▲', 0, 0)
      ctx.restore()
      return
    }
    ctx.lineWidth = 1
    circle(106, '#a1c6cf78')
    ctx.fillStyle = '#031019df'
    ctx.fill()
    compass(yaw)
    ctx.save()
    circle(rim, '#9bc5ce')
    ctx.clip()
    ctx.save()
    ctx.rotate(yaw)
    ctx.scale(scale, scale)
    ctx.translate(-p.x, -p.z)
    ctx.fillStyle = '#19303a'
    ctx.fillRect(-13.5, -55.5, 27, 111)
    ctx.fillStyle = '#a3e0e513'
    ctx.fillRect(-6, -55.5, 12, 111)
    for (const o of obstacles) {
      if (Math.abs(o.z - p.z) > 30 + o.d) continue
      ctx.fillStyle = o.h < 1.5 ? '#58717a' : '#809399'
      ctx.fillRect(o.x - o.w, o.z - o.d, 2 * o.w, 2 * o.d)
    }
    if (route.length) {
      ctx.beginPath()
      ctx.moveTo(p.x, p.z)
      for (const q of route) ctx.lineTo(q.x, q.z)
      ctx.strokeStyle = '#8efbd2'
      ctx.lineWidth = 0.85
      ctx.stroke()
    }
    ctx.restore()
    circle(10 * scale, '#d6feff40')
    circle(20 * scale, '#d6feff40')
    ctx.fillStyle = cone
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-rim, -rim)
    ctx.lineTo(rim, -rim)
    ctx.fill()
    if (scan > 0) circle(rim * (1 - (scan % 1)), '#8fffeeaa')
    const c = Math.cos(yaw) * scale,
      s = Math.sin(yaw) * scale
    // Pin distant objectives and spotted threats to the perimeter.
    function marker(q, kind) {
      const x = q.x - p.x,
        z = q.z - p.z,
        d = Math.hypot(x, z) * scale
      if (kind === 'cache' && d > rim) return
      const k = Math.min(1, (rim - 8) / (d || 1))
      ctx.save()
      ctx.translate((x * c - z * s) * k, (x * s + z * c) * k)
      ctx.lineWidth = 1.6
      ctx.strokeStyle = '#02111d'
      if (kind === 'cache') {
        ctx.fillStyle = '#072835'
        ctx.fillRect(-6, -6, 12, 12)
        ctx.fillStyle = '#63f9ff'
        ctx.fillRect(-1.5, -5, 3, 10)
        ctx.fillRect(-5, -1.5, 10, 3)
      } else if (kind === 'contact') {
        ctx.rotate(Math.PI / 4)
        ctx.fillStyle = '#ff8252'
        ctx.fillRect(-4, -4, 8, 8)
        ctx.strokeRect(-4, -4, 8, 8)
      } else if (kind === 'truck') {
        ctx.rotate(yaw)
        ctx.fillStyle = '#83c4ff'
        ctx.fillRect(-4, -10, 8, 20)
        ctx.strokeRect(-4, -10, 8, 20)
        ctx.fillStyle = '#173858'
        ctx.fillRect(-4, -6, 8, 2)
      } else {
        ctx.rotate(Math.PI / 4)
        ctx.lineWidth = 4
        ctx.strokeRect(-6, -6, 12, 12)
        ctx.strokeStyle = '#bcff84'
        ctx.lineWidth = 2
        ctx.strokeRect(-6, -6, 12, 12)
      }
      ctx.restore()
    }
    for (const cache of caches) marker(cache, 'cache')
    if (truck) marker(truck.position, 'truck')
    if (goal) marker(goal, 'goal')
    for (const a of squad)
      if (a.g.visible && (scan > 0 || a.blink > 0 || a.seen > 0.22)) marker(a.p, 'contact')
    ctx.beginPath()
    ctx.moveTo(0, -9)
    ctx.lineTo(6, 6)
    ctx.lineTo(0, 3)
    ctx.lineTo(-6, 6)
    ctx.closePath()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#031019'
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.restore()
  }
  return { start, update }
})()
