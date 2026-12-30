CQB.bots = (() => {
// AI suspects and civilians. Only the host (or solo) runs the brain; clients drive puppets from snapshots.
const { visPoints, hitboxFor } = CQB.hitbox;
const { BOT_WEAPONS } = CQB.weapons;
const { Body } = CQB.wounds;
const { makeRng, shuffle, pick, angDiff, yawTo, fwdX, fwdZ, jitterDir, damp } = CQB.util;
const audio = CQB.audio;
const { makeRig, updateRig, rigFired, rigHit } = CQB.people;

// soft/plate/helmet: share of suspects wearing each.
const DIFFICULTY = {
  recruit: { patience: 28, hostages: 1, aware: 0.6, react: 1.5, aim: 1.6, hostiles: 5, soft: 0.15, plate: 0.03, helmet: 0.05 },
  officer: { patience: 21, hostages: 2, aware: 1.0, react: 1.0, aim: 1.0, hostiles: 7, soft: 0.3, plate: 0.1, helmet: 0.12 },
  // Good Boy: a notch softer than officer (not a user setting; picked by mode below)
  goodboy: { aware: 0.8, react: 1.3, aim: 1.3, hostiles: 7, soft: 0.3, plate: 0.1, helmet: 0.12 },
  elite: { patience: 15, hostages: 2, aware: 1.5, react: 0.7, aim: 0.65, hostiles: 9, soft: 0.35, plate: 0.25, helmet: 0.3 },
};

const STATES = ['idle', 'patrol', 'alert', 'engage', 'search', 'surrender', 'restrained', 'dead', 'cower', 'comply', 'calm', 'holding', 'captive', 'freed'];
const LINES = {
  surrender: ['Okay, okay! Don\'t shoot!', 'I give up!', 'Alright, I\'m down!'],
  hurt: ['Agh! I\'m hit!', 'Ahh, my leg!', 'I\'m done, I\'m done!', 'Don\'t shoot, I\'m hit!'],
  refuse: ['Screw you!', 'Get out of here!', 'You\'re not taking me!'],
  civComply: ['Please don\'t shoot!', 'Okay! Okay!', 'I\'m unarmed!'],
  civScared: ['Help! Help me!', 'Don\'t shoot me!'],
  plead: ['Please, please don\'t shoot! He\'s got a gun!', 'Help me! Please!'],
  threat: ['Back off! I\'ll kill her!', 'Stay back or they die!'],
  freed: ['Thank you, oh my God, thank you.'],
};

class Bot {
  constructor(id, kind, x, z, yaw, opts, scene) {
    this.id = id;
    this.kind = kind;
    this.pos = new THREE.Vector3(x, 0, z);
    this.home = { x, z, yaw };
    this.yaw = yaw; this.pitch = 0;
    this.state = kind === 'civilian' ? 'calm' : (opts.patrol ? 'patrol' : 'idle');
    this.body = new Body(opts.armor || 'none', opts.helmet || 'none');
    this.weapon = opts.weapon || 'pistol';
    this.armed = kind === 'hostile';
    this.p = { aggr: opts.aggr ?? 0.5, surrender: opts.surrender ?? 0.4, fake: !!opts.fake, stubborn: opts.stubborn ?? 0, noSurrender: !!opts.noSurrender };
    this.boss = !!opts.boss;
    // Hostage situations: `holds` is the bot id a taker is hiding behind, `hostage` marks the captive.
    this.hostage = !!opts.hostage;
    this.holds = opts.holds ?? -1;
    this.standT = 0; this.talked = 0; this.threatT = 0; this.patience = opts.patience || 20;
    this.pleadT = 1 + (id % 5);
    this.side = 0; this.sideT = 0.5; this.coverCd = 0; this.peekBack = null;
    if (this.hostage) this.state = 'captive';
    if (this.holds >= 0) this.state = 'holding';
    this.aware = new Map();
    this.alert = 0;
    this.stun = 0;
    this.crouch = 0;
    this.speed = 0;
    this.path = null; this.pathI = 0; this.moveSpeed = 1.4;
    this.target = null; this.lastKnown = null; this.lostT = 0; this.engageT = 0;
    this.reactT = -1; this.fireCd = 0; this.burst = 0; this.ammo = BOT_WEAPONS[this.weapon].mag; this.reloadT = 0;
    this.soundPos = null; this.investT = -1; this.waitT = 0;
    this.yellCd = 0; this.pressure = 0;
    this.supp = 0; this.aimMul = 1; this.lastHitBy = null; this.woundInfo = null;
    this.dyingT = 0; this.dying = null; // fatal but not a brain hit: a few seconds left
    this.strobeT = 0;                   // caught in a strobe: can't hold a sight picture
    this.surrT = 0;
    this.patrolPts = opts.patrolPts || null;
    this.stepAcc = 0;
    this.net = null; // puppet interpolation target
    const r = makeRng(id * 7919 + 13);
    this.rig = makeRig(kind, r, kind === 'hostile' ? this.weapon : null, { armor: opts.armor, helmet: opts.helmet });
    this.model = { root: this.rig.root };
    this.startleT = 0;                  // the door just came off its latch: a moment of nothing useful
    scene.add(this.model.root);
    this.syncModel(0);
  }

  get alive() { return this.state !== 'dead'; }
  get hp() { return this.body.hp; }
  get resolved() { return this.state === 'dead' || this.state === 'restrained' || this.state === 'freed'; }
  get active() { return this.kind === 'hostile' && this.armed && this.alive && this.state !== 'surrender' && this.state !== 'restrained'; }
  poseCrouch() { return ['surrender', 'restrained', 'cower', 'comply', 'captive', 'freed'].includes(this.state) || this.body.legsOut ? 1 : this.crouch; }
  hitbox() { return hitboxFor({ x: this.pos.x, z: this.pos.z, yaw: this.yaw, crouch: this.poseCrouch(), lean: 0 }); }
  eye() { return { x: this.pos.x, y: this.poseCrouch() > 0.5 ? 1.03 : 1.6, z: this.pos.z }; }

  // ---------- Authority ----------
  update(dt, game) {
    if (!this.alive || this.state === 'restrained' || this.state === 'freed') { this.speed = 0; return; }
    const diff = DIFFICULTY[game.mode === 'goodboy' ? 'goodboy' : game.settings.difficulty];
    if (this.dyingT > 0) { this.dyingT -= dt; if (this.dyingT <= 0) return this.die(game, this.dying.by, this.dying.info); }
    else if (this.body.update(dt)) return this.die(game, this.lastHitBy, this.woundInfo || {});
    this.stun = Math.max(0, this.stun - dt);
    this.supp = Math.max(0, this.supp - dt * 0.5);
    this.strobeT = Math.max(0, this.strobeT - dt);
    this.startleT = Math.max(0, this.startleT - dt);
    this.yellCd -= dt;
    this.fireCd -= dt;
    if (this.kind === 'civilian') return this.updateCivilian(dt, game);
    if (this.state === 'surrender') return this.updateSurrendered(dt, game);

    const seen = this.perceive(dt, game, diff);
    if (this.state === 'holding') return this.updateHolding(dt, game, seen);
    if (seen && this.state !== 'engage') {
      this.state = 'engage';
      this.target = seen;
      this.engageT = 0;
      this.reactT = (0.3 + Math.random() * 0.35) * diff.react * (this.alert > 0 ? 0.7 : 1);
      this.path = null;
      if (Math.random() < 0.35 && this.weapon !== 'shotgun') this.crouch = 1;
      game.botEvent('spotted', this, seen.id);
    }

    switch (this.state) {
      case 'idle': this.turnTo(this.home.yaw + Math.sin(performance.now() / 2600 + this.id) * 0.35, dt, 1); break;
      case 'patrol': this.updatePatrol(dt, game); break;
      case 'alert': this.updateAlert(dt, game); break;
      case 'search': this.updateSearch(dt, game); break;
      case 'engage': this.updateEngage(dt, game, diff); break;
    }
    this.followPath(dt, game);
    if (this.state === 'engage') this.sidestep(dt, game);
  }

  perceive(dt, game, diff) {
    const eye = this.eye();
    let best = null, bestA = 0;
    for (const t of game.targets()) {
      if (!t.alive) { this.aware.delete(t.id); continue; }
      let a = this.aware.get(t.id) || 0;
      const dx = t.x - eye.x, dz = t.z - eye.z;
      const dist = Math.hypot(dx, dz);
      let rate = 0;
      if (dist < 40 && this.stun <= 0 && game.missionT >= (game.map.spec?.grace || 0)) {
        const ang = Math.abs(angDiff(this.yaw, yawTo(dx, dz)));
        const inBeam = t.flashlight && Math.abs(angDiff(t.yaw, yawTo(-dx, -dz))) < 0.45 && dist < 26;
        if (inBeam && t.strobe && dist < 14 && Math.abs(angDiff(this.yaw, yawTo(dx, dz))) < 1.2) this.strobeT = 0.6;
        const lit = game.map.isLitAt(t.x, t.z);
        const range = lit ? 32 : t.flashlight ? 30 : 5.5;
        const fov = this.state === 'idle' || this.state === 'patrol' ? 1.05 : 1.35;
        const inFov = ang < fov || (inBeam && dist < 14) || dist < 1.6;
        if (dist < range && inFov) {
          const pts = visPoints(t);
          let vis = 0;
          for (const p of pts) if (game.map.los(eye, p)) vis++;
          if (vis) {
            rate = diff.aware * (vis / pts.length) * 2.6 / (1 + dist / 5);
            rate *= t.crouch > 0.5 ? 0.7 : 1;
            rate *= 1 + t.speed * 0.35;
            rate *= this.alert > 0 ? 2 : 1;
            rate *= inBeam ? 2.5 : 1;
            rate *= ang < 0.35 ? 1.5 : 0.8;
            if (dist < 3) rate *= 3;
            if (this.startleT > 0) rate *= 0.3;
          }
        }
      }
      a = rate > 0 ? a + rate * dt : Math.max(0, a - dt * 0.25);
      this.aware.set(t.id, a);
      if (rate > 0 && a >= 1 && a > bestA) { best = t; bestA = a; }
    }
    if (best) { this.lastKnown = { x: best.x, z: best.z }; this.lostT = 0; }
    return best;
  }

  updateEngage(dt, game, diff) {
    this.engageT += dt;
    const t = this.target && game.targets().find((p) => p.id === this.target.id);
    if (!t || !t.alive) { this.state = 'alert'; this.target = null; return; }
    this.target = t;
    const eye = this.eye();
    const pts = visPoints(t);
    const visible = this.stun <= 0 && pts.some((p) => game.map.los(eye, p));
    this.coverCd -= dt;
    if (this.reloadT > 0 && this.stun <= 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { this.ammo = BOT_WEAPONS[this.weapon].mag; audio.mech('magdrop', { x: this.pos.x, y: 0.8, z: this.pos.z }); }
    }
    if (this.peekBack && !this.path) {
      // Behind cover: wait out the reload and the incoming, then step back out where he left.
      this.lostT = 0;
      if (this.reloadT <= 0 && this.supp < 0.4) { this.crouch = 0; this.goTo(this.peekBack.x, this.peekBack.z, game, 1.8); this.peekBack = null; this.reactT = 0.25; this.coverCd = 6; }
      else if (!visible) { this.turnTo(yawTo(this.peekBack.x - this.pos.x, this.peekBack.z - this.pos.z), dt, 4); return; }
      else this.peekBack = null;
    }
    if (visible) {
      this.lastKnown = { x: t.x, z: t.z };
      this.lostT = 0;
      this.turnTo(yawTo(t.x - this.pos.x, t.z - this.pos.z), dt, 4.5);
      const facing = Math.abs(angDiff(this.yaw, yawTo(t.x - this.pos.x, t.z - this.pos.z))) < 0.3;
      if (this.reactT > 0) this.reactT -= dt;
      if ((this.reloadT > 0.8 || this.supp > 1) && !this.path && !this.peekBack && this.coverCd <= 0) this.takeCover(game, t);
      if (this.reloadT <= 0 && !this.path && this.reactT <= 0 && facing && this.fireCd <= 0 && this.stun <= 0 && this.startleT <= 0 && this.supp < 1.2) {
        this.fire(game, t, diff);
      }
    } else {
      this.lostT += dt;
      if (this.lastKnown) this.turnTo(yawTo(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z), dt, 3);
      if (this.lostT > 1.5) {
        this.reactT = 0.15;
        if (this.p.aggr > 0.6 && this.lastKnown) {
          this.state = 'search';
          this.crouch = 0;
          this.goTo(this.lastKnown.x, this.lastKnown.z, game, 2.2);
        } else {
          // Hold the angle where the threat was last seen.
          this.state = 'alert';
          this.soundPos = this.lastKnown;
          this.investT = -1;
        }
      }
    }
  }

  // Nearest reachable spot the target can't see.
  takeCover(game, t) {
    this.coverCd = 3;
    if (this.body.legsOut) return;
    const eye = { x: t.x, y: 1.5, z: t.z }, cx = Math.floor(this.pos.x), cz = Math.floor(this.pos.z);
    let best = null, bl = 7;
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx + 0.5, z = cz + dz + 0.5;
      if ((!dx && !dz) || Math.hypot(dx, dz) > 4.5 || !game.map.walkableAt(x, z) || Math.hypot(x - t.x, z - t.z) < 2) continue;
      const low = !game.map.los({ x, y: 1.0, z }, eye), high = !game.map.los({ x, y: 1.55, z }, eye);
      if (!low) continue;
      const p = game.map.findPath(this.pos.x, this.pos.z, x, z);
      const l = p && p.length ? p.length + (high ? 0 : 1.5) : 99;
      if (l < bl) { bl = l; best = { x, z, high }; }
    }
    if (!best) return;
    this.peekBack = { x: this.pos.x, z: this.pos.z };
    this.goTo(best.x, best.z, game, 2.6);
    if (!this.path) { this.peekBack = null; return; }
    this.crouch = best.high ? 0 : 1;
  }

  // Doesn't stand still in a gunfight: short sidesteps with pauses between.
  sidestep(dt, game) {
    if (this.path || this.peekBack || this.crouch || this.stun > 0 || this.body.legsOut || !this.target) return;
    this.sideT -= dt;
    if (this.sideT <= 0) { this.side = this.side ? 0 : Math.random() < 0.5 ? 1 : -1; this.sideT = this.side ? 0.4 + Math.random() * 0.5 : 0.7 + Math.random() * 1.4; }
    if (!this.side) return;
    const v = 1.1, x = this.pos.x - fwdZ(this.yaw) * this.side * v * dt, z = this.pos.z + fwdX(this.yaw) * this.side * v * dt;
    const ax = this.pos.x - fwdZ(this.yaw) * this.side * 0.45, az = this.pos.z + fwdX(this.yaw) * this.side * 0.45;
    if (!game.map.walkableAt(ax, az)) { this.side = 0; return; }
    this.pos.x = x; this.pos.z = z;
    game.map.collide(this.pos, 0.26);
    this.speed = v;
  }

  fire(game, t, diff) {
    const w = BOT_WEAPONS[this.weapon];
    const eye = this.eye();
    const o = { x: eye.x + fwdX(this.yaw) * 0.35, y: eye.y - 0.12, z: eye.z + fwdZ(this.yaw) * 0.35 };
    const hb = hitboxFor(t);
    const r = Math.random();
    let aim;
    if (hb.shield && t.crouch < 0.5 && r < 0.55) aim = { x: t.x, y: 0.3, z: t.z }; // under a shield: go for the shins
    else if (r < (diff.aim < 0.8 ? 0.15 : 0.06) || (hb.shield && r < 0.75)) aim = { x: hb.head.x, y: hb.head.y, z: hb.head.z };
    else aim = { x: hb.torso.x, y: (hb.torso.y0 + hb.torso.y1) / 2, z: hb.torso.z };
    let dx = aim.x - o.x, dy = aim.y - o.y, dz = aim.z - o.z;
    const l = Math.hypot(dx, dy, dz);
    const dir = { x: dx / l, y: dy / l, z: dz / l };
    const err = (0.012 + 0.07 * Math.exp(-this.engageT * 0.7) * (1 + t.speed * 0.4)) * diff.aim * this.aimMul + this.supp * 0.04 + (this.strobeT > 0 ? 0.07 : 0) + (this.stun > 0 ? 0.3 : 0);
    for (let i = 0; i < w.pellets; i++) game.botShoot(this, o, jitterDir(dir, err + w.spread), w, this.weapon, i);
    game.emitSound(this.pos, 45, 'shot', 'bot' + this.id);
    if (this.rig) rigFired(this.rig);
    this.ammo--;
    if (this.ammo <= 0) { this.reloadT = 2.4 + Math.random(); return; }
    // Their guns jam too, more often when they're rattled; clearing it costs them a couple of seconds.
    if (Math.random() < 0.003 * (1 + this.supp * 3)) { this.reloadT = 1.8 + Math.random() * 1.5; return; }
    if (w.burst > 1) {
      this.burst++;
      if (this.burst >= w.burst) { this.burst = 0; this.fireCd = rnd(w.burstGap); } else this.fireCd = rnd(w.interval);
    } else this.fireCd = rnd(w.interval);
    this.fireCd += this.supp * 0.25 + (this.strobeT > 0 ? 0.08 : 0);
  }

  // A door bursting in: he jumps, turns towards it, and is slower to get a round off. Longer if he had no warning.
  startle(k, game) {
    if (!this.alive || this.stun > 0) return;
    if (this.kind === 'civilian') { if (this.state === 'calm') this.state = 'cower'; return; }
    if (!this.active || this.state === 'holding') return;
    const calm = this.state === 'idle' || this.state === 'patrol', slow = DIFFICULTY[game.settings.difficulty].react;
    this.startleT = Math.max(this.startleT, (calm ? 1.25 : 0.95) * k * slow);
    this.reactT = Math.max(this.reactT, 0.3 * k * slow);
    this.pressure += 0.12;
    if (calm && this.rig) rigHit(this.rig);
    if (calm) { this.state = 'alert'; this.path = null; }
  }

  // Rounds cracking past: flinch, get low, shoot worse.
  suppress(k) {
    if (!this.alive || this.kind !== 'hostile' || this.state === 'surrender') return;
    this.supp = Math.min(1.6, this.supp + k * 0.6);
    this.alert = 1;
    if (Math.random() < 0.3 * k && this.weapon !== 'shotgun') this.crouch = 1;
    if (this.state === 'engage') this.reactT = Math.max(this.reactT, 0.12 * k);
    if (this.state === 'holding') this.standT += 2.5 * k;
  }

  updateAlert(dt, game) {
    if (this.soundPos) {
      // Face the entry of our area closest to the noise, not the wall between us.
      const face = this.facePointFor(this.soundPos, game);
      this.turnTo(yawTo(face.x - this.pos.x, face.z - this.pos.z), dt, 2.5);
    }
    if (this.investT > 0) {
      this.investT -= dt;
      if (this.investT <= 0 && this.soundPos) {
        this.state = 'search';
        this.goTo(this.soundPos.x, this.soundPos.z, game, 1.6);
      }
    }
  }

  updateSearch(dt, game) {
    if (!this.path) {
      this.waitT += dt;
      this.turnTo(this.yaw + dt * 1.2, dt, 1.2);
      if (this.waitT > 4) {
        this.waitT = 0;
        this.state = 'alert';
        this.soundPos = null;
      }
    }
  }

  updatePatrol(dt, game) {
    if (this.path) return;
    this.waitT -= dt;
    if (this.waitT <= 0 && this.patrolPts) {
      const p = pick(Math.random, this.patrolPts);
      this.goTo(p.x, p.z, game, 1.2);
      this.waitT = 3 + Math.random() * 5;
    }
  }

  // Behind a hostage with a gun to their head. Contact with officers starts a clock: shouting can talk him down
  // or buy a few seconds, noise and misses use them up, a flashbang freezes him. When it runs out he shoots.
  updateHolding(dt, game, seen) {
    this.speed = 0;
    const h = game.bots[this.holds];
    if (!h || h.state !== 'captive') { this.holds = -1; this.state = 'alert'; this.alert = 1; return; }
    if (this.stun > 0) return;
    if (seen) {
      this.target = seen;
      if (!this.standT) { game.botEvent('standoff', this, seen.id); this.threatT = 0; }
    }
    if (!seen && !this.standT) { this.turnTo(this.home.yaw + Math.sin(performance.now() / 1700 + this.id) * 0.3, dt, 1.5); return; }
    this.standT += dt * (seen ? 1 : 0.35);
    const t = this.lastKnown;
    if (t) {
      const dx = t.x - h.pos.x, dz = t.z - h.pos.z, d = Math.hypot(dx, dz) || 1;
      // Keep the hostage between himself and the officer.
      const gx = h.pos.x - (dx / d) * 0.5, gz = h.pos.z - (dz / d) * 0.5;
      const mx = gx - this.pos.x, mz = gz - this.pos.z, m = Math.hypot(mx, mz);
      if (m > 0.06) {
        const st = Math.min(m, 1.3 * dt);
        this.pos.x += (mx / m) * st; this.pos.z += (mz / m) * st;
        game.map.collide(this.pos, 0.26);
        this.speed = 0.8;
      }
      this.turnTo(yawTo(t.x - this.pos.x, t.z - this.pos.z), dt, 4);
      h.yaw += angDiff(h.yaw, this.yaw) * Math.min(1, dt * 4);
    }
    this.threatT -= dt;
    if (this.threatT <= 0) { this.threatT = 6 + Math.random() * 3; game.botSay(this, pick(Math.random, LINES.threat), 0.7, 'threat'); }
    if (this.standT > this.patience) this.execute(h, game);
  }

  execute(h, game) {
    const w = BOT_WEAPONS[this.weapon], eye = this.eye();
    const o = { x: this.pos.x + fwdX(this.yaw) * 0.2, y: eye.y - 0.15, z: this.pos.z + fwdZ(this.yaw) * 0.2 };
    const dx = h.pos.x - o.x, dy = 0.95 - o.y, dz = h.pos.z - o.z, l = Math.hypot(dx, dy, dz) || 1;
    game.botShoot(this, o, { x: dx / l, y: dy / l, z: dz / l }, w, this.weapon, 0);
    game.emitSound(this.pos, 45, 'shot', 'bot' + this.id);
    if (this.rig) rigFired(this.rig);
    this.ammo--;
    h.die(game, 'captor', { zone: 'head', executed: true });
    this.holds = -1; this.alert = 1; this.reactT = 0.35; this.engageT = 0;
    this.state = this.target ? 'engage' : 'alert';
  }

  updateSurrendered(dt, game) {
    this.speed = 0;
    if (!this.p.fake) return;
    // A fake surrender re-arms if nobody keeps eyes on him.
    const watched = game.targets().some((t) => t.alive && Math.hypot(t.x - this.pos.x, t.z - this.pos.z) < 10 && game.map.los(this.eye(), { x: t.x, y: 1.4, z: t.z }));
    this.surrT = watched ? Math.max(0, this.surrT - dt) : this.surrT + dt;
    if (this.surrT > 14) {
      this.surrT = 0;
      this.armed = true;
      this.p.fake = false;
      this.state = 'alert';
      this.alert = 1;
      game.botEvent('rearmed', this);
    }
  }

  updateCivilian(dt, game) {
    if (this.state === 'comply') return;
    if (this.state === 'captive') {
      // Sobbing under their breath until someone comes through the door, then pleading out loud.
      this.pleadT -= dt;
      if (this.pleadT <= 0 && this.stun <= 0) {
        const near = game.targets().some((t) => Math.hypot(t.x - this.pos.x, t.z - this.pos.z) < 14);
        this.pleadT = near ? 6 + Math.random() * 5 : 11 + Math.random() * 9;
        game.botSay(this, pick(Math.random, LINES.plead), 1.3, 'plead');
      }
      return;
    }
    if (this.state === 'calm') this.turnTo(this.home.yaw + Math.sin(performance.now() / 3000 + this.id) * 0.5, dt, 1);
    this.followPath(dt, game);
  }

  hear(p, radius, kind, game) {
    if (!this.alive || this.state === 'restrained' || this.state === 'freed') return;
    const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (d > radius) return;
    const heard = d < radius * 0.6 || game.map.los(this.eye(), { x: p.x, y: 1.2, z: p.z });
    if (!heard) return;
    if (this.kind === 'civilian') {
      if ((kind === 'shot' || kind === 'flash') && this.state === 'calm') {
        this.state = 'cower';
        if (Math.random() < 0.6) game.botSay(this, pick(Math.random, LINES.civScared), 1.4, 'scream');
      } else if ((kind === 'shot' || kind === 'flash') && this.state === 'captive' && this.pleadT < 9 && Math.random() < 0.5) {
        this.pleadT = 3 + Math.random() * 3;
        game.botSay(this, pick(Math.random, LINES.civScared), 1.4, 'scream');
      }
      return;
    }
    if (this.state === 'surrender') return;
    this.alert = 1;
    if (this.state === 'holding' && this.standT && kind === 'shot') this.standT += 1; // every shot winds him up
    if (this.state === 'idle' || this.state === 'patrol' || (this.state === 'alert' && kind !== 'step')) {
      if (this.state !== 'alert') this.path = null;
      this.state = 'alert';
      this.soundPos = { x: p.x, z: p.z };
      if (this.p.aggr > 0.6 && kind !== 'step' && this.investT <= 0) this.investT = 2 + Math.random() * 4;
    }
  }

  onYell(from, game, aimedAt, officersNear) {
    if (!this.alive || this.yellCd > 0) return;
    const d = Math.hypot(from.x - this.pos.x, from.z - this.pos.z);
    const sees = game.map.los(this.eye(), { x: from.x, y: 1.5, z: from.z });
    if (d > 14 || (!sees && d > 7)) return;
    this.yellCd = 1.2;
    if (this.kind === 'civilian') {
      if (this.state === 'comply' || this.state === 'captive' || this.state === 'freed') return;
      if (Math.random() < 0.55 + this.pressure - this.p.stubborn) {
        this.state = 'comply'; this.path = null;
        game.botSay(this, pick(Math.random, LINES.civComply), 1.4, 'comply');
        game.botEvent('comply', this);
      } else {
        this.pressure += 0.25;
        this.state = 'cower';
        game.botSay(this, pick(Math.random, LINES.civScared), 1.4, 'scream');
      }
      return;
    }
    if (this.state === 'surrender' || this.state === 'restrained') return;
    if (this.p.noSurrender) { this.alert = 1; if (sees) this.aware.set(from.id, 1); if (Math.random() < 0.5) game.botSay(this, pick(Math.random, LINES.refuse), 0.7, 'refuse'); return; }
    // A man with a hostage has leverage: he needs talking to, and only every few seconds counts.
    const holding = this.state === 'holding';
    if (holding) this.yellCd = 4;
    let chance = holding ? this.p.surrender * 0.13 + 0.01 * this.talked : this.p.surrender + this.pressure;
    if (this.stun > 0) chance *= 2.2;
    if (this.startleT > 0) chance *= 1.7;
    if (this.hp < 70) chance *= 1.5;
    if (this.supp > 0.6) chance *= 1.3;
    if (aimedAt) chance *= 1.5;
    if (officersNear >= 2) chance *= 1.3;
    if (this.state === 'engage' && this.engageT > 0.8) chance *= 0.45;
    if (this.weapon === 'rifle') chance *= 0.8;
    if (Math.random() < chance) {
      this.state = 'surrender';
      this.armed = false;
      this.path = null; this.crouch = 0;
      game.botSay(this, pick(Math.random, LINES.surrender), 0.8, 'surrender');
      game.botEvent('surrender', this);
    } else {
      this.pressure += 0.15;
      this.alert = 1;
      if (this.state === 'holding' && this.talked < 4) { this.talked++; this.standT = Math.max(0.01, this.standT - 3); } // talking buys time
      if (sees) this.aware.set(from.id, 1);
      if (Math.random() < 0.5) game.botSay(this, pick(Math.random, LINES.refuse), 0.7, 'refuse');
    }
  }

  flashed(intensity) {
    if (!this.alive) return;
    this.stun = Math.max(this.stun, 2.5 + intensity * 4.5);
    this.alert = 1;
    for (const k of this.aware.keys()) this.aware.set(k, 0);
    if (this.kind === 'hostile' && this.state === 'engage') this.reactT = 0.6;
    if (this.kind === 'civilian' && this.state === 'calm') this.state = 'cower';
  }

  // hit: {zone, side, face, facing, cal}. Same wound model as the officers. Returns the wound result.
  damage(hit, by, game) {
    if (!this.alive) return null;
    const wasSurrendered = this.state === 'surrender' || this.state === 'restrained' || this.state === 'comply';
    const wasArmed = this.armed;
    const info = { wasSurrendered, wasArmed, zone: hit.zone };
    if (this.dyingT > 0) { this.die(game, by, this.dying.info); return { dead: true, zone: hit.zone }; }
    const res = this.body.hit(hit);
    this.lastHitBy = by;
    if (res.dead) {
      // Most drop at once; a few keep shooting on the oxygen they have left.
      if (hit.zone !== 'head' && this.active && Math.random() < 0.25) {
        this.body.hp = 1; this.dyingT = 1 + Math.random() * 2; this.dying = { by, info }; this.aimMul *= 3;
        return res;
      }
      this.die(game, by, info); return res;
    }
    if (this.rig) rigHit(this.rig, hit);
    this.alert = 1;
    if (res.stopped) {
      // Armour caught it: staggered, and enough blunt trauma will still put him down.
      this.stun = Math.max(this.stun, 0.2 + res.shock * 0.4);
      if (this.kind === 'hostile') { this.aware.set(by, 1); this.pressure += 0.1; }
      if (this.body.hp < 25 && this.state !== 'surrender' && !this.p.noSurrender) this.goDown(game, by, info);
      return res;
    }
    this.woundInfo = this.woundInfo || info;
    game.botEvent('wounded', this, by, info);
    this.stun = Math.max(this.stun, 0.6);
    if (this.kind === 'civilian') { if (this.state === 'calm') this.state = 'cower'; this.path = null; game.botSay(this, pick(Math.random, LINES.hurt), 1.3, 'hurt'); return res; }
    if (this.state === 'holding') this.standT = Math.max(this.standT, this.patience - 1.2); // hit but still up: seconds left
    this.aware.set(by, 1);
    this.pressure += 0.25;
    if (res.limb === 'armL') this.aimMul *= 1.8;
    if (res.limb && res.limb.startsWith('leg')) { this.crouch = 1; this.path = null; }
    const disarm = res.limb === 'armR' && this.armed && Math.random() < 0.6;
    // Being shot is often enough on its own: many give up the moment they know they're hit.
    const quits = Math.random() < (res.zone === 'leg' ? 0.5 : res.zone === 'arm' ? 0.2 : 0.4);
    if ((disarm || quits || this.body.hp < 25) && this.state !== 'surrender' && !this.p.noSurrender) this.goDown(game, by, info);
    else if (Math.random() < 0.35) game.botSay(this, pick(Math.random, LINES.hurt), 0.75, 'hurt');
    return res;
  }

  // Dropped the gun or can't fight any more: goes down and gives up.
  goDown(game, by, info) {
    this.state = 'surrender'; this.armed = false; this.p.fake = false; this.path = null; this.crouch = 0;
    game.botSay(this, pick(Math.random, LINES.hurt), 0.75, 'hurt');
    game.botEvent('downed', this, by, info);
  }

  die(game, by, info) {
    this.body.hp = Math.min(this.body.hp, 0);
    this.state = 'dead';
    this.path = null;
    game.botEvent('killed', this, by, info);
  }

  restrain(game, by) {
    if (!this.alive) return;
    if (this.state === 'captive') {
      if (game.bots.some((b) => b.holds === this.id && b.state === 'holding')) return; // deal with the gun first
      this.state = 'freed';
      this.body.stopBleeding();
      game.botSay(this, pick(Math.random, LINES.freed), 1.2, 'freed');
      game.botEvent('rescued', this, by);
      return;
    }
    if (!(this.state === 'surrender' || this.state === 'comply' || this.state === 'cower')) return;
    this.state = 'restrained';
    this.body.stopBleeding(); // cuffed, then first aid
    game.botEvent('restrained', this, by);
  }

  facePointFor(p, game) {
    const ar = game.map.areaById(game.map.areaAtWorld(this.pos.x, this.pos.z));
    if (!ar || !ar.entries.length) return p;
    let best = null, bd = Infinity;
    for (const e of ar.entries) {
      const ex = e.entry.cx + 0.5, ez = e.entry.cy + 0.5;
      const d = Math.hypot(ex - p.x, ez - p.z);
      if (d < bd) { bd = d; best = { x: ex, z: ez }; }
    }
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < bd ? p : best;
  }

  goTo(x, z, game, speed) {
    if (this.body.legsOut) return;
    const path = game.map.findPath(this.pos.x, this.pos.z, x, z);
    if (path && path.length) { this.path = path; this.pathI = 0; this.moveSpeed = speed; this.waitT = 0; }
    else this.path = null;
  }

  followPath(dt, game) {
    this.speed = 0;
    if (this.body.legsOut) { this.path = null; return; }
    if (!this.path || this.stun > 0) return;
    const n = this.path[this.pathI];
    if (!n) { this.path = null; return; }
    const door = game.map.doorNear(n.x, n.z);
    if (door && !door.open) {
      game.toggleDoor(door, this.pos.x, this.pos.z, 'bot' + this.id);
      this.waitT = 0.4;
    }
    if (door && door.amt < 0.7) { this.turnTo(yawTo(n.x - this.pos.x, n.z - this.pos.z), dt, 4); return; }
    const dx = n.x - this.pos.x, dz = n.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.2) { this.pathI++; if (this.pathI >= this.path.length) this.path = null; return; }
    const sp = this.moveSpeed * (this.crouch ? 0.6 : 1);
    this.pos.x += (dx / d) * sp * dt; this.pos.z += (dz / d) * sp * dt;
    game.map.collide(this.pos, 0.26);
    this.speed = sp;
    if (this.state !== 'engage') this.turnTo(yawTo(dx, dz), dt, 5);
  }

  turnTo(y, dt, rate) {
    if (this.stun > 0) return;
    const d = angDiff(this.yaw, y);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  }

  // ---------- Network ----------
  snapshot() {
    return [this.id, +this.pos.x.toFixed(2), +this.pos.z.toFixed(2), +this.yaw.toFixed(2), STATES.indexOf(this.state), this.crouch ? 1 : 0, this.armed ? 1 : 0, +this.speed.toFixed(1), this.stun > 0 ? 1 : 0];
  }
  applySnapshot(s) {
    this.net = { x: s[1], z: s[2], yaw: s[3] };
    const st = STATES[s[4]];
    this.state = st; this.crouch = s[5]; this.armed = !!s[6]; this.speed = s[7]; this.stun = s[8] ? 1 : 0;
  }
  updatePuppet(dt) {
    if (!this.net) return;
    this.pos.x = damp(this.pos.x, this.net.x, 12, dt);
    this.pos.z = damp(this.pos.z, this.net.z, 12, dt);
    this.yaw += angDiff(this.yaw, this.net.yaw) * Math.min(1, dt * 12);
  }

  // ---------- Visuals ----------
  syncModel(dt, listenerPos) {
    const m = this.model;
    m.root.position.set(this.pos.x, 0, this.pos.z);
    m.root.rotation.y = this.yaw;
    updateRig(this.rig, dt, { state: this.state, speed: this.speed, crouch: this.poseCrouch(), armed: this.armed && this.kind === 'hostile' });
    // Audible footsteps
    if (this.speed > 0.3) {
      this.stepAcc += this.speed * dt;
      if (this.stepAcc > 1.2) {
        this.stepAcc = 0;
        audio.footstep({ x: this.pos.x, y: 0.1, z: this.pos.z }, this.speed > 2 ? 0.9 : 0.55);
      }
    }
  }

  remove(scene) { scene.remove(this.model.root); }
}

