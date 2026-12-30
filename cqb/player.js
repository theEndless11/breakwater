CQB.player = (() => {
// Local player: input, movement, stance/lean, weapon handling, wounds, viewmodel.
const { clamp, damp, fwdX, fwdZ, rightX, rightZ, dirFromAngles, jitterDir } = CQB.util;
const { makeShield } = CQB.models;
const { makeSidearm } = CQB.sidearm;
const { newLoadout, fireRound, startReload, finishReload, kitSpeed, WEAPONS, SHIELDS } = CQB.weapons;
const { Condition } = CQB.condition;
const { actionEvents } = CQB.actions;
const audio = CQB.audio;

const EYE_STAND = 1.65, EYE_CROUCH = 1.05, RADIUS = 0.3;
const AID_TIME = 2.8; // seconds to get a tourniquet or dressing on

class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.released = new Set();
    this.mouse = { dx: 0, dy: 0, left: false, right: false, leftPressed: false };
    this.locked = false;
    this.canvas = canvas;
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (this.locked && ['Tab', 'Space', 'KeyQ', 'KeyE', 'KeyF', 'KeyG'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code); this.pressed.add(e.code);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.released.add(e.code); });
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouse.dx += e.movementX; this.mouse.dy += e.movementY;
    });
    addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
      if (e.button === 2) this.mouse.right = true;
    });
    addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2) this.mouse.right = false;
    });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.keys.clear(); this.mouse.left = this.mouse.right = false; }
    });
  }
  lock() { this.canvas.requestPointerLock?.(); }
  down(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  endFrame() { this.pressed.clear(); this.released.clear(); this.mouse.dx = this.mouse.dy = 0; this.mouse.leftPressed = false; }
}

class LocalPlayer extends Condition {
  constructor(game, camera) {
    super(game);
    this.camera = camera;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.recoilP = 0; this.recoilY = 0;
    this.crouch = 0; this.crouchTarget = 0;
    this.lean = 0;
    this.team = 'attack';
    this.flashlight = false;
    this.flashbangs = 2;
    this.sprint = false;
    this.ads = 0;
    this.lo = newLoadout();
    this.reloadT = 0; this.reloadDur = 0;
    this.equipT = 0;
    this.fireCd = 0;
    this.stepAcc = 0;
    this.bob = 0;
    this.interactHold = 0;
    this.yellCd = 0;
    this.frozen = 0;
    this.speed = 0;
    this.kick = 0;
    this.recoilVP = 0; this.recoilVY = 0; this.sinceShot = 9; this.shake = 0;
    this.vk = { z: 0, rx: 0, rz: 0, vz: 0, vrx: 0, vrz: 0 }; // viewmodel kick spring
    this.sk = { z: 0, vz: 0 };                               // shield impact spring
    this.swayT = 0; this.swayP = 0; this.swayY = 0; this.limp = 0;
    this.peek = 0; this.peekDir = 0;   // blind fire: gun pushed out around/over cover, eyes stay back
    this.aid = 2; this.aidT = 0;
    this.speedMul = 1; this.shieldUpT = 1; this.vmLight = 1;
    this.jam = false; this.clearT = 0; this.clearDur = 2; this.reloadKind = 'tac'; this.actPhase = 0;
    this.shieldAside = false; this.shieldLight = 0; // 0 off, 1 on, 2 strobe
    // Good Boy controls: each leg on its own key, every reload step by hand, and eyes that dry out.
    this.steps = []; this.lastLeg = null; this.lastStepAt = -9; this.queuedLeg = null; this.stumbleT = 0; this.tripToastT = -9;
    this.manualAct = null; this.dry = 0; this.blinkT = 0; this.eyesShut = false;
    // Sprint, plant, shoot: wind (0..1), the time it takes to get the gun back up, and the weight you carry into a stop.
    this.wind = 1; this.raiseT = 0; this.wantShot = 0; this.plantT = 0; this.runK = 0; this.moveK = 0;
    this.buildViewmodels();
    this.light = new THREE.SpotLight(0xfff6e0, 0, 28, 0.42, 0.45, 1.3);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.camera.near = 0.2;
    this.light.shadow.bias = -0.0005;
    game.scene.add(this.light);
    game.scene.add(this.light.target);
    this.muzzleLight = new THREE.PointLight(0xffc070, 0, 6, 2);
    game.scene.add(this.muzzleLight);
    this.shieldSpot = new THREE.SpotLight(0xf4f8ff, 0, 30, 0.5, 0.35, 1.2);
    game.scene.add(this.shieldSpot, this.shieldSpot.target);
  }

  get gun() { return this.lo.guns[this.lo.current]; }
  get manual() { return this.game.mode === 'goodboy'; }
  get shieldUp() { return !!this.lo.shield && this.alive && !this.sprint; }
  // 0: no shield / swung away to sprint, 1: up in front, 2: aside on the left arm.
  get shieldMode() { return this.shieldUp ? (this.shieldAside ? 2 : 1) : 0; }
  // The reload or stoppage drill in progress: {kind, t}.
  get action() {
    const m = this.manualAct;
    if (m) return { kind: m.kind, t: m.t0 + (m.t1 - m.t0) * (m.t / m.dur) };
    if (this.reloadT > 0) return { kind: this.reloadKind, t: 1 - this.reloadT / this.reloadDur };
    if (this.clearT > 0) return { kind: 'clear', t: 1 - this.clearT / this.clearDur };
    return null;
  }

  buildViewmodels() {
    this.vmScene = new THREE.Scene();
    this.vmHemi = new THREE.HemisphereLight(0xd0e6ff, 0x847767, 1.7);
    this.vmScene.add(this.vmHemi);
    const dl = (this.vmDir = new THREE.DirectionalLight(0xffd8a8, 2.2));
    dl.position.set(0.5, 1, 0.3);
    this.vmScene.add(dl);
    this.vmCamera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
    this.vmRoot = new THREE.Group();
    this.vmScene.add(this.vmRoot);
    this.vms = { m4: this.makeRifle(), glock: makeSidearm() };
    for (const [k, v] of Object.entries(this.vms)) {
      v.group.visible = k === this.lo.current;
      this.vmRoot.add(v.group);
      v.group.traverse((o) => { o.frustumCulled = false; });
    }
    this.shieldVms = {};
    for (const k of Object.keys(SHIELDS)) {
      const sh = (this.shieldVms[k] = makeShield(k));
      sh.group.visible = false;
      sh.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
      this.vmScene.add(sh.group);
    }
    const fm = new THREE.SpriteMaterial({ color: 0xffd28a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, map: flashTexture() });
    this.flashSprite = new THREE.Sprite(fm);
    this.flashSprite.scale.set(0.12, 0.12, 1);
    this.flashSprite.visible = false;
    this.vmScene.add(this.flashSprite);
  }

