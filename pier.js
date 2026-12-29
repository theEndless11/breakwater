// North Pier sits beyond the dock district's pedestrian boundary.
function createPier(city) {
  const pier = group(city, -3, 0, -53)
  const pad = group(pier)
  const steel = 0x4c5658,
    rubber = 0x263032,
    yellow = 0xe6aa41
  const lane = new T.MeshBasicMaterial({ color: 0x7cf8c7 })
  const lamps = new T.MeshBasicMaterial({ color: 0xffce78 })
  box(pad, steel, 0, -0.37, -13, 38, 0.74, 12.2)
  for (let i = -9; i <= 9; i++) {
    box(pad, rubber, i * 2, 0.008, -13, 0.018, 0.006, 12)
    box(pad, yellow, i * 2, 0.016, -17.8, 1.4, 0.015, 0.16)
    if (i % 2) {
      box(pad, rubber, i * 2, 0.24, -18.3, 0.19, 0.48, 0.19)
      box(pad, lamps, i * 2, 0.5, -18.3, 0.19, 0.08, 0.19)
    }
  }
  // Silhouettes on the far quay break up the skyline behind the rotors.
  box(pad, rubber, 0, -0.42, -20.4, 40, 0.7, 3)
  for (const [x, paint] of [
    [-9, 0x763e34],
    [-2.8, 0x304854],
    [3.4, 0x584841],
    [9.6, 0x426265],
  ]) {
    box(pad, paint, x, 1.18, -20.4, 6, 2.5, 2.45)
    for (let i = -9; i <= 9; i++) box(pad, paint, x + i * 0.306, 1.18, -19.15, 0.14, 2.24, 0.08)
    box(pad, steel, x, 2.4, -19.14, 6.02, 0.085, 0.12)
    box(pad, yellow, x - 2.5, 1.88, -19.09, 0.36, 0.29, 0.02)
  }
  // Keep the ramp anchored on the apron, clear of the playable footpath.
  const slope = 0.115
  const ramp = group(pad, 0, 0.32, -5.24)
  ramp.rotation.x = slope
  box(ramp, steel, 0, -0.046, 0, 2.24, 0.092, 5.52)
  for (let i = -8; i <= 8; i++) box(ramp, rubber, 0, 0.006, i * 0.3, 1.86, 0.018, 0.053)
  for (const s of [-1, 1]) {
    box(ramp, yellow, s, 0.015, 0, 0.1, 0.023, 5.28)
    for (let k = -1; k <= 1; k++) {
      rod(ramp, steel, V(s * 1.07, 0, k * 1.9), V(s * 1.07, 0.87, k * 1.9), 0.035)
      box(ramp, lamps, s * 1.07, 0.9, k * 1.9, 0.09, 0.07, 0.09)
    }
    rod(ramp, yellow, V(s * 1.07, 0.85, -1.9), V(s * 1.07, 0.85, 1.9), 0.038)
  }
  bakeVehicle(pad)

  const pickup = group(pier)
  const ring = mesh(pickup, new T.RingGeometry(3.29, 3.55, 80), lane, 0, 0.035, 0)
  ring.rotation.x = -Math.PI / 2
  const pulses = []
  for (let i = 0; i < 3; i++) {
    const arrow = group(pickup, 0, 0.042, 1.45 - i * 1.24)
    const paint = lane.clone()
    for (const s of [-1, 1]) {
      box(arrow, paint, 0.47 * s, 0, 0, 1.18, 0.014, 0.22).rotation.y = -s * 0.59
    }
    pulses.push(paint)
  }

  // The rescue flight and street pickup share the same airframe, glass and decals.
  // Clone the transform hierarchy only, so flying later cannot rotate this aircraft.
  const rescue = body.clone()
  pickup.add(rescue)
  rescue.visible = true
  const blades = rescue.children[body.children.indexOf(rotor)]
  const fan = rescue.children[body.children.indexOf(tail)]
  const size = 0.76
  rescue.scale.setScalar(size)
  const paint = document.createElement('canvas')
  paint.width = paint.height = 128
  const ctx = paint.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#020913')
  gradient.addColorStop(0.53, '#020913b5')
  gradient.addColorStop(1, '#02091300')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const shadow = mesh(
    pickup,
    new T.PlaneGeometry(11, 6),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(paint),
      transparent: true,
      depthWrite: false,
    }),
    0,
    0.03,
    -9.9,
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.rotation.z = 0.29
  const wash = mesh(
    pickup,
    new T.RingGeometry(0.94, 1, 64),
    new T.MeshBasicMaterial({
      color: 0xc8cdbe,
      transparent: true,
      depthWrite: false,
    }),
    0,
    0.045,
    -9.9,
  )
  wash.rotation.x = -Math.PI / 2
  pickup.visible = false
  let arrival = 0
  function update(t, active) {
    if (!active) {
      pickup.visible = false
      return
    }
    if (!pickup.visible) arrival = t
    pickup.visible = true
    const air = 1 - T.MathUtils.smoothstep(t - arrival, 0, 2.7)
    rescue.position.set(0.69 - air, 2.3 * size + air * 6.8, -9.9 - air * 2)
    rescue.rotation.set(0.027 + 0.066 * air, 1.86 + 0.2 * air, 0.038 * air, 'YXZ')
    blades.rotation.y = t * 33
    fan.rotation.x = t * 47
    shadow.material.opacity = 0.84 - 0.55 * air
    const pulse = (t * 0.88) % 1
    wash.scale.setScalar(2.6 + pulse * 4.2)
    wash.material.opacity = 0.13 * Math.sin(pulse * Math.PI) * (1 - air)
    for (let i = 0; i < pulses.length; i++) {
      pulses[i].color.copy(lane.color).multiplyScalar(0.56 + 0.42 * Math.sin(6 * t - i * 1.16))
    }
  }
  return { update }
}
