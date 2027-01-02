CQB.main = (() => {
const { GameMap, WALL_H } = CQB.map;
const { PLACES } = CQB.places;
const { Input, LocalPlayer, flashTexture } = CQB.player;
const { Bot, generateMission } = CQB.bots;
const { Net } = CQB.net;
const { Hud, showScreen, drawBlueprint, renderDebrief, setupLoadout } = CQB.ui;
const { hitboxFor, rayVsHitbox } = CQB.hitbox;
const { CALIBERS, SHIELDS, WEAPONS, stopChance, sanitizeKit, kitSpeed } = CQB.weapons;
const { GB_LEVELS, GB_INTRO, GB_ENDING, GB_SUSPECTS, GB_KIT } = CQB.goodboy;
const { setUnit, makeRig, updateRig, rigFired, rigShield, rigWound, rigGunCopy } = CQB.people;
const { PostFX } = CQB.post;
const audio = CQB.audio;
const { Range, YARD_RANGE } = CQB.range;
const { Team, makeMateClass, CALLSIGNS } = CQB.team;
const { esc, clamp, damp, angDiff, yawTo, rightX, rightZ, makeCode, dirFromAngles } = CQB.util;

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = 'breakwater.cqb.v1';
const DEFAULTS = { sensitivity: 1, fov: 78, volume: 0.8, coach: true, exactAmmo: false, crosshair: true, difficulty: 'officer', name: '', quality: 'high', map: 'alder', dark: false, lens: true, kit: null, mates: 0, unit: 'swat', pace: 'dynamic', runMap: 'killhouse', runMates: 3 };
const PVP_SETUP = 20, PVP_TIME = 300;
// What another player's machine sends is only a claim: keep the known fields, in known shapes.
const cleanMode = (m) => (m === 'pvp' ? 'pvp' : 'coop');
const cleanRoster = (list) => (Array.isArray(list) ? list : []).slice(0, 16).filter((r) => r && typeof r === 'object').map((r) => ({ id: String(r.id).slice(0, 80), name: String(r.name || 'Operator').slice(0, 14), team: r.team === 'defend' ? 'defend' : 'attack' }));
const cleanLevel = (d) => (['recruit', 'officer', 'elite'].includes(d) ? d : 'officer');
const cleanStart = (c) => ({ mode: cleanMode(c?.mode), map: Object.hasOwn(PLACES, c?.map) ? c.map : 'alder', pace: c?.pace === 'deliberate' ? 'deliberate' : 'dynamic', dark: !!c?.dark, seed: Number(c?.seed) || 0, difficulty: cleanLevel(c?.difficulty), roster: cleanRoster(c?.roster) });
function cleanSummary(s) {
  const out = { result: ['complete', 'failed', 'aborted'].includes(s?.result) ? s.result : 'aborted', mode: cleanMode(s?.mode), difficulty: cleanLevel(s?.difficulty), winner: s?.winner === 'attack' ? 'attack' : 'defend', run: false, splits: [], down: (Array.isArray(s?.down) ? s.down : []).map(String) };
  for (const k of ['time', 'hostiles', 'arrested', 'neutralized', 'civs', 'hostages', 'hostSaved', 'hostKilled', 'hostExecuted', 'civSecured', 'civKilled', 'unauth', 'civHurt', 'officers', 'officersDown']) out[k] = Number(s?.[k]) || 0;
  return out;
}
const RUN_STANDBY = 2.6, BEST_KEY = 'breakwater.cqb.best';
const ALDER = '1100 Alder Rd.', placeName = (key) => PLACES[key]?.name || ALDER;
const mmss = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
function bests() { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; } }

const COACH = {
  funnel: { t: 'Fatal funnel', x: "You're stopped in the doorway, where every gun in the room is already pointed. Flow through and get to your corner.", cd: 20 },
  sprint: { t: 'Noise discipline', x: 'Sprinting inside carries about 9 m. Suspects hear you and turn to face the door. Walk inside the structure.', cd: 40 },
  'corner-fed': { t: 'Corner-fed room ahead', x: 'The door is next to a wall, so the deep corner is the danger. Slice the open side from outside first, then enter along the wall toward the deep corner.', cd: 30 },
  'center-fed': { t: 'Center-fed room ahead', x: 'Both corners are blind. Clear as much as you can from outside by slicing the pie, then commit: button-hook or criss-cross to one corner.', cd: 30 },
  dark: { t: 'Dark room', x: 'Suspects in the dark can barely see you with your light off, but your light (T) gives your position away. Use it in bursts.', cd: 45 },
  lean: { t: 'Lean to slice', x: 'Use Q/E to lean around the frame. Show only your eye and muzzle, and keep your distance from the door.', cd: 120 },
  surrender: { t: 'Suspect complying', x: "Keep your muzzle on him and restrain (hold F). Don't turn your back, because some suspects fake it.", cd: 30 },
  standoff: { t: 'Hostage taker', x: "He'll shoot if this drags on. Shout (V) to buy seconds or talk him down, flash him (G), or take the shot over the hostage's head. Don't spray.", cd: 60 },
  rearmed: { t: 'Re-armed suspect', x: 'Nobody kept eyes on a surrendered suspect. Restrain them immediately, or have one officer cover while another cuffs.', cd: 30 },
  wounded: { t: "You're hit", x: 'Get out of the line of fire. Fall back to a cleared room, crouch behind cover, and let the suspect come to you.', cd: 30 },
  bleeding: { t: 'Bleeding', x: 'You are losing blood and your vision is going grey. Get behind cover and hold H: a tourniquet stops a limb bleed, a dressing slows a torso wound.', cd: 25 },
  downed: { t: 'Wounded suspect', x: 'He is down and has dropped his weapon. Cover him and restrain him (hold F). Cuffing him lets your team stop the bleeding.', cd: 40 },
  shield: { t: 'Shield work', x: 'Lead with the shield and let the team stack behind you. Crouch behind it to cover your legs. Hold Z to blind-fire around its edge.', cd: 120 },
  reload: { t: 'Tactical reload', x: 'Your partial mag went back in your pouch. Reload behind cover or when a partner is covering you, not in the open.', cd: 90 },
  run: { t: 'Dynamic entry', x: 'Hold Shift to sprint. Run into a closed door to burst it. Press the trigger or right mouse and you plant and fire. Whoever is behind the door needs a moment to react, so use it.', cd: 90 },
  wind: { t: 'Out of breath', x: 'You can’t hold a sprint or a sight picture on empty lungs. Walk a few steps between rooms.', cd: 40 },
  yell: { t: 'Verbal commands', x: 'Shout (V) before you shoot. Stunned, wounded or outnumbered suspects often give up, and arrests score higher than kills.', cd: 120 },
};

function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}
function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {} }

function newMetrics() {
  return { shots: 0, hits: 0, headshots: 0, hitsTaken: 0, sprintSteps: 0, entries: [], flashUsed: 0, flashStuns: 0, ff: 0, kills: 0, arrests: 0, unauth: 0, civHarm: 0, yells: 0, pvpKills: 0 };
}

const _lv = new THREE.Vector3();

class Remote {
  constructor(game, id, name, team) {
    this.game = game;
    this.id = id; this.name = name; this.team = team;
    this.x = 0; this.z = 0; this.yaw = 0; this.pitch = 0; this.crouch = 0; this.lean = 0; this.speed = 0;
    this.flashlight = false; this.alive = true; this.weapon = 'm4';
    this.shield = null; this.shieldMode = 0; this.shieldLight = 0;
    this.t = null;
    this.rig = makeRig(team === 'defend' ? 'opfor' : 'swat', Math.random, 'rifle');
    this.model = { root: this.rig.root };
    game.scene.add(this.model.root);
    this.light = new THREE.SpotLight(0xfff6e0, 0, 24, 0.42, 0.5, 1.3);
    game.scene.add(this.light, this.light.target);
    this.stepAcc = 0;
  }
  apply(m) {
    const first = !this.t;
    this.t = m;
    if (first) { this.x = m.p[0]; this.z = m.p[1]; this.yaw = m.y; }
    this.alive = !!m.a;
    this.flashlight = !!m.f;
    this.weapon = m.w;
    this.shieldMode = m.su || 0;
    this.shieldLight = m.sl || 0;
    if (m.sh && !this.shield) { this.shield = m.sh; if (this.rig) rigShield(this.rig, m.sh); }
  }
  update(dt) {
    const g = this.game;
    if (this.t) {
      this.x = damp(this.x, this.t.p[0], 14, dt);
      this.z = damp(this.z, this.t.p[1], 14, dt);
      this.yaw += angDiff(this.yaw, this.t.y) * Math.min(1, dt * 14);
      this.pitch = damp(this.pitch, this.t.pi, 14, dt);
      this.crouch = damp(this.crouch, this.t.c, 10, dt);
      this.lean = damp(this.lean, this.t.l, 10, dt);
      this.speed = this.t.s;
    }
    const m = this.model;
    m.root.position.set(this.x, 0, this.z);
    m.root.rotation.y = this.yaw;
    updateRig(this.rig, dt, { state: this.alive ? 'ready' : 'dead', speed: this.speed, crouch: this.crouch, armed: true, pitch: this.pitch, shieldMode: this.shieldMode });
    const ey = 1.65 - 0.6 * this.crouch;
    const strobeOn = Math.floor(performance.now() / 70) % 2 === 0;
    const lit = this.alive && (this.flashlight || this.shieldLight === 1 || (this.shieldLight === 2 && strobeOn));
    this.light.intensity = lit ? 30 : 0;
    if (this.light.intensity) {
      const d = dirFromAngles(this.yaw, this.pitch, { x: 0, y: 0, z: 0 });
      this.light.position.set(this.x + rightX(this.yaw) * 0.15, ey - 0.15, this.z + rightZ(this.yaw) * 0.15);
      this.light.target.position.set(this.x + d.x * 10, ey + d.y * 10, this.z + d.z * 10);
    }
    if (this.alive && this.speed > 0.4) {
      this.stepAcc += this.speed * dt;
      if (this.stepAcc > 1.3) {
        this.stepAcc = 0;
        const sprint = this.speed > 3.5, crouch = this.crouch > 0.5;
        audio.footstep({ x: this.x, y: 0.1, z: this.z }, sprint ? 0.9 : crouch ? 0.15 : 0.5);
        g.emitSound({ x: this.x, z: this.z }, sprint ? 9 : crouch ? 1.5 : 4, 'step', this.id);
      }
    }
  }
  target() {
    return { id: this.id, x: this.x, z: this.z, yaw: this.yaw, crouch: this.crouch, lean: this.lean, speed: this.speed, flashlight: this.flashlight || this.shieldLight > 0, strobe: this.shieldLight === 2, alive: this.alive, team: this.team, shield: this.shieldMode ? this.shield : null, shieldSide: this.shieldMode === 2 };
  }
  remove() { this.game.scene.remove(this.model.root, this.light, this.light.target); }
}
const Mate = makeMateClass(Remote);

