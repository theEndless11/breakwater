CQB.audio = (() => {
// Synthesised positional audio. Sound direction and wall muffling are tactical information.
let ctx = null, master = null, sfx = null, reverbSend = null, hearing = null, noiseBuf = null;
let ringOsc = null, ringGain = null;
// Hearing state: threshold shift from gunfire (tts), stress-driven auditory exclusion, fading consciousness.
let ttsFilter = null, ttsGain = null, exclFilter = null, exclGain = null, hissGain = null, earPro = false;
let occlusionFn = () => false;
let amb = null, early = null;
const AMB = 0.05;

function setOcclusion(fn) { occlusionFn = fn; }

function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0.8;
  hearing = ctx.createBiquadFilter(); // muffled hearing after a flashbang
  hearing.type = 'lowpass';
  hearing.frequency.value = 20000;
  ttsFilter = ctx.createBiquadFilter(); // high frequencies go first after gunfire
  ttsFilter.type = 'lowpass';
  ttsFilter.frequency.value = 20000;
  exclFilter = ctx.createBiquadFilter(); // auditory exclusion: muffled, distant
  exclFilter.type = 'lowpass';
  exclFilter.frequency.value = 20000;
  exclGain = ctx.createGain();
  sfx = ctx.createGain();
  sfx.connect(hearing);
  hearing.connect(ttsFilter);
  ttsFilter.connect(exclFilter);
  exclFilter.connect(exclGain);
  exclGain.connect(master);
  master.connect(ctx.destination);

  loadVoices();
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

  // First echoes off the nearest walls: what makes a shot in a small room sound like one.
  early = ctx.createGain();
  for (const [d, g] of [[0.007, 0.34], [0.013, 0.26], [0.021, 0.2], [0.034, 0.13]]) {
    const dl = ctx.createDelay(0.1), dg = ctx.createGain(), f = ctx.createBiquadFilter();
    dl.delayTime.value = d; dg.gain.value = g; f.type = 'lowpass'; f.frequency.value = 5200;
    early.connect(dl); dl.connect(f); f.connect(dg); dg.connect(sfx);
  }
  // Room tone the chest mic always picks up: ventilation rumble, hiss, mains hum.
  amb = ctx.createGain(); amb.gain.value = 0; amb.connect(sfx);
  const brown = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), bd = brown.getChannelData(0);
  for (let i = 0, last = 0; i < bd.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = last * 3.5; }
  const rumble = ctx.createBufferSource(), rl = ctx.createBiquadFilter();
  rumble.buffer = brown; rumble.loop = true; rl.type = 'lowpass'; rl.frequency.value = 420;
  rumble.connect(rl); rl.connect(amb); rumble.start();
  const air = ctx.createBufferSource(), ah = ctx.createBiquadFilter(), ag = ctx.createGain();
  air.buffer = noiseBuf; air.loop = true; ah.type = 'highpass'; ah.frequency.value = 5000; ag.gain.value = 0.06;
  air.connect(ah); ah.connect(ag); ag.connect(amb); air.start();
  const hum = ctx.createOscillator(), hg = ctx.createGain();
  hum.frequency.value = 60; hg.gain.value = 0.05; hum.connect(hg); hg.connect(amb); hum.start();

  // Short room reverb.
  const conv = ctx.createConvolver();
  const len = ctx.sampleRate * 0.9;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5);
  }
  conv.buffer = ir;
  reverbSend = ctx.createGain();
  reverbSend.gain.value = 0.28;
  reverbSend.connect(conv);
  conv.connect(sfx);

  ringOsc = ctx.createOscillator();
  ringOsc.frequency.value = 3600;
  ringGain = ctx.createGain();
  ringGain.gain.value = 0;
  ringOsc.connect(ringGain);
  ringGain.connect(master);
  ringOsc.start();
  // Tinnitus after gunfire sits up around the 4 kHz notch; it's inside your head, so no exclusion on it.
  const tOsc = ctx.createOscillator();
  tOsc.frequency.value = 4200;
  ttsGain = ctx.createGain();
  ttsGain.gain.value = 0;
  tOsc.connect(ttsGain);
  ttsGain.connect(master);
  tOsc.start();
  // Faint hiss of blood in the ears under heavy stress.
  const hiss = ctx.createBufferSource();
  hiss.buffer = noiseBuf; hiss.loop = true;
  const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 5000; hf.Q.value = 0.6;
  hissGain = ctx.createGain(); hissGain.gain.value = 0;
  hiss.connect(hf); hf.connect(hissGain); hissGain.connect(master);
  hiss.start();
}

