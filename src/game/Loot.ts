import { ITEMS, item, type ItemDef, type Rarity } from '../data/items';

/**
 * Random loot: gear rolled from a base item with rarity and affixes.
 * Rolled items are registered in ITEMS under ids like `steel_sword~k3x9a`
 * and saved alongside the game.
 */

export const GENERATED: Record<string, ItemDef> = {};

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const randi = (a: number, b: number) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p: number) => Math.random() < p;

export function registerGenerated(defs: ItemDef[] | undefined) {
  for (const d of defs ?? []) { GENERATED[d.id] = d; ITEMS[d.id] = d; }
}

/** generated defs whose id appears in `json` (a serialised save) */
export function generatedIn(json: string): ItemDef[] {
  return Object.values(GENERATED).filter((d) => json.includes(`"${d.id}"`));
}

// ------------------------------------------------------------------ bases
const TIERS: string[][] = [
  ['iron_dagger', 'iron_sword', 'iron_axe', 'iron_mace', 'hunting_bow', 'leather_armor', 'iron_armor', 'leather_hood', 'iron_helmet', 'wooden_shield', 'iron_shield', 'silver_band', 'silver_amulet'],
  ['steel_sword', 'steel_axe', 'steel_greatsword', 'iron_warhammer', 'long_bow', 'oak_staff', 'steel_armor', 'steel_helmet', 'steel_shield', 'mage_robe', 'pale_blade', 'orcish_waraxe', 'ring_vigor', 'ring_warding'],
  ['silverleaf_sword', 'silverleaf_greatsword', 'silverleaf_bow', 'silverleaf_armor', 'silverleaf_helm', 'orcish_greatsword', 'orcish_armor', 'orcish_helmet', 'highcrest_armor', 'highcrest_bow', 'ring_highcrest', 'amulet_warden'],
];

export function randomBase(level: number): string {
  const top = level >= 10 ? 2 : level >= 5 ? 1 : 0;
  // mostly the current tier, sometimes one below, rarely one above
  const r = Math.random();
  const t = Math.max(0, Math.min(2, r < 0.62 ? top : r < 0.92 ? top - 1 : top + 1));
  return pick(TIERS[t].filter((id) => ITEMS[id]));
}

const RANK: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const RARITY_MUL: Record<Rarity, number> = { common: 1, uncommon: 1, rare: 1.35, epic: 1.75, legendary: 2.3 };
const AFFIX_COUNT: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 3 };
const VALUE_MUL: Record<Rarity, number> = { common: 1, uncommon: 1.6, rare: 2.6, epic: 4.5, legendary: 8 };

/** `luck` 0 = ordinary find, 1 = champion / chest, 2 = boss */
export function rollRarity(luck = 0, min: Rarity = 'common'): Rarity {
  const w = [52 - luck * 18, 30, 13 + luck * 8, 4 + luck * 6, 1 + luck * 3];
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  let i = 0;
  for (; i < w.length - 1; i++) { r -= w[i]; if (r < 0) break; }
  return RANK[Math.max(i, RANK.indexOf(min))];
}

// ------------------------------------------------------------------ affixes
type Kind = 'melee' | 'bow' | 'staff' | 'armor' | 'shield' | 'jewelry';
interface Affix { name: string; pre: boolean; kinds: Kind[]; apply: (d: ItemDef, m: number) => void }

const bonus = (d: ItemDef, k: 'health' | 'magicka' | 'stamina', v: number) => { d.bonus = { ...d.bonus }; d.bonus[k] = (d.bonus[k] ?? 0) + Math.round(v); };
const dmg = (d: ItemDef, f: number) => { d.weapon!.damage = Math.round(d.weapon!.damage * f * 10) / 10; };

