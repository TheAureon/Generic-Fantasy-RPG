import type { SkillId } from './skills';
import type { SpellId } from './spells';

export type ItemType =
  | 'weapon' | 'armor' | 'shield' | 'potion' | 'food' | 'misc' | 'ammo' | 'book' | 'jewelry' | 'quest';

export type WeaponKind = 'dagger' | 'sword' | 'axe' | 'mace' | 'greatsword' | 'warhammer' | 'bow' | 'staff';

export interface WeaponStats {
  kind: WeaponKind;
  damage: number;
  speed: number; // attacks per second multiplier
  reach: number;
  twoHanded: boolean;
  skill: SkillId;
  fire?: number; // bonus fire damage
  /** staves: spell bolt fired on attack */
  bolt?: 'firebolt' | 'frostspike';
  frost?: number;
  /** bonus damage against the undead */
  holy?: number;
  /** extra critical-hit chance (0..1) */
  crit?: number;
  /** fraction of damage dealt returned as health */
  leech?: number;
}

export interface ArmorStats {
  slot: 'head' | 'body';
  rating: number;
  heavy: boolean;
  magickaRegen?: number;
}

export interface Effect {
  health?: number;
  magicka?: number;
  stamina?: number;
  /** if set, effect is applied over this many seconds */
  duration?: number;
}

