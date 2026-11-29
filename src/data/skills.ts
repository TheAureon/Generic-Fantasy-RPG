export type SkillId =
  | 'oneHanded' | 'twoHanded' | 'archery' | 'block' | 'armor'
  | 'destruction' | 'restoration' | 'sneak' | 'speech';

export const SKILL_IDS: SkillId[] = [
  'oneHanded', 'twoHanded', 'archery', 'block', 'armor', 'destruction', 'restoration', 'sneak', 'speech',
];

export const SKILL_NAMES: Record<SkillId, string> = {
  oneHanded: 'One-Handed', twoHanded: 'Two-Handed', archery: 'Archery', block: 'Block', armor: 'Armour',
  destruction: 'Destruction', restoration: 'Restoration', sneak: 'Sneak', speech: 'Speech',
};

export const SKILL_DESC: Record<SkillId, string> = {
  oneHanded: 'Swords, axes, maces and daggers. Raised by hitting enemies.',
  twoHanded: 'Greatswords and warhammers. Raised by hitting enemies.',
  archery: 'Bows. Raised by hitting enemies with arrows.',
  block: 'Shields and parrying. Raised by blocking attacks.',
  armor: 'Wearing armour well. Raised by taking hits while armoured.',
  destruction: 'Damaging spells. Raised by hitting enemies with spells.',
  restoration: 'Healing and protective spells. Raised by casting them.',
  sneak: 'Moving unseen. Raised by sneaking near enemies and sneak attacks.',
  speech: 'Bartering and persuasion. Raised by trading.',
};

export type PerkId =
  | 'blade_adept' | 'swift_strikes'
  | 'heavy_hitter' | 'devastating_blow'
  | 'steady_aim' | 'quick_draw'
  | 'shield_wall' | 'perfect_parry'
  | 'toughened' | 'unyielding'
  | 'pyromancer' | 'efficient_casting'
  | 'mender' | 'recovery'
  | 'shadow_step' | 'assassin'
  | 'haggler' | 'silver_tongue';

export interface PerkDef {
  id: PerkId;
  skill: SkillId;
  name: string;
  req: number;
  desc: string;
}

export const PERKS: PerkDef[] = [
  { id: 'blade_adept', skill: 'oneHanded', name: 'Blade Adept', req: 20, desc: 'One-handed weapons do 25% more damage.' },
  { id: 'swift_strikes', skill: 'oneHanded', name: 'Swift Strikes', req: 45, desc: 'One-handed attacks are 20% faster.' },
  { id: 'heavy_hitter', skill: 'twoHanded', name: 'Heavy Hitter', req: 20, desc: 'Two-handed weapons do 25% more damage.' },
  { id: 'devastating_blow', skill: 'twoHanded', name: 'Devastating Blow', req: 45, desc: 'Power attacks deal 50% more damage.' },
  { id: 'steady_aim', skill: 'archery', name: 'Steady Aim', req: 20, desc: 'Bows do 25% more damage.' },
  { id: 'quick_draw', skill: 'archery', name: 'Quick Draw', req: 40, desc: 'Bows draw 35% faster.' },
  { id: 'shield_wall', skill: 'block', name: 'Shield Wall', req: 20, desc: 'Blocking is 20% more effective.' },
  { id: 'perfect_parry', skill: 'block', name: 'Perfect Parry', req: 40, desc: 'The parry window doubles and parries deal damage back.' },
  { id: 'toughened', skill: 'armor', name: 'Toughened', req: 20, desc: 'Armour rating increased by 25%.' },
  { id: 'unyielding', skill: 'armor', name: 'Unyielding', req: 45, desc: 'Take 15% less damage from all sources.' },
  { id: 'pyromancer', skill: 'destruction', name: 'Elemental Fury', req: 20, desc: 'Destruction spells deal 30% more damage.' },
  { id: 'efficient_casting', skill: 'destruction', name: 'Efficient Casting', req: 40, desc: 'Destruction spells cost 30% less magicka.' },
  { id: 'mender', skill: 'restoration', name: 'Mender', req: 20, desc: 'Healing spells are 50% stronger.' },
  { id: 'recovery', skill: 'restoration', name: 'Recovery', req: 40, desc: 'Magicka regenerates 50% faster.' },
  { id: 'shadow_step', skill: 'sneak', name: 'Shadow Step', req: 20, desc: 'You are 35% harder to detect while sneaking.' },
  { id: 'assassin', skill: 'sneak', name: 'Assassin\'s Blade', req: 40, desc: 'Sneak attacks deal 5x damage instead of 3x.' },
  { id: 'haggler', skill: 'speech', name: 'Haggler', req: 20, desc: 'Buy and sell prices are 15% better.' },
  { id: 'silver_tongue', skill: 'speech', name: 'Silver Tongue', req: 35, desc: 'Quest gold rewards increased by 30%.' },
];

