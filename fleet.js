// Support units use local -Z as forward. Bake all rigid pieces once and share them between instances.
const fleet = (() => {
  const navy = 0x25343f,
    iron = 0x606f76,
    grey = 0x97a6ae,
    black = 0x151d22,
    white = 0xe1e7e5,
    yellow = 0xe8a544
  const steel = vehicleGlass,
    live = group(),
    display = group()
  const cap = (g, c, x, y, z, r, h) => mesh(g, tube, c, x, y, z, r, h, r)
  function submarine() {
    const g = group(live)
    hullSections(
      g,
      0x222c33,
      [
        [-49, 0.04, 0, 0.1],
        [-48, 2.8, 0, 2.8],
        [-45, 4.4, 0, 4.4],
        [-39, 5.9, 0, 5.9],
        [-28, 6.3, 0, 6.3],
        [17, 6.3, 0, 6.3],
        [30, 5.4, 0, 5.4],
        [40, 3.5, 0, 3.5],
        [48, 1.6, 0, 1.6],
        [50, 0.1, 0, 0.1],
      ],
      1,
    )
    box(g, navy, 0, 6, -3, 3.6, 0.64, 57)
    hullSections(
      g,
      0x28333a,
      [
        [-20, 0.05, 8, 0.1],
        [-18, 1.7, 9, 4],
        [-15, 2.1, 9, 4.2],
        [-10, 2.1, 9, 4.2],
        [-6, 0.5, 9, 4],
        [-5, 0.01, 9, 0.1],
      ],
      0.44,
    )
    box(g, iron, 0, 13, -13, 3.61, 0.4, 8)
    box(g, navy, 0, 10, -14, 17, 0.49, 2.8)
    box(g, navy, 0, 0, 40, 20, 0.56, 4)
    box(g, navy, 0, 0, 40, 0.62, 19, 4.7).rotation.x = 0.38
    for (let i = 0; i < 4; i++) {
      const h = [4, 3, 5, 2][i]
      cap(g, iron, i % 2 ? -0.7 : 0.7, 13 + h / 2, -16 + i * 1.8, 0.18, h)
      cap(g, black, i % 2 ? -0.7 : 0.7, 13 + h, -16 + i * 1.8, 0.28, 0.9)
    }
    for (let i = 0; i < 5; i++) cap(g, black, 0, 6.32, i * 5, 1.28, 0.22)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 20; i++) box(g, black, s * 4.6, 4.37, -25 + i * 2, 1, 0.23, 1.15)
      for (let i = 0; i < 3; i++) box(g, grey, s * 2.11, 11.3, -15 + i * 0.95, 0.06, 1.35, 0.46)
      box(g, s === 1 ? blueLamp : red, s * 2.12, 12.3, -12, 0.18, 0.32, 0.5)
    }
    bakeVehicle(g)
    return g
  }
  function frigate() {
    const g = group(live)
    hullSections(
      g,
      0x566875,
      [
        [-60, 0.08, 3, 0.1],
        [-56, 3, 2, 6],
        [-37, 8, 1, 6],
        [-22, 9, 1, 6],
        [32, 9, 1, 6],
        [53, 8, 1, 6],
        [53.2, 0.01, 1, 0.01],
      ],
      0.27,
    )
    box(g, navy, 0, 7, 7, 16, 0.25, 90)
    for (let i = 0; i < 6; i++) box(g, iron, 0, 7.7 + i, -6, 15 - i * 0.44, 1, 42 - i * 0.2)
    box(g, grey, 0, 14, -16, 14, 4, 15)
    box(g, steel, 0, 16.2, -16, 15, 1.9, 16)
    box(g, iron, 0, 17.5, -16, 16, 0.8, 17)
    for (let i = -3; i <= 3; i++) box(g, grey, i * 2.1, 16.2, -24, 0.17, 2, 0.28)
    for (let i = 0; i < 9; i++) box(g, iron, 0, 18 + i, -12, 6 - i * 0.54, 1, 6 - i * 0.45)
    cap(g, navy, 0, 29, -12, 0.23, 8)
    box(g, grey, 0, 27, -12, 13, 0.38, 2)
    box(g, iron, 0, 31, -12, 7, 0.8, 0.75)
    box(g, red, 0, 33, -12, 0.44, 0.53, 0.44)
    box(g, navy, 0, 15, 1, 8, 6, 8).rotation.x = 0.17
    box(g, black, 0, 18, 1.6, 8.2, 0.7, 8.5)
    box(g, iron, 0, 11, 16, 14, 8, 17)
    box(g, navy, 0, 10, 24.6, 11, 5, 0.3)
    for (let i = 0; i < 8; i++) box(g, iron, 0, 8 + i * 0.62, 24.8, 10, 0.1, 0.1)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 20; i++) box(g, black, s * 7.54, 9, -24 + i * 1.9, 0.18, 0.55, 0.91)
      for (let i = 0; i < 14; i++) box(g, grey, s * 8.45, 7.52, -23 + i * 4, 0.12, 1.2, 0.12)
      box(g, grey, s * 8.45, 8.1, 3, 0.1, 0.1, 52)
      oval(g, white, s * 4.5, 16.4, 13, 1.9, 1.9, 1.9)
      box(g, white, s * 1.5, 7.21, 38, 0.45, 0.12, 5)
      box(g, lights, s * 7.65, 7.36, 46, 0.5, 0.3, 0.5)
    }
    box(g, white, 0, 7.21, 38, 3, 0.12, 0.44)
    mesh(g, new T.RingGeometry(6.4, 6.75, 36), white, 0, 7.21, 38).rotation.x = -Math.PI / 2
    cap(g, iron, 0, 7.4, -37, 4, 1)
    oval(g, grey, 0, 9, -37, 3.6, 2.2, 3.9)
    rod(g, navy, V(0, 9, -37), V(0, 10, -47), 0.24)
    bakeVehicle(g)
    return g
  }
  function transport() {
    const g = group(live)
    hullSections(
      g,
      0x899598,
      [
        [-21, 0.01, -0.3, 0.01],
        [-20, 1.7, 0, 1.3],
        [-17, 2.8, 0.4, 2.55],
        [-12, 3.05, 0.45, 3],
        [9, 3.05, 0.45, 3],
        [15, 1.9, 1.45, 1.9],
        [21, 0.08, 2.65, 0.08],
      ],
      0.89,
    )
    oval(g, steel, 0, 1.42, -17.65, 2.56, 1.05, 2.02)
    box(g, grey, 0, 1.5, -18, 0.15, 1.55, 3.55)
    box(g, iron, 0, 6.5, 16, 1, 11, 5.7).rotation.x = 0.4
    box(g, yellow, 0, 11.1, 18, 0.99, 0.72, 6.2)
    box(g, iron, 0, 11.6, 18, 17, 0.5, 3.66)
    for (const s of [-1, 1]) {
      const wing = group(g)
      wing.rotation.y = -s * 0.23
      box(wing, grey, s * 11, 2.3, -2, 23, 0.52, 4.65)
      box(wing, iron, s * 7, 2.1, -2, 14, 0.75, 6.1)
      box(wing, iron, s * 22.4, 3, -2, 0.25, 2.1, 3.1).rotation.z = -s * 0.22
      box(wing, s === 1 ? blueLamp : red, s * 22.5, 3.9, -2, 0.34, 0.3, 0.6)
      for (const x of [7.6, 15.1]) {
        const z = x * 0.23 - 3.1
        box(g, iron, s * x, 1.1, z, 1.2, 2, 3)
        rod(g, iron, V(s * x, 0, z - 2.4), V(s * x, 0, z + 2.1), 1.45)
        rod(g, black, V(s * x, 0, z - 2.5), V(s * x, 0, z - 2.4), 1.21)
        rod(g, navy, V(s * x, 0, z + 2.1), V(s * x, 0, z + 3.1), 1.1)
        oval(g, grey, s * x, 0, z - 2.5, 0.32, 0.32, 0.43)
      }
      for (let k = 0; k < 10; k++) box(g, navy, s * 3, 1.05, k * 2.1 - 11, 0.14, 0.44, 0.52)
      oval(g, iron, s * 2.86, -1.56, 1, 0.9, 0.75, 6)
      box(g, yellow, s * 3.05, 0.48, 4, 0.05, 0.38, 8)
    }
    bakeVehicle(g)
    return g
  }
  function lorry(medic) {
    const g = group(live),
      paint = medic ? white : 0x536351
    box(g, black, 0, 0.87, 0, 2.45, 0.52, 8)
    box(g, paint, 0, 1.85, -2.6, 2.77, 2.2, 2.65)
    box(g, vehicleGlass, 0, 2.27, -2.87, 2.79, 0.94, 2.18)
    box(g, black, 0, 1.36, -3.95, 1.79, 0.68, 0.11)
    box(g, paint, 0, 2.27, 1.44, 2.88, 2.59, 5.05)
    box(g, iron, 0, 0.93, -4, 2.96, 0.26, 0.23)
    for (const s of [-1, 1]) {
      box(g, whiteLamp, s * 1.07, 1.31, -3.99, 0.52, 0.32, 0.13)
      box(g, red, s * 1.07, 1.32, 4, 0.42, 0.2, 0.15)
      for (const z of [-2.66, 1.33, 2.96]) {
        rod(g, black, V(s, 0.68, z), V(s * 1.58, 0.68, z), 0.69)
        rod(g, iron, V(s * 1.59, 0.68, z), V(s * 1.61, 0.68, z), 0.35)
      }
      if (medic) {
        box(g, 0x3284b2, s * 1.45, 2.45, 1.4, 0.05, 0.42, 1.61)
        box(g, 0x3284b2, s * 1.45, 2.45, 1.4, 0.05, 1.61, 0.42)
      } else for (let i = 0; i < 5; i++) box(g, navy, s * 1.45, 2.31, i - 0.6, 0.07, 2.46, 0.08)
    }
    box(g, medic ? blueLamp : lights, 0, 3.07, -2.5, 1.8, 0.25, 0.41)
    bakeVehicle(g)
    return g
  }
  const sub = submarine(),
    escort = frigate(),
    plane = transport(),
    truck = lorry(false),
    ambulance = lorry(true)
  const twin = sub.clone(),
    wing = plane.clone()
  live.add(twin, wing)
  const wakeMat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D tile; uniform float time; varying vec2 st;
  void main(){
   float v=1.-st.y;
   vec2 q=vec2(st.x,v-time*.072);
   float n=texture2D(tile,q*vec2(.13,.63)).r*.55+texture2D(tile,q*vec2(.5,1.2)).g*.45;
   float f=abs(2.*st.x-1.);
   float line=1.-smoothstep(.02,.055+v*.12,abs(f-(.14+v*.76+n*.054)));
   float churn=(1.-smoothstep(.05,.13+.24*v,f))*smoothstep(.38,.5,v);
   gl_FragColor=vec4(.83,.94,1.,max(line,churn)*smoothstep(0.,.09,v)*(1.-v)*n*.94);
  }`,
  })
  function wake(size, length) {
    const w = mesh(live, new T.PlaneGeometry(size, length), wakeMat, 0, 0.25, 0)
    w.rotation.x = -Math.PI / 2
    return w
  }
  const foam = [wake(71, 191), wake(71, 191), wake(108, 239)]
  const road = group(land)
  box(road, 0x33383b, 435, 4.6, 0, 9, 0.21, 1860)
  for (let i = -50; i <= 50; i++) box(road, white, 435, 4.725, i * 18, 0.2, 0.04, 6)
  bakeVehicle(road)
  const units = [
    [
      sub,
      'S-08',
      'Submarine',
      'Surfaces to transit the channel, then dives below the waves. Its sister vessel travels in the opposite direction.',
      91,
      0,
    ],
    [
      escort,
      'F-31',
      'Escort frigate',
      'Patrols the shipping lane. In Narrow Passage it follows the relief ship through the harbor.',
      113,
      0,
    ],
    [
      plane,
      'CT-42',
      'Heavy airlift',
      'Brings in reserve fuel on Cold Chain. The second pass drops a pallet over the depot.',
      48,
      134,
    ],
    [
      truck,
      'T-6',
      'Supply truck',
      'Moves freight beside the harbor and collects supplies when the generator parts arrive.',
      9,
      11.2,
    ],
    [
      ambulance,
      'M-2',
      'Medical team',
      'Meets the helicopter at the clinic during pickup and at the depot when patients return.',
      9,
      11.2,
    ],
  ]
  const exhibits = units.map(([obj]) => {
    const copy = obj.clone()
    display.add(copy)
    return copy
  })
  display.visible = false
  const chute = group(live)
  mesh(
    chute,
    new T.SphereGeometry(5.7, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    0xf09432,
    0,
    9,
    0,
    1,
    0.62,
    1,
  )
  box(chute, 0x778266, 0, 0, 0, 2.4, 2.2, 2.4)
  for (let i = 0; i < 8; i++)
    rod(
      chute,
      black,
      V(0, 0.9, 0),
      V(Math.cos((i * Math.PI) / 4) * 5.68, 9, Math.sin((i * Math.PI) / 4) * 5.68),
      0.045,
    )
  bakeVehicle(chute)
  let dropped = false,
    groundTime = 0,
    lastStop = -1,
    visitCount = 0
  const flybys = new Set()
  const cycle = (x, d) => ((x % d) + d) % d
  function reset() {
    flybys.clear()
    dropped = false
    lastStop = -1
    groundTime = visitCount = 0
  }
  function tick(dt) {
    const t = elapsed
    const winter = mode === 3
    const dive = (a) => T.MathUtils.smoothstep(a, 13, 20) - T.MathUtils.smoothstep(a, 35, 44)
    // The hull is normally awash, with only its upper casing and sail above the surface.
    for (const [i, v] of [sub, twin].entries()) {
      const phase = cycle(t + i * 25, 55)
      const depth = dive(phase)
      const sign = i ? -1 : 1
      v.position.set(
        i ? -320 : -107,
        -2.35 - 18 * depth + Math.sin(t * 0.9 + i) * 0.21,
        sign * (1520 - cycle(t * 10 + 1119 + i * 185, 3040)),
      )
      const trim = (dive(phase - 0.25) - dive(phase + 0.25)) * 0.68
      v.rotation.set(
        trim + Math.sin(t * 0.55) * 0.006,
        i ? Math.PI : 0,
        Math.sin(t * 0.74) * 0.021,
        'YXZ',
      )
      v.visible = depth < 0.8
      foam[i].visible = depth < 0.16
      foam[i].position.set(v.position.x, 0.25, v.position.z + sign * 51)
    }
    foam[1].rotation.z = Math.PI
    const convoy = mode === 1
    escort.position.set(
      convoy ? 67 : 48,
      0.22 * Math.sin(t * 0.82),
      convoy ? ship.position.z - 80 : 1550 - cycle(t * 12 + 1204, 3100),
    )
    if (!convoy) escort.position.x += 66 * T.MathUtils.smoothstep(escort.position.z, 365, 541)
    escort.rotation.z = Math.sin(t * 0.66) * 0.021
    foam[2].position.set(escort.position.x, 0.31, escort.position.z + 63)
    // The second aircraft overflies the depot at mission second 24.
    plane.position.set(88, 115 + 10 * Math.sin(t * 0.28), 1700 - cycle(t * 103 + 1240, 3400))
    plane.rotation.z = Math.sin(t * 0.42) * 0.14
    wing.position.set(-22, 130, 635 + (12 - cycle(t + 24, 36)) * 95)
    wing.rotation.z = 0.07 * Math.sin(t * 0.36)
    for (const a of [plane, wing]) a.visible = Math.abs(a.position.z) < 1650
    for (const a of [plane, wing]) {
      const range = a.position.distanceTo(heli.position)
      if (range > 440) flybys.delete(a)
      if (range < 285 && !flybys.has(a)) {
        flybys.add(a)
        noiseHit(1.45, 430, 0.36, a.position)
      }
    }
    chute.visible = winter && t >= 24 && t < 38
    if (chute.visible && t - dt < 24) dispatchLog('Transport overhead. Fuel pallet descending at depot.')
    if (chute.visible) {
      const u = (t - 24) / 14
      chute.position.set(-22 + u * 24, 128 - u * 116, 635 + Math.sin(u * 7) * 5)
      chute.rotation.z = 0.11 * Math.sin(t * 2.1)
    }
    if (winter && t >= 38 && !dropped) {
      dropped = true
      supply.reserve += 15
      tone(640, 0.25, 0.1)
      dispatchLog('Airlift received at depot. Reserve +15 fuel.')
    }
    if (winter) {
      if (supply.delivered !== lastStop || visitCount !== supply.visits) {
        groundTime = t
        lastStop = supply.delivered
        visitCount = supply.visits
      }
      // Vehicles shuttle along the strip between the apron and the hangars.
      const arriving = supply.returning || supply.service > 0
      const id = arriving && !supply.returning ? supply.onboard : 2
      const stop = pads[id].p
      const useMedic = (supply.returning && supply.onboard === 0) || id === 0
      const active = useMedic ? ambulance : truck
      truck.visible = ambulance.visible = false
      const local = t - groundTime
      if (arriving || local < 11) {
        active.visible = true
        const u = supply.service > 0 ? supply.service / 3 : Math.min(1, local / 9)
        active.position.set(stop.x + (id === 0 ? -1 : 1) * 37, 6.34, stop.z + 32 - 65 * u)
        active.rotation.y = 0
      }
    } else {
      for (const [i, car] of [truck, ambulance].entries()) {
        const z = cycle(t * 17 + i * 815, 1950) - 975
        car.visible = Math.abs(z) < 918
        car.position.set(433 + i * 4, 4.73, i ? -z : z)
        car.rotation.y = i ? 0 : Math.PI
      }
    }
  }
  function draw(ctx, point) {
    ctx.save()
    ctx.font = 'bold 15px monospace'
    const used = [[], []]
    for (const [obj, name] of [
      [sub, 'S-08'],
      [twin, 'S-09'],
      [escort, 'F-31'],
      [plane, 'AIR'],
      [wing, 'AIR'],
      [truck, 'TRK'],
      [ambulance, 'MED'],
    ]) {
      if (!obj.visible || Math.abs(obj.position.z) > 940) continue
      const [x, y] = point(obj.position)
      const air = obj === plane || obj === wing
      ctx.fillStyle = air ? '#d0d6ff' : '#72d6d7'
      ctx.beginPath()
      ctx.moveTo(x, y - 7)
      ctx.lineTo(x - 5, y + 6)
      ctx.lineTo(x + 5, y + 6)
      ctx.fill()
      const left = obj.position.x < 0
      const tx = left ? 60 : 490
      const occupied = used[Number(left)]
      let label = y
      while (occupied.some((value) => Math.abs(value - label) < 21)) label += y < 240 ? 23 : -23
      occupied.push(label)
      ctx.strokeStyle = '#89c4ce66'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(left ? tx + 45 : tx - 6, label)
      ctx.stroke()
      ctx.fillText(name, tx, label + 5)
    }
    ctx.restore()
  }
  let previous = [],
    watching = false,
    resume = false,
    viewIndex = 0,
    spin = 0
  const savedCamera = camera.clone()
  function inspect(i) {
    viewIndex = cycle(i, units.length)
    spin = 0
    const [, number, name, info] = units[viewIndex]
    $('unitIndex').textContent = 'Friendly units   /   0' + (viewIndex + 1) + ' of 05'
    $('unitRole').textContent = number + '    /    North Atlantic Command'
    $('unitTitle').textContent = name
    $('unitInfo').textContent = info
    exhibits.forEach((m, k) => (m.visible = k === viewIndex))
  }
  function open() {
    if (watching) return
    resume = state === 'play'
    if (resume) stop('pause')
    savedCamera.copy(camera)
    previous = [heli, ship, marker, ...enemies, ...wrecks].map((obj) => [obj, obj.visible])
    watching = display.visible = true
    $('menu').hidden = true
    $('viewer').hidden = false
    inspect(0)
  }
  function close() {
    watching = display.visible = false
    $('viewer').hidden = true
    $('menu').hidden = false
    camera.copy(savedCamera)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    for (const [obj, visible] of previous) obj.visible = visible
    if (resume) resumeFlight()
    else if (state !== 'pause') $('inspect').blur()
    resume = false
  }
  function render(dt) {
    live.visible = !watching && (state === 'play' || state === 'pause')
    if (!watching) return
    for (const [obj] of previous) obj.visible = false
    depot.visible = true
    uniforms.wake.value.y = 0
    for (const puff of stack) puff.visible = false
    spin += dt
    const [, , , , size, y] = units[viewIndex],
      unit = exhibits[viewIndex]
    const ground = viewIndex >= 3
    const center = ground ? V(10, y, 635) : V(0, y, 80)
    unit.position.copy(center)
    if (viewIndex === 0) unit.position.y = -2.35
    unit.rotation.set(0, 0, ground ? 0 : Math.sin(spin) * 0.014)
    const angle = 1.04 + 0.37 * Math.sin(spin * 0.34)
    const dist = size * Math.max(ground ? 1.37 : 1.19, 1.85 / camera.aspect)
    camera.fov = 47
    camera.updateProjectionMatrix()
    camera.position
      .copy(center)
      .add(V(-Math.sin(angle) * dist, size * (ground ? 0.37 : 0.285), -Math.cos(angle) * dist))
    camera.lookAt(center.add(V(0, size * (ground ? 0.12 : 0.03), 0)))
    camera.rotateX(-0.085)
  }
  $('inspect').onclick = open
  $('returnFlight').onclick = close
  $('prevUnit').onclick = () => inspect(viewIndex - 1)
  $('nextUnit').onclick = () => inspect(viewIndex + 1)
  addEventListener(
    'keydown',
    (e) => {
      if (
        coop.active ||
        (mode >= 5 && (state === 'play' || state === 'pause')) ||
        $('lobby').open ||
        $('manual').open ||
        e.target.tagName === 'SELECT'
      )
        return
      if (e.code !== 'KeyV' && !watching) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat) return
      if (!watching) open()
      else if (e.code === 'Escape' || e.code === 'KeyV') close()
      else if (e.code === 'ArrowRight' || e.code === 'ArrowDown') inspect(viewIndex + 1)
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') inspect(viewIndex - 1)
      else if (e.code === 'Enter' && e.target.tagName === 'BUTTON') e.target.click()
    },
    true,
  )
  return { reset, tick, render, draw, sub }
})()
