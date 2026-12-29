// The transfer camera shares the flight scene and draws only the deck and hoist.
const rescue = (() => {
  const panel = $('winch'),
    feed = new T.PerspectiveCamera(38, 1.55, 0.1, 750)
  const pad = V(),
    anchor = V(),
    up = V(0, 1, 0),
    line = V()
  let lift,
    cable,
    waving,
    visible = false
  function goal() {
    if (rescued) return pad.copy(base)
    return pad.copy(ship.position).add(V(0, 5.97, 17))
  }
  function build() {
    lift = group()
    const amber = 0xfca426,
      black = 0x1b282e,
      silver = 0xbac8c6
    // Two engineers in flotation suits, tethered to a shared lifting frame.
    for (const s of [-1, 1]) {
      const person = group(lift, 0.39 * s, 0, 0)
      person.rotation.y = -0.21 * s
      const suit = s === 1 ? 0x2c475c : 0x42544e
      for (const side of [-1, 1]) {
        const x = side * 0.115
        rod(person, suit, V(x, 0.12, 0), V(x, 0.92, 0), 0.104)
        rod(person, silver, V(x, 0.27, 0), V(x, 0.34, 0), 0.107)
        oval(person, black, x, 0.1, 0.045, 0.116, 0.11, 0.185)
        oval(person, black, x, 0.52, 0.08, 0.082, 0.119, 0.055)
      }
      oval(person, suit, 0, 1.18, 0, 0.265, 0.405, 0.18)
      oval(person, 0xf3551d, 0, 1.3, 0, 0.29, 0.31, 0.208)
      for (const side of [-1, 1]) {
        box(person, silver, 0.138 * side, 1.405, 0.173, 0.095, 0.18, 0.027)
        rod(person, black, V(side * 0.18, 0.88, 0.1), V(side * 0.1, 1.26, 0.21), 0.027)
      }
      box(person, black, 0, 1.18, 0.19, 0.48, 0.058, 0.058)
      oval(person, black, 0, 1.666, 0, 0.147, 0.186, 0.155)
      oval(person, 0x95694d, 0, 1.665, 0.076, 0.118, 0.144, 0.107)
      oval(person, amber, 0, 1.785, 0, 0.172, 0.134, 0.176)
      oval(person, amber, 0, 1.76, 0.038, 0.184, 0.031, 0.196)
      oval(person, 0x152635, 0, 1.703, 0.145, 0.139, 0.054, 0.052)
      for (const side of [-1, 1]) {
        const arm = group(person, 0.275 * side, 1.425, 0)
        rod(arm, suit, V(), V(0.075 * side, -0.31, 0), 0.089)
        rod(arm, suit, V(0.075 * side, -0.31, 0), V(0.015 * side, -0.54, 0.17), 0.074)
        oval(arm, black, 0.015 * side, -0.54, 0.17, 0.078, 0.095, 0.079)
        if (s === 1 && side === 1) waving = arm
      }
    }
    box(lift, black, 0, 0.045, 0, 1.64, 0.08, 0.72)
    for (const side of [-1, 1]) {
      for (const z of [-0.33, 0.33]) {
        rod(lift, amber, V(0.8 * side, 0, z), V(0.8 * side, 0.95, z), 0.027)
        rod(lift, black, V(0.8 * side, 0.95, z), V(0, 2.35, 0), 0.014)
      }
      rod(lift, amber, V(-0.8, 0.95, side * 0.33), V(0.8, 0.95, side * 0.33), 0.027)
    }
    oval(lift, amber, 0, 2.35, 0, 0.1, 0.15, 0.1)
    bakeVehicle(lift, [waving])
    cable = mesh(scene, tube, black, 0, 0, 0, 0.034, 1, 0.034)
    feed.layers.set(7)
    for (const root of [lift, cable, ship, depot]) root.traverse((o) => o.layers.enable(7))
    for (const o of scene.children)
      if (o.isLight || o.material?.uniforms === uniforms) o.layers.enable(7)
  }
  function hide() {
    visible = false
    panel.hidden = true
    if (lift) lift.visible = cable.visible = false
    ship.rotation.y = 0
  }
  function update() {
    if (mode !== 2 || state !== 'play') return hide()
    ship.rotation.y = Math.PI
    if (!lift) build()
    goal()
    const pos = heli.position,
      distance = Math.hypot(pos.x - pad.x, pos.z - pad.z)
    lift.visible = !rescued || hold > 0
    cable.visible = hold > 0
    visible = distance < 65 && (!rescued || hold > 0) && $('dispatch').hidden
    panel.hidden = !visible
    if (!lift.visible) return
    const progress = T.MathUtils.smoothstep(hold, 0.42, 3.92)
    const height = rescued ? 1 - progress : progress
    anchor.set(pos.x + 2.55 * Math.cos(yaw), pos.y - 0.65, pos.z - 2.55 * Math.sin(yaw))
    lift.position.copy(pad).lerp(anchor, height)
    lift.position.y -= height * 2.55
    lift.rotation.z = 0.045 * Math.sin(elapsed * 4) * Math.sin(height * Math.PI)
    waving.rotation.z = !rescued && !hold ? 2.65 + 0.4 * Math.sin(elapsed * 6) : 0.08
    const hook = lift.localToWorld(line.set(0, 2.35, 0))
    cable.position.copy(hook).lerp(anchor, 0.5)
    line.subVectors(anchor, hook)
    cable.scale.y = line.length()
    cable.quaternion.setFromUnitVectors(up, line.normalize())
    if (!visible) return
    panel.firstElementChild.textContent = !hold
      ? '02 ENGINEERS  /  WAITING'
      : (rescued ? 'LOWERING' : 'HOISTING') + '  /  ' + Math.round(hold * 25) + '%'
    panel.lastElementChild.style.width = hold * 25 + '%'
  }
  function monitor() {
    if (!visible) return
    const bounds = panel.getBoundingClientRect(),
      canvas = renderer.domElement
    const sx = canvas.width / innerWidth,
      sy = canvas.height / innerHeight
    const rect = [
      bounds.left * sx,
      (innerHeight - bounds.bottom) * sy,
      bounds.width * sx,
      bounds.height * sy,
    ]
    feed.position.copy(lift.position).add(V(1.45, 3.35, 4.25))
    feed.lookAt(lift.position.x, lift.position.y + 0.88, lift.position.z)
    renderer.setScissor(...rect)
    renderer.setViewport(...rect)
    renderer.setScissorTest(true)
    renderer.render(scene, feed)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, canvas.width, canvas.height)
  }
  return { goal, update, hide, monitor }
})()

