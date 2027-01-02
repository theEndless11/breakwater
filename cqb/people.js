// Suspects, civilians and officers: Breakwater's soldiers, posed for close quarters.
// Characters face -Z like everything else in this mode; the soldier inside faces +Z, so it's turned round.
CQB.people = (() => {
  const { clamp, damp } = CQB.util
  const { makeShield } = CQB.models
  const swat = { cloth: 0x2b3440, pants: 0x2b3440, trim: 0x1c2328, web: 0x3a4146, edge: 0x7f8688, pad: 0x1b2023, tape: 0xd9d6c6 }
  const fsb = { cloth: 0x565b45, pants: 0x565b45, trim: 0x34382b, web: 0x5b5a44, edge: 0x8e8a6c, pad: 0x24281f, tape: 0x34382b }
  // Street clothes: [shirt, trousers].
  const street = [[0x6b3330, 0x2e3a4d], [0x46523a, 0x34363a], [0x33383f, 0x4a4238], [0x5d5f6b, 0x26292e]]
  const town = [[0xb9b3a4, 0x4d4a44], [0x6f93b3, 0x3a4150], [0xa98c5c, 0x40464c], [0x9a5f70, 0x33384a]]
  let unit = 'swat'
  const setUnit = (u) => (unit = u)

  function makeRig(pool, rng, weapon, gear = {}) {
    const officer = pool === 'swat' || pool === 'opfor'
    const gunKind = !weapon ? null : weapon === 'pistol' ? 'pistol' : weapon === 'shotgun' ? 'shotgun' : 'rifle'
    let outfit
    if (officer) {
      const kind = pool === 'opfor' ? 'opfor' : unit
      outfit = { key: 'cqb-' + kind, vest: 'full', loose: true, plain: kind === 'swat', palette: kind === 'swat' ? swat : fsb, gear: 'helmet', style: Math.floor(rng() * 3), shade: 0 }
    } else {
      const civil = pool === 'civilian', n = Math.floor(rng() * 4), [cloth, pants] = (civil ? town : street)[n]
      const plates = /^plate/.test(gear.armor || ''), vest = plates ? 'full' : gear.armor === 'soft' ? 'soft' : 'none'
      const style = civil ? Math.floor(rng() * 4) : Math.floor(rng() * 3)
      outfit = {
        key: ['cqb', civil ? 'c' : 'h', n, vest, gunKind === 'shotgun' ? 's' : 'r'].join('-'), vest, plain: true, loose: true, gun: gunKind === 'shotgun' ? 'shotgun' : 'rifle',
        palette: { cloth, pants, trim: civil ? cloth : 0x23282b, pad: 0x26292b }, style, headset: false, shade: 0,
        gear: gear.helmet && gear.helmet !== 'none' ? 'helmet' : civil ? 'none' : ['cap', 'beanie', 'none'][Math.floor(rng() * 3)],
      }
    }
    const root = new THREE.Group(), body = createInfantry(root, outfit)
    body.g.visible = true
    body.g.rotation.y = Math.PI
    body.g.traverse((m) => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true } })
    const part = body.part
    const rig = {
      root, body, gunKind, who: outfit.style === 3 ? 'megan' : 'man', headNode: body.head, neckNode: body.body, age: rng() * 9, hitT: 0, fireT: 0,
      upper: [part('upper-1'), part('upper1')], fore: [part('fore-1'), part('fore1')], hand: [part('hand-1'), part('hand1')], pistol: part('pistol'), spark: part('spark'),
      gun: new THREE.Object3D(), k: { kneel: 0, bend: 0, fall: 0 }, wrist: [new THREE.Vector3(-0.25, 0, 0.05), new THREE.Vector3(0.25, 0, 0.05)], palm: 0,
      vx: 0, vz: 0, px: null, pz: 0, fallT: 0, fallKind: Math.floor(rng() * 4), spin: rng() - 0.5, wounds: 0,
    }
    rig.gun.position.set(0.1, 1.42, -0.42)
    root.add(rig.gun)
    return rig
  }
  function rigGunCopy(rig) {
    const g = new THREE.Group(), m = createInfantry.weapon(rig.gunKind || 'pistol')
    m.rotation.y = Math.PI
    g.add(m)
    return g
  }
  function rigShield(rig, kind) {
    if (rig.shield || !kind) return
    rig.shield = makeShield(kind).group
    rig.root.add(rig.shield)
    rig.gunKind = 'pistol'
  }

  // Two-bone reach in the chest's frame: shoulder, elbow bent towards the pole, wrist on the target.
  const A = 0.29, B = 0.255, up = new THREE.Vector3(0, 1, 0)
  const S = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion()
  function reach(rig, i, target, pole) {
    S.set((i ? 1 : -1) * 0.205, 0.505, 0.045)
    D.copy(target).sub(S)
    const len = clamp(D.length(), 0.08, A + B - 0.004)
    D.normalize()
    W.copy(S).addScaledVector(D, len)
    const along = (A * A - B * B + len * len) / (2 * len), out = Math.sqrt(Math.max(0, A * A - along * along))
    P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize()
    E.copy(S).addScaledVector(D, along).addScaledVector(P, out)
    rig.upper[i].position.copy(S)
    rig.upper[i].quaternion.setFromUnitVectors(up, P.copy(E).sub(S).normalize())
    rig.fore[i].position.copy(E)
    rig.fore[i].quaternion.setFromUnitVectors(up, P.copy(W).sub(E).normalize())
  }

  const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
  const mix = (o, k, x, y = 0, z = 0) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.y += (y - o.rotation.y) * k; o.rotation.z += (z - o.rotation.z) * k }
  const T0 = new THREE.Vector3(), pole = new THREE.Vector3()

  // s: {state, speed, crouch, armed, pitch, shieldMode, startled}
  function updateRig(rig, dt, s) {
    const b = rig.body, dead = s.state === 'dead'
    rig.age += dt
    rig.fireT -= dt; rig.hitT -= dt
    const onKnees = ['surrender', 'comply', 'restrained', 'captive', 'cower', 'freed'].includes(s.state)
    const bent = s.state === 'cower' || s.state === 'freed'
    // Real travel, so feet plant for sidesteps and backing up too.
    if (dt > 0) {
      const p = rig.root.position
      if (rig.px === null) { rig.px = p.x; rig.pz = p.z }
      const vx = clamp((p.x - rig.px) / dt, -8, 8), vz = clamp((p.z - rig.pz) / dt, -8, 8)
      rig.vx = damp(rig.vx, vx, 14, dt); rig.vz = damp(rig.vz, vz, 14, dt)
      rig.px = p.x; rig.pz = p.z
    }
    const yaw = rig.root.rotation.y, fx = -Math.sin(yaw), fz = -Math.cos(yaw)
    const moving = !dead && !onKnees
    const long = s.armed && moving && !rig.shield && rig.gunKind && rig.gunKind !== 'pistol'
    const pistol = s.armed && moving && (rig.gunKind === 'pistol' || rig.shield)
    b.flash.visible = !!(long && rig.fireT > 0.29)
    if (rig.spark) rig.spark.visible = !!(pistol && rig.fireT > 0.29)
    b.animate(0, rig.age, {
      forward: moving ? rig.vx * fx + rig.vz * fz : 0, side: moving ? rig.vx * fz - rig.vz * fx : 0,
      aimPitch: s.pitch || 0, hit: clamp(rig.hitT / 0.45, 0, 1), crouch: moving ? s.crouch || 0 : 0,
    })
    b.g.position.set(0, 0, 0)
    b.arms.visible = !!long
    rig.gun.visible = !!s.armed
    const run = ease((Math.hypot(rig.vx, rig.vz) - 3.6) / 1.6)
    // Running with a rifle: muzzle drops across the body.
    if (long && run > 0) { b.arms.rotation.x += 0.5 * run; b.arms.rotation.y += 0.45 * run; b.body.rotation.x += 0.12 * run }

    const K = rig.k
    K.kneel = damp(K.kneel, onKnees ? 1 : 0, 7, dt)
    K.bend = damp(K.bend, bent ? 1 : 0, 6, dt)
    if (K.kneel > 0.01) {
      const k = K.kneel
      b.hips.position.y += (0.475 - b.hips.position.y) * k
      for (let i = 0; i < 2; i++) { mix(b.legs[i], k, -0.06, 0, (i ? 1 : -1) * 0.09); mix(b.calves[i], k, 1.52); mix(b.feet[i], k, 0.75) }
      mix(b.body, k, 0.07 + 0.72 * K.bend + 0.012 * Math.sin(rig.age * 5))
      mix(b.head, k, s.state === 'captive' || s.state === 'restrained' ? 0.38 : 0.05 + 0.25 * K.bend)
    }

    // Where the hands go.
    const swing = Math.sin(rig.age * 7) * Math.min(1, Math.hypot(rig.vx, rig.vz) / 2)
    let quick = 12
    for (let i = 0; i < 2; i++) {
      const sd = i ? 1 : -1
      if (dead) T0.set(sd * (0.42 + 0.05 * rig.fallKind), 0.52 + 0.16 * sd * Math.sign(rig.spin), rig.fallKind % 2 ? 0.1 : -0.02)
      else if (s.state === 'surrender' || s.state === 'comply') T0.set(sd * 0.29, 0.83, 0.1)
      else if (s.state === 'restrained' || s.state === 'captive') T0.set(sd * 0.05, 0.13, -0.2)
      else if (bent) T0.set(sd * 0.1, 0.72, 0.13)
      else if (pistol) {
        const raise = Math.sin(clamp((s.pitch || 0), -0.5, 0.5)), low = run * 0.32, kick = Math.max(0, rig.fireT - 0.22) * 0.25
        T0.set(-0.025 + sd * 0.03, 0.55 + raise * 0.5 - low + kick, 0.47 - low * 0.5)
        if (rig.shield && i) T0.set(0.17, 0.38, 0.3)
        quick = 22
      } else T0.set(sd * 0.27, 0.0 + 0.03 * Math.abs(swing), 0.06 + sd * swing * 0.2)
      rig.wrist[i].lerp(T0, 1 - Math.exp(-quick * dt))
      if (dead || onKnees || pistol) pole.set(sd * (pistol ? 0.7 : 1), -0.75, s.state === 'restrained' || s.state === 'captive' ? -0.8 : 0.05)
      else pole.set(sd * 0.5, -0.1, -1)
      reach(rig, i, rig.wrist[i], pole)
      rig.hand[i].rotation.set(pistol ? -0.25 : 0, 0, 0)
      rig.upper[i].visible = rig.fore[i].visible = !long
    }
    if (rig.pistol) {
      rig.pistol.visible = !!pistol
      if (pistol) {
        const w = rig.wrist[0]
        rig.pistol.position.set(w.x + 0.02, w.y + 0.055, w.z + 0.1)
        rig.pistol.rotation.set(-(s.pitch || 0) - b.body.rotation.x + run * 0.7, 0, 0)
      }
    }

    // Going down: the knees go first, then the weight follows the round.
    if (dead) {
      rig.fallT += dt
      const buckle = ease(rig.fallT / 0.3), topple = ease((rig.fallT - 0.16) / 0.46), settle = ease((rig.fallT - 0.5) / 0.35)
      const back = rig.fallKind % 2 ? -1 : 1, tw = rig.spin * 1.1
      b.hips.position.y = 0.86 - 0.36 * buckle - 0.36 * topple + 0.025 * Math.sin(settle * Math.PI)
      b.hips.position.z = back * 0.24 * topple
      b.hips.rotation.set(back * (Math.PI / 2 - 0.05) * topple, tw * 0.4 * topple, tw * 0.5 * topple)
      mix(b.body, topple, back * 0.07, tw * 0.3, tw * 0.18)
      mix(b.head, topple, back > 0 ? -0.2 : 0.12, tw, tw * 0.6)
      const slack = buckle * (1 - topple)
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1, bend = i === (rig.spin > 0 ? 1 : 0) ? 0.75 : 0.16
        mix(b.legs[i], buckle, -0.75 * slack - (back < 0 ? bend * 0.7 : -bend * 0.1) * topple, 0, sd * (0.1 + 0.12 * topple))
        mix(b.calves[i], buckle, 1.5 * slack + bend * topple)
        mix(b.feet[i], buckle, 0.55 * topple)
      }
    } else if (rig.fallT) { rig.fallT = 0; b.hips.rotation.set(0, 0, 0); b.hips.position.z = 0 }

    if (rig.shield) {
      const c = s.crouch || 0, mode = s.shieldMode ?? 1
      rig.shield.visible = !dead
      rig.shield.position.set(mode === 1 ? -0.06 : -0.36, (mode === 2 ? 0.5 : 0.62) + (0.1 - 0.62) * c, mode === 1 ? -0.42 : mode === 2 ? -0.05 : -0.1)
      rig.shield.rotation.y = mode === 1 ? 0 : mode === 2 ? Math.PI / 2 : 1.2
    }
  }
  const rigFired = (rig) => (rig.fireT = 0.35)
  const rigHit = (rig) => (rig.hitT = 0.45)

  // Entry and exit wounds: small dark discs pinned to whichever part was struck.
  const stain = new THREE.MeshStandardMaterial({ color: 0x4a0709, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 })
  const blot = new THREE.SphereGeometry(1, 8, 6)
  const at = new THREE.Vector3(), out = new THREE.Vector3(), tmp = new THREE.Vector3()
  function rigWound(rig, p, d, k = {}) {
    const b = rig.body, spots = [b.head, b.body, ...b.legs, ...b.calves]
    at.set(p.x, p.y, p.z)
    let node = b.body, best = Infinity
    spots.forEach((n, i) => { n.getWorldPosition(tmp); if (i === 1) tmp.y += 0.32; else if (i > 1) tmp.y -= 0.2; else tmp.y += 0.1; const q = tmp.distanceTo(at) - (i === 1 ? 0.12 : 0); if (q < best) { best = q; node = n } })
    out.copy(at).addScaledVector(tmp.set(d.x, d.y, d.z), 0.2)
    if (rig.wounds < 14) for (const [w, r] of [[at, (k.entry || 0.01) * 2.4], [out, (k.exit || 0) * 1.6]]) {
      if (!r) continue
      const m = new THREE.Mesh(blot, stain)
      m.position.copy(node.worldToLocal(tmp.copy(w)))
      m.scale.set(r, r * 1.35, r * 0.6)
      node.add(m)
      rig.wounds++
    }
    return out.clone()
  }
  return { setUnit, makeRig, updateRig, rigFired, rigHit, rigShield, rigGunCopy, rigWound, reach }
})()
