// Vik Sound air wing. The meshes share one local frame, with forward along -Z.
const heli = group(),
  body = group(heli),
  rotor = group(body, 0, 2.78, 0),
  tail = group(body, -0.39, 3.26, 11.16)
const { drone, vessel, hullSections, bakeVehicle, vehicleGlass } = (() => {
  const coat = 0x48504d,
    edge = 0x747e78,
    steel = 0x939994,
    dark = 0x252c2e,
    black = 0x11181a,
    amber = 0xf4ad38
  const glass = new T.MeshStandardMaterial({
    color: 0x10202b,
    metalness: 0.55,
    roughness: 0.18,
    side: T.DoubleSide,
  })
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
   vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   float skyLight=smoothstep(-.1,.16,ray.y);
   float haze=smoothstep(.05,.9,ray.y);
   float rim=1.-abs(dot(normalize(vViewPosition),normal));
   float streak=.83+.17*smoothstep(.1,.6,sin(ray.x*21.+ray.y*12.));
   outgoingLight+=mix(vec3(.005,.019,.026),mix(vec3(.23,.35,.42),vec3(.06,.18,.29),haze),skyLight)*(.27+rim*rim)*streak;
   outgoingLight+=vec3(1.,.79,.43)*pow(max(0.,dot(ray,normalize(vec3(.70,.252,1.)))),85.);
   #include <opaque_fragment>`,
    )
  }
  // Bake local transforms and paint into vertex buffers once. Each rigid part
  // needs only one draw for enamel and one per optical material.
  const enamel = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.57,
    metalness: 0.27,
    side: T.DoubleSide,
  })
  // Aircraft-space wear stays attached through banking, yaw and camera changes.
  // The small repeating texture is mipmapped to keep the distant UAVs stable.
  const wearMap = new Uint8Array(256 * 256)
  let noiseSeed = 7141
  for (let i = 0; i < wearMap.length; i++) {
    noiseSeed = (noiseSeed * 16807) % 2147483647
    wearMap[i] = noiseSeed % 256
  }
  const wear = new T.DataTexture(wearMap, 256, 256, T.RedFormat)
  wear.wrapS = wear.wrapT = T.RepeatWrapping
  wear.generateMipmaps = true
  wear.minFilter = T.LinearMipMapLinearFilter
  wear.magFilter = T.LinearFilter
  wear.needsUpdate = true
  enamel.onBeforeCompile = (shader) => {
    shader.uniforms.wearMap = { value: wear }
    shader.vertexShader =
      'varying vec3 airLocal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nairLocal=position;',
      )
    shader.fragmentShader =
      'uniform sampler2D wearMap; varying vec3 airLocal;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec2 uvBody=airLocal.zy+airLocal.x*vec2(.3,.84);
   float stain=texture2D(wearMap,uvBody*vec2(.092,.024)).r;
   float chip=texture2D(wearMap,uvBody*.37).r;
   float paint=texture2D(wearMap,uvBody*.008).r;
   float panelDist=abs(fract(airLocal.z*.81)-.5);
   float panel=1.-smoothstep(.004,.01+fwidth(airLocal.z),panelDist);
   float closeup=1.-smoothstep(25.,90.,length(vViewPosition));
   diffuseColor.rgb*=1.+closeup*(.18*(stain-.5)+.18*(chip-.5)+.21*(paint-.5)-.19*panel);
  `,
      )
  }
  function weld(root, skip = []) {
    root.updateWorldMatrix(true, true)
    const inverse = root.matrixWorld.clone().invert(),
      buckets = new Map()
    const shapes = []
    root.traverse((m) => {
      if (
        !m.isMesh ||
        skip.includes(m.parent) ||
        skip.includes(m) ||
        m.material.map ||
        m.material.transparent
      )
        return
      let material = m.material.isMeshStandardMaterial && m.material !== glass ? enamel : m.material
      if (!buckets.has(material)) buckets.set(material, { p: [], n: [], c: [], indices: [] })
      const { p, n, c, indices } = buckets.get(material)
      const transform = inverse.clone().multiply(m.matrixWorld),
        normals = new T.Matrix3().getNormalMatrix(transform)
      const attrs = m.geometry.attributes,
        v = V(),
        start = p.length / 3
      for (let i = 0; i < attrs.position.count; i++) {
        v.fromBufferAttribute(attrs.position, i).applyMatrix4(transform)
        p.push(v.x, v.y, v.z)
        v.fromBufferAttribute(attrs.normal, i).applyMatrix3(normals).normalize()
        n.push(v.x, v.y, v.z)
        if (material === enamel) {
          const color = m.material.color,
            ao = 0.75 + 0.25 * v.y
          c.push(color.r * ao, color.g * ao, color.b * ao)
        }
      }
      const idx = m.geometry.index,
        rev = transform.determinant() < 0
      for (let i = 0; i < (idx ? idx.count : attrs.position.count); i++) {
        const j = rev ? i - (i % 3) + 2 - (i % 3) : i
        indices.push(start + (idx ? idx.getX(j) : j))
      }
      shapes.push(m)
    })
    shapes.forEach((m) => m.removeFromParent())
    for (const [material, { p, n, c, indices }] of buckets) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      geo.setAttribute('normal', new T.Float32BufferAttribute(n, 3))
      if (c.length) geo.setAttribute('color', new T.Float32BufferAttribute(c, 3))
      geo.setIndex(indices)
      mesh(root, geo, material, 0, 0, 0)
    }
  }
  // Loft a sequence of elliptical cross sections. A power less than one
  // squares off the cargo cabin while keeping the chines rounded.
  function shell(g, color, frames, power = 0.69) {
    const p = [],
      indices = [],
      steps = 24
    const shape = (a) => Math.sign(a) * Math.pow(Math.abs(a), power)
    frames.forEach(([z, w, y, h], j) => {
      for (let i = 0; i < steps; i++) {
        const a = (i * Math.PI * 2) / steps
        p.push(shape(Math.sin(a)) * w, y + h * shape(Math.cos(a)), z)
        if (j) {
          let k = j * steps + i,
            l = j * steps + ((i + 1) % steps)
          indices.push(k - steps, k, l, l, l - steps, k - steps)
        }
      }
    })
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return mesh(g, geo, color, 0, 0, 0)
  }
  function plate(g, color, points) {
    const geo = new T.BufferGeometry().setFromPoints(points)
    const triangles = []
    for (let i = 2; i < points.length; i++) triangles.push(0, i - 1, i)
    geo.setIndex(triangles)
    geo.computeVertexNormals()
    mesh(g, geo, color, 0, 0, 0)
  }
  function glazing(g, ...points) {
    plate(g, glass, points)
    points.forEach((p, i) => rod(g, dark, p, points[(i + 1) % points.length], 0.053))
  }
  shell(body, coat, [
    [-5.65, 0.01, -0.53, 0.01],
    [-5.57, 0.48, -0.53, 0.26],
    [-5.26, 0.89, -0.54, 0.49],
    [-4.82, 1.03, -0.49, 0.59],
    [-3.22, 1.29, -0.05, 1.15],
    [-2.65, 1.33, 0.04, 1.27],
    [-1.65, 1.45, 0.08, 1.39],
    [2, 1.49, 0.08, 1.39],
    [2.72, 1.41, 0.1, 1.33],
    [3.6, 1.13, 0.28, 1.05],
    [4.53, 0.76, 0.46, 0.7],
    [5.42, 0.56, 0.63, 0.47],
    [10.7, 0.22, 1.25, 0.24],
    [11.18, 0.03, 1.27, 0.04],
  ])
  oval(body, dark, 0, -1.01, -4.86, 0.42, 0.43, 0.43)
  oval(body, glass, 0, -1.09, -5.18, 0.29, 0.25, 0.16)
  oval(body, black, 0, -0.43, -5.49, 0.47, 0.18, 0.23)
  box(body, dark, 0, -1.25, -0.32, 1.18, 0.22, 4.7)
  box(body, coat, 0, 1.45, 0.44, 1.95, 0.72, 4.8)
  oval(body, coat, 0, 1.65, -1.1, 1.04, 0.39, 1.53)
  rod(body, dark, V(0, 1.8, 0), V(0, 2.77, 0), 0.18)
  for (let i = 0; i < 5; i++)
    mesh(
      body,
      tube,
      i % 2 ? edge : dark,
      0,
      2.16 + i * 0.127,
      0,
      0.39 - i * 0.037,
      0.117,
      0.39 - i * 0.037,
    )
  const navGreen = new T.MeshBasicMaterial({ color: 0x54ffbd })
  for (const s of [-1, 1]) {
    const side = group(body)
    side.scale.x = s
    glazing(
      side,
      V(0, 0.27, -4.91),
      V(0.86, 0.22, -4.91),
      V(1.14, 1.24, -3.24),
      V(0.96, 1.41, -2.99),
      V(0, 1.47, -2.99),
    )
    glazing(side, V(0.86, 0.22, -4.91), V(1.16, 0.02, -4.69), V(1.42, 0.01, -3.33), V(1.14, 1.24, -3.24))
    glazing(side, V(1.42, 0.01, -3.29), V(1.53, -0.08, -1.51), V(1.45, 1.17, -1.51), V(1.21, 1.24, -3.2))
    plate(side, coat, [
      V(1.42, 0.01, -3.29),
      V(1.53, -0.08, -1.51),
      V(1.39, -0.74, -1.51),
      V(1.18, -0.76, -3.29),
    ])
    plate(side, coat, [
      V(1.42, 0.01, -3.29),
      V(1.16, 0.02, -4.69),
      V(0.92, -0.5, -4.87),
      V(1.18, -0.76, -3.29),
    ])
    plate(side, coat, [
      V(0.86, 0.22, -4.91),
      V(1.16, 0.02, -4.69),
      V(0.92, -0.5, -4.87),
      V(0.6, -0.45, -5.41),
    ])
    plate(side, coat, [V(0.86, 0.22, -4.91), V(0, 0.27, -4.91), V(0, -0.3, -5.56), V(0.6, -0.45, -5.41)])
    plate(side, coat, [
      V(0.96, 1.41, -2.99),
      V(1.17, 1.24, -3.2),
      V(1.45, 1.17, -1.51),
      V(1.1, 1.57, -1.39),
    ])
    rod(side, black, V(0.08, 0.33, -4.84), V(0.77, 1.02, -3.84), 0.022)
    rod(side, black, V(0.56, 0.65, -4.37), V(0.94, 1.18, -3.59), 0.027)
    rod(side, edge, V(0.85, -0.39, -4.96), V(1.01, -0.43, -5.94), 0.023)
    rod(side, dark, V(1.43, -0.02, -3.29), V(1.41, -0.76, -3.22), 0.035)
    rod(side, edge, V(1.47, -0.25, -1.77), V(1.47, -0.25, -2.13), 0.042)
    box(side, dark, 1.478, 0.09, 0.27, 0.077, 2.29, 3.17)
    box(side, coat, 1.515, 0.09, 0.27, 0.052, 2.23, 3.11)
    box(side, edge, 1.51, 1.23, 0.58, 0.14, 0.09, 4.11)
    box(side, dark, 1.514, -1.02, 0.65, 0.12, 0.08, 3.93)
    for (const z of [-0.49, 0.91]) {
      glazing(
        side,
        ...[
          [-0.52, 0.15],
          [-0.63, 0.27],
          [-0.63, 0.94],
          [-0.51, 1.07],
          [0.49, 1.07],
          [0.59, 0.95],
          [0.59, 0.27],
          [0.5, 0.15],
        ].map(([a, y]) => V(1.566, y, z + a)),
      )
    }
    box(side, black, 1.561, -0.11, -0.95, 0.06, 0.09, 0.33)
    box(side, steel, 1.6, -0.1, -0.95, 0.03, 0.035, 0.24)
    for (let j = 0; j < 17; j++)
      for (let y of [-0.93, 1.16]) box(side, edge, 1.546, y, j * 0.18 - 1.16, 0.02, 0.035, 0.035)
    for (let j = 0; j < 4; j++) box(side, edge, 1.54, -0.8 + j * 0.58, 1.82, 0.09, 0.11, 0.05)
    // Turboshaft cowling, intake and concentric exhaust shields.
    oval(side, coat, 0.97, 1.56, 0.9, 0.63, 0.63, 2.47)
    const pipe = (x, y, a, b, r, c) => rod(side, c, V(x, y, a), V(x, y, b), r)
    pipe(0.97, 1.56, -0.42, 1.99, 0.55, coat)
    pipe(1, 1.61, -1.39, -0.38, 0.47, dark)
    pipe(1, 1.61, -1.45, -1.31, 0.49, edge)
    pipe(1, 1.61, -1.46, -1.43, 0.42, black)
    pipe(1, 1.61, -1.51, -1.43, 0.17, edge)
    for (let j = 0; j < 10; j++)
      box(side, dark, 1.58, 1.61, 0.106 * j + 0.31, 0.061, 0.34, 0.054).rotation.x = -0.23
    for (let j = 0; j < 3; j++)
      pipe(1.19, 1.58, 2.21 + j * 0.34, 2.57 + j * 0.34, 0.51 - j * 0.025, j === 1 ? edge : dark)
    pipe(1.19, 1.58, 3.23, 3.27, 0.41, black)
    pipe(1.19, 1.58, 3.26, 3.28, 0.25, 0x542e21)
    pipe(1.19, 1.58, 3.27, 3.31, 0.19, black)
    for (let j = 0; j < 5; j++)
      rod(
        side,
        edge,
        V(1.19 + Math.sin(j * 1.256) * 0.4, 1.58 + Math.cos(j * 1.256) * 0.4, 3.22),
        V(1.19, 1.58, 3.32),
        0.023,
      )
    // Stub wing, pylons and pods.
    box(side, coat, 2.42, -0.52, 1.36, 2.65, 0.19, 1.28).rotation.z = -0.095
    box(side, dark, 3.7, -0.59, 1.36, 0.12, 0.17, 1.28)
    oval(side, s > 0 ? navGreen : red, 3.8, -0.6, 1.3, 0.084, 0.08, 0.135)
    box(side, dark, 2.79, -0.77, 1.01, 0.19, 0.52, 1.13)
    pipe(2.79, -1.07, -0.51, 1.82, 0.39, coat)
    pipe(2.79, -1.07, -0.56, -0.48, 0.39, dark)
    pipe(2.79, -1.07, 1.62, 1.93, 0.38, dark)
    for (let j = 0; j < 7; j++) {
      const x = 2.79 + Math.sin(j * 0.898) * 0.243,
        y = -1.07 + Math.cos(j * 0.898) * 0.243
      pipe(x, y, -0.59, -0.56, 0.089, black)
      pipe(x, y, 1.92, 1.96, 0.089, black)
    }
    for (let z of [-0.33, 1.53]) pipe(2.79, -1.07, z, z + 0.071, 0.397, edge)
    pipe(3.5, -0.85, -0.46, 1.83, 0.126, edge)
    oval(side, black, 3.5, -0.85, -0.48, 0.125, 0.125, 0.37)
    for (let z of [0.09, 1.68]) box(side, dark, 3.5, -0.85, z, 0.64, 0.047, 0.28)
    // Suspension braces and recessed wheel hubs.
    rod(side, steel, V(1, -0.8, -1.9), V(1.93, -1.94, -1.8), 0.081)
    rod(side, dark, V(1.57, -1.5, -1.84), V(1.93, -1.94, -1.8), 0.121)
    rod(side, dark, V(1, -0.87, -0.56), V(1.93, -1.94, -1.8), 0.078)
    mesh(side, new T.TorusGeometry(0.292, 0.125, 8, 20), black, 1.92, -1.94, -1.8).rotation.y =
      Math.PI / 2
    rod(side, edge, V(1.78, -1.94, -1.8), V(2.04, -1.94, -1.8), 0.19)
    rod(side, dark, V(2.04, -1.94, -1.8), V(2.08, -1.94, -1.8), 0.117)
    rod(side, dark, V(0.65, 0.48, 4.9), V(0.25, 1.22, 10.6), 0.03)
    rod(side, black, V(1.2, 0.71, 3.26), V(1.31, 1.06, 5.17), 0.018)
    for (let j = 0; j < 5; j++)
      box(side, dark, 1.31 - j * 0.041, 0.53, 3.02 + j * 0.108, 0.09, 0.35, 0.066).rotation.z = -0.24
  }
  rod(body, dark, V(0, 0.3, 5.6), V(0, -1.69, 6.7), 0.12)
  rod(body, steel, V(0, -0.9, 6.24), V(0, 0.22, 6.37), 0.057)
  rod(body, black, V(-0.13, -1.8, 6.7), V(0.13, -1.8, 6.7), 0.32)
  rod(body, dark, V(0, -0.25, 4.2), V(0, -1.28, 4.56), 0.037)
  box(body, coat, 0, 1.25, 9.72, 4.63, 0.14, 0.87)
  box(body, dark, 0, 1.25, 10.15, 4.63, 0.12, 0.14)
  for (const s of [-1, 1]) box(body, amber, 2.23 * s, 1.25, 9.72, 0.12, 0.15, 0.89)
  box(body, coat, 0, 2.29, 10.77, 0.29, 3.17, 1.04).rotation.x = 0.39
  box(body, dark, 0, 3.73, 11.37, 0.31, 0.19, 1.04).rotation.x = 0.39
  oval(body, red, 0, 3.96, 11.17, 0.09, 0.089, 0.1)
  for (let j = 0; j < 2; j++)
    box(body, amber, 0, 2.39 + j * 0.26, 10.81 + j * 0.11, 0.31, 0.13, 1.05).rotation.x = 0.39
  rod(body, edge, V(-0.57, 3.26, 11.16), V(0.22, 3.26, 11.16), 0.127)
  // The rotor hubs remain opaque while the swept arcs approximate shutter blur.
  weld(body)
  function rotorDisc(g, radius, small) {
    const blur = document.createElement('canvas')
    blur.width = blur.height = 1024
    const ctx = blur.getContext('2d')
    ctx.translate(512, 512)
    ctx.fillStyle = 'rgba(22,30,30,.07)'
    ctx.beginPath()
    ctx.arc(0, 0, 510, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 24; k++) {
        ctx.fillStyle = 'rgba(13,24,26,' + (0.005 + 0.08 * (k / 24) ** 3) + ')'
        ctx.fillRect(32, -12, 474, 25)
        ctx.fillStyle = 'rgba(250,210,101,' + (0.002 + 0.04 * (k / 24) ** 2) + ')'
        ctx.fillRect(488, -12, 18, 25)
        ctx.rotate(0.024)
      }
      ctx.fillStyle = 'rgba(10,17,18,.41)'
      ctx.fillRect(33, -10, 467, 21)
      ctx.rotate(Math.PI / 2 - 0.024 * 24)
      const arm = group(g)
      arm.rotation.y = (i * Math.PI) / 2
      box(arm, dark, 0.125 * radius, 0, 0, 0.25 * radius, 0.014 * radius, 0.041 * radius)
      if (!small) {
        box(arm, edge, 0.52, 0, 0, 0.32, 0.21, 0.28)
        rod(arm, steel, V(0.32, -0.47, 0.1), V(0.91, 0, 0.11), 0.037)
        rod(arm, dark, V(0.63, 0.13, -0.09), V(1.35, 0.1, -0.11), 0.04)
      }
    }
    const map = new T.CanvasTexture(blur)
    map.anisotropy = 4
    map.colorSpace = T.SRGBColorSpace
    const disk = new T.MeshBasicMaterial({
      map,
      side: T.DoubleSide,
      depthWrite: false,
      transparent: true,
    })
    mesh(g, new T.PlaneGeometry(radius * 2, radius * 2), disk, 0, 0, 0).rotation.x = -Math.PI / 2
    oval(g, dark, 0, 0, 0, radius * 0.069, radius * 0.029, radius * 0.069)
    weld(g)
  }
  rotorDisc(rotor, 8.7, false)
  const hub = group(tail)
  hub.rotation.z = Math.PI / 2
  rotorDisc(hub, 1.71, true)
  const stencil = document.createElement('canvas')
  stencil.width = 1024
  stencil.height = 256
  const ink = stencil.getContext('2d')
  ink.fillStyle = '#deded1'
  ink.font = '900 207px Arial'
  ink.fillText('07', 33, 199)
  ink.font = 'bold 50px monospace'
  ink.fillText('JOINT AIR', 316, 106)
  ink.fillText('COMMAND', 316, 161)
  ink.fillStyle = '#ffb136'
  ink.fillRect(648, 52, 45, 146)
  ink.fillRect(707, 52, 14, 146)
  ink.fillStyle = '#deded1'
  ink.font = 'bold 31px monospace'
  ink.fillText('RESCUE', 780, 118)
  ink.fillRect(781, 142, 129, 8)
  ink.beginPath()
  ink.moveTo(910, 132)
  ink.lineTo(947, 146)
  ink.lineTo(910, 160)
  ink.fill()
  const paint = new T.CanvasTexture(stencil)
  paint.colorSpace = T.SRGBColorSpace
  paint.anisotropy = 4
  const label = new T.MeshStandardMaterial({
    map: paint,
    transparent: true,
    depthWrite: false,
    roughness: 0.65,
  })
  for (const s of [-1, 1])
    mesh(body, new T.PlaneGeometry(2.9, 0.725), label, s * 1.557, -0.511, 0.24).rotation.y =
      (s * Math.PI) / 2
  // Distinct swept profile for unmanned contacts, with a wide chevron and hot core.
  let uav
  function drone() {
    if (uav) {
      const g = uav.clone()
      scene.add(g)
      return g
    }
    const g = group()
    uav = g
    shell(g, dark, [
      [-4, 0.01, 0, 0.01],
      [-2.7, 0.86, 0, 0.6],
      [-0.5, 1.28, 0, 0.86],
      [2.1, 1.01, 0, 0.72],
      [3.75, 0.57, 0.2, 0.43],
    ])
    oval(g, glass, 0, 0.43, -1.9, 0.62, 0.45, 1.58)
    oval(g, red, 0, 0.21, 3.7, 0.54, 0.36, 0.2)
    for (const s of [-1, 1]) {
      const wing = group(g)
      wing.scale.x = s
      const a = V(0.8, 0.29, -2.3),
        b = V(7.8, 0.32, 2.4),
        c = V(7.8, 0.32, 3.1),
        d = V(0.7, 0.28, 1.4),
        e = V(2, -0.24, 0.2)
      plate(wing, 0x596262, [a, b, c, d])
      plate(wing, dark, [e, a, b])
      plate(wing, dark, [e, b, c, d])
      rod(wing, edge, a, b, 0.063)
      oval(wing, red, 7.8, 0.32, 2.7, 0.205, 0.21, 0.51)
      const stab = group(wing, 1.01, 0.3, 2.15)
      stab.rotation.z = -0.67
      plate(stab, dark, [V(0, 0, -1.23), V(0, 2.32, 0.6), V(0, 2.32, 1.33), V(0, 0, 1.2)])
      box(stab, 0xbd4426, 0, 2.03, 0.84, 0.06, 0.26, 0.86)
      oval(wing, black, 1.81, 0.26, 0.51, 0.48, 0.43, 1.42)
      oval(wing, red, 1.81, 0.27, -0.84, 0.26, 0.22, 0.19)
    }
    weld(g)
    return g
  }
  function vessel() {
    const g = group(),
      deck = 0x566265,
      paint = 0xaeb5ae
    shell(
      g,
      0x33464a,
      [
        [-43, 0.01, 3, 0.05],
        [-39, 4.6, 2, 3.9],
        [-29, 8.3, 1.9, 4],
        [-12, 9.4, 1.76, 3.93],
        [36, 9.4, 1.76, 3.93],
        [36.2, 0.01, 1.76, 0.01],
      ],
      0.31,
    )
    box(g, deck, 0, 5.6, 6.9, 18.22, 0.45, 58.33)
    plate(g, deck, [
      V(-9.11, 5.82, -22.2),
      V(-4.6, 5.82, -38.3),
      V(0, 5.82, -42),
      V(4.6, 5.82, -38.3),
      V(9.11, 5.82, -22.2),
    ])
    box(g, 0x768287, 0, 9, 5, 13.33, 6.52, 20)
    box(g, paint, 0, 12.38, 1, 14, 1.2, 13)
    box(g, glass, 0, 14, 1, 15.2, 2.21, 13.6)
    box(g, edge, 0, 15.33, 1, 16, 0.56, 14.1)
    box(g, deck, 0, 14, 11, 7.2, 5.8, 4.3)
    box(g, black, 0, 17, 11, 7.3, 1.23, 4.4)
    for (let i = -3; i <= 3; i++) box(g, paint, i * 2.1, 14, -5.8, 0.16, 2.21, 0.16)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) box(g, paint, 7.61 * s, 14, -4.9 + i * 2.3, 0.17, 2.26, 0.15)
      rod(g, edge, V(s * 2, 15.3, 1), V(0, 26, 1), 0.23)
      oval(g, paint, s * 5, 16.51, 3, 1.14, 1.21, 1.14)
      box(g, 0xcf5022, s * 7.46, 8.3, 8, 1.84, 2.13, 8.6)
      for (let i = 0; i < 19; i++) box(g, edge, 9 * s, 6.38, -21 + i * 3.1, 0.081, 1.23, 0.081)
      box(g, paint, 9 * s, 6.91, 6.77, 0.09, 0.09, 55.65)
      for (let i = 0; i < 6; i++) oval(g, lights, s * 8.9, 6.88, -20 + i * 10.8, 0.14, 0.16, 0.14)
    }
    rod(g, deck, V(0, 15, 1), V(0, 28, 1), 0.31)
    for (let i = 0; i < 3; i++) box(g, edge, 0, 20 + i * 2.6, 1, 10 - i * 2, 0.46, 1.22)
    oval(g, lights, 0, 28, 1, 0.36, 0.36, 0.36)
    for (let i = 0; i < 28; i++) {
      const a = (i * Math.PI) / 14
      box(g, paint, Math.sin(a) * 7.5, 5.89, -17 + Math.cos(a) * 7.5, 1.55, 0.06, 0.31).rotation.y = a
    }
    for (const x of [-2, 2]) box(g, paint, x, 5.9, -17, 0.65, 0.07, 7.8)
    box(g, paint, 0, 5.9, -17, 4, 0.07, 0.68)
    for (let i = 0; i < 6; i++)
      box(
        g,
        [0x884435, 0x526477, 0x786542][i % 3],
        ((i % 3) - 1) * 5,
        7.88,
        20 + Math.floor(i / 3) * 9,
        4.5,
        4,
        8.3,
      )
    weld(g)
    return g
  }
  return { drone, vessel, hullSections: shell, bakeVehicle: weld, vehicleGlass: glass }
})()
