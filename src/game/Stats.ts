import { PERKS, RACES, SKILL_IDS, SKILL_NAMES, type PerkId, type RaceId, type SkillId } from '../data/skills';
import type { SpellId } from '../data/spells';
import type { Notifier } from './types';

export interface Appearance {
  skin: number;
  hair: number;
  hairStyle: number;
  beard: boolean;
  cloth: number;
  body?: 'm' | 'f';
}

export interface Buff {
  id: string;
  name: string;
  time: number;
  health?: number; // per second
  magicka?: number;
  stamina?: number;
  armor?: number;
  /** melee damage bonus (0.3 = +30%) */
  damage?: number;
  /** detection range multiplier */
  stealth?: number;
  /** extra critical-hit chance */
  crit?: number;
}

export type Blessing = 'warrior' | 'mage' | 'thief' | null;

export interface EquipBonus {
  armor: number;
  health: number;
  magicka: number;
  stamina: number;
  magickaRegen: number;
  heavy: boolean;
}

export class Stats {
  name = 'Wanderer';
  race: RaceId = 'human';
  look: Appearance = { skin: 0xe0ac80, hair: 0x5a3a20, hairStyle: 1, beard: false, cloth: 0x6b5a3a };
  level = 1;
  xp = 0;
  baseHealth = 100;
  baseMagicka = 100;
  baseStamina = 100;
  health = 100;
  magicka = 100;
  stamina = 100;
  skills = {} as Record<SkillId, { level: number; xp: number }>;
  perks = new Set<PerkId>();
  perkPoints = 0;
  attrPoints = 0;
  crystals = 0;
  blessing: Blessing = null;
  spells: SpellId[] = [];
  activeSpell: SpellId | null = null;
  /** spell keys 6,7,8,9,0 */
  spellbar: (SpellId | null)[] = [null, null, null, null, null];
  buffs: Buff[] = [];
  equip: EquipBonus = { armor: 0, health: 0, magicka: 0, stamina: 0, magickaRegen: 0, heavy: false };
  kills = 0;
  private notifier: Notifier | null = null;
  onLevelUp: (() => void) | null = null;

  constructor() {
    for (const s of SKILL_IDS) this.skills[s] = { level: 15, xp: 0 };
  }

  setNotifier(n: Notifier) { this.notifier = n; }

  applyRace(r: RaceId) {
    this.race = r;
    const def = RACES[r];
    for (const s of SKILL_IDS) this.skills[s] = { level: 15 + (def.skills[s] ?? 0), xp: 0 };
    this.baseHealth = 100 + def.health;
    this.baseMagicka = 100 + def.magicka;
    this.baseStamina = 100 + def.stamina;
    if (r === 'elf') { this.spells = ['firebolt', 'heal']; }
    else this.spells = ['heal'];
    this.activeSpell = this.spells[0];
    this.spellbar = [null, null, null, null, null];
    this.spells.forEach((id) => this.addToSpellbar(id));
    this.fullRestore();
  }

  /** Put a spell on the spell bar (slot 0..4 = keys 6..0); without a slot, the first free one. */
  addToSpellbar(id: SpellId, slot?: number): number {
    if (slot === undefined) {
      const have = this.spellbar.indexOf(id);
      if (have >= 0) return have;
      slot = this.spellbar.indexOf(null);
      if (slot < 0) return -1;
    }
    const prev = this.spellbar.indexOf(id);
    if (prev >= 0) this.spellbar[prev] = null;
    this.spellbar[slot] = id;
    return slot;
  }

  get maxHealth() { return this.baseHealth + this.crystals * 15 + this.equip.health; }
  get maxMagicka() { return this.baseMagicka + this.equip.magicka; }
  get maxStamina() { return this.baseStamina + this.crystals * 5 + this.equip.stamina; }

  get armorRating() {
    let a = this.equip.armor * (this.has('toughened') ? 1.25 : 1);
    a *= 1 + (this.skills.armor.level - 15) * 0.006;
    for (const b of this.buffs) a += b.armor ?? 0;
    return Math.round(a);
  }

  fullRestore() {
    this.health = this.maxHealth;
    this.magicka = this.maxMagicka;
    this.stamina = this.maxStamina;
  }

  has(p: PerkId) { return this.perks.has(p); }

  skill(s: SkillId) { return this.skills[s].level; }

  buffSum(k: 'damage' | 'crit') { return this.buffs.reduce((s, b) => s + (b[k] ?? 0), 0); }
  get stealthMul() { return this.buffs.reduce((m, b) => m * (b.stealth ?? 1), 1); }

  get xpToNext() { return 80 + this.level * 45; }