// tts 0..1 (temporary threshold shift), exclusion 0..1 (stress), fade 0..1 (losing consciousness).
function setHearing(tts, exclusion, fade) {
  if (!ctx) return;
  const t = ctx.currentTime;
  ttsFilter.frequency.setTargetAtTime(20000 * Math.pow(1 - tts, 2.5) + 1600, t, 0.3);
  ttsGain.gain.setTargetAtTime(0.018 * tts, t, 0.5);
  exclFilter.frequency.setTargetAtTime(20000 * Math.pow(1 - exclusion, 3) + 700, t, 0.15);
  exclGain.gain.setTargetAtTime((1 - 0.55 * exclusion) * (1 - fade), t, 0.15);
  hissGain.gain.setTargetAtTime(0.012 * exclusion, t, 0.3);
}

// Electronic ear pro clamps loud impulses and lifts quiet ones.
function setEarPro(on) { earPro = on; }

// Room tone runs only while you're on a call.
function setRoomTone(on) { if (amb) { amb.gain.cancelScheduledValues(ctx.currentTime); amb.gain.setTargetAtTime(on ? AMB : 0, ctx.currentTime, 0.4); } }
// A shot overloads the mic: its automatic gain drops everything quiet, then creeps back.
function duck(k) {
  if (!amb || amb.gain.value < 0.004) return;
  const t = ctx.currentTime;
  amb.gain.cancelScheduledValues(t);
  amb.gain.setValueAtTime(AMB * (1 - 0.78 * k), t);
  amb.gain.linearRampToValueAtTime(AMB, t + 0.7);
}
// Your own breath, right on the chest mic. k 0..1.
function breath(inhale, k) {
  if (!ctx || k < 0.05) return;
  const t = ctx.currentTime, len = inhale ? 0.55 - k * 0.25 : 0.7 - k * 0.3;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = inhale ? 1500 : 900; f.Q.value = 0.7;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.13 * k * (inhale ? 0.8 : 1), t + len * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t + len);
  src.connect(f); f.connect(g); g.connect(sfx);
  src.start(t, Math.random() * 0.5, len + 0.05);
}
// Steel plate ringing. Sound takes its time over distance.
function ding(pos, size = 1, dist = 5) {
  if (!ctx) return;
  const t = ctx.currentTime + dist / 343, o = out(pos, 0.7, 4), f = 520 / size;
  for (const [m, a, d] of [[1, 0.5, 1.6], [2.76, 0.25, 1.1], [5.4, 0.12, 0.7], [8.93, 0.06, 0.45]]) thump(o, t, f * m, f * m * 0.995, d, a);
  noiseBurst(o, t, 0.03, 3000, 'highpass', 1, 0.5);
}
function beep() {
  if (!ctx) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = 2900;
  g.gain.setValueAtTime(0.16, t); g.gain.setValueAtTime(0.16, t + 0.28); g.gain.linearRampToValueAtTime(0, t + 0.32);
  o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.35);
}

function setVolume(v) { if (master) master.gain.value = v; }

function updateListener(cam) {
  if (!ctx) return;
  const l = ctx.listener;
  const p = cam.position;
  const f = { x: 0, y: 0, z: -1 }, u = { x: 0, y: 1, z: 0 };
  const e = cam.matrixWorld.elements;
  f.x = -e[8]; f.y = -e[9]; f.z = -e[10];
  u.x = e[4]; u.y = e[5]; u.z = e[6];
  if (l.positionX) {
    const t = ctx.currentTime;
    l.positionX.setValueAtTime(p.x, t); l.positionY.setValueAtTime(p.y, t); l.positionZ.setValueAtTime(p.z, t);
    l.forwardX.setValueAtTime(f.x, t); l.forwardY.setValueAtTime(f.y, t); l.forwardZ.setValueAtTime(f.z, t);
    l.upX.setValueAtTime(u.x, t); l.upY.setValueAtTime(u.y, t); l.upZ.setValueAtTime(u.z, t);
  } else {
    l.setPosition(p.x, p.y, p.z);
    l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
  }
}

