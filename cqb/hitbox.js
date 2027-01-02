CQB.hitbox = (() => {
// Character hit volumes shared by players, remote players and bots.
// A character is {x, z, yaw, crouch (0..1), lean (-1..1), shield?: key of a carried shield, shieldSide?: held aside}.
const { lerp, rightX, rightZ, fwdX, fwdZ } = CQB.util;
const { SHIELDS } = CQB.weapons;

function hitboxFor(ch) {
  const c = ch.crouch || 0, l = ch.lean || 0, yaw = ch.yaw || 0;
  const rx = rightX(yaw), rz = rightZ(yaw);
  const torsoY0 = lerp(0.95, 0.55, c), torsoY1 = lerp(1.5, 1.0, c);
  const hb = {
    x: ch.x, z: ch.z, yaw,
    head: { x: ch.x + rx * l * 0.35, y: lerp(1.62, 1.03, c), z: ch.z + rz * l * 0.35, r: 0.13 },
    torso: { x: ch.x + rx * l * 0.15, z: ch.z + rz * l * 0.15, r: 0.22, y0: torsoY0, y1: torsoY1 },
    legs: { x: ch.x, z: ch.z, r: 0.17, y0: 0, y1: torsoY0 },
  };
  if (ch.shield && SHIELDS[ch.shield]) {
    const s = SHIELDS[ch.shield], fx = fwdX(yaw), fz = fwdZ(yaw);
    if (ch.shieldSide) {
      // Swung aside onto the left arm: it guards the left flank instead of the front.
      const y0 = lerp(0.5, 0.1, c);
      hb.shield = { x: ch.x - rx * 0.36 + fx * 0.05, z: ch.z - rz * 0.36 + fz * 0.05, nx: -rx, nz: -rz, rx: fx, rz: fz, w: s.w, y0, y1: y0 + s.h, key: ch.shield };
    } else {
      // Held a forearm's length out, slightly left of centre; it drops with the body when crouching.
      const y0 = lerp(0.62, 0.1, c);
      hb.shield = { x: ch.x + fx * 0.42 - rx * 0.06, z: ch.z + fz * 0.42 - rz * 0.06, nx: fx, nz: fz, rx, rz, w: s.w, y0, y1: y0 + s.h, key: ch.shield };
    }
  }
  return hb;
}

function raySphere(o, d, s) {
  const ox = o.x - s.x, oy = o.y - s.y, oz = o.z - s.z;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - s.r * s.r;
  const h = b * b - c;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t >= 0 ? t : null;
}

// Vertical cylinder, side surface only (caps are covered by neighbouring volumes).
function rayCyl(o, d, cy) {
  const ox = o.x - cy.x, oz = o.z - cy.z;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-9) return null;
  const b = ox * d.x + oz * d.z;
  const c = ox * ox + oz * oz - cy.r * cy.r;
  const h = b * b - a * c;
  if (h < 0) return null;
  const sq = Math.sqrt(h);
  for (const t of [(-b - sq) / a, (-b + sq) / a]) {
    if (t < 0) continue;
    const y = o.y + d.y * t;
    if (y >= cy.y0 && y <= cy.y1) return t;
  }
  return null;
}

// Vertical rectangle facing (nx, nz).
function rayShield(o, d, s) {
  const den = d.x * s.nx + d.z * s.nz;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((s.x - o.x) * s.nx + (s.z - o.z) * s.nz) / den;
  if (t < 0) return null;
  const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
  const u = (px - s.x) * s.rx + (pz - s.z) * s.rz;
  return Math.abs(u) <= s.w / 2 && py >= s.y0 && py <= s.y1 ? t : null;
}

// Returns {t, zone: 'shield'|'head'|'thorax'|'abdomen'|'arm'|'leg', side (+1 right), face, facing} or null.
function rayVsHitbox(o, d, maxT, hb, ignoreShield = false) {
  let best = null;
  const th = raySphere(o, d, hb.head);
  if (th !== null && th < maxT) best = { t: th, part: 'head' };
  const tt = rayCyl(o, d, hb.torso);
  if (tt !== null && tt < maxT && (!best || tt < best.t)) best = { t: tt, part: 'torso' };
  const tl = rayCyl(o, d, hb.legs);
  if (tl !== null && tl < maxT && (!best || tl < best.t)) best = { t: tl, part: 'legs' };
  if (hb.shield && !ignoreShield) {
    const ts = rayShield(o, d, hb.shield);
    if (ts !== null && ts < maxT && (!best || ts < best.t)) return { t: ts, zone: 'shield', shield: hb.shield.key };
  }
  if (!best) return null;
  const px = o.x + d.x * best.t, py = o.y + d.y * best.t, pz = o.z + d.z * best.t;
  const rx = rightX(hb.yaw), rz = rightZ(hb.yaw);
  const along = -(d.x * fwdX(hb.yaw) + d.z * fwdZ(hb.yaw)); // > 0: the round comes from in front
  const facing = along > 0.45 ? 'front' : along < -0.45 ? 'back' : 'side';
  let zone, side = 1, face = false;
  if (best.part === 'head') {
    zone = 'head';
    face = facing === 'front' && py < hb.head.y + 0.01;
  } else if (best.part === 'torso') {
    const lat = (px - hb.torso.x) * rx + (pz - hb.torso.z) * rz;
    side = lat >= 0 ? 1 : -1;
    if (Math.abs(lat) > 0.15) zone = 'arm';
    else zone = py > lerp(hb.torso.y0, hb.torso.y1, 0.42) ? 'thorax' : 'abdomen';
  } else {
    zone = 'leg';
    side = (px - hb.legs.x) * rx + (pz - hb.legs.z) * rz >= 0 ? 1 : -1;
  }
  return { t: best.t, zone, side, face, facing };
}

// Points an observer can try to see on a character (for perception checks).
function visPoints(ch) {
  const hb = hitboxFor(ch);
  return [
    { x: hb.head.x, y: hb.head.y, z: hb.head.z },
    { x: hb.torso.x, y: (hb.torso.y0 + hb.torso.y1) / 2, z: hb.torso.z },
    { x: ch.x, y: hb.torso.y0 * 0.5, z: ch.z },
  ];
}
return { hitboxFor, rayVsHitbox, visPoints };
})();