class Game {
  constructor() {
    this.canvas = $('view');
    const r = (this.renderer = renderer); // Breakwater's own, from world.js
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    r.setClearColor(0x05070b, 1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070b);
    this.scene.fog = new THREE.Fog(0x0b1118, 34, 90);
    this.camera = new THREE.PerspectiveCamera(78, innerWidth / innerHeight, 0.03, 200);
    this.scene.add(this.camera);
    this.post = new PostFX(r, this);
    this.exposure = 1; this.grainK = 0; this.hbT = 0; this.downT = 0; this.flashFx = null;
    this.map = new GameMap();
    this.maps = { alder: this.map };
    const prog = $('menu-err');
    document.querySelectorAll('.menu-col button').forEach((b) => (b.disabled = true));
    this.ready = this.map.buildMeshes(this.scene, (p) => { prog.textContent = `Loading assets… ${Math.round(p * 100)}%`; })
      .then(() => {
        prog.textContent = '';
        document.querySelectorAll('.menu-col button').forEach((b) => (b.disabled = false));
      })
      .catch((e) => { prog.textContent = 'Failed to load assets: ' + e.message; console.error(e); });
    this.settings = loadSettings();
    this.input = new Input(this.canvas);
    this.hud = new Hud();
    this.net = new Net();
    this.localId = 'local';
    this.netState = { weapon: 'm4' };
    this.local = new LocalPlayer(this, this.camera);
    this.remotes = new Map();
    this.bots = [];
    this.grenades = [];
    this.fx = [];
    this.decals = [];
    this.blood = [];
    this.wet = [];
    this.gore = []; this.spurts = [];
    this.casings = [];
    this.running = false; this.paused = false; this.ended = false;
    this.mode = 'solo';
    this.roster = [];
    this.lobbyMode = 'solo';
    this.metrics = newMetrics();
    this.rooms = [];
    this._targets = [];
    this.sendT = 0; this.botSendT = 0; this.checkT = 0;
    this.specIdx = 0;
    this.lastHitBy = null;
    audio.setOcclusion((p) => !this.map.los(this.camera.position, { x: p.x, y: Math.max(0.4, p.y), z: p.z }));
    this.setupFx();
    this.setupMenus();
    this.setupNet();
    addEventListener('resize', () => this.resize());
    this.post.setQuality(this.settings.quality);
    this.resize();
    window.__game = this;
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  // Show one map (building it the first time it's needed) and hide the rest.
  async useMap(key, onProgress) {
    this.mapWanted = key;
    if (!this.maps[key]) {
      this.mapBuilds = this.mapBuilds || {};
      this.mapBuilds[key] = this.mapBuilds[key] || (async () => {
        const m = new GameMap(key);
        await m.buildMeshes(this.scene, onProgress);
        m.root.visible = false;
        this.maps[key] = m;
      })();
      await this.mapBuilds[key];
    }
    if (this.mapWanted !== key) return false; // you went somewhere else while it loaded
    for (const [k, m] of Object.entries(this.maps)) if (m.root) m.root.visible = k === key;
    this.map = this.maps[key];
    return true;
  }

  get authority() { return !this.net.online || this.net.isHost; }

  resize() {
    this.post.resize();
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  // ---------- Menus ----------
  setupMenus() {
    const s = this.settings;
    $('name').value = s.name;
    $('name').addEventListener('input', (e) => { s.name = e.target.value.trim(); saveSettings(s); });
    $('difficulty').value = s.difficulty;
    $('difficulty').addEventListener('change', (e) => { s.difficulty = e.target.value; saveSettings(s); });
    const bindRange = (id, key, fmt) => {
      const el = $(id), out = $('o-' + id.split('-')[1]);
      el.value = s[key]; out.textContent = fmt(s[key]);
      el.addEventListener('input', () => { s[key] = +el.value; out.textContent = fmt(s[key]); saveSettings(s); if (key === 'volume') audio.setVolume(s.volume); });
    };
    bindRange('set-sens', 'sensitivity', (v) => v.toFixed(2));
    bindRange('set-fov', 'fov', (v) => v + '°');
    bindRange('set-vol', 'volume', (v) => Math.round(v * 100) + '%');
    const bindCheck = (id, key) => { const el = $(id); el.checked = s[key]; el.addEventListener('change', () => { s[key] = el.checked; saveSettings(s); }); };
    bindCheck('set-coach', 'coach'); bindCheck('set-ammo', 'exactAmmo'); bindCheck('set-cross', 'crosshair'); bindCheck('set-lens', 'lens');
    $('set-quality').value = s.quality;
    $('set-quality').addEventListener('change', (e) => { s.quality = e.target.value; saveSettings(s); this.post.setQuality(s.quality); });
    s.kit = sanitizeKit(s.kit);
    setupLoadout($('kit'), s.kit, (kit) => { s.kit = kit; saveSettings(s); });

    this.screen = 'menu';
    const go = (name) => { this.prevScreen = this.screen; this.screen = name; showScreen(name); };
    this.go = go;
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      audio.initAudio();
      audio.setVolume(s.volume);
      const act = b.dataset.act;
      $('menu-err').textContent = '';
      if (act === 'run') { this.lobbyRun = true; $('mates').value = String(s.runMates); this.openLobby('solo'); }
      else if (act === 'solo' || act === 'team') { this.lobbyRun = false; s.mates = act === 'team' ? s.mates || 3 : 0; saveSettings(s); $('mates').value = String(s.mates); this.openLobby('solo'); }
      else if (act === 'range') this.startRange();
      else if (act === 'host-coop') this.hostGame('coop');
      else if (act === 'host-pvp') this.hostGame('pvp');
      else if (act === 'join') this.joinGame($('join-code').value.trim().toUpperCase());
      else if (act === 'manual' || act === 'settings') go(act);
      else if (act === 'back') go(this.prevScreen === act ? 'menu' : this.prevScreen || 'menu');
      else if (act === 'leave') { this.net.close(); go('menu'); }
      else if (act === 'resume') this.resume();
      else if (act === 'abort') this.abort();
      else if (act === 'goodboy') { this.gb = { level: 0, carry: null, totals: { time: 0, kills: 0, heads: 0, hits: 0 } }; this.gbCard(0); }
      else if (act === 'menu') { this.net.close(); this.hud.show(false); go('menu'); }
    });
    $('start-btn').addEventListener('click', () => {
      audio.initAudio();
      const run = this.lobbyRun && this.lobbyMode === 'solo', mates = run ? s.runMates : s.mates;
      if (this.lobbyMode === 'solo') this.startMission({ mode: 'solo', run, pace: run ? 'dynamic' : s.pace, map: run ? s.runMap : s.map, dark: s.dark, seed: (Math.random() * 1e9) | 0, difficulty: s.difficulty, roster: [{ id: this.localId, name: this.playerName(), team: 'attack' }, ...CALLSIGNS[s.unit === 'fsb' ? 'fsb' : 'swat'].slice(0, mates).map((name, i) => ({ id: 'mate' + i, name, team: 'attack', ai: true }))] });
      else if (this.net.isHost) this.hostStart();
      this.lockSoon();
    });
    $('team-switch').addEventListener('click', () => {
      if (this.net.isHost) this.switchTeam(this.net.id);
      else this.net.toHost({ t: 'team' });
    });
    $('db-again').addEventListener('click', () => {
      if (this.mode === 'solo' && this.run) { this.startMission(this.lastCfg); this.lockSoon(); }
      else if (this.mode === 'solo') { this.openLobby('solo'); }
      else if (this.net.isHost) { this.net.sendClients({ t: 'lobby' }); this.openLobby(this.lobbyMode, true); }
      else this.openLobby(this.lobbyMode, false);
    });
    this.canvas.addEventListener('click', () => {
      if (this.running && !this.input.locked && this.screen === null) this.input.lock();
      if (this.running && !this.local.alive) this.specIdx++;
    });
    document.addEventListener('pointerlockchange', () => {
      if (!this.input.locked && this.running && !this.ended) {
        this.paused = true;
        $('pause-note').textContent = this.mode === 'solo' ? '' : 'Multiplayer keeps running while you are paused.';
        this.go('pause');
      }
    });
    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' && this.running) { e.preventDefault(); this.showObjectives(true); }
    });
    addEventListener('keyup', (e) => { if (e.code === 'Tab') this.showObjectives(false); });
    drawBlueprint($('blueprint'), this.map);
    $('map-pick').value = PLACES[s.map] ? s.map : 'alder';
    $('map-dark').checked = !!s.dark;
    $('unit').value = s.unit === 'fsb' ? 'fsb' : 'swat';
    $('unit').addEventListener('change', (e) => { s.unit = e.target.value; saveSettings(s); });
    $('mates').value = String(s.mates || 0);
    $('mates').addEventListener('change', (e) => { if (this.lobbyRun) s.runMates = +e.target.value; else s.mates = +e.target.value; saveSettings(s); });
    $('map-pick').addEventListener('change', (e) => { if (this.lobbyRun) s.runMap = e.target.value; else s.map = e.target.value; saveSettings(s); this.pickMap(); });
    $('pace').value = s.pace;
    $('pace').addEventListener('change', (e) => { s.pace = e.target.value; saveSettings(s); });
    $('map-dark').addEventListener('change', (e) => { s.dark = e.target.checked; saveSettings(s); });
  }

  // Loads the place chosen in the lobby and redraws its plan. PvP stays on Alder Rd.
  async pickMap() {
    const pvp = this.lobbyMode === 'pvp', run = this.lobbyRun && this.lobbyMode === 'solo', s = this.settings;
    const want = run ? s.runMap : s.map, key = !pvp && PLACES[want] ? want : 'alder', b = $('start-btn'), label = run ? 'Start the run' : this.lobbyMode === 'solo' ? 'Begin mission' : 'Start for everyone';
    const P = PLACES[key];
    $('map-pick').value = key;
    $('map-field').classList.toggle('hidden', pvp);
    $('dark-field').classList.toggle('hidden', pvp || run);
    $('lobby-title').textContent = `${pvp ? 'Breach & defend' : run ? 'Dynamic run' : P?.title || 'Barricaded suspects'}: ${placeName(key)}`;
    const best = bests()[key];
    $('lobby-text').textContent = run
      ? `Beat the clock. Every room is timed from the doorway to the moment it is clear.\n\nSprint the corridors, run through the doors and shoot only what is a threat. Suspects behind a burst door lose most of a second. Hitting anyone who isn’t a threat adds 5 seconds and losing an officer adds 10.\n\n${best ? `Your best here: ${mmss(best.time)} (${best.medal})` : 'No time set here yet.'}`
      : pvp ? this.baseBrief : P?.brief || this.baseBrief;
    b.disabled = true;
    try {
      await this.ready;
      if (await this.useMap(key, (p) => { b.textContent = `Loading… ${Math.round(p * 100)}%`; })) drawBlueprint($('blueprint'), this.map);
    } catch (e) { console.error(e); this.hud.toast('Could not load that location', 'bad'); s.map = s.runMap = 'alder'; await this.useMap('alder'); $('map-pick').value = 'alder'; }
    b.disabled = false; b.textContent = label;
  }

  playerName() { return this.settings.name || 'Operator'; }

  lockSoon() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch {} }

  resume() {
    this.screen = null;
    showScreen(null);
    this.paused = false;
    this.lockSoon();
  }

  abort() {
    if (this.mode === 'goodboy') { this.stopMission(); this.gbMenu(); return; }
    if (this.mode === 'range') { this.stopMission(); this.hud.show(false); this.go('menu'); return; }
    if (this.run) { this.stopMission(); this.hud.show(false); this.openLobby('solo'); return; }
    if (this.mode === 'solo' || this.net.isHost) this.endMission('aborted');
    else { this.net.close(); this.stopMission(); this.go('menu'); }
  }

  openLobby(mode, isHost = true) {
    this.lobbyMode = mode;
    const solo = mode === 'solo', run = solo && this.lobbyRun;
    $('lobby-kicker').textContent = run ? 'DYNAMIC RUN' : solo ? 'MISSION BRIEFING' : mode === 'pvp' ? 'PVP LOBBY · BREACH & DEFEND' : 'CO-OP LOBBY';
    $('lobby-title').textContent = mode === 'pvp' ? 'Breach & defend: 1100 Alder Rd.' : 'Barricaded suspects: 1100 Alder Rd.';
    $('lobby-text').textContent = this.baseBrief = mode === 'pvp'
      ? `Defenders get ${PVP_SETUP} seconds to set up inside. Then the attackers breach from the yard and clear. Eliminate the other team. If the clock runs out (5:00), the defenders win. Friendly fire is on and nobody respawns. Attackers: use the same slicing and entry technique you'd use against the AI. Defenders: hold angles on doors, not wide open spaces.`
      : `Following an armed robbery, suspects have barricaded themselves inside a single-storey residence. The number of suspects is unknown. Expect handguns, shotguns and at least one rifle, and some suspects wearing body armour. Civilians are believed to be inside.\n\nObjectives: arrest or neutralize every suspect and secure (restrain) every civilian. Use minimum force: a suspect who surrenders must be restrained, not shot. Entry points are the front door and the garage door. Study the floor plan, and note which rooms are center-fed or corner-fed and which are dark.`;
    $('mates').value = String(run ? this.settings.runMates : this.settings.mates || 0);
    $('pace-field').classList.toggle('hidden', run || !isHost);
    $('lobby-code').innerHTML = solo ? '' : `${esc(this.net.code || '')}<small>ROOM CODE · share it with your team</small>`;
    $('diff-field').classList.toggle('hidden', mode === 'pvp' || (!solo && !isHost));
    $('team-switch').classList.toggle('hidden', mode !== 'pvp');
    $('mates-field').classList.toggle('hidden', !solo); $('unit-field').classList.toggle('hidden', !solo);
    $('start-btn').classList.toggle('hidden', !isHost);
    $('start-btn').firstChild && ($('start-btn').textContent = solo ? 'Begin mission' : 'Start for everyone');
    $('lobby-wait').textContent = isHost ? (solo ? '' : 'Friends join from the main menu with the code above.') : 'Waiting for the host to start…';
    this.renderRoster();
    this.hud.show(false);
    this.go('lobby');
    if (isHost) this.pickMap();
  }

  renderRoster() {
    const el = $('roster');
    if (this.lobbyMode === 'solo') { el.innerHTML = ''; return; }
    el.innerHTML = this.roster.map((p) => `<div class="t-${p.team}"><span>${esc(p.name)}${p.id === this.localId ? ' (you)' : ''}</span><span>${this.lobbyMode === 'pvp' ? (p.team === 'attack' ? 'ATTACK' : 'DEFEND') : 'OFFICER'}</span></div>`).join('');
  }

  async hostGame(mode) {
    $('menu-err').textContent = 'Opening room…';
    try {
      this.net.close();
      await this.net.host(makeCode());
      $('menu-err').textContent = '';
      this.localId = this.net.id;
      this.roster = [{ id: this.localId, name: this.playerName(), team: 'attack' }];
      this.openLobby(mode, true);
    } catch (e) { $('menu-err').textContent = e.message; this.net.close(); }
  }

  async joinGame(code) {
    if (code.length < 4) { $('menu-err').textContent = 'Enter the 5-letter room code.'; return; }
    $('menu-err').textContent = 'Connecting…';
    try {
      this.net.close();
      await this.net.join(code);
      $('menu-err').textContent = '';
      this.localId = this.net.id;
      this.roster = [];
      this.openLobby('coop', false);
      this.net.toHost({ t: 'hello', name: this.playerName() });
    } catch (e) { $('menu-err').textContent = e.message; this.net.close(); }
  }

  broadcastRoster() {
    this.net.sendClients({ t: 'roster', roster: this.roster, mode: this.lobbyMode });
    this.renderRoster();
  }

  switchTeam(id) {
    const p = this.roster.find((r) => r.id === id);
    if (!p || this.running) return;
    p.team = p.team === 'attack' ? 'defend' : 'attack';
    this.broadcastRoster();
  }

  hostStart() {
    const cfg = { pace: this.settings.pace, map: this.lobbyMode === 'pvp' ? 'alder' : this.settings.map, dark: this.settings.dark, mode: this.lobbyMode, seed: (Math.random() * 1e9) | 0, difficulty: this.settings.difficulty, roster: this.roster };
    this.net.sendClients({ t: 'start', cfg });
    this.startMission(cfg);
  }

  // ---------- Networking ----------
  setupNet() {
    const n = this.net;
    n.on('hello', (m, from) => {
      if (!n.isHost) return;
      if (!this.roster.find((r) => r.id === from)) {
        const att = this.roster.filter((r) => r.team === 'attack').length, def = this.roster.length - att;
        this.roster.push({ id: from, name: String(m.name || 'Operator').slice(0, 14), team: this.lobbyMode === 'pvp' && def < att ? 'defend' : 'attack' });
      }
      this.broadcastRoster();
      if (this.running) n.sendTo(from, { t: 'busy' });
      this.hud.toast(`${String(m.name || 'Operator').slice(0, 14)} joined`);
    });
    n.on('peer-leave', (m, from) => {
      this.roster = this.roster.filter((r) => r.id !== from);
      const rem = this.remotes.get(from);
      if (rem) { rem.remove(); this.remotes.delete(from); this.hud.toast(`${rem.name} disconnected`, 'warn'); }
      this.broadcastRoster();
    });
    n.on('team', (m, from) => { if (n.isHost) this.switchTeam(from); });
    n.on('roster', (m) => {
      const mode = cleanMode(m.mode);
      this.roster = cleanRoster(m.roster);
      if (this.lobbyMode !== mode && !this.running) this.openLobby(mode, false);
      else this.renderRoster();
    });
    n.on('busy', () => { $('lobby-wait').textContent = 'Mission in progress. You will join the next one.'; });
    n.on('start', async (m) => { this.lobbyRun = false; const cfg = cleanStart(m.cfg); this.lobbyMode = cfg.mode; await this.useMap(cfg.map); this.startMission(cfg); this.go('clicktoplay'); });
    n.on('lobby', () => { if (!n.isHost) this.openLobby(this.lobbyMode, false); });
    n.on('host-left', () => { this.stopMission(); this.net.close(); this.go('menu'); $('menu-err').textContent = 'The host left the game.'; });
    n.on('st', (m, from) => {
      if (!this.running) return;
      let r = this.remotes.get(from);
      if (!r) {
        const info = this.roster.find((p) => p.id === from);
        if (!info) return;
        r = new Remote(this, from, info.name, info.team);
        this.remotes.set(from, r);
      }
      r.apply(m);
    });
    n.on('shot', (m, from) => this.onRemoteShot(m, from));
    n.on('hitBot', (m, from) => { if (n.isHost && m.hit) this.bots[m.i]?.damage(m.hit, from, this); });
    n.on('hitMe', (m, from) => {
      if (!this.running || !this.local.alive || !m.hit) return;
      this.lastHitBy = m.by || from;
      this.local.takeHit(m.hit);
    });
    n.on('hitShield', (m) => { if (this.running) this.local.shieldHit(m.cal); });
    n.on('dead', (m, from) => {
      const r = this.remotes.get(from);
      if (r) { r.alive = false; if (r.t) r.t.a = 0; }
      this.onPlayerDown(from, m.by);
    });
    n.on('door', (m) => {
      const d = this.map.doors[m.i];
      if (!d) return;
      d.open = m.o; d.swing = m.s;
      if (m.x !== undefined) { this.burstFx(d); if (this.authority) this.startleBehind(d, m.x, m.z); }
      audio.doorSound({ x: d.cx + 0.5, y: 1, z: d.cy + 0.5 }, d.open);
      if (this.authority) this.emitSound({ x: d.cx + 0.5, z: d.cy + 0.5 }, 8, 'door');
    });
    n.on('yell', (m, from) => {
      const r = this.remotes.get(from);
      if (!audio.voice(m.cue || 'police', 'm', { x: m.x, y: 1.6, z: m.z }, { who: 'p' + from })) this.speakAt({ x: m.x, z: m.z }, m.text, 0.9);
      if (this.authority) this.applyYell(from, { x: m.x, z: m.z }, m.y);
      void r;
    });
    n.on('flash', (m, from) => this.grenades.length < 24 && this.throwFlashbang(m.p, m.v, from, false));
    n.on('restrain', (m, from) => { if (n.isHost) this.bots[m.i]?.restrain(this, from); });
    n.on('bots', (m) => { if (!n.isHost) for (const s of m.s) this.bots[s[0]]?.applySnapshot(s); });
    n.on('bev', (m) => { if (!n.isHost && this.bots[m.i]) this.handleBotEvent(m.type, this.bots[m.i], m.by, m.info); });
    n.on('say', (m) => { const b = this.bots[m.i]; if (b) this.speakAt(b.pos, m.text, m.p, m.c, b); });
    n.on('end', (m) => { if (!n.isHost) this.showDebrief(cleanSummary(m.summary)); });
  }

  // ---------- Mission lifecycle ----------
  startMission(cfg) {
    this.stopMission();
    this.lastCfg = cfg;
    this.mode = cfg.mode;
    this.run = !!cfg.run;
    // Dynamic: speed and surprise. Deliberate: slow is smooth, and sprinting gives you away.
    this.dynamic = cfg.mode !== 'goodboy' && (this.run || cfg.mode === 'range' || cfg.pace !== 'deliberate');
    this.unit = this.mode === 'solo' && this.settings.unit === 'fsb' ? 'fsb' : 'swat';
    setUnit(this.unit); audio.setUnit(this.unit);
    this.settings.difficulty = cfg.difficulty || this.settings.difficulty;
    this.roster = cfg.roster;
    this.map.setDark?.(!!cfg.dark);
    for (const d of this.map.doors) { d.open = false; d.amt = 0; d.slam = 0; }
    const me = this.roster.find((r) => r.id === this.localId) || { team: 'attack' };
    this.local.team = me.team;
    const team = this.roster.filter((r) => r.team === me.team);
    const idx = Math.max(0, team.findIndex((r) => r.id === this.localId));
    const sp = this.map.spawns[me.team === 'defend' ? 'defend' : 'attack'];
    const [sx, sz] = sp[idx % sp.length];
    const gb = this.mode === 'goodboy';
    this.local.spawn(sx + 0.5, sz + 0.5, me.team === 'defend' ? Math.random() * 6.28 : this.map.spawnYaw || 0, gb ? { ...GB_KIT, armor: this.gb.carry?.armor || GB_KIT.armor } : this.settings.kit);
    if (gb) this.gbRestore();
    this.clearDebris();
    this.downT = 0; this.flashFx = null;
    if (gb) {
      this.bots = this.map.enemies.map((e, i) => new Bot(i, 'hostile', e.x, e.z, Math.random() * 6.28, { ...GB_SUSPECTS[e.kind], aggr: 0.75, surrender: 0, noSurrender: true }, this.scene));
      this.gbSetup();
    } else if (this.mode === 'range') {
      this.range = new Range(this, YARD_RANGE);
      this.rangeReset();
    } else if (this.mode !== 'pvp') {
      const list = generateMission(this.map, cfg.seed, this.settings.difficulty, this.roster.filter((r) => r.ai).length);
      this.bots = list.map((b, i) => new Bot(i, b.kind, b.x, b.z, b.yaw, b.opts, this.scene));
    }
    for (const p of this.roster) {
      if (p.id === this.localId) continue;
      if (p.ai) {
        const i = this.roster.filter((r) => r.ai).indexOf(p), [mx, mz] = sp[(idx + 1 + i) % sp.length], o = 0.5;
        this.remotes.set(p.id, new Mate(this, p.id, p.name, p.team, i, mx + o, mz + o, this.local.yaw));
      } else this.remotes.set(p.id, new Remote(this, p.id, p.name, p.team));
    }
    const mates = [...this.remotes.values()].filter((r) => r.ai);
    $('spectate').textContent = '';
    this.team = mates.length ? new Team(this, mates) : null;
    this.hud.team(this.team);
    this.rooms = gb || this.mode === 'range' ? [] : this.map.areas.filter((a) => a.kind === 'room').map((area) => ({ area, seen: new Set(), entered: false, cleared: false, clearT: 0, approached: false, funnel: 0 }));
    this.metrics = newMetrics();
    this.tally = { unauth: 0, civHurt: 0, civKilled: 0, hostExecuted: 0 };
    this.missionT = 0; this.runT = 0; this.goT = this.run ? RUN_STANDBY : 0; this.splits = []; this.sweepT = 0;
    this.par = this.run ? Math.round(7 + this.rooms.length * 3.1 + this.bots.filter((b) => b.kind === 'hostile').length * 1.3 + this.bots.filter((b) => b.hostage).length * 5) : 0;
    if (this.run) this.local.frozen = RUN_STANDBY;
    this.running = true; this.ended = false; this.paused = false;
    audio.setRoomTone(true);
    this.winner = null;
    if (this.mode === 'pvp' && me.team === 'attack') this.local.frozen = PVP_SETUP;
    this.hud.show(true);
    this.screen = null;
    showScreen(null);
    if (this.mode === 'range') this.hud.toast('Range hot. N shot timer · Y reset · U hostiles', 'warn');
    else if (gb) this.hud.toast(GB_LEVELS[this.gb.level].obj, 'warn');
    else if (this.run) this.hud.toast(`Stand by. Par ${mmss(this.par)}`, 'warn');
    else this.hud.toast(this.mode === 'pvp' ? (me.team === 'attack' ? 'Hold in the yard. Defenders are setting up.' : `Set up! Attackers breach in ${PVP_SETUP}s`) : (this.bots.some((b) => b.hostage) ? `${this.bots.filter((b) => b.hostage).length} held hostage inside. Stack up.` : 'Stack up. Plan your entry.'), 'warn');
    if (this.mode !== 'pvp' && this.mode !== 'range' && !gb) setTimeout(() => this.coach(this.local.lo.shield ? 'shield' : this.dynamic ? 'run' : 'yell'), 4000);
  }

  // ---------- Range ----------
  async startRange() {
    await this.ready;
    if (this.map !== this.maps.alder && !(await this.useMap('alder'))) return;
    this.startMission({ mode: 'range', seed: 0, roster: [{ id: this.localId, name: this.playerName(), team: 'attack' }] });
    this.lockSoon();
  }
  rangeReset() {
    const L = this.local, s = this.range.spec.spawn;
    L.spawn(s.x, s.z, s.yaw, this.settings.kit);
    this.downT = 0;
  }
  // Four live hostiles in the building behind the lane; again to stand them down.
  rangeWave() {
    const on = this.bots.some((b) => b.active);
    for (const b of this.bots) b.remove(this.scene);
    this.bots = [];
    if (on) { this.hud.toast('Hostiles off'); return; }
    const list = generateMission(this.map, (Math.random() * 1e9) | 0, this.settings.difficulty).filter((b) => b.kind === 'hostile' && !(b.opts.holds >= 0)).slice(0, 4);
    this.bots = list.map((b, i) => new Bot(i, 'hostile', b.x, b.z, b.yaw, { ...b.opts, patrol: true, patrolPts: this.map.areas.map((a) => a.center) }, this.scene));
    this.hud.toast(`${list.length} hostiles in the building`, 'bad');
  }
  updateRange(dt) {
    const L = this.local, R = this.range, I = this.input;
    R.update(dt);
    if (I.hit('KeyN')) R.startDrill();
    if (I.hit('KeyU')) this.rangeWave();
    if (I.hit('KeyY')) { R.reset(); this.clearDebris(); this.hud.toast('Range reset'); }
    // Endless ammunition, and quiet seconds put you back on your feet.
    for (const g of Object.values(L.lo.guns)) if (!g.pouch.some((n) => n > 0)) g.pouch = g.pouch.map(() => g.cap);
    if (L.hp < (this._rangeHp ?? 100)) this._hurtT = 0;
    this._hurtT = (this._hurtT || 0) + dt;
    if (L.alive && this._hurtT > 4 && L.hp < 100) { L.body.stopBleeding?.(); L.body.hp = Math.min(100, L.body.hp + dt * 12); }
    this._rangeHp = L.hp;
    if (!L.alive && L.deadT > 4.5) this.rangeReset();
  }

  stopMission() {
    if (this.range) { this.range.dispose(); this.range = null; }
    for (const b of this.bots) b.remove(this.scene);
    this.bots = [];
    for (const r of this.remotes.values()) r.remove();
    this.remotes.clear();
    this.team = null;
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.grenades = [];
    for (const p of this.pickups || []) this.scene.remove(p.mesh);
    this.pickups = [];
    for (const p of this.gore || []) this.scene.remove(p.mesh);
    this.gore = []; this.spurts = [];
    this.running = false;
    audio.setRoomTone(false);
  }

  endMission(result) {
    if (this.ended) return;
    const summary = this.buildSummary(result);
    if (this.net.isHost) this.net.sendClients({ t: 'end', summary });
    this.showDebrief(summary);
  }

  buildSummary(result) {
    const hostiles = this.bots.filter((b) => b.kind === 'hostile'), civs = this.bots.filter((b) => b.kind === 'civilian' && !b.hostage), held = this.bots.filter((b) => b.hostage);
    const officers = this.roster.filter((r) => this.mode !== 'pvp' || r.team === 'attack');
    const downIds = new Set([...(this.local.alive ? [] : [this.localId]), ...[...this.remotes.values()].filter((r) => !r.alive).map((r) => r.id)]);
    return {
      result, mode: this.mode, time: this.missionT, difficulty: this.settings.difficulty,
      hostiles: hostiles.length,
      arrested: hostiles.filter((b) => b.state === 'restrained' || (this.run && b.state === 'surrender')).length,
      neutralized: hostiles.filter((b) => b.state === 'dead').length,
      civs: civs.length,
      hostages: held.length,
      hostSaved: held.filter((b) => b.state === 'freed' || (this.run && b.alive)).length,
      hostKilled: held.filter((b) => b.state === 'dead').length,
      hostExecuted: this.tally.hostExecuted,
      civSecured: civs.filter((b) => b.state === 'restrained' || (this.run && b.alive)).length,
      civKilled: civs.filter((b) => b.state === 'dead').length,
      unauth: this.tally.unauth, civHurt: this.tally.civHurt,
      officers: officers.length,
      officersDown: officers.filter((o) => downIds.has(o.id)).length,
      run: this.run, runT: this.runT, par: this.par, splits: this.splits, doors: this.metrics.bursts || 0,
      winner: this.winner,
      down: [...downIds],
    };
  }

  showDebrief(sum) {
    this.ended = true;
    this.running = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.show(false);
    if (sum.run) this.saveBest(sum);
    renderDebrief($('debrief-body'), this.debriefData(sum));
    $('db-again').textContent = this.mode === 'solo' ? 'Run it again' : this.net.isHost ? 'Back to lobby' : 'Wait in lobby';
    this.stopMission();
    this.go('debrief');
  }

  // Final time is the clock plus penalties; gold, silver and bronze sit either side of par.
  runScore(s) {
    const slips = s.unauth + s.civHurt + s.civKilled + s.hostKilled * 2 + this.metrics.ff, pen = slips * 5 + s.officersDown * 10, time = s.runT + pen;
    const medal = s.result !== 'complete' ? 'No time' : time <= s.par * 0.75 ? 'Gold' : time <= s.par ? 'Silver' : time <= s.par * 1.4 ? 'Bronze' : 'Finished';
    return { pen, time, medal };
  }
  saveBest(s) {
    const r = this.runScore(s), key = this.map.layout, all = bests(), old = all[key];
    this.newBest = s.result === 'complete' && (!old || r.time < old.time);
    this.oldBest = old;
    if (this.newBest) { all[key] = { time: r.time, medal: r.medal }; try { localStorage.setItem(BEST_KEY, JSON.stringify(all)); } catch { /* private window */ } }
  }

  debriefData(s) {
    const m = this.metrics;
    const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const entries = m.entries.map((e) => {
      let verdict;
      if (e.cleared) verdict = 'Already cleared by your team.';
      else if (e.seen >= 0.6 && e.funnel <= 1) verdict = 'Textbook. You cleared most of it from outside and moved straight through.';
      else if (e.seen < 0.3 && e.funnel > 1.5) verdict = 'Went in blind and stalled in the door. That is the worst combination.';
      else if (e.seen < 0.3) verdict = 'Went in blind. Slice the pie from outside before committing.';
      else if (e.funnel > 2) verdict = 'Stopped in the doorway, the fatal funnel. Commit and move through.';
      else verdict = 'Acceptable. Work more of the room from outside next time.';
      return { ...e, verdict };
    });
    const live = entries.filter((e) => !e.cleared);
    const avgSeen = live.length ? live.reduce((a, e) => a + e.seen, 0) / live.length : 0;
    const avgFunnel = live.length ? live.reduce((a, e) => a + e.funnel, 0) / live.length : 0;
    const acc = m.shots ? m.hits / m.shots : 0;
    const shooting = [['Rounds fired', m.shots], ['Hits', `${m.hits} (${Math.round(acc * 100)}%)`], ['Headshots', m.headshots], ['Times hit', m.hitsTaken], ['Peak heart rate', `${Math.round(m.peakHr || 72)} bpm`], ['Flashbangs used', `${m.flashUsed}, stunned ${m.flashStuns}`], ['Commands shouted', m.yells]];
    if (m.ff) shooting.push(['Friendly fire hits', m.ff]);
    const advice = [];
    if (live.length && avgSeen < 0.4) advice.push('<b>Slice the pie.</b> On average you had seen less than 40% of a room before stepping in. Stop 1.5–2 m back from the door and move sideways in small steps, clearing one slice at a time, leaning with Q/E. Everything you clear from outside is something that can\'t surprise you inside.');
    if (live.length && avgFunnel > 1.5) advice.push(`<b>Get out of the doorway.</b> You spent an average of ${avgFunnel.toFixed(1)} s in doorways. Decide your direction before you reach the door, then go through in one motion and take your corner.`);
    if (m.sprintSteps > 6 && !this.dynamic) advice.push('<b>Noise.</b> You sprinted inside the building. Suspects heard you coming and turned to face the door. Walk, or crouch-walk near uncleared rooms.');
    if (s.unauth > 0) advice.push('<b>Use of force.</b> Someone who has surrendered or is unarmed is not a threat. Keep your muzzle on them, but restrain them instead of shooting.');
    if (m.kills > 0 && m.arrests === 0 && this.mode !== 'pvp') advice.push('<b>Verbal commands.</b> You neutralized suspects but arrested none. Shout (V) the moment you have a muzzle on someone, especially after a flashbang. Arrests score higher.');
    if (m.flashUsed === 0 && this.mode !== 'pvp') advice.push('<b>Flashbangs.</b> You didn\'t use any. Before entering an uncleared room, open the door, throw deep (G), turn away, then enter right after the bang. Stunned suspects can\'t fight back and usually surrender.');
    if ((m.peakHr || 0) > 175) advice.push(`<b>Stress.</b> Your heart rate peaked at ${Math.round(m.peakHr)} bpm. Above about 175, hearing shuts down and vision tunnels; fine motor skills are already going at 115. Slow your breathing between rooms (in four, hold four, out four) and let the stack settle before the next door.`);
    if (m.hitsTaken >= 3) advice.push(`<b>Exposure.</b> You were hit ${m.hitsTaken} times. Fight from cover. Crouch behind furniture, lean instead of stepping out, and don't stand in a lit doorway.`);
    if (s.hostKilled) advice.push('<b>Hostages.</b> Once a hostage taker sees you, his patience runs out in seconds. Flash the room and shoot while he is stunned, take the head shot over the hostage, or shout (V) to buy time. Shots that miss him use it up faster.');
    if (s.civs && s.civSecured < s.civs - s.civKilled) advice.push('<b>Civilians.</b> Everyone in the building gets restrained until identified, civilians included. Shout, then hold F.');
    if (m.shots > 10 && acc < 0.25) advice.push('<b>Accuracy.</b> Under 25% of your shots hit. Stop moving before you shoot, aim (RMB), and fire controlled pairs instead of spraying.');
    if (s.run && s.splits.length) { const slow = s.splits.reduce((a, b) => (b.t > a.t ? b : a)); if (slow.t > 5) advice.unshift(`<b>${esc(slow.name)} cost you ${slow.t.toFixed(1)} s.</b> Pick your corner before you reach the door, and let the officer behind you take the other one.`); }
    if (!advice.length) advice.push('Clean run. Next, try Elite difficulty, or run it with a partner and practice criss-cross and button-hook entries on the center-fed rooms.');

    if (s.mode === 'pvp') {
      const won = s.winner === this.local.team;
      return {
        title: s.result === 'aborted' ? 'Round aborted' : won ? 'Victory' : 'Defeat',
        subtitle: `${s.winner === 'attack' ? 'Attackers' : 'Defenders'} win · ${mm(s.time)}`,
        outcome: [['Your team', this.local.team === 'attack' ? 'Attack' : 'Defend'], ['Your eliminations', m.pvpKills], ['Survived', s.down.includes(this.localId) ? 'No' : 'Yes', s.down.includes(this.localId) ? 'bad' : 'good']],
        shooting, entries, advice,
      };
    }
    if (s.run) {
      const R = this.runScore(s), done = s.result === 'complete';
      return {
        title: done ? R.medal === 'Finished' ? 'Run complete' : `${R.medal} run` : s.result === 'failed' ? 'Run over: team down' : 'Run aborted', grade: { Gold: 'A', Silver: 'B', Bronze: 'C', Finished: 'D' }[R.medal] || 'F', score: null, mark: done ? mmss(R.time) : '—',
        subtitle: `${placeName(this.map.layout)} · par ${mmss(s.par)}${done ? this.newBest ? ' · new best' : this.oldBest ? ` · best ${mmss(this.oldBest.time)}` : '' : ''}`,
        outcome: [['Time on the clock', mmss(s.runT)], ['Penalties', R.pen ? `+${R.pen} s` : 'None', R.pen ? 'bad' : 'good'], ['Doors burst', s.doors], ['Suspects stopped', `${s.neutralized + s.arrested} / ${s.hostiles}`], ...(s.hostages ? [['Hostages alive', `${s.hostSaved} / ${s.hostages}`, s.hostSaved === s.hostages ? 'good' : 'bad']] : []), ['Wrong people hit', s.unauth + s.civHurt + s.civKilled, s.unauth + s.civHurt + s.civKilled ? 'bad' : 'good'], ['Officers down', `${s.officersDown} / ${s.officers}`, s.officersDown ? 'bad' : 'good']],
        shooting, splits: s.splits, entries, advice,
      };
    }
    const sus = (30 * (s.arrested + 0.5 * s.neutralized)) / Math.max(1, s.hostiles);
    const civ = s.civs ? (20 * s.civSecured) / s.civs : 20;
    const surv = (15 * (s.officers - s.officersDown)) / Math.max(1, s.officers);
    const inj = 10 * Math.max(0, 1 - m.hitsTaken / 5);
    const done = s.result === 'complete' ? 15 : 0;
    const tac = live.length ? 10 * live.reduce((a, e) => a + 0.5 * clamp(e.seen / 0.6, 0, 1) + 0.5 * clamp((2.5 - e.funnel) / 1.5, 0, 1), 0) / live.length : 0;
    const pen = 10 * s.unauth + 5 * s.civHurt + 15 * s.civKilled + 10 * m.ff + 20 * (s.hostExecuted || 0);
    const score = clamp(Math.round(sus + civ + surv + inj + done + tac - pen), 0, 100);
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 45 ? 'D' : 'F';
    const title = { complete: 'Mission complete', failed: 'Mission failed: team down', aborted: 'Mission aborted' }[s.result];
    return {
      title, grade, score, mark: `${score}/100`,
      subtitle: `${mm(s.time)} · ${s.difficulty[0].toUpperCase() + s.difficulty.slice(1)} difficulty`,
      outcome: [
        ['Suspects arrested', `${s.arrested} / ${s.hostiles}`, s.arrested ? 'good' : ''],
        ['Suspects neutralized', s.neutralized],
        ['Suspects unaccounted', s.hostiles - s.arrested - s.neutralized, s.hostiles - s.arrested - s.neutralized ? 'warn' : ''],
        ...(s.hostages ? [['Hostages rescued', `${s.hostSaved} / ${s.hostages}`, s.hostSaved === s.hostages ? 'good' : 'bad']] : []),
        ['Civilians secured', `${s.civSecured} / ${s.civs}`, s.civSecured === s.civs ? 'good' : 'warn'],
        ['Civilians injured / killed', `${s.civHurt} / ${s.civKilled}`, s.civHurt + s.civKilled ? 'bad' : 'good'],
        ['Unauthorized force', s.unauth, s.unauth ? 'bad' : 'good'],
        ['Officers down', `${s.officersDown} / ${s.officers}`, s.officersDown ? 'bad' : 'good'],
      ],
      shooting, entries, advice,
    };
  }

  // ---------- Combat ----------
  // First character volume along a ray. A shield that fails to stop the round lets it through to the body.
  traceCharacters(o, d, maxT, list, cal) {
    let best = null;
    for (const it of list) {
      let h = rayVsHitbox(o, d, maxT, it.hb);
      if (h && h.zone === 'shield' && Math.random() >= stopChance(SHIELDS[h.shield].level, CALIBERS[cal].pen)) h = rayVsHitbox(o, d, maxT, it.hb, true);
      if (h && (!best || h.t < best.t)) best = { ...h, ref: it.ref };
    }
    return best;
  }

  fireBullet(shooterId, o, d, def) {
    this.post.addHaze(0.05);
    const wall = this.map.castRay(o, d, 150);
    const maxT = wall ? wall.t : 150;
    const list = [];
    for (const b of this.bots) if (b.alive) list.push({ hb: b.hitbox(), ref: b });
    for (const r of this.remotes.values()) if (r.alive) list.push({ hb: hitboxFor(r.target()), ref: r });
    let best = this.traceCharacters(o, d, maxT, list, def.cal);
    if (this.range) this.range.shot();
    const tgt = this.range ? this.range.trace(o, d, best ? best.t : maxT) : null;
    if (tgt) best = null;
    const endT = tgt ? tgt.distance : best ? best.t : maxT;
    const end = { x: o.x + d.x * endT, y: o.y + d.y * endT, z: o.z + d.z * endT };
    let kind = null, nrm = null;
    if (tgt) this.range.hit(tgt);
    else if (best && best.zone === 'shield') {
      kind = 'shield';
      this.shieldFx(end);
      if (best.ref instanceof Remote) this.net.sendTo(best.ref.id, { t: 'hitShield', cal: def.cal, by: this.localId });
    } else if (best) {
      kind = 'body';
      this.metrics.hits++;
      if (best.zone === 'head') this.metrics.headshots++;
      const hit = { zone: best.zone, side: best.side, face: best.face, facing: best.facing, cal: def.cal };
      let res = null;
      if (best.ref instanceof Bot) {
        if (this.authority) res = best.ref.damage(hit, shooterId, this);
        else this.net.toHost({ t: 'hitBot', i: best.ref.id, hit });
      } else {
        if (best.ref.team === this.local.team) this.metrics.ff++;
        if (best.ref.ai) best.ref.takeHit(hit, this.localId);
        else this.net.sendTo(best.ref.id, { t: 'hitMe', hit, by: this.localId });
      }
      if (res && res.stopped) kind = 'armor';
      this.bodyHitFx(end, d, kind);
    } else if (wall) {
      kind = wall.kind === 'door' ? 'door' : 'wall';
      nrm = [wall.nx, wall.ny, wall.nz];
      this.addDecal(end, wall);
      audio.impact(end, kind);
    }
    this.addTracer(o, end, 0.35);
    if (this.authority) this.suppressAlong(o, end, best && best.ref);
    if (this.net.online) this.net.send({ t: 'shot', o: r3(o), e: r3(end), d: r3(d), w: def.sound, k: kind, n: nrm });
  }

  // Rounds that crack close past a suspect's head keep him down.
  suppressAlong(o, e, hitRef) {
    const dx = e.x - o.x, dy = e.y - o.y, dz = e.z - o.z, l2 = dx * dx + dy * dy + dz * dz;
    if (l2 < 1e-6) return;
    for (const b of this.bots) {
      if (b === hitRef || !b.active) continue;
      const p = b.eye();
      const t = clamp(((p.x - o.x) * dx + (p.y - o.y) * dy + (p.z - o.z) * dz) / l2, 0, 1);
      const dd = Math.hypot(o.x + dx * t - p.x, o.y + dy * t - p.y, o.z + dz * t - p.z);
      if (dd < 1.2 && t > 0.05) b.suppress(1 - dd / 1.2);
    }
  }

  botShoot(bot, o, d, w, wname, pellet = 0) {
    const wall = this.map.castRay(o, d, 150);
    const maxT = wall ? wall.t : 150;
    const best = this.traceCharacters(o, d, maxT, this._targets.map((t) => ({ hb: hitboxFor(t), ref: t })), w.cal);
    const endT = best ? best.t : maxT;
    const end = { x: o.x + d.x * endT, y: o.y + d.y * endT, z: o.z + d.z * endT };
    let kind = null, nrm = null;
    const mine = best && best.ref.id === this.localId;
    if (best && best.zone === 'shield') {
      kind = 'shield';
      this.shieldFx(end);
      if (mine) this.local.shieldHit(w.cal);
      else this.net.sendTo(best.ref.id, { t: 'hitShield', cal: w.cal, by: 'bot' });
    } else if (best) {
      kind = 'body';
      const hit = { zone: best.zone, side: best.side, face: best.face, facing: best.facing, cal: w.cal };
      if (mine) { this.lastHitBy = 'bot'; this.local.takeHit(hit); }
      else if (this.remotes.get(best.ref.id)?.ai) this.remotes.get(best.ref.id).takeHit(hit, 'bot');
      else this.net.sendTo(best.ref.id, { t: 'hitMe', hit, by: 'bot' });
      this.bodyHitFx(end, d, kind);
    } else if (wall) {
      kind = wall.kind === 'door' ? 'door' : 'wall';
      nrm = [wall.nx, wall.ny, wall.nz];
      this.addDecal(end, wall);
    }
    if (!pellet) {
      audio.gunshot(w.sound, o);
      this.addMuzzle(o);
      if (wname !== 'shotgun') this.ejectFrom(o, d, wname === 'pistol');
    }
    this.addTracer(o, end, 0.5);
    this.nearMiss(o, end, mine, !pellet);
    if (this.net.online) this.net.sendClients({ t: 'shot', o: r3(o), e: r3(end), d: r3(d), w: w.sound, k: kind, n: nrm, bot: 1, i: bot.id, p: pellet });
  }

  // An AI officer's round. Returns false, unfired, if it would have hit anyone but an armed suspect.
  mateShoot(mate, o, d, def) {
    const wall = this.map.castRay(o, d, 150), maxT = wall ? wall.t : 150, list = [];
    for (const b of this.bots) if (b.alive) list.push({ hb: b.hitbox(), ref: b });
    for (const t of this._targets) if (t.id !== mate.id) list.push({ hb: hitboxFor(t), ref: t });
    const best = this.traceCharacters(o, d, maxT, list, def.cal);
    if (best && !(best.ref instanceof Bot && best.ref.active)) return false;
    const endT = best ? best.t : maxT, end = { x: o.x + d.x * endT, y: o.y + d.y * endT, z: o.z + d.z * endT };
    this.post.addHaze(0.05);
    audio.gunshot(def.sound, o);
    if (mate.rig) rigFired(mate.rig);
    this.addMuzzle(o); this.ejectFrom(o, d, false);
    if (best) {
      const res = best.ref.damage({ zone: best.zone, side: best.side, face: best.face, facing: best.facing, cal: def.cal }, mate.id, this);
      this.bodyHitFx(end, d, res && res.stopped ? 'armor' : 'body');
    } else if (wall) { this.addDecal(end, wall); audio.impact(end, wall.kind === 'door' ? 'door' : 'wall'); }
    this.addTracer(o, end, 0.35);
    this.nearMiss(o, end, false, true);
    this.suppressAlong(o, end, best && best.ref);
    this.emitSound(o, 45, 'shot');
    return true;
  }

  onRemoteShot(m, from) {
    if (!this.running) return;
    const o = v3(m.o), e = v3(m.e), d = m.d ? v3(m.d) : null;
    const shooter = m.bot ? this.bots[m.i] : this.remotes.get(from);
    if (!m.p) {
      audio.gunshot(m.w, o);
      if (shooter?.rig) rigFired(shooter.rig);
      this.addMuzzle(o);
      if (d && m.w !== 'shotgun') this.ejectFrom(o, d, m.w === 'pistol' || m.w === 'glock');
    }
    this.addTracer(o, e, m.bot ? 0.5 : 0.35);
    if (m.k === 'body' || m.k === 'armor') this.bodyHitFx(e, d || { x: 0, y: 0, z: 0 }, m.k);
    else if (m.k === 'shield') this.shieldFx(e);
    else if (m.k) this.addDecal(e, { nx: m.n[0], ny: m.n[1], nz: m.n[2] });
    this.nearMiss(o, e, false, !m.p);
    if (this.authority && !m.bot) { this.emitSound(o, 45, 'shot', from); this.suppressAlong(o, e, null); }
  }

  // Someone else's shot: the report hits your ears, and a round passing close cracks and makes you flinch.
  nearMiss(o, e, wasHit, report = true) {
    const L = this.local;
    if (!L.alive) return;
    const p = L.eyePos();
    if (report) L.earDose(0.8 / (1 + ((o.x - p.x) ** 2 + (o.z - p.z) ** 2) / 6));
    if (wasHit) return;
    const dx = e.x - o.x, dy = e.y - o.y, dz = e.z - o.z;
    const l2 = dx * dx + dy * dy + dz * dz;
    const t = clamp(((p.x - o.x) * dx + (p.y - o.y) * dy + (p.z - o.z) * dz) / l2, 0, 1);
    const cx = o.x + dx * t, cy = o.y + dy * t, cz = o.z + dz * t;
    const miss = Math.hypot(cx - p.x, cy - p.y, cz - p.z);
    if (miss < 0.9 && t > 0.02 && t < 0.98) { audio.crack({ x: cx, y: cy, z: cz }); L.nearMiss(1 - miss / 0.9); }
    else if (Math.hypot(o.x - p.x, o.z - p.z) < 15) L.addStress(0.04);
  }

  targets() { return this._targets; }
  buildTargets() {
    const L = this.local, arr = [];
    if (L.alive && this.running) arr.push({ id: this.localId, x: L.pos.x, z: L.pos.z, yaw: L.yaw, crouch: L.crouch, lean: L.lean, speed: L.speed, flashlight: L.flashlight || L.shieldLight > 0, strobe: L.shieldLight === 2, alive: true, team: L.team, shield: L.shieldMode ? L.lo.shield : null, shieldSide: L.shieldMode === 2 });
    for (const r of this.remotes.values()) if (r.alive && r.t) arr.push(r.target());
    this._targets = arr;
  }
  solidCharacters() {
    const out = [];
    for (const b of this.bots) if (b.alive) out.push({ x: b.pos.x, z: b.pos.z, yields: b.kind === 'civilian' || ['captive', 'freed', 'restrained', 'cower', 'comply', 'surrender'].includes(b.state) });
    for (const r of this.remotes.values()) if (r.alive) out.push({ x: r.x, z: r.z, yields: r.ai });
    return out;
  }

  emitSound(pos, radius, kind) {
    if (!this.authority) return;
    for (const b of this.bots) b.hear(pos, radius, kind, this);
  }

  toggleDoor(door, x, z, by) {
    if (door.open) {
      // Don't slam a door on someone standing in it.
      const inCell = (px, pz) => Math.floor(px) === door.cx && Math.floor(pz) === door.cy;
      if (inCell(this.local.pos.x, this.local.pos.z) || this.bots.some((b) => b.alive && inCell(b.pos.x, b.pos.z)) || [...this.remotes.values()].some((r) => inCell(r.x, r.z))) return;
    }
    this.map.setDoor(door, !door.open, x, z);
    audio.doorSound({ x: door.cx + 0.5, y: 1, z: door.cy + 0.5 }, door.open);
    this.emitSound({ x: door.cx + 0.5, z: door.cy + 0.5 }, 8, 'door');
    if (this.net.online) this.net.send({ t: 'door', i: door.i, o: door.open, s: door.swing });
  }

  // Shoulder through at a run.
  burstDoor(door, x, z) {
    this.map.setDoor(door, true, x, z);
    door.slam = 0.4; door.amt = Math.max(door.amt, 0.72);
    this.metrics.bursts = (this.metrics.bursts || 0) + 1;
    this.burstFx(door);
    this.emitSound({ x: door.cx + 0.5, z: door.cy + 0.5 }, 13, 'door');
    if (this.authority) this.startleBehind(door, x, z);
    if (this.net.online) this.net.send({ t: 'door', i: door.i, o: true, s: door.swing, x, z });
  }
  burstFx(d) {
    const p = { x: d.cx + 0.5, y: 1.05, z: d.cy + 0.5 };
    audio.doorBurst(p);
    for (let i = 0; i < 3; i++) this.addSmoke({ x: p.x + (Math.random() - 0.5) * 0.7, y: 0.5 + i * 0.6, z: p.z + (Math.random() - 0.5) * 0.7 }, 0.4, 0x9a8f7e, 0.9);
    this.post.addHaze(0.08);
  }
  // Speed, surprise: anyone who can see the door flinches before they can do anything about it.
  startleBehind(door, x, z) {
    const c = { x: door.cx + 0.5, y: 1.4, z: door.cy + 0.5 }, from = door.ns ? Math.sign(z - c.z) : Math.sign(x - c.x);
    for (const b of this.bots) {
      if (!b.alive) continue;
      const far = door.ns ? Math.sign(b.pos.z - c.z) !== from : Math.sign(b.pos.x - c.x) !== from, d = Math.hypot(b.pos.x - c.x, b.pos.z - c.z);
      if (far && d < 9 && this.map.los(b.eye(), { x: c.x + (door.ns ? 0 : -from * 0.6), y: 1.4, z: c.z + (door.ns ? -from * 0.6 : 0) })) b.startle(1 - d / 14, this);
    }
  }

  interactTarget(p) {
    const eye = p.eyePos();
    for (const b of this.bots) {
      if (!b.alive || !['surrender', 'comply', 'cower', 'captive'].includes(b.state)) continue;
      if (b.state === 'captive' && this.bots.some((c) => c.holds === b.id && c.state === 'holding')) continue;
      const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.7 && Math.abs(angDiff(p.yaw, yawTo(dx, dz))) < 0.7) return { kind: 'restrain', bot: b, label: b.state === 'captive' ? '[HOLD F] CUT HOSTAGE LOOSE' : `[HOLD F] RESTRAIN ${b.kind === 'hostile' ? 'SUSPECT' : 'CIVILIAN'}` };
    }
    const d = dirFromAngles(p.yaw, 0, { x: 0, y: 0, z: 0 });
    for (let s = 0.3; s <= 1.8; s += 0.25) {
      const px = eye.x + d.x * s, pz = eye.z + d.z * s;
      if (this.map.wallAt(px, pz)) break;
      const door = this.map.doorNear(px, pz);
      if (door) return { kind: 'door', door, label: door.open ? '[F] CLOSE DOOR' : '[F] OPEN DOOR' };
    }
    return null;
  }

  restrain(bot, by) {
    if (this.authority) bot.restrain(this, by);
    else this.net.toHost({ t: 'restrain', i: bot.id });
  }

  yell(id, pos, yaw) {
    const lines = ['Police! Show me your hands!', 'Police! Get on the ground!', 'Drop the weapon! Do it now!', 'Police! Don\'t move!'];
    const text = lines[Math.floor(Math.random() * lines.length)];
    // Someone's holding a hostage in front of you: talk to him instead of barking the warrant.
    const standoff = this.bots.some((b) => b.state === 'holding' && b.standT !== 0 && Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z) < 14 && this.map.los({ x: pos.x, y: 1.6, z: pos.z }, b.eye()));
    const cue = standoff ? 'police_hostage' : 'police';
    if (!audio.voice(cue, 'm', null, { who: 'me', gain: 0.9 })) audio.speak(text, { pitch: 0.85, rate: 1.2, force: true });
    this.metrics.yells++;
    if (this.net.online) this.net.send({ t: 'yell', x: pos.x, z: pos.z, y: yaw, text, cue });
    if (this.authority) this.applyYell(id, pos, yaw);
  }

  applyYell(id, pos, yaw) {
    const near = this._targets.filter((t) => Math.hypot(t.x - pos.x, t.z - pos.z) < 8).length;
    for (const b of this.bots) {
      const aimed = Math.abs(angDiff(yaw, yawTo(b.pos.x - pos.x, b.pos.z - pos.z))) < 0.2;
      b.onYell({ id, x: pos.x, z: pos.z }, this, aimed, near);
    }
    this.emitSound(pos, 15, 'yell');
  }

  speakAt(pos, text, pitch, cue, bot) {
    if (!text) return;
    const sex = bot?.rig?.who === 'megan' ? 'f' : 'm';
    if (cue && audio.voice(cue, sex, { x: pos.x, y: 1.3, z: pos.z }, { who: bot ? bot.id : null })) return;
    const d = Math.hypot(pos.x - this.camera.position.x, pos.z - this.camera.position.z);
    if (d < 20) audio.speak(text, { pitch, volume: clamp(1 - d / 22, 0.15, 1) });
  }

  botSay(bot, text, pitch, cue) {
    this.speakAt(bot.pos, text, pitch, cue, bot);
    if (this.net.isHost) this.net.sendClients({ t: 'say', i: bot.id, text, p: pitch, c: cue });
  }

  botEvent(type, bot, by, info) {
    this.handleBotEvent(type, bot, by, info);
    if (this.net.isHost) this.net.sendClients({ t: 'bev', type, i: bot.id, by, info });
  }

  handleBotEvent(type, bot, by, info = {}) {
    if (type === 'killed') audio.hush(bot.id);
    if (type === 'killed' || type === 'downed' || type === 'surrender') this.dropGun(bot);
    if (this.mode === 'goodboy') {
      if (type === 'killed') {
        this.addPool(bot.pos);
        if (by === this.localId) { this.metrics.kills++; this.gbKillTotal = (this.gbKillTotal || 0) + 1; }
        if (info.zone === 'head') this.gbHeadshot(bot);
        this.hud.toast(bot.boss ? 'Vance is dead.' : 'Down.', bot.boss ? 'good' : '');
      }
      return;
    }
    const mine = by === this.localId;
    const hostile = bot.kind === 'hostile';
    if (type === 'standoff') { this.hud.toast('HOSTAGE! He has a gun to their head', 'bad'); this.coach('standoff'); }
    else if (type === 'rescued') { this.hud.toast('Hostage rescued', 'good'); if (mine) audio.voice('police_secure', 'm', null, { who: 'me', gain: 0.9 }); }
    else if (type === 'surrender') { this.hud.toast('Suspect surrendering', 'good'); this.coach('surrender'); }
    else if (type === 'downed') { this.hud.toast('Suspect down, weapon dropped', 'good'); this.coach('downed'); }
    else if (type === 'comply') this.hud.toast('Civilian complying', 'good');
    else if (type === 'restrained') { this.hud.toast(hostile ? 'Suspect arrested' : 'Civilian secured', 'good'); if (mine) this.metrics.arrests++; }
    else if (type === 'rearmed') { this.hud.toast('A surrendered suspect re-armed!', 'bad'); this.coach('rearmed'); }
    else if (type === 'killed' || type === 'wounded') {
      const killed = type === 'killed';
      if (killed) this.addPool(bot.pos);
      if (hostile && info.wasArmed && !info.wasSurrendered) {
        if (killed) { this.hud.toast('Suspect neutralized'); if (mine) this.metrics.kills++; }
      } else if (hostile) {
        this.hud.toast('Unauthorized use of force', 'bad');
        if (mine) this.metrics.unauth++;
        if (this.authority) this.tally.unauth++;
      } else if (bot.hostage && info.executed) {
        this.hud.toast('He shot the hostage', 'bad');
        if (this.authority) this.tally.hostExecuted++;
      } else {
        const who = bot.hostage ? 'Hostage' : 'Civilian';
        this.hud.toast(killed ? who + ' killed' : who + ' injured', 'bad');
        if (mine) this.metrics.civHarm++;
        if (this.authority) killed ? this.tally.civKilled++ : this.tally.civHurt++;
      }
    }
  }

  // What a wound does to you, said once.
  onLocalWound(res) {
    const H = this.hud;
    if (res.stopped) H.toast(res.ribs ? 'Plate held, but a rib cracked' : res.zone === 'head' ? 'Helmet stopped it' : 'Armour stopped it: winded', 'warn');
    else if (res.limb === 'legL' || res.limb === 'legR') H.toast(this.local.body.legsOut === 2 ? "Both legs hit: you can't stand" : "Leg hit: you can't run", 'bad');
    else if (res.limb) H.toast('Arm hit: your aim is shaking', 'bad');
    else H.toast(res.zone === 'thorax' ? 'Hit in the chest' : 'Hit in the stomach', 'bad');
    if (!res.stopped) setTimeout(() => this.coach('bleeding'), 900);
  }

  onLocalDeath() {
    this.hud.toast('You are down', 'bad');
    if (this.net.online) this.net.send({ t: 'dead', by: this.lastHitBy });
    this.onPlayerDown(this.localId, this.lastHitBy);
  }

  onPlayerDown(id, by) {
    const nameOf = (pid) => (pid === 'bot' ? 'Suspect' : this.roster.find((r) => r.id === pid)?.name || 'Unknown');
    if (id !== this.localId) this.hud.toast(`${nameOf(id)} is down${by && by !== 'bot' ? ' (' + nameOf(by) + ')' : ''}`, 'bad');
    if (by === this.localId && id !== this.localId) {
      const victim = this.roster.find((r) => r.id === id);
      if (victim && victim.team !== this.local.team) this.metrics.pvpKills++;
    }
  }

  // ---------- Flashbangs ----------
  throwFlashbang(p, v, owner, isLocal) {
    if (!this.running) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 8), new THREE.MeshStandardMaterial({ color: 0x3d4a30, roughness: 0.6 }));
    this.scene.add(mesh);
    this.grenades.push({ pos: { ...p }, vel: { ...v }, fuse: 1.5, mesh, owner, isLocal });
    if (isLocal) {
      this.metrics.flashUsed++;
      if (this.net.online) this.net.send({ t: 'flash', p, v });
      audio.click(null, 2200, 0.3);
    }
  }

  grenadeBlocked(x, y, z) { return this.map.solidAt(x, y, z); }

  updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      const steps = 3, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        g.vel.y -= 9.8 * h;
        const nx = g.pos.x + g.vel.x * h;
        if (this.grenadeBlocked(nx, g.pos.y, g.pos.z)) { if (Math.abs(g.vel.x) > 1) audio.grenadeBounce(g.pos); g.vel.x *= -0.4; } else g.pos.x = nx;
        const nz = g.pos.z + g.vel.z * h;
        if (this.grenadeBlocked(g.pos.x, g.pos.y, nz)) { if (Math.abs(g.vel.z) > 1) audio.grenadeBounce(g.pos); g.vel.z *= -0.4; } else g.pos.z = nz;
        const ny = g.pos.y + g.vel.y * h;
        const floorY = this.map.surfaceY(g.pos.x, g.pos.z, g.pos.y + 0.1) + 0.04;
        if (ny < floorY) {
          if (g.vel.y < -1.5) audio.grenadeBounce(g.pos);
          g.pos.y = floorY; g.vel.y = -g.vel.y * 0.3; g.vel.x *= 0.65; g.vel.z *= 0.65;
        } else if (ny > this.map.ceilAt(g.pos.x, g.pos.z) - 0.05) { g.vel.y = -Math.abs(g.vel.y) * 0.3; }
        else g.pos.y = ny;
      }
      g.mesh.position.set(g.pos.x, g.pos.y, g.pos.z);
      g.mesh.rotation.x += dt * 8;
      g.fuse -= dt;
      if (g.fuse <= 0) {
        this.explodeFlash(g);
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  explodeFlash(g) {
    const p = { x: g.pos.x, y: Math.max(0.2, g.pos.y), z: g.pos.z };
    audio.flashbang(p);
    this.post.addHaze(0.7);
    const light = this.bangLight;
    light.position.set(p.x, p.y + 0.2, p.z);
    light.intensity = 400;
    this.fx.push({ life: 0.35, t: 0, update: (f, k) => (light.intensity = 400 * (1 - k)), done: () => (light.intensity = 0) });
    const L = this.local;
    if (L.alive) {
      // 170-180 dB and millions of candela: the flash bleaches your retinas if you're looking anywhere near it
      // (worse in the dark, with pupils wide), the bang deafens and upsets your inner ear whichever way you face.
      const eye = L.eyePos();
      const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
      const seen = this.map.los(eye, p);
      let eyes = 0;
      if (d < 14 && seen) {
        const cam = new THREE.Vector3(); this.camera.getWorldDirection(cam);
        const facing = (cam.x * (p.x - eye.x) + cam.y * (p.y - eye.y) + cam.z * (p.z - eye.z)) / d;
        eyes = clamp(1 - d / 14, 0, 1) * (facing > 0.2 ? 1 : 0.35) * (L.eyesShut ? 0.08 : 1);
        const dark = this.map.isLitAt(L.pos.x, L.pos.z) ? 1 : 1.5;
        this.hud.flash(eyes, (0.6 + eyes * 2.5) * dark);
        // Afterimage: freeze this frame, and mark where the flash sat in view.
        const sp = new THREE.Vector3(p.x, p.y, p.z).project(this.camera);
        this.flashFx = { t: 0, ghost: eyes, dur: (3 + eyes * 5) * dark, blobPos: sp.z < 1 && Math.abs(sp.x) < 1.2 && Math.abs(sp.y) < 1.2 ? new THREE.Vector2(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5) : null };
        this.post.grabGhost();
      }
      const blast = clamp(1 - d / 12, 0, 1) * (seen ? 1 : 0.5);
      if (eyes > 0.02 || blast > 0.02) L.flashbang(eyes, blast, d);
    }
    if (this.authority) {
      let n = 0;
      for (const b of this.bots) {
        if (!b.alive) continue;
        const e = b.eye();
        const d = Math.hypot(p.x - e.x, p.z - e.z);
        if (d < 10 && this.map.los(e, p)) {
          const facing = Math.abs(angDiff(b.yaw, yawTo(p.x - e.x, p.z - e.z))) < 1.3 ? 1 : 0.5;
          b.flashed(clamp(1 - d / 10, 0.2, 1) * facing);
          if (b.kind === 'hostile') n++;
        }
      }
      if (g.isLocal) this.metrics.flashStuns += n;
      this.emitSound(p, 30, 'flash');
    }
  }

  // ---------- Effects ----------
  setupFx() {
    this.decalGeo = new THREE.PlaneGeometry(1, 1);
    this.holeMat = new THREE.MeshStandardMaterial({ map: holeTexture(), transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.bloodMats = [0, 1, 2, 3].map((i) => { const t = bloodTexture(i); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 2, color: 0x9a9a9a, transparent: true, roughness: 0.6, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); });
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.5 });
    this.puffTex = flashTexture();
    this.smokeTex = smokeTexture();
    this.casingGeo = { rifle: new THREE.CylinderGeometry(0.0045, 0.0045, 0.045, 6), pistol: new THREE.CylinderGeometry(0.0048, 0.0048, 0.019, 6) };
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xc89a48, metalness: 1, roughness: 0.32 });
    this.magGeo = { rifle: new THREE.BoxGeometry(0.026, 0.17, 0.064), pistol: new THREE.BoxGeometry(0.022, 0.12, 0.032) };
    this.magMat = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.6, metalness: 0.2 });
    // Fixed light pool: adding/removing lights at runtime forces shader recompiles.
    this.lightPool = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb060, 0, 7, 2); this.scene.add(l); return l; });
    this.poolI = 0;
    this.bangLight = new THREE.PointLight(0xffffff, 0, 18, 1.5);
    this.scene.add(this.bangLight);
  }
  clearDebris() {
    for (const m of [...this.decals, ...this.blood]) this.scene.remove(m);
    for (const c of this.casings) this.scene.remove(c.mesh);
    for (const w of this.wet) w.m.material.dispose();
    this.decals = []; this.blood = []; this.casings = []; this.wet = [];
    this.post.clearLens(); this.post.haze = 0;
  }
  // Blood on a surface: fresh it's bright and glossy and stands proud of the surface; over a couple of
  // minutes it darkens to brown and goes matte.
  bloodDecal(p, n, size) {
    const m = this.placeDecal(this.bloodMats[(Math.random() * 4) | 0], p, n, size, this.blood, 140);
    m.material = m.material.clone();
    this.wet.push({ m, t: 0 });
    this.ageBlood(m.material, 0);
    return m;
  }
  ageBlood(mat, t) {
    const k = clamp(t / 150, 0, 1), e = Math.sqrt(k);
    mat.color.setRGB(1.05 - 0.6 * e, 0.8 - 0.5 * e, 0.8 - 0.52 * e);
    mat.roughness = 0.06 + 0.72 * e;
    mat.bumpScale = 2.2 - 1.4 * e;
  }
  // Wounded people leave a trail; dried decals stop being updated.
  updateBlood(dt) {
    this.wetT = (this.wetT || 0) - dt;
    if (this.wetT <= 0) {
      this.wetT = 0.5;
      for (let i = this.wet.length - 1; i >= 0; i--) {
        const w = this.wet[i];
        w.t += 0.5;
        if (!w.m.parent || w.t > 150) { if (!w.m.parent) w.m.material.dispose(); this.wet.splice(i, 1); continue; }
        this.ageBlood(w.m.material, w.t);
      }
    }
    const drip = (who, x, z, rate) => {
      who.dripT = (who.dripT ?? Math.random()) - dt * Math.min(4, 0.6 + rate * 0.9);
      if (who.dripT > 0) return;
      who.dripT = 1;
      this.bloodDecal({ x: x + (Math.random() - 0.5) * 0.35, y: 0, z: z + (Math.random() - 0.5) * 0.35 }, { nx: 0, ny: 1, nz: 0 }, 0.05 + Math.random() * 0.07 + Math.min(0.12, rate * 0.03));
    };
    for (const b of this.bots) if (b.alive && b.body && b.body.bleed > 0) drip(b, b.pos.x, b.pos.z, b.body.bleed);
    const L = this.local;
    if (this.running && L.alive && L.body && L.body.bleed > 0) drip(L, L.pos.x, L.pos.z, L.body.bleed);
  }
  // Whose body is at `p`: the nearest animated character within arm's reach.
  rigAt(p) {
    let best = null, bd = 0.9;
    const test = (rig, x, z) => { if (!rig) return; const dd = Math.hypot(x - p.x, z - p.z); if (dd < bd) { bd = dd; best = rig; } };
    for (const b of this.bots) test(b.rig, b.pos.x, b.pos.z);
    for (const r of this.remotes.values()) test(r.rig, r.x, r.z);
    return best;
  }
  // Blood thrown toward the camera lands on the bodycam glass.
  lensSpatter(p, d, amount) {
    const cam = this.camera;
    const dist = cam.position.distanceTo(_lv.set(p.x, p.y, p.z));
    if (dist > 3.2 || !this.local.alive) return;
    const toward = -(d.x * (cam.position.x - p.x) + d.y * (cam.position.y - p.y) + d.z * (cam.position.z - p.z)) / Math.max(dist, 1e-3) < 0 ? 1 : 0;
    const n = Math.round((1 - dist / 3.2) * (toward ? 9 : 3.5) * amount * (0.6 + Math.random() * 0.8));
    if (n <= 0) return;
    _lv.project(cam);
    if (_lv.z > 1) return;
    this.post.splatter(Math.min(10, n), _lv.x * 0.5 + 0.5, _lv.y * 0.5 + 0.5, 0.12 + (1 - dist / 3.2) * 0.25);
  }
  placeDecal(mat, p, n, size, list, max) {
    const on = this.map.snap?.(p, n);
    if (on) { p = on.p; n = { ...n, ...on.n }; }
    const m = new THREE.Mesh(this.decalGeo, mat);
    m.position.set(p.x + n.nx * 0.004, p.y + n.ny * 0.004, p.z + n.nz * 0.004);
    m.lookAt(p.x + n.nx, p.y + n.ny, p.z + n.nz);
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.setScalar(size);
    m.receiveShadow = true;
    this.scene.add(m);
    list.push(m);
    if (list.length > max) this.scene.remove(list.shift());
    return m;
  }
  addDecal(p, n) {
    this.placeDecal(this.holeMat, p, n, 0.05 + Math.random() * 0.025, this.decals, 160);
    // Chalky dust off plaster, brown off wood and furniture, grey off concrete; sparks off metal doors and floors.
    const soft = n.kind === 'door' || this.map.softAt(p.x - (n.nx || 0) * 0.05, p.z - (n.nz || 0) * 0.05), floor = n.ny > 0.5;
    this.addPuff(p, soft ? 0x9a7a55 : floor ? 0x8f8c86 : 0xd2ccbe, 0.15);
    this.addSmoke(p, soft ? 0.18 : 0.28, soft ? 0x7d684e : floor ? 0x7f7c77 : 0xb9b3a6);
    if (floor || Math.random() < 0.25) this.addSparks(p, { x: n.nx || 0, y: n.ny || 0, z: n.nz || 0 }, 3);
  }
  addSparks(p, n, count = 7) {
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.set(p.x, p.y, p.z);
      const sz = 0.012 + Math.random() * 0.02;
      s.scale.setScalar(sz);
      const v = { x: (n?.x || 0) * 2 + (Math.random() - 0.5) * 3.4, y: (n?.y || 0) * 2 + Math.random() * 2, z: (n?.z || 0) * 2 + (Math.random() - 0.5) * 3.4 };
      this.scene.add(s);
      this.fx.push({ obj: s, life: 0.18 + Math.random() * 0.22, t: 0, update: (f, k) => { v.y -= 0.16; s.position.x += v.x * 0.016; s.position.y = Math.max(0.01, s.position.y + v.y * 0.016); s.position.z += v.z * 0.016; s.material.opacity = 1 - k; } });
    }
  }
  // The gun leaves their hands and clatters down where they stood.
  dropGun(bot) {
    const rig = bot.rig;
    if (!rig?.gun || rig.dropped) return;
    rig.dropped = true;
    const m = rigGunCopy(rig);
    rig.root.updateMatrixWorld(true);
    rig.gun.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    m.visible = true;
    if (m.position.y < 0.3) m.position.set(bot.pos.x, 1.1, bot.pos.z);
    this.scene.add(m);
    this.casings.push({ mesh: m, v: new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.6, (Math.random() - 0.5) * 1.4), spin: new THREE.Vector3(Math.random() * 4 - 2, Math.random() * 4 - 2, 3), rest: false, bounces: 0, mag: true, gun: true, pistol: rig.gunKind === 'pistol' });
  }
  // Penetrating hit: mist, a spray on whatever is behind, drops on the floor. Armour hit: a puff of fabric.
  bodyHitFx(p, d, kind) {
    audio.impact(p, 'body');
    if (kind === 'armor') { this.addPuff(p, 0x5c5a52, 0.2); return; }
    // The hole goes on the body itself; a round that goes through blows a bigger hole out the far side
    // and throws a cone of blood and tissue onto whatever is behind.
    const rig = this.rigAt(p);
    const out = rig ? rigWound(rig, p, d, { entry: 0.009 + Math.random() * 0.004, exit: Math.random() < 0.75 ? 0.022 + Math.random() * 0.02 : 0, run: 0.6 + Math.random() * 0.4 }) : null;
    const ex = out || p;
    this.addPuff(ex, 0x6a0606, 0.38);
    this.addSmoke(ex, 0.35, 0x5a0808, 1.8);
    this.addPuff(p, 0x4a0404, 0.18);
    const from = { x: ex.x + d.x * 0.1, y: ex.y + d.y * 0.1, z: ex.z + d.z * 0.1 };
    for (let i = 0; i < 4; i++) {
      const sp = i === 0 ? 0 : 0.35;
      const dd = { x: d.x + (Math.random() - 0.5) * sp, y: d.y + (Math.random() - 0.5) * sp - (i ? 0.1 : 0), z: d.z + (Math.random() - 0.5) * sp };
      const l = Math.hypot(dd.x, dd.y, dd.z); dd.x /= l; dd.y /= l; dd.z /= l;
      const w = this.map.castRay(from, dd, 2.8);
      if (w && w.kind !== 'ceil') this.bloodDecal({ x: from.x + dd.x * w.t, y: from.y + dd.y * w.t, z: from.z + dd.z * w.t }, w, (i ? 0.12 + Math.random() * 0.2 : 0.4 + Math.random() * 0.4) * (1 - w.t / 4));
      else if (i && Math.random() < 0.5) break;
    }
    for (let i = 0; i < 6; i++) this.spawnGore(ex, { x: d.x * (1 + Math.random() * 3) + (Math.random() - 0.5) * 1.2, y: d.y * 2 + Math.random() * 1.5, z: d.z * (1 + Math.random() * 3) + (Math.random() - 0.5) * 1.2 }, false);
    if (Math.random() < 0.8) this.bloodDecal({ x: p.x + d.x * 0.5 + (Math.random() - 0.5) * 0.3, y: 0, z: p.z + d.z * 0.5 + (Math.random() - 0.5) * 0.3 }, { nx: 0, ny: 1, nz: 0 }, 0.18 + Math.random() * 0.25);
    this.lensSpatter(p, d, 1);
  }
  // Slowly spreading pool under a body.
  addPool(pos) {
    const m = this.bloodDecal({ x: pos.x + (Math.random() - 0.5) * 0.4, y: 0, z: pos.z + (Math.random() - 0.5) * 0.4 }, { nx: 0, ny: 1, nz: 0 }, 0.05, this.blood, 90);
    const size = 0.9 + Math.random() * 0.5;
    this.fx.push({ life: 12, t: 0, update: (f, k) => m.scale.setScalar(0.05 + size * Math.sqrt(k)) });
  }
  shieldFx(p) {
    audio.shieldHit(p);
    this.addPuff(p, 0xffd27a, 0.14);
    const l = this.lightPool[this.poolI++ % this.lightPool.length];
    l.position.set(p.x, p.y, p.z); l.color.setHex(0xffd8a0); l.intensity = 2.5;
    this.fx.push({ life: 0.05, t: 0, update: (f, k) => (l.intensity = 2.5 * (1 - k)), done: () => { l.intensity = 0; l.color.setHex(0xffb060); } });
  }
  addTracer(a, b, chance) {
    if (Math.random() > chance) return;
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, a.y - 0.05, a.z), new THREE.Vector3(b.x, b.y, b.z)]);
    const line = new THREE.Line(geo, this.tracerMat.clone());
    this.scene.add(line);
    this.fx.push({ obj: line, life: 0.06, t: 0, update: (f, k) => (line.material.opacity = 0.5 * (1 - k)), dispose: () => geo.dispose() });
  }
  addPuff(p, color, size = 0.25) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.puffTex, color, transparent: true, depthWrite: false }));
    s.position.set(p.x, p.y, p.z);
    s.scale.setScalar(size);
    this.scene.add(s);
    this.fx.push({ obj: s, life: 0.35, t: 0, update: (f, k) => { s.material.opacity = 1 - k; s.scale.setScalar(size * (1 + k * 1.5)); } });
  }
  // Lingering haze: dust off walls, mist off hits, smoke off muzzles.
  addSmoke(p, size, color = 0xb0aca4, life = 1.4) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color, transparent: true, opacity: 0.5, depthWrite: false }));
    s.position.set(p.x, p.y, p.z);
    s.material.rotation = Math.random() * 6.28;
    this.scene.add(s);
    const vy = 0.15 + Math.random() * 0.15;
    this.fx.push({ obj: s, life, t: 0, update: (f, k) => { s.material.opacity = 0.45 * (1 - k) * Math.min(1, k * 8); s.scale.setScalar(size * (1 + k * 2.5)); s.position.y += vy * 0.016; } });
  }
  addMuzzle(p) {
    this.post.addHaze(0.05);
    const l = this.lightPool[this.poolI++ % this.lightPool.length];
    l.position.set(p.x, p.y, p.z);
    l.intensity = 9;
    this.fx.push({ life: 0.06, t: 0, update: (f, k) => (l.intensity = 9 * (1 - k)), done: () => (l.intensity = 0) });
    this.addPuff(p, 0xffc070, 0.3);
    this.addSmoke(p, 0.2, 0xa8a49c, 1.1);
  }
  // Brass: out of the ejection port, bouncing on the floor, left lying where it lands.
  ejectCasing(player, wkey) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const p = new THREE.Vector3(0.11, -0.1, -0.32).applyMatrix4(cam.matrixWorld);
    const q = cam.quaternion;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const v = right.multiplyScalar(1.6 + Math.random() * 0.8).add(up.multiplyScalar(1.1 + Math.random() * 0.6)).add(fwd.multiplyScalar(-0.3 + Math.random() * 0.4)).add(player.vel);
    this.spawnCasing(p, v, wkey === 'glock');
  }
  ejectFrom(o, d, pistol) {
    if (Math.hypot(o.x - this.camera.position.x, o.z - this.camera.position.z) > 14) return;
    const l = Math.hypot(d.x, d.z) || 1;
    const rx = -d.z / l, rz = d.x / l;
    this.spawnCasing(new THREE.Vector3(o.x + rx * 0.06, o.y, o.z + rz * 0.06), new THREE.Vector3(rx * (1.6 + Math.random()), 1.2 + Math.random() * 0.6, rz * (1.6 + Math.random())), pistol);
  }
  // An empty (or fumbled) magazine falling from the gun to the floor, where it stays.
  dropMag(player, pistol) {
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const p = new THREE.Vector3(player.pos.x + fx * 0.35, player.eyeHeight() - 0.45, player.pos.z + fz * 0.35);
    this.spawnCasing(p, new THREE.Vector3(fx * 0.4 + player.vel.x, -0.5, fz * 0.4 + player.vel.z), pistol, true);
  }
  spawnCasing(p, v, pistol, mag = false) {
    const mesh = new THREE.Mesh(mag ? this.magGeo[pistol ? 'pistol' : 'rifle'] : this.casingGeo[pistol ? 'pistol' : 'rifle'], mag ? this.magMat : this.brassMat);
    mesh.position.copy(p);
    mesh.castShadow = false;
    this.scene.add(mesh);
    this.casings.push({ mesh, v, spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(mag ? 6 : 30), pistol, mag, rest: false, bounces: 0 });
    if (this.casings.length > 70) this.scene.remove(this.casings.shift().mesh);
  }
  updateCasings(dt) {
    for (const c of this.casings) {
      if (c.rest) continue;
      const m = c.mesh, p = m.position;
      c.v.y -= 9.8 * dt;
      const nx = p.x + c.v.x * dt, nz = p.z + c.v.z * dt;
      if (this.map.wallAt(nx, p.z)) c.v.x *= -0.4; else p.x = nx;
      if (this.map.wallAt(p.x, nz)) c.v.z *= -0.4; else p.z = nz;
      p.y += c.v.y * dt;
      m.rotation.x += c.spin.x * dt; m.rotation.y += c.spin.y * dt; m.rotation.z += c.spin.z * dt;
      const floor = this.map.surfaceY(p.x, p.z, p.y + 0.1) + 0.005;
      if (p.y < floor) {
        p.y = floor;
        if (c.v.y < -0.8 && c.bounces++ < 3) c.mag ? audio.mech('magdrop', p) : audio.casing(p, c.pistol);
        c.v.y *= -0.3; c.v.x *= 0.55; c.v.z *= 0.55; c.spin.multiplyScalar(0.5);
        if (Math.abs(c.v.y) < 0.35 && Math.hypot(c.v.x, c.v.z) < 0.25) { c.rest = true; m.rotation.set(c.gun ? 0 : Math.PI / 2, Math.random() * 6.28, c.gun ? Math.PI / 2 : 0, 'YXZ'); if (c.mag) m.position.y = floor + (c.pistol ? 0.016 : 0.032); }
      }
    }
  }
  updateFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) {
        if (f.obj) { this.scene.remove(f.obj); f.obj.material?.dispose?.(); }
        f.dispose?.(); f.done?.();
        this.fx.splice(i, 1);
        continue;
      }
      f.update?.(f, k);
    }
  }

  // ---------- Training analysis ----------
  coach(key, extra) {
    if (!this.settings.coach || !this.running || this.mode === 'goodboy') return;
    if (key === 'sprint') {
      if (this.dynamic) return;
      this.metrics.sprintSteps++;
      const a = this.map.areaById(this.map.areaAtWorld(this.local.pos.x, this.local.pos.z));
      if (!a || a.kind === 'yard') return;
    }
    const c = COACH[key];
    if (c) this.hud.coach(key, c.t, c.x, c.cd);
    void extra;
  }

  onReload(gun) {
    if (gun.chamber) this.coach('reload');
  }

  updateRooms(dt) {
    const L = this.local;
    if (!L.alive || this.mode === 'pvp' && L.team === 'defend') return;
    const eye = L.eyePos();
    const myArea = this.map.areaAtWorld(L.pos.x, L.pos.z);
    this._scanT = (this._scanT || 0) - dt;
    const scan = this._scanT <= 0;
    if (scan) this._scanT = 0.15;
    const pcx = Math.floor(L.pos.x), pcz = Math.floor(L.pos.z);
    for (const rs of this.rooms) {
      const ar = rs.area;
      let nearE = Infinity;
      for (const e of ar.entries) nearE = Math.min(nearE, Math.hypot(e.entry.cx + 0.5 - L.pos.x, e.entry.cy + 0.5 - L.pos.z));
      const inside = myArea === ar.id;
      if (scan && (inside || nearE < 9) && rs.seen.size < ar.samples.length) {
        ar.samples.forEach((s, i) => {
          if (rs.seen.has(i)) return;
          if (Math.hypot(s.x - eye.x, s.z - eye.z) < 18 && this.map.los(eye, s)) rs.seen.add(i);
        });
      }
      const onEntry = ar.entries.some((e) => e.entry.cx === pcx && e.entry.cy === pcz);
      if (!rs.entered && !rs.cleared && !inside && nearE < 3.4 && !rs.approached) {
        rs.approached = true;
        const type = ar.entries.reduce((b, e) => (Math.hypot(e.entry.cx + 0.5 - L.pos.x, e.entry.cy + 0.5 - L.pos.z) < b.d ? { d: Math.hypot(e.entry.cx + 0.5 - L.pos.x, e.entry.cy + 0.5 - L.pos.z), t: e.type } : b), { d: Infinity, t: 'center-fed' }).t;
        // Slicing from outside is the slow way in; at speed the tip would be wrong.
        if (this.dynamic) this.coach(ar.lit ? 'run' : 'dark');
        else { this.coach(!ar.lit && Math.random() < 0.5 ? 'dark' : type); setTimeout(() => this.coach('lean'), 3000); }
      }
      if (onEntry && !rs.cleared) rs.tIn ??= this.missionT;
      if (onEntry && !rs.cleared && !rs.entered) {
        rs.funnel += dt;
        if (rs.funnel > 1.2) this.coach('funnel');
      } else if (!inside && !rs.entered) rs.funnel = 0;
      if (inside && !rs.entered) {
        rs.entered = true; rs.tIn ??= this.missionT;
        this.metrics.entries.push({ room: ar.name, types: ar.types.join(' / ') + (ar.lit ? '' : ', dark'), seen: ar.samples.length ? rs.seen.size / ar.samples.length : 1, funnel: rs.funnel, cleared: rs.cleared, t: this.missionT });
      }
      if (!rs.cleared && this.mode !== 'pvp') {
        const active = this.bots.some((b) => b.active && this.map.areaAtWorld(b.pos.x, b.pos.z) === ar.id);
        const mateInside = [...this.remotes.values()].some((r) => r.alive && this.map.areaAtWorld(r.x, r.z) === ar.id);
        const frac = ar.samples.length ? rs.seen.size / ar.samples.length : 1;
        const ok = !active && ((inside && frac >= 0.8) || mateInside);
        rs.clearT = ok ? rs.clearT + dt : 0;
        if (rs.clearT > (inside && frac >= 0.8 ? (this.run ? 0.25 : 0.8) : this.run ? 1 : 3)) {
          rs.cleared = true;
          if (this.run) { const t = rs.entered ? this.missionT - rs.tIn : 0; this.splits.push({ name: ar.name, t, by: rs.entered ? 'you' : 'team', at: this.runT }); this.hud.splits(this.splits, this.rooms.length); audio.click(null, 2600, 0.2); }
          else this.hud.toast(`${ar.name}: clear`, 'good');
        }
      }
    }
    if (this.dynamic && L.wind < 0.12) this.coach('wind');
    if (L.hp < 60 && L.hp > 0) this.coach('wounded');
    if (L.alive && L.body.untreated && L.aid > 0 && L.body.bleed > 0.5) this.coach('bleeding');
  }

  showObjectives(on) {
    const el = $('objectives');
    if (!on || !this.running) { el.classList.remove('on'); return; }
    el.classList.add('on');
    if (this.mode === 'goodboy') {
      const L = GB_LEVELS[this.gb.level], left = this.bots.filter((b) => b.alive).length;
      el.innerHTML = `<h4>GOOD BOY · ${esc(L.name)}</h4>${esc(L.obj)}<br><br>Still standing: <b>${left} / ${this.bots.length}</b>${L.needBoss ? `<br>Vance: <b>${this.bots.some((b) => b.boss && b.alive) ? 'alive' : 'dead'}</b>` : ''}`;
      return;
    }
    if (this.mode === 'pvp') {
      const alive = (team) => this.roster.filter((r) => r.team === team && (r.id === this.localId ? this.local.alive : this.remotes.get(r.id)?.alive)).length;
      el.innerHTML = `<h4>BREACH &amp; DEFEND</h4>Attackers alive: ${alive('attack')}<br>Defenders alive: ${alive('defend')}<br><br>${this.roster.map((r) => `${esc(r.name)} · ${r.team}`).join('<br>')}`;
      return;
    }
    const h = this.bots.filter((b) => b.kind === 'hostile'), c = this.bots.filter((b) => b.kind === 'civilian' && !b.hostage), q = this.bots.filter((b) => b.hostage);
    const accounted = h.filter((b) => b.resolved).length;
    el.innerHTML = `<h4>OBJECTIVES</h4>
      Suspects accounted for: <b>${accounted} / ${h.length}</b> (${h.filter((b) => b.state === 'restrained').length} arrested, ${h.filter((b) => b.state === 'dead').length} neutralized)<br>
      ${q.length ? `Hostages rescued: <b>${q.filter((b) => b.state === 'freed').length} / ${q.length}</b>${q.some((b) => !b.alive) ? ` (${q.filter((b) => !b.alive).length} dead)` : ''}<br>` : ''}
      Civilians secured: <b>${c.filter((b) => b.state === 'restrained').length} / ${c.length}</b><br>
      Surrendered, awaiting restraint: ${this.bots.filter((b) => b.state === 'surrender' || b.state === 'comply').length}
      ${this.team ? `Team orders: <b>3</b> on me · <b>4</b> hold · <b>5</b> move where I look · <b>6</b> clear the building<br>` : ''}
      <div class="rooms">${this.rooms.map((r) => `<span class="${r.cleared ? 'good' : 'muted'}">${r.cleared ? '■' : '□'} ${esc(r.area.name)}</span>`).join('')}</div>`;
  }

  currentAreaName() {
    if (this.mode === 'goodboy') return GB_LEVELS[this.gb.level].name;
    const a = this.map.areaById(this.map.areaAtWorld(this.local.pos.x, this.local.pos.z));
    if (!a) return 'Doorway';
    const rs = this.rooms.find((r) => r.area === a);
    return a.name + (rs?.cleared ? ' · clear' : '');
  }

  timerText() {
    if (this.range) return this.range.text();
    if (this.run) return this.goT > 0 ? 'STAND BY' : `${mmss(this.runT)}  /  PAR ${mmss(this.par)}`;
    const f = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    if (this.mode === 'pvp') {
      if (this.missionT < PVP_SETUP) return 'SETUP ' + Math.ceil(PVP_SETUP - this.missionT);
      return f(Math.max(0, PVP_TIME - (this.missionT - PVP_SETUP)));
    }
    return f(this.missionT || 0);
  }

  checkEnd() {
    if (this.mode === 'range') return;
    if (this.mode === 'goodboy') {
      if (!this.local.alive) { this.downT += 0.5; if (this.downT >= 2.5) this.gbDied(); }
      return;
    }
    if (this.mode === 'pvp') {
      if (this.missionT < PVP_SETUP) return;
      const alive = (team) => this.roster.filter((r) => r.team === team && (r.id === this.localId ? this.local.alive : this.remotes.get(r.id)?.alive !== false)).length;
      const a = alive('attack'), d = alive('defend');
      const hasD = this.roster.some((r) => r.team === 'defend'), hasA = this.roster.some((r) => r.team === 'attack');
      if (hasA && a === 0) { this.winner = 'defend'; this.endMission('complete'); }
      else if (hasD && d === 0) { this.winner = 'attack'; this.endMission('complete'); }
      else if (this.missionT - PVP_SETUP > PVP_TIME) { this.winner = 'defend'; this.endMission('complete'); }
      return;
    }
    const anyAlive = this.local.alive || [...this.remotes.values()].some((r) => r.alive);
    if (!anyAlive) { this.downT += 0.5; if (this.downT >= 2.5) this.endMission('failed'); return; } // let the screen fade first
    if (this.run) {
      // It's your run: if you go down, it's over.
      if (!this.local.alive) { if ((this.downRun = (this.downRun || 0) + 0.5) > 2.5) this.endMission('failed'); return; }
      this.downRun = 0;
      // The clock stops when every room is clear and nobody left standing is a threat.
      const held = (b) => b.hostage && this.bots.some((c) => c.holds === b.id && c.state === 'holding');
      const left = this.bots.filter((b) => (b.kind === 'hostile' ? b.active : held(b)));
      if (!left.length && this.rooms.every((r) => r.cleared)) return this.endMission('complete');
      if (this.rooms.every((r) => r.cleared) && (this.sweepT -= 0.5) <= 0) { this.sweepT = 7; const b = left[0], a = this.map.areaById(this.map.areaAtWorld(b.pos.x, b.pos.z)); this.hud.toast(`${left.length} still up. Last heard: ${a?.name || 'a doorway'}`, 'warn'); }
      return;
    }
    if (this.bots.length && this.bots.every((b) => b.resolved)) this.endMission('complete');
  }

  // ---------- Good Boy ----------
  // The level card: story, last level's numbers, controls. The level loads behind it.
  async gbCard(i, prev) {
    const L = GB_LEVELS[i], first = i === 0;
    this.hud.show(false);
    const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    $('gb-body').innerHTML = `${first ? `<div class="kicker">GOOD BOY · A REVENGE CAMPAIGN</div><h1 class="gb-title">GOOD <span>BOY</span></h1><p class="gb-story">${esc(GB_INTRO)}</p>` : ''}
      <div class="kicker">LEVEL ${i + 1} OF ${GB_LEVELS.length}</div><h2>${esc(L.name)}</h2><p class="muted">${esc(L.place)}</p>
      ${prev ? `<div class="gb-stats"><div><span>TIME</span><b>${mm(prev.time)}</b></div><div><span>DOWN</span><b>${prev.kills}</b></div><div><span>HEADSHOTS</span><b>${prev.heads}</b></div><div><span>TIMES HIT</span><b>${prev.hits}</b></div></div>` : ''}
      <p class="gb-story">${esc(L.story)}</p>${first ? GB_CONTROLS : ''}`;
    const go = $('gb-go');
    go.disabled = true; go.textContent = 'Loading…';
    go.onclick = () => this.gbBegin(i);
    const alt = $('gb-alt');
    alt.classList.remove('hidden'); alt.onclick = () => this.gbMenu();
    this.go('gbcard');
    await this.ready;
    if (!(await this.useMap('gb' + i, (p) => { go.textContent = `Loading… ${Math.round(p * 100)}%`; }))) return;
    go.disabled = false; go.textContent = 'Go';
  }

  gbBegin(i) {
    audio.initAudio(); audio.setVolume(this.settings.volume);
    this.gb.level = i;
    this.gb.start = this.gb.carry; // what you walked in with, for a retry
    this.startMission({ mode: 'goodboy', seed: 0, roster: [{ id: this.localId, name: this.playerName(), team: 'attack' }] });
    this.lockSoon();
  }

  // Guns, magazines and armour carry from level to level; your wounds don't.
  gbSnapshot() {
    const L = this.local, guns = {};
    for (const [k, g] of Object.entries(L.lo.guns)) guns[k] = { cap: g.cap, mag: g.mag, chamber: g.chamber, pouch: [...g.pouch], mode: g.mode, magOut: !!g.magOut, locked: !!g.locked };
    return { current: L.lo.current, guns, armor: L.body.armor, aid: L.aid, flash: L.flashbangs, rifleMags: this.gbRifleMags || 0 };
  }
  gbRestore() {
    const c = this.gb.carry, L = this.local;
    this.gbRifleMags = c ? c.rifleMags : 0;
    if (!c) return;
    L.lo.guns = {};
    for (const [k, g] of Object.entries(c.guns)) L.lo.guns[k] = { def: WEAPONS[k], ...g, pouch: [...g.pouch] };
    L.lo.current = c.current;
    L.aid = Math.max(c.aid, 1); L.flashbangs = c.flash;
    for (const [k, v] of Object.entries(L.vms)) v.group.visible = k === L.lo.current;
  }

  gbSetup() {
    const m = this.map;
    this.pickups = m.pickups.map((p) => ({ ...p, mesh: pickupMesh(p.kind), t: Math.random() * 6 }));
    for (const p of this.pickups) { p.mesh.position.set(p.x, 0.45, p.z); this.scene.add(p.mesh); }
    this.gore = []; this.spurts = []; this.gbBossToast = false;
    if (m.bowl) for (let i = 0; i < 3; i++) this.bloodDecal({ x: m.bowl.x + (Math.random() - 0.5) * 0.8, y: 0, z: m.bowl.z + (Math.random() - 0.5) * 0.8 }, { nx: 0, ny: 1, nz: 0 }, 0.5 + Math.random() * 0.4, this.blood, 90);
  }

  updateGoodBoy(dt) {
    const L = this.local, m = this.map;
    for (const p of this.pickups) {
      if (p.taken) continue;
      p.t += dt; p.mesh.rotation.y += dt * 1.5; p.mesh.position.y = 0.5 + Math.sin(p.t * 2.5) * 0.05;
      if (L.alive && Math.hypot(L.pos.x - p.x, L.pos.z - p.z) < 0.9 && this.gbTake(p)) { p.taken = true; this.scene.remove(p.mesh); audio.click(null, 1800, 0.3); }
    }
    if (m.exitGlow) m.exitGlow.material.opacity = 0.1 + Math.sin(this.missionT * 3) * 0.05;
    if (L.alive && m.exit && Math.hypot(L.pos.x - m.exit.x, L.pos.z - m.exit.z) < 0.9) {
      if (GB_LEVELS[this.gb.level].needBoss && this.bots.some((b) => b.boss && b.alive)) {
        if (!this.gbBossToast) { this.gbBossToast = true; this.hud.toast('Not yet. Vance is still breathing.', 'bad'); }
      } else this.gbComplete();
    } else this.gbBossToast = false;
  }

  // Returns false to leave a pickup lying there (an aid kit when you're unhurt).
  gbTake(p) {
    const L = this.local, H = this.hud, guns = L.lo.guns;
    if (p.kind === 'a') { guns.glock.pouch.push(guns.glock.cap); H.toast('+1 pistol magazine', 'good'); }
    else if (p.kind === 's' || p.kind === 'r') {
      if (guns.m4) { guns.m4.pouch.push(30); H.toast('+1 rifle magazine', 'good'); }
      else { this.gbRifleMags = (this.gbRifleMags || 0) + 1; H.toast('A rifle magazine. No rifle yet.', ''); }
    } else if (p.kind === 'h') {
      if (L.hp >= 99 && !L.body.untreated) return false;
      L.aid++; L.body.hp = Math.min(100, L.body.hp + 25);
      H.toast('Aid kit: patched up, +1 tourniquet', 'good');
    } else if (p.kind === 'g') {
      guns.m4 = { def: WEAPONS.m4, cap: 30, mag: 30, chamber: 0, pouch: Array(1 + (this.gbRifleMags || 0)).fill(30), mode: 'semi', magOut: false, locked: false };
      this.gbRifleMags = 0;
      L.lo.current = 'm4'; L.manualAct = null; L.equipT = WEAPONS.m4.equipTime;
      for (const [k, v] of Object.entries(L.vms)) v.group.visible = k === 'm4';
      H.toast('M4 carbine. Nothing chambered: [J] racks a round. [1]/[2] switch guns', 'good');
    } else if (p.kind === 'v') {
      L.kit.armor = L.body.armor = 'plate3'; L.speedMul = kitSpeed(L.kit);
      H.toast('Plate carrier on: rifle plates front and back', 'good');
    }
    return true;
  }

  gbComplete() {
    const s = { time: this.missionT, kills: this.metrics.kills, heads: this.metrics.headshots, hits: this.metrics.hitsTaken };
    for (const k in s) this.gb.totals[k] += s[k];
    this.gb.carry = this.gbSnapshot();
    if (document.pointerLockElement) document.exitPointerLock();
    this.ended = true;
    this.stopMission();
    const next = this.gb.level + 1;
    if (next < GB_LEVELS.length) { this.gbCard(next, s); return; }
    const t = this.gb.totals, mm = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    $('gb-body').innerHTML = `<div class="kicker">GOOD BOY · THE END</div><h2>Paid in full.</h2>
      <div class="gb-stats"><div><span>TIME</span><b>${mm(t.time)}</b></div><div><span>DOWN</span><b>${t.kills}</b></div><div><span>HEADSHOTS</span><b>${t.heads}</b></div><div><span>TIMES HIT</span><b>${t.hits}</b></div></div>
      <p class="gb-story">${esc(GB_ENDING)}</p>`;
    const go = $('gb-go');
    go.disabled = false; go.textContent = 'Main menu'; go.onclick = () => this.gbMenu();
    $('gb-alt').classList.add('hidden');
    this.hud.show(false);
    this.go('gbcard');
  }

  gbDied() {
    if (this.ended) return;
    this.ended = true;
    if (document.pointerLockElement) document.exitPointerLock();
    this.stopMission();
    this.hud.show(false);
    const L = GB_LEVELS[this.gb.level];
    $('gb-body').innerHTML = `<div class="kicker">GOOD BOY · ${esc(L.name)}</div><h2>You bled out.</h2><p class="gb-story">Biscuit waited by the door every night for six years. You can manage one more try.</p>`;
    const go = $('gb-go');
    go.disabled = false; go.textContent = 'Try again';
    go.onclick = () => { this.gb.carry = this.gb.start; this.gbBegin(this.gb.level); };
    const alt = $('gb-alt');
    alt.classList.remove('hidden'); alt.onclick = () => this.gbMenu();
    this.go('gbcard');
  }

  async gbMenu() {
    this.ended = true;
    this.hud.show(false);
    await this.useMap('alder');
    this.go('menu');
  }

  // A head shot takes the head off: the head bone collapses, bits and blood go the way the round went,
  // and the neck pumps for a second or two.
  gbHeadshot(bot) {
    const head = bot.rig?.headNode, neck = bot.rig?.neckNode;
    const p = bot.eye ? bot.eye() : { x: bot.pos.x, y: 1.6, z: bot.pos.z };
    const cam = this.camera.position, l = Math.hypot(p.x - cam.x, p.z - cam.z) || 1;
    const d = { x: (p.x - cam.x) / l, z: (p.z - cam.z) / l };
    if (head) head.scale.setScalar(0.001);
    for (let i = 0; i < 46; i++) {
      const gib = i < 12;
      this.spawnGore(p, { x: d.x * (1 + Math.random() * 5) + (Math.random() - 0.5) * 3, y: Math.random() * 4.5, z: d.z * (1 + Math.random() * 5) + (Math.random() - 0.5) * 3 }, gib);
    }
    const w = this.map.castRay(p, { x: d.x, y: 0, z: d.z }, 3.5);
    if (w) this.bloodDecal({ x: p.x + d.x * w.t, y: p.y, z: p.z + d.z * w.t }, w, 0.9 + Math.random() * 0.5, this.blood, 90);
    audio.impact(p, 'body');
    if (neck) this.spurts.push({ obj: neck, t: 1.6 });
    this.lensSpatter(p, { x: d.x, y: 0, z: d.z }, 2);
  }

  spawnGore(p, v, gib) {
    if (!this.goreMat) {
      this.goreGeo = new THREE.BoxGeometry(1, 1, 1);
      this.goreMat = { blood: new THREE.MeshStandardMaterial({ color: 0x4a0405, roughness: 0.75 }), gib: new THREE.MeshStandardMaterial({ color: 0x6e231d, roughness: 0.8 }) };
    }
    const mesh = new THREE.Mesh(this.goreGeo, gib ? this.goreMat.gib : this.goreMat.blood);
    const sz = gib ? 0.04 + Math.random() * 0.06 : 0.015 + Math.random() * 0.025;
    mesh.scale.setScalar(sz);
    mesh.position.set(p.x, p.y, p.z);
    this.scene.add(mesh);
    this.gore.push({ mesh, v: { ...v }, gib, sz, rest: false });
    if (this.gore.length > 400) this.scene.remove(this.gore.shift().mesh);
  }

  updateGore(dt) {
    const wp = new THREE.Vector3();
    for (let i = this.spurts.length - 1; i >= 0; i--) {
      const s = this.spurts[i];
      s.t -= dt;
      if (s.t <= 0) { this.spurts.splice(i, 1); continue; }
      s.obj.getWorldPosition(wp); wp.y += 0.3;
      for (let k = 0; k < 2; k++) this.spawnGore(wp, { x: (Math.random() - 0.5) * 1.2, y: 1 + Math.random() * 2.5 * s.t, z: (Math.random() - 0.5) * 1.2 }, false);
    }
    for (const g of this.gore) {
      if (g.rest) continue;
      const m = g.mesh, p = m.position;
      g.v.y -= 9.8 * dt;
      const nx = p.x + g.v.x * dt, nz = p.z + g.v.z * dt;
      if (this.map.wallAt(nx, nz)) {
        if (!g.gib) { g.rest = true; if (Math.random() < 0.2) this.bloodDecal(p, { nx: -Math.sign(g.v.x) * (Math.abs(g.v.x) > Math.abs(g.v.z) ? 1 : 0), ny: 0, nz: -Math.sign(g.v.z) * (Math.abs(g.v.z) >= Math.abs(g.v.x) ? 1 : 0) }, 0.15 + Math.random() * 0.15, this.blood, 90); continue; }
        g.v.x *= -0.3; g.v.z *= -0.3;
      } else { p.x = nx; p.z = nz; }
      p.y += g.v.y * dt;
      if (g.gib) { m.rotation.x += dt * 9; m.rotation.y += dt * 7; }
      if (p.y < g.sz * 0.5) {
        p.y = g.sz * 0.5;
        if (!g.gib) { g.rest = true; m.scale.set(g.sz * 2.4, 0.003, g.sz * 2.4); p.y = 0.004; if (Math.random() < 0.12) this.bloodDecal({ x: p.x, y: 0, z: p.z }, { nx: 0, ny: 1, nz: 0 }, 0.12 + Math.random() * 0.2, this.blood, 90); continue; }
        g.v.y *= -0.3; g.v.x *= 0.5; g.v.z *= 0.5;
        if (Math.abs(g.v.y) < 0.4) g.rest = true;
      }
    }
  }

  // ---------- Main loop ----------
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    requestAnimationFrame((t) => this.loop(t));
    // The graphics card can drop out for a moment (sleep, driver reset). Wait for it; three.js rebuilds everything.
    if (this.renderer.getContext().isContextLost()) return;
    if (this.running && !(this.paused && (this.mode === 'solo' || this.mode === 'range'))) this.tick(dt);
    else if (!this.running && this.map === this.maps.alder) this.menuCamera(now / 1000);
    if (this.running) this.post.adapt(dt);
    this.post.render(dt, this.visionFx(dt));
    this.input.endFrame();
  }

  indoors(L) { return this.map.areaById(this.map.areaAtWorld(L.pos.x, L.pos.z))?.kind !== 'yard'; }

  // Camera exposure and the wound effects for the lens pass.
  visionFx(dt) {
    const L = this.local, s = this.settings;
    // Auto-exposure: the sensor gains up in the dark, and gets noisy doing it.
    let target = 1, grain = 0;
    if (this.running) {
      const a = this.map.areaById(this.map.areaAtWorld(L.pos.x, L.pos.z));
      if (!this.map.isLitAt(L.pos.x, L.pos.z)) { target = L.flashlight ? 1.3 : 1.7; grain = L.flashlight ? 0.6 : 1; }
      else if (a && a.kind === 'yard') { target = 1.25; grain = 0.45; }
    } else grain = 0.4;
    this.exposure = damp(this.exposure, target, 1.1, dt);
    this.grainK = damp(this.grainK, grain, 1.1, dt);
    this.renderer.toneMappingExposure = 1.35 * this.exposure;
    const spectating = this.running && !L.alive && [...this.remotes.values()].some((r) => r.alive && r.team === L.team);
    const alive = this.running && L.alive;
    const v = L.vision;
    const ff = this.flashFx;
    if (ff) { ff.t += dt; if (ff.t > ff.dur + 6) this.flashFx = null; }
    return {
      lens: s.lens, grain: this.grainK,
      gray: this.running && !spectating ? (!L.alive ? 0.3 : 1) * Math.max(L.gray, alive ? clamp((L.dry - 0.6) / 0.4, 0, 1) * 0.35 : 0) : 0,
      tunnel: alive ? v.tunnel : 0,
      blur: alive ? v.blur : 0,
      fade: this.running && !spectating ? (L.alive ? v.fade : Math.max(1 - L.deadT / 0.35, clamp((L.deadT - (this.mode === 'range' ? 3.6 : 1.7)) / 0.8, 0, 1)) * (L.deadT < 0.35 ? 0.6 : 1)) : 0,
      visor: alive && L.kit.helmet === 'altyn' ? 1 : 0,
      ghost: ff && alive ? ff.ghost * Math.pow(clamp(1 - ff.t / ff.dur, 0, 1), 1.5) : 0,
      blob: ff && ff.blobPos && alive ? ff.ghost * clamp(ff.t / 1.2, 0, 1) * clamp(1 - (ff.t - ff.dur) / 6, 0, 1) : 0,
      blobPos: ff && ff.blobPos,
    };
  }

  menuCamera(t) {
    const a = t * 0.05;
    this.camera.position.set(23 + Math.sin(a) * 12, 1.7, 9.8);
    this.camera.rotation.set(-0.05, Math.PI / 2 + Math.sin(a * 0.7) * 0.9, 0, 'YXZ');
    const fov = this.post.lensFov(70);
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  tick(dt) {
    this.missionT += dt;
    if (this.goT > 0) { this.goT -= dt; if (this.goT <= 0) { audio.beep(); this.hud.toast('Go', 'good'); this.coach('run'); } } else this.runT += dt;
    this.buildTargets();
    const L = this.local;
    if (this.mode === 'pvp' && this.missionT >= PVP_SETUP && !this._pvpGo) { this._pvpGo = true; this.hud.toast('Breach! Breach! Breach!', 'warn'); }
    if (this.missionT < 0.1) this._pvpGo = false;
    L.update(dt, this.input);
    if (!L.alive) this.spectate(dt);
    this.map.updateDoors(dt);
    if (this.authority) for (const b of this.bots) b.update(dt, this);
    else for (const b of this.bots) b.updatePuppet(dt);
    for (const b of this.bots) b.syncModel(dt);
    this.team?.update(dt);
    for (const r of this.remotes.values()) r.update(dt);
    this.updateGrenades(dt);
    this.updateCasings(dt);
    this.updateFx(dt);
    this.updateBlood(dt);
    this.updateGore(dt);
    L.hear(dt);
    if (L.speed > 0.4) this.post.kick(L.speed * dt * 0.35);
    this.metrics.peakHr = Math.max(this.metrics.peakHr || 0, L.hr);
    if (this.input.hit('KeyM')) { this.muted = !this.muted; audio.setVolume(this.muted ? 0 : this.settings.volume); this.hud.toast(this.muted ? 'Muted' : 'Sound on'); }
    if (this.input.hit('Minus') || this.input.hit('Equal')) {
      this.settings.sensitivity = clamp(+(this.settings.sensitivity * (this.input.hit('Equal') ? 1.1 : 1 / 1.1)).toFixed(3), 0.2, 3);
      saveSettings(this.settings); this.hud.toast(`Sensitivity ${this.settings.sensitivity.toFixed(2)}`);
    }
    if (this.range) this.updateRange(dt);
    else if (this.mode === 'goodboy') this.updateGoodBoy(dt);
    else this.updateRooms(dt);
    if (this.net.online) {
      this.sendT -= dt;
      if (this.sendT <= 0) {
        this.sendT = 0.05;
        this.net.send({ t: 'st', p: [+L.pos.x.toFixed(3), +L.pos.z.toFixed(3)], y: +L.yaw.toFixed(3), pi: +L.pitch.toFixed(3), c: +L.crouch.toFixed(2), l: +L.lean.toFixed(2), s: +L.speed.toFixed(2), f: L.flashlight ? 1 : 0, w: L.lo.current, a: L.alive ? 1 : 0, sh: L.lo.shield || 0, su: L.shieldMode, sl: L.shieldLight });
      }
      if (this.net.isHost && this.bots.length) {
        this.botSendT -= dt;
        if (this.botSendT <= 0) { this.botSendT = 0.1; this.net.sendClients({ t: 'bots', s: this.bots.map((b) => b.snapshot()) }); }
      }
    }
    if (this.authority) {
      this.checkT -= dt;
      if (this.checkT <= 0) { this.checkT = 0.5; this.checkEnd(); }
    }
    if ($('objectives').classList.contains('on')) this.showObjectives(true);
    audio.updateListener(this.camera);
    this.hud.update(dt, this);
  }

  spectate(dt) {
    const mates = [...this.remotes.values()].filter((r) => r.alive && r.team === this.local.team);
    const spec = $('spectate');
    if (mates.length) {
      const r = mates[this.specIdx % mates.length];
      this.camera.position.set(r.x + rightX(r.yaw) * r.lean * 0.38, 1.65 - 0.6 * r.crouch, r.z + rightZ(r.yaw) * r.lean * 0.38);
      this.camera.rotation.set(r.pitch, r.yaw, -r.lean * 0.16, 'YXZ');
      spec.textContent = `SPECTATING ${r.name.toUpperCase()} · CLICK TO CYCLE`;
    } else {
      const L = this.local;
      L.yaw -= this.input.mouse.dx * 0.002;
      L.pitch = clamp(L.pitch - this.input.mouse.dy * 0.002, -1.2, 1.2);
      // The camera goes down with you: drops, bounces off the floor and ends up on its side, still recording.
      const k = Math.min(1, L.deadT / 0.5), e = k * k, a = L.deadT - 0.5;
      const bounce = a > 0 ? Math.exp(-a * 7) * Math.abs(Math.sin(a * 16)) : 0;
      if (a > 0 && !L.thud) { L.thud = true; audio.footstep(null, 1.6); this.post.kick(1.5); }
      if (a <= 0) L.thud = false;
      this.camera.position.set(L.pos.x, 1.5 + (0.13 - 1.5) * e + bounce * 0.09, L.pos.z);
      this.camera.rotation.set(L.pitch * (1 - e * 0.8), L.yaw, 0.25 * k + 1.1 * e - bounce * 0.12, 'YXZ');
      spec.textContent = this.mode === 'solo' || this.mode === 'range' ? '' : 'YOU ARE DOWN';
    }
    void dt;
  }
}