// Output chain for a sound at `pos` (null = 2D / on the listener).
function out(pos, gain, refDist = 2) {
  const g = ctx.createGain();
  g.gain.value = gain;
  let head = g;
  if (pos) {
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF';
    pan.distanceModel = 'inverse';
    pan.refDistance = refDist;
    pan.rolloffFactor = 1.2;
    pan.positionX ? (pan.positionX.value = pos.x, pan.positionY.value = pos.y, pan.positionZ.value = pos.z) : pan.setPosition(pos.x, pos.y, pos.z);
    g.connect(pan);
    if (occlusionFn(pos)) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      pan.connect(lp);
      head = lp;
      g.gain.value = gain * 0.6;
    } else head = pan;
  }
  head.connect(sfx);
  head.connect(reverbSend);
  return g;
}

function noiseBurst(dest, t, dur, freq, type = 'lowpass', q = 0.7, peak = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const env = ctx.createGain();
  env.gain.setValueAtTime(peak, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(env); env.connect(dest);
  src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.05);
}
function thump(dest, t, f0, f1, dur, peak = 1, type = 'sine') {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(peak, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(env); env.connect(dest);
  o.start(t); o.stop(t + dur + 0.05);
}

const GUN_VOICE = {
  m4: { crack: 3200, dur: 0.22, body: 160, gain: 1.0 },
  glock: { crack: 2200, dur: 0.16, body: 210, gain: 0.85 },
  rifle: { crack: 2600, dur: 0.24, body: 140, gain: 1.0 },
  pistol: { crack: 1900, dur: 0.17, body: 200, gain: 0.8 },
  shotgun: { crack: 1400, dur: 0.32, body: 100, gain: 1.1 },
};

function gunshot(kind, pos) {
  if (!ctx) return;
  const v = GUN_VOICE[kind] || GUN_VOICE.pistol;
  const t = ctx.currentTime;
  const o = out(pos, v.gain * (earPro ? 0.4 : 1), 3);
  noiseBurst(o, t, 0.04, 6000, 'highpass', 0.5, 1.2);
  noiseBurst(o, t, v.dur, v.crack, 'lowpass', 0.8, 1.0);
  thump(o, t, v.body, 40, v.dur * 0.8, 0.9);
  o.connect(early);
  if (!pos) for (const [d, f, k] of [[0.028, 3600, 0.35], [0.041, 1900, 0.32]]) noiseBurst(o, t + d, 0.016, f, 'bandpass', 5, k); // the action cycling
  duck(pos ? 0.6 : 1);
}

function dryFire() {
  if (!ctx) return;
  const t = ctx.currentTime;
  noiseBurst(out(null, 0.3), t, 0.03, 3000, 'bandpass', 3, 1);
}

function click(pos, freq = 2500, gain = 0.25, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  noiseBurst(out(pos, gain), t, 0.05, freq, 'bandpass', 4, 1);
}

// Magazine and action noises for reloads and stoppage drills.
function mech(kind, pos = null) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (kind === 'rack' || kind === 'bolt') {
    noiseBurst(out(pos, 0.45), t, 0.04, 2600, 'bandpass', 4, 1);
    noiseBurst(out(pos, 0.5), t + (kind === 'rack' ? 0.11 : 0.02), 0.05, 1700, 'bandpass', 3, 1);
  } else if (kind === 'pouch') noiseBurst(out(pos, 0.18), t, 0.2, 900, 'lowpass', 0.7, 1);
  else if (kind === 'seat') { noiseBurst(out(pos, 0.45), t, 0.04, 1300, 'bandpass', 3, 1); thump(out(pos, 0.3), t, 170, 80, 0.06, 1); }
  else if (kind === 'tap') thump(out(pos, 0.35), t, 130, 60, 0.07, 1);
  else if (kind === 'magdrop') { noiseBurst(out(pos, 0.35, 1.5), t, 0.06, 700, 'bandpass', 2, 1); thump(out(pos, 0.3, 1.5), t, 110, 60, 0.08, 1); }
  else noiseBurst(out(pos, 0.3), t, 0.04, 1800, 'bandpass', 4, 1); // mag release
}

function footstep(pos, loud = 0.3) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = out(pos, loud * (earPro && pos ? 1.8 : 1), 1.5);
  noiseBurst(o, t, 0.08, 500 + Math.random() * 300, 'lowpass', 1, 1);
  thump(o, t, 90, 50, 0.07, 0.5);
}

function doorSound(pos, opening) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = out(pos, 0.45, 2);
  noiseBurst(o, t, 0.06, 1800, 'bandpass', 5, 1); // latch
  if (opening) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260 + Math.random() * 80, t + 0.05);
    osc.frequency.linearRampToValueAtTime(180, t + 0.55);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.12, t + 0.15); e.gain.linearRampToValueAtTime(0, t + 0.6);
    osc.connect(f); f.connect(e); e.connect(o);
    osc.start(t); osc.stop(t + 0.7);
  }
}

