import type { HumanoidLook } from '../render/Characters';

export type EnemyType =
  | 'wolf' | 'ice_wolf' | 'spider' | 'broodmother'
  | 'bandit' | 'bandit_archer' | 'bandit_chief'
  | 'skeleton' | 'skeleton_archer' | 'wight' | 'barrow_lord'
  | 'frost_troll' | 'frostjaw'
  | 'deer' | 'stag' | 'fox'
  | 'zombie' | 'ghost' | 'vessa' | 'wyvern'
  | 'goblin' | 'goblin_shaman' | 'snagtooth' | 'imp' | 'cinder_demon' | 'malgrath';

export interface LootEntry { id: string; chance: number; min?: number; max?: number }

export interface EnemyDef {
  id: EnemyType;
  name: string;
  model: 'humanoid' | 'wolf' | 'spider';
  health: number;
  damage: number;
  speed: number;
  attackRange: number;
  attackTime: number; // full attack animation length (s)
  cooldown: number;
  sight: number;
  xp: number;
  armor: number;
  ranged?: boolean;
  loot: LootEntry[];
  gold: [number, number];
  scale?: number;
  look?: Partial<HumanoidLook>;
  weapon?: string;
  shield?: string;
  helmet?: string;
  body?: string;
  color?: number;
  fireWeak?: boolean;
  poison?: number;
  frost?: boolean;
  regen?: number;
  boss?: boolean;
  undead?: boolean;
  /** stamina-free stagger resistance 0..1 */
  poise?: number;
  radius: number;
  /** model rig from data/rigs.ts (falls back to the procedural model) */
  rig?: string;
  /** wildlife: never attacks, flees from the player */
  passive?: boolean;
  /** ranged attacks are spell bolts */
  caster?: 'firebolt' | 'frostspike';
  /** flies; lands to fight */
  flying?: boolean;
}

