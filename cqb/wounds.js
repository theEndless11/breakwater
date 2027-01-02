CQB.wounds = (() => {
// Wound model shared by officers and suspects: armour, penetration, limb failure and bleeding.
// Whoever owns a body resolves hits on it (each player for themselves, the host for AI).
const { CALIBERS, ARMOR, HELMETS, stopChance } = CQB.weapons;

// Blood loss in hp/s per open wound. A leg hit can catch the femoral artery: unconscious in well under a
// minute, dead in a few without a tourniquet.
const BLEED = { thorax: 3, abdomen: 2, arm: 0.6, leg: 0.9 };

class Body {
  constructor(armor = 'none', helmet = 'none') {
    this.armor = armor; this.helmet = helmet;
    this.hp = 100;
    this.wounds = [];
    this.limbs = { armL: false, armR: false, legL: false, legR: false };
    this.ribs = false; // cracked by a round the plate stopped
  }
  get dead() { return this.hp <= 0; }
  get bleed() { return this.wounds.reduce((a, w) => a + w.rate, 0); }
  get legsOut() { return +this.limbs.legL + +this.limbs.legR; }
  get armsOut() { return +this.limbs.armL + +this.limbs.armR; }
  get untreated() { return this.wounds.some((w) => !w.treated && w.rate > 0); }

  // Protection level between the round and this zone.
  protection(hit) {
    if (hit.zone === 'head') { const h = HELMETS[this.helmet]; return hit.face ? h.face : h.level; }
    const a = ARMOR[this.armor];
    if (hit.zone === 'thorax') return hit.facing !== 'side' && a.plate ? a.plate : a.soft;
    if (hit.zone === 'abdomen') return a.soft;
    return 0;
  }

  // hit: {zone, side, face, facing, cal}. Returns {stopped, zone, limb, shock, dead}.
  hit(hit, rand = Math.random) {
    const c = CALIBERS[hit.cal] || CALIBERS['9mm'];
    if (this.hp <= 0) return { stopped: false, zone: hit.zone, shock: 0, dead: true };
    if (rand() < stopChance(this.protection(hit), c.pen)) {
      this.hp -= c.blunt;
      return { stopped: true, zone: hit.zone, shock: c.shock * 0.6, dead: this.hp <= 0 };
    }
    this.hp -= c.dmg[hit.zone] ?? c.dmg.thorax;
    let limb = null;
    if (hit.zone === 'arm' || hit.zone === 'leg') {
      limb = hit.zone + (hit.side > 0 ? 'R' : 'L');
      this.limbs[limb] = true;
    }
    if (hit.zone !== 'head') {
      const artery = hit.zone === 'leg' && rand() < 0.2;
      this.wounds.push({ zone: hit.zone, limb, rate: (artery ? 2.2 : BLEED[hit.zone]) * (hit.cal === 'buck' ? 0.5 : 1), treated: false });
    }
    return { stopped: false, zone: hit.zone, limb, shock: c.shock, dead: this.hp <= 0 };
  }

  // Bleed out; returns true on the frame the body dies.
  update(dt) {
    if (this.hp <= 0) return false;
    this.hp -= this.bleed * dt;
    return this.hp <= 0;
  }

  // A tourniquet stops a limb wound; a pressure dressing only slows a torso wound.
  treat() {
    const w = this.wounds.filter((x) => !x.treated && x.rate > 0).sort((a, b) => b.rate - a.rate)[0];
    if (!w) return null;
    w.treated = true;
    w.rate *= w.limb ? 0 : 0.3;
    return w;
  }
  stopBleeding() { for (const w of this.wounds) w.rate = 0; }
}
return { Body };
})();
