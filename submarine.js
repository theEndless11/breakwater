// Hollow Sound. Distances and sensor rules are fictional arcade values.
const submarineMode = (() => {
  const sea = new T.Scene(),
    eye = new T.PerspectiveCamera(63, 1, 0.28, 840)
  const { sin, cos, PI } = Math,
    tau = 2 * PI
  const { clamp, damp, smoothstep } = T.MathUtils
  const time = { value: 0 },
    nav = group(sea),
    rocks = group(sea)
  const aqua = new T.MeshBasicMaterial({ color: 0x67fff3 }),
    orange = new T.MeshBasicMaterial({ color: 0xff753e })
  const cold = new T.MeshBasicMaterial({ color: 0xb8faff }),
    shadow = 0x12222a
  const barriers = [
    [-22, 82, 17, -24],
    [34, 19, 26, -14],
    [-93, -66, 28, -9],
    [107, -132, 21, -7],
    [-48, -171, 23, -31],
  ]
  const exit = V(4, -31, -210)
  let initialized = false,
    rng = 555
  const random = () => (rng = (rng * 16807) % 2147483647) / 2147483647
  const noise = `
 uniform float t;
 float hash(vec2 v){vec3 p=fract(v.xyx*.1031);p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
 float n(vec2 v){vec2 i=floor(v),u=fract(v);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
 `
  const schools = [],
    hunters = [],
    pods = [],
    thrusters = []
  let wave, decoy, hull, sonarMap, water, light, particles, glow, courier
  let escort, integrity, leg, approachSide, threatened, repairing, advancing, progress
  // The relief craft takes the deep channel between the two central reefs.
  const channel = new T.CatmullRomCurve3([
    V(10, -34, 181),
    V(19, -37, 90),
    V(-24, -50, 18),
    V(-42, -32, -58),
    V(22, -23, -134),
    exit,
  ])
  const channelLength = channel.getLength()
  const routeMarks = channel.getSpacedPoints(36)
  const floor = (x, z) => -84 + 2.3 * sin(x * 0.069 + sin(z * 0.09)) + 1.8 * sin(0.17 * z)
  function init() {
    if (initialized) return
    initialized = true
    sea.fog = new T.FogExp2(0x0c4354, 0.0106)
    const amb = new T.HemisphereLight(0xb6f4ff, 0x153952, 2.3)
    const sun = new T.DirectionalLight(0xb4faff, 3.5)
    sun.position.set(25, 75, -38)
    sea.add(amb, sun)
    const fill = new T.DirectionalLight(0x8fd6f7, 1.25)
    fill.position.set(-30, 19, 36)
    sea.add(fill)
    const sky = new T.ShaderMaterial({
      uniforms: { t: time },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
    varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      vec2 surface=d.xz/(max(.0,d.y)+.12)*8.+cameraPosition.xz*.092;
      float light=max(0.,dot(d,normalize(vec3(.26,.63,-.94))));
      vec3 col=mix(vec3(.004,.048,.105),vec3(.05,.27,.34),smoothstep(-.75,.04,d.y));
      col=mix(col,vec3(.14,.62,.69),smoothstep(.01,.9,d.y));
      vec2 q=surface*vec2(1.,2.2);
      float swell=n(q*.5+t*.18)+.52*n(q*1.3-t*.24)+.22*n(q*3.9+t*.3);
      col+=vec3(.48,.91,.98)*(swell-.54)*smoothstep(.05,.82,d.y)*.58;
      float rayline=atan(d.x-.34,d.y-.86)*42.+t*.09;
      float shaft=n(vec2(rayline,0.))+.42*n(vec2(rayline*3.,t*.06));
      col+=vec3(.52,.91,.96)*(shaft*.078+max(shaft-.8,0.)*.22)*pow(light,2.);
      col+=vec3(.65,.98,.99)*pow(light,14.)*(.28+.35*swell);
      gl_FragColor=vec4(col,1.);
    }`,
    })
    water = mesh(sea, new T.SphereGeometry(695, 32, 20), sky, 0, 0, 0)
    const surface = new T.PlaneGeometry(820, 820, 145, 145)
    surface.rotateX(-PI / 2)
    const xyz = surface.attributes.position
    for (let i = 0; i < xyz.count; i++) xyz.setY(i, floor(xyz.getX(i), xyz.getZ(i)) + random() * 1.6)
    surface.computeVertexNormals()
    const sand = new T.MeshStandardMaterial({ color: 0x446665, roughness: 1 })
    sand.onBeforeCompile = (s) => {
      s.uniforms.t = time
      s.vertexShader =
        'varying vec3 site;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsite=position;')
      s.fragmentShader =
        noise +
        'varying vec3 site;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
   #include <color_fragment>
   vec2 q=site.xz*.14;
   float a=abs(n(q+t*.15)-n(q*1.55-t*.12));
   float b=abs(n(q*1.72+t*.14)-n(q*.96-t*.1));
   diffuseColor.rgb*=.48+n(q*.24)*.52+n(q*11.)*.15+max(0.,1.-min(a,b)*15.)*.23;
   `,
        )
    }
    mesh(sea, surface, sand, 0, 0, 0)
    const stone = new T.DodecahedronGeometry(1, 1)
    const basalt = (x, y, z, w, h, d) => {
      const b = mesh(rocks, stone, 0x233e46, x, y, z, w, h, d)
      b.rotation.y = random() * 0.72
      return b
    }
    for (const [x, z, r, top] of barriers) {
      basalt(x, -82, z, r, 82 + top, r)
      for (let i = 0; i < 14; i++)
        basalt(
          x + sin(i) * r * 0.7,
          -83,
          z + cos(i) * r * 0.7,
          r * 0.42,
          (83 + top) * (0.52 + 0.42 * random()),
          r * 0.42,
        )
    }
    for (const s of [-1, 1]) {
      for (let i = -16; i <= 16; i++) {
        basalt(s * (234 + random() * 18), -72, 19 * i, 32 + random() * 16, 64 + random() * 56, 36)
        basalt(20 * i, -79, s * 290, 28, 65 + random() * 75, 31)
      }
    }
    for (let i = 0; i < 525; i++) {
      const x = 414 * random() - 207,
        z = 510 * random() - 255,
        r = 1 + random() * 5
      basalt(x, -82, z, r * 1.6, r, r)
      if (i % 3) continue
      for (let j = 0; j < 5; j++) {
        const a = x + random() * 4,
          b = z + random() * 4,
          h = 2 + random() * 6
        rod(rocks, 0x2a6765, V(a, -83, b), V(a + 1, -83 + h, b + 1), 0.25)
        oval(rocks, aqua, a + 1, -83 + h, b + 1, 0.31, 0.21, 0.31)
      }
    }
    // Wrecked survey barges, broken ribs and shipping containers around the canyon.
    for (const [x, z] of [
      [-124, 56],
      [118, -73],
      [52, 150],
    ]) {
      const wreck = group(sea, x, -74, z)
      wreck.rotation.z = 0.22
      wreck.rotation.y = 0.52
      box(wreck, 0x784432, 0, 0, 0, 17, 9, 62)
      box(wreck, 0x353d3e, 0, 5, 0, 17, 0.65, 63)
      box(wreck, 0x536062, 0, 10, 15, 13, 12, 14)
      box(wreck, shadow, 0, 14, 15, 14, 2, 15)
      for (let j = 0; j < 9; j++) {
        box(wreck, 0x4f4f48, -8, 7, j * 4 - 27, 0.45, 6, 0.45)
        box(wreck, 0x4f4f48, 8, 7, j * 4 - 27, 0.45, 6, 0.45)
      }
      for (let j = 0; j < 5; j++)
        box(wreck, j % 2 ? 0x885538 : 0x385360, 2, 8, j * 6 - 25, 11, 5, 5).rotation.y = random() * 0.25
      rod(wreck, shadow, V(0, 12, 16), V(0, 30, 16), 0.33)
      box(wreck, shadow, 0, 28, 16, 8, 0.52, 0.52)
      oval(wreck, orange, 0, 30, 16, 0.59, 0.59, 0.59)
      bakeVehicle(wreck)
    }
    // Transit tunnel with luminous guide strips.
    const gate = group(sea, ...exit.toArray())
    mesh(
      gate,
      new T.CylinderGeometry(20, 20, 51, 28, 1, true),
      new T.MeshStandardMaterial({ color: 0x273842, side: T.DoubleSide }),
      0,
      0,
      -24,
    ).rotation.x = PI / 2
    const rim = new T.TorusGeometry(18, 0.45, 7, 45)
    for (let z = 0; z > -51; z -= 10) mesh(gate, rim, aqua, 0, 0, z)
    for (let i = 0; i < 8; i++)
      rod(
        gate,
        0x74818a,
        V(19 * sin((i * PI) / 4), 19 * cos((i * PI) / 4), 0),
        V(19 * sin((i * PI) / 4), 19 * cos((i * PI) / 4), -48),
        0.75,
      )
    bakeVehicle(gate)
    batch(rocks)
    hull = fleet.sub.clone()
    hull.scale.setScalar(0.215)
    nav.add(hull)
    const prop = group(nav, 0, 0, 10.62)
    for (let i = 0; i < 6; i++) {
      const at = group(prop)
      at.rotation.z = (i * PI) / 3
      box(at, 0x778982, 0, 0.51, 0, 0.26, 1, 0.1).rotation.y = 0.5
    }
    bakeVehicle(prop)
    thrusters.push(prop)
    courier = group(sea)
    courier.add(hull.clone())
    courier.scale.setScalar(1.27)
    const cargo = group(courier)
    for (const side of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        box(cargo, 0xe9a446, side * 1.38, 0.37, i * 3.2, 1.65, 1.65, 2.94)
        box(cargo, cold, side * 1.38, 1.21, i * 3.2, 1.4, 0.05, 0.43)
      }
      oval(cargo, aqua, side * 1.45, 0.5, 4.74, 0.39, 0.37, 0.13)
    }
    bakeVehicle(cargo)
    const screw = prop.clone()
    courier.add(screw)
    thrusters.push(screw)
    for (const s of [-1, 1]) {
      oval(nav, cold, 0.85 * s, 0.2, -7, 0.14, 0.15, 0.36)
      oval(nav, aqua, 0.55 * s, 0.65, 7, 0.16, 0.18, 0.35)
    }
    light = new T.SpotLight(0x99fcff, 7600, 95, 0.48, 0.86, 1.75)
    light.position.set(0, 0.68, -7)
    light.target.position.set(0, -6, -40)
    nav.add(light, light.target)
    glow = new T.ShaderMaterial({
      uniforms: { intensity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      vertexShader: `varying float fade;void main(){fade=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float fade;uniform float intensity;void main(){gl_FragColor=vec4(.39,.94,1.,intensity*.075*fade*fade);}`,
    })
    for (const s of [-1, 1])
      mesh(nav, new T.CylinderGeometry(0.18, 7, 34, 16, 1, true), glow, s * 3, -1, -25).rotation.set(
        1.49,
        0,
        s * 0.125,
      )
    for (let i = 0; i < 2; i++) {
      const pod = group(sea)
      box(pod, 0xef902a, 0, 0, 0, 4, 3, 3)
      for (const s of [-1, 1]) box(pod, shadow, s * 1.35, 0, 0, 0.45, 3.2, 3.1)
      box(pod, cold, 0, 1.65, 0, 3, 0.3, 1)
      rod(pod, shadow, V(0, -66, 0), V(0, -1, 0), 0.17)
      for (let j = 0; j < 3; j++) mesh(pod, rim, aqua, 0, j - 1, 0, 0.44, 0.44, 0.44).rotation.x = PI / 2
      bakeVehicle(pod)
      pods.push(pod)
    }
    for (let i = 0; i < 6; i++) {
      const g = group(sea)
      oval(g, 0x313846, 0, 0, 0, 2.3, 1.55, 4.2)
      for (const s of [-1, 1]) {
        box(g, 0x5e423b, s * 2, 0, 0, 4, 0.52, 2)
        oval(g, 0x172932, s * 3.9, 0, 0, 1, 1, 2.4)
        oval(g, orange, s * 3.9, 0, -2, 0.79, 0.79, 0.58)
      }
      box(g, orange, 0, 0.15, -3.9, 2.1, 0.44, 0.51)
      bakeVehicle(g)
      hunters.push({ g, center: V(), track: V() })
    }
    const fxSurface = new T.MeshBasicMaterial({
      wireframe: true,
      color: 0x60f6ff,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
    })
    wave = mesh(sea, new T.SphereGeometry(1, 32, 22), fxSurface, 0, 0, 0)
    decoy = oval(sea, cold, 0, 0, 0, 1, 1, 1)
    const motes = new T.BufferGeometry(),
      data = new Float32Array(5500 * 3)
    for (let i = 0; i < data.length; i++) data[i] = random() * 180 - 90
    motes.setAttribute('position', new T.BufferAttribute(data, 3))
    particles = new T.Points(
      motes,
      new T.ShaderMaterial({
        uniforms: { t: time },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float t;varying float a;
   void main(){
   vec3 p=mod(position+vec3(.36,.58,0.)*t-cameraPosition+90.,180.)-90.;
   vec4 eye=viewMatrix*vec4(cameraPosition+p,1.);
   gl_Position=projectionMatrix*eye;gl_PointSize=clamp(75./-eye.z,.8,3.);
   a=smoothstep(1.,9.,-eye.z)*(1.-smoothstep(42.,88.,-eye.z));
   }`,
        fragmentShader: `varying float a;void main(){gl_FragColor=vec4(.64,.94,.98,a*.38);}`,
      }),
    )
    particles.frustumCulled = false
    sea.add(particles)
    for (let i = 0; i < 6; i++) {
      const school = group(sea)
      for (let k = 0; k < 19; k++) {
        const x = random() * 21 - 11,
          y = random() * 5,
          z = random() * 10
        oval(school, 0x6e9d9b, x, y, z, 0.81, 0.24, 0.18)
        box(school, 0x668889, x - 0.73, y, z, 0.39, 0.42, 0.08).rotation.z = 0.7
      }
      bakeVehicle(school)
      schools.push(school)
    }
  }
  let level,
    elapsed,
    yaw,
    speed,
    vertical,
    hp,
    alert,
    blast,
    decay,
    survey,
    lure,
    download,
    found,
    blink,
    signal,
    signalTime,
    done
  const p = nav.position
  const angle = (a) => Math.atan2(sin(a), cos(a))
  function resize() {
    const aspect = innerWidth / innerHeight
    if (eye.aspect !== aspect) {
      eye.aspect = aspect
      eye.updateProjectionMatrix()
    }
  }
  function render(t) {
    time.value = t
    water.position.copy(eye.position)
    schools.forEach((s, i) => {
      s.position.set(149 * sin(i + t * 0.034), -20 - i * 6, 167 * cos(i + t * 0.034))
      s.rotation.y = i + t * 0.034
    })
    renderer.render(sea, eye)
  }
  function preview(t) {
    init()
    resize()
    nav.position.set(0, -28, 173)
    nav.rotation.set(0, 0.16, -0.02)
    light.intensity = 3800
    glow.uniforms.intensity.value = 1
    pods.forEach((m) => (m.visible = false))
    hunters.forEach((h) => (h.g.visible = false))
    courier.visible = false
    wave.visible = decoy.visible = false
    thrusters[0].rotation.z = t
    const distance = Math.max(18, 32 / eye.aspect)
    eye.position.set(-distance, -24 + sin(t * 0.5), 173 - distance * (0.34 + 0.11 * sin(0.19 * t)))
    eye.lookAt(p)
    eye.rotateY(Math.min(0.46, 0.192 * eye.aspect))
    eye.rotateX(0.01)
    render(t)
  }
  function start(difficulty = 1, variant = 0) {
    init()
    resize()
    level = clamp(difficulty, 0, 2)
    hp = 100
    done = false
    elapsed =
      yaw =
      speed =
      vertical =
      alert =
      blast =
      decay =
      survey =
      lure =
      download =
      found =
      blink =
      signalTime =
        0
    p.set(0, -34, 207)
    escort = courier.visible = variant === 1
    integrity = 100
    progress = threatened = leg = 0
    repairing = advancing = false
    if (escort) {
      channel.getPointAt(0, courier.position)
      approachSide = Math.random() < 0.5 ? -1 : 1
      message('Kestrel underway   /   W + Shift to match speed', 4)
    }
    nav.rotation.set(0, 0, 0)
    light.intensity = 7600
    wave.visible = decoy.visible = false
    const flip = Math.random() < 0.5 ? 1 : -1
    pods[0].position.set(-105 + 11 * flip, -55, 91 + 8 * flip)
    pods[1].position.set(115 + 11 * flip, -23, -38 + 8 * flip)
    pods.forEach((m) => (m.visible = !escort))
    hunters.forEach((h, i) => {
      const c = i % 3 === 2 ? exit : pods[i % 3].position
      h.center.copy(c)
      h.g.position.copy(c).add(V((i % 2 ? -1 : 1) * 41, -4, 25))
      h.g.visible = !escort && i < level + 2
      h.track.copy(c)
      h.pursuit = 0
      h.cool = 3
      h.stun = 0
    })
    ops.layer.innerHTML =
      '<canvas style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>'
    sonarMap = ops.layer.firstChild
    ops.sound(370, 0.45, 0.18)
  }
  function moveCourier(dt, quiet) {
    const q = courier.position
    const separation = p.distanceTo(q)
    advancing = separation < 60
    repairing = quiet && separation < 24 && integrity < 100
    if (repairing)
      integrity = Math.min(100, integrity + dt * [3, 2, 1.5][level] * (story.score(2) >= 60 ? 1.5 : 1))
    if (advancing) {
      // Match silent running, slowing briefly if the player falls behind.
      const pace = separation > 38 ? 4.2 : 6.9
      progress = Math.min(1, progress + (dt * pace) / channelLength)
      channel.getPointAt(progress, q)
    }
    // Keep a small cushion between hulls when matching speed astern.
    const offset = p.clone().sub(q)
    if (offset.lengthSq() < 22 * 22) {
      if (offset.lengthSq() < 0.001) offset.set(0, 0, 1)
      p.copy(q).addScaledVector(offset.normalize(), 22)
      avoid(p, 9)
    }
    const direction = channel.getTangentAt(progress)
    courier.rotation.set(
      Math.asin(direction.y),
      Math.atan2(-direction.x, -direction.z),
      0.03 * sin(elapsed),
      'YXZ',
    )
    thrusters[1].rotation.z += dt * (advancing ? 9 : 2)
    if (leg < 3 && progress >= [0.06, 0.37, 0.68][leg]) {
      // The second group intercepts from the far side. The last cuts across both lanes.
      const side = leg === 0 ? approachSide : leg === 1 ? -approachSide : p.x > q.x ? -1 : 1
      const count = level === 0 && leg < 2 ? 1 : 2
      for (let j = 0; j < count; j++) {
        const h = hunters[leg * 2 + j]
        h.g.visible = true
        h.g.position.copy(q).add(V(side * (j ? -72 : 67), j ? 11 : -10, j ? 6 : -41))
        avoid(h.g.position, 4)
        h.track.copy(q)
        h.cool = 3
      }
      leg++
      ops.sound(255, 0.42, 0.25)
      message(
        'Contact   /   ' +
          (count === 2 ? 'both sides' : side > 0 ? 'east channel' : 'west channel') +
          '   /   E sonar',
        2.6,
      )
    }
  }
  function message(s, t = 2) {
    signal = s
    signalTime = t
  }
  function emit(color) {
    wave.visible = true
    wave.position.copy(p)
    wave.material.color.setHex(color)
    decay = 1.1
  }
  function avoid(q, margin) {
    for (const [x, z, r, top] of barriers) {
      if (q.y > top + 3) continue
      const dx = q.x - x,
        dz = q.z - z,
        d = Math.hypot(dx, dz) || 0.001
      const width = r * Math.sqrt(Math.max(0.03, 1 - ((q.y + 82) / (top + 82)) ** 2)) + margin
      if (d < width) {
        q.x = x + (dx * width) / d
        q.z = z + (dz * width) / d
        if (q === p) message('Reef ahead   /   steer around or climb', 0.4)
      }
    }
    q.x = clamp(q.x, -183, 183)
    q.z = clamp(q.z, -224, 225)
    q.y = clamp(q.y, -62, -12)
  }
  function runHunters(dt, quiet) {
    alert = 0
    threatened = 0
    const detection = quiet ? 22 : 43 + Math.abs(speed) * 1.76 + level * 7
    const alarm = survey > 3.3 || blast > 2
    for (const [i, h] of hunters.entries()) {
      if (!h.g.visible) continue
      const q = h.g.position,
        d = q.distanceTo(p)
      h.cool -= dt
      h.stun -= dt
      h.pursuit -= dt
      if (h.stun > 0) {
        h.g.rotation.z += dt * 0.65
        continue
      }
      const fooled = lure > 6 && q.distanceTo(decoy.position) < 110
      // Each patrol falls behind once the escort clears its sector.
      if (escort && q.z - courier.position.z > 83) {
        h.g.visible = false
        continue
      }
      const targetsCourier =
        escort && !fooled && !(alarm && d < 105) && (i % 2 === 0 || d > detection || quiet)
      if (fooled) {
        h.pursuit = 0
        h.track.copy(decoy.position)
      } else if (targetsCourier) {
        h.track.copy(courier.position)
        h.pursuit = 0
        if (q.distanceTo(courier.position) < 38) threatened++
        if (q.distanceTo(courier.position) < 20 && h.cool <= 0) {
          integrity = Math.max(0, integrity - [8, 12, 16][level])
          h.cool = [5.2, 4.6, 4][level]
          ops.noise(0.31, 310, 0.32)
          message('Kestrel hit   /   X decoy or Space pulse', 1.4)
        }
      } else if ((d < detection || (alarm && d < 142)) && h.pursuit < 2) {
        h.pursuit = 3
        h.track.copy(p)
      } else if (h.pursuit <= 0) {
        const a = i * 2 + elapsed * (i % 2 ? 0.24 : -0.22)
        h.track.copy(h.center).add(V(sin(a) * 48, cos(a) * 7, cos(a) * 48))
      }
      if (h.pursuit > 0) {
        alert++
        if (!quiet && d < 64) h.track.copy(p)
        if (d < 23 && h.cool <= 0) {
          hp = Math.max(0, hp - [7, 12, 16][level])
          h.cool = [4.3, 3.8, 3.2][level]
          blink = 0.82
          ops.noise(0.46, 420, 0.32)
          ops.sound(98, 0.36, 0.28)
          message('Hull hit   /   X decoy or Space pulse', 1.3)
        }
      }
      const delta = h.track.clone().sub(q)
      const desired = Math.atan2(-delta.x, -delta.z)
      h.g.rotation.y += angle(desired - h.g.rotation.y) * Math.min(1, dt * 4)
      h.g.rotation.z = damp(h.g.rotation.z, 0.16 * sin(elapsed + i), 4, dt)
      const closing = targetsCourier
        ? delta.lengthSq() < 13 * 13
          ? -4
          : 10 + level * 2
        : h.pursuit > 0 && d < 14
          ? -5
          : h.pursuit > 0
            ? 11 + level * 3
            : fooled
              ? 14
              : 7.5
      if (delta.lengthSq() > 1) q.addScaledVector(delta.normalize(), closing * dt)
      avoid(q, 4)
    }
  }
  function draw(goal, name, heading, dist, dy, quiet) {
    const w = innerWidth,
      h = innerHeight
    if (sonarMap.width !== w || sonarMap.height !== h) {
      sonarMap.width = w
      sonarMap.height = h
    }
    const c = sonarMap.getContext('2d')
    c.clearRect(0, 0, w, h)
    const mint = '#89fff0',
      danger = '#ff8863',
      r = clamp(Math.min(w * 0.095, h * 0.127), 53, 124)
    c.save()
    c.translate(w * 0.034 + r, h * 0.94 - r)
    c.strokeStyle = '#75f3e566'
    c.fillStyle = '#011a24cf'
    c.beginPath()
    c.arc(0, 0, r, 0, tau)
    c.fill()
    c.stroke()
    c.beginPath()
    c.arc(0, 0, r * 0.5, 0, tau)
    c.moveTo(-r, 0)
    c.lineTo(r, 0)
    c.moveTo(0, -r)
    c.lineTo(0, r)
    c.stroke()
    c.save()
    c.rotate(elapsed * 1.65)
    for (let i = 0; i < 19; i++) {
      c.fillStyle = 'rgba(100,255,220,' + (0.18 - i * 0.009) + ')'
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, r, i * -0.049, (i - 1) * -0.049)
      c.fill()
    }
    c.restore()
    c.rotate(yaw)
    function contact(q, color, size, edge = true) {
      const x = q.x - p.x,
        z = q.z - p.z,
        d = Math.hypot(x, z) || 1
      if (!edge && d > 125) return
      const scale = Math.min(r / 125, (r - 5) / d)
      c.fillStyle = color
      c.beginPath()
      c.arc(x * scale, z * scale, size, 0, tau)
      c.fill()
    }
    for (const [x, z, width] of barriers) contact({ x, z }, '#77adb855', (width * r) / 125, false)
    if (decoy.visible) contact(decoy.position, '#fff', 4)
    for (const pod of pods) if (pod.visible) contact(pod.position, mint, 4)
    if (found === 2) contact(exit, mint, 6)
    if (escort) {
      for (let i = Math.ceil(progress * 36); i < routeMarks.length; i++)
        contact(routeMarks[i], '#ffd28a99', 1.8, false)
      contact(exit, mint, 3)
      contact(courier.position, '#ffd28a', 6)
    }
    for (const hunter of hunters)
      if (hunter.g.visible && (survey > 0 || hunter.g.position.distanceTo(p) < 54))
        contact(hunter.g.position, hunter.stun > 0 ? '#85a2ad' : danger, 4, false)
    c.rotate(-yaw)
    c.fillStyle = '#fff'
    c.beginPath()
    c.moveTo(0, -9)
    c.lineTo(-5, 6)
    c.lineTo(5, 6)
    c.fill()
    c.restore()
    c.textAlign = 'center'
    c.font = 'bold 12px Consolas,monospace'
    const tx = w * clamp(0.5 + heading * 0.39, 0.15, 0.85),
      ty = h * 0.35
    c.fillStyle = '#051c2cce'
    c.fillRect(tx - 74, ty - 18, 148, 44)
    c.fillStyle = mint
    c.fillText(
      (heading < -0.17 ? '◀ ' : '') +
        name +
        '  ' +
        Math.round(dist) +
        ' M' +
        (heading > 0.17 ? ' ▶' : ''),
      tx,
      ty,
    )
    c.fillStyle = '#fff'
    c.fillText(
      Math.abs(dy) > 9
        ? (dy > 0 ? 'R CLIMB ' : 'F DIVE ') + Math.round(Math.abs(dy)) + ' M'
        : escort
          ? dist <= 24
            ? 'REPAIR RANGE'
            : dist <= 60
              ? 'IN FORMATION'
              : 'CLOSE TO 60 M'
          : dist < 20
            ? 'IN RANGE'
            : 'DEPTH OK',
      tx,
      ty + 16,
    )
    if (escort) {
      c.fillStyle = '#031624'
      c.fillRect(tx - 74, ty + 26, 148, 5)
      c.fillStyle = threatened ? danger : '#ffd28a'
      c.fillRect(tx - 74, ty + 26, (148 * integrity) / 100, 5)
      c.fillText('HULL ' + Math.ceil(integrity) + '%', tx, ty + 48)
    } else if (download > 0) {
      c.fillStyle = mint
      c.fillRect(tx - 74, ty + 26, (148 * download) / 1.8, 4)
    }
    c.textAlign = 'right'
    c.fillStyle = alert ? danger : mint
    c.fillText(
      alert ? 'TRACKED × ' + alert : quiet ? 'SILENT RUNNING' : 'PASSIVE SONAR',
      w * 0.962,
      h * 0.38,
    )
    c.fillText('DEPTH ' + Math.round(-p.y) + ' M', w * 0.962, h * 0.38 + 20)
    c.fillText(Math.round(speed) + ' M/S', w * 0.962, h * 0.38 + 40)
    if (wave.visible) {
      c.strokeStyle = 'rgba(114,246,255,' + decay * 0.52 + ')'
      c.beginPath()
      c.arc(w * 0.5, h * 0.5, (1.1 - decay) * w * 0.58, 0, tau)
      c.stroke()
    }
  }
  function update(dt) {
    if (done) return
    resize()
    const held = (k) => Number(!!ops.down(k))
    elapsed += dt
    signalTime -= dt
    blink = Math.max(0, blink - dt * 1.5)
    decay -= dt
    survey -= dt
    blast -= dt
    lure -= dt
    const quiet = !!ops.down('ShiftLeft') || !!ops.down('ShiftRight')
    yaw += dt * (held('KeyA') - held('KeyD')) * 1.28
    speed = damp(speed, (held('KeyW') - held('KeyS')) * (quiet ? 7 : 20), 2.6, dt)
    vertical = damp(vertical, (held('KeyR') - held('KeyF')) * (quiet ? 4 : 11), 3.4, dt)
    p.add(V(-sin(yaw) * speed * dt, vertical * dt, -cos(yaw) * speed * dt))
    avoid(p, 9)
    nav.rotation.set(
      0.021 * vertical + 0.012 * sin(elapsed),
      yaw,
      (held('KeyA') - held('KeyD')) * 0.11,
      'YXZ',
    )
    thrusters[0].rotation.z += dt * (2 + speed)
    if (ops.pressed('KeyE') && survey <= 0) {
      survey = 4.5
      emit(0x89fff0)
      ops.sound(895, 0.68, 0.22)
      message('Active sonar   /   hostiles can hear you')
    }
    if (ops.pressed('KeyX') && lure <= 0) {
      lure = 12
      decoy.position.copy(p)
      ops.sound(290, 0.42, 0.18)
      message('Decoy deployed   /   move clear')
    }
    if ((ops.pressed('Fire') || ops.pressed('Space')) && blast <= 0) {
      blast = 5 + level
      emit(0xffda85)
      let disabled = 0
      for (const h of hunters)
        if (h.g.visible && h.g.position.distanceTo(p) < 56) {
          h.stun = 6 - level
          h.pursuit = 0
          disabled++
        }
      ops.noise(0.44, 370, 0.42)
      message(
        disabled ? 'Pulse   /   ' + disabled + ' hunters stunned' : 'Pulse missed   /   56 m range',
      )
    }
    wave.visible = decay > 0
    wave.scale.setScalar(Math.max(0, 1.1 - decay) * 76)
    wave.material.opacity = Math.max(0, decay) * 0.16
    decoy.visible = lure > 6
    decoy.scale.setScalar(0.86 + 0.44 * sin(elapsed * 8))
    if (escort) moveCourier(dt, quiet)
    runHunters(dt, quiet)
    if (hp <= 0 || integrity <= 0) {
      done = true
      ops.finish(
        false,
        escort
          ? integrity <= 0
            ? 'Kestrel lost. Stay close to shield the convoy.'
            : 'Hull breached. Use decoys to break pursuit.'
          : 'Hull breached. ' + found + ' of 2 recorders secured.',
      )
      return
    }
    const idx =
      found === 2
        ? 2
        : !pods[1].visible ||
            (pods[0].visible && pods[0].position.distanceTo(p) < pods[1].position.distanceTo(p))
          ? 0
          : 1
    const goal = escort ? courier.position : idx === 2 ? exit : pods[idx].position
    const distance = Math.hypot(goal.x - p.x, goal.z - p.z),
      dy = goal.y - p.y
    const heading = angle(Math.atan2(goal.x - p.x, p.z - goal.z) + yaw)
    const inside = distance < 19 && Math.abs(dy) < 10
    let tip =
      signalTime > 0
        ? signal
        : alert
          ? 'Hunters tracking   /   X decoy   •   Space pulse'
          : 'W S thrust   •   A D steer   •   R F depth   •   Shift quiet'
    if (escort) {
      if (progress >= 1) {
        done = true
        story.report(integrity)
        ops.finish(true, 'Kestrel reached the tunnel with ' + Math.ceil(integrity) + '% hull.')
        return
      }
      if (!advancing) tip = 'Kestrel waiting   /   close to 60 m'
      else if (signalTime <= 0) {
        tip = threatened
          ? 'Kestrel targeted   /   Space pulse or X decoy'
          : repairing
            ? 'Repair link active   /   stay within 24 m'
            : integrity < 100
              ? 'Repair Kestrel   /   Shift within 24 m'
              : alert
                ? 'Pursuit   /   X decoy'
                : 'W + Shift   /   match convoy speed'
      }
    } else if (inside && idx === 2) {
      done = true
      story.report(hp)
      ops.finish(
        true,
        'Both recorders recovered. Escaped in ' + Math.ceil(elapsed) + ' s with ' + hp + '% hull.',
      )
      return
    } else if (inside) {
      download += dt
      tip = 'Recovering recorder   /   hold position'
      if (download >= 1.8) {
        download = 0
        pods[idx].visible = false
        found++
        hp = Math.min(100, hp + 15 + 5 * story.score(0))
        story.speak(
          'Ivo',
          found === 1
            ? 'I hear voices. Someone got off the wreck.'
            : 'The engineers made it to the ferry. Send a helicopter.',
        )
        ops.sound(740, 0.29, 0.19)
        message(
          found === 2
            ? 'Both secured   /   escape through the tunnel'
            : 'Recorder secured   /   patrol redirected',
          3,
        )
        const h = hunters[2 + level + found - 1]
        h.g.visible = true
        h.g.position.copy(p).add(V(p.x > 0 ? -76 : 76, 0, -24))
        h.center.copy(p)
        h.track.copy(p)
        h.pursuit = 5
      }
    } else {
      download = 0
      if (distance < 26)
        tip = dy > 0 ? 'Release throttle   /   R ascend' : 'Release throttle   /   F dive'
      else if (Math.abs(heading) > 0.18 && signalTime <= 0 && !alert)
        tip =
          (heading < 0 ? 'A   Turn left' : 'D   Turn right') +
          '   /   ' +
          Math.round((Math.abs(heading) * 180) / PI) +
          '°'
    }
    eye.position.copy(p).add(V(sin(yaw) * 26, 8.6 + blink * random(), cos(yaw) * 26))
    eye.lookAt(p.clone().add(V(-sin(yaw) * 34, vertical * 0.63, -cos(yaw) * 34)))
    light.intensity = quiet ? 1200 : 7600
    glow.uniforms.intensity.value = quiet ? 0.15 : 1
    render(elapsed)
    draw(
      goal,
      escort ? 'KESTREL' : ['BOX A', 'BOX B', 'EXIT'][idx],
      heading,
      escort ? p.distanceTo(goal) : distance,
      dy,
      quiet,
    )
    const ready = (t) => (t > 0 ? Math.ceil(t) + ' s' : 'ready')
    ops.hud({
      objective: escort
        ? 'Escort Kestrel  /  ' + Math.floor(progress * 100) + '%'
        : found === 2
          ? 'Escape the canyon'
          : 'Recover recorders  ' + found + ' / 2',
      tip,
      health: hp,
      weapon: 'Space • Pulse',
      ammo: ready(blast),
      extra: 'E Sonar ' + ready(survey) + '   /   X Decoy ' + ready(lure),
      damage: blink,
    })
  }
  return { start, update, preview, suspend() {} }
})()