export interface JewelryStats {
  slot: 'amulet' | 'ring';
  health?: number;
  magicka?: number;
  stamina?: number;
  armor?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  type: ItemType;
  value: number;
  weight: number;
  desc?: string;
  weapon?: WeaponStats;
  armor?: ArmorStats;
  shield?: { rating: number; block: number };
  effect?: Effect;
  tome?: SpellId;
  jewelry?: JewelryStats;
  ammoDamage?: number;
  /** colours used to build the low-poly model */
  color: number;
  accent?: number;
  unique?: boolean;
  /** randomly rolled items: the item they were rolled from (used for models) */
  base?: string;
  rarity?: Rarity;
  /** rolled attribute bonuses on any wearable */
  bonus?: { health?: number; magicka?: number; stamina?: number };
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITY_COLOR: Record<Rarity, string> = { common: '#e8e0d0', uncommon: '#7ed46a', rare: '#5aa8ff', epic: '#c07aff', legendary: '#ffa030' };
export const baseOf = (def: ItemDef | null | undefined) => (def ? def.base ?? def.id : undefined);


const I: ItemDef[] = [
  // ---------------------------------------------------------------- weapons
  { id: 'iron_dagger', name: 'Iron Dagger', type: 'weapon', value: 10, weight: 2, color: 0x9a9a9a, accent: 0x5a3a20,
    weapon: { kind: 'dagger', damage: 5, speed: 1.45, reach: 1.7, twoHanded: false, skill: 'oneHanded' } },
  { id: 'iron_sword', name: 'Iron Sword', type: 'weapon', value: 25, weight: 9, color: 0x9a9a9a, accent: 0x5a3a20,
    weapon: { kind: 'sword', damage: 8, speed: 1.0, reach: 2.3, twoHanded: false, skill: 'oneHanded' } },
  { id: 'steel_sword', name: 'Steel Sword', type: 'weapon', value: 60, weight: 10, color: 0xc8ccd2, accent: 0x3a2a1a,
    weapon: { kind: 'sword', damage: 11, speed: 1.0, reach: 2.35, twoHanded: false, skill: 'oneHanded' } },
  { id: 'silverleaf_sword', name: 'Silverleaf Sword', type: 'weapon', value: 220, weight: 8, color: 0xe8e0b0, accent: 0x2f6b3a,
    weapon: { kind: 'sword', damage: 15, speed: 1.08, reach: 2.4, twoHanded: false, skill: 'oneHanded' } },
  { id: 'runic_blade', name: 'Emberbrand', type: 'weapon', value: 800, weight: 9, unique: true, color: 0x4a4560, accent: 0xff6a20,
    desc: 'An ancient blade that smoulders with inner fire. Burns for 6 extra fire damage.',
    weapon: { kind: 'sword', damage: 19, speed: 1.05, reach: 2.45, twoHanded: false, skill: 'oneHanded', fire: 6 } },
  { id: 'iron_axe', name: 'Iron War Axe', type: 'weapon', value: 30, weight: 11, color: 0x9a9a9a, accent: 0x5a3a20,
    weapon: { kind: 'axe', damage: 9, speed: 0.92, reach: 2.1, twoHanded: false, skill: 'oneHanded' } },
  { id: 'steel_axe', name: 'Steel War Axe', type: 'weapon', value: 70, weight: 12, color: 0xc8ccd2, accent: 0x3a2a1a,
    weapon: { kind: 'axe', damage: 12, speed: 0.92, reach: 2.15, twoHanded: false, skill: 'oneHanded' } },
  { id: 'iron_mace', name: 'Iron Mace', type: 'weapon', value: 35, weight: 13, color: 0x8a8a8a, accent: 0x5a3a20,
    weapon: { kind: 'mace', damage: 10, speed: 0.85, reach: 2.1, twoHanded: false, skill: 'oneHanded' } },
  { id: 'steel_greatsword', name: 'Steel Greatsword', type: 'weapon', value: 120, weight: 17, color: 0xc8ccd2, accent: 0x3a2a1a,
    weapon: { kind: 'greatsword', damage: 18, speed: 0.72, reach: 2.9, twoHanded: true, skill: 'twoHanded' } },
  { id: 'iron_warhammer', name: 'Iron Warhammer', type: 'weapon', value: 90, weight: 22, color: 0x8a8a8a, accent: 0x5a3a20,
    weapon: { kind: 'warhammer', damage: 20, speed: 0.6, reach: 2.7, twoHanded: true, skill: 'twoHanded' } },
  { id: 'silverleaf_greatsword', name: 'Silverleaf Greatsword', type: 'weapon', value: 380, weight: 15, color: 0xe8e0b0, accent: 0x2f6b3a,
    weapon: { kind: 'greatsword', damage: 25, speed: 0.78, reach: 3.0, twoHanded: true, skill: 'twoHanded' } },
  { id: 'hunting_bow', name: 'Hunting Bow', type: 'weapon', value: 40, weight: 7, color: 0x7a5230, accent: 0xddd2b0,
    weapon: { kind: 'bow', damage: 9, speed: 1.0, reach: 0, twoHanded: true, skill: 'archery' } },
  { id: 'long_bow', name: 'Yew Longbow', type: 'weapon', value: 110, weight: 8, color: 0x5a3a1a, accent: 0xddd2b0,
    weapon: { kind: 'bow', damage: 13, speed: 0.9, reach: 0, twoHanded: true, skill: 'archery' } },
  { id: 'silverleaf_bow', name: 'Silverleaf Bow', type: 'weapon', value: 320, weight: 6, color: 0xe8e0b0, accent: 0x2f6b3a,
    weapon: { kind: 'bow', damage: 18, speed: 1.1, reach: 0, twoHanded: true, skill: 'archery' } },
  { id: 'bone_club', name: 'Bone Club', type: 'weapon', value: 8, weight: 8, color: 0xe0d8c0, accent: 0xb0a890,
    weapon: { kind: 'mace', damage: 7, speed: 0.95, reach: 2.0, twoHanded: false, skill: 'oneHanded' } },

  { id: 'oak_staff', name: 'Oaken Staff', type: 'weapon', value: 120, weight: 5, color: 0xff7030, accent: 0x6a4428,
    desc: 'Attacks hurl a small firebolt. Scales with Destruction.',
    weapon: { kind: 'staff', damage: 10, speed: 1.0, reach: 2.2, twoHanded: true, skill: 'destruction', bolt: 'firebolt' } },
  { id: 'gravestaff', name: 'Vessa\'s Gravestaff', type: 'weapon', value: 650, weight: 5, unique: true, color: 0x9a50ff, accent: 0x2a2030,
    desc: 'The necromancer\'s staff. Attacks fire piercing frost spikes.',
    weapon: { kind: 'staff', damage: 19, speed: 1.05, reach: 2.2, twoHanded: true, skill: 'destruction', bolt: 'frostspike', frost: 4 } },
  { id: 'goblin_cleaver', name: 'Goblin Cleaver', type: 'weapon', value: 45, weight: 10, color: 0x7a6a5a, accent: 0x4a3a20,
    weapon: { kind: 'axe', damage: 10, speed: 1.05, reach: 2.0, twoHanded: false, skill: 'oneHanded' } },
  { id: 'cinder_maul', name: 'Cinderfall', type: 'weapon', value: 1100, weight: 20, unique: true, color: 0x3a2a2a, accent: 0xff5010,
    desc: 'Malgrath\'s maul, still glowing from the Rift. Burns for 8 extra fire damage.',
    weapon: { kind: 'warhammer', damage: 30, speed: 0.66, reach: 2.8, twoHanded: true, skill: 'twoHanded', fire: 8 } },
  { id: 'ember_staff', name: 'Staff of the Rift', type: 'weapon', value: 700, weight: 5, color: 0xff5010, accent: 0x2a2020,
    desc: 'Forged around an ember core. Attacks hurl powerful firebolts.',
    weapon: { kind: 'staff', damage: 22, speed: 1.0, reach: 2.2, twoHanded: true, skill: 'destruction', bolt: 'firebolt', fire: 6 } },
  { id: 'wyrmfang', name: 'Wyrmfang', type: 'weapon', value: 900, weight: 9, unique: true, color: 0xe8e0c8, accent: 0x6a1a1a,
    desc: 'Forged around a wyvern\'s fang. Burns for 5 extra fire damage.',
    weapon: { kind: 'sword', damage: 23, speed: 1.05, reach: 2.5, twoHanded: false, skill: 'oneHanded', fire: 5 } },

  { id: 'pale_blade', name: 'Pale Knight\'s Blade', type: 'weapon', value: 160, weight: 10, color: 0xe0d8b8, accent: 0x8a7a40,
    weapon: { kind: 'sword', damage: 14, speed: 1.0, reach: 2.4, twoHanded: false, skill: 'oneHanded', frost: 2 } },
  { id: 'goldenbrand', name: 'Goldenbrand', type: 'weapon', value: 2500, weight: 9, unique: true, color: 0xf0d060, accent: 0xfff4c0,
    desc: 'The sword of the Golden Legend, forged from the Sunstone. Burns for 6 fire damage and sears the undead for 18 more.',
    weapon: { kind: 'sword', damage: 28, speed: 1.1, reach: 2.55, twoHanded: false, skill: 'oneHanded', fire: 6, holy: 18 } },
  { id: 'orcish_waraxe', name: 'Orcish War Axe', type: 'weapon', value: 110, weight: 13, color: 0x5a6a4a, accent: 0x3a2a1a,
    weapon: { kind: 'axe', damage: 14, speed: 0.9, reach: 2.2, twoHanded: false, skill: 'oneHanded' } },
  { id: 'orcish_greatsword', name: 'Orcish Greatsword', type: 'weapon', value: 210, weight: 19, color: 0x5a6a4a, accent: 0x3a2a1a,
    weapon: { kind: 'greatsword', damage: 22, speed: 0.72, reach: 2.9, twoHanded: true, skill: 'twoHanded' } },
  { id: 'gorebrand_cleaver', name: 'Gorebrand', type: 'weapon', value: 1200, weight: 21, unique: true, color: 0x4a4a42, accent: 0x8a1a1a,
    desc: 'Ugrak\'s brutal warhammer, notched from a hundred raids.',
    weapon: { kind: 'warhammer', damage: 33, speed: 0.64, reach: 2.8, twoHanded: true, skill: 'twoHanded' } },
  { id: 'shadowfang', name: 'Shadowfang', type: 'weapon', value: 750, weight: 3, unique: true, color: 0x2a2a34, accent: 0x6a40a0,
    desc: 'Black Tam\'s dagger. Quick, quiet and cruel. Chills for 4 frost damage.',
    weapon: { kind: 'dagger', damage: 13, speed: 1.55, reach: 1.8, twoHanded: false, skill: 'oneHanded', frost: 4 } },
  { id: 'sunfall_staff', name: 'Staff of Sunfall', type: 'weapon', value: 900, weight: 5, unique: true, color: 0xffd860, accent: 0xe8e0c8,
    desc: 'The Warden\'s staff, warm as noon. Attacks hurl powerful firebolts.',
    weapon: { kind: 'staff', damage: 20, speed: 1.05, reach: 2.2, twoHanded: true, skill: 'destruction', bolt: 'firebolt', fire: 8 } },
  { id: 'highcrest_bow', name: 'Highcrest Warbow', type: 'weapon', value: 260, weight: 8, color: 0x3a2a1a, accent: 0xd0b050,
    weapon: { kind: 'bow', damage: 16, speed: 0.95, reach: 0, twoHanded: true, skill: 'archery' } },

  // ------------------------------------------------------------------ ammo
  { id: 'iron_arrow', name: 'Iron Arrow', type: 'ammo', value: 1, weight: 0, color: 0x9a9a9a, accent: 0xffffff, ammoDamage: 3 },
  { id: 'steel_arrow', name: 'Steel Arrow', type: 'ammo', value: 2, weight: 0, color: 0xc8ccd2, accent: 0xff4040, ammoDamage: 6 },

  // ----------------------------------------------------------------- armour
  { id: 'cloth_tunic', name: 'Traveller\'s Tunic', type: 'armor', value: 5, weight: 2, color: 0x6b5a3a, armor: { slot: 'body', rating: 2, heavy: false } },
  { id: 'leather_armor', name: 'Leather Armour', type: 'armor', value: 60, weight: 8, color: 0x6a4424, accent: 0x3a2412, armor: { slot: 'body', rating: 12, heavy: false } },
  { id: 'iron_armor', name: 'Iron Armour', type: 'armor', value: 120, weight: 25, color: 0x80848a, accent: 0x5a3a20, armor: { slot: 'body', rating: 20, heavy: true } },
  { id: 'steel_armor', name: 'Steel Plate', type: 'armor', value: 260, weight: 30, color: 0xb8bcc4, accent: 0x7a1e1e, armor: { slot: 'body', rating: 28, heavy: true } },
  { id: 'silverleaf_armor', name: 'Silverleaf Mail', type: 'armor', value: 520, weight: 14, color: 0xd8d0a0, accent: 0x2f6b3a, armor: { slot: 'body', rating: 30, heavy: false } },
  { id: 'mage_robe', name: 'Apprentice Robe', type: 'armor', value: 90, weight: 2, color: 0x3a3a8a, accent: 0xd0b050, desc: 'Magicka regenerates 50% faster.',
    armor: { slot: 'body', rating: 3, heavy: false, magickaRegen: 0.5 } },
  { id: 'dragonscale_armor', name: 'Dragonscale Armour', type: 'armor', value: 900, weight: 16, color: 0x7a2a24, accent: 0xd8b860,
    desc: 'Overlapping wyvern scales. Light, yet harder than steel.', armor: { slot: 'body', rating: 38, heavy: false } },
  { id: 'dragonscale_helm', name: 'Dragonscale Helm', type: 'armor', value: 400, weight: 4, color: 0x7a2a24, accent: 0xd8b860, armor: { slot: 'head', rating: 13, heavy: false } },
  { id: 'orcish_armor', name: 'Orcish Armour', type: 'armor', value: 380, weight: 32, color: 0x5a6a4a, accent: 0x3a2a1a, armor: { slot: 'body', rating: 32, heavy: true } },
  { id: 'orcish_helmet', name: 'Orcish Helmet', type: 'armor', value: 160, weight: 6, color: 0x5a6a4a, accent: 0x3a2a1a, armor: { slot: 'head', rating: 12, heavy: true } },
  { id: 'highcrest_armor', name: 'Highcrest Guard Plate', type: 'armor', value: 340, weight: 28, color: 0xa8acb4, accent: 0x6a1a2a, armor: { slot: 'body', rating: 30, heavy: true } },
  { id: 'crown_pale', name: 'Crown of the Pale King', type: 'armor', value: 900, weight: 2, unique: true, color: 0xe8d070, accent: 0x80d0ff,
    desc: 'A cold golden crown. Whoever wears it feels watched.', armor: { slot: 'head', rating: 15, heavy: false } },
  { id: 'leather_hood', name: 'Leather Hood', type: 'armor', value: 20, weight: 1, color: 0x6a4424, armor: { slot: 'head', rating: 4, heavy: false } },
  { id: 'iron_helmet', name: 'Iron Helmet', type: 'armor', value: 50, weight: 5, color: 0x80848a, armor: { slot: 'head', rating: 7, heavy: true } },
  { id: 'steel_helmet', name: 'Steel Helm', type: 'armor', value: 110, weight: 5, color: 0xb8bcc4, accent: 0x7a1e1e, armor: { slot: 'head', rating: 10, heavy: true } },
  { id: 'silverleaf_helm', name: 'Silverleaf Circlet', type: 'armor', value: 240, weight: 1, color: 0xd8d0a0, accent: 0x2f6b3a, armor: { slot: 'head', rating: 11, heavy: false } },
  { id: 'horned_helm', name: 'Barrow Lord\'s Horned Helm', type: 'armor', value: 400, weight: 6, unique: true, color: 0x4a4a52, accent: 0xd8d0b0,
    desc: 'A heavy helm worn by the risen lord of Hollowpeak.', armor: { slot: 'head', rating: 14, heavy: true } },

  // ----------------------------------------------------------------- shields
  { id: 'wooden_shield', name: 'Wooden Shield', type: 'shield', value: 15, weight: 6, color: 0x7a5230, accent: 0x8a8a8a, shield: { rating: 6, block: 0.6 } },
  { id: 'iron_shield', name: 'Iron Shield', type: 'shield', value: 60, weight: 12, color: 0x80848a, accent: 0x5a3a20, shield: { rating: 10, block: 0.7 } },
  { id: 'steel_shield', name: 'Oakvale Guard Shield', type: 'shield', value: 140, weight: 12, color: 0x2a4a8a, accent: 0xd0b050, shield: { rating: 14, block: 0.78 } },

  // ---------------------------------------------------------------- jewelry
  { id: 'silver_ring', name: 'Rolf\'s Silver Ring', type: 'quest', value: 50, weight: 0, color: 0xd0d0d8, desc: 'A family heirloom engraved with an oak leaf.' },
  { id: 'ring_vigor', name: 'Ring of Vigour', type: 'jewelry', value: 200, weight: 0, color: 0xd0b050, accent: 0x40c040, jewelry: { slot: 'ring', stamina: 25 } },
  { id: 'ring_warding', name: 'Ring of Warding', type: 'jewelry', value: 220, weight: 0, color: 0xd0d0d8, accent: 0x4080ff, jewelry: { slot: 'ring', armor: 12 } },
  { id: 'amulet_ember', name: 'Ember Amulet', type: 'jewelry', value: 500, weight: 0, unique: true, color: 0xd0b050, accent: 0xff5020,
    desc: 'The relic of Oakvale, warm to the touch.', jewelry: { slot: 'amulet', magicka: 30, health: 10 } },
  { id: 'silver_band', name: 'Silver Band', type: 'jewelry', value: 120, weight: 0, color: 0xe0e8f0, accent: 0xff4060, jewelry: { slot: 'ring', health: 20 } },
  { id: 'silver_amulet', name: 'Silver Amulet', type: 'jewelry', value: 160, weight: 0, color: 0xe0e8f0, accent: 0x6080ff, jewelry: { slot: 'amulet', magicka: 35 } },
  { id: 'tidecaller_amulet', name: 'Tidecaller\'s Pendant', type: 'jewelry', value: 400, weight: 0, unique: true, color: 0xd0e8f0, accent: 0x40c0d0,
    desc: 'Aldric\'s blessing. The tide answers its bearer.', jewelry: { slot: 'amulet', health: 20, magicka: 20, stamina: 20 } },
  { id: 'hagstone_ring', name: 'Hagstone Ring', type: 'jewelry', value: 300, weight: 0, unique: true, color: 0x6a7a5a, accent: 0x60c040,
    desc: 'A stone ring with a hole worn through it. It hums with marsh-magic.', jewelry: { slot: 'ring', magicka: 45 } },
  { id: 'golden_sigil', name: 'Sigil of the Golden Legend', type: 'jewelry', value: 1500, weight: 0, unique: true, color: 0xf0d060, accent: 0xffffff,
    desc: 'Given by Lady Ysolde to the hero of Highcrest.', jewelry: { slot: 'amulet', health: 35, magicka: 35, stamina: 35, armor: 8 } },
  { id: 'ring_highcrest', name: 'Highcrest Signet', type: 'jewelry', value: 260, weight: 0, color: 0xd0b050, accent: 0x6a1a2a, jewelry: { slot: 'ring', health: 15, armor: 6 } },
  { id: 'sun_medallion', name: 'Pilgrim\'s Sun Medallion', type: 'jewelry', value: 340, weight: 0, color: 0xe0c060, accent: 0xfff0a0, jewelry: { slot: 'amulet', health: 20, magicka: 20 }, desc: 'Worn smooth by the hands of a hundred-year-old pilgrim.' },
  { id: 'foremans_signet', name: 'Foreman\'s Signet', type: 'jewelry', value: 300, weight: 0, color: 0xd0a040, accent: 0x8a5a2a, jewelry: { slot: 'ring', armor: 8, stamina: 20 }, desc: 'Dunmar\'s ring, and his father\'s before him.' },
  { id: 'hydra_heart', name: 'Hydra Heart Amulet', type: 'jewelry', value: 520, weight: 0, color: 0x4a8a3a, accent: 0x80ff60, jewelry: { slot: 'amulet', health: 40, stamina: 20 }, desc: 'It still beats, slow and steady. You heal a little faster wearing it.' },
  { id: 'hydra_armor', name: 'Hydrascale Armour', type: 'armor', value: 460, weight: 14, color: 0x4a6a3a, accent: 0x8a9a5a, armor: { slot: 'body', rating: 34, heavy: false }, desc: 'Overlapping hydra scales on supple leather. Light, and almost as hard as steel.' },
  { id: 'griffin_bow', name: 'Griffin-Fletch Bow', type: 'weapon', value: 420, weight: 6, color: 0x8a6a40, accent: 0xd8b878, weapon: { kind: 'bow', damage: 20, speed: 1.15, reach: 0, twoHanded: true, skill: 'archery' }, desc: 'Heartwood limbs, griffin-feather fletching. It sings when drawn.' },
  { id: 'ring_angler', name: 'Angler\'s Ring', type: 'jewelry', value: 260, weight: 0, color: 0x7aa0c0, accent: 0x40a0e0, jewelry: { slot: 'ring', health: 15, stamina: 15 }, desc: 'Fenna\'s ring, carved from the bone of a fish nobody else ever caught.' },
  { id: 'gold_ring', name: 'Gold Ring', type: 'jewelry', value: 240, weight: 0, color: 0xe0c040, accent: 0xc02020, jewelry: { slot: 'ring', health: 20 } },
  { id: 'amulet_warden', name: 'Warden\'s Talisman', type: 'jewelry', value: 260, weight: 0, color: 0x8a8a8a, accent: 0x30c0a0, jewelry: { slot: 'amulet', health: 25 } },

  // ----------------------------------------------------------------- potions
  { id: 'potion_health_minor', name: 'Minor Healing Potion', type: 'potion', value: 18, weight: 0.5, color: 0xd02020, effect: { health: 40 } },
  { id: 'potion_health', name: 'Healing Potion', type: 'potion', value: 45, weight: 0.5, color: 0xff3030, effect: { health: 100 } },
  { id: 'potion_magicka', name: 'Magicka Potion', type: 'potion', value: 35, weight: 0.5, color: 0x3050ff, effect: { magicka: 80 } },
  { id: 'potion_stamina', name: 'Stamina Potion', type: 'potion', value: 30, weight: 0.5, color: 0x30c040, effect: { stamina: 80 } },
  { id: 'potion_might', name: 'Elixir of Might', type: 'potion', value: 70, weight: 0.5, color: 0xff8020, desc: 'Melee damage +30% for 60 seconds.', effect: { stamina: 20 } },
  { id: 'potion_shadow', name: 'Shadowveil Draught', type: 'potion', value: 70, weight: 0.5, color: 0x503070, desc: 'Enemies detect you at half range for 60 seconds.', effect: { magicka: 10 } },
  { id: 'potion_health_grand', name: 'Grand Healing Potion', type: 'potion', value: 110, weight: 0.5, color: 0xff1050, effect: { health: 220 } },
  { id: 'potion_regen', name: 'Elixir of Renewal', type: 'potion', value: 80, weight: 0.5, color: 0xff80c0, desc: 'Restores health, magicka and stamina over 20 seconds.',
    effect: { health: 150, magicka: 150, stamina: 150, duration: 20 } },

  // -------------------------------------------------------------------- food
  { id: 'apple', name: 'Red Apple', type: 'food', value: 3, weight: 0.1, color: 0xc02020, effect: { health: 10, duration: 5 } },
  { id: 'bread', name: 'Bread Loaf', type: 'food', value: 4, weight: 0.5, color: 0xc89048, effect: { health: 15, stamina: 10, duration: 8 } },
  { id: 'cheese', name: 'Cheese Wedge', type: 'food', value: 6, weight: 0.3, color: 0xe8c840, effect: { health: 15, duration: 8 } },
  { id: 'venison', name: 'Cooked Venison', type: 'food', value: 10, weight: 0.5, color: 0x7a3a20, effect: { health: 35, stamina: 20, duration: 10 } },
  { id: 'honey_cake', name: 'Honey Cake', type: 'food', value: 8, weight: 0.2, color: 0xe0a040, effect: { health: 20, magicka: 20, duration: 8 } },
  { id: 'mead', name: 'Oakvale Mead', type: 'food', value: 12, weight: 1, color: 0x9a6a20, effect: { stamina: 40, duration: 10 } },
  { id: 'hearty_stew', name: 'Hearty Stew', type: 'food', value: 22, weight: 1, color: 0x8a5a30, effect: { health: 70, stamina: 50, duration: 20 } },
  { id: 'fish_stew', name: 'Saltmere Fish Stew', type: 'food', value: 26, weight: 1, color: 0xc0a070, effect: { health: 60, magicka: 40, duration: 20 } },
  { id: 'apple_pie', name: 'Apple Pie', type: 'food', value: 18, weight: 0.5, color: 0xd09040, effect: { health: 45, stamina: 30, duration: 15 } },
  { id: 'raw_meat', name: 'Raw Meat', type: 'food', value: 3, weight: 0.5, color: 0xb04040, effect: { health: 5 } },

  // -------------------------------------------------------------------- misc
  { id: 'wolf_pelt', name: 'Wolf Pelt', type: 'misc', value: 15, weight: 2, color: 0x7a7a7a },
  { id: 'iron_ingot', name: 'Iron Ingot', type: 'misc', value: 8, weight: 1, color: 0x7a7a80, desc: 'Smithing material.' },
  { id: 'steel_ingot', name: 'Steel Ingot', type: 'misc', value: 20, weight: 1, color: 0xb8bcc4, desc: 'Smithing material.' },
  { id: 'dragon_scale', name: 'Wyvern Scale', type: 'misc', value: 60, weight: 1, color: 0x8a2a24, desc: 'Smithing material. Prized by armourers.' },
  { id: 'wyvern_fang', name: 'Wyvern Fang', type: 'misc', value: 120, weight: 1, color: 0xf0e8d0, desc: 'Smithing material.' },
  { id: 'redbloom', name: 'Redbloom', type: 'misc', value: 3, weight: 0.1, color: 0xc03030, desc: 'Alchemy ingredient. Grows in meadows.' },
  { id: 'capcrown', name: 'Capcrown Mushroom', type: 'misc', value: 4, weight: 0.1, color: 0xb02020, desc: 'Alchemy ingredient. Grows in forests.' },
  { id: 'ectoplasm', name: 'Ectoplasm', type: 'misc', value: 25, weight: 0.1, color: 0x9ad0ff, desc: 'Alchemy ingredient, left by spirits.' },
  { id: 'grave_dust', name: 'Grave Dust', type: 'misc', value: 10, weight: 0.2, color: 0x6a6050, desc: 'Alchemy ingredient.' },
  { id: 'iron_ore', name: 'Iron Ore', type: 'misc', value: 4, weight: 1, color: 0x8a6a5a, desc: 'Smelt two at a forge into an iron ingot.' },
  { id: 'silver_ore', name: 'Silver Ore', type: 'misc', value: 10, weight: 1, color: 0xc8d0d8, desc: 'Smelt two at a forge into a silver ingot.' },
  { id: 'silver_ingot', name: 'Silver Ingot', type: 'misc', value: 30, weight: 1, color: 0xe0e8f0, desc: 'Used for jewellery.' },
  { id: 'ember_core', name: 'Ember Core', type: 'misc', value: 150, weight: 1, color: 0xff6020, desc: 'A still-burning heart torn from a demon.' },
  { id: 'goblin_ear', name: 'Goblin Ear', type: 'misc', value: 5, weight: 0.1, color: 0x6a8a3a, desc: 'Proof of a goblin slain.' },
  { id: 'raw_fish', name: 'Raw Fish', type: 'food', value: 4, weight: 0.4, color: 0x8ab0c8, effect: { health: 5 } },
  { id: 'grilled_fish', name: 'Grilled Fish', type: 'food', value: 12, weight: 0.4, color: 0xc88a50, effect: { health: 30, magicka: 15, duration: 10 } },
  { id: 'deer_hide', name: 'Deer Hide', type: 'misc', value: 14, weight: 2, color: 0x8a6a40 },
  { id: 'fox_pelt', name: 'Fox Pelt', type: 'misc', value: 20, weight: 1, color: 0xc06020 },
  { id: 'antlers', name: 'Antlers', type: 'misc', value: 25, weight: 2, color: 0xd8c8a8 },
  { id: 'spider_silk', name: 'Spider Silk', type: 'misc', value: 12, weight: 0.2, color: 0xf0f0f0 },
  { id: 'troll_fat', name: 'Troll Fat', type: 'misc', value: 30, weight: 1, color: 0xe0d0a0 },
  { id: 'bone_dust', name: 'Bone Dust', type: 'misc', value: 6, weight: 0.2, color: 0xe0d8c0 },
  { id: 'amethyst', name: 'Amethyst', type: 'misc', value: 80, weight: 0.1, color: 0xa040e0 },
  { id: 'ruby', name: 'Ruby', type: 'misc', value: 120, weight: 0.1, color: 0xe02040 },
  { id: 'werewolf_pelt', name: 'Werewolf Pelt', type: 'misc', value: 140, weight: 4, color: 0x4a3c30, desc: 'Coarse, heavy, and still warm. Furriers pay well and ask no questions.' },
  { id: 'hydra_scale', name: 'Hydra Scale', type: 'misc', value: 45, weight: 0.5, color: 0x5a7a4a, desc: 'Tough as boiled leather. A smith can work it into armour.' },
  { id: 'basilisk_eye', name: 'Basilisk Eye', type: 'misc', value: 120, weight: 0.2, color: 0xc8b048, desc: 'Dull now. Do not look into it for long anyway.' },
  { id: 'griffin_feather', name: 'Griffin Feather', type: 'misc', value: 35, weight: 0.1, color: 0xd8b878, desc: 'Fletchers swear arrows fly truer with these.' },
  { id: 'kelpie_mane', name: 'Kelpie Mane', type: 'misc', value: 90, weight: 0.3, color: 0x2a4a3a, desc: 'A hank of green-black hair that is always wet.' },
  { id: 'rusalka_pearl', name: 'Rusalka Pearl', type: 'misc', value: 160, weight: 0.1, color: 0xd8f0f0, desc: 'Cold as lake water. Hold it to your ear and you hear singing.' },
  { id: 'heartwood', name: 'Leshy Heartwood', type: 'misc', value: 110, weight: 2, color: 0x6a4a28, desc: 'Living wood that still puts out leaves. Bowyers prize it.' },
  { id: 'dullahan_lantern', name: 'Dullahan\'s Lantern', type: 'misc', value: 180, weight: 1, color: 0xe08030, desc: 'It burns without oil, and nobody knows what is inside.' },
  { id: 'silver_arrow', name: 'Silver Arrow', type: 'ammo', value: 4, weight: 0, color: 0xe0e8f0, accent: 0x80c0ff, ammoDamage: 7, desc: 'Werewolves fear these.' },
  { id: 'silvered_sword', name: 'Silvered Sword', type: 'weapon', value: 260, weight: 10, color: 0xe0e8f0, accent: 0x5a3a20, weapon: { kind: 'sword', damage: 13, speed: 1.05, reach: 2.4, twoHanded: false, skill: 'oneHanded' }, desc: 'Steel with a silver edge, made for things that heal too fast.' },
  { id: 'jaguar_pelt', name: 'Jaguar Pelt', type: 'misc', value: 90, weight: 2, color: 0xd8a040, accent: 0x2a1a10, desc: 'Gold with black rosettes. Worth a small fortune on the mainland.' },
  { id: 'obsidian', name: 'Obsidian', type: 'misc', value: 40, weight: 0.5, color: 0x1a1a22, desc: 'Volcanic glass, sharper than any steel when knapped.' },
  { id: 'quetzal_feather', name: 'Quetzal Feather', type: 'misc', value: 55, weight: 0, color: 0x2a9a5a, desc: 'A long tail feather, green as the sea in sunlight.' },
  { id: 'ahuizotl_hand', name: 'Ahuizotl Hand', type: 'misc', value: 75, weight: 0.3, color: 0x5a4038, desc: 'The little hand from the tail of an ahuizotl. It still twitches.' },
  { id: 'star_shard', name: 'Star Shard', type: 'misc', value: 85, weight: 0.2, color: 0xc8d8ff, desc: 'A sliver of cold light left where a star demon fell.' },
  { id: 'cacao', name: 'Cacao Pod', type: 'food', value: 12, weight: 0.3, color: 0x8a4a2a, effect: { stamina: 30, health: 10 }, desc: 'Bitter beans in sweet white pulp.' },
  { id: 'chocolate', name: 'Spiced Chocolate', type: 'food', value: 30, weight: 0.3, color: 0x4a2a1a, effect: { stamina: 60, magicka: 40, duration: 30 }, desc: 'Frothed with chilli and honey. Warrior\'s drink.' },
  { id: 'tamale', name: 'Tamale', type: 'food', value: 9, weight: 0.3, color: 0xd8c070, effect: { health: 30, stamina: 15 } },
  { id: 'macuahuitl', name: 'Obsidian Macuahuitl', type: 'weapon', value: 420, weight: 11, color: 0x6a4a2a, accent: 0x1a1a22, weapon: { kind: 'sword', damage: 19, speed: 0.95, reach: 2.6, twoHanded: false, skill: 'oneHanded' }, desc: 'A flat club edged with obsidian blades. It does not cut so much as tear.' },
  { id: 'jaguar_lord_pelt', name: 'Pelt of the Jaguar Lord', type: 'armor', value: 560, weight: 7, color: 0xd8a040, accent: 0x2a1a10, armor: { slot: 'body', rating: 30, heavy: false }, desc: 'Balam\'s own jaguar pelt over quilted cotton. Light enough to run in, tough enough to stop a blade.' },
  { id: 'jaguar_helm', name: 'Jaguar Helm', type: 'armor', value: 240, weight: 2, color: 0xd8a040, accent: 0x2a1a10, armor: { slot: 'head', rating: 10, heavy: false }, desc: 'A jaguar\'s head worn as a helm. You look out from between its jaws.' },
  { id: 'serpent_plume', name: 'Plume of Ixcoatl', type: 'jewelry', value: 820, weight: 0, color: 0x2a9a5a, accent: 0xe8c030, jewelry: { slot: 'amulet', health: 40, magicka: 40, stamina: 40 }, desc: 'A feather from the plumed serpent\'s ruff, set in gold and jade. The wind follows whoever wears it.' },
  { id: 'ring_cenote', name: 'Cenote Ring', type: 'jewelry', value: 460, weight: 0, color: 0x5ab0c0, accent: 0xd8b040, jewelry: { slot: 'ring', health: 25, stamina: 35 }, desc: 'Gold, green with age, from the bottom of the drowned well.' },
  { id: 'starfall_bow', name: 'Starfall Bow', type: 'weapon', value: 520, weight: 6, color: 0x3a3a6a, accent: 0xc8d8ff, weapon: { kind: 'bow', damage: 17, speed: 1.0, reach: 0, twoHanded: true, skill: 'archery' }, desc: 'Strung with a thread of starlight. Its arrows fly true in the dark.' },
  { id: 'jade', name: 'Jade', type: 'misc', value: 70, weight: 0.2, color: 0x5ab08a, desc: 'Green stone from the isles. Jewellers on the mainland pay well.' },
  { id: 'oni_horn', name: 'Oni Horn', type: 'misc', value: 60, weight: 0.5, color: 0xe8dcc0, desc: 'Ground horn is said to cure fear. It does not.' },
  { id: 'fox_tail', name: 'Fox Tail', type: 'misc', value: 40, weight: 0.2, color: 0xe8a040, desc: 'Still warm, and it twitches when you are not looking.' },
  { id: 'kumiho_pearl', name: 'Fox Pearl', type: 'jewelry', value: 600, weight: 0, color: 0xf0ecff, accent: 0x9070ff, jewelry: { slot: 'amulet', magicka: 60, health: 20 }, desc: 'The nine-tailed fox kept its soul in this pearl. Now it keeps yours a little safer.' },
  { id: 'fenghuang_plume', name: 'Fenghuang Plume', type: 'jewelry', value: 680, weight: 0, color: 0xe8b840, accent: 0xff5020, jewelry: { slot: 'ring', health: 30, stamina: 30, magicka: 30 }, desc: 'A single feather of the fire-bird, bound in gold. It is never cold.' },
  { id: 'ember_feather', name: 'Ember Feather', type: 'misc', value: 55, weight: 0.1, color: 0xe86030, desc: 'Glows faintly in the dark.' },
  { id: 'rice_ball', name: 'Rice Ball', type: 'food', value: 6, weight: 0.2, color: 0xf0ece0, effect: { health: 20, stamina: 20 } },
  { id: 'green_tea', name: 'Green Tea', type: 'food', value: 10, weight: 0.3, color: 0x8ab060, effect: { magicka: 40, stamina: 40, duration: 20 }, desc: 'Bitter, then sweet. It clears the head.' },
  { id: 'jade_sabre', name: 'Jade Sabre', type: 'weapon', value: 340, weight: 8, color: 0xd8dce0, accent: 0x5ab08a, weapon: { kind: 'sword', damage: 15, speed: 1.15, reach: 2.5, twoHanded: false, skill: 'oneHanded' }, desc: 'A curved blade with a jade pommel. Light and very quick.' },
  { id: 'oni_kanabo', name: 'Akaoni\'s Kanabō', type: 'weapon', value: 420, weight: 22, color: 0x3a3a3c, accent: 0xd8b040, weapon: { kind: 'warhammer', damage: 27, speed: 0.7, reach: 2.7, twoHanded: true, skill: 'twoHanded' }, desc: 'An iron club studded with spikes. Heavy enough to stagger anything.' },
  { id: 'lacquered_armor', name: 'Lacquered Armour', type: 'armor', value: 480, weight: 12, color: 0x8a2a24, accent: 0x1a1a1a, armor: { slot: 'body', rating: 32, heavy: false }, desc: 'Lacquered plates laced with silk. Light, quiet and strong.' },
  { id: 'kabuto_helm', name: 'Crested Helm', type: 'armor', value: 220, weight: 3, color: 0x2a2a2c, accent: 0xd8b040, armor: { slot: 'head', rating: 11, heavy: false }, desc: 'A lacquered helm with a gilded crest.' },
  { id: 'fishing_rod', name: 'Fishing Rod', type: 'misc', value: 40, weight: 2, color: 0x8a6a40, desc: 'Stand by a fishing spot (look for ripples) and press E to cast. Strike when the float dips.' },
  { id: 'lake_trout', name: 'Lake Trout', type: 'food', value: 10, weight: 0.5, color: 0x9ab08a, effect: { health: 8 }, desc: 'Bites by day.' },
  { id: 'pike', name: 'Pike', type: 'food', value: 14, weight: 0.8, color: 0x7a8a5a, effect: { health: 8 }, desc: 'All teeth and temper.' },
  { id: 'salmon', name: 'Salmon', type: 'food', value: 18, weight: 0.7, color: 0xd88a70, effect: { health: 10 }, desc: 'Likes deep water. Try the end of a pier.' },
  { id: 'eel', name: 'Eel', type: 'food', value: 16, weight: 0.5, color: 0x4a5a4a, effect: { health: 6 }, desc: 'Only bites after dark.' },
  { id: 'golden_carp', name: 'Golden Carp', type: 'misc', value: 220, weight: 0.8, color: 0xe8b030, desc: 'Fishers say it brings luck. Traders say it brings money.' },
  { id: 'old_boot', name: 'Old Boot', type: 'misc', value: 1, weight: 1, color: 0x4a3a2a, desc: 'Waterlogged. The left one.' },
  { id: 'old_whiskers', name: 'Old Whiskers', type: 'quest', value: 0, weight: 6, color: 0x5a5040, desc: 'A catfish as long as a boat. Fenna will want to see this.' },
  { id: 'grilled_trout', name: 'Grilled Trout', type: 'food', value: 24, weight: 0.5, color: 0xc89a60, effect: { health: 40, stamina: 30, duration: 15 } },
  { id: 'salmon_steak', name: 'Salmon Steak', type: 'food', value: 34, weight: 0.6, color: 0xe0905a, effect: { health: 55, magicka: 30, duration: 20 } },
  { id: 'smoked_eel', name: 'Smoked Eel', type: 'food', value: 30, weight: 0.4, color: 0x6a5030, effect: { stamina: 60, duration: 25 } },
  { id: 'gold_ore', name: 'Gold Ore', type: 'misc', value: 30, weight: 1, color: 0xd8b040, desc: 'Smelt two at a forge for a gold ingot. Found deep in Ironhold.' },
  { id: 'maw_tooth', name: 'Tooth of the Maw', type: 'misc', value: 180, weight: 1, color: 0xe0d8c0, desc: 'Longer than your hand. Dunmar will want to see it.' },
  { id: 'miner_tag', name: 'Miner\'s Tag', type: 'quest', value: 0, weight: 0, color: 0x8a7a5a, desc: 'A brass tag stamped with a name and a shift number.' },
  { id: 'gold_ingot', name: 'Gold Ingot', type: 'misc', value: 100, weight: 1, color: 0xe0c040 },
  { id: 'orc_tusk', name: 'Orc Tusk', type: 'misc', value: 18, weight: 0.3, color: 0xe8e0c0, desc: 'Smithing material. Orcish smiths bind them into their steel.' },
  { id: 'bog_moss', name: 'Bog Moss', type: 'misc', value: 8, weight: 0.1, color: 0x5a7a3a, desc: 'Alchemy ingredient. Grows only in the Mirefen.' },
  { id: 'frost_salt', name: 'Frost Salts', type: 'misc', value: 40, weight: 0.3, color: 0xa0e0ff },

  // ------------------------------------------------------------------- books
  { id: 'tome_firebolt', name: 'Spell Tome: Firebolt', type: 'book', value: 60, weight: 1, color: 0xa02020, accent: 0xd0b050, tome: 'firebolt' },
  { id: 'tome_frost', name: 'Spell Tome: Frost Spike', type: 'book', value: 90, weight: 1, color: 0x2060a0, accent: 0xd0b050, tome: 'frostspike' },
  { id: 'tome_lightning', name: 'Spell Tome: Chain Spark', type: 'book', value: 160, weight: 1, color: 0x6040a0, accent: 0xd0b050, tome: 'lightning' },
  { id: 'tome_heal', name: 'Spell Tome: Mend Wounds', type: 'book', value: 60, weight: 1, color: 0xd0c040, accent: 0xffffff, tome: 'heal' },
  { id: 'tome_stoneskin', name: 'Spell Tome: Stoneskin', type: 'book', value: 100, weight: 1, color: 0x707070, accent: 0xd0b050, tome: 'stoneskin' },
  { id: 'tome_holylight', name: 'Spell Tome: Holy Light', type: 'book', value: 200, weight: 1, color: 0xfff0a0, accent: 0xd0b050, tome: 'holylight' },
  { id: 'tome_light', name: 'Spell Tome: Wisplight', type: 'book', value: 40, weight: 1, color: 0xe0e0a0, accent: 0xd0b050, tome: 'wisplight' },

  // ------------------------------------------------------------------- quest
  { id: 'bandit_letter', name: 'Sealed Letter', type: 'quest', value: 0, weight: 0, color: 0xe8e0c8,
    desc: '"The Barrow stirs. When the Ember is ours, Oakvale will kneel. — V."' },
  { id: 'barrow_key', name: 'Hollowpeak Claw Key', type: 'quest', value: 0, weight: 0, color: 0xd0b050, desc: 'A claw-shaped key of old bronze.' },
  { id: 'oath_sigil', name: 'Broken Oath-Sigil', type: 'quest', value: 0, weight: 0.5, color: 0x80ff9a, desc: 'A cracked iron seal from an Oathbound Warden. It still hums with a cold green light. Archivist Edda must see these.' },
  { id: 'dawn_lantern', name: 'The Dawn Lantern', type: 'quest', value: 0, weight: 1, color: 0xffe080, desc: 'Edda\'s lantern, lit with the Sunstone\'s last ember and the three broken sigils. Its light parts the black fire on Duskspire\'s door.' },
  { id: 'staff_undying', name: 'Staff of the Undying', type: 'weapon', value: 1600, weight: 5, unique: true, color: 0x80ff9a, accent: 0x2a2030,
    desc: 'Malthas\' staff, a spine of black bone. Its frost spikes carry the cold of the grave.',
    weapon: { kind: 'staff', damage: 26, speed: 1.05, reach: 2.2, twoHanded: true, skill: 'destruction', bolt: 'frostspike', frost: 8 } },
  { id: 'gravebrand', name: 'Gravebrand', type: 'weapon', value: 760, weight: 16, color: 0x3a3a44, accent: 0x80ff9a,
    desc: 'The black greatsword of an Oath-Knight. Cold to hold, colder to be cut by.',
    weapon: { kind: 'greatsword', damage: 27, speed: 0.72, reach: 2.9, twoHanded: true, skill: 'twoHanded', frost: 5 } },
  { id: 'crown_undying', name: 'Crown of the Undying', type: 'armor', value: 1200, weight: 2, unique: true, color: 0x6a5a8a, accent: 0x80ff9a,
    desc: 'A circlet of black iron and green glass. The lich wore it for four hundred years.', armor: { slot: 'head', rating: 16, heavy: false } },
  { id: 'blackoath_plate', name: 'Black Oath Plate', type: 'armor', value: 980, weight: 28, color: 0x2e2e38, accent: 0x80ff9a,
    desc: 'Plate of the Oath-Knights, scoured clean by Highcrest\'s priests.', armor: { slot: 'body', rating: 40, heavy: true } },
  { id: 'amulet_dawn', name: 'Amulet of the Dawn', type: 'jewelry', value: 1400, weight: 0, unique: true, color: 0xffd860, accent: 0xfff4c0,
    desc: 'Highcrest\'s highest honour: a sun of gold on a chain, given to the one who ended the Undying.', jewelry: { slot: 'amulet', health: 40, magicka: 30, stamina: 30 } },
  { id: 'sunstone', name: 'The Sunstone', type: 'quest', value: 0, weight: 1, color: 0xffd040, desc: 'A warm golden stone that glows from within. Archivist Edda must see this.' },
  { id: 'legend_page', name: 'Page of the Golden Legend', type: 'quest', value: 0, weight: 0, color: 0xe8d8a0, desc: 'A torn page from the Golden Legend, the old chronicle of Aurelian and the Sun Knights.' },
  { id: 'greta_hammer', name: 'Greta\'s Hammer', type: 'quest', value: 0, weight: 3, color: 0x6a6a6a, desc: 'A smith\'s hammer, its handle worn to the shape of a hand that is not Greta\'s.' },
  { id: 'holt_orders', name: 'Sealed Orders', type: 'quest', value: 0, weight: 0, color: 0xd8c8a0, desc: 'Captain Holt\'s seal. It stays unbroken.' },
  { id: 'torvald_reply', name: 'Torvald\'s Reply', type: 'quest', value: 0, weight: 0, color: 0xc8d0d8, desc: 'Sealed with the wolf of Frostholm.' },
  { id: 'wenn_journal', name: 'Wenn\'s Journal', type: 'quest', value: 0, weight: 0, color: 0x7a5a3a, desc: '"Day 9. The ice wolves have us pinned. If Bram finds this, tell him the stag was worth it." The last pages are blank.' },
  { id: 'odo_ledger', name: 'Odo\'s Ledger', type: 'quest', value: 0, weight: 0, color: 0x6a3a2a, desc: 'Odo\'s stolen account book, full of crossed-out shipments.' },
  { id: 'sealed_parcel', name: 'Sealed Parcel', type: 'quest', value: 0, weight: 2, color: 0xa08060, desc: 'A heavy parcel from Pell of Highcrest, addressed to Greta the smith in Oakvale.' },
  { id: 'treasure_map', name: 'Treasure Map', type: 'book', value: 90, weight: 0, color: 0xd8c090, accent: 0xa02a1a, desc: 'A stained, hand-drawn map with a red X. Read it to mark the spot, then go and dig.' },
  { id: 'heart_crystal', name: 'Vitality Crystal', type: 'quest', value: 0, weight: 0, color: 0xff4070 },

  // ------------------------------------------------------------------- expansion 4: the frozen north
  { id: 'winterhowl', name: 'Winterhowl', type: 'weapon', value: 2200, weight: 20, unique: true, color: 0xa8d0f0, accent: 0x2a3a5a,
    desc: 'Hrodmar\'s greatsword, rimed with ice that never melts. Freezes for 12 extra frost damage.',
    weapon: { kind: 'greatsword', damage: 34, speed: 0.74, reach: 3.0, twoHanded: true, skill: 'twoHanded', frost: 12 } },
  { id: 'grumbolds_toll', name: 'Grumbold\'s Toll', type: 'weapon', value: 1400, weight: 26, unique: true, color: 0x6a5032, accent: 0x9a9a9a,
    desc: 'An old giant\'s club, cut down to a size a person can swing. Barely.',
    weapon: { kind: 'warhammer', damage: 40, speed: 0.56, reach: 3.0, twoHanded: true, skill: 'twoHanded' } },
  { id: 'frostholm_axe', name: 'Frostholm Bearded Axe', type: 'weapon', value: 240, weight: 11, color: 0xb8c0c8, accent: 0x4a3220,
    weapon: { kind: 'axe', damage: 17, speed: 1.0, reach: 2.3, twoHanded: false, skill: 'oneHanded', frost: 3 } },
  { id: 'frostholm_bow', name: 'Frostholm Yew Bow', type: 'weapon', value: 280, weight: 8, color: 0x6a4a2a, accent: 0xd8e8f0,
    weapon: { kind: 'bow', damage: 17, speed: 1.0, reach: 0, twoHanded: true, skill: 'archery' } },
  { id: 'frostholm_armor', name: 'Frostholm Mail', type: 'armor', value: 420, weight: 26, color: 0x9aa4ae, accent: 0x6a4a2a, armor: { slot: 'body', rating: 33, heavy: true } },
  { id: 'frostholm_helm', name: 'Wolf-Crested Helm', type: 'armor', value: 260, weight: 5, color: 0x9aa4ae, accent: 0x8a909a, base: 'horned_helm', armor: { slot: 'head', rating: 14, heavy: true } },
  { id: 'rime_crown', name: 'The Rime Crown', type: 'armor', value: 950, weight: 2, unique: true, color: 0xc8e8ff, accent: 0x60d0ff, base: 'crown_pale',
    desc: 'Hrodmar\'s crown of frozen silver. Cold to the touch, even by a fire.', armor: { slot: 'head', rating: 16, heavy: false } },
  { id: 'ring_frostholm', name: 'Jarl\'s Ring', type: 'jewelry', value: 420, weight: 0, color: 0xe0e8f0, accent: 0x60b0ff, jewelry: { slot: 'ring', health: 25, stamina: 25 } },
  { id: 'amulet_hearth', name: 'Hearthstone Pendant', type: 'jewelry', value: 380, weight: 0, unique: true, color: 0xd0b050, accent: 0xff8030,
    desc: 'A warm stone on a leather cord, from Saltmere\'s hearth.', jewelry: { slot: 'amulet', health: 30, armor: 6 } },
  { id: 'ring_ashvale', name: 'Ring of Remembrance', type: 'jewelry', value: 360, weight: 0, unique: true, color: 0xb0a080, accent: 0xff6020, jewelry: { slot: 'ring', magicka: 40, health: 10 } },
  { id: 'frost_mead', name: 'Frostholm Honey Mead', type: 'food', value: 22, weight: 0.5, color: 0xe0b040, effect: { stamina: 60, health: 20, duration: 20 } },
  { id: 'smoked_salmon', name: 'Smoked Salmon', type: 'food', value: 14, weight: 0.4, color: 0xe08060, effect: { health: 35, duration: 12 } },
  { id: 'greymaw_pelt', name: 'Greymaw\'s Pelt', type: 'misc', value: 300, weight: 6, color: 0x7a808a, desc: 'The huge grey pelt of the wolf-king of the north.' },
  { id: 'giant_toe', name: 'Giant\'s Toe', type: 'misc', value: 60, weight: 2, color: 0xb09a80, desc: 'Alchemists pay well for these. Do not ask why.' },
  // ------------------------------------------------------------------- legendary hunts
  { id: 'stormfang', name: 'Stormfang', type: 'weapon', value: 1900, weight: 10, unique: true, color: 0xc8d8f0, accent: 0x6a9aff,
    desc: 'A blade ground from one of Vharzul\'s fangs. It hums before a storm, and strikes where it means to.',
    weapon: { kind: 'sword', damage: 25, speed: 1.1, reach: 2.4, twoHanded: false, skill: 'oneHanded', crit: 0.18, frost: 5 } },
  { id: 'storm_scale', name: 'Storm Drake Scale', type: 'misc', value: 120, weight: 1, color: 0x5a6a9a, desc: 'A blue-black scale that crackles when rubbed. Smiths prize them.' },
  { id: 'marrowcrusher', name: 'Marrowcrusher', type: 'weapon', value: 2000, weight: 24, unique: true, color: 0xe8dcc0, accent: 0x80ff60,
    desc: 'A maul made from the Colossus\'s own knucklebone. The dead do not get back up from it.',
    weapon: { kind: 'warhammer', damage: 42, speed: 0.6, reach: 3.0, twoHanded: true, skill: 'twoHanded', holy: 18 } },
  { id: 'gutripper', name: 'Gutripper', type: 'weapon', value: 1700, weight: 22, unique: true, color: 0x8a8a90, accent: 0x7a2a14,
    desc: 'Gorm Ironbelly\'s cleaver. Every wound it opens feeds the one who swings it.',
    weapon: { kind: 'greatsword', damage: 38, speed: 0.7, reach: 2.9, twoHanded: true, skill: 'twoHanded', leech: 0.07 } },
  { id: 'ironbelly_plate', name: 'Ironbelly Plate', type: 'armor', value: 900, weight: 34, unique: true, color: 0x6a6a70, accent: 0x7a2a14,
    desc: 'A belly-plate hammered from a cart axle and a dozen shields. Gorm wore it like a vest.', armor: { slot: 'body', rating: 42, heavy: true } },
  { id: 'moonfang', name: 'Moonfang', type: 'weapon', value: 1500, weight: 3, unique: true, color: 0xd8dcf0, accent: 0x2a2a3a,
    desc: 'A dagger carved from the Moonhound\'s fang. It finds the gap in any armour.',
    weapon: { kind: 'dagger', damage: 17, speed: 1.45, reach: 1.9, twoHanded: false, skill: 'oneHanded', crit: 0.28, leech: 0.05 } },
  { id: 'moonhound_pelt', name: 'Moonhound Pelt', type: 'misc', value: 380, weight: 7, color: 0x1c1c26, desc: 'Black as a moonless night, and always cold.' },
  { id: 'amulet_moon', name: 'Moonhound\'s Eye', type: 'jewelry', value: 700, weight: 0, unique: true, color: 0xc8d0ff, accent: 0x2a2a3a,
    desc: 'The pale eye of the Moonhound, set in silver.', jewelry: { slot: 'amulet', stamina: 50, health: 20 } },
  { id: 'staff_lament', name: 'Staff of Lament', type: 'weapon', value: 1600, weight: 6, unique: true, color: 0xb8c8f0, accent: 0x6080ff,
    desc: 'Ysmeine\'s wedding staff. Its bolts carry the chill of the grave.',
    weapon: { kind: 'staff', damage: 14, speed: 1.0, reach: 2.2, twoHanded: true, skill: 'destruction', bolt: 'frostspike', frost: 8 } },
  { id: 'ring_weeping', name: 'The Bride\'s Ring', type: 'jewelry', value: 800, weight: 0, unique: true, color: 0xe8e8f8, accent: 0xa0c0ff,
    desc: 'A wedding band that was never given. It still waits.', jewelry: { slot: 'ring', magicka: 60, armor: 6 } },
  { id: 'huntmaster_bow', name: 'Huntmaster\'s Bow', type: 'weapon', value: 1800, weight: 9, unique: true, color: 0x4a3020, accent: 0xe8d8a0,
    desc: 'Bram\'s father\'s bow, given to whoever brings down the five legends of the wild.',
    weapon: { kind: 'bow', damage: 28, speed: 1.1, reach: 0, twoHanded: true, skill: 'archery', crit: 0.12 } },
  { id: 'hunters_ledger', name: 'Bram\'s Ledger of Legends', type: 'quest', value: 0, weight: 0, color: 0x6a4a2a,
    desc: 'Five beasts of legend, and where Bram last heard of them: a storm drake over the western peaks; a giant of bones in the south-east fields; the ogre-chief Gorm in the eastern hills; a black hound that hunts west of Highcrest by moonlight; and a weeping ghost in a chapel in the far south.' },
  { id: 'ashvale_memento', name: 'Ashvale Memento', type: 'quest', value: 0, weight: 0, color: 0xb08a5a, desc: 'A small keepsake pulled from the ashes of Ashvale: a toy, a locket, a carved spoon.' },
  { id: 'reeve_seal', name: 'The Reeve\'s Seal', type: 'quest', value: 0, weight: 0, color: 0x8a5a2a, desc: 'The blackened seal of Ashvale\'s last reeve, still warm.' },
  { id: 'heart_of_winter', name: 'Heart of Winter', type: 'quest', value: 0, weight: 1, color: 0x80d8ff, desc: 'A shard of blue ice, cold enough to burn. It beats, slowly.' },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(I.map((i) => [i.id, i]));

export function item(id: string): ItemDef {
  const d = ITEMS[id];
  if (!d) throw new Error(`Unknown item ${id}`);
  return d;
}

export const TYPE_LABEL: Record<ItemType, string> = {
  weapon: 'Weapons', armor: 'Apparel', shield: 'Apparel', potion: 'Potions', food: 'Food',
  misc: 'Misc', ammo: 'Ammo', book: 'Books', jewelry: 'Apparel', quest: 'Quest',
};