const banditLook: Partial<HumanoidLook> = { cloth: 0x5a2a20, pants: 0x3a3028, hair: 0x2a1a10, hairStyle: 1, beard: true };

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  wolf: { rig: 'wolf', id: 'wolf', name: 'Wolf', model: 'wolf', health: 38, damage: 6, speed: 6.6, attackRange: 1.9, attackTime: 0.7, cooldown: 1.2,
    sight: 24, xp: 12, armor: 0, loot: [{ id: 'wolf_pelt', chance: 0.9 }, { id: 'raw_meat', chance: 0.5 }], gold: [0, 0], color: 0x6a6660, radius: 0.6, poise: 0 },
  ice_wolf: { rig: 'ice_wolf', id: 'ice_wolf', name: 'Ice Wolf', model: 'wolf', health: 60, damage: 10, speed: 6.8, attackRange: 2.0, attackTime: 0.7, cooldown: 1.2,
    sight: 26, xp: 24, armor: 5, loot: [{ id: 'wolf_pelt', chance: 1 }, { id: 'frost_salt', chance: 0.25 }], gold: [0, 0], color: 0xd8e0e8, scale: 1.15, frost: true, radius: 0.65, poise: 0.1 },
  spider: { id: 'spider', name: 'Frostbite Spider', model: 'spider', health: 50, damage: 8, speed: 5.2, attackRange: 2.1, attackTime: 0.8, cooldown: 1.5,
    sight: 20, xp: 18, armor: 0, loot: [{ id: 'spider_silk', chance: 0.9, min: 1, max: 2 }], gold: [0, 0], color: 0x3a3028, poison: 3, radius: 0.9, poise: 0.1 },
  broodmother: { id: 'broodmother', name: 'Webwood Broodmother', model: 'spider', health: 240, damage: 17, speed: 4.6, attackRange: 3.4, attackTime: 1.0, cooldown: 1.6,
    sight: 26, xp: 130, armor: 10, loot: [{ id: 'spider_silk', chance: 1, min: 3, max: 5 }, { id: 'amethyst', chance: 1 }], gold: [20, 60], color: 0x2a1a30, scale: 2.1, poison: 6, boss: true, radius: 1.8, poise: 0.6 },
  bandit: { rig: 'bandit', id: 'bandit', name: 'Bandit', model: 'humanoid', health: 58, damage: 9, speed: 4.6, attackRange: 2.3, attackTime: 0.9, cooldown: 1.3,
    sight: 26, xp: 22, armor: 10, loot: [{ id: 'potion_health_minor', chance: 0.25 }, { id: 'bread', chance: 0.25 }, { id: 'iron_arrow', chance: 0.2, min: 3, max: 8 }],
    gold: [4, 25], look: banditLook, weapon: 'iron_sword', body: 'leather_armor', radius: 0.4, poise: 0.2 },
  bandit_archer: { rig: 'bandit_archer', id: 'bandit_archer', name: 'Bandit Archer', model: 'humanoid', health: 45, damage: 10, speed: 4.4, attackRange: 26, attackTime: 1.2, cooldown: 1.8,
    sight: 32, xp: 22, armor: 6, ranged: true, loot: [{ id: 'iron_arrow', chance: 0.9, min: 4, max: 12 }, { id: 'apple', chance: 0.3 }],
    gold: [3, 18], look: { ...banditLook, cloth: 0x4a3a20, hairStyle: 3, beard: false }, weapon: 'hunting_bow', helmet: 'leather_hood', radius: 0.4, poise: 0.1 },
  bandit_chief: { rig: 'orc_chief', id: 'bandit_chief', name: 'Varek Redfang', model: 'humanoid', health: 230, damage: 17, speed: 4.4, attackRange: 2.9, attackTime: 1.2, cooldown: 1.4,
    sight: 28, xp: 160, armor: 28, loot: [{ id: 'bandit_letter', chance: 1 }, { id: 'potion_health', chance: 1 }, { id: 'steel_greatsword', chance: 1 }],
    gold: [80, 140], look: { ...banditLook, hair: 0x8a2a1a, hairStyle: 4, scale: 1.12 }, weapon: 'steel_greatsword', body: 'steel_armor', boss: true, radius: 0.45, poise: 0.6 },
  skeleton: { rig: 'skeleton', id: 'skeleton', name: 'Skeleton', model: 'humanoid', health: 42, damage: 8, speed: 3.9, attackRange: 2.2, attackTime: 1.0, cooldown: 1.4,
    sight: 20, xp: 18, armor: 4, loot: [{ id: 'bone_dust', chance: 0.8 }], gold: [0, 8], undead: true,
    look: { skeleton: true, skin: 0xe0d8c0, thin: 0.55, eyeGlow: 0x60a0ff }, weapon: 'bone_club', radius: 0.35, poise: 0 },
  skeleton_archer: { rig: 'skeleton', id: 'skeleton_archer', name: 'Skeleton Archer', model: 'humanoid', health: 36, damage: 9, speed: 3.8, attackRange: 24, attackTime: 1.3, cooldown: 2.0,
    sight: 26, xp: 20, armor: 2, ranged: true, loot: [{ id: 'bone_dust', chance: 0.8 }, { id: 'iron_arrow', chance: 0.7, min: 2, max: 6 }], gold: [0, 6], undead: true,
    look: { skeleton: true, skin: 0xd8d0b8, thin: 0.55, eyeGlow: 0x60a0ff }, weapon: 'hunting_bow', radius: 0.35, poise: 0 },
  wight: { rig: 'wight', id: 'wight', name: 'Barrow Wight', model: 'humanoid', health: 85, damage: 12, speed: 4.0, attackRange: 2.3, attackTime: 1.0, cooldown: 1.4,
    sight: 22, xp: 34, armor: 15, loot: [{ id: 'bone_dust', chance: 0.6 }, { id: 'potion_health_minor', chance: 0.25 }, { id: 'amethyst', chance: 0.08 }], gold: [5, 20], undead: true,
    look: { skeleton: true, skin: 0x8a8068, thin: 0.75, eyeGlow: 0x40c0ff }, weapon: 'iron_axe', helmet: 'iron_helmet', frost: true, radius: 0.4, poise: 0.25 },
  barrow_lord: { rig: 'lord', id: 'barrow_lord', name: 'The Hollowpeak Lord', model: 'humanoid', health: 420, damage: 23, speed: 4.2, attackRange: 3.0, attackTime: 1.3, cooldown: 1.3,
    sight: 30, xp: 320, armor: 30, loot: [{ id: 'horned_helm', chance: 1 }, { id: 'potion_health', chance: 1 }, { id: 'ruby', chance: 1 }], gold: [120, 200], undead: true, boss: true,
    look: { skeleton: true, skin: 0x6a6050, thin: 0.9, eyeGlow: 0x30e0ff, scale: 1.3 }, weapon: 'iron_warhammer', helmet: 'horned_helm', body: 'iron_armor', frost: true, radius: 0.6, poise: 0.75 },
  frost_troll: { rig: 'troll', id: 'frost_troll', name: 'Frost Troll', model: 'humanoid', health: 240, damage: 20, speed: 5.0, attackRange: 3.1, attackTime: 1.1, cooldown: 1.5,
    sight: 26, xp: 110, armor: 10, loot: [{ id: 'troll_fat', chance: 1 }, { id: 'frost_salt', chance: 0.4 }], gold: [0, 0], fireWeak: true, regen: 3,
    look: { skin: 0xd8dce0, cloth: 0xe8ecf0, pants: 0xc8ccd0, boots: 0x9aa0a8, hair: 0xf0f4f8, hairStyle: 2, beard: true, scale: 1.75, width: 1.4, armLen: 1.35, hunch: 0.45, eyeGlow: 0xff8020 },
    radius: 0.9, poise: 0.5 },
  frostjaw: { rig: 'troll_boss', id: 'frostjaw', name: 'Frostjaw', model: 'humanoid', health: 420, damage: 27, speed: 5.2, attackRange: 3.4, attackTime: 1.1, cooldown: 1.3,
    sight: 28, xp: 260, armor: 18, loot: [{ id: 'troll_fat', chance: 1, min: 2, max: 3 }, { id: 'ring_vigor', chance: 1 }, { id: 'frost_salt', chance: 1, min: 1, max: 2 }],
    gold: [30, 80], fireWeak: true, regen: 5, boss: true,
    look: { skin: 0xb8c4d0, cloth: 0xd0dce8, pants: 0xa8b4c0, boots: 0x8a94a0, hair: 0xe0eaf4, hairStyle: 4, beard: true, scale: 2.1, width: 1.5, armLen: 1.4, hunch: 0.5, eyeGlow: 0x40c0ff },
    radius: 1.1, poise: 0.8 },
  deer: { rig: 'deer', passive: true, id: 'deer', name: 'Deer', model: 'wolf', health: 30, damage: 0, speed: 7.5, attackRange: 0, attackTime: 1, cooldown: 1,
    sight: 22, xp: 6, armor: 0, loot: [{ id: 'venison', chance: 0.9, min: 1, max: 2 }, { id: 'deer_hide', chance: 0.8 }], gold: [0, 0], color: 0x8a5a30, radius: 0.6, poise: 0 },
  stag: { rig: 'stag', passive: true, id: 'stag', name: 'Stag', model: 'wolf', health: 45, damage: 0, speed: 7.5, attackRange: 0, attackTime: 1, cooldown: 1,
    sight: 24, xp: 9, armor: 0, loot: [{ id: 'venison', chance: 1, min: 1, max: 3 }, { id: 'deer_hide', chance: 0.9 }, { id: 'antlers', chance: 0.8 }], gold: [0, 0], color: 0x7a4a28, scale: 1.2, radius: 0.7, poise: 0 },
  fox: { rig: 'fox', passive: true, id: 'fox', name: 'Fox', model: 'wolf', health: 18, damage: 0, speed: 8, attackRange: 0, attackTime: 1, cooldown: 1,
    sight: 18, xp: 5, armor: 0, loot: [{ id: 'fox_pelt', chance: 0.9 }], gold: [0, 0], color: 0xc06020, scale: 0.6, radius: 0.35, poise: 0 },
  zombie: { rig: 'zombie', id: 'zombie', name: 'Drowned Thrall', model: 'humanoid', health: 70, damage: 11, speed: 2.6, attackRange: 2.0, attackTime: 1.1, cooldown: 1.6,
    sight: 18, xp: 22, armor: 6, loot: [{ id: 'grave_dust', chance: 0.7 }, { id: 'bone_dust', chance: 0.3 }], gold: [0, 10], undead: true, fireWeak: true,
    look: { skin: 0x6a8a6a, cloth: 0x3a3a30, pants: 0x2a2a24, hair: 0x2a2a20 }, radius: 0.4, poise: 0.3 },
  ghost: { rig: 'ghost', id: 'ghost', name: 'Restless Spirit', model: 'humanoid', health: 50, damage: 10, speed: 4.4, attackRange: 2.2, attackTime: 0.9, cooldown: 1.6,
    sight: 24, xp: 26, armor: 0, loot: [{ id: 'ectoplasm', chance: 0.9 }], gold: [0, 0], undead: true, frost: true, fireWeak: true,
    look: { skeleton: true, skin: 0xc8d8f0, thin: 0.6, eyeGlow: 0x80c0ff }, radius: 0.4, poise: 0 },
  vessa: { rig: 'vessa', id: 'vessa', name: 'Vessa the Gravecaller', model: 'humanoid', health: 380, damage: 18, speed: 4.2, attackRange: 22, attackTime: 1.0, cooldown: 1.4,
    sight: 30, xp: 380, armor: 14, ranged: true, caster: 'frostspike', boss: true,
    loot: [{ id: 'potion_magicka', chance: 1, min: 2, max: 2 }, { id: 'tome_frost', chance: 1 }], gold: [80, 140],
    look: { skin: 0xc8c0d8, cloth: 0x3a1a4a, pants: 0x1a1020, hair: 0xe0e0f0 }, weapon: 'gravestaff', radius: 0.4, poise: 0.5 },
  wyvern: { rig: 'wyvern', id: 'wyvern', name: 'Skyrend the Wyvern', model: 'wolf', health: 620, damage: 26, speed: 6, attackRange: 4.2, attackTime: 1.1, cooldown: 1.4,
    sight: 60, xp: 500, armor: 22, flying: true, boss: true, fireWeak: false,
    loot: [{ id: 'dragon_scale', chance: 1, min: 4, max: 6 }, { id: 'wyvern_fang', chance: 1 }, { id: 'ruby', chance: 1 }], gold: [150, 250], color: 0x5a1a1a, scale: 2, radius: 1.8, poise: 0.85 },
  goblin: { rig: 'goblin', id: 'goblin', name: 'Goblin Raider', model: 'humanoid', health: 40, damage: 8, speed: 5.2, attackRange: 1.9, attackTime: 0.7, cooldown: 1.1,
    sight: 24, xp: 16, armor: 4, loot: [{ id: 'goblin_ear', chance: 0.9 }, { id: 'raw_fish', chance: 0.3 }, { id: 'goblin_cleaver', chance: 0.12 }, { id: 'iron_ore', chance: 0.25 }], gold: [2, 14],
    look: { skin: 0x6a8a3a, cloth: 0x5a4a2a, pants: 0x3a3020, scale: 0.8 }, radius: 0.35, poise: 0.05 },
  goblin_shaman: { rig: 'goblin_shaman', id: 'goblin_shaman', name: 'Goblin Hexer', model: 'humanoid', health: 34, damage: 11, speed: 4.6, attackRange: 20, attackTime: 1.1, cooldown: 2.2,
    sight: 26, xp: 22, armor: 2, ranged: true, caster: 'firebolt', loot: [{ id: 'goblin_ear', chance: 0.9 }, { id: 'capcrown', chance: 0.6 }, { id: 'potion_magicka', chance: 0.2 }], gold: [4, 18],
    look: { skin: 0x7a6a9a, cloth: 0x3a2a4a, pants: 0x2a2030, scale: 0.8 }, radius: 0.35, poise: 0 },
  snagtooth: { rig: 'snagtooth', id: 'snagtooth', name: 'Snagtooth, Goblin King', model: 'humanoid', health: 300, damage: 19, speed: 5, attackRange: 2.6, attackTime: 0.9, cooldown: 1.2,
    sight: 28, xp: 240, armor: 20, boss: true, loot: [{ id: 'goblin_ear', chance: 1 }, { id: 'silver_band', chance: 1 }, { id: 'potion_health', chance: 1 }, { id: 'silver_ore', chance: 1, min: 3, max: 4 }],
    gold: [90, 150], look: { skin: 0x5a7a2a, cloth: 0x7a2a1a, pants: 0x3a2010, scale: 1.4 }, radius: 0.6, poise: 0.6 },
  imp: { rig: 'imp', id: 'imp', name: 'Cinder Imp', model: 'humanoid', health: 36, damage: 9, speed: 5.8, attackRange: 18, attackTime: 0.9, cooldown: 2.0,
    sight: 26, xp: 20, armor: 0, ranged: true, caster: 'firebolt', loot: [{ id: 'ember_core', chance: 0.06 }, { id: 'frost_salt', chance: 0.15 }], gold: [0, 8],
    look: { skin: 0x8a2020, cloth: 0x2a1010, pants: 0x2a1010 }, radius: 0.35, poise: 0 },
  cinder_demon: { rig: 'cinder_demon', id: 'cinder_demon', name: 'Cinder Brute', model: 'humanoid', health: 150, damage: 20, speed: 4.4, attackRange: 2.8, attackTime: 1.1, cooldown: 1.5,
    sight: 26, xp: 70, armor: 18, loot: [{ id: 'ember_core', chance: 0.25 }, { id: 'iron_ore', chance: 0.5, min: 1, max: 3 }], gold: [10, 40],
    look: { skin: 0x8a2020, cloth: 0x2a1010, pants: 0x2a1010, scale: 1.3 }, radius: 0.7, poise: 0.5 },
  malgrath: { rig: 'malgrath', id: 'malgrath', name: 'Malgrath of the Rift', model: 'humanoid', health: 560, damage: 28, speed: 4.6, attackRange: 3.4, attackTime: 1.2, cooldown: 1.3,
    sight: 30, xp: 450, armor: 26, boss: true, frost: false, loot: [{ id: 'cinder_maul', chance: 1 }, { id: 'ember_core', chance: 1, min: 2, max: 2 }, { id: 'ruby', chance: 1 }],
    gold: [200, 320], look: { skin: 0x5a1010, cloth: 0x1a0808, pants: 0x1a0808, scale: 2 }, radius: 1.0, poise: 0.85 },
};
