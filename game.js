const missions = [
  [
    'Silent Meridian',
    'Clear two drone patrols over Vik Sound. Click to fire, hold right mouse to zoom or hold Space on lock. Press X to jam incoming fire.',
  ],
  [
    'Narrow Passage',
    'Escort the relief ship through a night squall. Watch the radar as the second drone wave closes in from both sides.',
  ],
  [
    'Last Light',
    'G puts Ivo at the controls. Hold Q or E to bank away from incoming missiles, click them or jam with X. Flying manually? Hold B within 48 m of each beacon for four seconds.',
  ],
  [
    'Cold Chain',
    'Supply two islands before reserves run out. Choose 1 for medicine or 2 for parts. Hold B over each pad to transfer. M opens dispatch.',
  ],
  [
    'Black Tide',
    'Survive five drone waves. Return to the blue depot and hold B to repair and reload. Clear all 20 contacts before your hull gives out.',
  ],
  [
    'Broken Signal',
    'Press E at the market radio and the Transit relay. Stay near the relay for 15 seconds, then press E at the North Pier helicopter to board.',
  ],
  [
    'Hollow Sound',
    'Recover both black boxes in the flooded canyon, then reach the escape tunnel. Use sonar to find your way, but expect company when you transmit.',
  ],
  [
    'Iron Crossing',
    'Escort the relief truck through three checkpoints. Stay with the convoy and watch for ambushes along the route.',
  ],
  [
    'Deep Passage',
    'Escort Kestrel through three ambushes. Stay within 60 m. Hold Shift inside 24 m for repairs. Use Space to stun hunters or X to draw them away.',
  ],
  [
    'Hostile Deck',
    'Retake the flight deck. Restore power and communications in either order, then secure the bridge station.',
  ],
  [
    'Take the Helm',
    'Reach the bridge station and take command of Kestrel. Use W/S for speed and A/D to steer through three buoy gates.',
  ],
]
let mode = 0,
  state = 'menu',
  yaw = 0,
  elapsed = 0,
  hp = 100,
  shipHP = 100,
  kills = 0,
  hold = 0,
  rescued = false,
  heat = 0,
  jam = false,
  delay = 0,
  first = false,
  wave = 0,
  nextWaveAt = 0,
  hurt = 0
const keys = new Set(),
  velocity = V(),
  ship = vessel(),
  enemies = Array.from({ length: 8 }, drone),
  base = V(0, 11.2, 635)
const marker = mesh(
  scene,
  new T.TorusGeometry(48, 0.34, 6, 96),
  new T.MeshBasicMaterial({ color: 0xbaffbd, transparent: true, opacity: 0.58, depthWrite: false }),
  0,
  0,
  0,
)
marker.rotation.x = Math.PI / 2
let lockTarget = null,
  counterActive = 0,
  counterReady = 0,
  bank = 0,
  pitch = 0,
  yawRate = 0,
  kick = 0,
  callout = '',
  callTime = 0
const airTrails = createTracers(scene, true)
let shard = 0,
  burstIndex = 0
const debris = Array.from({ length: 100 }, () => ({ p: V(), v: V(), life: 0 }))
const sparks = new T.InstancedMesh(
  new T.BoxGeometry(),
  new T.MeshBasicMaterial({ color: 0xffba60 }),
  debris.length,
)
sparks.frustumCulled = false
sparks.instanceMatrix.setUsage(T.DynamicDrawUsage)
scene.add(sparks)
const streak = new T.Object3D()
const flashMap = document.createElement('canvas')
flashMap.width = flashMap.height = 128
const brush = flashMap.getContext('2d'),
  falloff = brush.createRadialGradient(64, 64, 0, 64, 64, 64)
for (const [at, color] of [
  [0, '#ffffff'],
  [0.15, '#fff7d3'],
  [0.32, '#ff8a32bf'],
  [0.6, '#ff501c55'],
  [1, '#ff370000'],
])
  falloff.addColorStop(at, color)
