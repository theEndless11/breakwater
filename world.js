const T = THREE,
  $ = (id) => document.getElementById(id),
  V = (...p) => new T.Vector3(...p)
const renderer = new T.WebGLRenderer({
  canvas: $('view'),
  antialias: true,
  powerPreference: 'high-performance',
})
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(59, 1, 0.35, 6200)
scene.fog = new T.FogExp2(0xa2b1ba, 0.00059)
scene.add(new T.HemisphereLight(0xd0e6ff, 0x847767, 1.65))
const sun = new T.DirectionalLight(0xffc182, 3.9)
sun.position.set(0.7, 0.204, 1)
scene.add(sun)
const fill = new T.DirectionalLight(0xd2e7ff, 1.35)
fill.position.set(-1, 0.76, -0.59)
scene.add(fill)
let seed = 122
function rand() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
function group(parent = scene, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
const materials = new Map(),
  cube = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 16, 10),
  tube = new T.CylinderGeometry(1, 1, 1, 12)
function mesh(g, geo, c, x, y, z, a = 1, b = 1, d = 1) {
  if (typeof c === 'number') {
    if (!materials.has(c)) materials.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.65 }))
    c = materials.get(c)
  }
  const m = new T.Mesh(geo, c)
  m.position.set(x, y, z)
  m.scale.set(a, b, d)
  g.add(m)
  return m
}
const box = (g, ...p) => mesh(g, cube, ...p),
  oval = (g, ...p) => mesh(g, sphere, ...p)
