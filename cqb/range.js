CQB.range = (() => {
// Live-fire range: paper, steel, poppers, a timed plate rack and a moving target, with a shot timer.
// Works in any map: pass a list of placements. Targets face +z in their own frame.
const { damp } = CQB.util;
const audio = CQB.audio;

// Alder Lane's yard, shooting west from the car end.
const E = Math.PI / 2;
const YARD_RANGE = {
  spawn: { x: 42.5, z: 24, yaw: E },
  items: [
    { kind: 'paper', x: 36.5, z: 22.9, yaw: E }, { kind: 'paper', x: 33, z: 25.1, yaw: E },
    { kind: 'gong', x: 30, z: 23, yaw: E, r: 0.15, h: 1.55, pts: 5 }, { kind: 'gong', x: 28.5, z: 25, yaw: E, r: 0.13, h: 1.55, pts: 5, rect: true },
    { kind: 'popper', x: 31.5, z: 24.4, yaw: E, pts: 10 }, { kind: 'popper', x: 26, z: 22.8, yaw: E, pts: 10 },
    { kind: 'mover', x: 24, z: 24, yaw: E, span: 2.6 },
    { kind: 'rack', x: 20.5, z: 24, yaw: E },
    { kind: 'gong', x: 12, z: 24, yaw: E, r: 0.1, h: 1.5, pts: 8 },
  ],
};

const steel = new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.5, metalness: 0.75 });
const wood = new THREE.MeshStandardMaterial({ color: 0x8a6b45, roughness: 0.9 });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData.g = g;
  return t;
}
const paint = (g, w, h, base) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 2); }
};
// Lead splash: bare grey crater with a starburst.
const splash = (g, u, v, s) => {
  const x = u * s, y = (1 - v) * s;
  g.fillStyle = 'rgba(70,72,76,.95)'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
  g.strokeStyle = 'rgba(95,98,104,.7)'; g.lineWidth = 1.6;
  for (let i = 0; i < 13; i++) { const a = Math.random() * 6.28, r = 12 + Math.random() * 14; g.beginPath(); g.moveTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
};
const drawPaper = (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const c = 50;
  g.fillStyle = '#b08d66';
  g.beginPath(); g.moveTo(c, 0); g.lineTo(w - c, 0); g.lineTo(w, c); g.lineTo(w, h); g.lineTo(0, h); g.lineTo(0, c); g.closePath(); g.fill();
  g.save(); g.clip();
  for (let x = 0; x < w; x += 3.2) { g.fillStyle = `rgba(80,55,30,${0.035 + 0.02 * Math.sin(x * 0.9)})`; g.fillRect(x, 0, 1.4, h); }
  for (let i = 0; i < 26; i++) { // pasters over old holes
    g.save(); g.translate(w * (0.15 + Math.random() * 0.7), h * (0.12 + Math.random() * 0.7)); g.rotate(Math.random() - 0.5);
    g.fillStyle = Math.random() < 0.75 ? 'rgba(196,164,118,.95)' : 'rgba(28,26,24,.92)'; g.fillRect(-4, -4, 8, 8); g.restore();
  }
  g.restore();
  g.strokeStyle = 'rgba(70,48,28,.8)'; g.lineWidth = 2;
  g.strokeRect(w * 0.18, h * 0.2, w * 0.64, h * 0.62); g.strokeRect(w * 0.33, h * 0.3, w * 0.34, h * 0.36); g.strokeRect(w * 0.38, 4, w * 0.24, h * 0.14 - 4);
  g.font = 'bold 18px monospace'; g.fillStyle = 'rgba(70,48,28,.7)';
  g.fillText('A', w * 0.47, h * 0.49); g.fillText('C', w * 0.23, h * 0.27); g.fillText('D', w * 0.06, h * 0.9);
};

class Range {
  constructor(game, spec = YARD_RANGE) {
    this.game = game; this.spec = spec;
    this.root = new THREE.Group();
    this.targets = []; this.racks = []; this.movers = [];
    this.score = 0; this.hits = 0; this.shots = 0; this.t = 0;
    this.drill = { st: 'idle', times: [] };
    this.ray = new THREE.Raycaster();
    for (const i of spec.items) this[i.kind](i);
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    game.scene.add(this.root);
  }
  dispose() {
    this.game.scene.remove(this.root);
    for (const t of this.targets) { t.tex.dispose(); t.mesh.material.dispose(); }
    this.root.traverse((o) => o.geometry?.dispose());
  }

  // ---------- Building ----------
  group(i) { const g = new THREE.Group(); g.position.set(i.x, 0, i.z); g.rotation.y = i.yaw; this.root.add(g); return g; }
  box(p, w, h, d, x, y, z, m = steel) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); p.add(b); return b; }
  add(t) { t.mesh.userData.t = t; this.targets.push(t); return t; }
  plateTex(color = '#d9d6cc') { const tex = canvasTex(256, 256, (g, w, h) => paint(g, w, h, color)); tex.userData.base = color; return tex; }

  paper(i) {
    const g = this.group(i), W = 0.46, H = 0.76;
    for (const s of [-1, 1]) this.box(g, 0.035, 1.75, 0.018, s * 0.25, 0.875, 0, wood);
    this.box(g, 0.58, 0.04, 0.4, 0, 0.02, 0, wood);
    const tex = canvasTex(256, 424, drawPaper);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }));
    mesh.position.set(0, 1.73 - H / 2, 0.02);
    g.add(mesh);
    return this.add({ kind: 'paper', mesh, tex, grp: g });
  }
  mover(i) {
    const t = this.paper(i);
    const rail = new THREE.Group(); rail.position.set(i.x, 0, i.z); rail.rotation.y = i.yaw; this.root.add(rail);
    this.box(rail, i.span + 0.6, 0.025, 0.1, 0, 0.0125, 0);
    this.movers.push({ grp: t.grp, i, s: 0.5, dir: 1, pause: 1 });
  }
  gong(i) {
    const g = this.group(i), w = i.r * 2 + 0.35;
    for (const s of [-1, 1]) { this.box(g, 0.04, i.h, 0.04, (s * w) / 2, i.h / 2, 0); this.box(g, 0.06, 0.012, 0.55, (s * w) / 2, 0.006, 0); }
    this.box(g, w + 0.06, 0.05, 0.05, 0, i.h, 0);
    const pivot = new THREE.Group(); pivot.position.set(0, i.h - 0.03, 0.06); g.add(pivot);
    const tex = this.plateTex(), half = i.rect ? i.r * 1.1 : i.r, drop = 0.28 + half;
    const mesh = new THREE.Mesh(i.rect ? new THREE.BoxGeometry(i.r * 1.7, i.r * 2.2, 0.012) : new THREE.CylinderGeometry(i.r, i.r, 0.012, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.3 }));
    if (!i.rect) mesh.rotation.x = Math.PI / 2;
    mesh.position.y = -drop; pivot.add(mesh);
    for (const s of [-1, 1]) this.box(pivot, 0.007, drop - half, 0.007, s * i.r * 0.55, -(drop - half) / 2, 0);
    this.add({ kind: 'steel', mesh, pivot, tex, ang: 0, vel: 0, yawA: 0, yawV: 0, pts: i.pts, size: i.r / 0.15 });
  }
  popper(i) {
    const g = this.group(i);
    this.box(g, 0.36, 0.05, 0.3, 0, 0.025, 0);
    const pivot = new THREE.Group(); pivot.position.set(0, 0.05, 0.04); g.add(pivot);
    const sh = new THREE.Shape();
    sh.moveTo(-0.05, 0); sh.lineTo(0.05, 0); sh.lineTo(0.05, 0.42); sh.absarc(0, 0.62, 0.14, -Math.PI / 2 + 0.36, Math.PI * 1.5 - 0.36, false); sh.lineTo(-0.05, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: false }), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let k = 0; k < p.count; k++) uv.setXY(k, (p.getX(k) + 0.14) / 0.28, p.getY(k) / 0.76);
    const tex = this.plateTex();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.3 }));
    pivot.add(mesh);
    this.add({ kind: 'popper', mesh, pivot, tex, ang: 0, vel: 0, down: false, reset: 0, pts: i.pts, size: 0.8 });
  }
  rack(i) {
    const g = this.group(i), W = 1.5, H = 0.86, rack = { plates: [], active: false, first: 0, resetT: 0 };
    for (const s of [-1, 1]) { this.box(g, 0.05, H, 0.05, (s * W) / 2, H / 2, 0); this.box(g, 0.07, 0.014, 0.6, (s * W) / 2, 0.007, 0); }
    this.box(g, W + 0.05, 0.08, 0.06, 0, H - 0.04, 0);
    for (let k = 0; k < 6; k++) {
      const pivot = new THREE.Group(); pivot.position.set((k - 2.5) * 0.235, H, 0.02); g.add(pivot);
      const tex = this.plateTex('#d8692a');
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.3 }));
      mesh.rotation.x = Math.PI / 2; mesh.position.y = 0.125; pivot.add(mesh);
      this.box(pivot, 0.03, 0.05, 0.012, 0, 0.025, 0);
      rack.plates.push(this.add({ kind: 'plate', mesh, pivot, tex, ang: 0, vel: 0, down: false, pts: 5, size: 0.67, rack }));
    }
    this.racks.push(rack);
  }

  // ---------- Shooting ----------
  shot() { this.shots++; const d = this.drill; if (d.st === 'live') { d.times.push(this.t); d.last = this.t; } }
  // Nearest standing target along the ray, or null.
  trace(o, d, maxT) {
    this.ray.set(new THREE.Vector3(o.x, o.y, o.z), new THREE.Vector3(d.x, d.y, d.z));
    this.ray.far = maxT;
    for (const h of this.ray.intersectObjects(this.targets.map((t) => t.mesh), false)) {
      const t = h.object.userData.t;
      if (t.down) continue;
      if (t.kind === 'paper') { // the cut-off shoulders aren't there
        const x = h.uv.x * 256, y = (1 - h.uv.y) * 424;
        if (Math.min(x, 256 - x) + y < 50) continue;
      }
      return h;
    }
    return null;
  }
  hit(h) {
    const t = h.object.userData.t, g = t.tex.userData.g, G = this.game, p = h.point;
    this.hits++;
    if (t.kind === 'paper') {
      const w = 256, H = 424, x = h.uv.x * w, y = (1 - h.uv.y) * H;
      let pts = 1, zone = 'D zone';
      if (y < H * 0.14 && x > w * 0.38 && x < w * 0.62) { pts = 4; zone = 'Head'; }
      else if (x > w * 0.33 && x < w * 0.67 && y > H * 0.3 && y < H * 0.66) { pts = 5; zone = 'A zone'; }
      else if (x > w * 0.18 && x < w * 0.82 && y > H * 0.2 && y < H * 0.82) { pts = 3; zone = 'C zone'; }
      g.fillStyle = '#1a120b'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
      g.strokeStyle = 'rgba(230,210,180,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.stroke();
      this.score += pts; G.hud.toast(`${zone} +${pts}`, 'good');
      G.addPuff(p, 0xc8a77a, 0.08);
      audio.impact(p, 'door');
    } else {
      splash(g, h.uv.x, h.uv.y, 256);
      this.score += t.pts;
      audio.ding(p, t.size, h.distance);
      G.addSparks(p, h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null);
      if (t.kind === 'popper') { t.vel -= 9; t.down = true; t.reset = 2.5; }
      else if (t.kind === 'plate') { t.vel -= 11; t.down = true; this.plateDown(t.rack); }
      else { t.vel -= 5.5 / t.size; t.yawV += (Math.random() - 0.5) * 3; }
    }
    t.tex.needsUpdate = true;
  }
  plateDown(r) {
    if (!r.active) { r.active = true; r.first = this.t; r.resetT = 10; }
    const n = r.plates.filter((q) => q.down).length;
    if (n === 6) { this.game.hud.toast(`Plate rack 6/6 in ${(this.t - r.first).toFixed(2)} s`, 'good'); r.resetT = 2.5; r.active = false; }
    else this.game.hud.toast(`Plate ${n}/6`);
  }

  // ---------- Per frame ----------
  startDrill() { this.drill = { st: 'wait', at: this.t + 1.5 + Math.random() * 2.5, times: [] }; }
  update(dt) {
    this.t += dt;
    const d = this.drill;
    if (d.st === 'wait' && this.t >= d.at) { d.st = 'live'; d.t0 = d.last = this.t; audio.beep(); }
    if (d.st === 'live' && this.t - d.last > (d.times.length ? 2.2 : 5)) d.st = 'done';
    for (const m of this.movers) {
      if (m.pause > 0) { m.pause -= dt; continue; }
      m.s += (m.dir * dt) / 3.2;
      if (m.s >= 1 || m.s <= 0) { m.s = Math.min(1, Math.max(0, m.s)); m.dir *= -1; m.pause = 0.7; }
      const k = (m.s * m.s * (3 - 2 * m.s) - 0.5) * m.i.span;
      m.grp.position.set(m.i.x + Math.cos(m.i.yaw) * k, 0, m.i.z - Math.sin(m.i.yaw) * k);
    }
    for (const r of this.racks) if (r.resetT > 0 && (r.resetT -= dt) <= 0) {
      if (r.active) this.game.hud.toast(`Plate rack ${r.plates.filter((q) => q.down).length}/6, time ran out`, 'warn');
      r.active = false;
      for (const q of r.plates) q.down = false;
    }
    for (const t of this.targets) {
      if (t.kind === 'paper') continue;
      if (t.kind === 'steel') {
        t.vel += (-14 * Math.sin(t.ang) - 0.9 * t.vel) * dt; t.ang += t.vel * dt;
        t.yawV += (-20 * t.yawA - 1.2 * t.yawV) * dt; t.yawA += t.yawV * dt;
        t.pivot.rotation.set(t.ang, t.yawA, 0);
        continue;
      }
      if (t.down) {
        t.ang = Math.max(-1.48, t.ang + t.vel * dt); t.vel -= 15 * dt;
        if (t.ang <= -1.48) t.vel = t.vel < -2 ? -t.vel * 0.25 : 0;
        if (t.kind === 'popper' && (t.reset -= dt) <= 0) t.down = false;
      } else { t.ang = damp(t.ang, 0, 7, dt); t.vel = 0; }
      t.pivot.rotation.x = t.ang;
    }
  }
  reset() {
    for (const t of this.targets) {
      if (t.kind === 'paper') drawPaper(t.tex.userData.g, 256, 424);
      else { paint(t.tex.userData.g, 256, 256, t.tex.userData.base); t.down = false; }
      t.tex.needsUpdate = true;
    }
    for (const r of this.racks) { r.active = false; r.resetT = 0; }
    this.score = this.hits = this.shots = 0;
    this.drill = { st: 'idle', times: [] };
  }
  text() {
    const d = this.drill, f = (x) => x.toFixed(2);
    if (d.st === 'wait') return 'STANDBY…';
    if (d.st === 'live') return `${f(this.t - d.t0)}s · ${d.times.length} shots`;
    if (d.st === 'done') {
      if (!d.times.length) return 'NO SHOTS · N to retry';
      const sp = d.times.slice(1).map((t, i) => f(t - d.times[i]));
      return `DRAW ${f(d.times[0] - d.t0)}s${sp.length ? ' · SPLITS ' + sp.slice(-6).join(' ') : ''} · TOTAL ${f(d.times[d.times.length - 1] - d.t0)}s`;
    }
    return `HITS ${this.hits}/${this.shots} · ACC ${this.shots ? Math.round((this.hits / this.shots) * 100) : 0}% · SCORE ${this.score}`;
  }
}
return { YARD_RANGE, Range };
})();