brush.fillStyle = falloff
brush.fillRect(0, 0, 128, 128)
const explosionMap = new T.CanvasTexture(flashMap)
const bursts = Array.from({ length: 10 }, () => {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: explosionMap,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    }),
  )
  scene.add(sprite)
  return { sprite, life: 0 }
})
const flare = new T.PointLight(0xff8622, 0, 90)
scene.add(flare)
function scatter(p, count, spread, inherit = 0) {
  for (let j = 0; j < count; j++) {
    const d = debris[shard++ % debris.length]
    d.p.copy(p)
    d.life = 0.36 + rand() * 1.22
    d.v
      .set(rand() - 0.5, rand() - 0.4, rand() - 0.5)
      .multiplyScalar(spread)
      .addScaledVector(velocity, inherit)
  }
}
function fx(a, b = null, enemy = false) {
  if (b) return airTrails.fire(a, b, enemy)
  const burst = bursts[burstIndex++ % bursts.length]
  burst.life = 0.64
  burst.sprite.position.copy(a)
  flare.position.copy(a)
  flare.intensity = 6000
  scatter(a, 26, 49)
  kick = Math.min(1, kick + 32 / Math.max(40, a.distanceTo(heli.position)))
  noiseHit(0.97, 480, 0.6, a)
  tone(92, 0.55, 0.33)
}
function updateEffects(dt) {
  flare.intensity *= Math.exp(-dt * 11)
  let used = 0
  for (const d of debris) {
    d.life -= dt
    if (state !== 'play' || d.life <= 0) continue
    d.v.y -= dt * 20
    d.p.addScaledVector(d.v, dt)
    streak.position.copy(d.p)
    streak.lookAt(d.p.x + d.v.x, d.p.y + d.v.y, d.p.z + d.v.z)
    const w = 0.22 * Math.min(1, d.life * 3)
    streak.scale.set(w, w, w * 10)
    streak.updateMatrix()
    sparks.setMatrixAt(used++, streak.matrix)
  }
  sparks.count = used
  sparks.instanceMatrix.needsUpdate = !!used
  if (state === 'play') airTrails.update(dt)
  else airTrails.reset()
  for (const b of bursts) {
    b.life -= dt
    b.sprite.visible = state === 'play' && b.life > 0
    if (!b.sprite.visible) continue
    b.sprite.scale.setScalar(24 + 47 * (0.64 - b.life))
    b.sprite.material.opacity = Math.min(1, b.life * 2.9)
    b.sprite.position.y += dt * 7
  }
}
let audio,
  gain,
  engineBus,
  motor,
  wind,
  whine,
  noiseBuffer,
  muted = false