// A door taking a shoulder at a run: the body blow, the latch letting go, the leaf hitting the wall.
function doorBurst(pos) {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(pos, 0.95, 3);
  thump(o, t, 150, 42, 0.2, 1.3);
  noiseBurst(o, t, 0.06, 2600, 'lowpass', 1, 1.1);
  noiseBurst(o, t + 0.012, 0.13, 900, 'bandpass', 1.2, 0.9);
  thump(o, t + 0.13, 210, 70, 0.12, 0.9, 'triangle');
  noiseBurst(o, t + 0.13, 0.09, 1500, 'lowpass', 1, 0.8);
}
function impact(pos, kind) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (kind === 'body') {
    const o = out(pos, 0.5, 1.5);
    thump(o, t, 140, 60, 0.09, 1);
    noiseBurst(o, t, 0.06, 900, 'lowpass', 1, 0.6);
  } else {
    noiseBurst(out(pos, 0.35, 1.5), t, 0.07, kind === 'door' ? 1100 : 2400, 'bandpass', 2, 1);
  }
}

function crack(pos) {
  if (!ctx) return;
  noiseBurst(out(pos, 0.6, 1), ctx.currentTime, 0.03, 5000, 'highpass', 1, 1);
}

function flashbang(pos) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = out(pos, earPro ? 0.6 : 1.6, 5);
  noiseBurst(o, t, 0.6, 4000, 'lowpass', 0.5, 1.5);
  thump(o, t, 90, 25, 0.8, 1.4);
}

function grenadeBounce(pos) {
  if (!ctx) return;
  noiseBurst(out(pos, 0.3, 1.5), ctx.currentTime, 0.05, 3200, 'bandpass', 6, 1);
}

function hurt() {
  if (!ctx) return;
  const t = ctx.currentTime;
  thump(out(null, 0.6), t, 120, 50, 0.25, 1);
}

// Tinnitus and muffled hearing after a blast; intensity 0..1, duration s. Near-total deafness for the first
// couple of seconds, then the ringing slowly gives way.
function deafen(intensity, dur) {
  if (!ctx || intensity <= 0.01) return;
  const t = ctx.currentTime;
  hearing.frequency.cancelScheduledValues(t);
  hearing.frequency.setValueAtTime(150 + (1 - intensity) * 3000, t);
  hearing.frequency.setValueAtTime(150 + (1 - intensity) * 3000, t + Math.min(2.5, dur * 0.2) * intensity);
  hearing.frequency.exponentialRampToValueAtTime(20000, t + dur);
  ringGain.gain.cancelScheduledValues(t);
  ringGain.gain.setValueAtTime(0.09 * intensity, t);
  ringGain.gain.setTargetAtTime(0, t + dur * 0.3, dur * 0.25);
}

// Wind knocked out: a sharp gasp, then laboured breaths.
function gasp() {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(null, 0.35);
  noiseBurst(o, t + 0.05, 0.25, 900, 'bandpass', 1.5, 1);
  for (let i = 0; i < 3; i++) noiseBurst(o, t + 0.7 + i * 0.75, 0.35, 650, 'bandpass', 1.2, 0.6 - i * 0.12);
}

