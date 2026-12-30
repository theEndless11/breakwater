CQB.actions = (() => {
// Reload and malfunction-clearing choreography for the first-person view. Each action is a set of keyed
// tracks over its duration (t = 0..1), eased between keys:
//   gun:  [x, y, z, rx, ry, rz] offset of the weapon from where it would otherwise be
//   mag:  [x, y, z] offset of the magazine from its seat, in the gun's frame
//   hand: named support-hand pose; 'mag' holds the magazine and travels with it, 'grip' is the normal hold
//   at:   one-off events (sounds, the empty magazine falling)

const Z3 = [0, 0, 0], Z6 = [0, 0, 0, 0, 0, 0];
const POUCH = [-0.13, -0.42, 0.14];            // chest-rig pouch, below the view
const DROP = [0.02, -0.6, 0.05];               // where a dropped magazine has fallen to
// Brought up and in toward the chest, muzzle high, canted so the mag well faces the support hand and the eyes.
const RIFLE_CANT = [-0.08, 0.1, 0.06, 0.25, 0.25, -0.5];
const PISTOL_CANT = [-0.06, 0.06, 0, 0.3, 0.2, -0.4];
const PISTOL_RACK = [-0.03, 0.02, -0.12, 0.15, 0.3, -0.65]; // punched out and rolled to rack the slide clear of your face
const with6 = (a, i, v) => a.map((x, j) => (j === i ? x + v : x));

// Support-hand poses in each gun's frame (see HOLD in player.js for the field meanings).
const SHARED = {
  pouch: { w: [-0.15, -0.42, 0.15], F: [0.2, 0.6, -0.75], N: [1, 0, 0], pole: [-0.6, -0.9, 0.2], curl: [1, 1, 1.05, 1.1], thumb: 0.8 },
};
const HANDS = {
  m4: {
    ...SHARED,
    mag: { w: [-0.035, -0.115, -0.06], F: [0.3, 0.35, -0.88], N: [1, 0, 0.1], pole: [-0.6, -0.9, 0.1], curl: [1, 1.05, 1.1, 1.15], thumb: 0.8 },
    tap: { w: [-0.015, -0.17, -0.06], F: [0.15, 0.05, -0.98], N: [0, 1, 0], pole: [-0.6, -0.9, 0.1], curl: [0.25, 0.3, 0.35, 0.4], thumb: 0.3 },
    bolt: { w: [-0.085, -0.03, 0], F: [0.75, 0.25, -0.6], N: [1, 0, 0], pole: [-0.6, -0.9, 0.1], curl: [0.35, 0.4, 0.45, 0.5], thumb: 0.3 },
    charge: { w: [-0.07, 0.09, 0.03], F: [0.65, -0.35, 0.65], N: [0, -1, 0], pole: [-0.6, -0.8, 0.1], curl: [1.2, 1.25, 1.3, 1.35], thumb: 0.6 },
    chargeBack: { w: [-0.07, 0.09, 0.1], F: [0.65, -0.35, 0.65], N: [0, -1, 0], pole: [-0.6, -0.8, 0.2], curl: [1.2, 1.25, 1.3, 1.35], thumb: 0.6 },
  },
  glock: {
    ...SHARED,
    mag: { w: [-0.035, -0.135, -0.085], F: [0.3, 0.3, -0.9], N: [1, 0, 0.1], pole: [-0.5, -0.9, 0.3], curl: [1, 1.05, 1.1, 1.15], thumb: 0.8 },
    tap: { w: [-0.015, -0.18, -0.09], F: [0.15, 0.05, -0.98], N: [0, 1, 0], pole: [-0.5, -0.9, 0.3], curl: [0.25, 0.3, 0.35, 0.4], thumb: 0.3 },
    slide: { w: [-0.075, 0.07, -0.06], F: [0.8, -0.45, -0.2], N: [0, -1, 0], pole: [-0.5, -0.8, 0.2], curl: [1.1, 1.15, 1.2, 1.25], thumb: 0.9 },
    slideBack: { w: [-0.075, 0.07, -0.01], F: [0.8, -0.45, -0.2], N: [0, -1, 0], pole: [-0.5, -0.8, 0.3], curl: [1.1, 1.15, 1.2, 1.25], thumb: 0.9 },
  },
};

// Tactical: strip the partial mag, stow it, seat a fresh one, tap it home.
const tactical = (cant, magOut, magUp) => ({
  gun: [[0, Z6], [0.12, cant], [0.7, cant], [0.74, with6(cant, 3, 0.08)], [0.8, cant], [0.95, Z6]],
  mag: [[0, Z3], [0.16, Z3], [0.28, magOut], [0.42, POUCH], [0.52, POUCH], [0.64, magUp], [0.72, Z3]],
  hand: [[0, 'grip'], [0.14, 'mag'], [0.72, 'mag'], [0.77, 'tap'], [0.82, 'tap'], [1, 'grip']],
  at: [[0.13, 'release'], [0.32, 'pouch'], [0.72, 'seat']],
});
// Empty: the dry mag drops free while the hand is already going for a new one; then send the bolt/slide
// (`fin` is where the gun goes for that last step).
const emergency = (cant, magUp, finish, finishBack, sound, fin = cant) => ({
  gun: [[0, Z6], [0.1, cant], [0.7, cant], [0.77, fin], [0.84, with6(with6(fin, 3, 0.18), 2, 0.03)], [0.9, fin], [1, Z6]],
  mag: [[0, Z3], [0.1, Z3], [0.18, DROP], [0.379, DROP], [0.38, POUCH], [0.46, POUCH], [0.6, magUp], [0.68, Z3]],
  hand: [[0, 'grip'], [0.16, 'pouch'], [0.38, 'mag'], [0.68, 'mag'], [0.72, 'tap'], [0.77, finish], [0.83, finishBack], [0.86, finishBack], [1, 'grip']],
  at: [[0.1, 'release'], [0.12, 'drop'], [0.3, 'pouch'], [0.68, 'seat'], [0.83, sound]],
});
// Tap, rack: slap the mag home, run the charging handle or slide to clear the stoppage.
const tapRack = (cant, grab, back, fin = cant) => ({
  gun: [[0, Z6], [0.1, cant], [0.25, cant], [0.36, fin], [0.5, with6(fin, 4, 0.12)], [0.56, with6(with6(fin, 4, 0.12), 3, 0.08)], [0.62, fin], [0.85, Z6]],
  mag: [[0, Z3], [1, Z3]],
  hand: [[0, 'grip'], [0.12, 'tap'], [0.2, 'tap'], [0.36, grab], [0.52, back], [0.56, grab], [0.78, 'grip'], [1, 'grip']],
  at: [[0.17, 'tap'], [0.53, 'rack']],
});

const ACTIONS = {
  m4: {
    tac: tactical(RIFLE_CANT, [0.01, -0.13, 0.02], [0, -0.09, 0.01]),
    empty: emergency(RIFLE_CANT, [0, -0.09, 0.01], 'bolt', 'bolt', 'bolt'),
    clear: tapRack([-0.06, 0.05, -0.1, 0.2, 0.2, -0.35], 'charge', 'chargeBack'), // pushed out so the rack isn't in your face
  },
  glock: {
    tac: tactical(PISTOL_CANT, [0.01, -0.12, 0.02], [0, -0.08, 0.01]),
    empty: emergency(PISTOL_CANT, [0, -0.08, 0.01], 'slide', 'slideBack', 'rack', PISTOL_RACK),
    clear: tapRack(PISTOL_CANT, 'slide', 'slideBack', PISTOL_RACK),
  },
};

const ease = (t) => t * t * (3 - 2 * t);
const lerpArr = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

// Find the keys around t: [from, to, eased blend].
function seg(keys, t) {
  if (t <= keys[0][0]) return [keys[0][1], keys[0][1], 0];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      return [a, b, ease((t - t0) / Math.max(1e-6, t1 - t0))];
    }
  }
  const last = keys[keys.length - 1][1];
  return [last, last, 0];
}