// Missiles commit to a line across the sound. Forward speed alone cannot
// clear it, but either pilot can move the aircraft across that line.
const flightThreat = (() => {
  const tag = document.createElement('div')
  tag.id = 'missileTag'
  tag.hidden = true
  $('hud').append(tag)
  const shot = group(),
    start = V(),
    launch = V(),
    across = V(),
    aim = V(),
    delta = V()
  let stage = 0,
    age = 0,
    duration = 0,
    active = false,
    escaped = '',
    side = 1,
    prompt = ''
  const path = Array.from({ length: 56 }, () => V())
  let trail,
    recorded = 0,
    escapeAge = 0,
    escapeSide = 1
  shot.visible = false
  function build() {
    rod(shot, 0x616b70, V(0, 0, -2), V(0, 0, 2), 0.29)
    oval(shot, 0xd06433, 0, 0, 2, 0.3, 0.3, 0.65)
    for (let i = 0; i < 4; i++)
      box(shot, 0x323c46, 0, 0, -1.4, 1.7, 0.06, 0.8).rotation.z = (i * Math.PI) / 4
    bakeVehicle(shot)
    const glow = new T.Sprite(
      new T.SpriteMaterial({ map: explosionMap, blending: T.AdditiveBlending, depthWrite: false }),
    )
    glow.scale.setScalar(9)
    glow.position.z = -2.3
    shot.add(glow)
    const mat = new T.MeshBasicMaterial({
      alphaMap: explosionMap,
      transparent: true,
      depthWrite: false,
      color: 0xe0e4e3,
      opacity: 0.6,
    })
    trail = new T.InstancedMesh(new T.PlaneGeometry(), mat, 56)
    trail.frustumCulled = false
    trail.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(trail)
  }
  function hide() {
    shot.visible = false
    if (trail) trail.visible = false
    tag.hidden = true
  }
  function reset() {
    hide()
    stage = 0
    active = false
    prompt = ''
  }
  function begin(goal) {
    if (!trail) build()
    active = true
    age = 0
    recorded = 0
    escaped = ''
    start.copy(heli.position)
    const forward = delta.subVectors(goal, start)
    forward.y = 0
    forward.normalize()
    across.set(-forward.z, 0, forward.x)
    side = rand() < 0.5 ? -1 : 1
    launch
      .copy(start)
      .addScaledVector(forward, 410)
      .addScaledVector(across, side * 148)
    launch.y = 110
    duration = [3.8, 3.3, 3][stage] + (ops.level === 0 ? 0.65 : ops.level === 2 ? -0.35 : 0)
    stage++
    tone(850, 0.28, 0.21)
  }
  function finish(text) {
    active = false
    prompt = text
    announce(text, 1.35)
    hide()
  }
  function step(dt, range, goal) {
    prompt = ''
    if (!active) {
      if (rescued && stage === 0) stage = 1
      const trigger = [740, 875, 435][stage]
      if (range > trigger || trigger === undefined || (!rescued && stage > 0)) return
      if (range < 225) {
        stage++
        return
      }
      begin(goal)
    }
    const last = age
    age += dt
    const pos = heli.position
    const offset = delta.subVectors(pos, start).dot(across)
    if (!escaped) {
      if (counterActive > 0) escaped = 'JAMMED'
      else if (Math.abs(offset) >= 26) escaped = 'EVADED'
      if (escaped) {
        escapeAge = age
        escapeSide = escaped === 'JAMMED' ? side : -Math.sign(offset)
        tone(1210, 0.13, 0.13)
      } else if (Math.floor(age * 3) > Math.floor(last * 3)) tone(780 + age * 145, 0.085, 0.1)
    }
    const t = Math.min(1, age / duration)
    aim.copy(pos).addScaledVector(across, -offset)
    if (escaped)
      aim.lerp(
        delta.copy(pos).addScaledVector(across, escapeSide * 56),
        T.MathUtils.smoothstep(age, escapeAge, Math.min(duration, escapeAge + 0.8)),
      )
    shot.visible = trail.visible = true
    shot.position.lerpVectors(launch, aim, t)
    shot.position.y += Math.sin(Math.PI * t) * 26
    shot.position.addScaledVector(across, -side * 55 * Math.sin(Math.PI * t))
    shot.lookAt(aim)
    const count = Math.ceil(t * path.length)
    while (recorded < count) path[recorded++].copy(shot.position)
    trail.count = count
    for (let i = 0; i < count; i++) {
      streak.position.copy(path[count - 1 - i])
      streak.position.y += i * 0.09
      streak.quaternion.copy(camera.quaternion)
      streak.scale.setScalar(9 + i * 0.36)
      trail.setMatrixAt(i, streak.matrix.compose(streak.position, streak.quaternion, streak.scale))
    }
    trail.instanceMatrix.needsUpdate = true
    if (t >= 1) {
      fx(shot.position)
      if (escaped) return finish('MISSILE ' + escaped)
      const damage = [14, 22, 28][ops.level] ?? 22
      hp -= damage
      hurt = 1
      return finish('IMPACT  /  HULL −' + damage + '%')
    }
    dot(shot.position, escaped ? '#bcffdd' : '#ff4129')
    tag.hidden = !!escaped
    if (!escaped) {
      guide(tag, shot.position)
      tag.textContent = (duration - age).toFixed(1) + ' S'
    }
    prompt = escaped
      ? 'MISSILE ' + escaped + (escaped === 'EVADED' ? '  /  RELEASE BANK' : '')
      : 'MISSILE  /  HOLD Q OR E TO BANK  ·  CLICK TO INTERCEPT' +
        (counterReady <= 0 ? '  ·  X JAM' : '')
  }
  function aimedAt(ray) {
    if (!active || escaped) return null
    const distance = shot.position.distanceTo(ray.origin)
    return ray.distanceToPoint(shot.position) < 4 + distance * 0.032 ? shot.position : null
  }
  function intercept() {
    fx(shot.position)
    finish('MISSILE INTERCEPTED')
  }
  return {
    step,
    reset,
    hide,
    aimedAt,
    intercept,
    get prompt() {
      return prompt
    },
    get danger() {
      return active && !escaped
    },
  }
})()
