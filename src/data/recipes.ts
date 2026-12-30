export type Station = 'forge' | 'alchemy' | 'cooking';

export interface Recipe {
  id: string;
  station: Station;
  output: string;
  qty: number;
  inputs: [string, number][];
}

const R = (station: Station, output: string, inputs: [string, number][], qty = 1): Recipe => ({ id: `${station}_${output}`, station, output, qty, inputs });

export const RECIPES: Recipe[] = [
  // ------------------------------------------------------------------ forge
  R('forge', 'iron_ingot', [['iron_ore', 2]]),
  R('forge', 'silver_ingot', [['silver_ore', 2]]),
  R('forge', 'gold_ingot', [['gold_ore', 2]]),
  R('forge', 'gold_ring', [['gold_ingot', 1], ['ruby', 1]]),
  R('forge', 'steel_ingot', [['iron_ingot', 2]]),
  R('forge', 'silver_band', [['silver_ingot', 1], ['ruby', 1]]),
  R('forge', 'silver_amulet', [['silver_ingot', 2], ['amethyst', 1]]),
  R('forge', 'ember_staff', [['ember_core', 2], ['steel_ingot', 1]]),
  R('forge', 'iron_arrow', [['iron_ingot', 1]], 15),
  R('forge', 'steel_arrow', [['steel_ingot', 1]], 10),
  R('forge', 'silver_arrow', [['silver_ingot', 1], ['iron_ingot', 1]], 12),
  R('forge', 'silvered_sword', [['steel_ingot', 2], ['silver_ingot', 2], ['wolf_pelt', 1]]),
  R('forge', 'hydra_armor', [['hydra_scale', 5], ['wolf_pelt', 2]]),
  R('forge', 'griffin_bow', [['heartwood', 1], ['griffin_feather', 3], ['wolf_pelt', 1]]),
  R('forge', 'iron_dagger', [['iron_ingot', 1], ['deer_hide', 1]]),
  R('forge', 'iron_sword', [['iron_ingot', 2], ['deer_hide', 1]]),
  R('forge', 'iron_axe', [['iron_ingot', 2], ['deer_hide', 1]]),
  R('forge', 'steel_sword', [['steel_ingot', 2], ['deer_hide', 1]]),
  R('forge', 'steel_axe', [['steel_ingot', 2], ['deer_hide', 1]]),
  R('forge', 'steel_greatsword', [['steel_ingot', 3], ['deer_hide', 1]]),
  R('forge', 'leather_hood', [['deer_hide', 1]]),
  R('forge', 'leather_armor', [['deer_hide', 2], ['wolf_pelt', 2]]),
  R('forge', 'iron_helmet', [['iron_ingot', 2]]),
  R('forge', 'iron_shield', [['iron_ingot', 2], ['deer_hide', 1]]),
  R('forge', 'iron_armor', [['iron_ingot', 4], ['deer_hide', 1]]),
  R('forge', 'steel_helmet', [['steel_ingot', 2]]),
  R('forge', 'steel_armor', [['steel_ingot', 4], ['deer_hide', 1]]),
  R('forge', 'dragonscale_helm', [['dragon_scale', 2], ['steel_ingot', 1]]),
  R('forge', 'dragonscale_armor', [['dragon_scale', 4], ['steel_ingot', 2]]),
  R('forge', 'orcish_waraxe', [['steel_ingot', 2], ['orc_tusk', 2]]),
  R('forge', 'orcish_greatsword', [['steel_ingot', 3], ['orc_tusk', 2], ['deer_hide', 1]]),
  R('forge', 'orcish_helmet', [['steel_ingot', 2], ['orc_tusk', 1]]),
  R('forge', 'orcish_armor', [['steel_ingot', 4], ['orc_tusk', 3], ['deer_hide', 1]]),
  R('forge', 'ring_highcrest', [['gold_ingot', 1], ['ruby', 1]]),
  R('forge', 'wyrmfang', [['wyvern_fang', 1], ['steel_ingot', 2], ['deer_hide', 1]]),
  // ---------------------------------------------------------------- alchemy
  R('alchemy', 'potion_health_minor', [['redbloom', 2]]),
  R('alchemy', 'potion_health', [['redbloom', 2], ['troll_fat', 1]]),
  R('alchemy', 'potion_stamina', [['redbloom', 1], ['capcrown', 1]]),
  R('alchemy', 'potion_magicka', [['capcrown', 2], ['ectoplasm', 1]]),
  R('alchemy', 'potion_might', [['redbloom', 1], ['bone_dust', 1], ['grave_dust', 1]]),
  R('alchemy', 'potion_shadow', [['capcrown', 1], ['spider_silk', 1], ['ectoplasm', 1]]),
  R('alchemy', 'potion_health_grand', [['troll_fat', 1], ['bog_moss', 2], ['redbloom', 1]]),
  R('alchemy', 'potion_regen', [['troll_fat', 1], ['frost_salt', 1], ['amethyst', 1]]),
  // ---------------------------------------------------------------- cooking
  R('cooking', 'venison', [['raw_meat', 1]]),
  R('cooking', 'grilled_fish', [['raw_fish', 1]]),
  R('cooking', 'grilled_trout', [['lake_trout', 1]]),
  R('cooking', 'salmon_steak', [['salmon', 1]]),
  R('cooking', 'smoked_eel', [['eel', 1]]),
  R('cooking', 'hearty_stew', [['raw_meat', 1], ['capcrown', 1], ['apple', 1]]),
  R('cooking', 'fish_stew', [['raw_fish', 2], ['capcrown', 1], ['bread', 1]]),
  R('cooking', 'apple_pie', [['apple', 2], ['bread', 1]]),
  R('cooking', 'honey_cake', [['apple', 1], ['redbloom', 1]]),
];

export const STATION_NAMES: Record<Station, string> = { forge: 'Forge', alchemy: 'Alchemy Table', cooking: 'Cooking Pot' };
