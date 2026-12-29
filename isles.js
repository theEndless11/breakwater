// Static silhouettes use shared geometry. Moving parts and pad lights stay independent.
const islands = group(),
  depot = group(),
  rotors = [],
  stationLamps = []
const blueLamp = new T.MeshBasicMaterial({ color: 0x7fe2ff })
const whiteLamp = new T.MeshBasicMaterial({ color: 0xfff6cc })
const rockShape = new T.DodecahedronGeometry(1, 0)
const fir = new T.ConeGeometry(1, 1, 7)
// A single low-poly fir with staggered, snow-dusted boughs, instanced along the shore.
const pine = (() => {
  const points = [],
    colors = []
  for (let layer = 0; layer < 6; layer++) {
    const y = layer * 0.14 - 0.49,
      r = 1 - layer * 0.13
    for (let j = 0; j < 8; j++) {
      const a = layer * 1.9 + (j * Math.PI) / 4
      const q = r * (0.68 + rand() * 0.38)
      points.push(
        0,
        y + 0.3,
        0,
        q * Math.cos(a),
        y - rand() * 0.07,
        q * Math.sin(a),
        r * 0.77 * Math.cos(a + 0.94),
        y + 0.02,
        r * 0.77 * Math.sin(a + 0.94),
      )
      const c = rand() * 0.06 + layer * 0.008
      colors.push(0.012, 0.037, 0.045, c + 0.01, c + 0.048, c + 0.05, c + 0.09, c + 0.129, c + 0.15)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
})()
const needles = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
function ridge(side) {
  const g = new T.PlaneGeometry(1000, 3200, 86, 238)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i),
      distance = 500 + side * p.getX(i),
      x = side * (398 + distance)
    const shore = distance + Math.sin(z * 0.017) * 12 + Math.cos(z * 0.039) * 7
    let h = -7 + Math.max(0, shore) * 0.47
    const variation =
      Math.sin(z * 0.006 + side * 3) * 66 +
      Math.sin(x * 0.014 + z * 0.021) * 19 +
      Math.cos(z * 0.031 - x * 0.038) * 15
    h +=
      (variation + 45 * Math.sin(x * 0.037 + Math.cos(z * 0.007) * 2)) *
      T.MathUtils.smoothstep(shore, 0, 230)
    h += (rand() - 0.55) * Math.min(19, Math.max(0, shore) * 0.3)
    p.setXYZ(i, x, h, z)
  }
  g.computeVertexNormals()
  const normal = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const snow = T.MathUtils.smoothstep(
      normal.getY(i) * 0.78 + p.getY(i) * 0.0015 + rand() * 0.12,
      0.54,
      0.89,
    )
    colors.push(0.043 + snow * 0.52, 0.072 + snow * 0.57, 0.087 + snow * 0.62)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const rock = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  rock.onBeforeCompile = (shader) => {
    shader.uniforms.tile = uniforms.tile
    shader.vertexShader =
      'varying vec3 ridgePos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nridgePos=position;',
      )
    shader.fragmentShader =
      'varying vec3 ridgePos;uniform sampler2D tile;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec2 uv=ridgePos.xz*.001+ridgePos.y*.0017;
   float n=texture2D(tile,uv*.3).r*.42+texture2D(tile,uv).r*.32+texture2D(tile,uv*3.).r*.26;
   diffuseColor.rgb*=.53+.85*n;
  `,
      )
  }
  mesh(islands, g, rock, 0, 0, 0)
}
function makePad(root, p, id) {
  const { x, z } = p
  const lamp = id === 2 ? blueLamp : new T.MeshBasicMaterial({ color: 0xff9638 })
  stationLamps.push(lamp)
  mesh(root, tube, 0x353f46, x, 6, z, 35, 10, 35)
  mesh(root, new T.RingGeometry(21, 22.2, 48), lamp, x, 11.1, z).rotation.x = -Math.PI / 2
  for (const sign of [-1, 1]) box(root, whiteLamp, x + sign * 6, 11.1, z, 2, 0.1, 18)
  box(root, whiteLamp, x, 11.1, z, 12, 0.1, 2)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    box(root, lamp, x + 32 * Math.sin(a), 11.45, z + 32 * Math.cos(a), 1, 0.7, 1)
  }
  const side = id === 0 ? -1 : 1
  for (let k = -1; k <= 1; k++) {
    const xx = x + side * 49,
      zz = z + k * 23
    box(root, 0x354651, xx, 11, zz, 17, 12, 19)
    box(root, 0xc4d1d5, xx, 17, zz, 18, 1.3, 20)
    for (let i = -2; i <= 2; i++) box(root, lamp, xx - side * 8.6, 13, zz + 3 * i, 0.3, 2, 1.7)
    box(root, 0x526875, xx, 19, zz, 7, 3, 4)
  }
  for (let k = 0; k < 12; k++) {
    const xx = x + side * (39 + 5 * (k % 4)),
      zz = z + 43 + Math.floor(k / 4) * 5
    box(root, k % 3 === 0 ? 0xaf5031 : 0x354651, xx, 9, zz, 4.7, 5, 4.7)
    box(root, 0xc4d1d5, xx, 11.6, zz, 4.7, 0.21, 4.7)
  }
  if (id === 0) {
    box(root, whiteLamp, x - 40, 15, z, 1, 8, 2)
    box(root, whiteLamp, x - 40, 15, z, 1, 2, 8)
  } else
    for (let k = 0; k < 3; k++) {
      mesh(root, tube, 0x83939c, x - 44, 12, z + 12 * k, 5, 14, 5)
      mesh(root, tube, 0xaf5031, x - 44, 15, z + 12 * k, 5.1, 2, 5.1)
    }
}
for (const [id, pad] of pads.entries()) {
  const root = id === 2 ? depot : islands
  const { x, z } = pad.p
  mesh(root, tube, 0x354651, x, 2, z, 79, 8, 79)
  mesh(root, tube, 0xc4d1d5, x, 6, z, 77, 0.6, 77)
  for (let i = 0; i < 58; i++) {
    const a = i * 0.10833,
      r = 76 + rand() * 5
    const xx = x + Math.cos(a) * r,
      zz = z + Math.sin(a) * r
    const h = 4 + rand() * 7
    mesh(root, rockShape, 0x354651, xx, 1, zz, 10, h, 10).rotation.y = a
    mesh(root, rockShape, 0xc4d1d5, xx, 1 + h * 0.47, zz, 9, h * 0.6, 9).rotation.y = a
    if (i % 3 === 0) mesh(root, pine, needles, xx, 11, zz, 4, 9 + rand() * 9, 4)
  }
  makePad(root, pad.p, id)
}
for (const side of [-1, 1]) {
  ridge(side)
  for (let i = 0; i < 21; i++) {
    const z = i * 126 - 1250
    for (let j = 0; j < 28; j++) {
      const xx = side * (428 + rand() * 51),
        zz = z + rand() * 142
      mesh(islands, rockShape, 0x354651, xx, 1, zz, 15, 10, 13)
      mesh(islands, pine, needles, xx, 17, zz, 6, 22 + rand() * 20, 6)
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = side * 420,
      z = i * 380 - 800
    mesh(islands, tube, 0xaf5031, x, 6, z, 5, 14, 5)
    mesh(islands, tube, 0xc4d1d5, x, 62, z, 2.5, 110, 2.5)
    box(islands, 0xc4d1d5, x, 118, z, 6, 6, 14)
    box(islands, red, x, 122, z, 1.6, 1.6, 1.6)
    const blades = group(islands, x, 118, z + 9)
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3
      mesh(blades, fir, 0xc4d1d5, -Math.sin(a) * 24, Math.cos(a) * 24, 0, 2.7, 49, 1.3).rotation.z = a
    }
    batch(blades)
    rotors.push(blades)
  }
}
batch(islands)
batch(depot)
// Suspended pallet, with a damped swing relative to the aircraft.
const sling = group(heli, 0, -1, 0)
const pallet = box(sling, 0xd8d8cf, 0, -5, 0, 2.6, 1.95, 3.2)
for (const a of [-1, 1]) {
  for (const b of [-1, 1])
    rod(sling, 0x181a1b, V(0.54 * a, 0, 0.52 * b), V(a * 1.25, -4, b * 1.54), 0.035)
  box(sling, 0x293337, 0, -5, a * 1.11, 2.65, 2, 0.15)
  box(sling, 0x293337, a * 0.85, -5, 0, 0.16, 2, 3.24)
}
const partsPaint = new T.MeshStandardMaterial({ color: 0xe88b34 })
const medPaint = pallet.material
batch(sling)
const flakes = new T.BufferGeometry(),
  snowData = new Float32Array(1800 * 3)
for (let i = 0; i < snowData.length; i++) snowData[i] = rand() * 128 - 64
flakes.setAttribute('position', new T.BufferAttribute(snowData, 3))
const snow = new T.Points(
  flakes,
  new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float time;varying float a;
 void main(){
 vec3 p=mod(position+vec3(5.,-8.,1.)*time-cameraPosition+64.,128.)-64.;
 vec4 mv=viewMatrix*vec4(cameraPosition+p,1.);
 gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp(48./max(1.,-mv.z),1.,3.);
 a=smoothstep(1.,7.,-mv.z)*(1.-smoothstep(35.,65.,-mv.z));}`,
    fragmentShader: `varying float a;void main(){gl_FragColor=vec4(.85,.92,1.,a*.72);}`,
  }),
)
snow.frustumCulled = false
scene.add(snow)
// Drone wreckage separates, spins and falls into the sea. Recycle fragments.
const wrecks = Array.from({ length: 24 }, (_, i) => {
  const m = box(scene, 0x252b31, 0, 0, 0, i % 3 ? 4 : 2, 0.55, i % 3 ? 1 : 4)
  m.v = V()
  m.visible = false
  return m
})
let chunk = 0
function breakDrone(p) {
  for (let i = -1; i <= 1; i++) {
    const w = wrecks[chunk++ % wrecks.length]
    w.position.copy(p)
    w.v.set(i * 15, rand() * 11, rand() * 18 - 9)
    w.visible = true
  }
}
const smoke = new T.SpriteMaterial({
  map: explosionMap,
  opacity: 0.54,
  depthWrite: false,
  color: 0x262932,
})
const stack = Array.from({ length: 12 }, () => {
  const puff = new T.Sprite(smoke)
  scene.add(puff)
  return puff
})
function updateTheater(t, dt) {
  const flying = state === 'play' || state === 'pause'
  const winter = mode === 3
  land.visible = !winter
  islands.visible = snow.visible = winter
  depot.visible = flying
  uniforms.winter.value = winter ? 1 : 0
  scene.fog.density = winter ? 0.00089 : 0.00059
  sun.intensity = winter ? 2.75 : 3.9
  for (const [i, rotor] of rotors.entries())
    rotor.rotation.z = i + t * (supply.completed?.[1] ? 0.67 : 0.19)
  for (let i = 0; i < 2; i++)
    stationLamps[i].color.setHex(flying && supply.completed?.[i] ? 0xa3ffaf : 0xff9638)
  sling.visible = flying && winter && !supply.returning
  if (sling.visible) {
    pallet.material = supply.onboard === 0 ? medPaint : partsPaint
    sling.rotation.x = T.MathUtils.damp(sling.rotation.x, pitch * 1.2 + 0.04 * Math.sin(t * 3), 3.4, dt)
    sling.rotation.z = T.MathUtils.damp(sling.rotation.z, bank * 0.74, 3, dt)
  }
  for (const w of wrecks)
    if (w.visible) {
      w.v.y -= dt * 9.81
      w.position.addScaledVector(w.v, dt)
      w.rotation.x += dt * 4
      w.rotation.z += dt * 3
      if (w.position.y < 0 || !flying) w.visible = false
    }
  const damaged = flying && (mode === 1 || winter) && shipHP < 100
  ship.rotation.z = damaged ? (100 - shipHP) * 0.0018 : 0
  for (let i = 0; i < stack.length; i++) {
    const p = stack[i]
    p.visible = damaged
    if (damaged) {
      const life = (t * 0.23 + i / stack.length) % 1
      p.position.copy(ship.position).add(V(life * 28, 14 + life * 63, life * 13))
      p.scale.setScalar((13 + life * 39) * (1 - life) * (1.5 - shipHP * 0.009))
    }
  }
}