const lerpPose = (p, q, k) => ({
  w: lerpArr(p.w, q.w, k), F: lerpArr(p.F, q.F, k), N: lerpArr(p.N, q.N, k), pole: lerpArr(p.pole, q.pole, k),
  curl: lerpArr(p.curl, q.curl, k), thumb: p.thumb + (q.thumb - p.thumb) * k,
});

// Sample an action at t. `grip` is the normal support-hand pose for this gun.
function sampleAction(gunKey, kind, t, grip) {
  const a = ACTIONS[gunKey][kind], poses = HANDS[gunKey];
  const [g0, g1, gk] = seg(a.gun, t), [m0, m1, mk] = seg(a.mag, t);
  const mag = lerpArr(m0, m1, mk);
  const resolve = (name) => {
    if (name === 'grip') return grip;
    if (name === 'mag') return { ...poses.mag, w: poses.mag.w.map((v, i) => v + mag[i]) };
    return poses[name];
  };
  const [h0, h1, hk] = seg(a.hand, t);
  return { gun: lerpArr(g0, g1, gk), mag, hand: lerpPose(resolve(h0), resolve(h1), hk) };
}

// Events whose time falls in (from, to].
function actionEvents(gunKey, kind, from, to) {
  return ACTIONS[gunKey][kind].at.filter(([t]) => t > from && t <= to).map(([, e]) => e);
}
return { HANDS, ACTIONS, sampleAction, actionEvents };
})();
