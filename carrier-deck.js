// Kestrel stays in local deck coordinates while the surrounding ocean turns.
function createCarrierDeck(world) {
  const root = group(world),
    frame = group(root),
    horizon = group(root)
  const obstacles = []
  const solid = (x, z, w, d, h) => obstacles.push({ x, z, w: w / 2, d: d / 2, h })
  const steel = 0x77838a,
    pale = 0xa9b1b1,
    iron = 0x49555a,
    black = 0x20282c,
    orange = 0xc55223
  const white = new T.MeshBasicMaterial({ color: 0xfff8cf })
  const guide = new T.MeshBasicMaterial({ color: 0x76f9db })
  const planes = [
    [-11, 34],
    [-11, 6],
    [-11, -34],
    [11, 21],
    [11, -43],
  ]
  const pallets = [
    [-4, 30, 1.14],
    [4, 23, 1.96],
    [-5, 11, 1.25],
    [4, 1, 1.1],
    [-4, -10, 1.89],
    [4, -19, 1.1],
    [-5, -29, 1.09],
    [4, -40, 2.04],
    [-7, -47, 1.15],
  ]
  const pi = Math.PI
  let seed = 3277
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  // Paint seams, tie-down sockets, tyre traces and contact shadows once.
  function deckPaint() {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 4096
    const c = canvas.getContext('2d')
    c.translate(512, 2048)
    c.scale(1024 / 31, 4096 / 119)
    function rect(x, z, w, d, color) {
      c.fillStyle = color
      c.fillRect(x - w / 2, z - d / 2, w, d)
    }
    rect(0, 0, 31, 119, '#464c4f')
    for (let x = -16; x < 16; x += 2)
      for (let z = -60; z < 60; z += 4) {
        rect(x + 1, z + 2, 1.98, 3.97, 'rgba(171,180,177,' + (0.06 + random() * 0.07) + ')')
      }
    for (const side of [-1, 1]) {
      rect(side * 14.22, 0, 0.14, 118, '#e8ae45')
      rect(side * 5.4, 0, 0.24, 119, '#e6e3d9')
      rect(side * 5.1, 0, 0.05, 119, '#e6e3d9')
      for (let z = -59; z < 59; z += 1.3) {
        c.save()
        c.translate(side * 14.85, z)
        c.rotate(-0.55 * side)
        rect(0, 0, 0.33, 1.05, '#c38a36')
        c.restore()
      }
      // Catapult track and alternating hold stripes.
      rect(side * 2.38, -34, 0.37, 50, '#292f33')
      for (const s of [-1, 1]) rect(side * 2.38 + s * 0.16, -34, 0.044, 50, '#9fa8a5')
      for (let z = -56; z < 57; z += 5.5) rect(0, z, 0.16, 3, '#f8c24f')
      for (let i = 0; i < 9; i++) rect(side * (0.46 + i * 0.52), 51, 0.28, 5, '#e6e4d5')
      for (let i = 0; i < 44; i++) {
        c.save()
        c.translate(side * (1 + random() * 2), random() * 36 - 5)
        c.rotate(random() * 0.095 - 0.05)
        rect(0, 0, 0.08 + random() * 0.26, 2 + random() * 23, '#14191c2e')
        c.restore()
      }
    }
    for (const [x, z] of [
      [-10.4, 19],
      [10.4, 36],
      [10.4, -25],
    ]) {
      rect(x, z, 9.25, 12.2, '#272d30')
      rect(x, z, 9, 12, '#9b864e')
      rect(x, z, 8.78, 11.8, '#50595c')
      for (let i = -5; i <= 5; i++) rect(x, z + i, 8.78, 0.03, '#2e373b')
    }
    c.fillStyle = '#dedcd1'
    c.font = '900 6px Arial'
    c.textAlign = 'center'
    c.fillText('86', 0, 47)
    c.fillText('86', 0, -50)
    for (let i = 0; i < 7600; i++) {
      rect(
        random() * 31 - 15.5,
        random() * 119 - 59.5,
        0.02 + random() * 0.12,
        random() * 0.42,
        '#181f213a',
      )
    }
    for (let x = -13; x <= 13; x += 2)
      for (let z = -58; z < 59; z += 2) {
        c.fillStyle = '#242d34'
        c.beginPath()
        c.arc(x, z, 0.095, 0, 2 * pi)
        c.fill()
        rect(x, z, 0.13, 0.026, '#87908d')
        rect(x, z, 0.026, 0.13, '#87908d')
      }
    function shade(x, z, w, d) {
      c.save()
      c.translate(x, z)
      c.scale(w, d)
      const fade = c.createRadialGradient(0, 0, 0.1, 0, 0, 1)
      fade.addColorStop(0, 'rgba(3,9,14,.82)')
      fade.addColorStop(0.65, 'rgba(6,13,17,.57)')
      fade.addColorStop(1, 'rgba(8,11,16,0)')
      rect(0, 0, 2, 2, fade)
      c.restore()
    }
    for (const [x, z] of planes) {
      shade(x - 1, z + 1, 2.54, 7.6)
      shade(x - 1, z + 2, 5.95, 3.6)
      for (const s of [-1, 1]) shade(x + 1.12 * s, z + 1.8, 0.54, 0.77)
    }
    for (const [x, z, h] of pallets) {
      rect(x - 0.3 * h, z + 0.19 * h, 3 + 0.6 * h, 1.8 + 0.38 * h, '#141f26af')
      shade(x, z, 2.37, 1.52)
    }
    shade(10, -5, 6, 12)
    const map = new T.CanvasTexture(canvas)
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    map.colorSpace = T.SRGBColorSpace
    const surface = new T.MeshStandardMaterial({ map, roughness: 0.72 })
    surface.onBeforeCompile = (s) => {
      s.uniforms.deckNoise = uniforms.tile
      s.fragmentShader =
        'uniform sampler2D deckNoise;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        vec2 deckUV=vMapUv*vec2(31.,119.);
        float wear=texture2D(deckNoise,deckUV*.11).r;
        float grit=texture2D(deckNoise,deckUV*.62).r;
        diffuseColor.rgb*=.52+grit*.58+wear*.38;`,
        )
    }
    mesh(root, new T.PlaneGeometry(31, 119), surface, 0, 0, 0).rotation.x = -pi / 2
  }
  deckPaint()
  box(frame, iron, 0, -0.87, 0, 31, 1.72, 119)
  hullSections(
    frame,
    steel,
    [
      [-59, 0.01, -2, 0.02],
      [-52, 7.5, -6.8, 6.1],
      [-41, 12.4, -7.6, 7],
      [50, 12.6, -7.6, 7],
      [58, 11.3, -7.6, 7],
      [58.15, 0.01, -7.6, 0.01],
    ],
    0.32,
  )
  box(frame, black, 0, -5.5, 58.32, 16, 5, 0.34)
  for (let i = 0; i < 18; i++) box(frame, iron, 0, -3.3 - i * 0.24, 58.56, 15.8, 0.19, 0.15)
  for (const s of [-1, 1]) {
    box(frame, steel, s * 15.71, -0.72, 0, 1.2, 0.23, 118)
    for (let i = 0; i < 58; i++) {
      const z = -57 + i * 2
      box(frame, pale, 16.2 * s, -0.19, z, 0.046, 1, 0.046)
      if (i % 2 === 0) box(frame, guide, s * 15.34, 0.03, z, 0.15, 0.09, 0.29)
      if (i % 3 === 0) box(frame, black, s * 12.46, -3.28, z, 0.19, 0.59, 2.31)
    }
    for (let i = 0; i < 3; i++) box(frame, steel, s * 16.2, 0.3 - i * 0.29, 0, 0.038, 0.035, 116)
    for (let i = 0; i < 5; i++) {
      const z = -42 + i * 20
      box(frame, steel, s * 13.2, -4.67, z, 2, 0.35, 10)
      rod(frame, orange, V(s * 13.5, -3.7, z - 3.8), V(s * 13.5, -3.7, z + 3.8), 0.87)
    }
  }
  for (const z of [25, 29, 33]) {
    box(frame, black, 0, 0.025, z, 12, 0.038, 0.073)
    for (const s of [-1, 1]) box(frame, steel, s * 6, 0.061, z, 0.41, 0.12, 0.33)
  }
  for (const [x, z, h] of pallets) {
    solid(x, z, 2.9, 1.7, h)
    box(frame, black, x, 0.09, z, 2.92, 0.18, 1.74)
    for (const s of [-1, 1]) {
      box(frame, h > 1.8 ? 0x717c7a : 0x8d804f, x + s * 0.725, h / 2 + 0.08, z, 1.42, h - 0.17, 1.69)
      for (const a of [-1, 1]) {
        box(frame, iron, x + s * 0.725 + a * 0.49, h / 2, z, 0.09, h + 0.02, 1.73)
        box(frame, black, x + s * 0.725, h - 0.23, z + a * 0.85, 0.55, 0.23, 0.022)
        box(frame, orange, x + s * 0.725 - 0.18, h - 0.23, z + a * 0.865, 0.1, 0.14, 0.023)
      }
    }
    for (let y = 0.27; y < h; y += 0.7) box(frame, iron, x, y, z, 2.94, 0.072, 1.74)
  }

  // A stepped island with an overhanging glazed navigation bridge.
  solid(11.8, -5, 6, 16, 14)
  box(frame, steel, 11.8, 3.35, -5, 6, 6.7, 16)
  box(frame, iron, 11.8, 6.75, -5, 6.74, 0.29, 16.8)
  box(frame, steel, 11.8, 8.4, -5, 5.7, 3.3, 13.3)
  box(frame, black, 11.8, 10.2, -5, 6.5, 0.68, 14)
  for (const y of [5.25, 9.04]) {
    const len = y > 6 ? 13 : 16
    box(frame, vehicleGlass, 11.8, y, -5, 6.2, 1.63, len + 0.15)
    box(frame, pale, 11.8, y + 0.9, -5, 6.68, 0.26, len + 0.68)
    for (const s of [-1, 1]) {
      for (let i = -2; i <= 2; i++)
        box(frame, pale, 11.8 + i * 1.22, y, -5 + s * (len / 2 + 0.11), 0.098, 1.7, 0.1)
      for (let i = -5; i <= 5; i++)
        box(frame, pale, 11.8 + s * 3.1, y, -5 + i * len * 0.09, 0.102, 1.7, 0.11)
      box(frame, lights, 11.8 + s * 3.16, y + 0.66, -5, 0.06, 0.042, len - 0.04)
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = 1.24 - i * 3
    box(frame, iron, 8.74, 1.51, z, 0.16, 2.94, 1.7)
    box(frame, pale, 8.65, 1.44, z, 0.07, 2.66, 1.52)
    box(frame, black, 8.58, 1.9, z, 0.08, 0.56, 0.88)
    box(frame, orange, 8.58, 0.53, z, 0.04, 0.22, 1.5)
    box(frame, lights, 8.57, 3.15, z, 0.2, 0.13, 0.85)
    rod(frame, iron, V(8.71, 0, z + 1.16), V(8.71, 4.26, z + 1.16), 0.084)
  }
  for (let i = 0; i < 12; i++) box(frame, iron, 11.8, 0.73 + i * 0.21, 3.08, 4, 0.097, 0.16)
  box(frame, orange, 11.8, 3.6, 3.06, 5.97, 0.28, 0.13)
  for (const s of [-1, 1]) {
    rod(frame, steel, V(11.8 + s * 1.8, 10, -5), V(11.8, 20, -5), 0.17)
    oval(frame, pale, 11.8 + s * 1.45, 11.7, -5 + s * 4, 1.13, 1.29, 1.13)
    rod(frame, steel, V(11.8 + s * 2.35, 10, -5 + s * 5), V(11.8 + s * 2.35, 16, -5 + s * 5), 0.04)
  }
  for (let i = 0; i < 4; i++) box(frame, steel, 11.8, 13 + i * 1.6, -5, 6 - i * 0.7, 0.21, 0.64)
  rod(frame, pale, V(11.8, 10, -5), V(11.8, 21, -5), 0.14)
  const scanner = group(root, 11.8, 19.43, -5)
  box(scanner, iron, 0, 0, 0, 4.3, 0.81, 0.28)
  box(scanner, pale, 0, 0.36, 0, 4.46, 0.13, 0.38)
  const beacon = oval(root, red, 11.8, 21, -5, 0.18, 0.19, 0.18)
  bakeVehicle(frame)

  // Reuse one welded airframe for all parked aircraft and a low flypast.
  function makeJet() {
    const jet = new T.Group()
    const paint = 0x909fa6
    hullSections(
      jet,
      paint,
      [
        [-7.4, 0.015, 1.48, 0.014],
        [-5.41, 0.39, 1.54, 0.39],
        [-3.58, 0.72, 1.55, 0.74],
        [-1.8, 0.95, 1.62, 0.84],
        [0.4, 1.34, 1.63, 0.78],
        [3, 1.31, 1.65, 0.63],
        [5.8, 0.99, 1.62, 0.49],
        [5.85, 0.01, 1.62, 0.01],
      ],
      0.79,
    )
    hullSections(jet, vehicleGlass, [
      [-4.9, 0.02, 1.92, 0.02],
      [-4, 0.41, 2.11, 0.44],
      [-3.1, 0.52, 2.2, 0.59],
      [-2, 0.49, 2.22, 0.52],
      [-1, 0.16, 2.2, 0.22],
      [-0.8, 0.01, 2.2, 0.01],
    ])
    function plate(color, coords) {
      const geo = new T.BufferGeometry().setFromPoints(coords)
      geo.setIndex([0, 1, 2, 2, 3, 0])
      geo.computeVertexNormals()
      mesh(jet, geo, color, 0, 0, 0)
    }
    for (const s of [-1, 1]) {
      plate(paint, [
        V(0.65 * s, 1.75, -3.36),
        V(5.32 * s, 1.65, 1.23),
        V(5.32 * s, 1.64, 2.98),
        V(0.7 * s, 1.76, 3.51),
      ])
      plate(iron, [
        V(1.2 * s, 1.78, 2.85),
        V(5.3 * s, 1.67, 2.58),
        V(5.3 * s, 1.67, 3.02),
        V(1.2 * s, 1.78, 3.47),
      ])
      rod(jet, steel, V(0.65 * s, 1.75, -3.36), V(5.32 * s, 1.65, 1.23), 0.052)
      plate(paint, [
        V(0.7 * s, 1.69, 3.23),
        V(3.61 * s, 1.79, 5.33),
        V(3.61 * s, 1.79, 6.61),
        V(0.7 * s, 1.69, 6.38),
      ])
      plate(iron, [
        V(0.87 * s, 1.76, 1.71),
        V(1.95 * s, 4.23, 4.56),
        V(1.95 * s, 4.23, 6.11),
        V(0.87 * s, 1.76, 5.69),
      ])
      plate(orange, [
        V(1.9 * s, 3.93, 4.34),
        V(2 * s, 4.21, 4.68),
        V(2 * s, 4.21, 6.08),
        V(1.9 * s, 3.93, 6.05),
      ])
      rod(jet, steel, V(0.87 * s, 1.76, 1.71), V(1.95 * s, 4.23, 4.56), 0.039)
      hullSections(
        jet,
        steel,
        [
          [-2.53, 0.29, 1.42, 0.32],
          [-1.55, 0.42, 1.41, 0.43],
          [2.56, 0.56, 1.49, 0.59],
          [4.91, 0.49, 1.55, 0.54],
        ],
        0.65,
      ).position.x = s * 0.84
      box(jet, black, s * 0.84, 1.41, -2.53, 0.57, 0.59, 0.04)
      rod(jet, iron, V(0.62 * s, 1.54, 4.4), V(0.62 * s, 1.54, 6), 0.51)
      rod(jet, black, V(0.62 * s, 1.54, 5.95), V(0.62 * s, 1.54, 6.02), 0.427)
      box(jet, s === 1 ? guide : red, 5.32 * s, 1.67, 1.3, 0.12, 0.1, 0.28)
      rod(jet, steel, V(s * 0.44, 1.97, -4), V(s * 0.54, 2.2, -2), 0.05)
    }
    for (const [x, z] of [
      [-1.12, 1.8],
      [1.12, 1.8],
      [0, -4.31],
    ]) {
      rod(jet, pale, V(x, 0.36, z), V(x * 0.62, 1.56, z), 0.085)
      rod(jet, steel, V(x, 0.51, z), V(x * 0.63, 1.26, z - 0.9), 0.054)
      rod(jet, black, V(x - 0.14, 0.35, z), V(x + 0.14, 0.35, z), 0.35)
      rod(jet, steel, V(x - 0.15, 0.35, z), V(x + 0.15, 0.35, z), 0.21)
    }
    bakeVehicle(jet)
    return jet
  }
  const fighter = makeJet()
  for (const [x, z] of planes) {
    const m = fighter.clone()
    root.add(m)
    m.position.set(x, 0, z)
    solid(x, z, 2.86, 13.7, 2.43)
    solid(x, z + 1.32, 10.62, 3.23, 1.79)
    solid(x, z + 5.1, 6.2, 2.45, 1.81)
  }
  const waterSource = scene.children.find(
    (o) => o.isMesh && o.material.uniforms === uniforms && o !== sky,
  )
  const water = waterSource.clone()
  water.material = waterSource.material.clone()
  const wake = { value: V(0, 0, 0) }
  water.material.uniforms = {
    ...uniforms,
    wake,
    storm: { value: 0 },
    glow: { value: 0 },
    wash: { value: new T.Vector4() },
    winter: { value: 0 },
    travel: { value: 0 },
  }
  water.material.fragmentShader =
    'uniform float travel;\n' +
    water.material.fragmentShader
      .replace('*p.xz;', '*(p.xz-vec2(0.,travel));')
      .replace('vec2 offset=p.xz-wake.xz;', 'vec2 offset=p.xz*vec2(.63,.55)-wake.xz;')
      .replace('float dark=max(shore,1.-smoothstep(9.,25.,v.y*dx));', 'float dark=0.;')
  root.add(water)
  water.position.y = -12
  const template = vessel()
  template.removeFromParent()
  for (const [x, z, scale] of [
    [-127, -86, 0.78],
    [115, 56, 0.67],
    [-180, 180, 0.55],
    [167, -279, 1.15],
  ]) {
    const escort = template.clone()
    horizon.add(escort)
    escort.position.set(x, -12, z)
    escort.scale.setScalar(scale)
    escort.rotation.y = x > 0 ? 0.19 : -0.22
  }
  horizon.add(fighter)
  let previous = 0,
    travel = 0
  function update(t, speed = 0, heading = 0) {
    const dt = clamp(t - previous, 0, 0.1)
    previous = t
    travel += dt * speed * 14
    scanner.rotation.y = t * 1.4
    beacon.visible = Math.sin(t * 4.4) > 0.1
    wake.value.y = speed
    water.material.uniforms.travel.value = travel
    horizon.rotation.y = heading
    const run = (t % 21) * 88 - 480
    fighter.position.set(run, 36 + run * 0.055, -124 - run * 0.35)
    fighter.rotation.set(0.07, -1.24, 0.34 + Math.sin(t) * 0.07)
  }
  return { root, obstacles, update }
}
