// What a firefight does to you on foot: the picture you see, the body you're in, flashbangs and blood.
// The rules are the close-quarters ones (cqb/condition.js), so both modes hurt the same way.

// Wounds and flash blindness, drawn over the finished frame. With nothing wrong, and the body camera
// off, the pass is skipped and the frame is exactly what Breakwater rendered.
const fieldLens = (() => {
  const { LensShader, screenPass, runDrops, splatter, DISTORT, ZOOM } = CQB.post
  const size = new T.Vector2(),
    corner = new T.Vector2(),
    drops = []
  const stage = new T.Scene(),
    flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const white = document.createElement('div')
  white.id = 'bangWhite'
  let pass,
    frame,
    ghost,
    bang,
    time = 0,
    yaw = 0,
    pitch = 0,
    pan = 0,
    bodycam = false
  function grab(old) {
    if (old?.image.width === size.x && old.image.height === size.y) return old
    old?.dispose()
    const map = new T.FramebufferTexture(size.x, size.y)
    map.minFilter = map.magFilter = T.LinearFilter
    return map
  }
  function start(camera) {
    bodycam = camera
    bang = null
    drops.length = 0
    white.style.opacity = 0
    ops.layer.append(white)
  }
  // eyes 0..1: how much of it you took. `at` is where it went off, for the blot it leaves behind.
  function flash(eyes, at, eye) {
    if (eyes < 0.02) return
    const v = at.clone().project(eye),
      seen = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2
    bang = {
      t: 0,
      eyes,
      dur: 3 + eyes * 5,
      white: 0.6 + eyes * 2.5,
      spot: seen ? new T.Vector2(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5) : null,
      fresh: true,
    }
  }
  function draw(dt, eye, officer) {
    time += dt
    renderer.getDrawingBufferSize(size)
    if (bang && (bang.t += dt) > bang.dur + 6) bang = null
    white.style.opacity = bang
      ? clamp((bang.white - bang.t) / (bang.white * 0.6), 0, 1) * Math.min(1, bang.eyes * 1.7)
      : 0
    const { tunnel, blur, fade } = officer.vision,
      gray = clamp(officer.gray, 0, 1),
      dead = officer.alive ? 0 : clamp(officer.deadT / 1.5, 0, 1)
    const dy = Math.atan2(Math.sin(eye.rotation.y - yaw), Math.cos(eye.rotation.y - yaw)),
      dp = eye.rotation.x - pitch
    yaw = eye.rotation.y
    pitch = eye.rotation.x
    if (!bodycam && !bang && !drops.length && !dead && Math.max(gray, tunnel, fade, blur * 80) < 0.012)
      return
    if (!pass) {
      pass = screenPass(LensShader)
      const quad = new T.Mesh(new T.PlaneGeometry(2, 2), pass)
      quad.frustumCulled = false
      stage.add(quad)
    }
    const u = pass.uniforms,
      on = +bodycam
    frame = grab(frame)
    renderer.copyFramebufferToTexture(corner, frame)
    if (bang?.fresh) {
      ghost = grab(ghost)
      renderer.copyFramebufferToTexture(corner, ghost)
      bang.fresh = false
    }
    u.tDiffuse.value = frame
    u.tGhost.value = ghost ?? frame
    u.uRes.value.copy(size)
    u.uTime.value = time % 100
    runDrops(drops, u, dt)
    pan = T.MathUtils.damp(pan, dt ? Math.min(1, (Math.hypot(dy, dp) / dt) * 0.15) : 0, 10, dt)
    u.uMotion.value.set(clamp(dy * 0.4, -0.05, 0.05), clamp(dp * 0.6, -0.05, 0.05)).multiplyScalar(on)
    u.uShutter.value = u.uMotion.value.x * 0.9
    u.uBlock.value = pan * on
    u.uSharp.value = 0.5 * on
    u.uDistort.value = DISTORT * on
    u.uZoom.value = on ? ZOOM : 1
    u.uCA.value = 0.005 * on + blur * 0.6
    u.uGrain.value = 0.055 * on + gray * 0.03
    u.uVig.value = 0.55 * on
    u.uGrade.value = on
    u.uSat.value = 1 - gray
    u.uTunnel.value = tunnel
    u.uBlur.value = blur
    u.uFade.value = Math.max(fade, dead)
    u.uGhost.value = bang ? bang.eyes * clamp(1 - bang.t / bang.dur, 0, 1) ** 1.5 : 0
    u.uBlob.value = bang?.spot
      ? bang.eyes * clamp(bang.t / 1.2, 0, 1) * clamp(1 - (bang.t - bang.dur) / 6, 0, 1)
      : 0
    if (bang?.spot) u.uBlobPos.value.copy(bang.spot)
    renderer.render(stage, flat)
  }
  // Where a point of the scene ends up once the lens has bent it. Clip space in and out.
  function place(v) {
    if (!bodycam) return v
    const aspect = innerWidth / innerHeight,
      edge = 1 + aspect * aspect,
      { x, y } = v
    for (let i = 0; i < 4; i++) {
      const r = (v.x * v.x * aspect * aspect + v.y * v.y) / edge,
        k = ZOOM * (1 + DISTORT * r + DISTORT * 0.35 * r * r)
      v.x = x / k
      v.y = y / k
    }
    return v
  }
  return {
    start,
    flash,
    draw,
    place,
    splatter: (n, x, y, spread) => splatter(drops, n, x, y, spread),
    fov: (a) =>
      bodycam ? T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(a) / 2) / ZOOM)) : a,
  }
})()