function channel(source, frequency, volume) {
  const filter = audio.createBiquadFilter(),
    amp = audio.createGain()
  filter.type = 'lowpass'
  filter.frequency.value = frequency
  amp.gain.value = volume
  source.connect(filter).connect(amp)
  return amp
}
function noiseHit(duration, frequency, volume, at) {
  if (!audio || muted) return
  const src = audio.createBufferSource()
  src.buffer = noiseBuffer
  const amp = channel(src, frequency, volume),
    now = audio.currentTime
  amp.gain.exponentialRampToValueAtTime(0.001, now + duration)
  if (at && audio.createStereoPanner) {
    const pan = audio.createStereoPanner(),
      v = at.clone().sub(heli.position).normalize()
    pan.pan.value = v.x * Math.cos(yaw) - v.z * Math.sin(yaw)
    amp.connect(pan).connect(gain)
  } else amp.connect(gain)
  src.start(now, Math.random() * 0.5)
  src.stop(now + duration)
}
function tone(hz, duration, volume) {
  if (!audio || muted) return
  const osc = audio.createOscillator(),
    amp = audio.createGain()
  osc.frequency.value = hz
  osc.type = 'triangle'
  amp.gain.value = volume
  osc.frequency.exponentialRampToValueAtTime(33, audio.currentTime + duration)
  amp.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration)
  osc.connect(amp).connect(gain)
  osc.start()
  osc.stop(audio.currentTime + duration)
}
// 0 hears everything, 1 almost nothing: blasts, gunfire and shock close the world off.
let hearing
function deafen(k) {
  hearing?.frequency.setTargetAtTime(20000 * (1 - k) ** 2.6 + 160, audio.currentTime, 0.12)
}
function startAudio() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    gain = audio.createGain()
    hearing = audio.createBiquadFilter()
    hearing.type = 'lowpass'
    hearing.frequency.value = 20000
    gain.connect(hearing).connect(audio.createDynamicsCompressor()).connect(audio.destination)
    engineBus = audio.createGain()
    engineBus.connect(gain)
    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
    const samples = noiseBuffer.getChannelData(0)
    for (let j = 0; j < samples.length; j++) samples[j] = Math.random() * 2 - 1
    const air = audio.createBufferSource()
    air.buffer = noiseBuffer
    air.loop = true
    wind = channel(air, 1800, 0.08)
    wind.connect(engineBus)
    const wash = channel(air, 235, 0.43)
    wash.connect(engineBus)
    motor = audio.createOscillator()
    motor.type = 'sine'
    motor.frequency.value = 17
    const pulse = audio.createGain()
    pulse.gain.value = 0.39
    motor.connect(pulse).connect(wash.gain)
    whine = audio.createOscillator()
    whine.type = 'sawtooth'
    whine.frequency.value = 83
    channel(whine, 240, 0.045).connect(engineBus)
    motor.start()
    air.start()
    whine.start()
  }
  audio.resume()
  hearing.frequency.cancelScheduledValues(0)
  hearing.frequency.value = 20000
  engineBus.gain.value = mode >= 5 ? 0 : 1
  gain.gain.value = muted ? 0 : 1
}
$('sound').onclick = () => {
  muted = !muted
  $('sound').textContent = muted ? 'Audio off' : 'Audio on'
  if (gain) gain.gain.value = muted || state !== 'play' ? 0 : 1
  $('sound').blur()
}
function choose(i, campaign = false) {
  flightThreat.reset()
  story.select(campaign)
  if (mode >= 5 && state === 'pause') ops.abandon()
  if (state === 'pause' && mode < 5) airDirector.reset()
  mode = i
  state = 'menu'
  document.querySelectorAll('#tabs button').forEach((e, k) => e.classList.toggle('active', k === i))
  $('status').textContent = 'WWIII  /  NORTH ATLANTIC  /  2032'
  $('title').textContent = missions[i][0]
  $('brief').textContent = missions[i][1]
}
document.querySelectorAll('#tabs button').forEach(
  (b, i) =>
    (b.onclick = () => {
      choose(i)
      b.blur()
    }),
)
function announce(text, duration = 2) {
  callout = text
  callTime = duration
}
function spawn(i, x, z) {
  const d = enemies[i]
  d.position.set(x, 55 + (i % 3) * 15, z)
  d.visible = true
  d.hp = 3
  d.cool = 3 + i * 0.45
  d.warn = false
  d.phase = rand() * 6.28
}
function sendWave() {
  if (mode === 4) {
    nextWaveAt = 0
    const count = wave + 2
    const depot = pads[2].p
    const sweep = wave === 0 ? 0 : (Math.random() - 0.5) * 0.48
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1) - 0.5) * (0.8 + 0.47 * wave) + sweep
      const distance = wave === 0 ? 285 : 335 + Math.random() * 95
      spawn(i, clamp(Math.sin(a) * distance, -340, 340), depot.z - Math.cos(a) * distance)
    }
    announce('Wave ' + (wave + 1) + '  /  ' + count + ' contacts', 1.8)
    if (wave > 0) tone(720, 0.45, 0.22)
  } else if (mode === 0) {
    if (wave === 0) {
      for (let i = 0; i < 3; i++) spawn(i, [25, -142, 180][i], 365 - i * 168)
    } else {
      // Bracket the player's current position, leaving one contact on each flank.
      const p = heli.position
      const origin = clamp(p.z, -515, 515)
      spawn(3, -320, origin + 135)
      spawn(4, 320, origin + 285)
      spawn(5, clamp(p.x, -175, 175), origin - 355)
      announce('SECOND PATROL  /  CHECK YOUR FLANKS')
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const x = wave ? (i % 2 ? 1 : -1) * (280 + i * 25) : (i - 1.5) * 97
      const z = wave ? (i < 2 ? -310 : 180) : -470 - Math.abs(i - 1.5) * 75
      spawn(i + wave * 4, x, ship.position.z + z)
    }
    if (wave) announce('FLANKS EXPOSED  /  COVER THE SHIP')
  }
  wave++
}
function deploy() {
  if (state !== 'pause') story.begin()
  if (mode >= 5) return ops.begin()
  const launching = state !== 'pause' && !coop.active
  if (state !== 'pause') {
    hp = shipHP = 100
    elapsed = yaw = heat = delay = hold = kills = wave = hurt = nextWaveAt = 0
    jam = first = rescued = false
    rescueSeat.reset()
    flightThreat.reset()
    heli.position.set(0, 72, 635)
    velocity.set(0, 0, 0)
    ship.position.set(mode === 2 ? 125 : 0, 0, mode === 2 ? -420 : 555)
    ship.visible = mode !== 0 && mode !== 4
    airTrails.reset()
    gunner.reset()
    for (const f of [...debris, ...bursts]) f.life = 0
    lockTarget = null
    counterActive = counterReady = bank = pitch = yawRate = kick = callTime = 0
    camera.fov = 59
    camera.updateProjectionMatrix()
    enemies.forEach((d) => (d.visible = false))
    resetStores()
    if (mode < 2 || mode === 4) sendWave()
    else if (mode === 2)
      for (let i = 0; i < (story.score(1) >= 65 ? 2 : 3); i++)
        spawn(i, [28, -142, 185][i], 355 - i * 196)
  }
  resumeFlight()
  if (launching) airDirector.init(ops.level)
}
function resumeFlight() {
  state = 'play'
  $('menu').hidden = true
  $('hud').hidden = false
  startAudio()
  fly(0)
}
$('launch').onclick = deploy
function stop(result) {
  if (mode === 2) flightThreat.hide()
  rescue.hide()
  gunner.reset()
  rescueSeat.hide()
  if (mode >= 5) return ops.pause()
  if (result !== 'pause') airDirector.reset()
  if (coop.active && result !== 'pause') coop.end(result)
  state = result
  keys.clear()
  if (gain) gain.gain.value = 0
  $('menu').hidden = false
  $('hud').hidden = true
  $('status').textContent =
    result === 'pause' ? 'FLIGHT PAUSED' : result === 'won' ? 'OPERATION COMPLETE' : 'OPERATION FAILED'
  $('brief').textContent =
    result === 'pause'
      ? missions[mode][1]
      : 'Drones intercepted: ' +
        kills +
        '  /  Flight time: ' +
        Math.floor(elapsed) +
        ' s. ' +
        (hp <= 0
          ? 'Aircraft lost.'
          : shipHP <= 0
            ? 'Convoy lost.'
            : mode === 2
              ? 'Crew evacuated.'
              : 'Airspace secured.')
  $('launch').textContent = result === 'pause' ? 'RESUME   /   ESC' : 'FLY AGAIN   /   ENTER'
  if (result !== 'pause' && (mode === 3 || supply.failure)) $('brief').textContent = flightReport()
}
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.target.tagName === 'SELECT') return
  if (e.code === 'Space') e.preventDefault()
  if (e.repeat) return
  if (e.code === 'Escape') {
    if (coop.active) squad.confirmExit()
    else if (state === 'play') stop('pause')
    else if (state === 'pause') deploy()
    return
  }
  if (state !== 'play') {
    if (e.code === 'Enter') {
      e.preventDefault()
      deploy()
    }
    return
  }
  if (mode >= 5) return
  if (mode === 2 && e.code === 'KeyG' && $('dispatch').hidden && $('viewer').hidden) rescueSeat.toggle()
  if (e.code === 'KeyC') {
    if (rescueSeat.active) rescueSeat.center()
    else first = !first
  }
  if (e.code === 'KeyP' && coop.active) {
    const mark =
      lockTarget?.position || heli.position.clone().add(V(-Math.sin(yaw) * 250, 0, -Math.cos(yaw) * 250))
    coop.ping(mark.clone())
    announce('Position marked', 1)
  }
  if (e.code === 'KeyM') $('dispatch').hidden = !$('dispatch').hidden
  if (mode === 3 && ['Digit1', 'Digit2'].includes(e.code)) selectCargo(e.code === 'Digit1' ? 0 : 1)
  if (e.code === 'KeyX' && counterReady <= 0) {
    counterActive = 4
    counterReady = 12
    scatter(heli.position, 32, 38, 0.6)
    tone(945, 0.34, 0.17)
    noiseHit(0.5, 2300, 0.33)
  }
  keys.add(e.code)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  if (state === 'play' && !coop.active) stop('pause')
})
const clamp = T.MathUtils.clamp,
  axis = (a, b) => Number(keys.has('Key' + a)) - Number(keys.has('Key' + b))