export type RaceId = 'human' | 'elf' | 'dwarf' | 'orc';

export interface RaceDef {
  id: RaceId;
  name: string;
  desc: string;
  scale: number;
  width: number;
  skills: Partial<Record<SkillId, number>>;
  health: number;
  magicka: number;
  stamina: number;
  skinTones: number[];
  ears?: boolean;
  tusks?: boolean;
}

export const RACES: Record<RaceId, RaceDef> = {
  human: {
    id: 'human', name: 'Human', scale: 1, width: 1,
    desc: 'Adaptable folk of the lowlands. Skilled with blade and word alike.',
    skills: { oneHanded: 10, speech: 10, block: 5, archery: 5 }, health: 10, magicka: 0, stamina: 10,
    skinTones: [0xf1c9a5, 0xe0ac80, 0xc68858, 0x8d5a34, 0x5a3820, 0xffdcc0],
  },
  elf: {
    id: 'elf', name: 'Elf', scale: 1.04, width: 0.9, ears: true,
    desc: 'Long-lived forest dwellers with a deep affinity for magic and the bow.',
    skills: { destruction: 10, restoration: 10, archery: 10, sneak: 5 }, health: 0, magicka: 50, stamina: 0,
    skinTones: [0xf5e0c8, 0xe8d0a8, 0xd0c0a0, 0xb0a080, 0x9a8a70, 0xc8d8c0],
  },
  dwarf: {
    id: 'dwarf', name: 'Dwarf', scale: 0.84, width: 1.22,
    desc: 'Stout mountain folk. Hardy, stubborn and nearly impossible to knock down.',
    skills: { block: 10, armor: 15, twoHanded: 5, speech: 5 }, health: 40, magicka: 0, stamina: 10,
    skinTones: [0xf0c0a0, 0xd8a080, 0xc08060, 0x9a6040, 0x7a4a30, 0xffd0b0],
  },
  orc: {
    id: 'orc', name: 'Orc', scale: 1.07, width: 1.12, tusks: true,
    desc: 'Fierce warriors from the badlands, mighty with heavy weapons.',
    skills: { twoHanded: 15, armor: 10, oneHanded: 5, block: 5 }, health: 20, magicka: 0, stamina: 30,
    skinTones: [0x7a9a5a, 0x6a8a4a, 0x8aa06a, 0x5a7a40, 0x9aaa7a, 0x6a7a5a],
  },
};

export const HAIR_COLORS = [0x2a1a10, 0x5a3a20, 0x9a6a30, 0xd0b060, 0xe8e0d0, 0x8a2a1a, 0x1a1a1a, 0x606070];
export const CLOTH_COLORS = [0x6b5a3a, 0x3a5a7a, 0x7a2a2a, 0x2a5a3a, 0x5a3a6a, 0x8a7a5a];
export const HAIR_STYLES = ['Bald', 'Short', 'Long', 'Ponytail', 'Mohawk'];