// Your own body. One rifle round through the chest is usually the end of it.
const officer = (() => {
  let hurt = 0
  const me = new CQB.condition.Condition({
    missionT: 0,
    metrics: { hitsTaken: 0 },
    hud: {
      toast: (text) => fieldSupplies.tell(text, 2.4),
      damage: (k) => (hurt = Math.max(hurt, k)),
    },
    post: { splatter: (...a) => fieldLens.splatter(...a) },
    indoors: () => false,
    onLocalDeath() {},
    onLocalWound(res) {
      const limb = { L: 'left ', R: 'right ' }[res.limb?.at(-1)] ?? ''
      fieldSupplies.tell(
        `Hit in the ${limb}${{ thorax: 'chest', abdomen: 'stomach' }[res.zone] ?? res.zone}   /   Hold H for a tourniquet`,
        3.5,
      )
    },
  })
  // Out in the street a fight runs longer than one house, so the pulse climbs more slowly and settles sooner.
  const { addStress, updateStress } = me
  me.addStress = (k) => addStress.call(me, k * 0.5)
  me.updateStress = (dt) => {
    updateStress.call(me, dt)
    if (me.calmT > 2) me.stress = Math.max(0, me.stress - dt * 0.05)
  }
  me.takeDamage = () => {
    const k = hurt
    hurt = 0
    return k
  }
  me.die = () => {
    if (!me.alive) return
    me.body.hp = 0
    me.alive = false
    me.deadT = 0
  }
  // Supplies and field kits: every wound closed, and some strength back.
  me.patch = (amount) => {
    if (!me.alive || me.dyingT >= 0) return
    const { body } = me
    body.wounds.length = 0
    for (const k in body.limbs) body.limbs[k] = false
    body.ribs = false
    body.hp = Math.min(100, body.hp + amount)
  }
  me.tick = (dt, wind) => {
    me.wind = wind
    me.game.missionT += dt
    if (!me.alive) {
      me.deadT += dt
      me.gray = 1
    } else {
      me.stun = Math.max(0, me.stun - dt)
      if (me.dyingT >= 0) {
        me.dyingT -= dt
        if (me.dyingT < 0) me.die()
      } else if (me.body.update(dt)) me.startDying()
      me.updateWounds(dt)
      me.updateStress(dt)
    }
    me.hear(dt)
    deafen(clamp(Math.max(me.disorient * 1.2, me.tts * 0.6, (me.hr - 150) / 60, me.alive ? me.dying : 1), 0, 0.97))
  }
  // Breath, a wounded arm, adrenaline and an upset inner ear all move the muzzle.
  let phase = 0
  me.wander = (dt, aim, out) => {
    phase += dt * (1 + me.shock)
    const r = () => Math.random() - 0.5,
      dizzy = me.disorient,
      jolt = 0.01 * me.stun + 0.012 * me.supT + me.shake
    const amp =
      (0.0016 + 0.0034 * (1 - aim)) * (1 + 1.6 * me.body.armsOut) +
      me.shock * 0.012 +
      clamp((60 - me.hp) / 60, 0, 1) * 0.01 +
      clamp((me.hr - 130) / 60, 0, 1) * 0.004 +
      (me.winded > 0 || me.body.ribs ? 0.004 : 0) +
      (me.dyingT >= 0 ? 0.02 : 0)
    me.shake *= Math.exp(-18 * dt)
    out.set(
      (Math.sin(phase * 1.3) * 0.6 + Math.sin(phase * 2.9 + 1) * 0.4) * amp + r() * jolt,
      (Math.sin(phase * 0.9 + 2) * 0.6 + Math.sin(phase * 2.3) * 0.4) * amp + r() * jolt,
      (Math.sin(phase * 1.7) * 0.12 + Math.sin(phase * 0.6) * 0.08) * dizzy,
    )
  }
  Object.defineProperty(me, 'report', {
    get() {
      if (me.dyingT >= 0) return 'Going down'
      const { limbs, ribs, bleed } = me.body,
        list = []
      if (me.stun > 0) list.push('Stunned')
      if (bleed > 0) list.push('Bleeding  /  hold H')
      if (limbs.legL || limbs.legR) list.push('Leg hit')
      if (limbs.armL || limbs.armR) list.push('Arm hit')
      if (me.winded > 0 || ribs) list.push('Winded')
      return list.join('  •  ')
    },
  })
  return me
})()

