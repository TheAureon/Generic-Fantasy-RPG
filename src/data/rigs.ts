import type { RigSpec } from '../render/Assets';

/** Humanoid rig shared by the Quaternius "adventurer" family. */
const HERO = {
  idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Sword_Slash', 'Sword_Slash', 'Sword_Slash', 'Punch_Right'],
  power: 'Sword_Slash', death: 'Death', hit: 'HitRecieve', roll: 'Roll', cast: 'Interact', aim: 'Idle_Gun_Pointing',
  block: 'Idle_Sword', talk: 'Idle_Neutral', walkRef: 1.7, runRef: 5.6,
};
const BEAST = { idle: 'Idle', walk: 'Walk', run: 'Gallop', death: 'Death', hit: 'Idle_HitReact_Left', walkRef: 1.6, runRef: 6.5 };
const BRUTE = { idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Weapon', 'Punch', 'Weapon'], power: 'Weapon', death: 'Death', hit: 'HitReact', walkRef: 1.8, runRef: 5 };

export const RIGS: Record<string, RigSpec> = {
  // ---- player bodies (tinted by character creation)
  player_m: { model: 'adventurer', height: 1.8, ...HERO, idle: 'Idle_Sword' },
  player_f: { model: 'hooded_adventurer', height: 1.75, ...HERO, idle: 'Idle_Sword' },
  // ---- people
  elder: { model: 'monarch', height: 1.78, ...HERO, idle: 'Idle_Neutral' },
  villager: { model: 'worker', height: 1.75, idle: 'Man_Idle', walk: 'Man_Walk', run: 'Man_Run', attack: ['Man_SwordSlash', 'Man_Punch'], death: 'Man_Death', talk: 'Man_Standing', walkRef: 1.5, runRef: 5, rightHand: 'Palm.R', leftHand: 'Palm.L' },
  townsman: { model: 'adventurer', height: 1.78, ...HERO, idle: 'Idle_Neutral' },
  townswoman: { model: 'hooded_adventurer', height: 1.72, ...HERO, idle: 'Idle_Neutral' },
  guard: { model: 'adventurer', height: 1.82, ...HERO, tints: { Green: 0x2a4a8a, LightGreen: 0x3a5aa0, Brown: 0x5a5a62, Brown2: 0x4a3a2a } },
  // ---- enemies
  bandit: { model: 'adventurer', height: 1.8, ...HERO, tints: { Green: 0x6a2a20, LightGreen: 0x8a3a2a, Brown: 0x3a2a20, Brown2: 0x2a2018, Hair: 0x1a1410 } },
  bandit_archer: { model: 'hooded_adventurer', height: 1.75, ...HERO, tints: { LightBrown: 0x5a3a28, DarkBrown: 0x3a2418, Brown: 0x6a2a20, Brown2: 0x4a2a1a } },
  orc_chief: { model: 'orc_brute', height: 2.25, ...BRUTE },
  skeleton: { model: 'skeleton', height: 1.8, idle: 'Skeleton_Idle', walk: 'Skeleton_Running', run: 'Skeleton_Running', attack: ['Skeleton_Attack'], death: 'Skeleton_Death', walkRef: 2.4, runRef: 4.5 },
  wight: { model: 'skeleton_grunt', height: 1.9, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0x9aa8c0 },
  lord: { model: 'skeleton_grunt', height: 2.5, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0x7080a8 },
  troll: { model: 'yeti', height: 2.7, ...BRUTE },
  troll_boss: { model: 'yeti', height: 3.5, ...BRUTE, tintAll: 0xb8d0f0 },
  cave_troll: { model: 'yeti', height: 3.6, ...BRUTE, tintAll: 0x9a8670 },
  wolf: { model: 'wolf', height: 1.05, ...BEAST, attack: ['Attack'] },
  ice_wolf: { model: 'wolf', height: 1.15, ...BEAST, attack: ['Attack'], tints: { Main: 0xdfe6ee, Main_Light: 0xffffff } },
  ghost: { model: 'ghost', height: 1.9, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5 },
  zombie: { model: 'zombie', height: 1.8, idle: 'Idle', walk: 'Walk', run: 'Walk', attack: ['Punch', 'Idle_Attack'], death: 'Death', hit: 'HitReact', walkRef: 1.2, runRef: 2.6, tintAll: 0x9ab89a },
  vessa: { model: 'hooded_adventurer', height: 1.8, ...HERO, idle: 'Idle_Neutral', tints: { LightBrown: 0x3a1a4a, DarkBrown: 0x1a1020, Brown: 0x4a2a5a, Brown2: 0x2a1a30, Metal: 0x6a5a8a }, emissive: { White: 0x6040a0 } },
  wyvern: { model: 'wyvern', height: 3.2, idle: 'Dragon_Flying', walk: 'Dragon_Flying', run: 'Dragon_Flying', attack: ['Dragon_Attack', 'Dragon_Attack2'], death: 'Dragon_Death', hit: 'Dragon_Hit', walkRef: 4, runRef: 10 },
  goblin: { model: 'goblin', height: 1.35, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.4, runRef: 5 },
  goblin_shaman: { model: 'goblin', height: 1.35, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.4, runRef: 5, tintAll: 0xb0a0e0 },
  snagtooth: { model: 'goblin', height: 2.1, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.8, runRef: 5, tintAll: 0xe0c890 },
  imp: { model: 'imp', height: 1.3, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 6 },
  cinder_demon: { model: 'demon', height: 2.3, ...BRUTE, emissive: { Demon_Main: 0x401000 } },
  malgrath: { model: 'demon_blue', height: 3.4, ...BRUTE, tints: { BlueDemon_Main: 0x5a1a1a, BlueDemon_Secondary: 0x2a1010 }, emissive: { BlueDemon_Secondary: 0x601800 } },
  // ---- expansion 3
  pale_knight: { model: 'skeleton_grunt', height: 2.0, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0xd8cfa8 },
  pale_king: { model: 'skeleton_grunt', height: 2.8, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0xe8d890 },
  sun_warden: { model: 'ghost', height: 2.6, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0xffe8a0 },
  orc: { model: 'orc_brute', height: 2.0, ...BRUTE, tints: { Orc_Main: 0x6a7a4a, Orc_Secondary: 0x4a3a2a } },
  orc_warlord: { model: 'orc_brute', height: 2.6, ...BRUTE, tints: { Orc_Main: 0x5a6a3a, Orc_Secondary: 0x6a1a1a } },
  bog_lurker: { model: 'yeti', height: 2.6, ...BRUTE, tintAll: 0x7a9a5a },
  mire_hag: { model: 'hooded_adventurer', height: 1.75, ...HERO, idle: 'Idle_Neutral', tints: { LightBrown: 0x3a4a2a, DarkBrown: 0x1a2010, Brown: 0x4a5a2a, Brown2: 0x2a3018, Metal: 0x5a6a4a }, emissive: { White: 0x406020 } },
  smuggler: { model: 'rogue', height: 1.78, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Dagger_Attack', 'Dagger_Attack2'], power: 'Dagger_Attack2', death: 'Death', hit: 'RecieveHit', roll: 'Roll', walkRef: 1.7, runRef: 5.6, rightHand: 'Fist.R', leftHand: 'Fist.L', tints: { Shirt: 0x2a2a3a, Pants: 0x2a2420 } },
  smuggler_captain: { model: 'rogue', height: 1.95, idle: 'Attacking_Idle', walk: 'Walk', run: 'Run', attack: ['Dagger_Attack', 'Dagger_Attack2'], power: 'Dagger_Attack2', death: 'Death', hit: 'RecieveHit', roll: 'Roll', walkRef: 1.7, runRef: 5.6, rightHand: 'Fist.R', leftHand: 'Fist.L', tints: { Shirt: 0x5a1a1a, Pants: 0x1a1a1a, Hair: 0x101010 } },
  // ---- expansion 4
  frost_wight: { model: 'skeleton_grunt', height: 2.0, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0xa8c8e8 },
  rime_archer: { model: 'skeleton', height: 1.85, idle: 'Skeleton_Idle', walk: 'Skeleton_Running', run: 'Skeleton_Running', attack: ['Skeleton_Attack'], death: 'Skeleton_Death', walkRef: 2.4, runRef: 4.5, tintAll: 0xb8d8f8 },
  rime_king: { model: 'skeleton_grunt', height: 2.9, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0x88b8f0 },
  greymaw: { model: 'wolf', height: 1.75, ...BEAST, attack: ['Attack'], tints: { Main: 0x6a707a, Main_Light: 0xb8c0c8 } },
  giant: { model: 'orc_brute', height: 4.2, ...BRUTE, tints: { Orc_Main: 0xb09a80, Orc_Secondary: 0x5a4a32 } },
  ash_wraith: { model: 'ghost', height: 1.9, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0xff9a60 },
  ashen_reeve: { model: 'ghost', height: 2.8, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0xff6a30 },
  // ---- wildlife
  deer: { model: 'deer', height: 1.55, ...BEAST, attack: ['Attack_Headbutt'] },
  stag: { model: 'stag', height: 2.0, ...BEAST, attack: ['Attack_Headbutt'] },
  fox: { model: 'fox', height: 0.6, ...BEAST, attack: ['Attack'] },
  // ---- enemy variety
  bandit_shield: { model: 'adventurer', height: 1.85, ...HERO, tints: { Green: 0x4a3a2a, LightGreen: 0x6a4a30, Brown: 0x3a2a20, Brown2: 0x2a2018, Hair: 0x3a2410 } },
  hedge_priest: { model: 'hooded_adventurer', height: 1.78, ...HERO, idle: 'Idle_Neutral', tints: { LightBrown: 0xd8d0b8, DarkBrown: 0x6a1a1a, Brown: 0xb8ae94, Brown2: 0x5a1a1a } },
  goblin_bomber: { model: 'goblin', height: 1.3, idle: 'Idle', walk: 'Walk', run: 'Run', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.4, runRef: 5, tintAll: 0xe0a080 },
  orc_berserker: { model: 'orc_brute', height: 2.1, ...BRUTE, tints: { Orc_Main: 0x7a6a3a, Orc_Secondary: 0x7a1a14 } },
  ogre: { model: 'orc_brute', height: 2.9, ...BRUTE, tints: { Orc_Main: 0xa8907a, Orc_Secondary: 0x4a3a28 } },
  // ---- legendary hunts
  storm_drake: { model: 'wyvern', height: 3.9, idle: 'Dragon_Flying', walk: 'Dragon_Flying', run: 'Dragon_Flying', attack: ['Dragon_Attack', 'Dragon_Attack2'], death: 'Dragon_Death', hit: 'Dragon_Hit', walkRef: 4, runRef: 10, tintAll: 0x7a90c0 },
  bone_colossus: { model: 'skeleton_grunt', height: 5.0, idle: 'Idle', walk: 'Walk', run: 'Walk', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 3, tintAll: 0xf0e4c8 },
  ogre_chief: { model: 'orc_brute', height: 3.6, ...BRUTE, tints: { Orc_Main: 0x8a7a64, Orc_Secondary: 0x5a2a14 } },
  moonhound: { model: 'wolf', height: 2.4, ...BEAST, attack: ['Attack'], tints: { Main: 0x1c1c26, Main_Light: 0x3a3a4c } },
  weeping_bride: { model: 'ghost', height: 2.5, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0xd0dcff },
  shade: { model: 'ghost', height: 1.95, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0x5a4878 },
  frost_spider: { model: 'spider', height: 0.9, idle: 'Spider_Idle', walk: 'Spider_Walk', run: 'Spider_Walk', attack: ['Spider_Attack'], death: 'Spider_Death', walkRef: 1.6, runRef: 3.2, tints: { Material: 0x2a3440, 'Material.001': 0x8ab0d0 } },
  broodmother: { model: 'spider', height: 1.8, idle: 'Spider_Idle', walk: 'Spider_Walk', run: 'Spider_Walk', attack: ['Spider_Attack'], death: 'Spider_Death', walkRef: 2.4, runRef: 4.8, tints: { Material: 0x1a1418, 'Material.001': 0x7a2a3a } },
  giant_rat: { model: 'rat', height: 0.75, idle: 'Rat_Idle', walk: 'Rat_Walk', run: 'Rat_Run', attack: ['Rat_Attack'], death: 'Rat_Death', walkRef: 1.2, runRef: 4.5, tints: { Grey: 0x3e342c, Pink: 0xb07a70 } },
  // ---- creatures of legend
  werewolf: { model: 'yeti', height: 2.6, ...BRUTE, tints: { Yeti_Main: 0x4a3c30, Yeti_Secondary: 0x2a221c }, emissive: { Eye_White: 0x806010 } },
  hydra: { model: 'dragon', height: 4.4, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Headbutt', 'Punch'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 4, hideBones: ['Wing'], lift: -0.12, tints: { Dragon_Main: 0x4a6a3a, Dragon_Secondary: 0x8a9a5a, Dragon_Horn: 0x3a3020 } },
  basilisk: { model: 'snake', height: 2.1, idle: 'Snake_Idle', walk: 'Snake_Walk', run: 'Snake_Walk', attack: ['Snake_Attack'], death: 'Snake_Idle', walkRef: 1.4, runRef: 1.4, tints: { DarkGreen: 0x3a4a22, LightGreen: 0x8a8a4a, Purple: 0x2a2014, DarkRed: 0x5a2a10 }, emissive: { Yellow: 0xc0a010 } },
  griffin: { model: 'wyvern', height: 3.0, idle: 'Dragon_Flying', walk: 'Dragon_Flying', run: 'Dragon_Flying', attack: ['Dragon_Attack', 'Dragon_Attack2'], death: 'Dragon_Death', hit: 'Dragon_Hit', walkRef: 4, runRef: 10, tints: { Main: 0xc8a060, Belly: 0xf0e8d8, Claws: 0xd8b040 } },
  kelpie: { model: 'horse', height: 2.1, idle: 'Idle', walk: 'Walk', run: 'Gallop', death: 'Death', hit: 'Idle_HitReact_Left', walkRef: 1.8, runRef: 8, attack: ['Attack_Kick', 'Attack_Headbutt'], tints: { Main: 0x1a2622, Main_Light: 0x2a4a3a, Main_Dark: 0x0e1614, Hair: 0x2a5a4a, Muzzle: 0x101614, Hooves: 0x0a0a0a }, emissive: { Eye_Black: 0x206040 } },
  rusalka: { model: 'ghost', height: 2.0, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0xa8e8d8 },
  leshy: { model: 'yeti', height: 3.3, ...BRUTE, tints: { Yeti_Main: 0x5a4a30, Yeti_Secondary: 0x3a5a2a }, emissive: { Eye_White: 0x40a020 } },
  dullahan: { model: 'horse', height: 2.3, idle: 'Idle', walk: 'Walk', run: 'Gallop', death: 'Death', hit: 'Idle_HitReact_Left', walkRef: 1.8, runRef: 8, attack: ['Attack_Kick', 'Attack_Headbutt'], tints: { Main: 0x141414, Main_Light: 0x2a2a2a, Main_Dark: 0x080808, Hair: 0x1a1a1a, Muzzle: 0x0a0a0a, Hooves: 0x3a2a1a }, emissive: { Eye_Black: 0xc02010, Eye_White: 0x601008 } },
  dullahan_rider: { model: 'skeleton_grunt', height: 1.8, idle: 'Idle', walk: 'Idle', run: 'Idle', attack: ['Attack'], death: 'Death', hit: 'HitRecieve', walkRef: 1.6, runRef: 4.5, tintAll: 0x3a3a44 },
  // ---- the Jade Isles
  oni: { model: 'orc_brute', height: 2.4, ...BRUTE, tints: { Orc_Main: 0xb04030, Orc_Secondary: 0x2a2a30, Orc_Hair: 0x1a1a1a, Belt: 0xd8b040 } },
  akaoni: { model: 'orc_brute', height: 3.2, ...BRUTE, tints: { Orc_Main: 0xd03a28, Orc_Secondary: 0x1a1a20, Orc_Hair: 0xe8e0d0, Belt: 0xd8b040 } },
  kitsune: { model: 'fox', height: 0.95, ...BEAST, attack: ['Attack'], tints: { Main: 0xe8a040, Main_Light: 0xfff4e0 }, emissive: { Black: 0x402000 } },
  kumiho: { model: 'fox', height: 2.4, ...BEAST, attack: ['Attack'], tints: { Main: 0xf0ece4, Main_Light: 0xffffff, Grey: 0xd8d0f0 }, emissive: { Black: 0x6040c0 } },
  lantern_yokai: { model: 'ghost', height: 1.7, idle: 'Flying_Idle', walk: 'Flying_Idle', run: 'Fast_Flying', attack: ['Punch', 'Headbutt'], death: 'Death', hit: 'HitReact', walkRef: 2, runRef: 5, tintAll: 0xffb070, emissive: { Ghost_Main: 0x803010 } },
  fenghuang: { model: 'wyvern', height: 3.6, idle: 'Dragon_Flying', walk: 'Dragon_Flying', run: 'Dragon_Flying', attack: ['Dragon_Attack', 'Dragon_Attack2'], death: 'Dragon_Death', hit: 'Dragon_Hit', walkRef: 4, runRef: 10, tints: { Main: 0xc0302a, Belly: 0xe8b840, Claws: 0x6a3a8a }, emissive: { Belly: 0x602000 } },
  qilin: { model: 'horse_white', height: 2.1, idle: 'Idle', walk: 'Walk', run: 'Gallop', death: 'Death', hit: 'Idle_HitReact_Left', walkRef: 1.8, runRef: 8, attack: ['Attack_Kick', 'Attack_Headbutt'], tints: { Main: 0x8ad0b0, Main_Light: 0xe8f0d8, Hair: 0xe8c050, Muzzle: 0xd8e8d0, Hooves: 0xd8b040 }, emissive: { Main: 0x1a4030, Hair: 0x604010 } },
};