  addXP(amount: number) {
    this.xp += Math.round(amount);
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.attrPoints++;
      this.perkPoints++;
      this.notifier?.notify(`Level ${this.level}! Choose an attribute and a perk in the Skills menu.`, 'level');
      this.onLevelUp?.();
    }
  }

  /** Increase skill experience by use. */
  useSkill(s: SkillId, amount: number) {
    const sk = this.skills[s];
    if (sk.level >= 100) return;
    const bonus = this.blessing === 'warrior' && ['oneHanded', 'twoHanded', 'block', 'armor'].includes(s) ? 1.2
      : this.blessing === 'mage' && ['destruction', 'restoration'].includes(s) ? 1.2
        : this.blessing === 'thief' && ['sneak', 'archery', 'speech'].includes(s) ? 1.2 : 1;
    sk.xp += amount * bonus;
    let need = 6 + sk.level * 0.6;
    while (sk.xp >= need && sk.level < 100) {
      sk.xp -= need;
      sk.level++;
      this.notifier?.notify(`${SKILL_NAMES[s]} increased to ${sk.level}`, 'skill');
      this.addXP(sk.level);
      need = 6 + sk.level * 0.6;
    }
  }

  skillProgress(s: SkillId) {
    const sk = this.skills[s];
    return sk.xp / (6 + sk.level * 0.6);
  }

  chooseAttribute(a: 'health' | 'magicka' | 'stamina') {
    if (this.attrPoints <= 0) return;
    this.attrPoints--;
    if (a === 'health') { this.baseHealth += 10; this.health += 10; }
    if (a === 'magicka') { this.baseMagicka += 10; this.magicka += 10; }
    if (a === 'stamina') { this.baseStamina += 10; this.stamina += 10; }
  }

  canTakePerk(p: PerkId) {
    const def = PERKS.find((x) => x.id === p)!;
    return this.perkPoints > 0 && !this.perks.has(p) && this.skill(def.skill) >= def.req;
  }

  takePerk(p: PerkId) {
    if (!this.canTakePerk(p)) return false;
    this.perks.add(p);
    this.perkPoints--;
    return true;
  }

  addBuff(b: Buff) {
    const existing = this.buffs.find((x) => x.id === b.id);
    if (existing) { existing.time = Math.max(existing.time, b.time); Object.assign(existing, b); }
    else this.buffs.push(b);
  }

  /** Regeneration + buffs. `combat` slows health regen. */
  tick(dt: number, combat: boolean, sprinting: boolean, blocking: boolean) {
    const hpRegen = combat ? 0.15 : 0.9;
    let mgRegen = this.maxMagicka * 0.03 * (1 + this.equip.magickaRegen) * (this.has('recovery') ? 1.5 : 1) * (this.blessing === 'mage' ? 1.25 : 1);
    if (combat) mgRegen *= 0.66;
    const stRegen = sprinting || blocking ? 0 : this.maxStamina * (combat ? 0.06 : 0.1);
    let dh = hpRegen, dm = mgRegen, ds = stRegen;
    for (let i = this.buffs.length - 1; i >= 0; i--) {
      const b = this.buffs[i];
      dh += b.health ?? 0; dm += b.magicka ?? 0; ds += b.stamina ?? 0;
      b.time -= dt;
      if (b.time <= 0) {
        this.buffs.splice(i, 1);
        if (b.armor) this.notifier?.notify(`${b.name} has worn off.`, 'info');
      }
    }
    this.health = Math.min(this.maxHealth, this.health + dh * dt);
    this.magicka = Math.min(this.maxMagicka, this.magicka + dm * dt);
    this.stamina = Math.min(this.maxStamina, this.stamina + ds * dt);
  }

  serialize() {
    return {
      name: this.name, race: this.race, look: this.look, level: this.level, xp: this.xp,
      baseHealth: this.baseHealth, baseMagicka: this.baseMagicka, baseStamina: this.baseStamina,
      health: this.health, magicka: this.magicka, stamina: this.stamina,
      skills: this.skills, perks: [...this.perks], perkPoints: this.perkPoints, attrPoints: this.attrPoints,
      crystals: this.crystals, blessing: this.blessing, spells: this.spells, activeSpell: this.activeSpell, spellbar: [...this.spellbar], kills: this.kills,
    };
  }

  load(d: ReturnType<Stats['serialize']>) {
    Object.assign(this, { ...d, perks: new Set(d.perks) });
    this.buffs = [];
    const bar = (d as { spellbar?: (SpellId | null)[] }).spellbar;
    this.spellbar = [null, null, null, null, null];
    if (bar) bar.slice(0, 5).forEach((id, i) => { if (id && this.spells.includes(id)) this.spellbar[i] = id; });
    else this.spells.forEach((id) => this.addToSpellbar(id));
  }
}