// Flashbangs in flight. The field supplies its walls and what happens when one goes off.
const fieldBangs = (() => {
  const live = []
  let root, light, solid, burst
  let glow = 0
  function start(world, walls, onBurst) {
    if (!light) {
      light = new T.PointLight(0xf4f7ff, 0, 34, 1.6)
      world.add(light)
    }
    root = world
    solid = walls
    burst = onBurst
    glow = light.intensity = 0
    for (const g of live.splice(0)) g.body.removeFromParent()
  }
  function toss(at, velocity, fuse = 1.5) {
    const body = group(root)
    rod(body, 0x3d4a30, V(0, -0.055, 0), V(0, 0.055, 0), 0.03)
    rod(body, 0xc9ccc2, V(0, -0.01, 0), V(0, 0.01, 0), 0.031)
    rod(body, 0x50565a, V(0, 0.055, 0), V(0, 0.08, 0), 0.014)
    body.position.copy(at)
    live.push({ body, velocity, fuse })
  }
  function update(dt) {
    glow = Math.max(0, glow - dt / 0.35)
    if (light) light.intensity = 420 * glow * glow
    for (let i = live.length; i--; ) {
      const { body, velocity: v } = live[i],
        p = body.position,
        h = dt / 4
      for (let k = 0; k < 4; k++) {
        v.y -= 9.8 * h
        for (const axis of ['x', 'z']) {
          const was = p[axis]
          p[axis] += v[axis] * h
          if (!solid(p)) continue
          p[axis] = was
          if (Math.abs(v[axis]) > 1) CQB.audio.grenadeBounce(p)
          v[axis] *= -0.4
        }
        const was = p.y
        p.y += v.y * h
        if (p.y < 0.04 || solid(p)) {
          p.y = Math.max(0.04, was)
          if (v.y < -1.5) CQB.audio.grenadeBounce(p)
          v.y *= -0.3
          v.x *= 0.65
          v.z *= 0.65
        }
      }
      body.rotation.x += dt * 8
      if ((live[i].fuse -= dt) > 0) continue
      body.removeFromParent()
      live.splice(i, 1)
      light.position.copy(p).y += 0.25
      glow = 1
      light.intensity = 420
      CQB.audio.flashbang(p)
      burst(p.clone())
    }
  }
  return { start, toss, update }
})()

