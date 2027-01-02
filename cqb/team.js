CQB.team = (() => {
// AI officers. Each one is an ordinary co-op partner (so suspects see, shoot and count them like a person) with a
// brain on top: stack on the leader, cover a room, shout before shooting, cuff, and follow four orders.
const { visPoints, hitboxFor } = CQB.hitbox;
const { WEAPONS } = CQB.weapons;
const { Body } = CQB.wounds;
const { clamp, damp, angDiff, yawTo, fwdX, fwdZ, jitterDir } = CQB.util;
const { rigHit } = CQB.people;
const audio = CQB.audio;

const CALLSIGNS = { swat: ['Reyes', 'Novak', 'Okafor'], fsb: ['Grom', 'Volk', 'Kedr'] };
const ORDERS = {
  follow: { key: 'Digit3', label: 'STACK ON ME', say: 'Team: on me' },
  hold: { key: 'Digit4', label: 'HOLD', say: 'Team: hold here' },
  move: { key: 'Digit5', label: 'MOVE UP', say: 'Team: move up and clear' },
  search: { key: 'Digit6', label: 'CLEAR THE BUILDING', say: 'Team: clear the building' },
};
const RIFLE = WEAPONS.m4;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// How close a line of fire passes to someone's head and chest.
function lineGap(o, d, len, hb) {
  let g = Infinity;
  for (const p of [hb.head, { x: hb.torso.x, y: hb.torso.y1, z: hb.torso.z }, { x: hb.torso.x, y: hb.torso.y0, z: hb.torso.z }]) {
    const t = clamp((p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z, 0, len);
    g = Math.min(g, Math.hypot(o.x + d.x * t - p.x, o.y + d.y * t - p.y, o.z + d.z * t - p.z));
  }
  return g;
}

const makeMateClass = (Remote) => class Mate extends Remote {
  constructor(game, id, name, team, i, x, z, yaw) {
    super(game, id, name, team);
    this.i = i; this.ai = true;
    this.pos = { x, z }; this.face = yaw; this.look = 0; this.low = 0; this.v = 0;
    this.x = x; this.z = z; this.yaw = yaw;
    this.body = new Body('plate3', 'ballistic');
    this.path = null; this.pi_ = 0; this.goal = null; this.thinkT = 0.1 * i; this.pathT = 0;
    this.threat = null; this.seenT = 0; this.fireCd = 0; this.ammo = 30; this.reloadT = 0; this.engT = 0;
    this.job = null; this.jobT = 0; this.aidT = 0; this.spot = null; this.shoutT = 0; this.bangs = 2; this.waitT = 0;
    this.sync();
  }
  sync() { this.t = { p: [this.pos.x, this.pos.z], y: this.face, pi: this.look, c: this.low, l: 0, s: this.v }; }
  eyeAt() { return { x: this.pos.x, y: 1.6 - 0.57 * this.low, z: this.pos.z }; }

  goTo(x, z, speed) {
    this.speedWant = speed;
    if (this.goal && Math.hypot(this.goal.x - x, this.goal.z - z) < 0.25 && (this.path || dist(this.pos, this.goal) < 0.3)) return true;
    if (this.pathT > 0) return !!this.path;
    this.pathT = 0.35 + Math.random() * 0.15;
    const p = this.game.map.findPath(this.pos.x, this.pos.z, x, z);
    this.path = p && p.length ? p : null; this.pi_ = 0; this.goal = this.path ? { x, z } : null;
    return !!this.path;
  }
  halt() { this.path = null; this.goal = null; }

  walk(dt, team) {
    const m = this.game.map; let moved = 0, vx = 0, vz = 0;
    const n = this.path && this.path[this.pi_];
    if (n) {
      const door = m.doorNear(n.x, n.z);
      if (door && !door.open) this.game.toggleDoor(door, this.pos.x, this.pos.z, this.id);
      const dx = n.x - this.pos.x, dz = n.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { if (++this.pi_ >= this.path.length) this.path = null; }
      else if (!door || door.amt >= 0.7) { const s = Math.min(this.speedWant * (this.low > 0.5 ? 0.6 : 1) * (this.body.legsOut ? 0.4 : 1), d / dt); vx = (dx / d) * s; vz = (dz / d) * s; }
      if (!this.threat && d > 0.05) this.want = yawTo(dx, dz);
    }
    // Make room: a step aside for whoever is too close, a bigger one for the leader.
    for (const o of team.others(this)) {
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = Math.hypot(dx, dz) || 0.01, r = o.lead ? 0.72 : 0.6;
      if (d < r) { const k = ((r - d) / r) * (o.lead ? 3.2 : 1.8); vx += (dx / d) * k; vz += (dz / d) * k; }
    }
    if (vx || vz) {
      const ox = this.pos.x, oz = this.pos.z;
      this.pos.x += vx * dt; this.pos.z += vz * dt;
      m.collide(this.pos, 0.26);
      moved = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-3);
      // Not getting anywhere: think again.
      this.stuckT = this.path && moved < 0.25 ? (this.stuckT || 0) + dt : 0;
      if (this.stuckT > 1) { this.stuckT = 0; this.halt(); this.pathT = 0; this.spot = null; }
    }
    this.v = damp(this.v, moved > 0.3 ? moved : 0, 12, dt);
  }

  // ---------- Fighting ----------
  aimAt(b) {
    const hb = b.hitbox(), o = this.eyeAt(), held = b.state === 'holding', pts = held ? [hb.head] : [{ x: hb.torso.x, y: hb.torso.y0 + (hb.torso.y1 - hb.torso.y0) * 0.7, z: hb.torso.z }, hb.head];
    o.y -= 0.08;
    for (const p of pts) {
      const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, l = Math.hypot(dx, dy, dz), d = { x: dx / l, y: dy / l, z: dz / l };
      const w = this.game.map.castRay(o, d, l);
      if (!w || w.t >= l - 0.15) return { o, d, l };
    }
    return null;
  }
  // Nobody we care about in or near the line.
  safe(a, b, team) {
    for (const f of team.officers()) if (f.id !== this.id && lineGap(a.o, a.d, a.l + 1, hitboxFor(f)) < 0.36) return false;
    for (const c of this.game.bots) if (c !== b && c.alive && !c.active && lineGap(a.o, a.d, a.l + 1, c.hitbox()) < 0.3) return false;
    return true;
  }
  look4threats(team) {
    const eye = this.eyeAt(), g = this.game; let best = null, bs = Infinity;
    for (const b of g.bots) {
      if (!b.alive || b.resolved) continue;
      const d = dist(b.pos, this.pos);
      if (d > 26 || (d > 2.2 && Math.abs(angDiff(this.face, yawTo(b.pos.x - this.pos.x, b.pos.z - this.pos.z))) > 1.45)) continue;
      if (!g.map.isLitAt(b.pos.x, b.pos.z) && !this.flashlight && d > 5) continue;
      const hb = b.hitbox();
      if (!g.map.los(eye, hb.head) && !g.map.los(eye, { x: hb.torso.x, y: hb.torso.y1 - 0.15, z: hb.torso.z })) continue;
      if (!b.active) { if (b.kind === 'civilian' && b.state === 'calm') team.shout(this, b); continue; }
      team.contact = { x: b.pos.x, z: b.pos.z, t: 5 };
      const s = d * (b.state === 'engage' ? 0.4 : b.state === 'holding' ? 0.8 : 1);
      if (s < bs) { bs = s; best = b; }
    }
    if (best !== this.threat) { this.threat = best; this.seenT = 0; this.engT = 0; this.noShot = 0; this.halt(); this.warnedT = -1; if (best) this.nerve = (0.5 + Math.random() * 0.5) * (g.dynamic ? 0.7 : 1); }
  }
  fight(dt, team) {
    const b = this.threat, g = this.game;
    this.seenT += dt; this.fireCd -= dt;
    this.want = yawTo(b.pos.x - this.pos.x, b.pos.z - this.pos.z);
    const a = this.aimAt(b);
    // Sees him but has no shot (furniture, or one of ours in the way): keep the gun up and work round to where there is one.
    this.noShot = a && this.safe(a, b, team) ? 0 : (this.noShot || 0) + dt;
    if (this.noShot > 0.9 && dist(this.pos, b.pos) > (b.state === 'holding' ? 2.6 : 1.4)) this.goTo(b.pos.x, b.pos.z, 1.5);
    else this.halt();
    if (!a) return;
    this.look = damp(this.look, Math.asin(clamp(a.d.y, -0.9, 0.9)), 12, dt);
    const facingUs = Math.abs(angDiff(b.yaw, yawTo(this.pos.x - b.pos.x, this.pos.z - b.pos.z))) < 0.7;
    const hot = b.state === 'engage' || (b.state === 'search' && facingUs);
    let go = false;
    if (b.state === 'holding') {
      // He is behind somebody. Talk; take the head only when time runs short or the leader can't.
      team.shout(this, b);
      const L = g.local, leader = L.alive && g.map.los(L.eyePos(), b.eye());
      go = this.seenT > (leader ? Math.max(2, b.patience * 0.5) : 2.2);
    } else if (hot) go = this.seenT > this.nerve;
    else { // armed but hasn't made his mind up: he gets one warning
      if (team.shout(this, b) || this.warnedT < 0) this.warnedT = Math.max(this.warnedT, 0);
      this.warnedT += dt;
      go = this.warnedT > 1.7;
    }
    if (!go || this.reloadT > 0 || this.fireCd > 0 || Math.abs(angDiff(this.yaw, this.want)) > 0.2 || !this.safe(a, b, team)) return;
    this.engT += dt;
    const err = (b.state === 'holding' ? 0.004 : 0.016 + 0.045 * Math.exp(-this.engT * 2.5)) + this.v * 0.006 + (this.body.armsOut ? 0.02 : 0);
    this.fireCd = 0.2 + Math.random() * 0.22;
    if (!g.mateShoot(this, { x: a.o.x + a.d.x * 0.45, y: a.o.y, z: a.o.z + a.d.z * 0.45 }, jitterDir(a.d, err), RIFLE)) return;
    if (--this.ammo <= 0) { this.ammo = 30; this.reloadT = 2.5; }
  }

  // ---------- Hurt ----------
  takeHit(hit, by) {
    if (!this.alive) return;
    const res = this.body.hit(hit);
    if (this.rig) rigHit(this.rig, hit);
    this.aidT = 0;
    if (by === this.game.localId) this.game.hud.toast(`${this.name}: check your fire!`, 'bad');
    if (res.dead) return this.down(by);
    if (!res.stopped) { audio.voice('hurt', 'm', { x: this.x, y: 1.4, z: this.z }, { who: 'p' + this.id }); this.game.hud.toast(`${this.name} is hit`, 'bad'); }
  }
  down(by) {
    this.alive = false; this.v = 0; this.halt(); this.sync();
    if (this.job) { this.job.mate = null; this.job = null; }
    audio.hush('p' + this.id);
    this.game.addPool(this.pos);
    this.game.onPlayerDown(this.id, by);
  }

  // ---------- Every frame ----------
  think(dt, team) {
    if (!this.alive) return;
    if (this.body.update(dt)) return this.down('bot');
    this.thinkT -= dt; this.pathT -= dt; this.reloadT -= dt; this.shoutT -= dt; this.waitT -= dt;
    if (this.threat && !this.threat.active) this.threat = null;
    if (this.thinkT <= 0) { this.thinkT = 0.12; this.look4threats(team); }
    if (this.body.untreated && !this.threat) { this.aidT += dt; if (this.aidT > 4) { this.aidT = 0; this.body.treat(); } }
    this.low = damp(this.low, this.lowWant || 0, 9, dt); this.lowWant = 0;
    this.want ??= this.face;
    if (this.threat) { this.fight(dt, team); this.lowWant = this.reloadT > 0 ? 1 : 0; }
    else { this.look = damp(this.look, 0, 6, dt); team.direct(this, dt); }
    this.walk(dt, team);
    this.face += clamp(angDiff(this.face, this.want), -7 * dt, 7 * dt);
    this.flashlight = team.lights;
    this.sync();
  }
};

class Team {
  constructor(game, mates) {
    this.game = game; this.mates = mates; this.order = 'follow'; this.anchor = null;
    this.trail = []; this.still = 0; this.shoutCd = 0; this.contact = null; this.seen = new Map(); this.seeT = 0; this.banged = new Set(); this.lights = false;
    this.pace = game.dynamic ? 3.6 : game.unit === 'fsb' ? 2.7 : 1.8; // the FSB storm, SWAT clears
    this.top = game.dynamic ? 6.4 : 3.6; // they keep up when you run
  }
  get up() { return this.mates.filter((m) => m.alive); }
  leader() { const L = this.game.local; return L.alive ? L.pos : this.up[0]?.pos; }
  officers() { return this.game.targets(); }
  *others(me) {
    const L = this.game.local;
    if (L.alive) yield { x: L.pos.x, z: L.pos.z, lead: true };
    for (const m of this.mates) if (m !== me && m.alive) yield m.pos;
  }
  give(order, quiet) {
    const g = this.game, L = g.local;
    if (order === 'move') {
      const e = L.eyePos(), cp = Math.cos(L.pitch), d = { x: fwdX(L.yaw) * cp, y: Math.sin(L.pitch), z: fwdZ(L.yaw) * cp }, h = g.map.castRay(e, d, 25), t = Math.max(0.5, (h ? h.t : 12) - 0.45);
      const p = { x: e.x + d.x * t, z: e.z + d.z * t }; g.map.collide(p, 0.26);
      if (!g.map.findPath(L.pos.x, L.pos.z, p.x, p.z)) { g.hud.toast("Team: can't get there", 'warn'); return; }
      this.anchor = p;
    }
    this.order = order;
    for (const m of this.mates) { m.spot = null; m.halt(); m.pathT = 0; if (order === 'hold') m.spot = { x: m.pos.x, z: m.pos.z, yaw: m.face }; }
    if (!quiet) g.hud.toast(ORDERS[order].say, 'good');
  }
  // One voice at a time.
  shout(m, b) {
    if (this.shoutCd > 0 || dist(m.pos, b.pos) > 13) return false;
    this.shoutCd = 4.5;
    audio.voice(b.state === 'holding' ? 'police_hostage' : 'police', 'm', { x: m.x, y: 1.6, z: m.z }, { who: 'p' + m.id });
    this.game.applyYell(m.id, { x: m.pos.x, z: m.pos.z }, m.yaw);
    return true;
  }

  update(dt) {
    const g = this.game, L = g.local, I = g.input;
    this.shoutCd -= dt;
    if (this.contact && (this.contact.t -= dt) <= 0) this.contact = null;
    if (L.alive) {
      for (const [k, o] of Object.entries(ORDERS)) if (I.hit(o.key)) this.give(k);
      const last = this.trail[this.trail.length - 1];
      if (!last || dist(last, L.pos) > 0.2) { this.trail.push({ x: L.pos.x, z: L.pos.z }); if (this.trail.length > 90) this.trail.shift(); }
      this.still = L.speed > 0.4 ? 0 : this.still + dt;
      this.lights = L.flashlight;
    } else if (this.order !== 'search') { this.give('search', true); if (this.up.length) g.hud.toast('Your team is carrying on without you', 'warn'); }
    this.lookAround(dt);
    this.shareJobs(dt);
    for (const m of this.mates) m.think(dt, this);
  }

  // What the team has laid eyes on, area by area.
  lookAround(dt) {
    if ((this.seeT -= dt) > 0) return;
    this.seeT = 0.2;
    const map = this.game.map, eyes = this.up.map((m) => ({ e: m.eyeAt(), yaw: m.face }));
    if (this.game.local.alive) eyes.push({ e: this.game.local.eyePos(), yaw: this.game.local.yaw });
    for (const a of map.areas) {
      let s = this.seen.get(a.id); if (!s) this.seen.set(a.id, (s = new Set()));
      if (s.size >= a.samples.length) continue;
      a.samples.forEach((p, i) => {
        if (s.has(i)) return;
        for (const { e, yaw } of eyes) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < 9 && (d < 1 || Math.abs(angDiff(yaw, yawTo(p.x - e.x, p.z - e.z))) < 1.1) && map.los(e, p)) { s.add(i); return; } }
      });
    }
  }

  // Cuffing and cutting loose: the nearest free officer takes it, if it's safe and close enough to the order.
  shareJobs(dt) {
    const g = this.game, L = g.local;
    for (const m of this.mates) if (m.job && (!m.alive || !['surrender', 'comply', 'cower', 'captive'].includes(m.job.state))) { m.job.mate = null; m.job = null; }
    for (const b of g.bots) {
      if (b.skip > 0) { b.skip -= dt; continue; }
      if (b.mate || !['surrender', 'comply', 'cower', 'captive'].includes(b.state)) continue;
      if (b.state === 'captive' && g.bots.some((c) => c.holds === b.id && c.state === 'holding')) continue;
      if (L.alive && dist(L.pos, b.pos) < 1.7) continue; // the leader has him
      const reach = this.order === 'search' ? 12 : this.order === 'hold' ? 4 : 7;
      const m = this.up.filter((q) => !q.job && !q.threat && dist(q.pos, b.pos) < reach && g.map.los(q.eyeAt(), { x: b.pos.x, y: 1, z: b.pos.z })).sort((p, q) => dist(p.pos, b.pos) - dist(q.pos, b.pos))[0];
      if (m) { m.job = b; b.mate = m; m.jobT = 0; m.spot = null; }
    }
  }
  doJob(m, dt) {
    const b = m.job, g = this.game, d = dist(m.pos, b.pos);
    if (d > 1.15) {
      const map = g.map;
      if (m.jobFor !== b) { // the closest floor within arm's reach of them that there's a way to
        m.jobFor = b; m.jobAway = 0; m.jobSpot = null;
        const near = [];
        for (let k = 0; k < 16; k++) for (const r of [0.65, 0.95]) { const x = b.pos.x + Math.cos(k * 0.3927) * r, z = b.pos.z + Math.sin(k * 0.3927) * r; if (map.walkableAt(x, z)) near.push({ x, z }); }
        near.sort((p, q) => dist(p, m.pos) - dist(q, m.pos));
        for (const p of near.slice(0, 1).concat(near.slice(1).filter((_, i) => i % 4 === 3))) if (map.findPath(m.pos.x, m.pos.z, p.x, p.z)) { m.jobSpot = p; break; }
      }
      const q = m.jobSpot || b.pos;
      m.goTo(q.x, q.z, g.dynamic ? 3 : 2.1);
      if ((m.jobAway = (m.jobAway || 0) + dt) > (m.jobSpot ? 14 : 1)) { m.jobAway = 0; m.jobFor = null; m.job = null; b.mate = null; b.skip = 6; } // can't reach: someone else's turn
      return;
    }
    m.halt(); m.jobAway = 0; m.want = yawTo(b.pos.x - m.pos.x, b.pos.z - m.pos.z); m.lowWant = 1; m.jobT += dt;
    if (m.jobT < 2.4) return;
    m.jobFor = null;
    b.mate = null; m.job = null;
    b.restrain(g, m.id);
    audio.voice('police_secure', 'm', { x: m.x, y: 1.3, z: m.z }, { who: 'p' + m.id });
  }

  // Where an officer with nobody to shoot at should be.
  direct(m, dt) {
    if (m.job) return this.doJob(m, dt);
    if (m.waitT > 0) { m.halt(); return; } // a flashbang is in the air: eyes down, wait for it
    const g = this.game, k = this.up.indexOf(m);
    if (this.order === 'hold') return this.cover(m, m.spot);
    if (this.order === 'move') {
      if (k === 0 && this.bang(m, g.map.areaAtWorld(this.anchor.x, this.anchor.z))) return;
      return this.spread(m, this.anchor, k);
    }
    if (this.order === 'search') return this.search(m, k);
    // Stack on the leader; once they stop inside a room, own a corner of it.
    const L = g.local, a = g.map.areaById(g.map.areaAtWorld(L.pos.x, L.pos.z));
    // At speed they peel off behind you as you step in, each to their own corner.
    if ((this.still > 1.1 || (g.dynamic && L.speed < 3.6)) && a && a.kind === 'room') return this.spread(m, L.pos, k, true);
    m.spot = null;
    this.file(m, k, this.trail, L.pos, L.speed, L.yaw);
  }
  // In file along the way the leader actually walked.
  file(m, k, trail, lead, speed, yaw) {
    let need = 1.05 + k * 0.95, p = lead, q = null;
    for (let i = trail.length - 1; i >= 0; i--) { const s = dist(p, trail[i]); if (s >= need) { q = trail[i]; break; } need -= s; p = trail[i]; }
    q ??= trail[0] || lead;
    const d = dist(m.pos, q);
    if (d > 0.4 || (m.path && d > 0.2)) m.goTo(q.x, q.z, d > 3 ? this.top : Math.max(1.5, Math.min(this.top, speed * 1.1 + (d - 0.4) * (this.top > 4 ? 1.6 : 0.8))));
    else m.halt();
    if (!m.path || d < 0.8) m.want = this.contact ? yawTo(this.contact.x - m.pos.x, this.contact.z - m.pos.z) : k === 0 ? yaw : k === 1 ? yaw + 0.9 : yaw + 2.6;
  }
  cover(m, s) {
    if (!s) return;
    if (dist(m.pos, s) > 0.35) { m.goTo(s.x, s.z, this.game.dynamic ? 3.8 : 2.2); if (m.path) return; }
    m.halt();
    m.want = this.contact ? yawTo(this.contact.x - m.pos.x, this.contact.z - m.pos.z) : s.yaw + Math.sin(performance.now() / 1900 + m.i * 2) * 0.25;
  }
  // A corner each: away from the others and out of the doorways, looking at a way in.
  spread(m, c, k, loose) {
    if (m.spot && dist(m.spot.c, c) < (loose ? 1.6 : 0.3)) return this.cover(m, m.spot);
    if (m.pathT > 0) return;
    const map = this.game.map, a = map.areaById(map.areaAtWorld(c.x, c.z)), taken = this.mates.filter((o) => o !== m && o.alive).map((o) => o.spot || o.pos), L = this.game.local;
    if (L.alive) taken.push(L.pos);
    let best = null, bs = -Infinity;
    const cells = a ? map.spots(a) : [];
    for (let n = 0; n < 60 && cells.length; n++) {
      const [x, z] = cells[Math.floor(Math.random() * cells.length)], q = { x, z }, d = dist(q, c);
      if (d > 4.5 || !map.los({ x, y: 1.4, z }, { x: c.x, y: 1.4, z: c.z })) continue;
      const near = Math.min(3, ...taken.map((o) => dist(o, q))), door = Math.min(2, ...a.entries.map((e) => Math.hypot(e.entry.cx + 0.5 - x, e.entry.cy + 0.5 - z)));
      const s = near * 1.3 + door - d * 0.15 - dist(q, m.pos) * 0.1 - (near < 0.8 ? 5 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    best ??= { x: m.pos.x, z: m.pos.z };
    const e = a && a.entries.length ? a.entries[k % a.entries.length].entry : null;
    m.spot = { ...best, c: { x: c.x, z: c.z }, yaw: e ? yawTo(e.cx + 0.5 - best.x, e.cy + 0.5 - best.z) : yawTo(best.x - c.x, best.z - c.z) };
    this.cover(m, m.spot);
  }
  // A room nobody has looked into yet gets a flashbang through the door before anyone goes in.
  bang(m, id) {
    const g = this.game, a = g.map.areaById(id), eye = m.eyeAt();
    if (!a || a.kind !== 'room' || this.banged.has(id) || !m.bangs || g.map.areaAtWorld(m.pos.x, m.pos.z) === id || (this.seen.get(id)?.size || 0) > a.samples.length * 0.35) return false;
    if (Math.min(...a.entries.map((e) => Math.hypot(e.entry.cx + 0.5 - m.pos.x, e.entry.cy + 0.5 - m.pos.z))) > 3) return false;
    const ours = this.officers();
    const p = a.samples.filter((s) => { const d = Math.hypot(s.x - eye.x, s.z - eye.z); return d > 2.4 && d < 6.5 && g.map.los(eye, s) && ours.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > 2.2); }).sort((q, r) => Math.hypot(r.x - eye.x, r.z - eye.z) - Math.hypot(q.x - eye.x, q.z - eye.z))[0];
    if (!p) return false;
    this.banged.add(id); m.bangs--;
    const t = 0.55, o = { x: eye.x, y: eye.y - 0.1, z: eye.z };
    g.throwFlashbang(o, { x: (p.x - o.x) / t, y: (0.5 - o.y) / t + 4.9 * t, z: (p.z - o.z) / t }, m.id, false);
    g.hud.toast(`${m.name}: flashbang out!`, 'warn');
    for (const o2 of this.up) if (!o2.threat) { o2.waitT = 1.65; o2.want = yawTo(m.pos.x - p.x, m.pos.z - p.z) + 0.6; } // look away
    return true;
  }
  // On their own: the first officer goes for the nearest floor nobody has looked at, the rest stay on their heels.
  search(m, k) {
    const map = this.game.map, lead = this.up.find((o) => !o.job && !o.threat) || this.up[0];
    if (m !== lead) {
      this.pt ??= []; const last = this.pt[this.pt.length - 1];
      if (!last || dist(last, lead.pos) > 0.2) { this.pt.push({ ...lead.pos }); if (this.pt.length > 60) this.pt.shift(); }
      if (this.ptLead !== lead) { this.ptLead = lead; this.pt = [{ ...lead.pos }]; }
      return this.file(m, Math.max(0, this.up.filter((o) => o !== lead).indexOf(m)), this.pt, lead.pos, lead.v, lead.face);
    }
    const open = (a) => (this.seen.get(a.id)?.size || 0) < a.samples.length * 0.88;
    if (this.look2 && this.bang(m, this.look2.a)) return;
    if (m.goal && m.path && this.look2 && !this.seen.get(this.look2.a)?.has(this.look2.i)) return;
    if (m.pathT > 0) return;
    const here = map.areaAtWorld(m.pos.x, m.pos.z), todo = map.areas.filter((a) => a.samples.length && a.cells.length && open(a) && (a.kind !== 'yard' || this.pass));
    if (!todo.length) { for (const q of this.seen.values()) q.clear(); this.pass = (this.pass || 0) + 1; return; } // second look, garden included
    let best = null, bd = Infinity;
    for (const a of todo) { const s = this.seen.get(a.id); a.samples.forEach((p, i) => { if (s?.has(i)) return; const d = Math.hypot(p.x - m.pos.x, p.z - m.pos.z) + (a.id === here ? 0 : 4) + (a.kind === 'yard' ? 6 : 0); if (d < bd) { bd = d; best = { a: a.id, i, p }; } }); }
    this.look2 = best;
    const q = { x: best.p.x, z: best.p.z }; map.collide(q, 0.26);
    if (!m.goTo(q.x, q.z, this.pace) || dist(m.pos, q) < 0.4) { m.want = yawTo(best.p.x - m.pos.x, best.p.z - m.pos.z); if ((this.stall = (this.stall || 0) + 1) > 3) { this.stall = 0; this.seen.get(best.a)?.add(best.i); } }
  }
}
return { CALLSIGNS, ORDERS, makeMateClass, Team };
})();