const rnd = ([a, b]) => a + Math.random() * (b - a);

// Place suspects and civilians for a mission. Deterministic from seed.
function generateMission(map, seed, difficulty, extra = 0) { // extra: a bigger crew when you bring a team
  const rng = makeRng(seed);
  const diff = DIFFICULTY[difficulty];
  const rooms = map.areas.filter((a) => a.kind === 'room');
  const hall = map.areas.find((a) => a.kind === 'hall');
  const used = [], gap = 1.5; // spots already taken
  const takeCell = (ar) => {
    const cells = shuffle(rng, map.spots(ar)).filter(([x, z]) => !used.some((u) => Math.max(Math.abs(u[0] - x), Math.abs(u[1] - z)) < gap));
    if (!cells.length) return null;
    const c = cells[0];
    used.push(c);
    return c;
  };
  const faceEntry = (ar, x, y) => {
    if (!ar.entries.length) return rng() * Math.PI * 2;
    const e = pick(rng, ar.entries);
    return yawTo(e.entry.cx + 0.5 - x, e.entry.cy + 0.5 - y) + (rng() - 0.5) * 0.6;
  };
  const list = [];
  const order = shuffle(rng, rooms.slice());
  const perRoom = new Map();
  const patrolPts = rooms.concat([hall]).map((a) => a.center);
  let n = (map.spec?.hostiles ?? diff.hostiles) + extra;
  const nHost = map.spec?.hostages ?? diff.hostages ?? 0, nCiv = map.spec ? map.spec.civilians : 4 - nHost;
  let guard = 0;
  while (n > 0 && guard++ < 50) {
    const ar = order[guard % order.length];
    if ((perRoom.get(ar) || 0) >= (extra ? 3 : 2)) continue;
    const c = takeCell(ar);
    if (!c) continue;
    perRoom.set(ar, (perRoom.get(ar) || 0) + 1);
    const w = rng() < 0.5 ? 'pistol' : rng() < 0.6 ? 'rifle' : 'shotgun';
    const ar0 = rng(), armor = ar0 < diff.plate ? 'plate3' : ar0 < diff.plate + diff.soft ? 'soft' : 'none';
    const helmet = rng() < diff.helmet ? 'ballistic' : 'none';
    list.push({ kind: 'hostile', x: c[0], z: c[1], yaw: faceEntry(ar, c[0], c[1]), opts: { weapon: w, aggr: rng(), surrender: 0.2 + rng() * 0.45, fake: rng() < 0.2, armor, helmet } });
    n--;
  }
  // One or two suspects roam between rooms.
  for (let i = 0; i < Math.min(2, list.length); i++) { list[i].opts.patrol = true; list[i].opts.patrolPts = patrolPts; }
  // Hostage takers: never a roamer, always a pistol, captive on their knees in front of him.
  const takers = [];
  for (let i = 2; i < list.length && takers.length < nHost; i++) {
    const b = list[i];
    for (const yaw of [b.yaw, 0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const hx = b.x + fwdX(yaw) * 0.5, hz = b.z + fwdZ(yaw) * 0.5;
      if (!map.walkableAt(hx, hz) || !map.walkableAt(hx + fwdX(yaw) * 0.3, hz + fwdZ(yaw) * 0.3)) continue;
      b.yaw = yaw;
      takers.push({ b, hx, hz });
      break;
    }
  }
  for (const { b, hx, hz } of takers) {
    Object.assign(b.opts, { weapon: 'pistol', holds: list.length, surrender: 0.15 + rng() * 0.3, fake: false, patience: diff.patience * (0.8 + rng() * 0.4) });
    list.push({ kind: 'civilian', x: hx, z: hz, yaw: b.yaw, opts: { hostage: true } });
  }
  for (let i = 0; i < nCiv; i++) {
    const ar = pick(rng, rooms);
    const c = takeCell(ar);
    if (!c) continue;
    list.push({ kind: 'civilian', x: c[0], z: c[1], yaw: faceEntry(ar, c[0], c[1]), opts: { stubborn: rng() * 0.3 } });
  }
  return list;
}
return { DIFFICULTY, Bot, generateMission };
})();