const AFFIXES: Affix[] = [
  { name: 'Keen', pre: true, kinds: ['melee', 'bow'], apply: (d, m) => dmg(d, 1 + rand(0.1, 0.18) * m) },
  { name: 'Brutal', pre: true, kinds: ['melee'], apply: (d, m) => { dmg(d, 1 + rand(0.2, 0.3) * m); d.weapon!.speed *= 0.95; } },
  { name: 'Swift', pre: true, kinds: ['melee'], apply: (d, m) => { d.weapon!.speed = Math.round(d.weapon!.speed * (1 + rand(0.07, 0.12) * m) * 100) / 100; } },
  { name: 'Flaming', pre: true, kinds: ['melee', 'staff'], apply: (d, m) => { d.weapon!.fire = (d.weapon!.fire ?? 0) + Math.round(rand(3, 6) * m); } },
  { name: 'Hallowed', pre: true, kinds: ['melee'], apply: (d, m) => { d.weapon!.holy = (d.weapon!.holy ?? 0) + Math.round(rand(6, 11) * m); } },
  { name: 'Vampiric', pre: true, kinds: ['melee'], apply: (d, m) => { d.weapon!.leech = Math.round(((d.weapon!.leech ?? 0) + rand(0.05, 0.08) * m) * 100) / 100; } },
  { name: 'Deadly', pre: true, kinds: ['melee', 'bow'], apply: (d, m) => { d.weapon!.crit = Math.round(((d.weapon!.crit ?? 0) + rand(0.06, 0.1) * m) * 100) / 100; } },
  { name: 'Potent', pre: true, kinds: ['staff'], apply: (d, m) => dmg(d, 1 + rand(0.15, 0.25) * m) },
  { name: 'Sturdy', pre: true, kinds: ['armor', 'shield'], apply: (d, m) => { if (d.armor) d.armor.rating = Math.round(d.armor.rating * (1 + rand(0.15, 0.25) * m)); if (d.shield) d.shield.rating = Math.round(d.shield.rating * (1 + rand(0.15, 0.25) * m)); } },
  { name: 'Warded', pre: true, kinds: ['jewelry', 'shield'], apply: (d, m) => { if (d.jewelry) { d.jewelry = { ...d.jewelry, armor: (d.jewelry.armor ?? 0) + Math.round(rand(4, 8) * m) }; } else if (d.shield) d.shield.block = Math.min(0.9, d.shield.block + 0.05 * m); } },
  { name: 'Arcane', pre: true, kinds: ['armor', 'staff'], apply: (d, m) => { if (d.armor) d.armor.magickaRegen = (d.armor.magickaRegen ?? 0) + Math.round(rand(0.1, 0.2) * m * 100) / 100; else bonus(d, 'magicka', rand(10, 20) * m); } },
  { name: 'of Vigor', pre: false, kinds: ['melee', 'armor', 'shield', 'jewelry'], apply: (d, m) => bonus(d, 'health', rand(10, 20) * m) },
  { name: 'of the Sage', pre: false, kinds: ['staff', 'armor', 'jewelry'], apply: (d, m) => bonus(d, 'magicka', rand(12, 22) * m) },
  { name: 'of Endurance', pre: false, kinds: ['melee', 'bow', 'armor', 'jewelry'], apply: (d, m) => bonus(d, 'stamina', rand(12, 22) * m) },
  { name: 'of the Fox', pre: false, kinds: ['melee', 'bow'], apply: (d, m) => { d.weapon!.crit = Math.round(((d.weapon!.crit ?? 0) + rand(0.05, 0.08) * m) * 100) / 100; } },
  { name: 'of Ruin', pre: false, kinds: ['melee', 'bow', 'staff'], apply: (d, m) => dmg(d, 1 + rand(0.08, 0.14) * m) },
  { name: 'of Embers', pre: false, kinds: ['melee', 'staff'], apply: (d, m) => { d.weapon!.fire = (d.weapon!.fire ?? 0) + Math.round(rand(2, 5) * m); } },
  { name: 'of Leeching', pre: false, kinds: ['melee'], apply: (d, m) => { d.weapon!.leech = Math.round(((d.weapon!.leech ?? 0) + rand(0.04, 0.07) * m) * 100) / 100; } },
];

const LEG_A = ['Dawn', 'Grim', 'Storm', 'Ash', 'Night', 'Sun', 'Wolf', 'Iron', 'Star', 'Blood', 'Frost', 'Gold', 'Thorn', 'Raven', 'Oath'];
const LEG_B: Record<Kind, string[]> = {
  melee: ['bane', 'reaver', 'cleaver', 'fang', 'song', 'breaker', 'edge', 'bite'],
  bow: ['string', 'flight', 'whisper', 'sting', 'reach'],
  staff: ['call', 'weave', 'spire', 'root', 'brand'],
  armor: ['ward', 'guard', 'mantle', 'hide', 'shell'],
  shield: ['wall', 'ward', 'bulwark', 'aegis'],
  jewelry: ['heart', 'eye', 'tear', 'seal', 'charm'],
};

function kindOf(d: ItemDef): Kind | null {
  if (d.weapon) return d.weapon.kind === 'bow' ? 'bow' : d.weapon.kind === 'staff' ? 'staff' : 'melee';
  if (d.armor) return 'armor';
  if (d.shield) return 'shield';
  if (d.jewelry) return 'jewelry';
  return null;
}

/** Roll a new item from `baseId` at `rarity`. Common rarity returns the base id unchanged. */
export function makeItem(baseId: string, rarity: Rarity): string {
  const base = item(baseId);
  const kind = kindOf(base);
  if (!kind || rarity === 'common' || base.unique) return baseId;
  const d: ItemDef = JSON.parse(JSON.stringify(base));
  const m = RARITY_MUL[rarity];
  const pool = AFFIXES.filter((a) => a.kinds.includes(kind));
  const chosen: Affix[] = [];
  let n = AFFIX_COUNT[rarity];
  while (n-- > 0 && pool.length) {
    const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    // one prefix and one suffix shown in the name; extra affixes still apply
    chosen.push(a);
    a.apply(d, m);
  }
  if (rarity === 'legendary') {
    // legendaries get a flat boost on top
    if (d.weapon) dmg(d, 1.15);
    if (d.armor) d.armor.rating = Math.round(d.armor.rating * 1.2);
  }
  const pre = chosen.find((a) => a.pre);
  const suf = chosen.find((a) => !a.pre);
  d.name = rarity === 'legendary'
    ? `${pick(LEG_A)}${pick(LEG_B[kind])}`
    : [pre?.name, base.name, suf?.name].filter(Boolean).join(' ');
  d.id = `${baseId}~${Math.random().toString(36).slice(2, 7)}`;
  d.base = baseId;
  d.rarity = rarity;
  d.value = Math.round(base.value * VALUE_MUL[rarity]);
  d.unique = false;
  const tags = chosen.map((a) => a.name.replace(/^of (the )?/, '')).join(', ');
  d.desc = rarity === 'legendary'
    ? `A legendary ${base.name.toLowerCase()}. ${tags}.`
    : `${rarity[0].toUpperCase() + rarity.slice(1)} ${base.name.toLowerCase()}. ${tags}.`;
  // a little colour shift on rare+ metal so finds look different
  if (rarity === 'epic') d.accent = 0x7a3ab0;
  if (rarity === 'legendary') d.accent = 0xd08a20;
  GENERATED[d.id] = d;
  ITEMS[d.id] = d;
  return d.id;
}

/** A random piece of gear for a character of `level`. */
export function randomGear(level: number, luck = 0, min: Rarity = 'common'): string {
  return makeItem(randomBase(level), rollRarity(luck, min));
}