const radar = $('radar').getContext('2d')
function dot(p, color) {
  const v = p
    .clone()
    .sub(heli.position)
    .applyAxisAngle(V(0, 1, 0), -rescueSeat.bearing)
  const scale = Math.min(0.16, 122 / Math.hypot(v.x, v.z))
  const x = 140 + v.x * scale,
    y = 140 + v.z * scale
  radar.fillStyle = color
  radar.beginPath()
  if (color === '#ccff72') radar.rect(x - 7, y - 7, 14, 14)
  else radar.arc(x, y, 5.8, 0, 7)
  radar.fill()
  if (lockTarget?.position === p) {
    radar.strokeStyle = color
    radar.strokeRect(x - 10, y - 10, 20, 20)
  }
}
function radarBase() {
  radar.clearRect(0, 0, 280, 280)
  radar.fillStyle = '#071315bc'
  radar.strokeStyle = '#d1e7e567'
  radar.lineWidth = 1.75
  for (const r of [132, 85, 43]) {
    radar.beginPath()
    radar.arc(140, 140, r, 0, 7)
    if (r === 132) radar.fill()
    radar.stroke()
  }
  radar.save()
  radar.translate(140, 140)
  radar.fillStyle = '#f8ffdf22'
  radar.beginPath()
  radar.moveTo(0, 0)
  radar.arc(0, 0, 66, -2.02, -1.12)
  radar.fill()
  radar.rotate(rescueSeat.bearing)
  for (let i = 0; i < 48; i++) {
    radar.fillStyle = i === 0 ? '#ffffdb' : '#ffffff80'
    radar.fillRect(-1, -132, 2, i % 6 === 0 ? 10 : 4)
    radar.rotate(Math.PI / 24)
  }
  radar.fillStyle = '#d2e6e8'
  radar.font = 'bold 17px monospace'
  radar.fillText('N', -5, -101)
  radar.restore()
  radar.fillStyle = '#fff'
  radar.beginPath()
  radar.moveTo(140, 125)
  radar.lineTo(151, 152)
  radar.lineTo(140, 147)
  radar.lineTo(129, 152)
  radar.fill()
}
function guide(o, p) {
  const v = p.clone().applyMatrix4(camera.matrixWorldInverse)
  const behind = v.z >= -0.01
  if (!behind) v.applyMatrix4(camera.projectionMatrix)
  o.style.left = (behind ? (v.x < 0 ? 9 : 91) : clamp(50 + v.x * 50, 9, 91)) + '%'
  o.style.top = (behind ? 65 : clamp(50 - v.y * 50, 18, 79)) + '%'
}
function fly(dt) {
  elapsed += dt
  delay -= dt
  hurt = Math.max(0, hurt - dt * 2)
  counterReady = Math.max(0, counterReady - dt)
  counterActive = Math.max(0, counterActive - dt)
  callTime -= dt
  kick *= Math.exp(-dt * 9)
  const pos = heli.position,
    turn = axis('A', 'D'),
    thrust = axis('W', 'S'),
    strafe = axis('E', 'Q')
  const door = rescueSeat.active
  const goal = mode === 2 ? rescue.goal() : ship.position
  const course = door && rescueSeat.course(pos, goal, turn, dt)
  yawRate = T.MathUtils.damp(yawRate, door ? course.turn : turn * 1.43, 10, dt)
  yaw += yawRate * dt
  const fwd = V(-Math.sin(yaw), 0, -Math.cos(yaw)),
    right = V(-fwd.z, 0, fwd.x)
  const brake = !door && keys.has('KeyB')
  if (door) course.velocity.addScaledVector(right, strafe * 52)
  const boost = !door && !brake && (keys.has('ShiftLeft') || keys.has('ShiftRight'))
  const capacity = payloadFactor()
  velocity.lerp(
    door
      ? course.velocity
      : fwd
          .clone()
          .multiplyScalar(thrust * (boost ? 100 : 62))
          .addScaledVector(right, 41 * strafe)
          .add(V(0, axis('R', 'F') * 31, 0))
          .multiplyScalar(brake ? 0 : capacity)
          .add(V(0, brake ? clamp((46 - pos.y) * 2, -25, 20) : 0, 0)),
    1 - Math.exp(-dt * (brake ? 6 : 2.65 * capacity)),
  )
  pos.addScaledVector(velocity, dt)
  const edgeWarning = Math.abs(pos.x) > 330 || Math.abs(pos.z) > 850
  if (Math.abs(pos.x) > 355) velocity.x = 0
  if (Math.abs(pos.z) > 875) velocity.z = 0
  if (pos.y < 38 || pos.y > 180) velocity.y = 0
  pos.x = clamp(pos.x, -355, 355)
  pos.z = clamp(pos.z, -875, 875)
  pos.y = clamp(pos.y, 38, 180)
  heli.rotation.y = yaw
  heli.visible = !door && !first && !gunner.zoom
  bank = T.MathUtils.damp(bank, yawRate * 0.19 - strafe * (mode === 2 ? 0.53 : 0.26), 5, dt)
  pitch = T.MathUtils.damp(pitch, -velocity.dot(fwd) * 0.0016 - thrust * 0.1, 5, dt)
  body.rotation.set(pitch + 0.012 * Math.sin(elapsed * 2.4), 0, bank + 0.012 * Math.sin(elapsed * 1.8))
  body.position.y = 0.14 * Math.sin(elapsed * 2.1)
  const speed = velocity.length()
  const lens = T.MathUtils.damp(
    camera.fov,
    gunner.zoom ? 29 : door ? 72 : (first ? 66 : 55) + speed * 0.125,
    9,
    dt,
  )
  if (Math.abs(lens - camera.fov) > 0.008) {
    camera.fov = lens
    camera.updateProjectionMatrix()
  }
  const chaseDistance = clamp(0.83 / camera.aspect, 1, 2.4)
  camera.position
    .copy(pos)
    .addScaledVector(fwd, first ? 3 : -29 * chaseDistance)
    .addScaledVector(right, first ? 0 : -yawRate * 1.65)
  camera.position.y +=
    (first ? 1 : 8.4 * chaseDistance) + body.position.y + 0.33 * kick * Math.sin(81 * elapsed)
  camera.lookAt(
    pos
      .clone()
      .addScaledVector(fwd, 100)
      .add(V(0, -5, 0)),
  )
  camera.rotateZ(bank * (first ? 0.47 : 0.16) + kick * 0.013 * Math.cos(elapsed * 75))
  if (door) rescueSeat.view(pos, right)
  camera.updateMatrixWorld()
  if (motor) {
    const now = audio.currentTime
    motor.frequency.setTargetAtTime(16.2 + speed * 0.032, now, 0.09)
    whine.frequency.setTargetAtTime(83 + speed * 0.31 + Math.sin(elapsed * 2), now, 0.18)
    wind.gain.setTargetAtTime(0.09 + speed * 0.0021, now, 0.13)
  }
  gunner.update()
  const sightLine = door ? camera.getWorldDirection(V()) : fwd
  radarBase()
  if (mode === 1 && !coop.guest) ship.position.z = Math.max(-780, ship.position.z - dt * 9)
  if (mode === 3) sailFerry(dt)
  marker.visible = mode === 2
  marker.position.set(goal.x, goal.y + 0.15, goal.z)
  if (mode === 1 || mode === 2) dot(goal, '#ccff72')
  let lock = null,
    best = Infinity,
    nearest = null,
    near = Infinity,
    warning = false
  for (let i = 0; i < enemies.length; i++) {
    const d = enemies[i]
    if (!d.visible) continue
    const pursuingShip = mode === 1 || (mode === 3 && (i === 2 || i === 7) && !supply.arrival)
    const partnerCloser =
      coop.active &&
      coop.peer.visible &&
      d.position.distanceToSquared(coop.peer.position) < d.position.distanceToSquared(pos)
    const dest = pursuingShip ? ship.position : partnerCloser ? coop.peer.position : pos,
      delta = dest.clone().sub(d.position)
    if (pursuingShip) delta.y += 14
    const dist = delta.length(),
      sway = Math.sin(elapsed * 0.84 + d.phase)
    if (!coop.guest) {
      const protectedByJammer = counterActive || (coop.active && coop.jamming)
      // Drone meshes face -Z. Object3D.lookAt points +Z toward its target.
      d.lookAt(d.position.x - delta.x, d.position.y - delta.y, d.position.z - delta.z)
      d.rotateZ(sway * 0.31)
      if (pursuingShip) {
        const slow =
          (counterActive > 0 && d.position.distanceTo(pos) < 360) ||
          (coop.active && coop.jamming && d.position.distanceTo(coop.peer.position) < 360)
        d.position.addScaledVector(delta.normalize(), dt * (wave === 1 ? 27 : 33) * (slow ? 0.12 : 1))
        d.position.x += sway * dt * 5
        if (dist < 24) {
          shipHP -= 25
          fx(d.position)
          breakDrone(d.position)
          if (mode === 3) dispatchLog('Ferry hit. Remaining cargo ' + shipHP + '%.')
          d.visible = false
          announce('SHIP HIT  /  ' + shipHP + '%')
          continue
        }
      } else {
        d.position.addScaledVector(
          delta.normalize(),
          dt * clamp((dist - 131) * 0.75, -26, mode === 4 ? 20 + wave * 3 : 21),
        )
        d.position.x += -delta.z * 15 * sway * dt
        d.position.z += delta.x * 15 * sway * dt
        d.position.y += Math.sin(i + elapsed) * dt * 3.2
        d.position.x = clamp(d.position.x, -358, 358)
        d.position.z = clamp(d.position.z, -887, 887)
        d.cool -= dt
        if (dist < 295 && d.cool < 1.5) {
          if (!d.warn) {
            d.warn = true
            d.cool = 1.5
            if (!protectedByJammer) tone(715, 0.14, 0.09)
          }
          if (!protectedByJammer) warning = true
          if (d.cool <= 0) {
            d.cool = 4.4
            d.warn = false
            if (protectedByJammer) {
              fx(d.position, dest.clone().addScaledVector(right, 24), true)
            } else {
              hp -= 7
              hurt = 0.55
              kick = 0.65
              fx(d.position, dest, true)
              noiseHit(0.36, 830, 0.59, d.position)
              tone(112, 0.3, 0.24)
            }
          }
        } else d.warn = false
      }
    } else if (d.warn && !counterActive) warning = true
    dot(d.position, d.warn && !counterActive ? '#ffe378' : '#ff7145')
    const v = d.position.clone().sub(pos),
      range = v.length(),
      angle = v.normalize().dot(sightLine)
    if (range < near) {
      near = range
      nearest = d
    }
    const score = (1 - angle) * 450 + range * 0.09 - (d === lockTarget ? 18 : 0)
    if (range < 410 && angle > 0.9 && score < best) {
      lock = d
      best = score
    }
  }
  if (lock && lock !== lockTarget) tone(1080, 0.095, 0.06)
  lockTarget = lock
  heat = Math.max(0, heat - dt * 24)
  if (heat < 25) jam = false
  $('target').hidden = !lock
  if (lock) guide($('target'), lock.position)
  let range = Math.hypot(pos.x - goal.x, pos.z - goal.z)
  if (mode === 2) flightThreat.step(dt, range, goal)
  gunner.fire(pos, right)
  let message = lock ? 'LOCKED  /  HOLD SPACE' : nearest ? 'TURN TOWARD ORANGE CONTACTS' : ''
  if (mode === 2) {
    const inside = range < (door ? 10 : 48) && pos.y < 56 && speed < 13
    hold = inside ? hold + dt : 0
    message =
      range < 48
        ? inside
          ? 'HOVER  /  ' + Math.ceil(4 - hold) + ' S'
          : pos.y >= 56
            ? 'DESCEND  /  HOLD F'
            : 'BRAKE  /  RELEASE THRUST'
        : 'FOLLOW THE GREEN BEACON   /   G  DOOR GUN'
    if (door)
      message = hold
        ? (rescued ? 'UNLOADING' : 'HOISTING') + '  /  ' + Math.floor(hold * 25) + '%'
        : lock
          ? 'SPACE  FIRE   /   G  TAKE CONTROLS'
          : 'COPILOT FLYING   /   WASD  SCAN   /   G  PILOT'
    else if (!inside && range < 48) message = 'HOLD B TO BRAKE AND DESCEND'
    if (hold >= 4) {
      if (rescued) return stop('won')
      rescued = true
      story.speak('Ivo', 'All engineers aboard. Take us home and we can restart Kestrel.')
      hold = 0
      tone(660, 0.5, 0.25)
      spawn(3, 55, 150)
      spawn(4, -105, 250)
      announce(door ? 'CREW ABOARD  /  COPILOT RETURNING' : 'CREW ABOARD  /  RETURN SOUTH')
      goal.copy(base)
      range = Math.hypot(pos.x - goal.x, pos.z - goal.z)
    }
  }
  if (callTime > 0) message = callout
  if (warning && !counterReady && !hold) message = 'INCOMING  /  X TO JAM'
  if (edgeWarning) message = 'PATROL LIMIT  /  TURN BACK'
  if (mode === 2 && flightThreat.prompt) message = flightThreat.prompt
  $('way').hidden = mode === 2 ? hold > 0 : !nearest || !!lock
  if (mode === 2 && hold > 0) marker.visible = false
  if (!$('way').hidden) {
    guide($('way'), mode === 2 ? goal : nearest.position)
    if (
      mode === 2 &&
      Math.abs(parseFloat($('way').style.left) - 50) < 9 &&
      Math.abs(parseFloat($('way').style.top) - 50) < 7
    )
      $('way').style.top = '40%'
    $('way').textContent =
      (mode === 2 ? (rescued ? '◆ BASE ' : '◆ CREW ') : '◇ UAV ') +
      Math.round(mode === 2 ? range : near) +
      ' M'
  }
  $('task').textContent =
    mode === 2
      ? rescued
        ? 'Return to base'
        : 'Extract crew'
      : mode === 1
        ? 'Wave ' + wave + ' / 2   •   Ship ' + shipHP + '%'
        : 'Intercept ' + kills + ' / 6'
  $('notice').classList.toggle('missileAlert', mode === 2 && flightThreat.danger)
  $('notice').textContent = message
  $('health').textContent = 'Hull ' + Math.max(0, hp) + '%   /   ESC pause'
  $('flash').style.opacity = hurt
  $('speed').textContent = Math.round(speed * 3.6) + ' km/h   •   Alt ' + Math.round(pos.y) + ' m'
  $('gun').textContent =
    (jam ? 'OVERHEAT' : 'HEAT ' + Math.floor(heat) + '%') +
    '  /  ' +
    (counterActive
      ? 'JAMMING ' + Math.ceil(counterActive) + ' S'
      : counterReady
        ? 'JAMMER ' + Math.ceil(counterReady) + ' S'
        : 'X JAMMER')
  if (!coop.guest && (hp <= 0 || shipHP <= 0)) return stop('lost')
  updateStores(dt, boost, speed)
  if (state !== 'play') return
  if (mode === 4) {
    if (!coop.guest && !enemies.some((d) => d.visible)) {
      if (wave >= 5) return stop('won')
      if (!nextWaveAt) {
        nextWaveAt = elapsed + 10
        dispatchLog('Wave clear. Depot available.')
        tone(1070, 0.28, 0.16)
      }
      if (elapsed >= nextWaveAt) sendWave()
    }
    $('task').textContent = 'Wave ' + wave + ' / 5  •  ' + kills + ' / 20'
    if (nextWaveAt || supply.rounds < 1) {
      const p = pads[2].p
      $('way').hidden = false
      guide($('way'), p)
      $('way').textContent = '◆ Depot ' + Math.round(rangeTo(p)) + ' M'
      const servicing = rangeTo(p) < 56 && pos.y <= 58 && speed < 14
      $('notice').textContent =
        (nextWaveAt ? 'Next wave in ' + Math.max(0, Math.ceil(nextWaveAt - elapsed)) + ' s  /  ' : '') +
        (servicing ? 'Servicing aircraft' : 'Hold B at depot')
    }
  }
  if (!coop.guest && mode < 2 && !enemies.some((d) => d.visible)) {
    if (wave === 1) sendWave()
    else stop('won')
  }
}
let scale = 0.85
function resize() {
  const ratio = $('quality').value === 'auto' ? scale : Number($('quality').value)
  renderer.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio), false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