// Blood on the ground: one batch, oldest reused first.
const fieldBlood = (() => {
  const limit = 72,
    at = new T.Object3D()
  let mesh,
    next = 0
  function start(world) {
    if (!mesh) {
      const pic = document.createElement('canvas')
      pic.width = pic.height = 128
      const c = pic.getContext('2d')
      c.fillStyle = '#fff'
      c.beginPath()
      c.arc(64, 64, 27, 0, 7)
      c.fill()
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * 7,
          r = 22 + Math.random() * 34
        c.beginPath()
        c.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 1 + (56 - r) * 0.23 * Math.random(), 0, 7)
        c.fill()
      }
      mesh = new T.InstancedMesh(
        new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        new T.MeshStandardMaterial({
          color: 0x3d0507,
          alphaMap: new T.CanvasTexture(pic),
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          roughness: 0.32,
          polygonOffset: true,
          polygonOffsetFactor: -3,
        }),
        limit,
      )
      mesh.frustumCulled = false
      mesh.renderOrder = 1
    }
    world.add(mesh)
    mesh.count = next = 0
  }
  function drop(x, z, size) {
    const i = next++ % limit
    at.position.set(x, 0.014 + i * 0.00015, z)
    at.rotation.y = Math.random() * 7
    at.scale.setScalar(size)
    at.updateMatrix()
    mesh.setMatrixAt(i, at.matrix)
    mesh.count = Math.min(limit, next)
    mesh.instanceMatrix.needsUpdate = true
  }
  return { start, drop }
})()

// The sidearm from the close-quarters kit, with the same interface as the long guns.
function createSidearm(eye) {
  const v = CQB.sidearm.makeSidearm(),
    gun = v.group,
    ease = T.MathUtils.smoothstep
  eye.add(gun)
  let snap = 0,
    push = 0,
    stride = 0,
    low = 0
  function kick(reset = false) {
    snap = push = reset ? 0 : 1
    if (reset) low = 1
  }
  function animate(dt, aim, load, recoil, run, moving) {
    snap = Math.max(0, snap - dt / 0.09)
    push *= Math.exp(-dt * 13)
    low = T.MathUtils.damp(low, run && moving ? 1 : 0, 13, dt)
    if (moving) stride += dt * (run ? 11 : 7)
    const e = ease(aim, 0, 1),
      free = 1 - e,
      t = load > 0 ? 1 - load / 1.37 : 0
    const up = (a, b) => ease(t, a, b)
    const out = up(0.12, 0.34) - up(0.46, 0.7),
      away = up(0.05, 0.2) - up(0.72, 0.8),
      rack = up(0.76, 0.86) - up(0.9, 0.97),
      tilt = up(0, 0.14) - up(0.88, 1)
    const sway = moving ? free : 0
    gun.position.set(
      0.1 * free + Math.sin(stride) * sway * 0.01 - 0.03 * tilt,
      -0.15 * free - v.sight.y * e + Math.abs(Math.cos(stride)) * sway * 0.007 - 0.07 * low + 0.045 * tilt + 0.006 * push,
      -0.46 - 0.04 * e + 0.045 * push,
    )
    gun.rotation.set(0.17 * push - 0.5 * low + 0.22 * tilt, 0.35 * low + 0.12 * tilt, -0.42 * tilt)
    v.mag.position.set(-0.01 * out, -0.24 * out, 0.07 * out)
    v.left.position.set(
      -0.012 * away + 0.01 * rack,
      -0.075 * away - 0.2 * out + 0.13 * rack,
      0.04 * away + 0.05 * out - 0.02 * rack,
    )
    v.slide.position.z = 0.036 * Math.max(rack, Math.sin(Math.min(1, snap * 1.15) * Math.PI))
  }
  return { gun, muzzle: v.muzzle, animate, kick }
}
