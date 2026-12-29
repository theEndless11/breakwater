// Kestrel's long-range kit uses the same gloved hand rig as the standard kit.
// The scope is rendered in 3D up to the handoff to the full-screen optic.
function createMarksman(eye) {
  const base = createViewmodel(eye, true)
  const { gun, muzzle } = base
  gun.name = 'Northstar'
  for (const child of [...gun.children]) {
    if (child.isMesh && child.material.isMeshBasicMaterial) child.removeFromParent()
  }
  const body = group(gun)
  const optic = group(body, 0, 0.156, 0)
  const rubber = 0x12181d,
    graphite = 0x2d343a,
    alloy = 0x596572
  const dark = 0x1a232a,
    copper = 0xd48542,
    ice = 0xabc6ca
  const rim = new T.CylinderGeometry(1, 1, 1, 48)
  function ring(parent, color, z, r, length) {
    const piece = mesh(parent, rim, color, 0, 0, z, r, length, r)
    piece.rotation.x = Math.PI / 2
    return piece
  }
  function ridges(parent, z, radius, width, n) {
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n
      const notch = box(
        parent,
        i === 0 ? copper : graphite,
        radius * Math.sin(a),
        radius * Math.cos(a),
        z,
        0.003,
        0.0035,
        width,
      )
      notch.rotation.z = -a
    }
  }
  // Machined stepped housing with an inset eyecup and flared front bell.
  const profile = [
    [-0.405, 0.069],
    [-0.401, 0.077],
    [-0.315, 0.077],
    [-0.306, 0.074],
    [-0.245, 0.043],
    [-0.232, 0.04],
    [0.046, 0.04],
    [0.054, 0.045],
    [0.078, 0.061],
    [0.089, 0.062],
    [0.132, 0.062],
    [0.143, 0.067],
    [0.183, 0.067],
    [0.189, 0.064],
    [0.189, 0.053],
    [0.168, 0.051],
  ]
  const shell = new T.LatheGeometry(
    profile.map(([z, r]) => new T.Vector2(r, z)),
    48,
  )
  mesh(optic, shell, dark, 0, 0, 0).rotation.x = Math.PI / 2
  ring(optic, graphite, -0.397, 0.078, 0.009)
  ring(optic, copper, -0.379, 0.078, 0.004)
  ring(optic, alloy, -0.329, 0.0775, 0.004)
  ring(optic, graphite, 0.114, 0.064, 0.041)
  ring(optic, copper, 0.136, 0.065, 0.004)
  ring(optic, rubber, 0.151, 0.068, 0.019)
  ridges(optic, 0.114, 0.064, 0.026, 48)
  ridges(optic, 0.152, 0.067, 0.016, 60)
  for (const z of [0.174, 0.182]) {
    const bead = new T.TorusGeometry(0.066, 0.002, 6, 48)
    mesh(optic, bead, graphite, 0, 0, z)
  }
  // Two saddle blocks and visible fasteners on the side facing the player.
  for (const z of [-0.201, 0.008]) {
    ring(optic, graphite, z, 0.046, 0.041)
    box(optic, graphite, 0, -0.056, z, 0.072, 0.071, 0.047)
    for (const s of [-1, 1]) {
      box(optic, alloy, s * 0.042, -0.003, z, 0.014, 0.014, 0.042)
      for (const dz of [-0.011, 0.011]) {
        rod(optic, rubber, V(s * 0.04, 0.003, z + dz), V(s * 0.04, 0.009, z + dz), 0.005)
      }
    }
  }
  for (const angle of [0, Math.PI / 2, -Math.PI / 2]) {
    const cap = group(optic, 0, 0, -0.096)
    cap.rotation.z = angle
    const dial = group(cap)
    dial.rotation.x = -Math.PI / 2
    ring(dial, graphite, 0.037, 0.038, 0.037)
    ring(dial, alloy, 0.055, 0.035, 0.005)
    ring(dial, rubber, 0.069, 0.039, 0.023)
    ring(dial, graphite, 0.083, 0.035, 0.005)
    ridges(dial, 0.069, 0.039, 0.018, 32)
    box(dial, ice, 0, 0, 0.086, 0.003, 0.032, 0.001)
  }
  // A second silhouette and a cool graphite finish distinguish the two kits.
  const spine = group(body, 0, 0.005, 0)
  ring(spine, graphite, -0.651, 0.035, 0.398)
  ring(spine, dark, -0.941, 0.045, 0.211)
  ring(spine, copper, -0.865, 0.046, 0.007)
  for (let i = 0; i < 6; i++) ring(spine, alloy, -0.487 - i * 0.014, 0.037, 0.004)
  for (const side of [-1, 1]) {
    box(body, graphite, side * 0.041, 0.014, -0.375, 0.02, 0.066, 0.14)
    for (let i = 0; i < 4; i++)
      box(body, dark, side * 0.052, 0.02, -0.331 - i * 0.031, 0.004, 0.022, 0.019)
    rod(body, graphite, V(side * 0.044, -0.031, -0.4), V(side * 0.052, -0.053, -0.77), 0.012)
    rod(body, rubber, V(side * 0.052, -0.053, -0.767), V(side * 0.053, -0.055, -0.796), 0.018)
    box(body, alloy, side * 0.052, 0.01, 0.071, 0.01, 0.066, 0.221)
    for (let i = 0; i < 3; i++) {
      box(
        body,
        i === 2 ? copper : dark,
        side * 0.058,
        0.012,
        0.107 + i * 0.019,
        0.003,
        0.051,
        0.009,
      ).rotation.x = -0.28
    }
  }
  muzzle.position.z = -1.052
  bakeVehicle(body)
  body.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.color) {
      o.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.22 })
    }
  })
  // Reflect a moving strip of sky and the edge of the lens coating without
  // rendering a second scene into a texture.
  const glass = new T.ShaderMaterial({
    vertexShader: `
      varying vec2 xy;
      varying vec3 look;
      void main(){
        xy=2.*uv-1.;
        vec4 p=modelViewMatrix*vec4(position,1.);
        look=normalize(-p.xyz)*mat3(modelViewMatrix);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec2 xy;
      varying vec3 look;
      void main(){
        float r=length(xy);
        vec2 p=xy+look.xy*.52;
        float horizon=smoothstep(-.17,.1,p.y+.23*p.x);
        vec3 col=mix(vec3(.003,.008,.011),vec3(.012,.041,.057),horizon);
        float glint=abs(p.y-.36+.39*p.x+.19*dot(p,p));
        col+=vec3(.065,.115,.135)*exp(-9.*glint);
        col+=vec3(.045,.019,.008)*exp(-10.*abs(p.y+.68-.23*p.x));
        col+=vec3(.031,.072,.084)*smoothstep(.73,.97,r);
        col+=vec3(.26,.42,.44)*smoothstep(.2,.93,xy.y-xy.x*.52)*exp(-80.*abs(r-.815));
        col*=1.-smoothstep(.92,1.,r);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  mesh(gun, new T.CircleGeometry(0.053, 48), glass, 0, 0.156, 0.17)
  let recovery = 0,
    settle = 0
  function kick(reset = false) {
    base.kick(reset)
    recovery = reset ? 0 : 1
    if (reset) settle = 0
  }
  function animate(dt, aim, load, recoil, run, moving) {
    base.animate(dt, aim, load, recoil, run, moving)
    recovery *= Math.exp(-dt * 10)
    settle = T.MathUtils.damp(settle, 1 - aim, 17, dt)
    gun.position.x += 0.017 * settle
    gun.position.y -= 0.035 * settle
    gun.position.z += 0.034 * recovery - 0.065 * settle
    gun.rotation.x += 0.031 * recovery
    gun.rotation.y -= 0.076 * settle
    gun.rotation.z -= 0.047 * settle
  }
  return { gun, muzzle, animate, kick }
}
