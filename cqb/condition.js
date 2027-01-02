// What being shot, stunned, deafened and frightened does to whoever you're playing.
// Shared by the close-quarters mode and the campaign. `game` supplies hud, post, metrics, missionT,
// indoors(), onLocalWound() and onLocalDeath().
CQB.condition = (() => {
const { clamp } = CQB.util;
const { WEAPONS, EARS, sanitizeKit } = CQB.weapons;
const { Body } = CQB.wounds;
const audio = CQB.audio;

class Condition {
  constructor(game) { this.game = game; this.wind = 1; this.shake = 0; this.recoilVP = 0; this.recoilVY = 0; this.dry = 0; this.eyesShut = false; this.lo = {}; this.equip(null); }
  get hp() { return Math.max(0, this.body.hp); }

  // Fresh, unhurt and calm in this kit.
  equip(kit) {
    this.kit = sanitizeKit(kit);
    this.body = new Body(this.kit.armor, this.kit.helmet);
    this.alive = true; this.stun = 0; this.shock = 0; this.gray = 0; this.deadT = 0;
    this.stress = 0; this.hr = this.peakHr = 72; this.calmT = 0; this.tts = 0; this.disorient = 0; this.winded = 0; this.dyingT = -1; this.dyingDur = 1; this.supT = 0;
    this.fumbleToastT = -9; this.pulseT = 0; this.breathT = 0; this.inhale = false;
    audio.setEarPro(this.kit.ears !== 'none');
  }

  // Shock fades over several seconds. Blood loss greys out vision the way falling blood pressure does:
  // colour goes first, then the edges close in, then it dims toward a blackout.
  updateWounds(dt) {
    this.shock = Math.max(0, this.shock - dt * 0.13);
    this.winded = Math.max(0, this.winded - dt);
    this.supT = Math.max(0, this.supT - dt);
    this.disorient = Math.max(0, this.disorient - dt * 0.12);
    this.tts = Math.max(0, this.tts - dt * 0.004);
    const target = this.dyingT >= 0 ? 1 : clamp(Math.max(this.shock * 1.15, (85 - this.hp) / 40), 0, 1);
    this.gray += (target - this.gray) * Math.min(1, dt * (target > this.gray ? 4 : 0.6));
  }

  // Heart rate follows stress (and blood loss); past ~115 bpm fine motor skills go, past ~145 the hands
  // shake, past ~175 vision tunnels and hearing shuts down (Siddle/Grossman; Klinger, Artwohl).
  addStress(k) { this.stress = Math.min(1, this.stress + k); this.calmT = 0; }
  updateStress(dt) {
    this.calmT += dt;
    if (this.calmT > 4) this.stress = Math.max(0, this.stress - dt * 0.035);
    const target = Math.min(195, 72 + 115 * this.stress + Math.max(0, 85 - this.hp) * 0.9 + 62 * (1 - this.wind));
    this.hr += (target - this.hr) * Math.min(1, dt * (target > this.hr ? 1.5 : 0.25));
    this.peakHr = Math.max(this.peakHr, this.hr);
  }
  get motorLoss() { return clamp((this.hr - 115) / 80, 0, 1); }

  // On the edge (pulse racing, blood running out, an arm hit), fine motor skills fail: you fumble.
  fumbles(note) {
    const p = clamp((this.hr - 150) / 45, 0, 1) * 0.3 + clamp((45 - this.hp) / 45, 0, 1) * 0.35 + this.body.armsOut * 0.12 + (this.dyingT >= 0 ? 0.5 : 0);
    if (Math.random() >= p) return false;
    if (note && this.game.missionT - this.fumbleToastT > 1.5) { this.game.hud.toast(note, 'warn'); this.fumbleToastT = this.game.missionT; }
    return true;
  }

  // Chance a shot leaves a stoppage: long mags feed worse, and stress and wounds bring limp wrists and
  // short-stroked actions (a one-handed pistol behind a shield most of all).
  jamChance(gun) {
    const pistol = gun.def === WEAPONS.glock;
    const ext = gun.cap > (gun.def.mags[1] ?? gun.def.mags[0]) ? 1.6 : 1;
    const stress = 1 + 7 * clamp((this.hr - 140) / 45, 0, 1);
    const hurt = 1 + 1.5 * this.body.armsOut + (this.lo.shield && pistol ? 0.5 : 0) + (this.dyingT >= 0 ? 2 : 0);
    return (pistol ? 0.0025 : 0.0018) * ext * stress * hurt;
  }

  // hit: {zone, side, face, facing, cal} from whoever shot us. Adrenaline blunts the pain: it lands like a
  // bat, not a sting, and the stress spike is what you notice.
  takeHit(hit) {
    if (!this.alive) return;
    if (this.dyingT >= 0) return this.die();
    const res = this.body.hit(hit);
    const g = this.game;
    g.metrics.hitsTaken++;
    this.shock = Math.min(1, this.shock + res.shock);
    this.addStress(res.stopped ? 0.35 : 0.6);
    g.hud.damage(res.stopped ? 0.3 : 0.8);
    if (res.stopped) {
      // Behind-armour blunt trauma: bruising, the wind knocked out, now and then a cracked rib.
      audio.armorHit(); audio.gasp();
      this.winded = 2.5 + res.shock * 2;
      if (res.zone === 'thorax' && hit.cal !== '9mm' && hit.cal !== 'buck' && Math.random() < 0.08) { this.body.ribs = true; res.ribs = true; }
    } else {
      audio.hurt();
      // Your own blood spits up onto the chest camera.
      if (res.zone !== 'leg' && Math.random() < 0.7) g.post.splatter(1 + ((Math.random() * 4) | 0), 0.5, 0.12, 0.4);
    }
    // Flinch: the hit throws your aim.
    this.recoilVP += (Math.random() - 0.3) * 3 * res.shock;
    this.recoilVY += (Math.random() - 0.5) * 4 * res.shock;
    this.shake = Math.max(this.shake, 0.012 + 0.02 * res.shock);
    if (res.dead) return res.zone === 'head' ? this.die() : this.startDying();
    g.onLocalWound(res);
  }

  // Nothing but a brain hit stops you instantly: there are seconds of oxygen left, and the world greys,
  // narrows and goes dark while you sink.
  startDying() {
    if (this.dyingT >= 0 || !this.alive) return;
    this.body.hp = 1;
    this.body.stopBleeding();
    this.dyingT = 2.5 + Math.random() * 2.5;
    this.dyingDur = this.dyingT;
    this.game.hud.toast("You're going down", 'bad');
  }

  // A round cracking past within a metre or so.
  nearMiss(k) {
    this.addStress(0.25 * k);
    this.supT = Math.max(this.supT, 0.35 * k);
  }

  // Impulse noise exposure (1 = your own rifle shot); electronic ear pro clamps it.
  earDose(d) {
    this.tts = Math.min(1, this.tts + d * 0.045 * (this.game.indoors(this) ? 1.5 : 1) * (1 - EARS[this.kit.ears].protect));
  }

  // Flashbang: `eyes` from the flash (facing, distance, sight line), `blast` from the bang (distance only).
  flashbang(eyes, blast, dist) {
    const protect = EARS[this.kit.ears].protect;
    this.addStress(0.4 * Math.max(eyes, blast));
    this.stun = Math.max(this.stun, eyes * 4);
    this.disorient = Math.max(this.disorient, blast);
    this.tts = Math.min(1, this.tts + blast * 0.5 * (1 - protect * 0.7));
    audio.deafen(blast * (1 - protect * 0.75), 4 + blast * 12);
    if (dist < 1.4) this.takeBlast((1.4 - dist) * 12);
  }
  takeBlast(dmg) {
    this.body.hp -= dmg;
    this.shock = Math.min(1, this.shock + 0.4);
    this.game.hud.damage(0.5);
    if (this.body.hp <= 0) this.startDying();
  }

  shieldHit(cal) {
    if (!this.alive) return;
    this.sk.vz -= cal === '9mm' || cal === 'buck' ? 0.6 : 1.4;
    this.shock = Math.min(1, this.shock + (cal === '9mm' || cal === 'buck' ? 0.05 : 0.15));
    this.shake = Math.max(this.shake, 0.008);
    audio.shieldHit(null);
  }

  get dying() { return this.alive && this.dyingT >= 0 ? 1 - this.dyingT / this.dyingDur : 0; }
  // Greying out runs colour, then periphery, then light; dying runs the same course in seconds.
  get vision() {
    const stressTunnel = clamp((this.hr - 150) / 40, 0, 1) * 0.35, dying = this.dying;
    return {
      tunnel: clamp(Math.max(this.gray * 0.45 + this.shock * 0.3, clamp((60 - this.hp) / 45, 0, 1) * 0.65, dying) + stressTunnel + this.supT * 0.5, 0, 0.95),
      blur: this.shock * 0.006 + clamp((40 - this.hp) / 40, 0, 1) * 0.004 + this.disorient * 0.003 + dying * 0.006 + Math.pow(clamp((this.dry - 0.45) / 0.55, 0, 1), 1.6) * 0.014,
      fade: Math.max(clamp((30 - this.hp) / 30, 0, 1) * 0.75, dying, this.eyesShut ? 1 : 0),
    };
  }

  // Hearing: gunfire threshold shift, auditory exclusion past ~145 bpm, and fading as consciousness goes.
  // You hear your own pulse once it's pounding, and your breathing follows your heart rate.
  hear(dt) {
    const alive = this.alive;
    audio.setHearing(this.tts, alive ? clamp((this.hr - 140) / 45, 0, 1) : 0, alive ? Math.max(clamp((20 - this.hp) / 20, 0, 1) * 0.7, this.dying) : 1);
    if (!alive) return;
    const pound = clamp((this.hr - 125) / 55, 0, 1);
    this.pulseT -= dt;
    if (pound > 0 && this.pulseT <= 0) { audio.heartbeat(0.3 + pound * 0.7); this.pulseT = 60 / this.hr; }
    this.breathT -= dt;
    if (this.breathT <= 0) {
      const ex = clamp((this.hr - 92) / 65, 0, 1);
      this.inhale = !this.inhale;
      audio.breath(this.inhale, ex);
      this.breathT = (this.inhale ? 1.3 : 1.9) * (1 - ex * 0.62);
    }
  }
}
return { Condition };
})();