$('quality').onchange = () => {
  resize()
  $('quality').blur()
}
addEventListener('resize', resize)
resize()
let last = performance.now(),
  count = 0,
  sample = last
function frame(now) {
  const frameTime = clamp((now - last) / 1000, 0, 0.066)
  const dt = state === 'pause' ? 0 : frameTime
  last = now
  const t = (uniforms.time.value += dt)
  rotor.rotation.y += dt * 34
  tail.rotation.x += dt * 48
  const field = mode >= 5 && $('viewer').hidden
  if (field) {
    ops.frame(t, dt)
    updateUI(t, dt)
    squad.update()
  } else {
    if (state === 'play') {
      if (coop.active) fly(dt)
      else if (!airDirector.launch(dt)) {
        airDirector.before(dt)
        fly(dt)
        if (state === 'play') airDirector.after(dt)
      }
    }
    coop.frame(dt)
    if (state !== 'play' && state !== 'pause') {
      heli.visible = true
      heli.position.set(0, 83 + Math.sin(t) * 0.35, 0)
      heli.rotation.y = -0.13
      body.rotation.set(0.025, 0, -0.09)
      ship.visible = true
      ship.position.set(137, 0, 112)
      marker.visible = false
      enemies.forEach((d) => (d.visible = false))
    }
    rescue.update()
    updateEffects(state === 'pause' ? 0 : dt)
    updateTheater(t, dt)
    if (typeof updateWorld === 'function') updateWorld(t, dt)
    if (typeof updateUI === 'function') updateUI(t, dt)
    fleet.render(frameTime)
    atmosphere.update(t, dt)
    squad.update()
    sky.position.copy(camera.position)
    renderer.render(scene, camera)
    rescue.monitor()
  }
  story.update()
  if (state === 'won' && story.active) story.complete()
  count++
  if (now - sample > 1800) {
    const fps = Math.round((count * 1000) / (now - sample))
    $('fps').textContent = fps + ' FPS'
    if ($('quality').value === 'auto') {
      const next = clamp(scale + (fps < 37 ? -0.1 : fps > 56 ? 0.05 : 0), 0.5, 1)
      if (next !== scale) {
        scale = next
        resize()
      }
    }
    count = 0
    sample = now
  }
  requestAnimationFrame(frame)
}
