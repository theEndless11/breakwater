// Street operations share one persistent environment. Simulation is independent of the flight scene.
const groundMode = (() => {
  const world = new T.Scene(),
    eye = new T.PerspectiveCamera(69, 1, 0.03, 6200)
  eye.rotation.order = 'YXZ'
  world.add(eye)
  const city = group(world),
    streetObstacles = [],
    squad = [],
    trails = createTracers(world),
    smoke = []
  const lead = 0x242b2c,
    steel = 0x535d5e,
    sand = 0x867b61,
    black = 0x11191b,
    clay = 0xa75734,
    amber = 0xf0973e,
    white = 0xd9d6c6
  const glow = new T.MeshBasicMaterial({ color: 0xffae48 }),
    ice = new T.MeshBasicMaterial({ color: 0x71efff })
  const rock = new T.DodecahedronGeometry(1)
  const wet = { value: -1 }
  const sunlight = new T.DirectionalLight()
  const fillLight = new T.HemisphereLight()
  const lampGlow = new T.MeshBasicMaterial({
    map: explosionMap,
    color: 0xff9e42,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  lampGlow.forceSinglePass = true
  const halo = new T.PlaneGeometry(3.6, 3.6)
  let obstacles = streetObstacles,
    carrier,
    animateView,
    kickView,
    pier,
    climb = 0,
    trigger = 0,
    deckTarget
  const onDeck = () => mode === 9 || mode === 10
  let rain
  let seed = 694,
    truck,
    truckBounds,
    gun,
    muzzle,
    skyline,
    ready = false
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const bounds = (x, z, w, d, h) => {
    const a = { x, z, w: w * 0.5, d: d * 0.5, h }
    obstacles.push(a)
    return a
  }
  const wall = (c, x, z, w, d, h) => {
    box(city, c, x, h / 2, z, w, h, d)
    return bounds(x, z, w, d, h)
  }
  function texture(w, h, fn) {
    const surface = document.createElement('canvas')
    surface.width = w
    surface.height = h
    fn(surface.getContext('2d'), w, h)
    const map = new T.CanvasTexture(surface)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return map
  }
  function sign(g, text, x, y, z, w, h, rot = 0, bg = '#184153') {
    const map = texture(768, 128, (c) => {
      c.fillStyle = bg
      c.fillRect(0, 0, 768, 128)
      c.strokeStyle = '#e4e9de'
      c.lineWidth = 4
      c.strokeRect(9, 9, 750, 110)
      c.fillStyle = '#fff4ce'
      c.font = '900 74px Arial'
      c.textAlign = 'center'
      c.fillText(text, 384, 90, 720)
    })
    return mesh(g, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }), x, y, z).rotateY(rot)
  }
  // Lamp pools and broken reflections on the wet road, without a reflected
  // scene pass or an individual point light for each of the sixteen lamps.
  function pavement(map) {
    const mat = new T.MeshStandardMaterial({ map, roughness: 0.77 })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.wet = wet
      shader.uniforms.grain = uniforms.tile
      shader.fragmentShader =
        'uniform float wet; uniform sampler2D grain;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          vec2 road = (vMapUv - 0.5) * vec2(40., -120.);
          float grit = texture2D(grain, road * vec2(.064,.14)).r;
          float patches = texture2D(grain, road * .0025).g;
          float water = smoothstep(.28,.78,patches + .21 * grit);
          outgoingLight *= .78 + .31 * grit + .19 * patches;
          if(wet > .5) {
            vec2 offset = vec2(abs(road.x)-8.6, mod(road.y+7.5,13.)-6.5);
            float pool = max(0., 1. - dot(offset,offset) / 43.);
            vec2 ray = road - cameraPosition.xz;
            vec2 reflection = road + ray * (7.45 / max(.75,cameraPosition.y));
            vec2 miss = vec2(abs(reflection.x)-8.6,mod(reflection.y+7.5,13.)-6.5);
            miss.x += (grit-.5) * 3.;
            float shine = 1. / (1. + dot(miss,miss*vec2(.77,.08)));
            float edge = smoothstep(4.,26.,length(ray));
            float sheen = .25 + water * .75;
            outgoingLight *= 1. - .34 * water;
            outgoingLight += vec3(.08,.17,.28) * edge * sheen * (1.-smoothstep(3.,13.,abs(road.x)));
            outgoingLight += vec3(1.,.47,.12) * (pool*pool*.085 + shine*sheen*(.25+grit)*.75);
          }
          #include <opaque_fragment>`,
        )
    }
    return mat
  }
  function roadway() {
    const map = texture(1024, 3072, (c, w, h) => {
      c.fillStyle = '#44484a'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 100; i++) {
        c.fillStyle = 'rgba(14,19,23,.04)'
        c.fillRect(368 + rng() * 285, 0, rng() * 8, h)
      }
      c.fillStyle = '#c9bea4'
      for (let i = 0; i < h; i += 120) c.fillRect(506, i, 6, 64)
      for (const x of [338, 683]) {
        c.fillRect(x, 0, 5, h)
        for (let i = 0; i < 14; i++) c.fillRect(x === 338 ? 277 : 683, i * 224, 65, 3)
      }
      for (const y of [725, 1780, 2530]) for (let x = 325; x < 700; x += 35) c.fillRect(x, y, 16, 98)
      c.fillStyle = '#77746e'
      for (let x = 0; x < w; x += 32)
        if (x < 224 || x >= 800) for (let y = 0; y < h; y += 46) c.fillRect(x, y, 31, 45)
      for (let j = 0; j < 300; j++) {
        let x = rng() * w,
          y = rng() * h
        c.strokeStyle = 'rgba(6,9,12,.3)'
        c.beginPath()
        c.moveTo(x, y)
        for (let i = 0; i < 13; i++) {
          x += rng() * 17 - 6
          y += rng() * 15 - 6
          c.lineTo(x, y)
        }
        c.stroke()
      }
      for (const o of obstacles) {
        const x = 512 + o.x * 25.6,
          y = 1536 + o.z * 25.6,
          dx = o.w * 25.6,
          dz = o.d * 25.6
        c.fillStyle = 'rgba(6,16,24,.58)'
        c.shadowColor = '#071019'
        c.shadowBlur = 22
        const length = 0.53 * o.h * 25.6
        c.beginPath()
        c.moveTo(x - dx, y - dz)
        c.lineTo(x + dx, y - dz)
        c.lineTo(x + dx, y + dz)
        c.lineTo(x + dx - length, y + dz + length * 0.55)
        c.lineTo(x - dx - length, y + dz + length * 0.55)
        c.lineTo(x - dx - length, y - dz + length * 0.55)
        c.fill()
      }
      const data = c.getImageData(0, 0, w, h)
      for (let i = 0; i < data.data.length; i += 4) {
        const f = rng() * 39 - 20
        for (let k = 0; k < 3; k++) data.data[i + k] += f
      }
      c.putImageData(data, 0, 0)
    })
    mesh(city, new T.PlaneGeometry(40, 120), pavement(map), 0, 0, 0).rotation.x = -Math.PI / 2
  }
  function buildings() {
    const colors = [0x897467, 0x847f74, 0x615d59, 0x6c797c, 0xb0a58e]
    for (const s of [-1, 1]) {
      for (let j = -4; j <= 4; j++) {
        const z = j * 13,
          h = 9 + Math.floor(rng() * 6) * 3,
          offset = j % 3 === 1 ? 1.2 : 0
        const x = s * (14 + offset)
        wall(colors[Math.floor(rng() * 5)], x + s * 6, z, 12, 12.9, h)
        box(city, lead, x, h, z, 0.62, 0.46, 13)
        box(city, steel, x + s * 2.6, h + 1, z, 3, 2, 6)
        for (let k = 0; k < 4; k++) {
          const pane = z - 4.5 + k * 3
          box(city, vehicleGlass, x, 1.6, pane, 0.12, 3, 2.6)
          box(city, lead, x, 2.26, pane, 0.17, 0.11, 2.7)
          box(city, lead, x, 1.52, pane, 0.17, 3, 0.09)
          box(city, steel, x, 0.22, pane, 0.34, 0.44, 2.93)
          for (let y = 5; y < h; y += 3) {
            box(city, rng() < 0.07 ? glow : 0x21313a, x, y, z - 4.5 + k * 3, 0.14, 1.96, 1.93)
            box(city, steel, x, y, z - 4.5 + k * 3, 0.17, 2, 0.075)
            box(city, 0xc4b8a7, x, y - 1, z - 4.5 + k * 3, 0.4, 0.17, 2.21)
          }
        }
        box(city, j % 2 ? clay : 0x295160, x - s * 0.65, 3.1, z, 1.6, 0.37, 12.8).rotation.z = s * 0.22
        for (let k = -1; k <= 1; k += 2) {
          box(city, steel, x, 3, z + 6 * k, 0.6, 6, 0.71)
          box(city, steel, x - s * 0.34, 5, z + 4 * k, 0.87, 0.87, 1.52)
        }
        if (j % 2 === 0)
          sign(
            city,
            (s > 0
              ? ['NORDHAVN', 'FERRY  07', 'MARKET', 'VIK  BANK', 'TRANSIT']
              : ['DRY DOCK', 'STATION', 'NEWS', 'PORT  08', 'GALLERY'])[j / 2 + 2],
            x - s * 0.26,
            3.96,
            z,
            7,
            1,
            (-s * Math.PI) / 2,
            j % 4 ? '#713722' : '#16394b',
          )
      }
      for (let z = -53; z < 50; z += 13) {
        const x = s * 10.6
        rod(city, lead, V(x, 0, z), V(x, 7.3, z), 0.084)
        rod(city, lead, V(x, 7.3, z), V(x - s * 2, 7.5, z), 0.08)
        box(city, glow, x - s * 2, 7.45, z, 0.92, 0.16, 0.44)
        mesh(city, halo, lampGlow, x - s * 2, 7.38, z)
        mesh(city, halo, lampGlow, x - s * 2, 7.35, z).rotation.x = -Math.PI / 2
        if (s === 1) {
          for (let k = 0; k < 6; k++) {
            const wire = (u) => V(10.6 - 21.2 * u, 7.2 - Math.sin(u * Math.PI) * 1.3, z - 0.28)
            rod(city, black, wire(k / 6), wire((k + 1) / 6), 0.022)
          }
        }
      }
      for (let z = -55; z < 54; z += 2.5) {
        box(city, 0x989087, s * 11, 0.075, z, 0.35, 0.15, 2.45)
      }
      // Rooftop cranes and the industrial skyline.
      for (let i = 0; i < 24; i++) {
        const x = s * (rng() * 36 + 5),
          h = 8 + rng() * 45
        box(city, steel, x, h / 2, -72 - rng() * 34, 5 + rng() * 5, h, 6)
      }
    }
    for (let k = 0; k < 2; k++) {
      const z = -65 - k * 11
      box(city, clay, 9 + k * 4, 21, z, 1, 42, 1)
      box(city, clay, 4, 40, z, 29, 0.8, 1)
      rod(city, lead, V(-10, 40, z), V(9 + k * 4, 47, z), 0.14)
      rod(city, lead, V(19, 40, z), V(9 + k * 4, 47, z), 0.14)
      rod(city, black, V(-4, 40, z), V(-4, 30, z), 0.047)
    }
    for (let i = -3; i <= 3; i++)
      if (i < -2 || i > 0) wall(i % 2 ? 0x415563 : 0x8c5236, i * 4, -58, 4, 4, 3)
    for (const z of [-45, 4, 28]) {
      const x = z === 4 ? -7.3 : 7
      box(city, steel, x, 3.5, z, 0.19, 7, 0.19)
      box(city, steel, x * 0.5, 6.9, z, Math.abs(x), 0.19, 0.19)
      sign(
        city,
        z === 28 ? 'MARKET  →' : z === 4 ? '←  TRANSIT' : 'NORTH  PIER',
        x * 0.38,
        6.25,
        z + 0.13,
        6.3,
        1.27,
      )
      box(city, lead, -x * 0.12, 6, z, 0.43, 1.45, 0.41)
      box(city, glow, -x * 0.12, 6.4, z + 0.22, 0.27, 0.27, 0.13)
    }
  }
  function crate(x, z, h = 1.35) {
    wall(sand, x, z, 2.6, 1.58, h)
    for (const s of [-1, 1]) {
      box(city, lead, x + s * 0.91, h * 0.5, z, 0.1, h + 0.04, 1.62)
      box(city, 0xb2a37f, x, h * 0.5, z + s * 0.79, 2.57, 0.21, 0.06)
      box(city, lead, x, h - 0.13, z + s * 0.79, 2.63, 0.065, 0.07)
      box(city, steel, x + s * 0.91, h * 0.5, z + 0.83, 0.19, 0.26, 0.055)
      box(city, white, x - 0.45, h * 0.71, z + s * 0.798, 0.4, 0.15, 0.024)
      for (let k = 0; k < 3; k++)
        box(city, black, x - 0.53 + k * 0.078, h * 0.71, z + s * 0.814, 0.034, 0.115, 0.019)
    }
  }
  function buildCover() {
    for (const [x, z, h] of [
      [-4, 32, 1.12],
      [8, 25, 2.1],
      [-9, 22, 2.3],
      [4, 17, 1.17],
      [-5, 9, 1.17],
      [8, 1, 1.23],
      [-9, -5, 2.43],
      [6, -14, 2.15],
      [-5, -21, 1.12],
      [5, -31, 1.23],
      [-8, -37, 2.16],
      [9, -44, 2.3],
    ])
      crate(x, z, h)
    for (const [x, z] of [
      [-8, 40],
      [6, 9],
      [-6, -11],
      [8, -22],
      [-5, -44],
    ]) {
      wall(0x34434a, x, z, 3.2, 5.8, 1.96)
      box(city, vehicleGlass, x, 1.9, z + 0.65, 3.04, 0.82, 2.75)
      box(city, steel, x, 2.37, z + 0.65, 3.22, 0.19, 2.85)
      for (const s of [-1, 1]) {
        box(city, lights, x + s, 1, z + 2.91, 0.56, 0.27, 0.06)
        for (const k of [-1, 1])
          rod(
            city,
            black,
            V(x + s * 1.35, 0.55, z + k * 1.81),
            V(x + s * 1.77, 0.55, z + k * 1.81),
            0.57,
          )
      }
    }
    for (let i = 0; i < 650; i++) {
      const x = (rng() > 0.5 ? 1 : -1) * (4 + rng() * 9),
        z = rng() * 104 - 52,
        r = 0.034 + rng() ** 4 * 0.23
      mesh(city, rock, i % 2 ? steel : sand, x, 0.04, z, r, r * 0.72, r * 1.4).rotation.y = rng() * 6
    }
    for (const z of [12, -31]) {
      const x = z === 12 ? 10 : -10
      wall(lead, x, z, 1.7, 1.36, 1.4)
      box(city, ice, x, 1.16, z + 0.69, 1.32, 0.33, 0.055)
      box(city, steel, x, 1.5, z, 1.62, 0.18, 1.36)
      rod(city, black, V(x + 0.6, 1.5, z), V(x + 0.6, 3, z), 0.036)
      box(city, glow, x + 0.6, 3, z, 0.13, 0.13, 0.13)
    }
    for (const z of [11, 14]) {
      for (const x of [7.8, 12]) rod(city, steel, V(x, 0, z), V(x, 3, z), 0.06)
    }
    for (let i = 0; i < 12; i++)
      box(city, i % 2 ? clay : white, 7.7 + i * 0.397, 3, 12.5, 0.399, 0.15, 3.6)
  }
  function makeTruck() {
    truck = group(world, 0, 0, 33)
    const g = truck
    box(g, black, 0, 0.82, 0, 2.57, 0.66, 7.5)
    box(g, 0x77725a, 0, 1.95, -2.54, 2.74, 2.3, 2.63)
    box(g, vehicleGlass, 0, 2.5, -2.6, 2.81, 1, 2.66)
    box(g, lead, 0, 1.36, -3.9, 1.93, 0.71, 0.12)
    box(g, 0x666c55, 0, 2.05, 1.43, 2.91, 2.73, 5.23)
    box(g, 0x4b574d, 0, 3.36, 1.43, 2.95, 0.37, 5.36)
    for (const s of [-1, 1]) {
      box(g, ice, s * 1, 3.15, -2.6, 0.54, 0.32, 0.36)
      box(g, glow, s, 1.09, 4.05, 0.46, 0.26, 0.18)
      box(g, lead, s * 1.5, 2.51, -3, 0.35, 0.67, 0.12)
      for (let i = 0; i < 5; i++) box(g, 0x3c4338, s * 1.477, 2, 3.45 - i, 0.11, 2.74, 0.12)
      for (const z of [-2.65, 1.25, 2.97]) {
        rod(g, black, V(s, 0.68, z), V(1.63 * s, 0.68, z), 0.69)
        rod(g, steel, V(1.62 * s, 0.68, z), V(1.68 * s, 0.68, z), 0.42)
      }
      box(g, steel, s * 0.68, 2.13, 4.07, 1.24, 1.84, 0.11)
      box(g, lead, s * 0.26, 2.14, 4.145, 0.064, 1.84, 0.075)
      box(g, black, s * 0.42, 1.68, 4.175, 0.39, 0.062, 0.052)
      for (const y of [1.52, 2.94]) box(g, black, s * 1.24, y, 4.13, 0.25, 0.1, 0.075)
      for (let i = 0; i < 7; i++)
        box(g, i % 2 ? white : clay, s * (0.11 + i * 0.204), 0.91, 4.39, 0.198, 0.11, 0.016)
      for (const z of [-2.65, 1.25, 2.97]) {
        rod(g, lead, V(s * 1.68, 0.68, z), V(s * 1.74, 0.68, z), 0.21)
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3
          box(
            g,
            lead,
            s * 1.69,
            0.68 + 0.303 * Math.sin(a),
            z + 0.303 * Math.cos(a),
            0.048,
            0.071,
            0.071,
          )
        }
      }
    }
    box(g, black, 0, 0.88, 4.22, 3, 0.28, 0.33)
    bakeVehicle(g)
    const contact = new T.MeshBasicMaterial({
      color: 0x090e16,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
    mesh(g, new T.PlaneGeometry(3.4, 8.15), contact, 0, 0.026, 0).rotation.x = -Math.PI / 2
    sign(g, 'RELIEF   12', 0, 2.41, 4.16, 2.16, 0.52)
    for (const s of [-1, 1]) sign(g, 'RELIEF   12', s * 1.54, 2.46, 1.53, 3.26, 0.77, (s * Math.PI) / 2)
    truckBounds = bounds(0, 33, 3.3, 8.4, 3.66)
  }

  const leanOffset = V()
  let weapons,
    ammo,
    sniper = false,
    lean = 0,
    scope
  function rifle() {
    weapons = [createViewmodel(eye), createMarksman(eye)]
    for (const w of weapons) w.gun.visible = false
    gun = weapons[0].gun
  }
  function equip(index, initial = false) {
    if (!initial) {
      if (index === Number(sniper)) return
      ammo[Number(sniper)] = [mag, stock]
      ops.noise(0.21, 2100, 0.13)
    }
    sniper = !!index
    gun.visible = false
    ;({ gun, muzzle, animate: animateView, kick: kickView } = weapons[index])
    ;[mag, stock] = ammo[index]
    load = trigger = aim = recoil = 0
    if (!initial) cd = Math.max(cd, 0.23)
    gun.visible = true
    kickView(true)
  }
  // Keep drops anchored in world space and wrap them outside the camera's
  // immediate surroundings. A single line buffer handles the entire shower.
  function rainField() {
    const drops = []
    for (let i = 0; i < 1700; i++) {
      const x = rng() * 34,
        y = rng() * 17,
        z = rng() * 34
      drops.push(x, y, z, x, y, z)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(drops, 3))
    const tails = new Float32Array(drops.length / 3)
    for (let i = 1; i < tails.length; i += 2) tails[i] = 0.12 + rng() * 0.2
    geo.setAttribute('tail', new T.BufferAttribute(tails, 1))
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: uniforms.time },
      vertexShader: `
        uniform float time;
        attribute float tail;
        varying float alpha;
        void main() {
          vec3 p = position - vec3(time*2.4,time*15.,time*.45);
          p.xz = mod(p.xz-cameraPosition.xz,34.)-17.+cameraPosition.xz;
          p.y = mod(p.y,17.);
          alpha = .24 * smoothstep(.0,2.,p.y) * (1.-smoothstep(7.,17.,distance(cameraPosition,p)));
          p += vec3(.16,1.,.03)*tail;
          gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
        }`,
      fragmentShader: `
        varying float alpha;
        void main(){gl_FragColor=vec4(.71,.87,1.,alpha);}`,
    })
    rain = new T.LineSegments(geo, material)
    rain.frustumCulled = false
    world.add(rain)
  }
  function districtWeather(storm) {
    if (wet.value === Number(storm) && world.fog.density !== 0.0016) return
    wet.value = Number(storm)
    rain.visible = storm
    sunlight.color.setHex(storm ? 0xa2c5fa : 0xffcf91)
    sunlight.intensity = storm ? 1.34 : 3.95
    fillLight.color.setHex(storm ? 0xa3cbed : 0xc5e2ff)
    fillLight.groundColor.setHex(storm ? 0x707484 : 0xa08c77)
    fillLight.intensity = storm ? 1.38 : 2.15
    world.fog.color.setHex(storm ? 0x69849a : 0xdcd0b9)
    world.fog.density = storm ? 0.017 : 0.0125
    lampGlow.opacity = storm ? 0.91 : 0.23
  }
  function init() {
    if (ready) return
    ready = true
    skyline = sky.clone()
    // The flight scene owns the original sky material.
    skyline.material = sky.material.clone()
    skyline.material.uniforms = { ...uniforms, wet }
    skyline.material.fragmentShader =
      'uniform float wet;\n' +
      sky.material.fragmentShader.replace(
        'gl_FragColor=vec4(col,1.);',
        `vec3 sunDir = normalize(vec3(.24,.19,-1.));
       float halo = pow(max(0.,dot(d,sunDir)),18.);
       col += vec3(.66,.33,.10)*halo*(1.-density*.6);
       gl_FragColor=vec4(mix(col,col*vec3(.42,.57,.72),wet),1.);`,
      )
    world.add(skyline)
    sunlight.position.set(10, 14, -6)
    world.add(sunlight, fillLight)
    world.fog = new T.FogExp2(0xb9c2c4, 0.0135)
    buildings()
    buildCover()
    roadway()
    batch(city)
    pier = createPier(city)
    makeTruck()
    rifle()
    rainField()
    for (let i = 0; i < 9; i++) squad.push(createInfantry(world))

    for (let i = 0; i < 45; i++) {
      const m = new T.Sprite(
        new T.SpriteMaterial({
          map: explosionMap,
          depthWrite: false,
          transparent: true,
          color: 0x292b2b,
        }),
      )
      world.add(m)
      smoke.push(m)
    }
  }
  function environment() {
    const aboard = onDeck()
    if (aboard && !carrier) carrier = createCarrier(world)
    if (carrier) carrier.deck.root.visible = aboard
    city.visible = truck.visible = !aboard
    obstacles = aboard ? carrier.deck.obstacles : streetObstacles
    for (const s of smoke) s.visible = !aboard
    if (aboard) {
      wet.value = 0
      rain.visible = false
      world.fog.color.setHex(0xb5cdd9)
      world.fog.density = 0.0016
      sunlight.color.setHex(0xffe2bd)
      sunlight.intensity = 3.6
      fillLight.color.setHex(0xc3e2fa)
      fillLight.groundColor.setHex(0x888b94)
      fillLight.intensity = 2.1
    }
  }
  function draw(t) {
    if (!onDeck()) pier.update(t, mode === 5 && phase === 3 && state === 'play')
    if (onDeck()) carrier.draw(t, state === 'play')
    else districtWeather(mode === 7)
    if (eye.aspect !== innerWidth / innerHeight) {
      eye.aspect = innerWidth / innerHeight
      eye.updateProjectionMatrix()
    }
    skyline.position.copy(eye.position)
    for (let j = 0; j < smoke.length; j++) {
      const m = smoke[j],
        u = (j / 15 + t * 0.064) % 1
      const x = [8, -9, 6][Math.floor(j / 15)]
      m.position.set(
        x + Math.sin(u * 8) * 0.53 - u * u * 5,
        2 + u * 16,
        [-22, -70, -62][Math.floor(j / 15)],
      )
      m.scale.setScalar(3 + u * 13)
      m.material.opacity = 0.67 * (1 - u)
    }
    renderer.render(world, eye)
  }
  function preview(t) {
    guidePath.hide()
    fieldSupplies.hide()
    fieldFX.hide()
    init()
    environment()
    gun.visible = false
    for (const a of squad) a.g.visible = false
    trails.reset()
    truck.position.set(0, 0, 33)
    if (onDeck()) {
      carrier.reset(ops.level)
      eye.position.set(-27 + Math.sin(t * 0.12) * 4, 22, 64)
      eye.lookAt(-11, 0, -6)
      eye.fov = 53
      eye.updateProjectionMatrix()
      draw(t)
      return
    }
    eye.position.set(-6 + 0.14 * Math.sin(t * 0.19), 1.34 + 0.045 * Math.sin(t * 0.3), 44)
    eye.lookAt(-3.92, 1.8, 27)
    const guard = squad[0]
    guard.g.visible = true
    guard.flash.visible = false
    guard.p.set(-5.8 + Math.min(1.1, eye.aspect * 0.56), 0, 42.38)
    guard.g.rotation.y = -1.34
    guard.animate(0, t)
    guard.g.getObjectByName('head').rotation.x = 0.105 + 0.015 * Math.sin(t * 1.2)
    guard.g.getObjectByName('arms').rotation.x = 0.27
    guard.g.getObjectByName('head').rotation.y = 0.48 + 0.12 * Math.sin(t * 0.62)
    eye.fov = 62
    eye.updateProjectionMatrix()
    draw(t)
  }
  const p = eye.position
  let level,
    variant,
    hp,
    mag,
    stock,
    cd,
    load,
    regen,
    scan,
    charge,
    dam,
    phase,
    timer,
    clock,
    count,
    bob,
    aim,
    hit,
    recoil,
    ended,
    truckHP,
    spawned
  let reticle, target, messages, targets, alertUntil, warning, westTime, eastTime
  // Reinforcements use the less watched side of the street. Switch sides
  // between waves to draw them away from the convoy.
  function reinforcement(z) {
    const side =
      Math.abs(westTime - eastTime) < 1 ? (rng() < 0.5 ? -1 : 1) : westTime > eastTime ? 1 : -1
    westTime = eastTime = 0
    spawn(10 * side, z, 1)
    warning = side < 0 ? 'Movement near the west shops' : 'Movement near the east shops'
    alertUntil = clock + 3
    ops.sound(430, 0.25, 0.14)
  }
  const down = (k) => ops.down(k),
    press = (k) => ops.pressed(k)
  const step = (a, b, k, dt) => T.MathUtils.damp(a, b, k, dt)
  function element(style, txt = '') {
    const node = document.createElement('div')
    node.style.cssText =
      'position:absolute;transform:translate(-50%,-50%);text-align:center;white-space:nowrap;pointer-events:none;' +
      style
    node.textContent = txt
    ops.layer.appendChild(node)
    return node
  }
  function spawn(x, z, role = 0) {
    const a = squad.find((b) => !b.g.visible)
    if (!a) return
    Object.assign(a, {
      hp: role === 2 ? 5 : level === 0 ? 2 : 3,
      role,
      cool: 1.18 + rng(),
      side: rng() > 0.5 ? 1 : -1,
      seen: 0,
      recover: 0,
      burst: 0,
      blink: 0,
      age: 0,
      flinch: 0,
    })
    a.p.set(x, 0, z)
    for (let step = 1; blocked(a.p) && step < 30; step++) {
      a.p.set(x + Math.cos(step * 2.4) * step * 0.36, 0, z + Math.sin(step * 2.4) * step * 0.36)
    }
    if (blocked(a.p)) a.p.set(-2.35, 0, clamp(z, -53, 53))
    a.g.visible = true
  }
  function start(l, v = 0) {
    init()
    environment()
    fieldSupplies.start(world, l)
    fieldFX.start(world)
    fieldMap.start()
    guidePath.start(world)
    ammo = [
      [30, 120],
      [5, 15],
    ]
    equip(0, true)
    leanOffset.set(0, 0, 0)
    lean = 0
    scope = document.createElement('div')
    scope.id = 'scope'
    scope.hidden = true
    scope.innerHTML = '<div><b></b><i></i><span>4× &nbsp; NORTHSTAR</span></div>'
    ops.layer.append(scope)
    climb = trigger = 0
    level = l
    variant = v
    ended = false
    alertUntil = westTime = eastTime = 0
    seed = 1 + Math.floor(Math.random() * 2147483645)
    hp = truckHP = 100
    mag = 30
    stock = 120
    cd =
      load =
      regen =
      scan =
      charge =
      dam =
      phase =
      timer =
      clock =
      count =
      bob =
      aim =
      hit =
      recoil =
      spawned =
        0
    p.set(-3.7, 1.64, 43)
    eye.rotation.set(0, 0, 0)
    eye.fov = 69
    eye.updateProjectionMatrix()
    gun.visible = true
    truck.position.z = truckBounds.z = 33
    for (const a of squad) a.g.visible = false
    trails.reset()
    if (onDeck()) {
      carrier.reset(level)
      if (mode === 9) {
        spawn(-2, 20)
        spawn(6, 9, 1)
        spawn(-3, -13)
        if (level > 0) spawn(4, -28, 2)
      } else {
        p.set(-2, 1.64, 17)
        spawn(-4, -6)
        spawn(5, -11, 1)
        if (level === 2) spawn(-7, -20, 2)
      }
      deckTarget = element('font:600 11px Consolas;color:#aeeaf4;background:#051a1cb8;padding:4px')
    } else if (!variant) {
      spawn(-3, 20)
      spawn(6.3, 13.9, 1)
      spawn(-6, -1)
      if (l > 0) spawn(11, -3, 1)
    } else {
      spawn(-4, 15)
      spawn(2.2, 15, 1)
    }
    reticle = element('left:50%;top:50%;color:white;font:24px Arial;text-shadow:0 1px 3px #000', '+')
    target = element(
      'font:700 12px Consolas;color:#cdff9e;background:#051a1cde;padding:5px 8px;border-bottom:2px solid #b8fb75',
    )
    messages = element(
      'left:50%;top:65%;color:#ffdd9f;font:700 13px Consolas;text-shadow:0 2px 4px #000',
    )
    targets = squad.map(() =>
      element('font:600 12px Consolas;color:#ffad7e;text-shadow:0 1px 3px black'),
    )
  }
  function inside(q, o, r) {
    return Math.abs(q.x - o.x) < o.w + r && Math.abs(q.z - o.z) < o.d + r
  }
  function blocked(q, r = 0.36) {
    return Math.abs(q.x) > 13.42 || Math.abs(q.z) > 55.5 || obstacles.some((o) => inside(q, o, r))
  }
  function move(q, x, z) {
    q.x += x
    if (blocked(q)) q.x -= x
    q.z += z
    if (blocked(q)) q.z -= z
  }
  // Clip rays against obstacle boxes in all three dimensions, including low cover.
  function ray(q, d, reach) {
    for (const b of obstacles) {
      const ix = 1 / (d.x || 0.000001),
        iy = 1 / (d.y || 0.000001),
        iz = 1 / (d.z || 0.000001)
      const ax = (b.x - b.w - q.x) * ix,
        bx = (b.x + b.w - q.x) * ix,
        az = (b.z - b.d - q.z) * iz,
        bz = (b.z + b.d - q.z) * iz,
        ay = -q.y * iy,
        by = (b.h - q.y) * iy
      const t = Math.max(Math.min(ax, bx), Math.min(az, bz), Math.min(ay, by), 0)
      if (t <= Math.min(Math.max(ax, bx), Math.max(az, bz), Math.max(ay, by), reach)) reach = t
    }
    return reach
  }

  function shoot() {
    const d = eye.getWorldDirection(V())
    let len = Math.min(ray(p, d, 92), d.y < 0 ? -p.y / d.y : Infinity),
      victim = null
    for (const a of squad) {
      if (!a.g.visible) continue
      for (const h of [0.37, 0.81, 1.25, 1.64]) {
        const v = a.p
            .clone()
            .add(V(0, h, 0))
            .sub(p),
          along = v.dot(d)
        const radius = (h > 1.4 ? 0.29 : 0.41) + along * [0.013, 0.006, 0.001][level]
        if (along > 0 && along < len && v.lengthSq() - along * along < radius * radius) {
          victim = a
          len = along
        }
      }
    }
    mag--
    cd = sniper ? 0.96 : 0.113 + (down('Fire') && !press('Fire') ? Math.max(-0.06, cd) : 0)
    trigger = 0
    recoil = 0.95
    if (sniper) {
      ops.noise(0.62, 1250, 0.74)
      ops.sound(104, 0.36, 0.43)
    }
    ops.noise(0.06, 5100 + rng() * 900, 0.54)
    ops.noise(0.31, 780 + rng() * 220, 0.42)
    ops.sound(135 + rng() * 22, 0.18, 0.28)
    const origin = muzzle.getWorldPosition(V()),
      end = p.clone().addScaledVector(d, len)
    trails.fire(origin, end)
    fieldFX.shot(origin, len < 92 ? end : null, !!victim)
    kickView()
    const impulse = (sniper ? 2.3 : 1) * (0.013 - aim * 0.006) * (0.82 + rng() * 0.32)
    climb += impulse
    eye.rotation.x += impulse
    if (victim) {
      victim.flinch = 1
      victim.hp = Math.max(0, victim.hp - (sniper ? 4 : 1))
      hit = 0.14
      if (victim.hp === 0) {
        victim.g.visible = false
        count++
        hit = 0.23
        ops.sound(550, 0.21, 0.15)
      }
    }
  }
  function actors(dt) {
    for (const a of squad) {
      if (!a.g.visible) continue
      a.age += dt
      a.cool -= dt
      a.blink -= dt
      const truckTarget = variant && a.role === 1 && dist(p, a.p) > 9
      const goal = truckTarget ? truck.position.clone().add(V(0, 1.28, 0)) : p
      const source = a.p.clone().add(V(0, 1.31, 0))
      const offset = goal.clone().sub(source)
      const r = offset.length()
      offset.normalize()
      const obscured = fieldSupplies.blocks(source, goal)
      const clear = !obscured && r < 42 && ray(source, offset, r) >= r - (truckTarget ? 4.7 : 0.05)
      a.seen = clear ? a.seen + dt : 0
      const stride = (a.role === 1 ? 3.64 : a.role === 2 ? 1.66 : 2.6) * [0.77, 1, 1.27][level]
      const advance = clear ? clamp((r - (a.role === 1 ? 6 : 15)) * 0.25, -0.71, 1) : 1
      const side = obscured ? a.side * 1.2 : clear ? a.side * Math.sin(a.age * 1.7) * 0.86 : 0
      let vx = (offset.x * advance - offset.z * side) * dt * stride,
        vz = (offset.z * advance + offset.x * side) * dt * stride
      for (const b of squad) {
        if (b === a || !b.g.visible) continue
        const span = dist(a.p, b.p)
        if (span < 1.3) {
          const repulse = ((1.3 - span) * dt * 2) / Math.max(0.01, span)
          vx += (a.p.x - b.p.x) * repulse
          vz += (a.p.z - b.p.z) * repulse
        }
      }
      const q = a.p.clone()
      move(a.p, vx, vz)
      if (dist(q, a.p) < 0.005 && !clear) {
        // Sidestep the obstruction towards the open lane instead of firing through it.
        const side = Math.abs(a.p.x) > 2 ? -Math.sign(a.p.x) : a.side
        move(a.p, side * stride * dt, 0)
        if (dist(q, a.p) < 0.005) move(a.p, 0, a.side * dt * stride)
      }
      const speedX = (a.p.x - q.x) / Math.max(0.001, dt),
        speedZ = (a.p.z - q.z) / Math.max(0.001, dt)
      const walk = Math.hypot(speedX, speedZ) > 0.15 ? Math.sin(a.age * 10) * 0.51 : 0
      const desired = Math.atan2(offset.x, offset.z),
        delta = desired - a.g.rotation.y
      a.g.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 12))
      if (a.seen > [1.33, 0.89, 0.53][level] && a.cool <= 0 && clock > 2.3) {
        const chance = [0.39, 0.56, 0.73][level] * (r > 27 ? 0.7 : 1)
        const accurate = rng() < chance
        const end = goal.clone()
        if (!accurate) end.add(V(rng() * 3 - 1.5, 1.42, 0))
        trails.fire(source, end, true)
        a.blink = 0.087
        ops.noise(0.17, 1280, 0.18)
        a.cool = [2.26, 1.63, 1.07][level] * (0.82 + rng() * 0.37)
        if (accurate) {
          if (truckTarget) truckHP -= [4, 6, 9][level]
          else {
            hp -= [6, 9, 13][level]
            dam = 0.54
            regen = 4
            ops.sound(98, 0.19, 0.25)
          }
        }
      }
      a.flash.visible = a.blink > 0
      const sin = Math.sin(a.g.rotation.y),
        cos = Math.cos(a.g.rotation.y)
      a.animate(walk, a.age, {
        forward: speedX * sin + speedZ * cos,
        side: speedX * cos - speedZ * sin,
        aimPitch: Math.asin(clamp(offset.y, -1, 1)),
        hit: a.flinch,
      })
      a.flinch *= Math.exp(-dt * 12)
    }
  }

  function screen(label, q, text, marker = false) {
    const v = q.clone().applyMatrix4(eye.matrixWorldInverse)
    if (v.z > -0.05) {
      if (!marker) {
        label.hidden = true
        return
      }
      v.x = v.x < 0 ? -2 : 2
      v.y = 0
    } else v.applyMatrix4(eye.projectionMatrix)
    label.hidden = false
    label.style.left = clamp(50 + v.x * 50, 10, 90) + '%'
    label.style.top = clamp(50 - v.y * 50, 24, 75) + '%'
    label.textContent = (v.x < -0.8 ? '◀ ' : v.x > 0.8 ? '▶ ' : '') + text
  }
  function end(win, reason) {
    if (variant) story.report(truckHP)
    if (mode === 9) story.report(hp)
    ended = true
    ops.finish(
      win,
      reason + '  /  ' + count + ' contacts cleared  /  ' + fieldSupplies.collected + ' of 3 cases',
    )
  }
  function supply() {
    ammo = [
      [30, 120],
      [5, 15],
    ]
    ;[mag, stock] = ammo[Number(sniper)]
    load = 0
    hp = Math.min(100, hp + 32)
    ops.sound(720, 0.36, 0.19)
  }
  function objectives(dt) {
    let stepNumber = phase
    let label, tip, q, goal
    if (onDeck()) {
      const { panels } = carrier
      const pending = panels
        .slice(0, 2)
        .filter((a) => !a.online)
        .sort((a, b) => dist(a.p, p) - dist(b.p, p))
      const station = pending[0] || panels[2]
      stepNumber = mode === 10 ? 0 : 2 - pending.length
      deckTarget.hidden = true
      if (pending.length === 2) screen(deckTarget, pending[1].p, pending[1].name, true)
      q = station.p
      label = station.name
      const close = dist(p, q) < 3.4
      const danger = squad.some((a) => a.g.visible && dist(q, a.p) < 12)
      goal = pending.length
        ? 'Restore deck systems   /   ' + (2 - pending.length) + ' of 2'
        : mode === 9
          ? 'Capture the bridge'
          : 'Take command of Kestrel'
      tip = !close
        ? 'Reach the ' + label.toLowerCase() + ' terminal'
        : !pending.length && danger
          ? 'Clear contacts near the bridge'
          : pending.length
            ? 'E   /   Restore ' + label.toLowerCase()
            : mode === 9
              ? 'E   /   Secure bridge'
              : 'E   /   Take the helm'
      if (close && press('KeyE') && (pending.length || !danger)) {
        station.activate()
        if (pending.length) {
          supply()
          if (pending.length === 2) {
            story.speak('Ivo', 'One terminal left. Watch the other end of the deck.')
            spawn(2, -36, 1)
            if (level > 0) spawn(-6, -20)
          } else {
            story.speak('Mara', 'Bridge unlocked. Take it before they cut the link.')
            spawn(2, -2, 1)
            if (level > 0) spawn(-2, 5)
          }
        } else if (mode === 9) return end(true, 'Bridge captured. Flight deck secured.')
        else {
          for (const a of squad) a.g.visible = false
          trails.reset()
          gun.visible = false
          guidePath.hide()
          carrier.takeHelm()
          return
        }
      }
    } else if (!variant) {
      const loc = [V(10, 2.3, 12), V(-10, 2.3, -31), V(-10, 2.3, -31), V(-3, 2, -53)]
      q = loc[phase]
      label = ['MARKET', 'RELAY', 'UPLINK', 'HELICOPTER'][phase]
      goal = [
        'Recover the market radio',
        'Connect the radio at Transit',
        'Defend the relay',
        'Board the helicopter',
      ][phase]
      const nearby = dist(p, q) < 3.6
      tip =
        phase < 2
          ? nearby
            ? 'E  /  ' + goal
            : phase === 0
              ? 'Follow the arrows to the market  /  E to collect'
              : 'Follow the arrows to Transit  /  E to connect'
          : phase === 2
            ? dist(p, q) < 12
              ? 'Stay inside the relay zone'
              : 'Upload paused   /   Return to the relay'
            : nearby
              ? 'E   /   Board for Kestrel'
              : 'Follow the arrows to the helicopter at North Pier'
      if (phase < 2 && nearby && press('KeyE')) {
        phase++
        supply()
        if (phase === 1) {
          story.speak('Mara', 'That’s Kestrel’s frequency. Patch me into the transit relay.')
          spawn(-3, -24)
          spawn(8, -33, 1)
          spawn(-12, -35)
          if (level === 2) spawn(2, -9, 1)
        } else {
          story.speak(
            'Ivo',
            'I have a signal. Stay by the relay for 15 seconds while the coordinates come through.',
          )
          spawn(-2, -52, 2)
          spawn(-3, -11)
          spawn(8, -30, 1)
          timer = 15
        }
      } else if (phase === 2) {
        if (dist(p, q) < 12) timer -= dt
        goal += '  •  ' + Math.max(0, Math.ceil(timer)) + ' s'
        if (timer < 8 && !spawned) {
          spawned = 1
          spawn(4, -49)
          if (level > 0) reinforcement(-10)
        }
        if (timer <= 0) {
          phase = 3
          story.speak(
            'Mara',
            'They’ve taken Kestrel. Get to the helicopter on North Pier. Ivo will fly you out.',
          )
          supply()
          spawn(3, -53, 2)
        }
      } else if (phase === 3 && nearby && press('KeyE'))
        return end(true, 'Signal restored. Team extracted.')
    } else {
      const stops = [11, -16, -46]
      q = truck.position.clone().add(V(0, 4.35, 0))
      label = 'RELIEF  ' + Math.ceil(Math.max(0, truckHP)) + '%'
      const close = dist(p, truck.position) < 13
      goal = 'Escort  •  Checkpoint ' + (phase + 1) + ' / 3'
      const danger = squad.some((a) => a.g.visible && dist(a.p, truck.position) < 17)
      const halted = truck.position.z <= stops[phase]
      const laneBlocked = Math.abs(p.x) < 2.1 && p.z < truck.position.z && truck.position.z - p.z < 5.1
      tip = !close
        ? 'Stay within 13 m of the truck'
        : laneBlocked
          ? 'Step aside to let the truck pass'
          : halted && danger
            ? 'Clear nearby contacts'
            : halted
              ? 'E  /  Repair and release convoy'
              : 'Escort the truck along the boulevard'
      if (!halted && close && !laneBlocked) {
        truck.position.z = Math.max(stops[phase], truck.position.z - dt * 3.26)
        truckBounds.z = truck.position.z
      }
      if (halted && !danger && close && press('KeyE')) {
        supply()
        truckHP = Math.min(100, truckHP + 22)
        phase++
        if (phase === 3) return end(true, 'Convoy delivered to North Pier.')
        story.speak(
          'Mara',
          phase === 1
            ? 'The hospital just switched to battery power.'
            : 'One more checkpoint. I can see the loading bay.',
        )
        const z = stops[phase]
        spawn(-3, z + 3, 1)
        spawn(3, z - 6, 2)
        reinforcement(z - 2)
        if (level > 0) spawn(-3, truck.position.z + 12, 1)
        if (level === 2) spawn(-10, z + 9)
      }
    }
    const close = dist(p, q) < (variant ? 13 : onDeck() ? 3.4 : stepNumber === 2 ? 12 : 3.6)
    const route = guidePath.update(p, q, obstacles, stepNumber, close)
    fieldMap.update({
      route,
      dt,
      p,
      yaw: eye.rotation.y,
      obstacles,
      squad,
      scan,
      goal: q,
      truck: variant ? truck : null,
      caches: fieldSupplies.available,
    })
    screen(target, q, label + '  ' + Math.round(dist(q, p)) + ' M', true)
    if (route.length > 1) {
      const next = route[1],
        bearing = Math.atan2(p.x - next.x, p.z - next.z) - eye.rotation.y
      const angle = Math.atan2(Math.sin(bearing), Math.cos(bearing))
      if (Math.abs(angle) > 1.13) tip = (angle > 0 ? 'Turn left' : 'Turn right') + '   /   ' + label
    }
    messages.textContent =
      load > 0
        ? 'Reloading'
        : sniper && !mag && !stock
          ? '1  /  Switch to rifle'
          : !mag
            ? 'R  /  Reload'
            : clock < alertUntil
              ? warning
              : ''
    ops.hud({
      objective: goal,
      tip,
      health: hp,
      weapon: sniper ? 'Northstar   /   1 Rifle' : 'AR–12   /   2 Sniper',
      ammo: mag + ' / ' + stock,
      extra: charge > 0 ? 'Scan  ' + Math.ceil(charge) + ' s' : 'Q  /  Pulse ready',
      damage: dam,
    })
  }
  function update(dt) {
    if (ended) return
    clock += dt
    if (onDeck() && carrier.helm) {
      carrier.navigate(dt, eye, (q, name) => screen(target, q, name, true), end)
      if (!ended) draw(clock)
      return
    }
    p.sub(leanOffset)
    if (press('Digit1')) equip(0)
    if (press('Digit2')) equip(1)
    cd = Math.max(-dt, cd - dt)
    trigger = press('Fire') ? 0.125 : trigger - dt
    const recover = climb * (1 - Math.exp(-dt * 12))
    eye.rotation.x -= recover
    climb -= recover
    scan -= dt
    charge -= dt
    dam = Math.max(0, dam - dt * 1.9)
    hit -= dt
    regen -= dt
    if (regen < 0) hp = Math.min(100, hp + dt * [11, 7, 3][level])
    if (press('KeyQ') && charge <= 0) {
      scan = 4
      charge = 12
      ops.sound(1040, 0.44, 0.15)
    }
    const axis = (a, b) => +down(a) - down(b)
    aim = step(aim, down('Aim') && load <= 0 ? 1 : 0, sniper ? 11 : 16, dt)
    const sens = 0.0022 * (1 - (sniper ? 0.82 : 0.48) * aim)
    const keyLook = sniper ? 1 - 0.76 * aim : 1
    eye.rotation.y += axis('ArrowLeft', 'ArrowRight') * dt * 1.85 * keyLook - ops.mouseX * sens
    eye.rotation.x = clamp(
      eye.rotation.x + axis('ArrowUp', 'ArrowDown') * dt * 1.2 * keyLook - ops.mouseY * sens,
      -1.18,
      1.18,
    )
    const x = axis('KeyD', 'KeyA'),
      z = axis('KeyS', 'KeyW'),
      crouch = down('ControlLeft') || down('KeyC')
    const run = !crouch && down('ShiftLeft') && !down('Aim') && !down('Fire')
    const pace = ((crouch ? 2.2 : run ? 7.5 : 4.6) * (1 - aim * 0.45)) / Math.max(1, Math.hypot(x, z))
    const y = eye.rotation.y
    if (p.x < 0) westTime += dt
    else eastTime += dt
    move(
      p,
      (x * Math.cos(y) + z * Math.sin(y)) * pace * dt,
      (z * Math.cos(y) - x * Math.sin(y)) * pace * dt,
    )
    if (x || z) bob += dt * pace * 2.5
    const sway = x || z ? Math.sin(bob) * 0.013 : 0
    p.y = step(p.y, (crouch ? 0.83 : 1.62) + sway, 15, dt)
    lean = step(lean, run ? 0 : axis('KeyX', 'KeyZ'), 13, dt)
    const side = V(Math.cos(y), 0, -Math.sin(y)).multiplyScalar(Math.sign(lean))
    const reach = Math.max(0, ray(p, side, 0.68) - 0.1)
    leanOffset.copy(side).multiplyScalar(Math.min(reach, 0.58 * Math.abs(lean)))
    p.add(leanOffset)
    eye.rotation.z = -Math.sign(lean) * leanOffset.length() * 0.27
    recoil *= Math.exp(-dt * 18)
    gun.position.set(
      (0.196 + sway) * (1 - aim),
      -0.217 + aim * 0.061 + sway * 0.5 - recoil * 0.018,
      -0.59 + recoil * 0.062,
    )
    gun.rotation.set(recoil * 0.066, -0.044 * (1 - aim), load > 0 ? -0.65 : run ? -0.28 : 0)
    animateView(dt, aim, load, recoil, run, !!(x || z))
    muzzle.visible = false
    const scoped = sniper && aim > 0.75
    scope.hidden = !scoped
    gun.visible = !scoped
    eye.fov = 69 - aim * (sniper ? 50 : 21) + (run ? 4 : 0)
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld(true)
    if (load > 0) {
      load -= dt
      if (load <= 0) {
        const ammo = Math.min(stock, (sniper ? 5 : 30) - mag)
        stock -= ammo
        mag += ammo
        ops.sound(380, 0.13, 0.12)
      }
    } else if ((press('KeyR') || !mag) && stock && mag < (sniper ? 5 : 30)) {
      load = sniper ? 1.82 : 1.37
      ops.noise(0.19, 1300, 0.11)
    } else if ((down('Fire') || trigger > 0) && cd <= 0 && mag) shoot()
    fieldFX.update(dt)
    if (!sniper && !mag && !stock) {
      stock = 30
      load = 3.5
    }

    const kit = fieldSupplies.update(dt, p, variant ? truck : null, hp, truckHP)
    hp = kit.hp
    truckHP = kit.truckHP
    if (kit.ammo) {
      if (sniper) {
        stock += 5
        ammo[0][1] += kit.ammo
      } else {
        stock += kit.ammo
        ammo[1][1] += 5
      }
    }
    actors(dt)
    trails.update(dt)
    if (hp <= 0 || truckHP <= 0)
      return end(false, hp <= 0 ? 'Team down. Use low cover to recover.' : 'Relief truck disabled.')
    reticle.textContent = hit > 0 ? '×' : aim > 0.68 ? '' : '+'
    reticle.style.color = hit > 0 ? '#ff8b49' : 'white'
    squad.forEach((a, i) => {
      const tag = targets[i]
      tag.hidden = true
      if (a.g.visible && (scan > 0 || a.blink > 0 || a.seen > 0.22)) {
        const point = a.p.clone().add(V(0, 2.24, 0))
        screen(
          tag,
          point,
          (a.role === 2 ? '▣ ' : a.role === 1 ? '▼ ' : '◆ ') +
            (scan > 0 ? Math.ceil(dist(p, a.p)) + ' m' : ''),
          scan > 0,
        )
      }
    })
    objectives(dt)
    if (!ended) draw(clock)
  }
  return {
    start,
    update,
    preview,
    suspend() {
      ended = true
    },
  }
})()
