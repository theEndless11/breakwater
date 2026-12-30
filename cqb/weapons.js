CQB.weapons = (() => {
// Weapons, protective gear and loadouts. Each magazine is tracked individually; a tactical reload keeps the partial mag.
const { clamp } = CQB.util;

// Terminal effect of one round per hit zone. `pen` is the armour level it defeats (see stopChance).
// Anything that gets through to the head is fatal; a rifle round through the chest nearly always is.
const CALIBERS = {
  '5.56': { name: '5.56×45mm', pen: 3, dmg: { head: 400, thorax: 140, abdomen: 100, arm: 45, leg: 55 }, blunt: 14, shock: 0.95 },
  '7.62': { name: '7.62×39mm', pen: 3.2, dmg: { head: 400, thorax: 150, abdomen: 110, arm: 50, leg: 60 }, blunt: 16, shock: 1 },
  '.338': { name: '8.6×70mm', pen: 5, dmg: { head: 400, thorax: 260, abdomen: 220, arm: 90, leg: 110 }, blunt: 40, shock: 1 },
  '9mm': { name: '9×19mm', pen: 1, dmg: { head: 400, thorax: 95, abdomen: 70, arm: 32, leg: 38 }, blunt: 6, shock: 0.6 },
  buck: { name: '12ga 00 buck', pen: 1, dmg: { head: 160, thorax: 38, abdomen: 28, arm: 14, leg: 16 }, blunt: 3, shock: 0.3 },
};

const WEAPONS = {
  m4: {
    name: 'M4A1', cal: '5.56', mags: [20, 30, 40], weight: 3.4, rpm: 800, modes: ['semi', 'auto'],
    spreadHip: 0.03, spreadAds: 0.0015, moveSpread: 0.025,
    // Recoil: rise = upward impulse (rad/s), climb = share that stays in your aim until you pull down.
    recoilPitch: 1.05, recoilYaw: 0.38, recover: 3.2, climb: 0.4, kickBack: 0.075, kickRot: 0.1, shake: 0.007,
    reloadTac: 2.3, reloadEmpty: 2.9, adsTime: 0.24, equipTime: 0.65, adsFov: 58,
    hip: [0.15, -0.19, -0.3], ads: [0, 0, -0.2], sound: 'm4',
  },
  glock: {
    name: 'Glock 17', cal: '9mm', mags: [17, 33], weight: 0.9, rpm: 420, modes: ['semi'],
    spreadHip: 0.026, spreadAds: 0.004, moveSpread: 0.02,
    recoilPitch: 1.7, recoilYaw: 0.55, recover: 6.5, climb: 0.3, kickBack: 0.05, kickRot: 0.28, shake: 0.009,
    reloadTac: 1.7, reloadEmpty: 2.1, adsTime: 0.15, equipTime: 0.4, adsFov: 66,
    hip: [0.1, -0.13, -0.38], ads: [0, 0, -0.4], sound: 'glock',
  },
};

const BOT_WEAPONS = {
  pistol: { cal: '9mm', interval: [0.32, 0.6], burst: 1, sound: 'pistol', mag: 15, pellets: 1, spread: 0 },
  rifle: { cal: '7.62', interval: [0.09, 0.11], burst: 3, burstGap: [0.45, 0.8], sound: 'rifle', mag: 30, pellets: 1, spread: 0 },
  shotgun: { cal: 'buck', interval: [0.8, 1.1], burst: 1, sound: 'shotgun', mag: 6, pellets: 8, spread: 0.045 },
};

// Plate carriers put a hard plate over the chest (front and back) and soft IIIA panels around the rest.
const ARMOR = {
  none: { name: 'None', weight: 0, plate: 0, soft: 0 },
  soft: { name: 'Soft vest · IIIA', weight: 2.6, plate: 0, soft: 2 },
  plate3: { name: 'Plate carrier · III', weight: 7.5, plate: 3, soft: 2 },
  plate4: { name: 'Heavy plates · IV', weight: 11.5, plate: 4, soft: 2 },
};
// The face is only covered by a visor.
const HELMETS = {
  none: { name: 'None', weight: 0, level: 0, face: 0 },
  ballistic: { name: 'Ballistic · IIIA', weight: 1.4, level: 2, face: 0 },
  altyn: { name: 'Altyn + visor', weight: 4.8, level: 2.5, face: 2 },
};
// Hand-held ballistic shields; w/h in metres, win = viewport size.
const SHIELDS = {
  vant: { name: 'Vant-VM shield · IV', weight: 9.5, level: 4, w: 0.56, h: 1.05, win: [0.3, 0.1] },
  light: { name: 'Light shield · IIIA', weight: 5, level: 2, w: 0.5, h: 0.88, win: [0.28, 0.09] },
};

// Chance that armour of `level` stops a round of penetration `pen`.
const stopChance = (level, pen) => (level > 0 ? clamp(0.75 + (level - pen) * 0.75, 0, 1) : 0);

// Electronic hearing protection (ComTac-style): clamps gunfire and blasts, amplifies quiet sounds.
const EARS = {
  none: { name: 'None', weight: 0, protect: 0 },
  comtac: { name: 'Electronic ear pro', weight: 0.4, protect: 0.85 },
};

// primary: 'm4' or 'pistol' (Glock only); shield: 'none' or a SHIELDS key, carried with either.
const DEFAULT_KIT = { primary: 'm4', shield: 'none', m4Mag: 30, m4Mags: 5, glockMag: 17, glockMags: 3, armor: 'plate3', helmet: 'ballistic', ears: 'comtac', flash: 2, aid: 2 };
const KIT_PRESETS = {
  assaulter: { ...DEFAULT_KIT },
  shield: { primary: 'pistol', shield: 'vant', m4Mag: 30, m4Mags: 5, glockMag: 33, glockMags: 4, armor: 'plate4', helmet: 'altyn', ears: 'comtac', flash: 2, aid: 2 },
  'shield+rifle': { primary: 'm4', shield: 'vant', m4Mag: 30, m4Mags: 4, glockMag: 17, glockMags: 2, armor: 'plate3', helmet: 'altyn', ears: 'comtac', flash: 2, aid: 2 },
  light: { primary: 'm4', shield: 'none', m4Mag: 30, m4Mags: 4, glockMag: 17, glockMags: 2, armor: 'soft', helmet: 'none', ears: 'none', flash: 3, aid: 2 },
};

function sanitizeKit(k) {
  const kit = { ...DEFAULT_KIT, ...(k || {}) };
  if (SHIELDS[kit.primary]) { kit.shield = kit.primary; kit.primary = 'pistol'; } // kits saved before shields were a separate slot
  if (kit.primary !== 'm4' && kit.primary !== 'pistol') kit.primary = 'm4';
  if (!SHIELDS[kit.shield]) kit.shield = 'none';
  if (!EARS[kit.ears]) kit.ears = DEFAULT_KIT.ears;
  if (!WEAPONS.m4.mags.includes(+kit.m4Mag)) kit.m4Mag = 30;
  if (!WEAPONS.glock.mags.includes(+kit.glockMag)) kit.glockMag = 17;
  if (!ARMOR[kit.armor]) kit.armor = DEFAULT_KIT.armor;
  if (!HELMETS[kit.helmet]) kit.helmet = DEFAULT_KIT.helmet;
  for (const [key, lo, hi] of [['m4Mags', 0, 8], ['glockMags', 0, 6], ['flash', 0, 4], ['aid', 0, 4]]) kit[key] = clamp(Math.round(+kit[key] || 0), lo, hi);
  kit.m4Mag = +kit.m4Mag; kit.glockMag = +kit.glockMag;
  return kit;
}

const magWeight = (rounds, perRound) => 0.12 + rounds * perRound;

function kitWeight(k) {
  let w = HELMETS[k.helmet].weight + ARMOR[k.armor].weight + EARS[k.ears].weight + k.flash * 0.45 + k.aid * 0.15;
  if (SHIELDS[k.shield]) w += SHIELDS[k.shield].weight;
  if (k.primary === 'm4') w += WEAPONS.m4.weight + (k.m4Mags + 1) * magWeight(k.m4Mag, 0.012);
  w += WEAPONS.glock.weight + (k.glockMags + 1) * magWeight(k.glockMag, 0.008);
  return w;
}
// Movement multiplier from carried weight.
const kitSpeed = (k) => clamp(1.15 - kitWeight(k) * 0.014, 0.6, 1.1);

function newLoadout(kit = DEFAULT_KIT) {
  const shield = SHIELDS[kit.shield] ? kit.shield : null;
  const lo = { current: kit.primary === 'm4' ? 'm4' : 'glock', guns: {}, shield };
  const add = (k, cap, n) => {
    const w = WEAPONS[k];
    lo.guns[k] = { def: w, cap, mag: cap, chamber: 1, pouch: Array(n).fill(cap), mode: w.modes[0] };
  };
  if (kit.primary === 'm4') add('m4', kit.m4Mag, kit.m4Mags);
  add('glock', kit.glockMag, kit.glockMags);
  return lo;
}

function canFire(gun) { return gun.chamber > 0; }

function fireRound(gun) {
  if (!gun.chamber) return false;
  gun.chamber = 0;
  if (gun.mag > 0) { gun.mag--; gun.chamber = 1; }
  return true;
}

// Returns reload duration or 0 if no usable mags. Extended mags are slower to seat.
function startReload(gun) {
  const best = gun.pouch.reduce((b, r, i) => (r > (gun.pouch[b] ?? -1) ? i : b), -1);
  if (best < 0 || gun.pouch[best] <= 0) return 0;
  if (gun.mag >= gun.cap) return 0;
  const std = gun.def.mags[1] ?? gun.def.mags[0];
  const k = gun.cap > std ? 1.15 : gun.cap < std ? 0.95 : 1;
  return (gun.chamber ? gun.def.reloadTac : gun.def.reloadEmpty) * k;
}

function finishReload(gun) {
  const best = gun.pouch.reduce((b, r, i) => (r > (gun.pouch[b] ?? -1) ? i : b), -1);
  if (best < 0) return;
  const fresh = gun.pouch[best];
  gun.pouch.splice(best, 1);
  if (gun.mag > 0) gun.pouch.push(gun.mag); // retained mag goes back in the pouch
  gun.mag = fresh;
  if (!gun.chamber && gun.mag > 0) { gun.mag--; gun.chamber = 1; }
}

// What an officer can actually feel: mag weight, not an exact count.
function magFeel(gun) {
  const f = gun.mag / gun.cap;
  if (gun.mag === 0) return 'EMPTY';
  if (f > 0.85) return 'FULL';
  if (f > 0.55) return 'HEAVY';
  if (f > 0.25) return 'HALF';
  return 'LIGHT';
}
return { CALIBERS, WEAPONS, BOT_WEAPONS, ARMOR, HELMETS, SHIELDS, stopChance, EARS, DEFAULT_KIT, KIT_PRESETS, sanitizeKit, kitWeight, kitSpeed, newLoadout, canFire, fireRound, startReload, finishReload, magFeel };
})();
