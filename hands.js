// Gloves, sleeves and gun parts shared by every first-person weapon.
const handKit = (() => {
  const carbon = 0x242a30,
    steel = 0x505761,
    edge = 0x787c7c,
    dark = 0x11171b
  const fabric = 0x66634f,
    web = 0x908267,
    hide = 0x574f42,
    thread = 0xb5a88c
  // Closed loft along a path, with elliptical or rounded rectangular sections.
  function loft(parent, color, from, to, rings, power = 1, fold = 0, count = 16) {
    const axis = to.clone().sub(from),
      len = axis.length()
    const coords = [],
      indices = [],
      signed = (x) => Math.sign(x) * Math.pow(Math.abs(x), power)
    rings.forEach(([t, w, h = w, dx = 0, dy = 0], j) => {
      for (let i = 0; i < count; i++) {
        const a = (i * 2 * Math.PI) / count
        const noise = fold * Math.sin(a * 3 + 1.42 * j) * Math.cos(a * 5 - j * 0.31)
        coords.push(
          dx + signed(Math.cos(a)) * (w + noise),
          dy + signed(Math.sin(a)) * (h + noise),
          len * t + noise * 0.9,
        )
        if (j) {
          const c = j * count + i,
            d = j * count + ((i + 1) % count)
          indices.push(c - count, d - count, c, d - count, d, c)
        }
      }
    })
    const last = (rings.length - 1) * count
    for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, last, last + i, last + i + 1)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const m = mesh(parent, geo, color, ...from.toArray())
    m.quaternion.setFromUnitVectors(V(0, 0, 1), axis.normalize())
    return m
  }
  function casing(parent, color, x, y, z, w, h, l, power = 0.38) {
    const r = Math.min(0.004 / l, 0.22)
    return loft(
      parent,
      color,
      V(x, y, z - l / 2),
      V(x, y, z + l / 2),
      [
        [0, w * 0.45, h * 0.45],
        [r, w * 0.5, h * 0.5],
        [1 - r, w * 0.5, h * 0.5],
        [1, w * 0.45, h * 0.45],
      ],
      power,
    )
  }
  function digit(parent, points, r) {
    for (let i = 1; i < points.length; i++) {
      const a = V(...points[i - 1]),
        b = V(...points[i])
      const f = r * (1 - 0.055 * i)
      loft(
        parent,
        hide,
        a,
        b,
        [
          [0, f * 0.87],
          [0.18, f],
          [0.74, f],
          [1, f * 0.89],
        ],
        0.8,
        0,
        10,
      )
      oval(parent, hide, b.x, b.y, b.z, f * 0.92, f * 0.92, f * 0.92)
    }
  }
  function cuff(parent, elbow, wrist) {
    const at = (t) => elbow.clone().lerp(wrist, t)
    const rings = []
    for (let i = 0; i <= 34; i++) {
      const t = i / 34,
        base = 0.082 - 0.025 * t + 0.004 * Math.sin(i * 1.82) + 0.002 * Math.cos(i * 3)
      rings.push([t, base, base * 0.93])
    }
    loft(parent, fabric, elbow, wrist, rings, 0.94, 0.004, 26)
    loft(
      parent,
      hide,
      at(0.78),
      at(0.99),
      [
        [0, 0.058],
        [0.06, 0.063],
        [0.32, 0.062],
        [0.78, 0.056],
        [1, 0.05],
      ],
      0.9,
      0.001,
    )
    for (const t of [0.79, 0.82, 0.94])
      rod(parent, carbon, at(t), at(t + 0.014), t > 0.9 ? 0.058 : 0.064)
    loft(
      parent,
      web,
      at(0.86),
      at(0.94),
      [
        [0, 0.06],
        [0.12, 0.062],
        [0.86, 0.061],
        [1, 0.058],
      ],
      0.87,
    )
  }
  // Weld an assembly into one draw and give it a fine woven grain.
  function finish(assembly) {
    bakeVehicle(assembly)
    assembly.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.color) return
      o.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, metalness: 0.07 })
      o.material.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 surface;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nsurface=position;',
          )
        shader.fragmentShader =
          'varying vec3 surface;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec3 n=fract(floor(surface*680.)*vec3(.1031,.1030,.0973));
          n+=dot(n,n.yzx+33.33);
          float weave=fract((n.x+n.y)*n.z);
          diffuseColor.rgb*=.90+.2*weave;
        `,
          )
      }
    })
  }
  return { carbon, steel, edge, dark, web, hide, thread, loft, casing, digit, cuff, finish }
})()

// First-person mesh in camera space, forward along -Z. Keep the support arm
// and magazine independent so they can move without rebuilding the geometry.
function createViewmodel(eye, scoped = false, look = eye) {
  const gun = group(eye),
    frame = group(gun),
    support = group(gun),
    mag = group(gun)
  const { carbon, steel, edge, dark, web, hide, thread, loft, casing, digit, cuff, finish } = handKit
  const left = V(-0.105, -0.055, -0.161),
    elbow = V(-0.47, -0.31, 0.175)
  cuff(support, elbow, left)
  loft(
    support,
    hide,
    left,
    V(-0.055, -0.008, -0.302),
    [
      [0, 0.043, 0.049],
      [0.22, 0.044, 0.054],
      [0.58, 0.039, 0.061],
      [0.84, 0.032, 0.052],
      [1, 0.011, 0.026],
    ],
    0.78,
    0.001,
  )
  // Palm follows the underside. Four fingers turn up around the far side.
  oval(support, hide, -0.019, -0.054, -0.241, 0.075, 0.033, 0.066)
  for (let i = 0; i < 4; i++) {
    const z = -0.29 + i * 0.03,
      y = -0.053 - Math.abs(i - 1) * 0.003
    digit(
      support,
      [
        [-0.055, y, z],
        [0.009, y - 0.012, z],
        [0.049, y, z],
        [0.061, -0.016, z],
        [0.056, 0.009 - i * 0.004, z],
      ],
      0.017,
    )
    const pad = oval(support, carbon, -0.085 - i * 0.007, y + 0.018, z, 0.012, 0.022, 0.014)
    pad.rotation.y = -0.2
    oval(support, web, pad.position.x - 0.006, y + 0.018, z, 0.007, 0.015, 0.01)
  }
  digit(
    support,
    [
      [-0.109, -0.019, -0.195],
      [-0.089, 0.026, -0.209],
      [-0.072, 0.046, -0.251],
      [-0.058, 0.046, -0.292],
    ],
    0.024,
  )
  rod(support, web, V(-0.092, 0.044, -0.216), V(-0.08, 0.058, -0.249), 0.008)
  rod(support, thread, V(-0.112, 0.001, -0.202), V(-0.105, 0.006, -0.232), 0.0014)
  // A stitched wrist tab and black composite guards.
  const strap = group(support)
  const long = left.clone().sub(elbow).normalize()
  const normal = V(0, 0.67, 1).projectOnPlane(long).normalize()
  const tangent = V().crossVectors(long, normal)
  strap.position.copy(elbow).lerp(left, 0.86).addScaledVector(normal, 0.058)
  strap.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(tangent, long, normal))
  casing(strap, carbon, 0, 0, 0, 0.085, 0.081, 0.025)
  for (const [z, r, c] of [
    [0.008, 0.045, dark],
    [0.014, 0.041, steel],
    [0.017, 0.038, carbon],
    [0.019, 0.031, dark],
  ]) {
    rod(strap, c, V(0, 0, z), V(0, 0, z + 0.005), r)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    box(
      strap,
      i % 3 ? edge : thread,
      0.027 * Math.sin(a),
      0.027 * Math.cos(a),
      0.0245,
      0.002,
      0.005,
      0.001,
    ).rotation.z = -a
  }
  rod(strap, thread, V(0, 0, 0.025), V(-0.015, 0.009, 0.025), 0.0017)
  rod(strap, thread, V(0, 0, 0.025), V(0.014, 0.018, 0.025), 0.0016)
  rod(strap, 0xff8044, V(0, 0, 0.026), V(0.007, -0.023, 0.026), 0.001)
  for (const s of [-1, 1])
    for (const j of [-1, 1])
      rod(strap, steel, V(s * 0.034, j * 0.032, 0.01), V(s * 0.034, j * 0.032, 0.014), 0.003)
  cuff(frame, V(0.254, -0.245, 0.391), V(0.074, -0.087, 0.179))
  oval(frame, hide, 0.055, -0.073, 0.137, 0.062, 0.062, 0.076)
  for (let i = 0; i < 3; i++) {
    const y = -0.074 - i * 0.026
    digit(
      frame,
      [
        [0.093, y, 0.15],
        [0.08, y, 0.107],
        [0.038, y, 0.075],
        [-0.012, y, 0.09],
      ],
      0.016,
    )
    oval(frame, carbon, 0.093, y, 0.121, 0.017, 0.015, 0.02)
  }
  digit(
    frame,
    [
      [0.089, -0.054, 0.138],
      [0.086, -0.032, 0.082],
      [0.062, -0.03, 0.038],
      [0.038, -0.032, 0.027],
    ],
    0.018,
  )
  digit(
    frame,
    [
      [0.041, -0.065, 0.164],
      [-0.015, -0.035, 0.138],
      [-0.055, -0.028, 0.105],
    ],
    0.021,
  )

  // Layered receiver, rear cap, carry rail, hardware and fore-end.
  casing(frame, carbon, 0, 0.006, 0.035, 0.094, 0.099, 0.347, 0.49)
  casing(frame, steel, 0, 0.021, 0.045, 0.097, 0.057, 0.287, 0.61)
  casing(frame, carbon, 0, 0.007, 0.193, 0.102, 0.096, 0.036, 0.72)
  casing(frame, dark, 0, 0.007, 0.213, 0.079, 0.08, 0.012, 0.77)
  casing(frame, carbon, 0, 0.005, 0.279, 0.064, 0.067, 0.138, 0.83)
  casing(frame, steel, 0, 0.005, 0.233, 0.072, 0.079, 0.013, 0.8)
  casing(frame, carbon, 0, -0.036, 0.017, 0.084, 0.05, 0.237)
  casing(frame, carbon, 0, -0.092, 0.133, 0.069, 0.128, 0.07).rotation.x = -0.27
  casing(frame, steel, 0, -0.048, -0.073, 0.087, 0.07, 0.117)
  casing(mag, dark, 0, -0.146, -0.082, 0.071, 0.163, 0.097).rotation.x = 0.15
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      casing(mag, carbon, s * 0.034, -0.14, -0.115 + j * 0.023, 0.006, 0.123, 0.012).rotation.x = 0.15
    casing(frame, dark, s * 0.048, 0.019, 0.049, 0.004, 0.031, 0.148)
    casing(frame, edge, s * 0.051, 0.021, 0.091, 0.008, 0.015, 0.054)
    for (const z of [-0.101, -0.05, 0.027, 0.145]) {
      rod(frame, steel, V(s * 0.044, -0.012, z), V(s * 0.052, -0.012, z), 0.008)
      rod(frame, dark, V(s * 0.052, -0.012, z), V(s * 0.053, -0.012, z), 0.004)
    }
    casing(frame, dark, s * 0.053, 0.041, 0.181, 0.037, 0.019, 0.023)
    for (let i = 0; i < 6; i++)
      box(frame, steel, s * 0.065, 0.041, 0.172 + i * 0.003, 0.011, 0.017, 0.0015)
  }
  casing(frame, 0x786c54, 0, 0.005, -0.279, 0.091, 0.094, 0.315, 0.65)
  casing(frame, carbon, 0, 0.004, -0.435, 0.089, 0.096, 0.021, 0.64)
  for (let j = 0; j < 8; j++) {
    for (const s of [-1, 1]) {
      casing(frame, dark, s * 0.045, 0.009, -0.15 - j * 0.036, 0.004, 0.016, 0.026)
      casing(frame, hide, s * 0.039, 0.038, -0.15 - j * 0.036, 0.008, 0.011, 0.026)
    }
  }
  rod(frame, dark, V(0, 0.005, -0.431), V(0, 0.005, -0.622), 0.019)
  rod(frame, carbon, V(0, 0.005, -0.58), V(0, 0.005, -0.701), 0.031)
  for (let j = 0; j < 5; j++)
    rod(frame, steel, V(0, 0.005, -0.585 - j * 0.009), V(0, 0.005, -0.588 - j * 0.009), 0.032)
  casing(frame, dark, 0, 0.057, -0.12, 0.058, 0.019, 0.616)
  for (let i = 0; i < 31; i++) {
    const z = 0.173 - i * 0.0196
    box(frame, carbon, 0, 0.068, z, 0.064, 0.012, 0.012)
    box(frame, steel, 0, 0.074, z + 0.005, 0.062, 0.0015, 0.002)
  }
  const sight = group(frame, 0, 0.156, -0.02)
  casing(sight, carbon, 0, -0.064, 0, 0.105, 0.042, 0.122)
  casing(sight, dark, 0, -0.046, 0, 0.093, 0.02, 0.112)
  // A rounded window preserves the reticle's sightline at full aim.
  const arc = new T.Shape()
  function arch(path, r) {
    path.moveTo(-r, -0.045)
    path.lineTo(-r, 0.008)
    path.bezierCurveTo(-r, r * 1.18, r, r * 1.18, r, 0.008)
    path.lineTo(r, -0.045)
    path.closePath()
    return path
  }
  arch(arc, 0.055)
  const hole = new T.Shape()
  hole.moveTo(-0.045, -0.035)
  hole.lineTo(0.045, -0.035)
  hole.lineTo(0.045, 0.008)
  hole.bezierCurveTo(0.045, 0.052, -0.045, 0.052, -0.045, 0.008)
  hole.closePath()
  arc.holes.push(hole)
  mesh(
    sight,
    new T.ExtrudeGeometry(arc, {
      depth: 0.054,
      bevelThickness: 0.002,
      bevelSize: 0.0015,
      bevelSegments: 3,
    }),
    carbon,
    0,
    0,
    -0.027,
  )
  for (const s of [-1, 1]) {
    rod(sight, steel, V(s * 0.054, -0.022, 0), V(s * 0.065, -0.022, 0), 0.018)
    rod(sight, dark, V(s * 0.065, -0.022, 0), V(s * 0.067, -0.022, 0), 0.013)
    casing(sight, steel, s * 0.026, -0.063, 0.058, 0.031, 0.021, 0.007)
    box(sight, edge, s * 0.026, -0.063, 0.062, 0.014, 0.002, 0.003)
  }
  box(sight, edge, 0.026, -0.063, 0.062, 0.002, 0.014, 0.003)
  if (scoped) sight.removeFromParent()
  const muzzle = group(gun, 0, 0.005, -0.705)
  // Weld individual parts once, with separate moving groups for reloads.
  for (const assembly of [frame, support, mag]) finish(assembly)
  const lens = mesh(
    gun,
    new T.ShapeGeometry(hole),
    new T.MeshBasicMaterial({ color: 0x5bdcfa, transparent: true, opacity: 0.055, depthWrite: false }),
    0,
    0.156,
    -0.02,
  )
  const dot = oval(
    gun,
    new T.MeshBasicMaterial({ color: 0xff7241 }),
    0,
    0.156,
    0.014,
    0.0014,
    0.0014,
    0.0014,
  )
  // Integrate exact damped spring motion, even when a frame spans most of a shot.
  const { damp, smoothstep, clamp } = T.MathUtils
  function spring(decay, omega) {
    let x = 0,
      v = 0
    return {
      impulse(amount) {
        v += amount
      },
      reset() {
        x = v = 0
      },
      step(dt) {
        const k = Math.exp(-decay * dt),
          c = Math.cos(omega * dt),
          s = Math.sin(omega * dt)
        const a = (v + decay * x) / omega
        v = k * (v * c - (omega * x + decay * a) * s)
        return (x = k * (x * c + a * s))
      },
    }
  }
  const shoulder = spring(25, 29),
    barrel = spring(19, 26),
    twist = spring(18, 34)
  // Spent cases rotate through the right edge of the frame. Keep the pool
  // attached to the gun so it disappears with the rest of the viewmodel.
  const caseGeometry = new T.CylinderGeometry(0.0058, 0.0061, 0.036, 8)
  const brass = new T.MeshStandardMaterial({ color: 0xc49244, metalness: 0.38, roughness: 0.31 })
  const cases = Array.from({ length: 3 }, () => {
    const shell = new T.Mesh(caseGeometry, brass)
    gun.add(shell)
    shell.visible = false
    return { shell, velocity: V(), age: 0 }
  })
  let stride = 0,
    movement = 0,
    sprint = 0,
    time = 0,
    shot = 0,
    lift = 0,
    previousYaw = 0,
    previousPitch = 0,
    swayX = 0,
    swayY = 0,
    aimWeight = 0
  function kick(reset = false) {
    if (reset) {
      shoulder.reset()
      barrel.reset()
      twist.reset()
      for (const c of cases) c.shell.visible = false
      stride = movement = sprint = time = shot = lift = swayX = swayY = aimWeight = 0
      return
    }
    const force = 1 - 0.42 * aimWeight
    const side = Math.sin(++shot * 2.38) * force
    shoulder.impulse(3.7 * force)
    barrel.impulse(2.65 * force)
    twist.impulse(1.1 * side)
    const c = cases[shot % cases.length]
    c.shell.position.set(0.063, 0.022, 0.072)
    c.velocity.set(1.68 + 0.25 * side, 1.43 + 0.2 * side, 0.49)
    c.shell.rotation.set(1.2, 0, side)
    c.shell.visible = true
    c.age = 0
    // The impulse begins on the same frame as the light and sound.
    gun.position.z += 0.018 * force
    gun.rotation.x += 0.014 * force
    gun.rotation.z += 0.006 * side
  }
  function animate(dt, aim, load, recoil, run, moving = true) {
    const yaw = look.rotation.y,
      pitch = look.rotation.x
    const dx = time ? previousYaw - yaw : 0,
      dy = time ? previousPitch - pitch : 0
    previousYaw = yaw
    previousPitch = pitch
    time += dt
    for (const c of cases) {
      if (!c.shell.visible) continue
      c.age += dt
      c.shell.visible = gun.visible && c.age < 0.21
      c.shell.position.addScaledVector(c.velocity, dt)
      c.velocity.y -= dt * 9.81
      c.shell.rotation.x += dt * 23
      c.shell.rotation.z += dt * 41
    }
    // Lag the model a few millimetres during a turn. Ease it to zero while aiming.
    swayX = clamp(swayX * Math.exp(-15 * dt) + dx * 0.043, -0.024, 0.024)
    swayY = clamp(swayY * Math.exp(-15 * dt) + dy * 0.033, -0.018, 0.018)
    movement = damp(movement, moving ? 1 : 0, 13, dt)
    sprint = damp(sprint, run && moving && load <= 0 ? 1 : 0, 13, dt)
    stride += dt * movement * (5.8 + 3.7 * sprint)
    const swing = Math.sin(stride) * movement,
      rise = Math.sin(2 * stride) * movement
    const breath = Math.sin(time * 1.97),
      jog = 1 + 1.7 * sprint
    const pull = shoulder.step(dt),
      climb = barrel.step(dt),
      roll = twist.step(dt)
    // Time the reach, withdrawal and return around the inventory timer.
    const remaining = Math.max(0, load)
    const progress = clamp(1 - remaining / 1.37, 0, 1)
    const reach = smoothstep(progress, 0.04, 0.26) - smoothstep(progress, 0.76, 0.96)
    const remove = smoothstep(progress, 0.28, 0.5) - smoothstep(progress, 0.6, 0.74)
    const seat = smoothstep(progress, 0.7, 0.75) - smoothstep(progress, 0.75, 0.82)
    lift = damp(lift, remaining > 0.24 ? 1 : 0, 19, dt)
    aimWeight = aim * (1 - lift)
    const free = 1 - aimWeight
    gun.position.set(
      free * (0.196 + swing * 0.013 * jog - swayX - sprint * 0.046 - lift * 0.085),
      -0.156 +
        free * (-0.061 + rise * 0.0055 * jog + 0.0025 * breath + swayY - sprint * 0.039) +
        0.039 * lift +
        0.013 * seat -
        0.005 * recoil,
      -0.59 + pull + 0.022 * aimWeight + 0.029 * sprint + 0.073 * lift,
    )
    gun.rotation.set(
      climb - 0.144 * sprint + 0.094 * lift + free * (swayY + rise * 0.011),
      free * (-0.044 + swayX - swing * 0.012 - sprint * 0.27 - lift * 0.24) + roll * 0.32,
      -0.82 * lift - 0.27 * sprint + free * (swing * 0.021 * jog + swayX * 0.86) + roll,
    )
    mag.position.set(-remove * 0.018, -remove * 0.235 + 0.007 * seat, -remove * 0.042)
    support.position.set(
      0.013 * reach + mag.position.x,
      -0.113 * reach + mag.position.y - Math.sin(reach * Math.PI) * 0.047,
      0.165 * reach + mag.position.z,
    )
    support.rotation.x = 0.086 * reach
    dot.visible = aimWeight > 0.68 && load <= 0
    lens.material.opacity = 0.065 - 0.042 * aim
  }
  return { gun, muzzle, frame, mag, support, dot, animate, kick }
}
