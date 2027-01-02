CQB.ui = (() => {
const { esc } = CQB.util;
// HUD, screens, loadout, blueprint and debrief rendering.
const { magFeel, WEAPONS, ARMOR, HELMETS, SHIELDS, EARS, KIT_PRESETS, kitWeight, kitSpeed, sanitizeKit } = CQB.weapons;

const $ = (id) => document.getElementById(id);

class Hud {
  constructor() {
    this.el = $('hud');
    this.toasts = $('toasts');
    this.coachEl = $('coach');
    this.coachT = 0;
    this.promptEl = $('prompt');
    this.progEl = $('progress');
    this.dmgEl = $('damage');
    this.flashEl = $('flashfx');
    this.flashV = 0; this.flashDur = 1;
    this.dmgV = 0;
    this.coachSeen = new Map();
    this.parts = {};
    for (const k of ['head', 'thorax', 'abdomen', 'armL', 'armR', 'legL', 'legR']) this.parts[k] = $('bp-' + k);
    this.camId = 'X60A' + String(Math.floor(1000 + Math.random() * 8999));
  }
  show(v) { this.el.classList.toggle('hidden', !v); if (v) this.splits([], 0); }
  toast(msg, type = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + type;
    d.textContent = msg;
    this.toasts.prepend(d);
    setTimeout(() => d.classList.add('fade'), 3200);
    setTimeout(() => d.remove(), 4000);
    while (this.toasts.children.length > 5) this.toasts.lastChild.remove();
  }
  coach(key, title, text, cooldown = 25) {
    const now = performance.now() / 1000;
    if ((this.coachSeen.get(key) ?? -1e9) + cooldown > now) return;
    this.coachSeen.set(key, now);
    this.coachEl.innerHTML = `<b>${title}</b><span>${text}</span>`;
    this.coachEl.classList.add('on');
    this.coachT = 7;
  }
  // Room-by-room times during a run.
  splits(list, total) {
    this.splitEl ??= $('splits');
    this.splitEl.innerHTML = list.length ? `<b>${list.length} / ${total} CLEAR</b>` + list.slice(-6).map((s, i, a) => `<div class="${i === a.length - 1 ? 'new' : ''}">${esc(s.name)}<i>${s.by === 'you' ? s.t.toFixed(2) : 'TEAM'}</i></div>`).join('') : '';
  }
  prompt(t) { if (this.promptEl.textContent !== t) this.promptEl.textContent = t; }
  progress(v) {
    this.progEl.style.display = v > 0 ? 'block' : 'none';
    this.progEl.firstElementChild.style.width = Math.min(100, v * 100) + '%';
  }
  damage(v) { this.dmgV = Math.min(1, this.dmgV + v); }
  flash(intensity, dur) { this.flashV = Math.max(this.flashV, intensity); this.flashDur = dur; }

  // Who's with you and what they were last told.
  team(t) { this.teamEl ??= $('team'); this.teamEl.classList.toggle('hidden', !t); this.teamKey = ''; }
  teamLine(t) {
    const rows = t.mates.map((m) => [m.name, !m.alive ? 'DOWN' : m.threat ? 'CONTACT' : m.job && m.jobT > 0 ? 'CUFFING' : m.reloadT > 0 ? 'RELOADING' : m.body.hp < 60 ? 'WOUNDED' : 'OK']), key = t.order + rows.join();
    if (key === this.teamKey) return;
    this.teamKey = key;
    this.teamEl.innerHTML = `<b>${{ follow: 'STACKED ON YOU', hold: 'HOLDING', move: 'MOVING UP', search: 'CLEARING' }[t.order]}</b>` + rows.map(([n, c]) => `<div>${esc(n)} <i class="${c === 'DOWN' || c === 'CONTACT' ? 'bad' : c === 'WOUNDED' ? 'warn' : ''}">${esc(c)}</i></div>`).join('') + '<small>3 on me · 4 hold · 5 move up · 6 clear</small>';
  }

  update(dt, g) {
    const p = g.local;
    if (g.team) this.teamLine(g.team);
    if (this.coachT > 0) { this.coachT -= dt; if (this.coachT <= 0) this.coachEl.classList.remove('on'); }
    this.dmgV = Math.max(0, this.dmgV - dt * 0.6);
    const low = p.alive ? Math.max(0, (60 - p.hp) / 60) * 0.5 : 0.7;
    this.dmgEl.style.opacity = Math.max(this.dmgV, low).toFixed(2);
    this.flashV = Math.max(0, this.flashV - dt / this.flashDur);
    this.flashEl.style.opacity = Math.min(1, this.flashV * 1.4).toFixed(2);

    const gun = p.gun;
    const exact = g.settings.exactAmmo;
    $('w-name').textContent = gun.def.name;
    $('w-mode').textContent = gun.mode.toUpperCase();
    const wm = $('w-mag');
    if (p.manual) wm.textContent = p.manualAct ? 'WORKING THE GUN…' : p.jam ? 'STOPPAGE · [J] RACK' : [gun.magOut ? 'NO MAGAZINE' : exact ? `MAG ${gun.mag}` : 'MAG ' + magFeel(gun), gun.locked ? 'LOCKED BACK' : gun.chamber ? 'CHAMBERED' : 'CHAMBER EMPTY'].join(' · ');
    else wm.textContent = p.reloadT > 0 ? 'RELOADING' : p.clearT > 0 ? 'TAP, RACK…' : p.jam ? 'STOPPAGE · [J] TAP, RACK' : exact ? `${gun.mag}+${gun.chamber}` : magFeel(gun) + (gun.chamber ? '' : ' · NO ROUND CHAMBERED');
    wm.className = (p.jam && p.clearT <= 0) || (p.manual && (gun.magOut || gun.locked)) ? 'bad' : p.manual && !gun.chamber ? 'warn' : '';
    $('w-spare').innerHTML = gun.pouch.map((r) => `<i style="height:${Math.max(8, (r / gun.cap) * 100)}%" class="${r === 0 ? 'e' : ''}"></i>`).join('');
    $('w-bang').textContent = '✹'.repeat(p.flashbangs) || '—';
    const cond = !p.alive ? 'DOWN' : p.hp > 75 ? 'OK' : p.hp > 45 ? 'WOUNDED' : 'CRITICAL';
    const ce = $('s-cond');
    ce.textContent = cond;
    ce.className = cond === 'OK' ? '' : cond === 'WOUNDED' ? 'warn' : 'bad';
    // Body diagram: armoured zones outlined, wounded zones red, bleeding ones pulse.
    const b = p.body, A = ARMOR[b.armor], Hm = HELMETS[b.helmet];
    const open = (zone) => b.wounds.some((w) => w.zone === zone && w.rate > 0);
    const hitZone = (zone) => b.wounds.some((w) => w.zone === zone);
    const cls = { head: Hm.level ? 'arm' : '', thorax: (A.plate ? 'arm plate' : A.soft ? 'arm' : '') + (b.ribs ? ' hit' : ''), abdomen: A.soft ? 'arm' : '' };
    for (const [k, el] of Object.entries(this.parts)) {
      if (!el) continue;
      const limb = k in b.limbs;
      const wounded = limb ? b.limbs[k] : hitZone(k);
      const bleeding = limb ? b.wounds.some((w) => w.limb === k && w.rate > 0) : open(k);
      el.setAttribute('class', `${cls[k] || ''}${wounded ? ' hit' : ''}${bleeding ? ' bleed' : ''}`);
    }
    $('s-wind').style.width = Math.round(p.wind * 100) + '%';
    $('s-wind').className = p.wind < 0.22 ? 'bad' : p.wind < 0.5 ? 'warn' : '';
    $('s-breath').style.display = g.dynamic ? 'block' : 'none';
    const hr = $('s-hr');
    hr.textContent = p.alive ? `♥ ${Math.round(p.hr)}` : '♥ —';
    hr.className = p.hr > 170 ? 'bad' : p.hr > 140 ? 'warn' : '';
    const bl = $('s-bleed');
    const bleeding = p.alive && b.bleed > 0.05;
    bl.style.display = bleeding ? 'block' : 'none';
    if (bleeding) bl.innerHTML = `BLEEDING${b.untreated ? (p.aid ? ` · <b>HOLD H</b> ${b.wounds.some((w) => !w.treated && w.limb && w.rate > 0) ? 'TOURNIQUET' : 'DRESSING'} ×${p.aid}` : ' · NO AID LEFT') : ''}`;
    $('s-gear').textContent = [p.lo.shield ? SHIELDS[p.lo.shield].name.split(' ·')[0] : null, p.kit.ears !== 'none' ? 'EAR PRO' : null, A.plate ? 'PLATES ' + (A.plate === 4 ? 'IV' : 'III') : A.soft ? 'SOFT VEST' : 'NO ARMOUR'].filter(Boolean).join(' · ').toUpperCase();
    $('s-stance').textContent = (p.crouchTarget ? 'CROUCHED' : 'STANDING') + (Math.abs(p.lean) > 0.3 ? (p.lean > 0 ? ' · LEAN R' : ' · LEAN L') : '');
    // Good Boy: which foot goes next, and how dry your eyes are.
    if (p.manual) $('s-stance').textContent += ` · NEXT FOOT ${p.stumbleT > 0 ? '—' : p.lastLeg === 'L' ? 'E' : p.lastLeg === 'R' ? 'Q' : 'Q/E'} · EYES ${Math.round((1 - p.dry) * 100)}%`;
    const lights = [p.flashlight ? 'WEAPON LIGHT' : null, p.shieldLight === 1 ? 'SHIELD LIGHT' : p.shieldLight === 2 ? 'STROBE' : null].filter(Boolean);
    $('s-light').textContent = lights.length ? lights.join(' · ') : 'LIGHT OFF';
    $('s-light').className = lights.length ? 'on' : '';
    if (p.lo.shield && p.shieldAside) $('s-stance').textContent += ' · SHIELD ASIDE';
    $('crosshair').style.display = g.settings.crosshair && p.ads < 0.5 && p.alive && !p.eyesShut ? 'block' : 'none';
    // Compass
    let hdg = ((-p.yaw * 180) / Math.PI) % 360;
    if (hdg < 0) hdg += 360;
    const dirs = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    let html = '';
    for (let a = -60; a <= 60; a += 15) {
      const h = Math.round((hdg + a) / 15) * 15;
      const hh = ((h % 360) + 360) % 360;
      const x = 50 + ((h - hdg) / 120) * 100;
      html += `<span style="left:${x}%" class="${dirs[hh] ? 'm' : ''}">${dirs[hh] ?? '·'}</span>`;
    }
    $('compass').innerHTML = html + `<em>${Math.round(hdg).toString().padStart(3, '0')}</em>`;
    $('area').textContent = g.currentAreaName();
    $('timer').textContent = g.timerText();
    // Body-worn camera burn-in: wall-clock timestamp and unit serial.
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    $('cam-time').textContent = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} T${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
    $('cam-id').textContent = `BWC4 ${this.camId}`;
  }
}

// Loadout editor in the briefing. Calls onChange(kit) with a sanitised kit on every edit.
function setupLoadout(root, kit, onChange) {
  const opt = (pairs, v) => pairs.map(([k, label]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${label}</option>`).join('');
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, a + i]);
  const draw = () => {
    root.innerHTML = `
      <div class="kit-presets">${Object.keys(KIT_PRESETS).map((k) => `<button data-preset="${k}">${k.replace('+', ' + ')}</button>`).join('')}</div>
      <label>Primary<select data-k="primary">${opt([['m4', 'M4A1 carbine'], ['pistol', 'Glock 17 only']], kit.primary)}</select></label>
      <label>Shield<select data-k="shield">${opt([['none', 'None'], ...Object.entries(SHIELDS).map(([k, s]) => [k, s.name])], kit.shield)}</select></label>
      <label class="${kit.primary !== 'm4' ? 'off' : ''}">Rifle mags<span><select data-k="m4Mag">${opt(WEAPONS.m4.mags.map((m) => [m, m + '-rd']), kit.m4Mag)}</select>×<select data-k="m4Mags">${opt(range(0, 8), kit.m4Mags)}</select></span></label>
      <label>Pistol mags<span><select data-k="glockMag">${opt(WEAPONS.glock.mags.map((m) => [m, m + '-rd']), kit.glockMag)}</select>×<select data-k="glockMags">${opt(range(0, 6), kit.glockMags)}</select></span></label>
      <label>Body armour<select data-k="armor">${opt(Object.entries(ARMOR).map(([k, a]) => [k, a.name]), kit.armor)}</select></label>
      <label>Helmet<select data-k="helmet">${opt(Object.entries(HELMETS).map(([k, a]) => [k, a.name]), kit.helmet)}</select></label>
      <label>Hearing<select data-k="ears">${opt(Object.entries(EARS).map(([k, a]) => [k, a.name]), kit.ears)}</select></label>
      <label>Flashbangs<select data-k="flash">${opt(range(0, 4), kit.flash)}</select></label>
      <label>Tourniquets<select data-k="aid">${opt(range(0, 4), kit.aid)}</select></label>
      <div class="kit-sum"><span>${kitWeight(kit).toFixed(1)} kg</span><span>speed ${Math.round(kitSpeed(kit) * 100)}%</span><i style="width:${Math.min(100, (kitWeight(kit) / 32) * 100)}%"></i></div>`;
  };
  root.addEventListener('change', (e) => {
    const k = e.target.dataset.k;
    if (!k) return;
    kit = sanitizeKit({ ...kit, [k]: e.target.value });
    if (k === 'primary' && kit.primary === 'm4' && !kit.m4Mags) kit.m4Mags = 4; // coming back from a pistol-only kit
    onChange(kit); draw();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    kit = sanitizeKit(KIT_PRESETS[b.dataset.preset]);
    onChange(kit); draw();
  });
  draw();
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === name));
}

function drawBlueprint(canvas, map, opts = {}) {
  const ctx = canvas.getContext('2d');
  const s = Math.floor(Math.min(canvas.width / map.W, canvas.height / map.H));
  const ox = (canvas.width - s * map.W) / 2, oy = (canvas.height - s * map.H) / 2;
  ctx.fillStyle = '#081720';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(120,170,220,0.08)';
  for (let x = 0; x <= map.W; x++) { ctx.beginPath(); ctx.moveTo(ox + x * s, oy); ctx.lineTo(ox + x * s, oy + map.H * s); ctx.stroke(); }
  for (let y = 0; y <= map.H; y++) { ctx.beginPath(); ctx.moveTo(ox, oy + y * s); ctx.lineTo(ox + map.W * s, oy + y * s); ctx.stroke(); }
  for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
    const c = map.g[y][x];
    const px = ox + x * s, py = oy + y * s;
    if (c === '#') {
      const interior = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => { const n = map.cell(x + dx, y + dy); return n !== '#' && map.inB(x + dx, y + dy); });
      if (interior) { ctx.fillStyle = '#c1d4d9'; ctx.fillRect(px, py, s, s); }
    } else if (c === ',') {
      ctx.fillStyle = 'rgba(120,200,140,0.10)'; ctx.fillRect(px, py, s, s);
    } else if (c === 'T') {
      ctx.strokeStyle = 'rgba(217,236,255,0.6)'; ctx.strokeRect(px + 2, py + 2, s - 4, s - 4);
    } else if (c === 'D') {
      const d = map.doorAtCell(x, y);
      ctx.strokeStyle = '#ff8a42'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (d.ns) { ctx.moveTo(px, py + s / 2); ctx.lineTo(px + s, py + s / 2); } else { ctx.moveTo(px + s / 2, py); ctx.lineTo(px + s / 2, py + s); }
      ctx.stroke(); ctx.lineWidth = 1;
    }
  }
  ctx.font = `600 ${Math.max(10, s * 0.55)}px Consolas, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const ar of map.areas) {
    if (ar.kind === 'yard') continue;
    const cx = ox + ar.center.x * s, cy = oy + ar.center.z * s;
    const label = ar.name.toUpperCase(), ly = cy - (ar.kind === 'room' ? s * 0.4 : 0);
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(8,23,32,0.85)';
    ctx.fillRect(cx - tw / 2 - 4, ly - s * 0.4, tw + 8, s * 0.8);
    ctx.fillStyle = 'rgba(217,236,255,0.9)';
    ctx.fillText(label, cx, ly);
    if (ar.kind === 'room') {
      ctx.fillStyle = ar.lit ? 'rgba(255,207,90,0.85)' : 'rgba(140,160,190,0.85)';
      ctx.font = `${Math.max(9, s * 0.42)}px Consolas, monospace`;
      ctx.fillText((ar.types.join(' / ') || '') + (ar.lit ? '' : ' · DARK'), cx, cy + s * 0.45);
      ctx.font = `600 ${Math.max(10, s * 0.55)}px Consolas, monospace`;
    }
  }
  ctx.fillStyle = '#7fe0a0';
  if (map.alder) {
    ctx.fillText('▲ FRONT DOOR', ox + 14.5 * s, oy + 23 * s);
    ctx.fillText('▲ GARAGE DOOR', ox + 37.5 * s, oy + 23 * s);
    ctx.fillText('ATTACKER STAGING', ox + 25 * s, oy + 25 * s);
  } else { const [x, y] = map.spawns.attack[0]; ctx.fillText('● YOU START HERE', ox + (x + 0.5) * s, oy + (y + 0.5) * s); }
  ctx.fillStyle = 'rgba(217,236,255,0.6)';
  ctx.fillText('N ↑', ox + map.W * s - s * 1.5, oy + s * 0.5);
  if (opts.dots) for (const d of opts.dots) {
    ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(ox + d.x * s, oy + d.z * s, s * 0.3, 0, 7); ctx.fill();
  }
}

function renderDebrief(el, data) {
  const pct = (v) => Math.round(v * 100) + '%';
  const rows = data.entries.map((e) => `
    <tr><td>${esc(e.room)}</td><td>${esc(e.types)}</td><td class="${e.seen >= 0.6 ? 'good' : e.seen >= 0.3 ? 'warn' : 'bad'}">${pct(e.seen)}</td>
    <td class="${e.funnel <= 1 ? 'good' : e.funnel <= 2 ? 'warn' : 'bad'}">${e.funnel.toFixed(1)}s</td><td>${esc(e.verdict)}</td></tr>`).join('');
  el.innerHTML = `
    <div class="db-head">
      <div><h2>${esc(data.title)}</h2><p>${esc(data.subtitle)}</p></div>
      ${data.grade ? `<div class="grade g-${data.grade}">${data.grade}<small>${esc(data.mark)}</small></div>` : ''}
    </div>
    <div class="db-grid">
      <section><h3>Outcome</h3><table>${data.outcome.map(([k, v, c]) => `<tr><td>${esc(k)}</td><td class="${esc(c || '')}">${esc(v)}</td></tr>`).join('')}</table></section>
      <section><h3>Your shooting</h3><table>${data.shooting.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table></section>
    </div>
    ${data.splits ? `<section><h3>Splits</h3><div class="split-bars">${data.splits.map((x) => `<div><span>${esc(x.name)}</span><i style="width:${Math.min(100, (x.t / Math.max(6, ...data.splits.map((q) => q.t))) * 100)}%" class="${x.t < 3 ? 'good' : x.t < 6 ? 'warn' : 'bad'}"></i><b>${x.by === 'you' ? x.t.toFixed(2) + ' s' : 'team'}</b></div>`).join('') || '<p class="muted">No rooms cleared.</p>'}</div></section>` : ''}
    <section><h3>Room entries: how you went through the door</h3>
      ${rows ? `<table class="rooms"><tr><th>Room</th><th>Type</th><th>Seen before entry</th><th>Time in doorway</th><th>Assessment</th></tr>${rows}</table>` : '<p class="muted">You did not enter any rooms.</p>'}
    </section>
    <section><h3>Instructor notes</h3><ul class="advice">${data.advice.map((a) => `<li>${a}</li>`).join('')}</ul></section>`;
}
return { Hud, setupLoadout, showScreen, drawBlueprint, renderDebrief };
})();