// Recorded voices (ElevenLabs). Cue + sex picks a set of takes; anything missing falls back to the speech engine.
const VOICES = {
  scream_f: ['scream_f1', 'scream_f2', 'scream_f3', 'scream_f4'], scream_m: ['scream_m1', 'hurt_m2'],
  hurt_f: ['scream_f2', 'scream_f4'], hurt_m: ['hurt_m1', 'hurt_m2', 'hurt_m3', 'hurt_m4'],
  plead_f: ['hostage_plead1', 'hostage_plead2'], plead_m: ['hostage_plead_m1', 'scream_m1'],
  freed_f: ['freed_f1'], freed_m: ['freed_m1'], comply_f: ['comply_f1'], comply_m: ['comply_m1'],
  threat_m: ['taker_threat1', 'taker_threat2'], surrender_m: ['surrender_m1'], refuse_m: ['refuse_m1'],
  ru_police: ['ru_drop'], ru_police_hostage: ['ru_talk'],
  police: ['police_warrant', 'police_drop', 'police_hands'], police_hostage: ['police_talk'], police_secure: ['police_secure'],
};
const clips = new Map(), lastTake = {}, talking = new Map();
let clipsAsked = false;
function loadVoices() {
  if (clipsAsked) return;
  clipsAsked = true;
  for (const f of new Set(Object.values(VOICES).flat())) {
    // Packed as text in voices.js: fetch() can't read files when the game is opened straight from disk.
    Promise.resolve(Uint8Array.from(atob(CQB.voices[f] || ''), (c) => c.charCodeAt(0)).buffer)
      .then((b) => ctx.decodeAudioData(b)).then((b) => clips.set(f, b)).catch((e) => console.warn('voice missing', f, e.message));
  }
}
// Plays a recorded line at `pos` (null: your own voice). `who` can only say one thing at a time.
// Returns false when there is no recording, so the caller can fall back.
let russian = false;
function setUnit(u) { russian = u === 'fsb'; }
function voice(cue, sex, pos, { who = null, gain = 1.5 } = {}) {
  if (!ctx) return false;
  if (russian && cue.startsWith('police')) { // the FSB don't shout in English, even where a line is still missing
    if (!VOICES['ru_' + cue]) return true;
    cue = 'ru_' + cue;
  }
  const key = VOICES[`${cue}_${sex}`] ? `${cue}_${sex}` : cue;
  const takes = (VOICES[key] || []).filter((f) => clips.has(f));
  if (!takes.length) return false;
  const t = ctx.currentTime;
  if (who !== null) {
    const cur = talking.get(who);
    if (cur && cur.end > t) {
      if (cue !== 'hurt' && cue !== 'scream') return true;
      try { cur.src.stop(); } catch { /* already over */ }
    }
  }
  let i = Math.floor(Math.random() * takes.length);
  if (takes.length > 1 && takes[i] === lastTake[key]) i = (i + 1) % takes.length;
  lastTake[key] = takes[i];
  const src = ctx.createBufferSource();
  src.buffer = clips.get(takes[i]);
  src.playbackRate.value = 0.97 + Math.random() * 0.06;
  src.connect(out(pos, gain, 2.5));
  src.start(t);
  if (who !== null) talking.set(who, { src, end: t + src.buffer.duration });
  return true;
}
// Dead people stop talking.
function hush(who) { const c = talking.get(who); if (c) { try { c.src.stop(); } catch { /* already over */ } talking.delete(who); } }

// Voice lines through the browser's speech engine.
let lastSpeak = 0;
function speak(text, { pitch = 1, rate = 1.15, volume = 1, force = false } = {}) {
  if (!('speechSynthesis' in window)) return;
  const now = performance.now();
  if (!force && now - lastSpeak < 700) return;
  lastSpeak = now;
  const u = new SpeechSynthesisUtterance(text);
  u.pitch = pitch; u.rate = rate; u.volume = volume;
  window.speechSynthesis.speak(u);
}

// Round stopped by your plate: a dull slap through the body.
function armorHit() {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(null, 0.7);
  thump(o, t, 220, 70, 0.12, 1, 'triangle');
  noiseBurst(o, t, 0.05, 1500, 'lowpass', 1, 0.9);
}

// Round off a steel shield: sharp ping with a ring.
function shieldHit(pos) {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(pos, 0.55, 2);
  noiseBurst(o, t, 0.03, 5000, 'highpass', 1, 1);
  for (const f of [2300, 3700]) thump(o, t, f + Math.random() * 300, f * 0.97, 0.35, 0.35, 'sine');
}

function casing(pos, pistol) {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(pos, 0.12, 1);
  for (let i = 0; i < 2; i++) noiseBurst(o, t + i * (0.05 + Math.random() * 0.04), 0.03, (pistol ? 6200 : 5200) + Math.random() * 900, 'bandpass', 9, 1);
}

// Heartbeat when badly hurt; rate and volume rise as you fade.
function heartbeat(intensity) {
  if (!ctx) return;
  const t = ctx.currentTime, o = out(null, 0.5 * intensity);
  thump(o, t, 55, 38, 0.14, 1);
  thump(o, t + 0.17, 50, 35, 0.12, 0.7);
}
return { setOcclusion, initAudio, setHearing, setEarPro, setRoomTone, breath, ding, beep, setVolume, updateListener, gunshot, dryFire, click, mech, footstep, doorSound, doorBurst, impact, crack, flashbang, grenadeBounce, hurt, deafen, gasp, setUnit, voice, hush, speak, armorHit, shieldHit, casing, heartbeat };
})();
