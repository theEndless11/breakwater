CQB.util = (() => {
// Shared math helpers. World convention: y up, cell (cx,cz) spans [cx,cx+1]x[cz,cz+1].
// Yaw 0 looks down -z (three.js camera default).

function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

function angDiff(a, b) {
  const d = (b - a) % (Math.PI * 2);
  if (!Number.isFinite(d)) return 0;
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

const fwdX = (yaw) => -Math.sin(yaw);
const fwdZ = (yaw) => -Math.cos(yaw);
const rightX = (yaw) => Math.cos(yaw);
const rightZ = (yaw) => -Math.sin(yaw);
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

function dirFromAngles(yaw, pitch, out) {
  const cp = Math.cos(pitch);
  out.x = -Math.sin(yaw) * cp;
  out.y = Math.sin(pitch);
  out.z = -Math.cos(yaw) * cp;
  return out;
}

function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Random direction inside a cone of half-angle `spread` (radians) around `dir`.
function jitterDir(dir, spread, rand = Math.random) {
  if (spread <= 0) return { x: dir.x, y: dir.y, z: dir.z };
  // Build an orthonormal basis around dir.
  const ax = Math.abs(dir.y) < 0.99 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  let ux = dir.y * ax.z - dir.z * ax.y, uy = dir.z * ax.x - dir.x * ax.z, uz = dir.x * ax.y - dir.y * ax.x;
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const vx = dir.y * uz - dir.z * uy, vy = dir.z * ux - dir.x * uz, vz = dir.x * uy - dir.y * ux;
  const r = spread * Math.sqrt(rand()), a = rand() * Math.PI * 2;
  const ox = Math.cos(a) * r, oy = Math.sin(a) * r;
  let x = dir.x + ux * ox + vx * oy, y = dir.y + uy * ox + vy * oy, z = dir.z + uz * ox + vz * oy;
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
}

function makeCode(n = 5) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
return { esc, makeRng, clamp, lerp, damp, angDiff, fwdX, fwdZ, rightX, rightZ, yawTo, dirFromAngles, pick, shuffle, jitterDir, makeCode };
})();