  // Breakwater's own rifle and gloves. They bring their own sway, recoil springs and reload.
  makeRifle() {
    const group = new THREE.Group();
    this.vmLook = { rotation: { x: 0, y: 0 } };
    const v = createViewmodel(group, false, this.vmLook);
    return { ...v, group, rifle: true, sight: new THREE.Vector3(0, 0.156, 0), lens: { material: { color: new THREE.Color() } } };
  }

  spawn(x, z, yaw, kit) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0;
    this.equip(kit);
    this.peek = 0; this.aidT = 0;
    this.jam = false; this.clearT = 0; this.shieldAside = false; this.shieldLight = 0;
    this.steps = []; this.lastLeg = null; this.queuedLeg = null; this.stumbleT = 0; this.manualAct = null; this.dry = 0; this.blinkT = 0; this.eyesShut = false;
    this.wind = 1; this.raiseT = 0; this.wantShot = 0; this.plantT = 0; this.runK = 0; this.moveK = 0; this.frozen = 0;
    this.vms.m4.kick(true);
    this.lo = newLoadout(this.kit);
    this.flashbangs = this.kit.flash;
    this.aid = this.kit.aid;
    this.speedMul = kitSpeed(this.kit);
    this.reloadT = 0; this.equipT = 0;
    this.crouch = this.crouchTarget = 0;
    this.lean = 0;
    for (const [k, v] of Object.entries(this.vms)) v.group.visible = k === this.lo.current;
    for (const [k, v] of Object.entries(this.shieldVms)) v.group.visible = k === this.lo.shield;
    this.game.netState.weapon = this.lo.current;
  }

  eyeHeight() { return EYE_STAND + (EYE_CROUCH - EYE_STAND) * this.crouch; }
  eyePos(out = new THREE.Vector3()) {
    const l = this.lean * 0.38;
    return out.set(this.pos.x + rightX(this.yaw) * l, this.eyeHeight() - Math.abs(this.lean) * 0.05, this.pos.z + rightZ(this.yaw) * l);
  }

  update(dt, input) {
    const g = this.game, map = g.map, s = g.settings;
    this.fireCd -= dt; this.yellCd -= dt; this.frozen -= dt;
    if (this.stun > 0) this.stun -= dt;
    if (!this.alive) { this.light.intensity = 0; this.deadT += dt; this.gray = 1; return; }
    if (this.dyingT >= 0) { this.dyingT -= dt; if (this.dyingT < 0) { this.die(); return; } }
    else if (this.body.update(dt)) { this.startDying(); }
    this.updateWounds(dt);
    this.updateStress(dt);
    const legs = this.body.legsOut;
    const dis = this.disorient, t = performance.now() / 1000;

    // Look
    const sens = s.sensitivity * 0.0022 * (1 - this.ads * 0.35) * (this.stun > 0 ? 0.5 : 1);
    this.yaw -= input.mouse.dx * sens;
    this.pitch = clamp(this.pitch - input.mouse.dy * sens, -1.45, 1.45);

    // Stance
    if (input.hit('KeyC')) this.crouchTarget = this.crouchTarget ? 0 : 1;
    if (legs === 2 || this.dyingT >= 0) this.crouchTarget = 1; // both legs gone, or going down: you can't stand
    // Inner-ear disturbance: you drift as if the floor tilted.
    if (dis > 0.05) this.yaw += Math.sin(t * 0.9) * 0.35 * dis * dt;
    this.crouch = damp(this.crouch, this.crouchTarget, 10, dt);
    // Good Boy: Q/E are your feet, so A/D lean while you stand still.
    let leanT = this.manual
      ? (this.steps.length || t - this.lastStepAt < 0.3 ? 0 : (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0))
      : (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0);
    if (this.sprint || input.down('KeyZ')) leanT = 0; // blind fire keeps your head behind cover; Q/E pick the side
    // Don't lean into walls.
    if (leanT) {
      const px = this.pos.x + rightX(this.yaw) * leanT * 0.45, pz = this.pos.z + rightZ(this.yaw) * leanT * 0.45;
      if (map.blockedAt(px, pz)) leanT *= 0.25;
    }
    this.lean = damp(this.lean, leanT, 9, dt);

    // Move
    const busy = this.frozen > 0;
    if (this.manual) this.manualMove(dt, input, t);
    else {
    const f = busy ? 0 : (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
    const r = busy ? 0 : (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
    const dyn = g.dynamic, was = this.sprint;
    let go = input.down('ShiftLeft') && f > 0 && this.crouchTarget === 0 && this.reloadT <= 0 && !legs && this.aidT <= 0 && this.winded <= 0 && !this.body.ribs;
    // Pulling the trigger or shouldering the sight breaks the sprint; you're planted before the first round goes.
    if (dyn) go = go && !input.mouse.left && !input.mouse.right && this.wantShot <= 0 && this.clearT <= 0 && this.wind > (was ? 0.02 : 0.22);
    this.sprint = go;
    if (was && !go) {
      this.raiseT = dyn ? 0.2 * (1 + 0.35 * (1 - this.wind)) * (this.lo.current === 'glock' ? 0.8 : 1) : 0.1;
      if (dyn && this.speed > 3.6) { this.plantT = 0.34; g.post.kick(0.5); audio.footstep(null, 0.42); }
    }
    this.wind = clamp(this.wind + (go ? -dt / (15 * this.speedMul) : dt / (f || r ? 13 : 8)), 0, 1);
    let speed = dyn ? 3.2 : 2.5;
    if (go) speed = dyn ? 6.3 - 0.9 * Math.max(0, 0.35 - this.wind) : 4.8;
    else if (this.crouch > 0.5) speed = dyn ? 1.8 : 1.35;
    if (this.ads > 0.5 && !go) speed = Math.min(speed, dyn ? 2.3 : 1.5);
    speed *= this.speedMul;
    if (legs) speed *= legs === 1 ? 0.55 : 0.4;
    if (this.aidT > 0) speed *= 0.3;
    if (this.stun > 0) speed *= 0.5;
    if (this.dyingT >= 0) speed *= 0.3;
    speed *= 1 - 0.4 * dis;
    const wob = Math.sin(t * 1.3) * 0.5 * dis;
    let mx = fwdX(this.yaw) * f + rightX(this.yaw) * (r + (f || r ? wob : 0)), mz = fwdZ(this.yaw) * f + rightZ(this.yaw) * (r + (f || r ? wob : 0));
    const ml = Math.hypot(mx, mz);
    if (ml > 0) { mx /= ml; mz /= ml; }
    // You build up to a sprint and carry some of it into the stop.
    const grip = dyn ? (go ? 5.2 : this.speed > speed + 0.8 ? 6.5 : 11) : 10;
    this.vel.x = damp(this.vel.x, mx * speed, grip, dt);
    this.vel.z = damp(this.vel.z, mz * speed, grip, dt);
    if (go && dyn) this.shoulderDoor(map, g);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    }
    map.collide(this.pos, RADIUS);
    for (const o of g.solidCharacters(this)) pushApart(this.pos, o, o.yields ? 0.14 : RADIUS + 0.28); // you can squeeze past someone kneeling in a doorway
    this.speed = Math.hypot(this.vel.x, this.vel.z);

    // Footsteps: louder when sprinting, nearly silent when crouch-walking.
    if (!this.manual) this.stepAcc += this.speed * dt;
    const stride = this.sprint ? (g.dynamic ? 1.9 : 1.6) : legs ? 0.8 : 1.25;
    if (this.stepAcc > stride) {
      this.stepAcc = 0;
      const loud = this.sprint ? 1 : this.crouch > 0.5 ? 0.15 : 0.45;
      audio.footstep(null, loud * 0.35);
      g.emitSound(this.pos, this.sprint ? 9 : this.crouch > 0.5 ? 1.5 : 4, 'step', g.localId);
      if (this.sprint) g.coach('sprint');
    }

    this.updateEyes(dt, input);
    this.updateWeapon(dt, input);
    this.updateActions(dt, input);
    this.updateCamera(dt);
  }

  // Running flat out into a closed door takes it off the latch. It's loud, and whoever is behind it flinches.
  shoulderDoor(map, g) {
    if (this.speed < 3.4) return;
    const fx = fwdX(this.yaw), fz = fwdZ(this.yaw);
    for (const s of [0.55, 0.9, 1.2]) {
      const d = map.doorNear(this.pos.x + fx * s, this.pos.z + fz * s);
      if (!d || d.open) continue;
      g.burstDoor(d, this.pos.x, this.pos.z, g.localId);
      this.shake = Math.max(this.shake, 0.022); this.vk.vrx += 5; this.vk.vz += 1.6;
      this.vel.multiplyScalar(0.72);
      this.wind = Math.max(0, this.wind - 0.05);
      return;
    }
  }

  // Good Boy legs: Q is the left foot, E the right. Alternate them; the same foot twice trips you. Hold S, A or D
  // while stepping to step back or sideways, Shift for a long (loud) stride. A shot leg barely carries you.
  manualMove(dt, input, now) {
    this.stumbleT = Math.max(0, this.stumbleT - dt);
    const tap = (leg) => {
      if (this.frozen > 0 || this.stumbleT > 0 || this.aidT > 0 || this.dyingT >= 0) return;
      const last = this.steps[this.steps.length - 1];
      if (last && last.t < 0.5) { this.queuedLeg = leg; return; }
      if (this.lastLeg === leg) this.trip(now); else this.startStep(leg, input, now);
    };
    if (input.hit('KeyQ')) tap('L');
    if (input.hit('KeyE')) tap('R');
    const fx = fwdX(this.yaw), fz = fwdZ(this.yaw), rx = rightX(this.yaw), rz = rightZ(this.yaw);
    const wob = Math.sin(now * 1.3) * 0.5 * this.disorient;
    let mx = 0, mz = 0;
    for (let i = this.steps.length - 1; i >= 0; i--) {
      const s = this.steps[i], prev = s.t;
      s.t = Math.min(1, s.t + dt / s.dur);
      const k = (s.t * s.t * (3 - 2 * s.t) - prev * prev * (3 - 2 * prev)) * s.dist;
      const [a, b] = s.dir === 'fwd' ? [fx, fz] : s.dir === 'back' ? [-fx, -fz] : s.dir === 'left' ? [-rx, -rz] : [rx, rz];
      mx += (a + rx * wob) * k; mz += (b + rz * wob) * k;
      if (prev < 0.5 && s.t >= 0.5 && this.queuedLeg && i === this.steps.length - 1) {
        const q = this.queuedLeg; this.queuedLeg = null;
        if (q === this.lastLeg) this.trip(now); else this.startStep(q, input, now);
      }
      if (s.t >= 1) this.steps.splice(i, 1);
    }
    this.pos.x += mx; this.pos.z += mz;
    this.vel.x = damp(this.vel.x, mx / Math.max(dt, 1e-4), 18, dt);
    this.vel.z = damp(this.vel.z, mz / Math.max(dt, 1e-4), 18, dt);
    if (!this.steps.length && now - this.lastStepAt > 1.1) this.lastLeg = null; // both feet planted again
    this.sprint = false;
  }

  startStep(leg, input, now) {
    const dir = input.down('KeyS') ? 'back' : input.down('KeyA') ? 'left' : input.down('KeyD') ? 'right' : 'fwd';
    const legs = this.body.legsOut, shot = this.body.limbs[leg === 'L' ? 'legL' : 'legR'];
    const long = input.down('ShiftLeft') && dir === 'fwd' && this.crouchTarget === 0 && !legs && this.winded <= 0 && !this.body.ribs;
    let dist = (dir === 'fwd' ? 0.72 : 0.45) * (long ? 1.5 : 1) * (this.crouch > 0.5 ? 0.6 : 1) * this.speedMul;
    if (shot) dist *= 0.45;
    if (legs === 2) dist *= 0.5;
    if (this.ads > 0.5) dist *= 0.8;
    if (this.stun > 0) dist *= 0.6;
    this.steps.push({ leg, dir, t: 0, dur: (long ? 0.32 : 0.27) * (shot ? 1.5 : 1), dist });
    this.lastLeg = leg; this.lastStepAt = now; this.queuedLeg = null;
    const crouched = this.crouch > 0.5;
    audio.footstep(null, (long ? 1 : crouched ? 0.15 : 0.45) * 0.35);
    this.game.emitSound(this.pos, long ? 9 : crouched ? 1.5 : 4, 'step', this.game.localId);
  }

  trip(now) {
    this.stumbleT = 0.45; this.lastLeg = null; this.queuedLeg = null; this.steps.length = 0;
    this.shake = Math.max(this.shake, 0.02);
    audio.footstep(null, 0.5);
    this.game.emitSound(this.pos, 6, 'step', this.game.localId);
    if (now - this.tripToastT > 6) { this.tripToastT = now; this.game.hud.toast('Tripped: same foot twice. Alternate Q and E', 'warn'); }
  }

  // Good Boy eyes dry out over about ten seconds and blur; Space blinks, holding it keeps them shut
  // (which also saves you from a flashbang you saw coming).
  updateEyes(dt, input) {
    if (!this.manual) { this.eyesShut = false; this.dry = 0; return; }
    if (input.hit('Space')) this.blinkT = 0.12;
    this.blinkT = Math.max(0, this.blinkT - dt);
    this.eyesShut = this.blinkT > 0 || input.down('Space');
    this.dry = this.eyesShut ? Math.max(0, this.dry - dt * 3) : Math.min(1, this.dry + dt / 14);
    if (this.dry > 0.55 && !this.dryToast) { this.dryToast = true; this.game.hud.toast('Your eyes are drying out: [SPACE] blinks', 'warn'); }
  }

  // Good Boy reloads, each step its own key, borrowed from the full reload choreography:
  // X takes the magazine out (a partial one goes back in the pouch, an empty one drops), R seats a fresh one,
  // J racks the slide or charging handle. Firing the last round locks the action back.
  manualGun(dt, input) {
    const g = this.game, gun = this.gun, pistol = this.lo.current === 'glock';
    const a = this.manualAct;
    if (a) {
      const from = this.action.t;
      a.t = Math.min(a.dur, a.t + dt);
      for (const e of actionEvents(this.lo.current, a.kind, from, this.action.t)) this.actionEvent(e);
      if (a.t >= a.dur) { this.manualAct = null; a.done(); }
      return;
    }
    if (this.equipT > 0 || this.aidT > 0) return;
    const slow = (1 + 0.4 * this.body.armsOut) * (1 + 0.3 * this.motorLoss);
    const start = (kind, t0, t1, dur, done) => { this.manualAct = { kind, t0, t1, dur: dur * slow, t: 0, done }; };
    const fullest = () => gun.pouch.reduce((b, r, i) => (r > (gun.pouch[b] ?? -1) ? i : b), -1);
    if (input.hit('KeyX')) {
      if (gun.magOut) return g.hud.toast('No magazine in. [R] seats one', 'warn');
      if (gun.mag > 0) start('tac', 0, 0.52, 1.0, () => { gun.pouch.push(gun.mag); gun.mag = 0; gun.magOut = true; });
      else start('empty', 0, 0.37, 0.6, () => { gun.magOut = true; });
    } else if (input.hit('KeyR')) {
      if (!gun.magOut) return g.hud.toast('A magazine is already in. [X] takes it out', 'warn');
      const i = fullest();
      if (i < 0 || gun.pouch[i] <= 0) return g.hud.toast('No spare magazines', 'warn');
      if (this.fumbles('Fumbled the magazine')) { gun.pouch.splice(i, 1); g.dropMag(this, pistol); return; }
      start('empty', 0.38, 0.72, 0.9, () => { const j = fullest(); gun.mag = gun.pouch.splice(j, 1)[0]; gun.magOut = false; });
    } else if (input.hit('KeyJ')) {
      start('empty', 0.72, 1, 0.5, () => {
        if (gun.chamber && !this.jam) g.hud.toast('Ejected a live round');
        gun.chamber = 0; this.jam = false; gun.locked = false;
        if (!gun.magOut && gun.mag > 0) { gun.mag--; gun.chamber = 1; }
      });
    }
  }

  // What to do about a dead trigger, said plainly.
  manualHint(gun) {
    if (gun.magOut) return 'No magazine. [R] seats one, then [J] racks';
    if (gun.locked) return gun.mag > 0 ? 'Slide locked back. [J] racks it' : 'Empty. [X] drops the magazine';
    return gun.mag > 0 ? 'Nothing chambered. [J] racks' : 'Empty. [X] drops the magazine';
  }

  // Pick the side to blind fire from: Q/E if held, otherwise whichever way opens up past the cover in front;
  // crouched behind something low, over the top.
  pickPeekSide(input) {
    const [lk, rk] = this.manual ? ['KeyA', 'KeyD'] : ['KeyQ', 'KeyE'];
    const q = (input.down(rk) ? 1 : 0) - (input.down(lk) ? 1 : 0);
    if (q && !(q < 0 && this.lo.shield)) return q;
    const map = this.game.map, eye = this.eyePos();
    const f = { x: fwdX(this.yaw), y: 0, z: fwdZ(this.yaw) }, rx = rightX(this.yaw), rz = rightZ(this.yaw);
    const reach = (from, max = 6) => { const h = map.castRay(from, f, max); return h ? h.t : max; };
    const ahead = reach(eye);
    if (this.crouch > 0.5) {
      const over = { x: eye.x + f.x * 0.2, y: eye.y + 0.42, z: eye.z + f.z * 0.2 };
      if (ahead < 1.5 && map.los(eye, over) && reach(over) > ahead + 0.5) return 0;
    }
    // How far you could see past the cover with the gun held out to side s (probing a little beyond arm's reach).
    const side = (s) => {
      let best = -1;
      for (const off of [0.5, 0.9]) {
        const p = { x: eye.x + rx * s * off, y: eye.y - 0.1, z: eye.z + rz * s * off };
        if (!map.los(eye, p)) break;
        best = Math.max(best, reach(p) * (off > 0.5 ? 0.9 : 1));
      }
      return best;
    };
    const R = side(1), Lf = side(-1);
    if (this.lo.shield) return this.crouch > 0.5 && R <= ahead + 0.3 ? 0 : 1; // the shield is on the left
    if (Math.max(R, Lf) <= ahead + 0.3 && this.crouch > 0.5) return 0;
    return Lf > R + 0.3 ? -1 : 1;
  }

  updateWeapon(dt, input) {
    const g = this.game;
    const gun = this.gun, def = gun.def;
    const arms = this.body.armsOut;
    // Switch
    let want = null;
    if (input.hit('Digit1')) want = 'm4';
    if (input.hit('Digit2')) want = 'glock';
    if (want && !this.lo.guns[want]) want = null;
    if (want && want !== this.lo.current) {
      this.lo.current = want;
      this.reloadT = this.clearT = 0;
      this.manualAct = null;
      this.jam = false;
      this.equipT = WEAPONS[want].equipTime * (this.fumbles('Fumbled the draw') ? 2.2 : 1);
      for (const [k, v] of Object.entries(this.vms)) v.group.visible = k === want;
      audio.click(null, 1400, 0.25);
      g.netState.weapon = want;
    }
    if (input.hit('KeyB') && def.modes.length > 1) {
      gun.mode = def.modes[(def.modes.indexOf(gun.mode) + 1) % def.modes.length];
      audio.click(null, 3000, 0.2);
    }
    if (this.equipT > 0) this.equipT -= dt;

    if (this.manual) this.manualGun(dt, input);
    // Reload. Fumble it and the magazine you grabbed hits the floor; you go for the next one.
    else if (input.hit('KeyR') && this.reloadT <= 0 && this.clearT <= 0 && !this.sprint && gun.mag < gun.cap) {
      let extra = 0;
      if (gun.pouch.some((r) => r > 0) && this.fumbles('Fumbled the magazine')) {
        gun.pouch.splice(gun.pouch.indexOf(Math.max(...gun.pouch)), 1);
        g.dropMag(this, gun.def === WEAPONS.glock);
        extra = 0.9;
      }
      const d = startReload(gun);
      if (d > 0) {
        this.reloadDur = this.reloadT = (d + extra) * (1 + 0.4 * arms) * (1 + 0.3 * this.motorLoss);
        this.reloadKind = gun.chamber ? 'tac' : 'empty';
        this.actPhase = 0;
        g.onReload(gun);
      } else g.hud.toast('No spare magazines', 'warn');
    }
    // Tap-rack (J): clears a stoppage in about two seconds; on a working gun it just ejects a live round.
    if (!this.manual && input.hit('KeyJ') && this.clearT <= 0 && this.reloadT <= 0 && !this.sprint) {
      this.clearDur = this.clearT = 2 * (1 + 0.3 * this.motorLoss) * (this.fumbles('Fumbled the clearance') ? 1.6 : 1);
      this.actPhase = 0;
    }
    const act = this.manualAct ? null : this.action;
    if (act) {
      for (const e of actionEvents(this.lo.current, act.kind, this.actPhase, act.t)) this.actionEvent(e);
      this.actPhase = act.t;
    }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { finishReload(gun); this.jam = false; }
    }
    if (this.clearT > 0) {
      this.clearT -= dt;
      if (this.clearT <= 0) {
        if (!this.jam && gun.chamber) { gun.chamber = 0; g.hud.toast('Ejected a live round'); }
        this.jam = false;
        if (!gun.chamber && gun.mag > 0) { gun.mag--; gun.chamber = 1; }
      }
    }

    this.raiseT = Math.max(0, this.raiseT - dt);
    this.wantShot = input.mouse.leftPressed ? 0.35 : Math.max(0, this.wantShot - dt);
    const ready = this.reloadT <= 0 && this.clearT <= 0 && this.equipT <= 0 && !this.sprint && this.aidT <= 0 && !this.manualAct && this.raiseT <= 0;
    // Blind fire (hold Z): push the gun out past the frame you're leaning on, or overhead from a crouch.
    const peekHeld = input.down('KeyZ') && ready;
    if (peekHeld && (this.peek === 0 || input.hit('KeyQ') || input.hit('KeyE'))) this.peekDir = this.pickPeekSide(input);
    this.peek = clamp(this.peek + (peekHeld ? 1 : -1) * dt / 0.22, 0, 1);
    const adsWanted = input.mouse.right && (ready || (this.raiseT > 0 && this.raiseT < 0.12 && this.reloadT <= 0)) && this.peek < 0.05;
    const shieldRifle = this.lo.shield && this.lo.current === 'm4';
    this.ads = clamp(this.ads + (adsWanted ? 1 : -1) * dt / (def.adsTime * (1 + 0.5 * arms) * (shieldRifle ? 1.35 : 1)), 0, 1);

    // Fire
    // A press made while the gun is still coming up goes off the moment it's level.
    const trigger = gun.mode === 'auto' ? input.mouse.left : input.mouse.leftPressed || (g.dynamic && this.wantShot > 0);
    if (trigger && ready && this.fireCd <= 0) {
      this.fireCd = 60 / def.rpm;
      this.wantShot = 0;
      if (this.jam) { if (input.mouse.leftPressed) { audio.dryFire(); g.hud.toast(this.manual ? 'Stoppage! [J] racks a fresh round' : 'Stoppage! [J] tap, rack', 'bad'); } }
      else if (!(this.manual && gun.locked) && fireRound(gun)) {
        this.shoot(def);
        if (this.manual && !gun.chamber && !gun.magOut) gun.locked = true; // last round: the slide locks back
        // A stoppage after the shot: the next round never makes it into the chamber.
        if (gun.chamber && Math.random() < this.jamChance(gun)) { this.jam = true; gun.chamber = 0; }
      } else if (input.mouse.leftPressed) { audio.dryFire(); g.hud.toast(this.manual ? this.manualHint(gun) : 'Click — reload!', 'warn'); }
    }
    // Muzzle rise is driven by an impulse that bleeds off over ~50 ms; part of it is left in the
    // player's aim (climb), the rest recovers slowly once the trigger is released.
    this.sinceShot += dt;
    // Exact integral of the decaying impulse over this frame, so recoil is frame-rate independent.
    const f = (1 - Math.exp(-22 * dt)) / 22;
    const rise = this.recoilVP * f, side = this.recoilVY * f;
    this.pitch = clamp(this.pitch + rise * def.climb, -1.45, 1.45);
    this.yaw += side * def.climb;
    this.recoilP += rise * (1 - def.climb);
    this.recoilY += side * (1 - def.climb);
    const decay = Math.exp(-22 * dt);
    this.recoilVP *= decay; this.recoilVY *= decay;
    const rec = this.sinceShot > 0.12 ? def.recover : def.recover * 0.25;
    this.recoilP = damp(this.recoilP, 0, rec, dt);
    this.recoilY = damp(this.recoilY, 0, rec, dt);
    this.shake = damp(this.shake, 0, 18, dt);
    const k = this.vk, K = 260, C = 19;
    k.vz += (-K * k.z - C * k.vz) * dt; k.z += k.vz * dt;
    k.vrx += (-K * k.rx - C * k.vrx) * dt; k.rx += k.vrx * dt;
    k.vrz += (-K * k.rz - C * k.vrz) * dt; k.rz += k.vrz * dt;
    this.kick = damp(this.kick, 0, 14, dt);
  }

  actionEvent(e) {
    const g = this.game;
    if (e === 'drop') g.dropMag(this, this.lo.current === 'glock');
    else audio.mech(e);
    if (e === 'seat' || e === 'bolt' || e === 'rack' || e === 'tap') { this.vk.vrx += e === 'seat' || e === 'tap' ? 2.5 : 4; this.vk.vz += 1.2; }
  }

  // Where the round leaves from: the eye line, or the gun held out past cover when blind firing.
  muzzleOrigin() {
    const eye = this.eyePos();
    if (this.peek < 0.6) return eye;
    const s = this.peekDir, fx = fwdX(this.yaw), fz = fwdZ(this.yaw);
    const p = s
      ? { x: eye.x + rightX(this.yaw) * s * 0.55 + fx * 0.35, y: eye.y - 0.12, z: eye.z + rightZ(this.yaw) * s * 0.55 + fz * 0.35 }
      : { x: eye.x + fx * 0.35, y: eye.y + 0.42, z: eye.z + fz * 0.35 };
    return this.game.map.los(eye, p) ? p : eye;
  }

  shoot(def) {
    const g = this.game;
    const eye = this.muzzleOrigin();
    const dir = dirFromAngles(this.yaw + this.recoilY + this.swayY, this.pitch + this.recoilP + this.swayP, { x: 0, y: 0, z: 0 });
    const moveSpread = Math.min(1.6, this.speed / 2.5) * def.moveSpread * (g.dynamic ? 0.62 : 1);
    let spread = def.spreadHip + (def.spreadAds - def.spreadHip) * this.ads + moveSpread;
    if (this.crouch > 0.5) spread *= 0.8;
    if (this.stun > 0) spread += 0.05;
    const shieldRifle = this.lo.shield && this.lo.current === 'm4';
    spread += this.peek * 0.07 + this.body.armsOut * 0.01 + (shieldRifle ? 0.012 * (1 - this.ads * 0.6) : 0);
    const d = jitterDir(dir, spread);
    g.fireBullet(g.localId, eye, d, def, this.lo.current);
    audio.gunshot(def.sound, null);
    g.emitSound(this.pos, 45, 'shot', g.localId);
    g.ejectCasing(this, this.lo.current);
    // Your own shots, unprotected and indoors, are the biggest dose of all.
    this.earDose(def.sound === 'm4' ? 1 : 0.7);
    this.addStress(0.05);
    // Recoil
    const control = (1 - this.ads * 0.2) * (this.crouch > 0.5 ? 0.8 : 1) * (this.stun > 0 ? 1.5 : 1) * (1 + 0.35 * this.body.armsOut) * (1 + 0.8 * this.peek) * (shieldRifle ? 1.5 : 1);
    this.recoilVP += def.recoilPitch * control * (0.85 + Math.random() * 0.3);
    // Horizontal kick wanders with a slight right bias, like a right-handed shooter.
    this.recoilVY += ((Math.random() - 0.42) * 2) * def.recoilYaw * control;
    this.sinceShot = 0;
    this.shake = def.shake;
    g.post.kick(def.sound === 'm4' ? 0.8 : 0.5);
    const k = this.vk;
    k.vz += def.kickBack * 30; k.vrx += def.kickRot * 30; k.vrz += (Math.random() - 0.5) * def.kickRot * 30;
    this.kick = 1;
    this.flashT = 0.05;
    this.slideT = 1;
    if (this.lo.current === 'm4') this.vms.m4.kick();
    const vm = this.vms[this.lo.current];
    vm.muzzle.updateWorldMatrix(true, false);
    this.flashSprite.position.setFromMatrixPosition(vm.muzzle.matrixWorld);
    this.flashSprite.material.rotation = Math.random() * Math.PI;
    this.muzzleLight.position.copy(eye);
    this.muzzleLight.intensity = 4;
    g.metrics.shots++;
  }

  updateActions(dt, input) {
    const g = this.game;
    if (input.hit('KeyT') && !this.fumbles('Fumbled the light switch')) {
      this.flashlight = !this.flashlight;
      audio.click(null, 3500, 0.2);
    }
    if (this.lo.shield) {
      // X swings the shield aside onto your left arm (clear view, covers your flank); L cycles its light.
      if (input.hit(this.manual ? 'KeyK' : 'KeyX')) { this.shieldAside = !this.shieldAside; audio.click(null, 600, 0.3); }
      if (input.hit('KeyL') && !this.fumbles('Fumbled the shield light')) { this.shieldLight = (this.shieldLight + 1) % 3; audio.click(null, 3200, 0.25); }
    }
    if (input.hit('KeyG') && this.flashbangs > 0 && this.reloadT <= 0 && this.clearT <= 0 && this.aidT <= 0) {
      this.flashbangs--;
      const eye = this.eyePos();
      const d = dirFromAngles(this.yaw, this.pitch + 0.12, { x: 0, y: 0, z: 0 });
      const p = { x: eye.x + d.x * 0.4, y: eye.y - 0.1 + d.y * 0.4, z: eye.z + d.z * 0.4 };
      const pow = this.fumbles('Fumbled the throw') ? 3 : 9;
      const v = { x: d.x * pow + this.vel.x, y: d.y * pow + 1.5, z: d.z * pow + this.vel.z };
      g.throwFlashbang(p, v, g.localId, true);
    }
    if (input.hit('KeyV') && this.yellCd <= 0) {
      this.yellCd = 1.4;
      g.yell(g.localId, this.pos.clone(), this.yaw);
    }
    // First aid (hold H): tourniquet the worst limb wound, or pack a torso wound.
    if (input.down('KeyH') && this.aid > 0 && this.body.untreated && this.reloadT <= 0) {
      this.aidT += dt;
      g.hud.progress(this.aidT / AID_TIME);
      if (this.aidT >= AID_TIME && this.fumbles('Fumbled the tourniquet: start again')) this.aidT = 0;
      if (this.aidT >= AID_TIME) {
        const w = this.body.treat();
        this.aid--; this.aidT = 0; g.hud.progress(0);
        audio.click(null, 900, 0.3);
        if (w) g.hud.toast(w.limb ? 'Tourniquet on: bleeding stopped' : 'Wound packed: bleeding slowed', 'good');
      }
      g.hud.prompt('');
      this.interactHold = 0;
      return;
    } else if (this.aidT > 0) { this.aidT = 0; g.hud.progress(0); }
    // Interact: doors (tap) and restraining (hold).
    const target = g.interactTarget(this);
    g.hud.prompt(target ? target.label : '');
    if (target && target.kind === 'door' && input.hit('KeyF') && !this.fumbles('Fumbled the door handle')) g.toggleDoor(target.door, this.pos.x, this.pos.z, g.localId);
    if (target && target.kind === 'restrain' && input.down('KeyF')) {
      const cuff = 1.4 * (1 + this.motorLoss);
      this.interactHold += dt;
      g.hud.progress(this.interactHold / cuff);
      if (this.interactHold >= cuff) { g.restrain(target.bot, g.localId); this.interactHold = 0; }
    } else {
      if (this.interactHold > 0) g.hud.progress(0);
      this.interactHold = 0;
    }
  }

  updateCamera(dt) {
    const cam = this.camera;
    const legs = this.body.legsOut, mv = Math.min(1, this.speed);
    this.bob += this.speed * dt * (this.sprint ? (this.game.dynamic ? 1.65 : 2.4) : 1.9);
    this.runK = damp(this.runK, this.sprint ? 1 : 0, this.sprint ? 7 : 13, dt);
    this.plantT = Math.max(0, this.plantT - dt);
    // Chest-rig camera: heavier bob and roll than an eye would give.
    const bobAmp = (0.022 + 0.03 * this.runK) * (1 - this.ads * 0.75);
    const eye = this.eyePos();
    let dip = 0;
    if (legs) { this.limp += this.speed * dt * 2.3; dip = Math.pow(Math.max(0, Math.sin(this.limp)), 4) * 0.08 * mv; }
    // Planting: the knees take the weight, then you're level.
    const plant = this.plantT > 0 ? Math.sin((1 - this.plantT / 0.34) * Math.PI) : 0;
    dip += plant * 0.075;
    const trip = this.stumbleT > 0 ? Math.sin((1 - this.stumbleT / 0.65) * Math.PI) : 0;
    cam.position.set(eye.x, eye.y + Math.sin(this.bob * 2) * bobAmp * mv - dip - trip * 0.3, eye.z);
    // Aim wanders: breathing, a wounded arm, shock, blood loss, adrenaline tremor, being winded.
    const amp = (0.0022 + 0.006 * (1 - this.ads)) * (1 + 1.6 * this.body.armsOut) + this.shock * 0.012 + clamp((60 - this.hp) / 60, 0, 1) * 0.01
      + (this.lo.shield ? 0.002 : 0) + clamp((this.hr - 130) / 60, 0, 1) * 0.004 + (this.winded > 0 || this.body.ribs ? 0.004 : 0) + (this.dyingT >= 0 ? 0.02 : 0);
    this.swayT += dt * (1 + this.shock);
    this.swayP = (Math.sin(this.swayT * 1.3) * 0.6 + Math.sin(this.swayT * 2.9 + 1) * 0.4) * amp;
    this.swayY = (Math.sin(this.swayT * 0.9 + 2) * 0.6 + Math.sin(this.swayT * 2.3) * 0.4) * amp;
    let shakeP = 0, shakeY = 0;
    if (this.stun > 0) { shakeP = (Math.random() - 0.5) * 0.01 * this.stun; shakeY = (Math.random() - 0.5) * 0.01 * this.stun; }
    shakeP += (Math.random() - 0.5) * this.shake; shakeY += (Math.random() - 0.5) * this.shake;
    const t = performance.now() / 1000, dis = this.disorient;
    const roll = -this.lean * 0.16 + Math.sin(this.bob) * bobAmp * 0.35 * mv - dip * 0.5 + (Math.sin(t * 1.7) * 0.12 + Math.sin(t * 0.6) * 0.08) * dis;
    if (this.supT > 0) { shakeP += (Math.random() - 0.5) * 0.012 * this.supT; shakeY += (Math.random() - 0.5) * 0.012 * this.supT; }
    cam.rotation.set(this.pitch + this.recoilP + this.swayP + shakeP - trip * 0.45 - plant * 0.018 + Math.sin(this.bob * 2 + 0.6) * 0.007 * this.runK * mv, this.yaw + this.recoilY + this.swayY + shakeY, roll + trip * 0.22, 'YXZ');
    const def = this.gun.def;
    const fov = this.game.post.lensFov(this.game.settings.fov + (def.adsFov - this.game.settings.fov) * this.ads * (this.lo.current === 'm4' ? 1 : 0.6) + 5 * this.runK);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.vmCamera.fov = this.lo.current === 'm4' ? 66 - 18 * smooth(this.ads) : 58 - 8 * smooth(this.ads); this.vmCamera.aspect = cam.aspect; this.vmCamera.updateProjectionMatrix();

    // Viewmodel: hip to sight, sprint lowers it, reloads and drills move the hands, kick pushes back.
    const vm = this.vms[this.lo.current], e = smooth(this.ads), act = this.action, gun = this.gun;
    let px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0;
    if (this.equipT > 0) { const k = this.equipT / def.equipTime; py -= k * 0.3; rx -= k * 0.5; }
    if (this.aidT > 0) { const k = Math.min(1, this.aidT * 4); py -= k * 0.34; rx -= k * 0.5; }
    const pk = smooth(this.peek);
    if (pk > 0) {
      // Blind fire: the gun goes out past the cover edge (or overhead) and mostly out of sight.
      if (this.peekDir) { px += this.peekDir * 0.42 * pk; pz -= 0.12 * pk; rz -= this.peekDir * 0.9 * pk; ry -= this.peekDir * 0.15 * pk; }
      else { py += 0.3 * pk; pz -= 0.2 * pk; rx += 0.12 * pk; }
    }
    px += this.swayY * -0.5 * (1 - e); py += this.swayP * 0.5 * (1 - e);
    const raise = this.raiseT > 0 ? clamp(this.raiseT / 0.2, 0, 1) : 0;
    // One hand is busy or gone when there's no magazine in the gun.
    const magOut = this.manual && gun.magOut && !(this.manualAct && this.manualAct.t0 >= 0.38 && this.manualAct.t1 <= 0.72);
    vm.mag.visible = !magOut;
    if (vm.rifle) {
      this.vmLook.rotation.x = this.pitch; this.vmLook.rotation.y = this.yaw;
      let load = 0;
      if (act) load = 1.37 * (1 - (act.kind === 'clear' ? 0.62 + act.t * 0.38 : act.t));
      vm.animate(dt, e, load, this.kick, this.sprint || raise > 0.25, this.speed > 0.4);
      vm.dot.visible = e > 0.68 && !act;
      if (this.sprint || raise > 0) { const k = this.sprint ? this.runK : raise * this.runK; py -= 0.035 * k; rx -= 0.12 * k; ry += 0.1 * k; }
      if (act?.kind === 'clear') { const k = Math.sin(act.t * Math.PI); rz += 0.3 * k; pz += 0.03 * Math.sin(act.t * Math.PI * 4); }
    } else {
      const hx = 0.1, hy = -0.15, hz = -0.46, ax = -vm.sight.x, ay = -vm.sight.y, az = -0.5;
      px += hx + (ax - hx) * e; py += hy + (ay - hy) * e; pz += hz + (az - hz) * e;
      px += Math.sin(this.bob) * (1 - e) * mv * 0.012; py += Math.abs(Math.cos(this.bob)) * (1 - e) * mv * 0.008;
      const low = this.sprint ? this.runK : raise * this.runK;
      py -= 0.07 * low; rx -= 0.5 * low; ry += 0.35 * low;
      // The support hand strips the magazine, brings a fresh one up and drives it home.
      let out = 0, away = 0, rack = 0;
      if (act) {
        const t = act.kind === 'clear' ? 0.6 + act.t * 0.4 : act.t, up = (a, b) => smooth(clamp((t - a) / (b - a), 0, 1));
        out = up(0.12, 0.34) - up(0.46, 0.7); away = up(0.05, 0.2) - up(0.72, 0.8); rack = act.kind !== 'tac' ? up(0.76, 0.86) - up(0.9, 0.97) : 0;
        const tilt = Math.min(1, up(0, 0.14)) - up(0.88, 1);
        px -= 0.03 * tilt; py += 0.045 * tilt; rx += 0.22 * tilt; rz -= 0.42 * tilt; ry += 0.12 * tilt;
      }
      vm.mag.position.set(-0.01 * out, -0.24 * out, 0.07 * out);
      vm.left.position.set(-0.012 * away + 0.01 * rack, -0.075 * away - 0.2 * out + 0.13 * rack, 0.04 * away + 0.05 * out - 0.02 * rack);
      this.slideT = Math.max(0, (this.slideT || 0) - dt / 0.09);
      const locked = gun.locked || (!gun.chamber && !gun.mag && !act);
      vm.slide.position.z = 0.036 * Math.max(rack, locked ? 1 : 0, Math.sin(Math.min(1, this.slideT * 1.15) * Math.PI));
      pz += this.vk.z; rx += this.vk.rx; rz += this.vk.rz; py += this.vk.rx * 0.08;
    }
    rz -= this.lean * 0.1 * (1 - e);
    this.vmRoot.position.set(px, py, pz);
    this.vmRoot.rotation.set(rx, ry, rz);
    if (this.lo.shield) this.placeShield(dt, e);
    // The viewmodel is lit like the room you're standing in.
    const lv = Math.max(this.game.map.isLitAt(this.pos.x, this.pos.z) ? 1 : 0.16, this.flashlight ? 0.5 : 0);
    this.vmLight = damp(this.vmLight, lv, 3, dt);
    this.vmHemi.intensity = 1.7 * this.vmLight; this.vmDir.intensity = 2.2 * this.vmLight;

    // Muzzle flash
    if (this.flashT > 0) {
      this.flashT -= dt;
      this.flashSprite.visible = true;
      vm.muzzle.updateWorldMatrix(true, false);
      this.flashSprite.position.setFromMatrixPosition(vm.muzzle.matrixWorld);
    } else this.flashSprite.visible = false;
    this.muzzleLight.intensity = damp(this.muzzleLight.intensity, 0, 30, dt);

    // Weapon light follows the gun; slightly offset so the beam lines up with the bore.
    cam.updateMatrixWorld();
    const lp = new THREE.Vector3(0.12, -0.12, -0.3).applyMatrix4(cam.matrixWorld);
    const fwd = new THREE.Vector3(0, 0, -20).applyMatrix4(cam.matrixWorld);
    this.light.position.copy(lp);
    this.light.target.position.copy(fwd);
    this.light.intensity = this.flashlight ? (this.game.dynamic ? 46 : 40) : 0;
    vm.lens.material.color.setHex(this.flashlight ? 0xffffff : 0x333333);
  }

  // Window at eye level, left of centre so the right of the screen stays open; swung aside to sprint.
  placeShield(dt, ads) {
    const sh = this.shieldVms[this.lo.shield];
    const k = this.sk;
    k.vz += (-220 * k.z - 16 * k.vz) * dt; k.z += k.vz * dt;
    this.shieldUpT = damp(this.shieldUpT, this.sprint || this.aidT > 0 ? 0 : this.shieldAside ? 0.45 : 1, 7, dt);
    const down = 1 - this.shieldUpT, mv = Math.min(1, this.speed);
    const bx = Math.sin(this.bob) * 0.008 * mv, by = Math.abs(Math.cos(this.bob)) * 0.01 * mv;
    const aside = this.lo.current === 'm4' ? 0.16 : 0.09; // a shouldered rifle needs more room than a pistol
    let x = -sh.winX - 0.12 - aside * ads - 0.3 * down + bx + this.swayY * -0.4;
    const y = -0.03 - sh.winY - 0.02 * ads - 0.45 * down + by + this.swayP * 0.4, z = -0.62 + k.z;
    // Never let the gun pass through it: the shield's right edge stays left of any part of the gun at its depth.
    const vm = this.vms[this.lo.current];
    this.vmRoot.updateMatrixWorld(true);
    for (const back of [0, 0.12, 0.25]) {
      const p = vm.group.localToWorld(vm.muzzle.position.clone().add(new THREE.Vector3(0, 0, back)));
      if (p.z < z + 0.08 && p.y > y - 0.03 && p.y < y + sh.h + 0.03) x = Math.min(x, p.x - 0.045 - sh.w / 2);
    }
    sh.group.position.set(x, y, z);
    sh.group.rotation.set(-k.z * 0.6, 0.6 * down, 0.08 * down);
    // Shield light: steady or strobing, thrown from the top of the shield.
    const on = this.shieldLight === 1 || (this.shieldLight === 2 && Math.floor(performance.now() / 70) % 2 === 0);
    sh.lightLens.material.color.setHex(on ? 0xffffff : 0x333333);
    const cam = this.camera;
    cam.updateMatrixWorld();
    this.shieldSpot.position.copy(cam.localToWorld(sh.group.localToWorld(sh.lightPos.clone())));
    this.shieldSpot.target.position.copy(cam.localToWorld(new THREE.Vector3(-0.1, 0, -20)));
    this.shieldSpot.intensity = on && this.shieldUpT > 0.3 ? 60 : 0;
  }

  die() {
    if (!this.alive) return;
    this.body.hp = Math.min(this.body.hp, 0);
    this.alive = false;
    this.deadT = 0;
    this.game.onLocalDeath();
  }

  renderViewmodel(renderer) {
    if (!this.alive) return;
    this.vmScene.position.set(0, 0, 0);
    renderer.clearDepth();
    renderer.render(this.vmScene, this.vmCamera);
  }
}

function pushApart(p, o, minD) {
  const dx = p.x - o.x, dz = p.z - o.z;
  const d = Math.hypot(dx, dz);
  if (d < minD && d > 1e-4) { p.x += (dx / d) * (minD - d); p.z += (dz / d) * (minD - d); }
}

const smooth = (t) => t * t * (3 - 2 * t);

let _flashTex = null;
function flashTexture() {
  if (_flashTex) return _flashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,230,1)');
  gr.addColorStop(0.3, 'rgba(255,200,90,0.8)');
  gr.addColorStop(1, 'rgba(255,120,0,0)');
  x.fillStyle = gr;
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = i % 2 ? 12 : 32;
    x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  x.fill();
  _flashTex = new THREE.CanvasTexture(c);
  return _flashTex;
}
return { Input, LocalPlayer, flashTexture };
})();