const GB_CONTROLS = `<div class="gb-keys">
  <div><b>Q</b> left foot · <b>E</b> right foot. Alternate them or you trip.</div>
  <div>Hold <b>S</b> / <b>A</b> / <b>D</b> while stepping to step back or sideways. <b>Shift</b> for a long, loud stride.</div>
  <div>Standing still, hold <b>A</b> / <b>D</b> to lean. <b>C</b> crouch.</div>
  <div><b>Space</b> blinks (hold to keep your eyes shut). Dry eyes blur.</div>
  <div><b>X</b> magazine out · <b>R</b> seat a fresh one · <b>J</b> rack the slide. The last round locks it back.</div>
  <div><b>F</b> doors · <b>G</b> flashbang · <b>T</b> light · hold <b>H</b> tourniquet · <b>1</b>/<b>2</b> guns · <b>Tab</b> objective</div>
</div>`;

// Floating pickups for Good Boy levels.
function pickupMesh(kind) {
  const g = new THREE.Group();
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o });
  const box = (m, w, h, d, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const dark = mat(0x1c1d1f, { metalness: 0.3 });
  if (kind === 'a') { box(dark, 0.03, 0.13, 0.035); box(mat(0xc89a48, { metalness: 1, roughness: 0.3 }), 0.012, 0.01, 0.02, 0, 0.068); }
  else if (kind === 's' || kind === 'r') { box(dark, 0.03, 0.19, 0.065).rotation.z = 0.15; }
  else if (kind === 'h') { box(mat(0xe8e2d6), 0.26, 0.16, 0.14); box(mat(0xb0151d), 0.14, 0.04, 0.145); box(mat(0xb0151d), 0.04, 0.12, 0.145); }
  else if (kind === 'g') { box(dark, 0.06, 0.07, 0.8); box(dark, 0.04, 0.16, 0.06, 0, -0.1, -0.05); box(mat(0x2a2b2d), 0.05, 0.1, 0.24, 0, -0.02, 0.45); }
  else if (kind === 'v') { box(mat(0x3d4232), 0.4, 0.45, 0.12); box(mat(0x2d3125), 0.42, 0.08, 0.13, 0, 0.12); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  ring.position.y = -0.43;
  g.add(ring);
  return g;
}

const r3 = (p) => [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)];
const v3 = (a) => ({ x: a[0], y: a[1], z: a[2] });