function rod(g, c, a, b, r) {
  const v = b.clone().sub(a),
    m = mesh(g, tube, c, ...a.clone().lerp(b, 0.5).toArray(), r, v.length(), r)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize())
  return m
}
// Collapse repeated parts into one draw per geometry and finish.
function batch(g) {
  const sets = new Map()
  for (const m of [...g.children]) {
    if (!m.isMesh) continue
    const k = m.geometry.id + '-' + m.material.id
    if (!sets.has(k)) sets.set(k, [])
    sets.get(k).push(m)
  }
  for (const a of sets.values()) {
    if (a.length < 2) continue
    const b = new T.InstancedMesh(a[0].geometry, a[0].material, a.length)
    a.forEach((m, i) => {
      m.updateMatrix()
      b.setMatrixAt(i, m.matrix)
      g.remove(m)
    })
    g.add(b)
  }
}
// A single tile of random numbers feeds the cloud, ocean and smoke shaders.
// Hardware filtering lets distant details fade continuously as the view changes.
const uniforms = { time: { value: 0 }, winter: { value: 0 } }
const sky = (() => {
  const pixels = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < pixels.length; i++) pixels[i] = rand() * 256
  const tile = new T.DataTexture(pixels, 256, 256)
  tile.wrapS = tile.wrapT = T.RepeatWrapping
  tile.magFilter = T.LinearFilter
  tile.minFilter = T.LinearMipmapLinearFilter
  tile.generateMipmaps = true
  tile.needsUpdate = true
  uniforms.tile = { value: tile }
  uniforms.wake = { value: V(0, -1, 0) }
  const vs = `varying vec3 p;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`
  const shared = `
 varying vec3 p;uniform float time;uniform sampler2D tile;uniform vec3 wake; uniform float winter;
 vec3 s=normalize(vec3(.70,.204,1.));
 vec3 haze=vec3(.635,.694,.727), amber=vec3(1.,.565,.228);
 float n(vec2 p){return texture2D(tile,p/256.).r;}
 float fbm(vec2 p){
   mat2 m=mat2(1.76,-1.05,1.05,1.76);
   float v=.51*n(p);p=m*p;v+=.26*n(p);p=m*p;v+=.13*n(p);
   p=m*p;v+=.067*n(p);return v+.033*n(m*p);
 }
 vec3 horizon(float k){return haze+vec3(.34,.11,-.016)*pow(k,6.);}`
  const dome = mesh(
    scene,
    new T.SphereGeometry(5400, 32, 18),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: vs,
      fragmentShader:
        shared +
        `
   void main(){
     vec3 d=normalize(p-cameraPosition);
     float k=clamp(dot(d,s),0.,1.);
     float y=max(.0,d.y);
     vec2 q=d.xz*3.65/(y+.102)+vec2(time*.012,0.);
     float h=fbm(q+1.7*fbm(q*.61));
     float density=smoothstep(.33,.69,h);
     vec3 skyColor=mix(horizon(k),vec3(.114,.238,.354),smoothstep(.0,.60,y));
     vec3 cloud=mix(vec3(.86,.841,.805),vec3(.113,.171,.227),smoothstep(.28,.75,h));
     cloud+=amber*pow(k,10.)*(1.-density)*.79;
     vec3 col=mix(skyColor,cloud,smoothstep(.29,.52,h)*smoothstep(.03,.33,y));
     col+=amber*(pow(k,20.)*.61+pow(k,190.)*.57+pow(k,965.)*.9)*(1.-density*.62);
     col+=vec3(1.)*smoothstep(.99977,.99987,k);
     col=mix(col,vec3(.64,.73,.79)*(.62+.42*h)+vec3(.24,.12,.04)*pow(k,9.)-min(y,.8)*.44,winter*.71);
     col+=.014*(texture2D(tile,gl_FragCoord.xy/256.).rgb-.5);
     gl_FragColor=vec4(col,1.);
   }`,
    }),
    0,
    0,
    0,
  )
  dome.renderOrder = 5
  const sea = mesh(
    scene,
    new T.PlaneGeometry(10000, 10000),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vs,
      fragmentShader:
        shared +
        `
   void main(){
     vec3 ray=p-cameraPosition,d=normalize(ray);
     float r=length(ray),t=time;
     vec2 u=mat2(.89,-.45,.45,.89)*p.xz;
     vec2 wind=vec2(t*.39,-t*.65);
     vec2 chop=texture2D(tile,(u*vec2(.098,.176)-wind*.4)/256.).rg-.5;
     vec2 wave=texture2D(tile,(u*vec2(.25,.94)+wind+chop)/256.).gb-.5;
     vec2 ripple=texture2D(tile,(u*vec2(1.2,2.44)-wind*1.3)/256.).ra-.5;
     vec2 slope=(chop*.11+wave*.165+ripple*.105);
     vec3 normal=normalize(vec3(slope.x,1.,slope.y));
     vec3 v=reflect(d,normal);
     float k=clamp(dot(v,s),0.,1.);
     float fresnel=pow(clamp(1.+dot(normal,d),0.,1.),3.);
     vec3 col=mix(vec3(.022,.103,.14),vec3(.23,.343,.413),.59+chop.y*.19+wave.x*.14);
     vec3 skyCol=mix(horizon(k),vec3(.194,.315,.405),smoothstep(.01,.64,v.y));
     // Approximate a broken reflection of the parallel quays, without another scene pass.
     float dx=(437.*sign(v.x)-p.x)/(v.x+.0001);
     float edgeZ=p.z+v.z*dx;
     float shore=smoothstep(32.,86.,31.+77.*n(vec2(floor(edgeZ*.018),13.))-v.y*dx);
     float dark=max(shore,1.-smoothstep(9.,25.,v.y*dx));
     skyCol*=1.-dark*.48;
     col=mix(col,skyCol,.14+fresnel*.75);
     col+=amber*(.32*pow(k,60.)+1.4*pow(k,650.)+3.*pow(k,2100.))*(1.-dark*.94);
     vec2 offset=p.xz-wake.xz;
     float trail=abs(abs(offset.x)-9.-max(offset.y-29.,0.)*.17);
     float foam=(1.-smoothstep(.1,5.+max(offset.y,0.)*.045,trail))*smoothstep(-35.,-21.,offset.y)*(1.-smoothstep(26.,167.,offset.y));
     col*=1.-(1.-smoothstep(.84,1.54,length(offset/vec2(15.,42.))))*.68*wake.y;
     col+=vec3(.76,.82,.81)*foam*max(0.,.53+wave.x+ripple.y)*wake.y;
     col=mix(col,horizon(max(0.,dot(d,s))),1.-exp(-r*.00065));
     float cap=smoothstep(.42,.61,chop.x+wave.y*.4+ripple.x*.31);
     col=mix(col,vec3(.06,.16,.21)+col*.55+cap*.23,winter);
     col=mix(col,haze,winter*smoothstep(120.,1800.,r)*.76);
     gl_FragColor=vec4(col,1.);
   }`,
    }),
    0,
    0,
    0,
  )
  sea.rotation.x = -Math.PI / 2
  return dome
})()
const lights = new T.MeshBasicMaterial({ color: 0xffb650 }),
  red = new T.MeshBasicMaterial({ color: 0xff391c })
