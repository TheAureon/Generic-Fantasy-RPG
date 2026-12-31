import type { HumanoidLook } from '../render/Characters';

export type EnemyType =
  | 'wolf' | 'ice_wolf' | 'spider' | 'broodmother'
  | 'bandit' | 'bandit_archer' | 'bandit_chief'
  | 'skeleton' | 'skeleton_archer' | 'wight' | 'barrow_lord'
  | 'frost_troll' | 'frostjaw'
  | 'deer' | 'stag' | 'fox'
  | 'zombie' | 'ghost' | 'vessa' | 'wyvern'
  | 'goblin' | 'goblin_shaman' | 'snagtooth' | 'imp' | 'cinder_demon' | 'malgrath'
  | 'pale_knight' | 'pale_king' | 'sun_warden' | 'orc' | 'orc_warlord' | 'bog_lurker' | 'mire_hag' | 'smuggler' | 'smuggler_captain'
  | 'frost_wight' | 'rime_archer' | 'rime_king' | 'greymaw' | 'giant' | 'ash_wraith' | 'ashen_reeve'
  | 'bandit_shield' | 'hedge_priest' | 'goblin_bomber' | 'orc_berserker' | 'ogre' | 'shade' | 'giant_rat'
  | 'storm_drake' | 'bone_colossus' | 'ogre_chief' | 'moonhound' | 'weeping_bride' | 'deep_maw'
  | 'werewolf' | 'hydra' | 'basilisk' | 'griffin' | 'kelpie' | 'rusalka' | 'leshy' | 'dullahan'
  | 'oni' | 'akaoni' | 'kitsune' | 'kumiho' | 'lantern_yokai' | 'fenghuang' | 'qilin'
  | 'jaguar' | 'shadow_jaguar' | 'jaguar_warrior' | 'eagle_warrior' | 'balam' | 'ahuizotl' | 'old_ahuizotl' | 'star_demon' | 'plumed_serpent'
  | 'death_knight' | 'necro_acolyte' | 'oathwarden' | 'malthas';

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
  /** sculpted in code instead of a model file */
  beast?: import('../render/Beasts').BeastKind;
  beastScale?: number;
  beastTint?: number;
  /** wildlife: never attacks, flees from the player */
  passive?: boolean;
  /** ranged attacks are spell bolts */
  caster?: 'firebolt' | 'frostspike';
  /** flies; lands to fight */
  flying?: boolean;
  /**
   * fighting style:
   * shield - blocks blows from the front; a power attack breaks the guard, flanking gets round it
   * charger - winds up and charges in a straight line, dazed afterwards
   * berserk - enrages when badly hurt: faster, harder hitting
   * bomber - lobs fire bombs that land on a marked circle
   * blink - vanishes and reappears behind its target
   * healer - mends wounded allies; kill it first
   */
  trait?: 'shield' | 'charger' | 'berserk' | 'bomber' | 'blink' | 'healer' | 'raiser';
  /** creatures of legend with their own tricks (see Enemy.updateCreature) */
  creature?: 'werewolf' | 'hydra' | 'basilisk' | 'kelpie' | 'rusalka' | 'leshy' | 'dullahan' | 'oni' | 'kumiho' | 'qilin' | 'jaguar';
  /** one line in the Codex on how to beat it */
  tip?: string;
}

