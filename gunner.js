// Mouse fire uses the actual view ray. Space retains the assisted drone lock.
const gunner = (() => {
  const sight = $('gunnerSight'),
    cursor = new T.Vector2(),
    ray = new T.Raycaster()
  let held = false,
    zoom = false,
    queued = false,
    tracking = false,
    hitUntil = -1
  const available = () =>
    state === 'play' && mode < 5 && $('viewer').hidden && !$('lobby').open && $('dispatch').hidden
  function reset() {
    held = zoom = queued = tracking = false
    hitUntil = -1
    sight.hidden = true
    $('aim').hidden = false
    renderer.domElement.style.cursor = ''
  }
  function point(e) {
    if (!available()) return
    const bounds = renderer.domElement.getBoundingClientRect()
    cursor.set(
      (2 * (e.clientX - bounds.left)) / bounds.width - 1,
      1 - (2 * (e.clientY - bounds.top)) / bounds.height,
    )
    tracking = true
  }
  renderer.domElement.addEventListener('mousemove', point)
  renderer.domElement.addEventListener('mousedown', (e) => {
    if (!available()) return
    point(e)
    if (e.button === 0) held = queued = true
    if (e.button === 2) zoom = true
  })
  addEventListener('mouseup', (e) => {
    if (e.button === 0) held = false
    if (e.button === 2) zoom = false
  })
  renderer.domElement.addEventListener('contextmenu', (e) => {
    if (available()) e.preventDefault()
  })
  addEventListener('blur', reset)
  function update() {
    if (!available()) {
      reset()
      return
    }
    if (!tracking) return
    renderer.domElement.style.cursor = 'none'
    sight.hidden = false
    $('aim').hidden = true
    sight.classList.toggle('zoomed', zoom)
    sight.classList.toggle('confirmed', elapsed < hitUntil)
    sight.style.left = (zoom ? 50 : 50 + cursor.x * 50) + '%'
    sight.style.top = (zoom ? 50 : 50 - cursor.y * 50) + '%'
    if (zoom) {
      // Pan the sight toward the mouse position in the unzoomed image.
      const half = Math.tan(T.MathUtils.degToRad((rescueSeat.active ? 72 : first ? 66 : 55) * 0.5))
      const dir = V(cursor.x * half * camera.aspect, cursor.y * half, -1).normalize()
      camera.quaternion.multiply(new T.Quaternion().setFromUnitVectors(V(0, 0, -1), dir))
    }
    camera.updateMatrixWorld()
    ray.setFromCamera(zoom ? { x: 0, y: 0 } : cursor, camera)
  }
  function fire(pos, right) {
    const manual = held || queued
    if (!manual && (!keys.has('Space') || !lockTarget)) return
    if (jam || supply.rounds < 1) {
      queued = false
      return
    }
    if (delay > 0) return
    queued = false
    let target = lockTarget,
      end
    if (manual) {
      target = null
      let best = Infinity
      for (const d of enemies) {
        if (!d.visible || d.position.distanceTo(pos) > 410) continue
        const delta = d.position.clone().sub(ray.ray.origin)
        const range = delta.dot(ray.ray.direction)
        if (range < 0) continue
        const miss = ray.ray.distanceToPoint(d.position)
        if (miss < 5 + range * 0.017 && miss < best) {
          target = d
          best = miss
        }
      }
      const { origin, direction } = ray.ray
      const distance = direction.y < -0.001 ? Math.min(500, -origin.y / direction.y) : 500
      end = ray.ray.at(distance, V())
    }
    const intercept = manual && mode === 2 && flightThreat.aimedAt(ray.ray)
    supply.rounds--
    delay = 0.145
    heat = Math.min(100, heat + 13)
    jam = heat >= 100
    tone(196, 0.18, 0.27)
    noiseHit(0.12, 3100, 0.37)
    noiseHit(0.27, 820, 0.31)
    kick += 0.1
    const origin = rescueSeat.active
      ? rescueSeat.muzzle()
      : pos.clone().addScaledVector(right, supply.rounds % 2 ? 2.8 : -2.8)
    if (!rescueSeat.active) origin.y -= 1.3
    if (intercept) {
      fx(origin, intercept)
      flightThreat.intercept()
      hitUntil = elapsed + 0.18
      return
    }
    fx(origin, target ? target.position : end)
    if (!target) {
      if (end.y < 1) scatter(end, 5, 8)
      return
    }
    hitUntil = elapsed + 0.13
    scatter(target.position, 5, 16)
    if (coop.active)
      coop.shot(target, manual ? Math.atan2(-ray.ray.direction.x, -ray.ray.direction.z) : yaw)
    if (!coop.guest && --target.hp === 0) {
      breakDrone(target.position)
      fx(target.position)
      target.visible = false
      kills++
      if (target === lockTarget) {
        lockTarget = null
        $('target').hidden = true
      }
    }
  }
  return {
    update,
    fire,
    reset,
    get aim() {
      return tracking && !zoom ? cursor : null
    },
    get zoom() {
      return zoom
    },
    get shooting() {
      return held || queued
    },
  }
})()

