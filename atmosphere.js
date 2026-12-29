// Single-pass weather. Reuse the scene's noise tile and existing water/sky shading.
const atmosphere = (() => {
  const ambient = scene.children.find((o) => o.isHemisphereLight)
  const water = scene.children.find((o) => o.isMesh && o.material.uniforms === uniforms && o !== sky)
  const baseFog = scene.fog.color.clone()
  const baseSun = sun.color.clone()
  const baseFill = fill.color.clone()
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const storm = { value: 0 },
    glow = { value: 0 },
    wash = { value: new T.Vector4() }
  Object.assign(uniforms, { storm, glow, wash })
  // A broad, slow distant glow behind the clouds, with no strobe or full-screen flash.
  function extend(material, code) {
    material.fragmentShader =
      'uniform float storm,glow;uniform vec4 wash;\n' +
      material.fragmentShader.replace(
        'gl_FragColor=vec4(col,1.);',
        code + '\ngl_FragColor=vec4(col,1.);',
      )
    material.needsUpdate = true
  }
  extend(
    sky.material,
    `
    if(storm>.5){
      float rim=1.-smoothstep(.03,.5,y);
      float moon=pow(max(dot(normalize(vec3(.28,.34,-1.)),d),0.),24.);
      float gap=1.-smoothstep(.32,.65,h);
      col=mix(vec3(.022,.045,.105),vec3(.172,.263,.348),rim*.70+gap*.24);
      col+=vec3(.38,.55,.71)*moon*(.18+gap*.75);
      col+=vec3(.76,.42,.19)*rim*rim*pow(abs(d.x),4.)*.23;
      col+=vec3(.4,.52,.72)*glow*moon*(.29+gap);
      col+=.015*(texture2D(tile,gl_FragCoord.xy/256.).rgb-.5);
    }
  `,
  )
  extend(
    water.material,
    `
    if(storm>.5){
      // Highlights break across the same normals as the daylight reflections.
      float glint=pow(max(dot(v,normalize(vec3(.28,.34,-1.))),0.),50.);
      float west=abs(p.x)<437.?max(0.,dx):0.;
      float jetty=1.-smoothstep(.025,.14,v.y);
      float strip=abs(fract(edgeZ/63.+.5)-.5);
      float lantern=(1.-smoothstep(.01,.18,strip))*jetty*smoothstep(0.,18.,west);
      float crest=smoothstep(.34,.65,chop.x+wave.y*.48+ripple.x*.25);
      vec3 steel=mix(vec3(.012,.043,.077),vec3(.115,.205,.268),.18+fresnel*.74+wave.x*.28);
      steel+=vec3(.45,.69,.89)*glint*(.34+glow)*(.54+ripple.y);
      steel+=vec3(.94,.48,.14)*lantern*(.61+wave.x);
      steel+=vec3(.41,.53,.61)*(crest*.43+foam*wake.y*.75)*(.58+wave.y);
      col=mix(steel,vec3(.125,.195,.26),smoothstep(125.,1450.,r));
    }
    if(wash.w>.001){
      vec2 offsetAir=p.xz-wash.xz;
      float dAir=length(offsetAir);
      if(dAir<56.){
        float ring=dAir+chop.x*5.+ripple.x*2.;
        float surface=smoothstep(4.,15.,ring)*(1.-smoothstep(15.,40.,ring));
        float foamAir=smoothstep(.48,.92,.46+wave.x+.25*sin(ring*1.3-time*7.));
        col*=1.-.45*wash.w*(1.-smoothstep(3.,19.,dAir));
        col+=vec3(.61,.81,.85)*foamAir*surface*wash.w*.62;
      }
    }
  `,
  )

  // Rain falls in world space inside a wrapping volume centred on the camera.
  // Each streak has one anchor so it never splits across opposite boundaries.
  const geometry = new T.BufferGeometry()
  const vertices = new Float32Array(3500 * 6)
  const tips = new Float32Array(3500 * 2)
  for (let i = 0; i < 3500; i++) {
    const x = rand() * 88,
      y = rand() * 88,
      z = rand() * 88
    vertices.set([x, y, z, x, y, z], i * 6)
    tips[i * 2 + 1] = 1
  }
  geometry.setAttribute('position', new T.BufferAttribute(vertices, 3))
  geometry.setAttribute('tip', new T.BufferAttribute(tips, 1))
  const rain = new T.LineSegments(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
      uniform float time;attribute float tip;varying float alpha;
      void main(){
        vec3 drift=vec3(8.+sin(time*.61),-33.,-4.);
        vec3 q=mod(position+drift*time-cameraPosition+44.,88.)-44.;
        vec4 eye=viewMatrix*vec4(cameraPosition+q+drift*tip*.024,1.);
        alpha=.16*(.3+.7*tip)*smoothstep(3.,12.,-eye.z)*(1.-smoothstep(28.,44.,length(q)));
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `varying float alpha;void main(){gl_FragColor=vec4(.63,.83,1.,alpha);}`,
    }),
  )
  rain.frustumCulled = false
  scene.add(rain)

  // Soft halos at actual pier lamps and bridge beacons, in a single draw.
  const points = [],
    colors = [],
    matrix = new T.Matrix4()
  for (const m of land.children) {
    if (!m.isInstancedMesh || (m.material !== lights && m.material !== red)) continue
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix)
      points.push(...V().setFromMatrixPosition(matrix).toArray())
      colors.push(...(m.material === lights ? [1, 0.59, 0.17] : [1, 0.11, 0.03]))
    }
  }
  const glints = new T.BufferGeometry()
  glints.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  glints.setAttribute('tint', new T.Float32BufferAttribute(colors, 3))
  const lamps = new T.Points(
    glints,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute vec3 tint; varying vec3 colour;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        eye.z+=1.7;
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(10200./max(1.,-eye.z),5.,65.);
        colour=tint*(1.-smoothstep(600.,1800.,-eye.z));
      }`,
      fragmentShader: `
      varying vec3 colour;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float a=pow(max(0.,1.-d),3.);
        gl_FragColor=vec4(colour,a*.76);
      }`,
    }),
  )
  land.add(lamps)

  // Powered aircraft and convoy lamps use billboard sprites, without shadow passes.
  function halo(parent, x, y, z, size, color) {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: explosionMap,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        color,
        opacity: 0.76,
      }),
    )
    sprite.position.set(x, y, z)
    sprite.scale.setScalar(size)
    parent.add(sprite)
    return sprite
  }
  const convoy = group(ship),
    nav = group(body)
  for (const side of [-1, 1]) {
    halo(convoy, side * 7, 15, 1, 6, 0xffdeaa)
    halo(convoy, side * 7, 6, -27, 5, 0xffdb9b)
  }
  halo(convoy, 0, 27, 0, 6, 0xff5733)
  halo(nav, 0, 2.62, 10.93, 1.05, 0xff4528)
  const beacon = halo(nav, 0, 1.4, 4, 1.25, 0xff442a)
  let windLayer
  function update(t, dt) {
    const night = mode === 1
    const flying = state === 'play' || state === 'pause'
    storm.value = night ? 1 : 0
    const surge =
      night && !reducedMotion.matches ? Math.pow(0.5 + 0.5 * Math.sin(0.41 * t), 34) * 0.36 : 0
    glow.value = surge
    rain.visible = night && !reducedMotion.matches
    lamps.visible = convoy.visible = night
    nav.visible = night || mode === 0
    beacon.material.opacity = 0.26 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.9), 7)
    wash.value.set(
      heli.position.x,
      heli.position.y,
      heli.position.z,
      flying && $('viewer').hidden ? 1 - T.MathUtils.smoothstep(heli.position.y, 36, 88) : 0,
    )
    if (night) {
      sun.color.setHex(0x93c4ff)
      sun.intensity = 1.2 + surge
      fill.color.setHex(0x93c8fb)
      fill.intensity = 0.86
      ambient.intensity = 0.65
      scene.fog.color.setHex(0x23394b)
      scene.fog.density = 0.00086
    } else {
      sun.color.copy(baseSun)
      fill.color.copy(baseFill)
      fill.intensity = 1.35
      ambient.intensity = 1.65
      scene.fog.color.copy(baseFog)
    }
    if (night && audio && !windLayer) {
      const source = audio.createBufferSource()
      source.buffer = noiseBuffer
      source.loop = true
      windLayer = channel(source, 5700, 0.001)
      windLayer.connect(engineBus)
      source.start()
    }
    if (windLayer && dt)
      windLayer.gain.setTargetAtTime(
        night ? 0.055 + Math.sin(t * 0.7) * 0.009 : 0,
        audio.currentTime,
        0.09,
      )
  }
  return { update }
})()