const canvasTex = (size, draw) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
// Bullet hole: dark core, torn rim, a ring of chipped paint.
function holeTexture() {
  return canvasTex(64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(8,7,6,1)'); g.addColorStop(0.22, 'rgba(20,18,16,0.95)'); g.addColorStop(0.35, 'rgba(70,64,58,0.7)'); g.addColorStop(0.6, 'rgba(150,142,130,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(30,26,22,0.6)';
    for (let i = 0; i < 9; i++) { const a = Math.random() * 6.28, r = 9 + Math.random() * 8; x.beginPath(); x.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 1 + Math.random() * 2.5, 0, 7); x.fill(); }
  });
}
// Blood splatter: a dense core, satellite drops and streaks thrown outward.
function bloodTexture(seed) {
  return canvasTex(128, (x) => {
    let s = seed * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const col = (a) => `rgba(${70 + rnd() * 30 | 0},${4 + rnd() * 6 | 0},${4 + rnd() * 6 | 0},${a})`;
    for (let i = 0; i < 14; i++) { x.fillStyle = col(0.75); x.beginPath(); x.arc(64 + (rnd() - 0.5) * 34, 64 + (rnd() - 0.5) * 34, 6 + rnd() * 14, 0, 7); x.fill(); }
    for (let i = 0; i < 40; i++) {
      const a = rnd() * 6.28, r = 24 + rnd() * 36, rr = 0.8 + rnd() * 3.5;
      x.fillStyle = col(0.85); x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, rr, 0, 7); x.fill();
      if (rnd() < 0.35) { x.strokeStyle = col(0.7); x.lineWidth = rr; x.beginPath(); x.moveTo(64 + Math.cos(a) * 20, 64 + Math.sin(a) * 20); x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); x.stroke(); }
    }
  });
}
function smokeTexture() {
  return canvasTex(64, (x) => {
    for (let i = 0; i < 6; i++) {
      const cx = 32 + (Math.random() - 0.5) * 18, cy = 32 + (Math.random() - 0.5) * 18, r = 12 + Math.random() * 12;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    }
  });
}

CQB.game = new Game();
return { Game };
})();