// Last Light shares the pilot's hull, stores, weapons and extraction checks.
const rescueSeat = (() => {
  let enabled = false,
    pan = 0,
    tilt = 0,
    depression = 0,
    rig,
    weapon,
    frame
  const active = () => enabled && mode === 2 && state === 'play'
  function hide() {
    if (rig) rig.visible = false
  }
  function reset() {
    enabled = false
    pan = tilt = depression = 0
    hide()
  }
  function toggle() {
    gunner.reset()
    if (enabled) return reset()
    enabled = true
    if (!rig) build()
  }
  function build() {
    rig = group()
    const steel = 0x37434a,
      dark = 0x141c22,
      rim = 0x788585
    frame = group(rig)
    for (const s of [-1, 1]) {
      box(frame, steel, s * 1.24, 0, -1, 0.26, 1.8, 0.16)
      box(frame, dark, s * 1.11, 0, -1, 0.035, 1.8, 0.19)
      for (let i = -6; i <= 6; i++) oval(frame, rim, s * 1.15, i * 0.113, -0.91, 0.012, 0.012, 0.007)
      rod(frame, rim, V(s * 1.08, -0.28, -0.94), V(s * 1.08, 0.28, -0.94), 0.022)
      for (const y of [-0.28, 0.28]) box(frame, steel, s * 1.13, y, -0.94, 0.14, 0.05, 0.07)
      box(frame, steel, 0, s * 0.76, -1, 2.4, 0.18, 0.18)
      box(frame, dark, 0, s * 0.67, -1, 2.4, 0.036, 0.19)
    }
    for (let i = -9; i <= 9; i++)
      box(frame, 0xe9a737, i * 0.12, -0.704, -0.902, 0.058, 0.055, 0.01).rotation.z = -0.52
    batch(frame)
    weapon = group(rig)
    box(weapon, steel, 0, 0, -0.43, 0.23, 0.24, 0.84)
    box(weapon, dark, 0, 0.126, -0.43, 0.19, 0.044, 0.82)
    box(weapon, 0x49503d, -0.24, -0.06, -0.46, 0.23, 0.32, 0.39)
    box(weapon, 0x30382b, -0.24, 0.093, -0.46, 0.25, 0.025, 0.4)
    box(weapon, dark, -0.24, 0.105, -0.46, 0.19, 0.012, 0.23)
    for (const x of [-0.082, 0.082]) {
      box(weapon, rim, x, 0.15, -0.45, 0.009, 0.008, 0.69)
      for (const z of [-0.17, -0.64, -0.75]) oval(weapon, dark, x, 0.15, z, 0.012, 0.005, 0.012)
    }
    for (let i = 0; i < 9; i++) {
      box(weapon, steel, 0, 0.158, -0.22 - i * 0.047, 0.114, 0.022, 0.032)
      const x = -0.105 - i * 0.026,
        y = 0.134 + 0.04 * Math.sin(i * 0.42)
      rod(weapon, 0xb49155, V(x, y, -0.36), V(x, y, -0.54), 0.012)
      rod(weapon, dark, V(x, y, -0.4), V(x, y, -0.438), 0.013)
      rod(weapon, 0x765738, V(x, y, -0.358), V(x, y, -0.365), 0.013)
    }
    rod(weapon, dark, V(0, 0, -0.83), V(0, 0, -1.62), 0.04)
    for (let i = 0; i < 8; i++)
      rod(weapon, steel, V(0, 0, -0.84 - i * 0.046), V(0, 0, -0.87 - i * 0.046), 0.064)
    rod(weapon, steel, V(0, 0, -1.51), V(0, 0, -1.64), 0.055)
    box(weapon, dark, 0, 0.075, -1.42, 0.02, 0.1, 0.037)
    batch(weapon)
    hide()
  }
  function course(pos, goal, turnInput, dt) {
    const delta = V(goal.x - pos.x, 0, goal.z - pos.z)
    const distance = delta.length()
    // Leave clearance for the winch beside the cabin.
    const heading = distance > 3 ? Math.atan2(-delta.x, -delta.z) : yaw
    const error = heading - yaw
    const turn = clamp(Math.atan2(Math.sin(error), Math.cos(error)) * 3, -1.45, 1.45)
    const cruise = clamp((distance - 5) * 0.88, 0, rescued ? 83 : 70) * Math.max(0, Math.cos(error))
    const desired = delta.normalize().multiplyScalar(cruise)
    desired.y = clamp(46 + 28 * T.MathUtils.smoothstep(distance, 55, 200) - pos.y, -18, 14)
    pan = clamp(pan + turnInput * dt * 1.8, -Math.PI, Math.PI)
    tilt = clamp(tilt + axis('W', 'S') * dt * 1.3, -1, 1.2)
    depression = T.MathUtils.damp(
      depression,
      0.1 + 0.69 * (1 - T.MathUtils.smoothstep(distance, 32, 130)),
      4,
      dt,
    )
    return { turn, velocity: desired }
  }
  function view(pos, right) {
    camera.position.copy(pos).addScaledVector(right, 2.3)
    camera.position.y += body.position.y
    camera.rotation.set(clamp(tilt - depression, -1.48, 1.3), yaw + pan, bank * 0.32, 'YXZ')
    frame.scale.x = camera.aspect / (16 / 9)
    rig.visible = !gunner.zoom
    rig.position.copy(camera.position)
    rig.quaternion.copy(camera.quaternion)
    const aim = gunner.aim
    weapon.position.set(0.16, -0.51, -0.34 + Math.min(kick, 0.18) * 0.5)
    weapon.rotation.set(0.12 + (aim?.y || 0) * 0.37, 0.09 - (aim?.x || 0) * 0.65, 0, 'YXZ')
  }
  function muzzle() {
    return weapon.localToWorld(V(0, 0, -1.64))
  }
  function center() {
    pan = tilt = 0
  }
  return {
    reset,
    hide,
    toggle,
    center,
    course,
    view,
    muzzle,
    get active() {
      return active()
    },
    get bearing() {
      return active() ? yaw + pan : yaw
    },
  }
})()
