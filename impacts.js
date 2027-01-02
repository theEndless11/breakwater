// Street effects use one instanced quad batch. Sparks and flash add light,
// while dust and fragments use premultiplied alpha in the same draw.
const fieldFX = (() => {
  const capacity = 192
  const FLASH = 0,
    SPARK = 1,
    DUST = 2,
    CHIP = 3,
    VAPOR = 4,
    GORE = 5
  const pool = Array.from({ length: capacity }, () => ({
    pos: new T.Vector3(),
    vel: new T.Vector3(),
  }))
  const direction = new T.Vector3()
  const random = Math.random
  let batch, lamp, centers, velocities, properties
  let count = 0,
    flash = 0

  function init() {
    const geo = new T.InstancedBufferGeometry()
    geo.setIndex([0, 1, 2, 2, 3, 0])
    geo.setAttribute(
      'position',
      new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
    )
    function stream(name, width) {
      const attr = new T.InstancedBufferAttribute(new Float32Array(capacity * width), width)
      attr.setUsage(T.DynamicDrawUsage)
      geo.setAttribute(name, attr)
      return attr
    }
    centers = stream('centerPoint', 3)
    velocities = stream('drift', 3)
    properties = stream('styleData', 4)
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      vertexShader: `
        attribute vec3 centerPoint, drift;
        attribute vec4 styleData;
        varying vec2 corner;
        varying vec4 info;
        void main() {
          vec4 view = modelViewMatrix * vec4(centerPoint, 1.);
          float kind = styleData.y;
          float t = styleData.z;
          float turn = styleData.w * 6.283 + t * 1.5;
          vec2 axis = vec2(cos(turn), sin(turn));
          vec2 extent = vec2(styleData.x);
          if (kind < .5) {
            extent *= (1. - .58 * t) * vec2(1., .81);
          } else if (kind < 1.5) {
            vec2 motion = (modelViewMatrix * vec4(drift, 0.)).xy;
            axis = normalize(motion + vec2(.0001));
            extent.y = max(extent.y, -.00076 * view.z);
            extent.x = 1.6 * extent.y + .009 * length(motion);
          } else if (kind < 2.5 || kind > 3.5) {
            extent *= .32 + 1.5 * sqrt(t);
          } else {
            extent *= vec2(1., .6);
          }
          corner = position.xy;
          info = vec4(kind, t, styleData.w, smoothstep(.08, .52, -view.z));
          view.xy += mat2(axis, vec2(-axis.y, axis.x)) * (extent * corner);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying vec2 corner;
        varying vec4 info;
        void main() {
          float r = length(corner);
          float fade = (1. - info.y) * info.w;
          float seed = info.z;
          if (info.x < .5) {
            float a = atan(corner.y, corner.x + .00001);
            float curl = sin(3.*a + 7.*r + seed*21.) + .43*sin(7.*a - 14.*r);
            float d = max(0.,r*(1. + .34*curl));
            float bloom = exp(-6.*r*r);
            vec3 fire = vec3(1.,.36,.065) * (exp(-11.*d*d)+.2*bloom);
            gl_FragColor = vec4((fire + vec3(1.,.89,.63)*exp(-51.*d*d))*fade*fade, 0.);
          } else if (info.x < 1.5) {
            float streak = (1.-smoothstep(.0,1.,r)) * fade;
            gl_FragColor = vec4(vec3(1., .46 + .48 * fade, .28 * fade) * streak * 1.8, 0.);
          } else if (info.x > 4.5) {
            float ragged = r + .22 * sin(corner.x * 7. + seed * 40.) * sin(corner.y * 6. - seed * 23.);
            float opacity = (1. - smoothstep(.25, .95, ragged)) * fade * .8;
            gl_FragColor = vec4(vec3(.23,.016,.014) * (.6 + .7 * seed) * opacity, opacity);
          } else if (info.x < 2.5 || info.x > 3.5) {
            vec2 p = corner * 6. + seed * 53.;
            float grain = sin(p.x + cos(p.y*2.)) * sin(p.y + sin(p.x*1.6));
            float opacity = (1. - smoothstep(.08, .97, r + .15 * grain)) * fade * .36;
            vec3 color = mix(vec3(.48,.46,.43),vec3(.85,.82,.73),seed) + .08 * grain;
            if(info.x > 3.5) {
              color = vec3(.73,.78,.83);
              opacity *= .33 * (1. - smoothstep(.36,1.,info.y));
            }
            gl_FragColor = vec4(color * opacity, opacity);
          } else {
            float cut = abs(corner.x) + abs(corner.y * .64 + corner.x * .21);
            float opacity = (1.-smoothstep(.74,1.,cut)) * min(1., fade * 4.);
            gl_FragColor = vec4(vec3(.38,.34,.29) * (.6 + seed) * opacity, opacity);
          }
        }`,
    })
    batch = new T.Mesh(geo, material)
    batch.frustumCulled = false
    batch.renderOrder = 3
    // Keep the number of lights fixed so firing never changes the scene's shaders.
    lamp = new T.PointLight(0xffb765, 0, 3.8, 2)
  }
  function hide() {
    count = flash = 0
    if (!batch) return
    batch.visible = false
    lamp.intensity = 0
  }
  function start(world) {
    if (!batch) init()
    if (batch.parent !== world) world.add(batch, lamp)
    hide()
  }
  function emit(at, kind, size, duration, scatter, rise, recoil) {
    if (count >= capacity) return
    const a = pool[count++]
    a.pos.copy(at)
    if (recoil && kind !== VAPOR) a.pos.addScaledVector(direction, 0.06)
    a.vel.set((random() - 0.5) * scatter, rise, (random() - 0.5) * scatter)
    a.vel.addScaledVector(direction, recoil)
    a.kind = kind
    a.size = size
    a.age = 0
    a.duration = duration
    a.seed = random()
  }
  function shot(origin, end, hitCharacter) {
    lamp.position.copy(origin)
    flash = 0.043
    emit(origin, FLASH, 0.115 + 0.064 * random(), flash, 0, 0, 0)
    direction.set(0, 0, 0)
    if (end) direction.subVectors(origin, end).normalize()
    emit(origin, VAPOR, 0.105, 0.38, 0.33, 0.31, -1.32)
    emit(origin, VAPOR, 0.075, 0.27, 0.24, 0.43, -0.69)
    if (!end) return
    // Cloth and gear give a muted puff. Hard surfaces throw chips and sparks.
    const ground = end.y <= 0.02 && (typeof mode === 'undefined' || mode < 9)
    const radius = hitCharacter ? 0.12 : ground ? 0.34 : 0.25
    for (let i = 0; i < (hitCharacter ? 3 : 5); i++) {
      emit(end, DUST, radius * (0.65 + random()), 0.44 + random() * 0.4, 1.8, 0.3 + random(), 0.55)
    }
    if (hitCharacter) return
    for (let i = 0; i < 6; i++) {
      if (!ground) emit(end, SPARK, 0.014, 0.1 + random() * 0.19, 9, random() * 4.5, 1 + random() * 4)
      emit(end, CHIP, 0.013 + random() * 0.022, 0.35 + random() * 0.32, 5, random() * 3, 1.4)
    }
  }
  // A round going through someone: mist off the entry, more carried on the way it was going.
  function blood(at, way, force = 1) {
    direction.copy(way)
    for (let i = 0; i < 4; i++) emit(at, GORE, 0.05 + 0.07 * random(), 0.3 + 0.3 * random(), 1.4, random(), force * (0.6 + 2.6 * random()))
    for (let i = 0; i < 3; i++) emit(at, GORE, 0.02 + 0.02 * random(), 0.4 + 0.3 * random(), 2.6, 1.6 * random(), -0.7)
  }
  function update(dt) {
    if (!batch || (!count && !batch.visible)) return
    lamp.intensity = 1.25 * (flash / 0.043) ** 2
    flash = Math.max(0, flash - dt)
    for (let i = 0; i < count; ) {
      const a = pool[i]
      if (a.age >= a.duration) {
        pool[i] = pool[--count]
        pool[count] = a
        continue
      }
      if (a.kind === CHIP || a.kind === SPARK) {
        a.vel.y -= 9.81 * dt
        a.pos.addScaledVector(a.vel, dt)
        if (a.pos.y < 0.012) {
          a.pos.y = 0.012
          a.vel.y *= -0.28
          a.vel.multiplyScalar(0.64)
        }
      } else if (a.kind === GORE) {
        a.vel.multiplyScalar(Math.exp(-3 * dt))
        a.vel.y -= 5 * dt
        a.pos.addScaledVector(a.vel, dt)
      } else if (a.kind === DUST || a.kind === VAPOR) {
        a.vel.multiplyScalar(Math.exp(-2.6 * dt))
        a.vel.y += 0.45 * dt
        a.pos.addScaledVector(a.vel, dt)
      }
      centers.setXYZ(i, a.pos.x, a.pos.y, a.pos.z)
      velocities.setXYZ(i, a.vel.x, a.vel.y, a.vel.z)
      properties.setXYZW(i, a.size, a.kind, a.age / a.duration, a.seed)
      a.age += dt
      i++
    }
    batch.visible = count > 0
    batch.geometry.instanceCount = count
    centers.needsUpdate = velocities.needsUpdate = properties.needsUpdate = true
  }
  return { start, shot, blood, update, hide }
})()