const banditLook: Partial<HumanoidLook> = { cloth: 0x5a2a20, pants: 0x3a3028, hair: 0x2a1a10, hairStyle: 1, beard: true };

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  wolf: { rig: 'wolf', id: 'wolf', name: 'Wolf', model: 'wolf', health: 38, damage: 6, speed: 6.6, attackRange: 1.9, attackTime: 0.7, cooldown: 1.2,
    sight: 24, xp: 12, armor: 0, loot: [{ id: 'wolf_pelt', chance: 0.9 }, { id: 'raw_meat', chance: 0.5 }], gold: [0, 0], color: 0x6a6660, radius: 0.6, poise: 0 },
  ice_wolf: { rig: 'ice_wolf', id: 'ice_wolf', name: 'Ice Wolf', model: 'wolf', health: 60, damage: 10, speed: 6.8, attackRange: 2.0, attackTime: 0.7, cooldown: 1.2,
    sight: 26, xp: 24, armor: 5, loot: [{ id: 'wolf_pelt', chance: 1 }, { id: 'frost_salt', chance: 0.25 }], gold: [0, 0], color: 0xd8e0e8, scale: 1.15, frost: true, radius: 0.65, poise: 0.1 },
  spider: { rig: 'frost_spider', id: 'spider', name: 'Frostbite Spider', model: 'spider', health: 50, damage: 8, speed: 5.2, attackRange: 2.1, attackTime: 0.8, cooldown: 1.5,
    sight: 20, xp: 18, armor: 0, loot: [{ id: 'spider_silk', chance: 0.9, min: 1, max: 2 }], gold: [0, 0], color: 0x3a3028, poison: 3, radius: 0.9, poise: 0.1 },
  broodmother: { rig: 'broodmother', id: 'broodmother', name: 'Webwood Broodmother', model: 'spider', health: 220, damage: 18, speed: 4.6, attackRange: 3.4, attackTime: 1.0, cooldown: 1.6,
    sight: 26, xp: 130, armor: 10, loot: [{ id: 'spider_silk', chance: 1, min: 3, max: 5 }, { id: 'amethyst', chance: 1 }], gold: [20, 60], color: 0x2a1a30, scale: 2.1, poison: 6, boss: true, radius: 1.8, poise: 0.6 },
  bandit: { rig: 'bandit', id: 'bandit', name: 'Bandit', model: 'humanoid', health: 58, damage: 9, speed: 4.6, attackRange: 2.3, attackTime: 0.9, cooldown: 1.3,
    sight: 26, xp: 22, armor: 10, loot: [{ id: 'potion_health_minor', chance: 0.25 }, { id: 'bread', chance: 0.25 }, { id: 'iron_arrow', chance: 0.2, min: 3, max: 8 }],
    gold: [4, 25], look: banditLook, weapon: 'iron_sword', body: 'leather_armor', radius: 0.4, poise: 0.2 },
  bandit_archer: { rig: 'bandit_archer', id: 'bandit_archer', name: 'Bandit Archer', model: 'humanoid', health: 45, damage: 10, speed: 4.4, attackRange: 26, attackTime: 1.2, cooldown: 1.8,
    sight: 32, xp: 22, armor: 6, ranged: true, loot: [{ id: 'iron_arrow', chance: 0.9, min: 4, max: 12 }, { id: 'apple', chance: 0.3 }],
    gold: [3, 18], look: { ...banditLook, cloth: 0x4a3a20, hairStyle: 3, beard: false }, weapon: 'hunting_bow', helmet: 'leather_hood', radius: 0.4, poise: 0.1 },
  bandit_chief: { rig: 'orc_chief', id: 'bandit_chief', name: 'Varek Redfang', model: 'humanoid', health: 200, damage: 18, speed: 4.4, attackRange: 2.9, attackTime: 1.2, cooldown: 1.4,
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
  barrow_lord: { rig: 'lord', id: 'barrow_lord', name: 'The Hollowpeak Lord', model: 'humanoid', health: 250, damage: 22, speed: 4.2, attackRange: 3.0, attackTime: 1.3, cooldown: 1.3,
    sight: 30, xp: 320, armor: 30, loot: [{ id: 'horned_helm', chance: 1 }, { id: 'potion_health', chance: 1 }, { id: 'ruby', chance: 1 }], gold: [120, 200], undead: true, boss: true,
    look: { skeleton: true, skin: 0x6a6050, thin: 0.9, eyeGlow: 0x30e0ff, scale: 1.3 }, weapon: 'iron_warhammer', helmet: 'horned_helm', body: 'iron_armor', frost: true, radius: 0.6, poise: 0.75 },
  frost_troll: { rig: 'troll', id: 'frost_troll', name: 'Frost Troll', model: 'humanoid', health: 240, damage: 20, speed: 5.0, attackRange: 3.1, attackTime: 1.1, cooldown: 1.5,
    sight: 26, xp: 110, armor: 10, loot: [{ id: 'troll_fat', chance: 1 }, { id: 'frost_salt', chance: 0.4 }], gold: [0, 0], fireWeak: true, regen: 3,
    look: { skin: 0xd8dce0, cloth: 0xe8ecf0, pants: 0xc8ccd0, boots: 0x9aa0a8, hair: 0xf0f4f8, hairStyle: 2, beard: true, scale: 1.75, width: 1.4, armLen: 1.35, hunch: 0.45, eyeGlow: 0xff8020 },
    radius: 0.9, poise: 0.5 },
  oni: { beast: 'oni', rig: 'oni', id: 'oni', name: 'Oni', model: 'humanoid', creature: 'oni', trait: 'berserk', health: 140, damage: 18, speed: 4.6, attackRange: 2.8, attackTime: 1.05, cooldown: 1.4,
    sight: 26, xp: 95, armor: 14, loot: [{ id: 'oni_horn', chance: 0.9 }, { id: 'rice_ball', chance: 0.4 }], gold: [10, 40], color: 0xa83a2a, radius: 0.9, poise: 0.55,
    tip: 'Hits hard and flies into a rage when hurt. Fight it at the edge of its reach and dodge the big overhead swing.' },
  akaoni: { beast: 'oni', beastScale: 1.33, beastTint: 0xd0382a, rig: 'akaoni', id: 'akaoni', name: 'Akaoni the Red', model: 'humanoid', creature: 'oni', trait: 'charger', boss: true, health: 460, damage: 28, speed: 4.4, attackRange: 3.4, attackTime: 1.2, cooldown: 1.4,
    sight: 30, xp: 480, armor: 20, loot: [{ id: 'oni_kanabo', chance: 1 }, { id: 'oni_horn', chance: 1, min: 2, max: 2 }], gold: [120, 220], color: 0xc83a2a, radius: 1.2, poise: 0.85,
    tip: 'Charges with its iron club. Step aside, then punish it while it stands dazed.' },
  kitsune: { rig: 'kitsune', id: 'kitsune', name: 'Kitsune', model: 'wolf', trait: 'blink', caster: 'firebolt', health: 70, damage: 11, speed: 7, attackRange: 1.9, attackTime: 0.7, cooldown: 1.2,
    sight: 24, xp: 70, armor: 4, loot: [{ id: 'fox_tail', chance: 0.9 }, { id: 'jade', chance: 0.15 }], gold: [0, 0], color: 0xe8a040, radius: 0.5, poise: 0.1,
    tip: 'Throws foxfire and vanishes to reappear behind you. Keep turning, and hit it the moment it lands.' },
  kumiho: { rig: 'kumiho', id: 'kumiho', name: 'The Nine-Tailed Kumiho', model: 'wolf', creature: 'kumiho', trait: 'blink', caster: 'firebolt', boss: true, health: 520, damage: 24, speed: 7.4, attackRange: 2.6, attackTime: 0.8, cooldown: 1.1,
    sight: 34, xp: 620, armor: 12, loot: [{ id: 'kumiho_pearl', chance: 1 }, { id: 'fox_tail', chance: 1, min: 3, max: 3 }], gold: [150, 260], color: 0xf0ece4, radius: 1.1, poise: 0.7,
    tip: 'Only appears at night at the fox shrine. It splits into fox-fire wisps when hurt, so cut them down quickly.' },
  lantern_yokai: { beast: 'lantern', rig: 'lantern_yokai', id: 'lantern_yokai', name: 'Lantern Yōkai', model: 'humanoid', caster: 'firebolt', ranged: true, health: 55, damage: 10, speed: 3.6, attackRange: 14, attackTime: 0.9, cooldown: 2.2,
    sight: 26, xp: 60, armor: 0, fireWeak: false, loot: [{ id: 'ectoplasm', chance: 0.6 }, { id: 'jade', chance: 0.1 }], gold: [2, 18], color: 0xffa050, radius: 0.5, poise: 0, undead: true,
    tip: 'A paper lantern that learned to hate. It keeps its distance and spits fire: close in fast.' },
  fenghuang: { beast: 'fenghuang', beastScale: 1.4, rig: 'fenghuang', id: 'fenghuang', name: 'The Ashen Fenghuang', model: 'wolf', flying: true, boss: true, health: 760, damage: 30, speed: 6.5, attackRange: 4.2, attackTime: 1.0, cooldown: 1.2,
    sight: 60, xp: 820, armor: 14, loot: [{ id: 'fenghuang_plume', chance: 1 }, { id: 'ember_feather', chance: 1, min: 3, max: 4 }], gold: [200, 320], color: 0xc83a2a, radius: 1.6, poise: 0.85,
    tip: 'A fire-bird maddened by the fox\'s curse. It burns the ground from the air; fight it when it lands to rest on its peak.' },
  qilin: { rig: 'qilin', id: 'qilin', name: 'Qilin', model: 'wolf', creature: 'qilin', passive: true, health: 400, damage: 0, speed: 8, attackRange: 0, attackTime: 1, cooldown: 1,
    sight: 30, xp: 0, armor: 40, loot: [], gold: [0, 0], color: 0x6ab08a, radius: 0.8, poise: 1 },
  werewolf: { beast: 'werewolf', rig: 'werewolf', id: 'werewolf', name: 'Werewolf', model: 'humanoid', creature: 'werewolf', trait: 'berserk', health: 150, damage: 17, speed: 6.4, attackRange: 2.6, attackTime: 0.75, cooldown: 1.0,
    sight: 30, xp: 120, armor: 8, loot: [{ id: 'werewolf_pelt', chance: 1 }, { id: 'raw_meat', chance: 0.6 }], gold: [0, 0], color: 0x3a3028, radius: 0.8, poise: 0.4,
    tip: 'Pounces from a distance: dodge sideways as it leaps. Silver weapons and arrows cut it deep; plain steel barely bites.' },
  hydra: { beast: 'hydra', rig: 'hydra', id: 'hydra', name: 'The Mirefen Hydra', model: 'humanoid', creature: 'hydra', boss: true, health: 520, damage: 22, speed: 3.2, attackRange: 4.2, attackTime: 1.0, cooldown: 1.2,
    sight: 30, xp: 520, armor: 14, loot: [{ id: 'hydra_heart', chance: 1 }, { id: 'hydra_scale', chance: 1, min: 3, max: 5 }], gold: [120, 220], color: 0x4a6a3a, radius: 2.2, poise: 0.85,
    tip: 'Every few blows a head falls, and two grow back unless you burn the stump in time. Fire spells, flaming weapons and fire arrows all work.' },
  basilisk: { rig: 'basilisk', id: 'basilisk', name: 'Basilisk', model: 'humanoid', creature: 'basilisk', health: 120, damage: 14, speed: 3.6, attackRange: 2.4, attackTime: 0.9, cooldown: 1.4,
    sight: 26, xp: 110, armor: 16, loot: [{ id: 'basilisk_eye', chance: 1 }, { id: 'hydra_scale', chance: 0.3 }], gold: [0, 0], color: 0x5a6a3a, radius: 0.9, poise: 0.5,
    tip: 'Its gaze turns you to stone if you look straight at it. Look away, or raise your guard, and fight it side-on.' },
  griffin: { beast: 'griffin', beastScale: 1.25, rig: 'griffin', id: 'griffin', name: 'Griffin', model: 'wolf', flying: true, boss: true, health: 360, damage: 20, speed: 6.5, attackRange: 3.6, attackTime: 0.9, cooldown: 1.2,
    sight: 50, xp: 360, armor: 10, loot: [{ id: 'griffin_feather', chance: 1, min: 3, max: 5 }, { id: 'raw_meat', chance: 1, min: 1, max: 2 }], gold: [0, 0], color: 0xc8a060, radius: 1.4, poise: 0.7,
    tip: 'It snatches you up on a dive and lets you fall. Open your glider (Space) in mid-air to land safely, then hit it while it rests on the ground.' },
  kelpie: { rig: 'kelpie', id: 'kelpie', name: 'Kelpie', model: 'wolf', creature: 'kelpie', health: 140, damage: 15, speed: 7.2, attackRange: 2.2, attackTime: 0.8, cooldown: 1.3,
    sight: 20, xp: 110, armor: 6, loot: [{ id: 'kelpie_mane', chance: 1 }], gold: [0, 0], color: 0x1a2a26, radius: 0.8, poise: 0.4,
    tip: 'A black horse grazing alone by the water. Touch it and it drags you under: strike it three times to break free.' },
  rusalka: { rig: 'rusalka', id: 'rusalka', name: 'Rusalka', model: 'humanoid', creature: 'rusalka', undead: true, health: 110, damage: 14, speed: 3.4, attackRange: 2.2, attackTime: 0.9, cooldown: 1.4,
    sight: 30, xp: 120, armor: 0, loot: [{ id: 'rusalka_pearl', chance: 1 }, { id: 'ectoplasm', chance: 0.5 }], gold: [5, 30], color: 0xa8e8d8, radius: 0.6, poise: 0.2,
    tip: 'Sings by the lake at night and pulls you toward the water. Raise your guard to cover your ears, or strike her to break the song.' },
  leshy: { beast: 'leshy', rig: 'leshy', id: 'leshy', name: 'Leshy', model: 'humanoid', creature: 'leshy', health: 220, damage: 19, speed: 3.8, attackRange: 3.0, attackTime: 1.1, cooldown: 1.5,
    sight: 20, xp: 170, armor: 12, fireWeak: true, regen: 2, loot: [{ id: 'heartwood', chance: 1 }, { id: 'capcrown', chance: 0.6, min: 1, max: 3 }], gold: [0, 0], color: 0x5a4a30, radius: 1.0, poise: 0.7,
    tip: 'Stands among the trees pretending to be one. Roots hold you in place every few seconds; fire burns it badly and stops it healing.' },
  dullahan: { rig: 'dullahan', id: 'dullahan', name: 'The Dullahan', model: 'wolf', creature: 'dullahan', trait: 'charger', undead: true, health: 240, damage: 24, speed: 8.4, attackRange: 2.6, attackTime: 0.9, cooldown: 1.3,
    sight: 40, xp: 220, armor: 14, loot: [{ id: 'dullahan_lantern', chance: 1 }, { id: 'bone_dust', chance: 0.6 }], gold: [20, 70], color: 0x141414, radius: 1.0, poise: 0.75,
    tip: 'A headless rider on the roads at night. It charges in a straight line: sidestep, then hit it while the horse turns.' },
  deep_maw: { rig: 'cave_troll', id: 'deep_maw', name: 'The Ironhold Maw', model: 'humanoid', health: 380, damage: 25, speed: 4.6, attackRange: 3.4, attackTime: 1.2, cooldown: 1.4,
    sight: 26, xp: 420, armor: 22, loot: [{ id: 'troll_fat', chance: 1, min: 2, max: 3 }, { id: 'gold_ore', chance: 1, min: 2, max: 3 }, { id: 'maw_tooth', chance: 1 }],
    gold: [60, 120], fireWeak: true, regen: 3, boss: true,
    look: { skin: 0x8a7a68, cloth: 0x6a5a48, pants: 0x5a4a3a, boots: 0x4a3a2a, hair: 0x3a3028, hairStyle: 4, beard: true, scale: 2.2, width: 1.6, armLen: 1.45, hunch: 0.6, eyeGlow: 0xffa030 },
    radius: 1.2, poise: 0.85 },
  frostjaw: { rig: 'troll_boss', id: 'frostjaw', name: 'Frostjaw', model: 'humanoid', health: 280, damage: 24, speed: 5.2, attackRange: 3.4, attackTime: 1.1, cooldown: 1.3,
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
  vessa: { rig: 'vessa', id: 'vessa', name: 'Vessa the Gravecaller', model: 'humanoid', health: 380, damage: 22, speed: 4.2, attackRange: 22, attackTime: 1.0, cooldown: 1.4,
    sight: 30, xp: 380, armor: 14, ranged: true, caster: 'frostspike', boss: true,
    loot: [{ id: 'potion_magicka', chance: 1, min: 2, max: 2 }, { id: 'tome_frost', chance: 1 }], gold: [80, 140],
    look: { skin: 0xc8c0d8, cloth: 0x3a1a4a, pants: 0x1a1020, hair: 0xe0e0f0 }, weapon: 'gravestaff', radius: 0.4, poise: 0.5 },
  wyvern: { rig: 'wyvern', id: 'wyvern', name: 'Skyrend the Wyvern', model: 'wolf', health: 430, damage: 28, speed: 6, attackRange: 4.2, attackTime: 1.1, cooldown: 1.4,
    sight: 60, xp: 500, armor: 22, flying: true, boss: true, fireWeak: false,
    loot: [{ id: 'dragon_scale', chance: 1, min: 4, max: 6 }, { id: 'wyvern_fang', chance: 1 }, { id: 'ruby', chance: 1 }], gold: [150, 250], color: 0x5a1a1a, scale: 2, radius: 1.8, poise: 0.85 },
  goblin: { rig: 'goblin', id: 'goblin', name: 'Goblin Raider', model: 'humanoid', health: 40, damage: 8, speed: 5.2, attackRange: 1.9, attackTime: 0.7, cooldown: 1.1,
    sight: 24, xp: 16, armor: 4, loot: [{ id: 'goblin_ear', chance: 0.9 }, { id: 'raw_fish', chance: 0.3 }, { id: 'goblin_cleaver', chance: 0.12 }, { id: 'iron_ore', chance: 0.25 }], gold: [2, 14],
    look: { skin: 0x6a8a3a, cloth: 0x5a4a2a, pants: 0x3a3020, scale: 0.8 }, radius: 0.35, poise: 0.05 },
  goblin_shaman: { rig: 'goblin_shaman', id: 'goblin_shaman', name: 'Goblin Hexer', model: 'humanoid', health: 34, damage: 11, speed: 4.6, attackRange: 20, attackTime: 1.1, cooldown: 2.2,
    sight: 26, xp: 22, armor: 2, ranged: true, caster: 'firebolt', loot: [{ id: 'goblin_ear', chance: 0.9 }, { id: 'capcrown', chance: 0.6 }, { id: 'potion_magicka', chance: 0.2 }], gold: [4, 18],
    look: { skin: 0x7a6a9a, cloth: 0x3a2a4a, pants: 0x2a2030, scale: 0.8 }, radius: 0.35, poise: 0 },
  snagtooth: { rig: 'snagtooth', id: 'snagtooth', name: 'Snagtooth, Goblin King', model: 'humanoid', health: 200, damage: 18, speed: 5, attackRange: 2.6, attackTime: 0.9, cooldown: 1.2,
    sight: 28, xp: 240, armor: 20, boss: true, loot: [{ id: 'goblin_ear', chance: 1 }, { id: 'silver_band', chance: 1 }, { id: 'potion_health', chance: 1 }, { id: 'silver_ore', chance: 1, min: 3, max: 4 }],
    gold: [90, 150], look: { skin: 0x5a7a2a, cloth: 0x7a2a1a, pants: 0x3a2010, scale: 1.4 }, radius: 0.6, poise: 0.6 },
  imp: { rig: 'imp', id: 'imp', name: 'Cinder Imp', model: 'humanoid', health: 36, damage: 9, speed: 5.8, attackRange: 18, attackTime: 0.9, cooldown: 2.0,
    sight: 26, xp: 20, armor: 0, ranged: true, caster: 'firebolt', loot: [{ id: 'ember_core', chance: 0.06 }, { id: 'frost_salt', chance: 0.15 }], gold: [0, 8],
    look: { skin: 0x8a2020, cloth: 0x2a1010, pants: 0x2a1010 }, radius: 0.35, poise: 0 },
  cinder_demon: { rig: 'cinder_demon', id: 'cinder_demon', name: 'Cinder Brute', model: 'humanoid', health: 150, damage: 20, speed: 4.4, attackRange: 2.8, attackTime: 1.1, cooldown: 1.5,
    sight: 26, xp: 70, armor: 18, loot: [{ id: 'ember_core', chance: 0.25 }, { id: 'iron_ore', chance: 0.5, min: 1, max: 3 }], gold: [10, 40],
    look: { skin: 0x8a2020, cloth: 0x2a1010, pants: 0x2a1010, scale: 1.3 }, radius: 0.7, poise: 0.5 },
  malgrath: { rig: 'malgrath', id: 'malgrath', name: 'Malgrath of the Rift', model: 'humanoid', health: 520, damage: 32, speed: 4.6, attackRange: 3.4, attackTime: 1.2, cooldown: 1.3,
    sight: 30, xp: 450, armor: 26, boss: true, frost: false, loot: [{ id: 'cinder_maul', chance: 1 }, { id: 'ember_core', chance: 1, min: 2, max: 2 }, { id: 'ruby', chance: 1 }],
    gold: [200, 320], look: { skin: 0x5a1010, cloth: 0x1a0808, pants: 0x1a0808, scale: 2 }, radius: 1.0, poise: 0.85 },
  // ---------------------------------------------------------- expansion 3
  pale_knight: { rig: 'pale_knight', id: 'pale_knight', name: 'Pale Knight', model: 'humanoid', health: 120, damage: 16, speed: 4.2, attackRange: 2.5, attackTime: 1.0, cooldown: 1.3,
    sight: 26, xp: 55, armor: 24, undead: true, loot: [{ id: 'bone_dust', chance: 0.6 }, { id: 'pale_blade', chance: 0.1 }, { id: 'potion_health_minor', chance: 0.3 }], gold: [10, 35],
    look: { skeleton: true, skin: 0xd8d0b0, thin: 0.8, eyeGlow: 0xffd860 }, weapon: 'steel_sword', shield: 'iron_shield', helmet: 'steel_helmet', radius: 0.45, poise: 0.45 },
  pale_king: { rig: 'pale_king', id: 'pale_king', name: 'Aurelian, the Pale King', model: 'humanoid', health: 680, damage: 36, speed: 4.4, attackRange: 3.3, attackTime: 1.2, cooldown: 1.2,
    sight: 32, xp: 800, armor: 34, undead: true, boss: true, frost: true,
    loot: [{ id: 'crown_pale', chance: 1 }, { id: 'gold_ingot', chance: 1, min: 3, max: 4 }, { id: 'potion_health', chance: 1, min: 2, max: 2 }], gold: [300, 450],
    look: { skeleton: true, skin: 0xe0d090, thin: 0.95, eyeGlow: 0xffe080, scale: 1.4 }, weapon: 'steel_greatsword', helmet: 'crown_pale', radius: 0.7, poise: 0.9 },
  sun_warden: { rig: 'sun_warden', id: 'sun_warden', name: 'The Sunfall Warden', model: 'humanoid', health: 480, damage: 26, speed: 4.6, attackRange: 20, attackTime: 1.0, cooldown: 1.5,
    sight: 30, xp: 360, armor: 10, undead: true, boss: true, ranged: true, caster: 'firebolt',
    loot: [{ id: 'ectoplasm', chance: 1, min: 3, max: 4 }, { id: 'potion_magicka', chance: 1 }], gold: [60, 120],
    look: { skeleton: true, skin: 0xfff0c0, thin: 0.6, eyeGlow: 0xffd040 }, radius: 0.5, poise: 0.5 },
  orc: { rig: 'orc', id: 'orc', name: 'Gorebrand Raider', model: 'humanoid', health: 110, damage: 15, speed: 4.8, attackRange: 2.6, attackTime: 1.0, cooldown: 1.4,
    sight: 26, xp: 45, armor: 14, loot: [{ id: 'orc_tusk', chance: 0.8 }, { id: 'raw_meat', chance: 0.4 }, { id: 'orcish_waraxe', chance: 0.08 }, { id: 'potion_health_minor', chance: 0.2 }], gold: [6, 30],
    look: { skin: 0x6a7a4a, cloth: 0x4a3a2a, pants: 0x3a2a1a, scale: 1.1 }, radius: 0.55, poise: 0.4 },
  orc_warlord: { rig: 'orc_warlord', id: 'orc_warlord', trait: 'charger', name: 'Ugrak Gorebrand', model: 'humanoid', health: 500, damage: 34, speed: 4.6, attackRange: 3.2, attackTime: 1.2, cooldown: 1.3,
    sight: 30, xp: 520, armor: 30, boss: true, loot: [{ id: 'gorebrand_cleaver', chance: 1 }, { id: 'orcish_armor', chance: 1 }, { id: 'orc_tusk', chance: 1, min: 2, max: 3 }], gold: [180, 260],
    look: { skin: 0x5a6a3a, cloth: 0x6a1a1a, pants: 0x2a1a10, scale: 1.4 }, radius: 0.8, poise: 0.85 },
  bog_lurker: { rig: 'bog_lurker', id: 'bog_lurker', name: 'Bog Lurker', model: 'humanoid', health: 190, damage: 18, speed: 4.2, attackRange: 3.0, attackTime: 1.1, cooldown: 1.6,
    sight: 22, xp: 85, armor: 8, poison: 4, fireWeak: true, loot: [{ id: 'bog_moss', chance: 1, min: 1, max: 3 }, { id: 'troll_fat', chance: 0.3 }], gold: [0, 10],
    look: { skin: 0x5a7a4a, cloth: 0x3a4a2a, pants: 0x2a3a1a, scale: 1.6, width: 1.3, hunch: 0.4 }, radius: 0.85, poise: 0.5 },
  mire_hag: { rig: 'mire_hag', id: 'mire_hag', name: 'Morwen the Mire Hag', model: 'humanoid', health: 470, damage: 24, speed: 4.2, attackRange: 22, attackTime: 1.0, cooldown: 1.3,
    sight: 30, xp: 420, armor: 12, boss: true, ranged: true, caster: 'frostspike', poison: 3,
    loot: [{ id: 'hagstone_ring', chance: 1 }, { id: 'bog_moss', chance: 1, min: 3, max: 4 }, { id: 'tome_lightning', chance: 1 }], gold: [90, 160],
    look: { skin: 0x9aa880, cloth: 0x3a4a2a, pants: 0x1a2010, hair: 0x707060 }, weapon: 'oak_staff', radius: 0.4, poise: 0.5 },
  smuggler: { rig: 'smuggler', id: 'smuggler', name: 'Blackwater Smuggler', model: 'humanoid', health: 70, damage: 11, speed: 5.0, attackRange: 2.1, attackTime: 0.7, cooldown: 1.1,
    sight: 26, xp: 30, armor: 8, loot: [{ id: 'mead', chance: 0.35 }, { id: 'potion_shadow', chance: 0.1 }, { id: 'iron_dagger', chance: 0.2 }, { id: 'amethyst', chance: 0.05 }], gold: [8, 30],
    look: { cloth: 0x2a2a3a, pants: 0x2a2420, hair: 0x1a1410, hairStyle: 1, beard: true }, weapon: 'iron_dagger', radius: 0.4, poise: 0.15 },
  smuggler_captain: { rig: 'smuggler_captain', id: 'smuggler_captain', name: 'Black Tam', model: 'humanoid', health: 360, damage: 22, speed: 5.4, attackRange: 2.3, attackTime: 0.7, cooldown: 0.9,
    sight: 28, xp: 300, armor: 18, boss: true, loot: [{ id: 'odo_ledger', chance: 1 }, { id: 'shadowfang', chance: 1 }, { id: 'potion_shadow', chance: 1, min: 2, max: 2 }], gold: [150, 240],
    look: { cloth: 0x5a1a1a, pants: 0x1a1a1a, hair: 0x101010, hairStyle: 4, beard: true }, weapon: 'iron_dagger', radius: 0.45, poise: 0.55 },
  // ---------------------------------------------------------- expansion 4: the frozen north
  frost_wight: { rig: 'frost_wight', id: 'frost_wight', name: 'Rimebound Wight', model: 'humanoid', health: 135, damage: 17, speed: 4.1, attackRange: 2.5, attackTime: 1.0, cooldown: 1.3,
    sight: 26, xp: 60, armor: 20, undead: true, frost: true, loot: [{ id: 'bone_dust', chance: 0.6 }, { id: 'frost_salt', chance: 0.35 }, { id: 'potion_health_minor', chance: 0.25 }], gold: [8, 30],
    look: { skeleton: true, skin: 0xc8dcf0, thin: 0.8, eyeGlow: 0x80d8ff }, weapon: 'steel_axe', shield: 'iron_shield', helmet: 'iron_helmet', radius: 0.45, poise: 0.45 },
  rime_archer: { rig: 'rime_archer', id: 'rime_archer', name: 'Rimebound Archer', model: 'humanoid', health: 60, damage: 13, speed: 3.9, attackRange: 26, attackTime: 1.3, cooldown: 1.8,
    sight: 28, xp: 35, armor: 6, ranged: true, undead: true, frost: true, loot: [{ id: 'bone_dust', chance: 0.7 }, { id: 'steel_arrow', chance: 0.6, min: 2, max: 6 }, { id: 'frost_salt', chance: 0.15 }], gold: [2, 12],
    look: { skeleton: true, skin: 0xc8dcf0, thin: 0.55, eyeGlow: 0x80d8ff }, weapon: 'long_bow', radius: 0.35, poise: 0 },
  rime_king: { rig: 'rime_king', id: 'rime_king', name: 'Hrodmar the Rimebound', model: 'humanoid', health: 680, damage: 38, speed: 4.3, attackRange: 3.4, attackTime: 1.2, cooldown: 1.15,
    sight: 32, xp: 900, armor: 36, undead: true, boss: true, frost: true,
    loot: [{ id: 'winterhowl', chance: 1 }, { id: 'rime_crown', chance: 1 }, { id: 'frost_salt', chance: 1, min: 3, max: 4 }, { id: 'potion_health', chance: 1, min: 2, max: 2 }], gold: [320, 480],
    look: { skeleton: true, skin: 0xb0d0f0, thin: 0.95, eyeGlow: 0x60d0ff, scale: 1.45 }, weapon: 'steel_greatsword', helmet: 'horned_helm', radius: 0.75, poise: 0.9 },
  greymaw: { rig: 'greymaw', id: 'greymaw', name: 'Greymaw', model: 'wolf', health: 460, damage: 23, speed: 7.2, attackRange: 2.4, attackTime: 0.7, cooldown: 1.0,
    sight: 30, xp: 380, armor: 14, boss: true, frost: true, loot: [{ id: 'greymaw_pelt', chance: 1 }, { id: 'wolf_pelt', chance: 1, min: 2, max: 3 }], gold: [0, 0],
    color: 0x8a909a, scale: 1.7, radius: 0.95, poise: 0.6 },
  giant: { rig: 'giant', id: 'giant', trait: 'charger', name: 'Old Grumbold', model: 'humanoid', health: 700, damage: 42, speed: 3.8, attackRange: 4.4, attackTime: 1.5, cooldown: 1.7,
    sight: 30, xp: 850, armor: 22, boss: true, loot: [{ id: 'grumbolds_toll', chance: 1 }, { id: 'giant_toe', chance: 1, min: 1, max: 2 }, { id: 'gold_ingot', chance: 1, min: 2, max: 3 }], gold: [120, 220],
    look: { skin: 0xb09a80, cloth: 0x6a5a40, pants: 0x4a3a2a, scale: 2 }, radius: 1.3, poise: 0.95 },
  ash_wraith: { rig: 'ash_wraith', id: 'ash_wraith', name: 'Ash Wraith', model: 'humanoid', health: 70, damage: 13, speed: 5.0, attackRange: 18, attackTime: 1.0, cooldown: 2.0,
    sight: 24, xp: 45, armor: 2, undead: true, ranged: true, caster: 'firebolt', loot: [{ id: 'ectoplasm', chance: 0.6 }, { id: 'ember_core', chance: 0.08 }], gold: [0, 10],
    look: { skeleton: true, skin: 0xffb080, thin: 0.6, eyeGlow: 0xff6020 }, radius: 0.4, poise: 0.1 },
  ashen_reeve: { rig: 'ashen_reeve', id: 'ashen_reeve', name: 'The Ashen Reeve', model: 'humanoid', health: 470, damage: 27, speed: 4.6, attackRange: 20, attackTime: 1.0, cooldown: 1.3,
    sight: 30, xp: 460, armor: 10, undead: true, boss: true, ranged: true, caster: 'firebolt',
    loot: [{ id: 'reeve_seal', chance: 1 }, { id: 'ectoplasm', chance: 1, min: 3, max: 4 }, { id: 'ember_core', chance: 1 }], gold: [80, 150],
    look: { skeleton: true, skin: 0xffa060, thin: 0.6, eyeGlow: 0xff4010 }, radius: 0.5, poise: 0.55 },
  // ---- enemy variety
  bandit_shield: { rig: 'bandit_shield', id: 'bandit_shield', name: 'Bandit Shieldbearer', model: 'humanoid', health: 70, damage: 9, speed: 4.2, attackRange: 2.2, attackTime: 1.0, cooldown: 1.6,
    sight: 26, xp: 30, armor: 16, trait: 'shield', loot: [{ id: 'potion_health_minor', chance: 0.25 }, { id: 'bread', chance: 0.25 }, { id: 'iron_ore', chance: 0.3 }],
    gold: [6, 28], look: banditLook, weapon: 'iron_mace', shield: 'iron_shield', body: 'leather_armor', radius: 0.45, poise: 0.5 },
  hedge_priest: { rig: 'hedge_priest', id: 'hedge_priest', name: 'Bandit Hedge-Priest', model: 'humanoid', health: 44, damage: 8, speed: 4.2, attackRange: 18, attackTime: 1.1, cooldown: 2.6,
    sight: 26, xp: 34, armor: 4, ranged: true, caster: 'firebolt', trait: 'healer', loot: [{ id: 'potion_health', chance: 0.4 }, { id: 'potion_magicka', chance: 0.3 }],
    gold: [8, 30], look: { cloth: 0xc8c0a8, pants: 0x5a4a3a }, radius: 0.4, poise: 0 },
  goblin_bomber: { rig: 'goblin_bomber', id: 'goblin_bomber', name: 'Goblin Firebomber', model: 'humanoid', health: 32, damage: 16, speed: 5.0, attackRange: 18, attackTime: 0.9, cooldown: 2.8,
    sight: 26, xp: 24, armor: 2, trait: 'bomber', fireWeak: true, loot: [{ id: 'goblin_ear', chance: 0.9 }, { id: 'iron_ore', chance: 0.3 }], gold: [3, 16],
    look: { skin: 0x8a6a3a, cloth: 0x6a2a1a, pants: 0x3a3020, scale: 0.8 }, radius: 0.35, poise: 0 },
  orc_berserker: { rig: 'orc_berserker', id: 'orc_berserker', name: 'Gorebrand Berserker', model: 'humanoid', health: 130, damage: 16, speed: 5.0, attackRange: 2.5, attackTime: 0.9, cooldown: 1.2,
    sight: 26, xp: 60, armor: 8, trait: 'berserk', loot: [{ id: 'orc_tusk', chance: 0.9 }, { id: 'orcish_waraxe', chance: 0.12 }, { id: 'raw_meat', chance: 0.4 }], gold: [8, 34],
    look: { skin: 0x7a6a3a, cloth: 0x6a1a1a, pants: 0x3a2a1a, scale: 1.1 }, radius: 0.55, poise: 0.35 },
  ogre: { rig: 'ogre', id: 'ogre', name: 'Hill Ogre', model: 'humanoid', health: 240, damage: 24, speed: 4.2, attackRange: 3.0, attackTime: 1.3, cooldown: 1.8,
    sight: 28, xp: 95, armor: 10, trait: 'charger', loot: [{ id: 'raw_meat', chance: 1, min: 1, max: 3 }, { id: 'troll_fat', chance: 0.4 }, { id: 'amethyst', chance: 0.15 }], gold: [10, 50],
    look: { skin: 0xa08a6a, cloth: 0x5a4a32, pants: 0x3a2a1a, scale: 1.4 }, radius: 0.85, poise: 0.7 },
  shade: { rig: 'shade', id: 'shade', name: 'Shade', model: 'humanoid', health: 46, damage: 13, speed: 4.6, attackRange: 2.2, attackTime: 0.8, cooldown: 1.5,
    sight: 26, xp: 38, armor: 0, trait: 'blink', undead: true, fireWeak: true, loot: [{ id: 'ectoplasm', chance: 0.9 }], gold: [0, 0],
    look: { skeleton: true, skin: 0x40305a, thin: 0.6, eyeGlow: 0xc080ff }, radius: 0.4, poise: 0 },
  giant_rat: { rig: 'giant_rat', id: 'giant_rat', name: 'Giant Rat', model: 'wolf', health: 14, damage: 4, speed: 6.2, attackRange: 1.4, attackTime: 0.55, cooldown: 0.9,
    sight: 18, xp: 5, armor: 0, loot: [{ id: 'raw_meat', chance: 0.25 }], gold: [0, 0], color: 0x5a4a3a, scale: 0.5, poison: 2, radius: 0.35, poise: 0 },
  // ---- legendary hunts
  storm_drake: { rig: 'storm_drake', id: 'storm_drake', name: 'Vharzul the Storm Drake', model: 'wolf', health: 870, damage: 38, speed: 6, attackRange: 4.4, attackTime: 1.1, cooldown: 1.3,
    sight: 60, xp: 950, armor: 24, flying: true, boss: true,
    loot: [{ id: 'stormfang', chance: 1 }, { id: 'storm_scale', chance: 1, min: 3, max: 5 }, { id: 'amethyst', chance: 1, min: 1, max: 2 }], gold: [200, 320], color: 0x3a4a6a, scale: 2.3, radius: 1.9, poise: 0.9 },
  bone_colossus: { rig: 'bone_colossus', id: 'bone_colossus', name: 'The Bone Colossus', model: 'humanoid', health: 560, damage: 45, speed: 3.4, attackRange: 4.6, attackTime: 1.5, cooldown: 1.6,
    sight: 34, xp: 1000, armor: 30, undead: true, boss: true,
    loot: [{ id: 'marrowcrusher', chance: 1 }, { id: 'grave_dust', chance: 1, min: 4, max: 6 }, { id: 'gold_ingot', chance: 1, min: 2, max: 3 }], gold: [150, 260],
    look: { skeleton: true, skin: 0xe8dcc0, thin: 1.1, eyeGlow: 0x80ff60, scale: 2.6 }, radius: 1.4, poise: 0.97 },
  ogre_chief: { rig: 'ogre_chief', id: 'ogre_chief', trait: 'charger', name: 'Gorm Ironbelly', model: 'humanoid', health: 860, damage: 44, speed: 4.2, attackRange: 3.9, attackTime: 1.3, cooldown: 1.4,
    sight: 30, xp: 880, armor: 26, boss: true,
    loot: [{ id: 'gutripper', chance: 1 }, { id: 'ironbelly_plate', chance: 1 }, { id: 'giant_toe', chance: 1 }, { id: 'iron_ore', chance: 1, min: 3, max: 5 }], gold: [180, 300],
    look: { skin: 0x8a7a64, cloth: 0x3a2a1a, pants: 0x2a2018, scale: 1.8 }, radius: 1.2, poise: 0.92 },
  moonhound: { rig: 'moonhound', id: 'moonhound', name: 'The Moonhound', model: 'wolf', health: 920, damage: 32, speed: 8.0, attackRange: 2.9, attackTime: 0.6, cooldown: 0.9,
    sight: 34, xp: 760, armor: 16, boss: true,
    loot: [{ id: 'moonfang', chance: 1 }, { id: 'moonhound_pelt', chance: 1 }, { id: 'amulet_moon', chance: 1 }], gold: [0, 0], color: 0x1a1a22, scale: 2.3, radius: 1.2, poise: 0.75 },
  weeping_bride: { rig: 'weeping_bride', id: 'weeping_bride', name: 'Ysmeine, the Weeping Bride', model: 'humanoid', health: 950, damage: 32, speed: 4.8, attackRange: 20, attackTime: 1.0, cooldown: 1.4,
    sight: 30, xp: 780, armor: 12, undead: true, boss: true, ranged: true, caster: 'frostspike',
    loot: [{ id: 'staff_lament', chance: 1 }, { id: 'ring_weeping', chance: 1 }, { id: 'ectoplasm', chance: 1, min: 3, max: 5 }], gold: [120, 200],
    look: { skeleton: true, skin: 0xc8d8ff, thin: 0.7, eyeGlow: 0xa0c0ff }, radius: 0.6, poise: 0.6 },
  // ---- the Sunscale Coast
  jaguar: { beast: 'jaguar', id: 'jaguar', name: 'Jaguar', model: 'wolf', creature: 'jaguar', health: 90, damage: 14, speed: 7.6, attackRange: 2.1, attackTime: 0.7, cooldown: 1.1,
    sight: 26, xp: 60, armor: 4, loot: [{ id: 'jaguar_pelt', chance: 0.9 }, { id: 'raw_meat', chance: 0.6 }], gold: [0, 0], color: 0xd8a040, radius: 0.7, poise: 0.25,
    tip: 'Stalks close, then pounces from up to a dozen paces. Sidestep the leap and strike while it lands.' },
  shadow_jaguar: { beast: 'jaguar', beastTint: 0x1a1a1e, beastScale: 1.15, id: 'shadow_jaguar', name: 'Shadow Jaguar', model: 'wolf', creature: 'jaguar', trait: 'blink', health: 130, damage: 18, speed: 8, attackRange: 2.2, attackTime: 0.7, cooldown: 1.0,
    sight: 30, xp: 110, armor: 6, loot: [{ id: 'jaguar_pelt', chance: 1 }, { id: 'obsidian', chance: 0.5 }], gold: [0, 0], color: 0x1a1a1e, radius: 0.75, poise: 0.35,
    tip: 'A black jaguar that hunts at night and slips through shadow to strike from behind. Keep your back to a wall.' },
  jaguar_warrior: { id: 'jaguar_warrior', name: 'Jaguar Warrior', model: 'humanoid', trait: 'shield', health: 110, damage: 15, speed: 4.8, attackRange: 2.4, attackTime: 0.9, cooldown: 1.2,
    sight: 28, xp: 70, armor: 16, loot: [{ id: 'obsidian', chance: 0.6 }, { id: 'cacao', chance: 0.4, min: 1, max: 3 }, { id: 'potion_health_minor', chance: 0.2 }], gold: [8, 30], color: 0xd8a040, radius: 0.45, poise: 0.4,
    tip: 'Hides behind a feathered shield. Break its guard with a power attack or get round behind it.' },
  eagle_warrior: { id: 'eagle_warrior', name: 'Eagle Warrior', model: 'humanoid', ranged: true, health: 80, damage: 13, speed: 4.6, attackRange: 22, attackTime: 1.1, cooldown: 1.7,
    sight: 32, xp: 60, armor: 10, loot: [{ id: 'iron_arrow', chance: 0.8, min: 3, max: 8 }, { id: 'quetzal_feather', chance: 0.4 }], gold: [6, 24], color: 0x8a6a4a, radius: 0.42, poise: 0.2,
    tip: 'Throws darts from a distance. Close the gap fast; it is weak up close.' },
  balam: { id: 'balam', name: 'Balam, the Jaguar Lord', model: 'humanoid', trait: 'berserk', boss: true, health: 560, damage: 26, speed: 5.4, attackRange: 2.9, attackTime: 0.95, cooldown: 1.1,
    sight: 32, xp: 640, armor: 22, loot: [{ id: 'jaguar_lord_pelt', chance: 1 }, { id: 'obsidian', chance: 1, min: 3, max: 4 }, { id: 'potion_health', chance: 1 }], gold: [160, 260], color: 0xe8b040, radius: 0.7, poise: 0.8,
    tip: 'Leaps onto the spot you stand on, then calls jaguars from the trees. Keep moving and fight his cats away from him.' },
  death_knight: { id: 'death_knight', name: 'Oath-Knight', model: 'humanoid', undead: true, health: 175, damage: 20, speed: 4.2, attackRange: 2.8, attackTime: 1.15, cooldown: 1.4,
    sight: 28, xp: 170, armor: 30, loot: [{ id: 'bone_dust', chance: 0.6, min: 1, max: 2 }, { id: 'steel_ingot', chance: 0.3 }, { id: 'gravebrand', chance: 0.06 }], gold: [15, 45], color: 0x2e2e38, radius: 0.5, poise: 0.7,
    tip: 'Dead knights who swore their oath to Malthas. Slow, heavy swings: dodge one, then strike. Fire and holy blades bite deep.' },
  necro_acolyte: { id: 'necro_acolyte', name: 'Grave Acolyte', model: 'humanoid', trait: 'raiser', ranged: true, caster: 'frostspike', health: 60, damage: 13, speed: 4.4, attackRange: 18, attackTime: 1.0, cooldown: 1.9,
    sight: 26, xp: 95, armor: 6, loot: [{ id: 'bone_dust', chance: 0.7 }, { id: 'potion_magicka', chance: 0.25 }, { id: 'amethyst', chance: 0.08 }], gold: [8, 30], color: 0x2a3a2a, radius: 0.4, poise: 0.3,
    tip: 'Living servants of the lich. They drag skeletons up out of the ground while they live: kill them first.' },
  oathwarden: { id: 'oathwarden', name: 'Oathbound Warden', model: 'humanoid', boss: true, undead: true, health: 540, damage: 28, speed: 4.4, attackRange: 3.1, attackTime: 1.1, cooldown: 1.3,
    sight: 30, xp: 560, armor: 32, loot: [{ id: 'oath_sigil', chance: 1 }, { id: 'gold_ingot', chance: 1, min: 1, max: 2 }, { id: 'potion_health', chance: 1 }], gold: [90, 170], color: 0x3a3442, radius: 0.65, poise: 0.85,
    tip: 'One of three wardens bound to the lich\'s obelisks. Its sword leaves a trail of grave-fire in the ground: step aside from the line.' },
  malthas: { id: 'malthas', name: 'Malthas the Undying', model: 'humanoid', boss: true, undead: true, ranged: true, caster: 'frostspike', health: 980, damage: 34, speed: 4.2, attackRange: 20, attackTime: 1.0, cooldown: 1.2,
    sight: 34, xp: 1700, armor: 22, loot: [{ id: 'staff_undying', chance: 1 }, { id: 'crown_undying', chance: 1 }, { id: 'amethyst', chance: 1, min: 2, max: 3 }, { id: 'potion_regen', chance: 1, min: 2, max: 2 }], gold: [450, 650], color: 0x2a1a3a, radius: 0.6, poise: 0.9,
    tip: 'A lich: his heart is kept in a phylactery, so his first death does not hold. Rings of grave-light spread from him; step through the gaps, and kill his acolytes before they raise an army.' },
  ahuizotl: { beast: 'ahuizotl', id: 'ahuizotl', name: 'Ahuizotl', model: 'wolf', health: 70, damage: 12, speed: 7, attackRange: 1.9, attackTime: 0.65, cooldown: 1.0,
    sight: 22, xp: 55, armor: 4, loot: [{ id: 'ahuizotl_hand', chance: 0.8 }], gold: [0, 0], poison: 3, color: 0x22303a, radius: 0.55, poise: 0.1,
    tip: 'A sleek water-dog with a hand on its tail, which it uses to drag swimmers under. Fight it on dry ground.' },
  old_ahuizotl: { beast: 'ahuizotl', beastScale: 2.0, beastTint: 0x40584a, id: 'old_ahuizotl', name: 'The Old Ahuizotl', model: 'wolf', trait: 'blink', boss: true, health: 480, damage: 24, speed: 7, attackRange: 2.8, attackTime: 0.8, cooldown: 1.1,
    sight: 30, xp: 560, armor: 14, loot: [{ id: 'ahuizotl_hand', chance: 1, min: 2, max: 2 }, { id: 'ring_cenote', chance: 1 }], gold: [120, 220], poison: 5, color: 0x2a3a30, radius: 1.1, poise: 0.7,
    tip: 'It sinks into the cenote and surfaces behind you, and the water bursts up where it swims. Watch for the rings.' },
  star_demon: { id: 'star_demon', name: 'Star Demon', model: 'humanoid', trait: 'blink', caster: 'frostspike', undead: true, health: 95, damage: 15, speed: 4.6, attackRange: 18, attackTime: 0.9, cooldown: 1.6,
    sight: 30, xp: 85, armor: 10, loot: [{ id: 'star_shard', chance: 0.8 }, { id: 'bone_dust', chance: 0.5 }], gold: [4, 20], color: 0xc8d8ff, radius: 0.42, poise: 0.3,
    tip: 'Skeletal things that fall with the stars and hunt at night. They blink about and throw starlight: rush them.' },
  plumed_serpent: { beast: 'plumed', beastScale: 2.4, id: 'plumed_serpent', name: 'Ixcoatl, the Plumed Serpent', model: 'wolf', flying: true, boss: true, health: 820, damage: 30, speed: 6, attackRange: 4.0, attackTime: 1.0, cooldown: 1.2,
    sight: 60, xp: 950, armor: 16, loot: [{ id: 'serpent_plume', chance: 1 }, { id: 'quetzal_feather', chance: 1, min: 4, max: 6 }, { id: 'jade', chance: 1, min: 2, max: 3 }], gold: [260, 400], color: 0x2a9a6a, radius: 1.6, poise: 0.85,
    tip: 'It circles the pyramid and calls down sunfire. Fight it when it lands on the summit, and step out of the burning circles.' },
};

/**
 * Level range for each boss. A boss fights at your level, held inside its range: meet it early
 * and it is a level you are not yet ready for; return much stronger and it stops growing with you.
 */
export const BOSS_LEVELS: Partial<Record<EnemyType, [number, number]>> = {
  broodmother: [2, 8], bandit_chief: [2, 8], snagtooth: [3, 9],
  barrow_lord: [3, 10], frostjaw: [3, 10], vessa: [4, 11],
  smuggler_captain: [5, 12], greymaw: [6, 13], mire_hag: [6, 13], sun_warden: [6, 13],
  wyvern: [7, 14], ashen_reeve: [7, 14],
  malgrath: [8, 16], orc_warlord: [8, 16], giant: [9, 17], pale_king: [9, 18], rime_king: [10, 19],
  deep_maw: [5, 12], hydra: [6, 14], griffin: [6, 15], akaoni: [7, 15], kumiho: [9, 18], fenghuang: [10, 20],
  balam: [8, 16], old_ahuizotl: [7, 15], plumed_serpent: [11, 22], oathwarden: [10, 20], malthas: [13, 25],
  storm_drake: [11, 22], ogre_chief: [11, 22], moonhound: [11, 22], weeping_bride: [11, 22], bone_colossus: [12, 23],
};