const land = group()
function buildCoast() {
  // Fractal terrain with a smooth coastal apron and several overlapping ridgelines.
  function noise(x, z) {
    const sample = (a, b) => {
      const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
      return n - Math.floor(n)
    }
    const i = Math.floor(x),
      j = Math.floor(z),
      smooth = (v) => v * v * (3 - 2 * v),
      a = smooth(x - i),
      b = smooth(z - j)
    return (
      (sample(i, j) * (1 - a) + sample(i + 1, j) * a) * (1 - b) +
      (sample(i, j + 1) * (1 - a) + sample(i + 1, j + 1) * a) * b
    )
  }
  const geo = new T.PlaneGeometry(7300, 7300, 186, 186)
  geo.rotateX(-Math.PI / 2)
  const pts = geo.attributes.position,
    cols = []
  for (let i = 0; i < pts.count; i++) {
    let x = pts.getX(i),
      z = pts.getZ(i),
      r = Math.hypot(x, z)
    let base = 0
    for (let a = 510; a > 9; a *= 0.5)
      base += a * (1 - Math.abs(noise((x / a) * 0.61, (z / a) * 0.61) * 2 - 1))
    let height = (base * 0.73 - 120) * T.MathUtils.smoothstep(r, 1380, 2840) - 13
    pts.setY(i, height)
    const snow = T.MathUtils.smoothstep(height + rand() * 64, 374, 457)
    cols.push(0.032 + snow * 0.54, 0.06 + snow * 0.56, 0.074 + snow * 0.59)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
  geo.computeVertexNormals()
  const stone = new T.MeshStandardMaterial({ vertexColors: true })
  stone.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <fog_fragment>',
      'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.51+.415*smoothstep(1250.,3800.,vFogDepth));',
    )
  }
  mesh(scene, geo, stone, 0, 0, 0)
  // Shared instanced facade shader. Windows are spaced in metres so a warehouse
  // and a tall office building don't carry the same stretched bitmap.
  const facade = new T.MeshStandardMaterial({ roughness: 0.68 })
  facade.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 wpos; varying vec3 wnorm;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   wpos=(instanceMatrix*vec4(position,1.)).xyz;wnorm=normal;`,
      )
    s.fragmentShader =
      'varying vec3 wpos; varying vec3 wnorm;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec2 coord=vec2(dot(wpos.xz,abs(wnorm.zx)),wpos.y)/vec2(3.23,3.82);
   vec2 cell=fract(coord);
   float seed=fract(sin(dot(floor(coord),vec2(38.13,2.48)))*137.13);
   float glass=smoothstep(.03,.11,cell.x)*smoothstep(.11,.20,cell.y)*(1.-smoothstep(.77,.87,cell.y));
   glass*=1.-abs(wnorm.y);
   vec3 tint=mix(vec3(.019,.031,.042),vec3(.165,.22,.27),seed*.5);
   diffuseColor.rgb=mix(diffuseColor.rgb,tint,glass)*(.49+.51*smoothstep(4.,74.,wpos.y));
   diffuseColor.rgb*=.78+.22*smoothstep(.12,.21,cell.y);
   totalEmissiveRadiance+=vec3(.98,.59,.23)*glass*step(.965,seed);
   `,
      )
  }
  const stacks = new Map(),
    metal = new T.MeshStandardMaterial({ roughness: 0.81 })
  function piece(c, x, y, z, w, h, d, material = metal, geometry = cube) {
    const key = geometry.id + '_' + material.id
    if (!stacks.has(key)) stacks.set(key, [])
    const o = new T.Object3D()
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    stacks.get(key).push({ c, o, material, geometry })
    return o
  }
  function beam(c, a, b, width) {
    const mid = a.clone().lerp(b, 0.5),
      delta = b.clone().sub(a)
    const o = piece(c, mid.x, mid.y, mid.z, width, delta.length(), width)
    o.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize())
  }
  function signal(x, y, z) {
    piece(0xffffff, x, y, z, 1.4, 1.4, 1.4, red)
  }
  const faces = [0x68757d, 0x94989a, 0x717171, 0x464f55, 0x999187, 0x637681]
  const cargo = [0x873d2d, 0x30495e, 0x91693c, 0x3e5956, 0x6b726f]
  const pick = (a) => a[Math.floor(rand() * a.length)]
  for (const sign of [-1, 1]) {
    piece(0x343c41, sign * 1000, 0, 0, 1140, 9, 3050)
    for (let i = 0; i < 15; i++)
      for (let j = -20; j <= 20; j++) {
        if (rand() < 0.34) continue
        const x = sign * (536 + i * 63),
          z = j * 71,
          peak = Math.exp(-((i - 4) ** 2 + (j - sign * 9) ** 2) / 19)
        const h = 13 + rand() ** 2 * (73 + peak * 196),
          w = 27 + rand() * 27,
          d = 28 + rand() * 29
        piece(pick(faces), x, 4 + h * 0.5, z, w, h, d, facade)
        piece(0x3e4648, x, h + 4, z, w + 1, 2, d + 1)
        if (i > 7) continue
        piece(0x53595a, x - 3, h + 7, z + 5, w * 0.54, 5, d * 0.43)
        if (h > 90) {
          piece(0x313c43, x + 6, h + 17, z, 1, 26, 1)
          signal(x + 6, h + 30, z)
          piece(0x484949, x + sign * 20, h * 0.36, z, w * 0.65, h * 0.72, d * 0.88, facade)
        }
      }
    for (let j = -7; j <= 7; j++) {
      const slot = sign < 0 ? ((j + 11) % 15) - 7 : j
      const x = sign * 415,
        z = slot * 184 + (sign < 0 ? 66 : 0)
      if (rand() < 0.24) continue
      piece(0x585858, x, 1, z, 66, 6, 159)
      piece(0x252d30, sign * 382, 1, z, 2, 5, 159)
      for (let i = -3; i <= 3; i++) {
        piece(0xffffff, sign * 384, 6, z + i * 20, 1, 1, 3, lights)
        piece(0x262a29, sign * 381, 2, z + i * 20, 2, 4, 3)
      }
      if (j % 3 === 0) {
        for (let k = 0; k < 3; k++) {
          piece(0x8d9493, sign * 459, 17, z + k * 42 - 42, 18, 25, 18, metal, tube)
          piece(0x545759, sign * 459, 29, z + k * 42 - 42, 18.5, 2, 18.5, metal, tube)
        }
        for (let k = 0; k < 2; k++) {
          for (let a = 0; a < 7; a++)
            piece(
              a % 2 ? 0x8d4638 : 0xb6ac9e,
              sign * 489,
              a * 11 + 10,
              z + 22 * k,
              3,
              11,
              3,
              metal,
              tube,
            )
          signal(sign * 489, 82, z + 22 * k)
        }
        continue
      }
      piece(0x566268, sign * 466, 13, z, 47, 18, 121)
      piece(0x82888a, sign * 466, 22, z, 48, 1, 122)
      for (let k = 0; k < 34; k++) {
        const h = 3 * (1 + Math.floor(rand() * 4))
        piece(
          pick(cargo),
          sign * (403 + (k % 4) * 7),
          4 + h / 2,
          z + Math.floor(k / 4) * 15 - 60,
          6,
          h,
          13,
        )
      }
      if (j % 2 === 0) continue
      const c = rand() > 0.5 ? 0xa96932 : 0x884132
      for (const k of [-1, 1]) {
        const zz = z + 10 * k
        for (const a of [391, 428])
          beam(c, V(sign * a, 4, zz), V(sign * (a === 391 ? 400 : 417), 45, zz), 3)
        beam(c, V(sign * 400, 44, zz), V(sign * 400, 69, zz), 2)
        beam(0x343c43, V(sign * 400, 69, zz), V(sign * 352, 45, zz), 0.6)
        beam(0x343c43, V(sign * 400, 69, zz), V(sign * 450, 45, zz), 0.6)
        piece(c, sign * 402, 45, zz, 116, 3, 2)
      }
      piece(c, sign * 400, 69, z, 2, 2, 22)
      signal(sign * 400, 71, z)
      piece(0x343b42, sign * 421, 50, z, 16, 8, 17)
      piece(c, sign * 407, 28, z, 4, 3, 22)
    }
  }
  for (const z of [-970, 970]) {
    piece(0x333d44, 0, 30, z, 980, 6, 27)
    for (let x = -408; x <= 408; x += 24) piece(0xffffff, x, 35, z, 2, 1, 1, lights)
    for (const x of [-205, 205]) {
      for (const k of [-12, 12]) {
        piece(0x444951, x, 84, z + k, 9, 175, 8)
        for (let j = -8; j <= 8; j++)
          beam(0x4c5056, V(x, 168 - Math.abs(j) * 4, z + k), V(x + j * 24, 32, z + k), 1.1)
      }
      piece(0x444951, x, 144, z, 8, 7, 30)
      signal(x, 173, z)
    }
  }
  for (const entries of stacks.values()) {
    const { geometry, material } = entries[0],
      m = new T.InstancedMesh(geometry, material, entries.length)
    entries.forEach(({ o, c }, i) => {
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, new T.Color(c))
    })
    land.add(m)
  }
}
buildCoast()
// Billboards expand downwind in the vertex shader. Premultiplied dark
// wisps and emissive cores share one draw call for all four harbor fires.
function buildPlumes() {
  const m = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
 uniform float time;varying vec2 q;varying float life;varying float seed;
 void main(){
   vec3 base=instanceMatrix[3].xyz;
   seed=instanceMatrix[0].x;
   life=fract(seed+time*.026);
   q=uv*2.-1.;
   float width=(28.+life*179.)*(.89+.31*fract(seed*39.));
   base+=vec3(114.*life*life,life*(base.x<0.?308.:218.),-171.*life*life);
   vec4 mv=viewMatrix*vec4(base,1.);
   mv.xy+=position.xy*width;
   gl_Position=projectionMatrix*mv;
 }`,
    fragmentShader: `
 varying vec2 q;varying float life;varying float seed;
 uniform sampler2D tile;
 float cloud(vec2 p){return texture2D(tile,p*(1./256.)).r;}
 void main(){
   vec2 p=q*3.+vec2(seed*117.,life*3.);
   float n=cloud(p)*.51+cloud(p*2.03)*.29+cloud(p*4.13)*.14+cloud(p*9.73)*.06;
   float a=smoothstep(.0,.65,1.-dot(q,q)+n*.96-.69)*(1.-smoothstep(.45,1.,life));
   vec3 color=mix(vec3(.055,.077,.096),vec3(.55,.536,.506),n*n+.21*q.y+.44*life);
   color+=vec3(1.7,.45,.065)*(1.-smoothstep(.025,.105,life))*n*1.45;
   gl_FragColor=vec4(color,a*.66);
 }`,
  })
  const fires = [
    [468, 235],
    [-481, -574],
    [515, -441],
    [-491, 858],
  ]
  const particles = new T.InstancedMesh(new T.PlaneGeometry(), m, fires.length * 32)
  let j = 0
  for (const [x, z] of fires)
    for (let i = 0; i < 32; i++) {
      const t = new T.Matrix4().makeTranslation(x + (rand() - 0.5) * 18, 22, z + (rand() - 0.5) * 16)
      t.elements[0] = i / 32
      particles.setMatrixAt(j++, t)
    }
  particles.frustumCulled = false
  land.add(particles)
}
buildPlumes()
function updateWorld(t, dt) {
  if (typeof ship !== 'undefined') {
    uniforms.wake.value.copy(ship.position)
    const moving =
      state === 'menu' ||
      state === 'won' ||
      state === 'lost' ||
      mode === 1 ||
      (mode === 3 && !supply.arrival)
    uniforms.wake.value.y = ship.visible ? (moving ? 0.85 : 0.06) : 0
  }
}
