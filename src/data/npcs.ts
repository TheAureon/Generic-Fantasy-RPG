import type { Game } from '../game/Game';
import type { HumanoidLook } from '../render/Characters';
import type { ItemStack } from '../game/types';

export interface DOption {
  text: string | ((g: Game) => string);
  next?: string;
  end?: boolean;
  if?: (g: Game) => boolean;
  do?: (g: Game) => void;
}

export interface DNode {
  text: string | ((g: Game) => string);
  options: DOption[];
}

export type DTree = Record<string, DNode>;

export interface NPCDef {
  id: string;
  name: string;
  title?: string;
  look: Partial<HumanoidLook>;
  spot: string;
  wander: number;
  weapon?: string;
  shield?: string;
  helmet?: string;
  body?: string;
  merchant?: { stock: ItemStack[]; gold: number; buys: string[] };
  dialogue?: DTree;
  barks: string[];
  guard?: boolean;
  /** model rig from data/rigs.ts */
  rig?: string;
}

const bye: DOption = { text: 'Farewell.', end: true };
const trade = (id: string, label = 'Let me see your wares.'): DOption => ({ text: label, end: true, do: (g) => g.ui.openTrade(id) });

export const NPCS: NPCDef[] = [
  {
    id: 'maren', rig: 'elder', name: 'Maren', title: 'Village Elder', spot: 'maren', wander: 3,
    look: { skin: 0xe8c0a0, hair: 0xd8d8d8, hairStyle: 2, cloth: 0x2a4a8a, pants: 0x2a3a5a, beard: false },
    barks: ['The stones remember what men forget.', 'Walk in the light, child.', 'Oakvale has stood for three hundred winters.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('ember') === 60
          ? 'You have returned... and I feel the Ember\'s warmth on you. Is it true?'
          : g.quests.done('ember') ? 'The village sleeps soundly again, thanks to you.'
            : 'Welcome to Oakvale, traveller. These are troubled days, I fear.',
        options: [
          { text: 'What troubles you, Elder?', next: 'trouble', if: (g) => g.quests.stage('ember') === 0 },
          { text: 'Yes. The Hollowpeak Lord is destroyed. Here is the Ember Amulet.', next: 'return', if: (g) => g.quests.stage('ember') === 60 && g.inv.count('amulet_ember') > 0 },
          { text: 'I found this letter on Varek Redfang.', next: 'letter', if: (g) => g.inv.count('bandit_letter') > 0 && !g.flag('letterShown') },
          { text: 'Is the danger truly over?', next: 'vessa1', if: (g) => g.quests.done('ember') && g.quests.stage('vessa') === 0 },
          { text: 'Vessa is dead.', next: 'vessaDone', if: (g) => g.quests.stage('vessa') === 30 },
          { text: 'Tell me about the Warden Stones.', next: 'stones' },
          { text: 'Tell me about Oakvale.', next: 'village' },
          bye,
        ],
      },
      trouble: {
        text: 'Lights burn on Hollowpeak at night, and the dead walk the north road. Long ago our ancestors sealed the Hollowpeak Lord in his barrow, binding him with the Ember Amulet. Someone means to wake him and take the Ember.',
        options: [{ text: 'Who would do such a thing?', next: 'trouble2' }, bye],
      },
      trouble2: {
        text: 'Varek Redfang\'s bandits have been seen on the mountain road. If they claim the Ember, they could hold all of Oakvale hostage. Will you go to the barrow and secure it before they do?',
        options: [
          { text: 'I will go.', next: 'accept', do: (g) => g.quests.start('ember') },
          { text: 'Not right now.', end: true },
        ],
      },
      accept: {
        text: 'Bless you. Hunter Bram knows the northern paths better than anyone. Find his lodge on the road north and he will show you the way to Hollowpeak.',
        options: [bye],
      },
      return: {
        text: 'Then the Lord sleeps forever. The Ember has chosen you, I think - keep it, and let it guard you as it guarded us. Take this too, with all of Oakvale\'s thanks.',
        options: [{ text: 'Thank you, Elder.', end: true, do: (g) => g.quests.complete('ember', { gold: 300, xp: 400, items: [['silverleaf_armor', 1]] }) }],
      },
      letter: {
        text: '"When the Ember is ours, Oakvale will kneel..." So I was right. Varek is dead, but someone else - this "V." - may still be out there. Stay watchful.',
        options: [{ text: 'I will.', end: true, do: (g) => { g.setFlag('letterShown', true); g.reward({ xp: 50 }); } }],
      },
      vessa1: {
        text: 'I fear not. That letter was signed "V." Years ago we exiled a woman named Vessa for raising the drowned dead from the lake. If she returned, she would hide where no one goes: the crypt beneath the Sunken Keep, south-west of here.',
        options: [{ text: 'Then I will find her.', next: 'vessa2', do: (g) => g.quests.start('vessa') }, { text: 'Later.', end: true }],
      },
      vessa2: {
        text: 'Search the ruins for a stair leading down. And take care - the dead answer to her. Fire serves well against them.',
        options: [bye],
      },
      vessaDone: {
        text: 'Then the drowned may rest, and so may I. You have done more for Oakvale than any hero in our songs. This was my father\'s - may it serve you better than it served him.',
        options: [{ text: 'Thank you, Elder.', end: true, do: (g) => g.quests.complete('vessa', { gold: 400, xp: 500, items: [['ring_vigor', 1], ['potion_regen', 2]] }) }],
      },
      stones: {
        text: 'North-west of here stand three ancient stones: the Warrior, the Mage and the Thief. Touch one and it will bless you - but only one blessing may be held at a time.',
        options: [{ text: 'I\'ll seek them out.', end: true, do: (g) => g.quests.start('stones') }, bye],
      },
      village: {
        text: 'We are simple folk - farmers, hunters, a fine smith in Greta and a finer alchemist in Ilsa. Rolf keeps the Sleeping Boar, if you need a bed. Captain Holt keeps the peace, as best he can.',
        options: [{ text: 'Thank you.', next: 'start' }],
      },
    },
  },
  {
    id: 'rolf', rig: 'townsman', name: 'Rolf', title: 'Innkeeper', spot: 'rolf', wander: 2,
    look: { skin: 0xe0ac80, hair: 0x8a5a2a, hairStyle: 0, beard: true, cloth: 0x8a6a4a, pants: 0x4a3a2a, width: 1.15 },
    merchant: { stock: [{ id: 'bread', qty: 8 }, { id: 'cheese', qty: 6 }, { id: 'apple', qty: 10 }, { id: 'venison', qty: 4 }, { id: 'honey_cake', qty: 4 }, { id: 'mead', qty: 8 }], gold: 300, buys: ['food'] },
    barks: ['Fresh mead, finest in the valley!', 'Need a bed? Ten gold a night.', 'Mind the mud on your boots.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('heirloom') ? 'My friend! Your room is always free here.' : 'Welcome to the Sleeping Boar! What\'ll it be?',
        options: [
          trade('rolf', 'Show me your food and drink.'),
          { text: (g) => g.quests.done('heirloom') ? 'I\'d like to rest. (Free)' : 'I\'d like to rent a room. (10 gold)', end: true, do: (g) => g.rentRoom() },
          { text: 'You look troubled.', next: 'ring', if: (g) => g.quests.stage('heirloom') === 0 },
          { text: 'I found your ring.', next: 'ringBack', if: (g) => g.inv.count('silver_ring') > 0 && !g.quests.done('heirloom') },
          { text: 'Heard any rumours?', next: 'rumour' },
          bye,
        ],
      },
      ring: {
        text: 'Ah, it shows? Each year I leave my late wife\'s silver ring at the Shrine of the Still Water, by the lake, and fetch it back the next morning. This year the shrine was crawling with skeletons. I ran. The ring\'s still there.',
        options: [{ text: 'I\'ll get it back for you.', end: true, do: (g) => g.quests.start('heirloom') }, bye],
      },
      ringBack: {
        text: 'By the gods... that\'s it! You don\'t know what this means to me. Here - and your room is free, any night you like.',
        options: [{ text: 'Glad I could help.', end: true, do: (g) => { g.inv.remove('silver_ring'); g.quests.complete('heirloom', { gold: 100, xp: 120, items: [['mead', 3]] }); } }],
      },
      rumour: {
        text: (g) => g.pickRumour(),
        options: [{ text: 'Anything else?', next: 'start' }],
      },
    },
  },
  {
    id: 'greta', rig: 'townswoman', name: 'Greta', title: 'Blacksmith', spot: 'greta', wander: 2.5,
    look: { skin: 0xd8a080, hair: 0xa03a1a, hairStyle: 3, beard: false, cloth: 0x5a3a2a, pants: 0x3a2a1a, width: 1.1 },
    weapon: 'iron_warhammer',
    merchant: {
      stock: [
        { id: 'iron_dagger', qty: 2 }, { id: 'iron_sword', qty: 2 }, { id: 'steel_sword', qty: 1 }, { id: 'iron_axe', qty: 1 }, { id: 'steel_axe', qty: 1 },
        { id: 'iron_mace', qty: 1 }, { id: 'steel_greatsword', qty: 1 }, { id: 'iron_warhammer', qty: 1 }, { id: 'hunting_bow', qty: 1 },
        { id: 'iron_arrow', qty: 60 }, { id: 'steel_arrow', qty: 25 }, { id: 'leather_armor', qty: 1 }, { id: 'iron_armor', qty: 1 },
        { id: 'steel_armor', qty: 1 }, { id: 'leather_hood', qty: 1 }, { id: 'iron_helmet', qty: 1 }, { id: 'steel_helmet', qty: 1 },
        { id: 'wooden_shield', qty: 1 }, { id: 'iron_shield', qty: 1 }, { id: 'iron_ingot', qty: 12 }, { id: 'steel_ingot', qty: 6 },
      ], gold: 800, buys: ['weapon', 'armor', 'shield', 'ammo', 'misc'],
    },
    barks: ['Steel sings when it\'s folded right.', 'Hot forge, cold ale. That\'s the life.', 'Don\'t touch the anvil, it bites.'],
    dialogue: {
      start: {
        text: 'Need something sharp? Or something to stop sharp things?',
        options: [
          trade('greta'),
          { text: 'Any advice for a fighter?', next: 'advice' },
          { text: 'Can I use your forge?', next: 'forge' },
          { text: 'Heard any rumours?', next: 'rumour' },
          bye,
        ],
      },
      forge: {
        text: 'Help yourself - the anvil\'s by the fire. Bring iron or steel ingots, I sell both, and hides for grips and straps. Two iron ingots smelt into one steel. And if you ever get your hands on wyvern scales... I\'ve always wanted to forge dragonscale.',
        options: [{ text: 'Thanks.', next: 'start' }],
      },
      advice: {
        text: 'Iron\'s cheap, steel\'s better. Silverleaf - elven work - is lighter and keener still, but you won\'t find it in any shop. Hold your shield up when they swing, and if you time it just as the blow lands, you\'ll knock \'em off balance.',
        options: [{ text: 'Thanks.', next: 'start' }],
      },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    },
  },
  {
    id: 'ilsa', rig: 'townswoman', name: 'Ilsa', title: 'Alchemist', spot: 'ilsa', wander: 2,
    look: { skin: 0xf5e0c8, hair: 0xe0d0a0, hairStyle: 2, beard: false, cloth: 0x3a6a4a, pants: 0x2a3a2a, ears: true, scale: 1.03, width: 0.9 },
    merchant: {
      stock: [
        { id: 'potion_health_minor', qty: 6 }, { id: 'potion_health', qty: 3 }, { id: 'potion_magicka', qty: 4 }, { id: 'potion_stamina', qty: 4 },
        { id: 'potion_regen', qty: 1 }, { id: 'tome_firebolt', qty: 1 }, { id: 'tome_heal', qty: 1 }, { id: 'tome_light', qty: 1 },
        { id: 'tome_frost', qty: 1 }, { id: 'tome_stoneskin', qty: 1 }, { id: 'mage_robe', qty: 1 }, { id: 'oak_staff', qty: 1 },
        { id: 'redbloom', qty: 6 }, { id: 'capcrown', qty: 4 }, { id: 'ectoplasm', qty: 2 },
      ], gold: 600, buys: ['potion', 'book', 'misc', 'food'],
    },
    barks: ['Careful, that one\'s still bubbling.', 'Nightshade, frost salts, troll fat... all useful.', 'Magic is just patience, really.'],
    dialogue: {
      start: {
        text: 'Ah, a customer. Potions, tomes, a little magic for the road?',
        options: [
          trade('ilsa'),
          { text: 'Do you need help with anything?', next: 'brood', if: (g) => g.quests.stage('brood') === 0 },
          { text: 'The Broodmother is dead.', next: 'broodDone', if: (g) => g.quests.stage('brood') === 20 },
          { text: 'What are Vitality Crystals?', next: 'crystals' },
          { text: 'Can you teach me about magic?', next: 'magic' },
          { text: 'Can I use your alchemy table?', next: 'alchemy' },
          bye,
        ],
      },
      brood: {
        text: 'Spider silk is precious, but the spiders of Webwood Thicket, east of the lake, have grown bold. A Broodmother nests there, spawning them faster than anyone can cull them. Kill her, and I\'ll make it worth your while.',
        options: [{ text: 'Consider it done.', end: true, do: (g) => g.quests.start('brood') }, bye],
      },
      broodDone: {
        text: 'Truly? Then the thicket will calm. Here - my finest elixirs, and a talisman I\'ve been saving for someone brave.',
        options: [{ text: 'Thank you.', end: true, do: (g) => g.quests.complete('brood', { gold: 120, xp: 150, items: [['potion_regen', 2], ['amulet_warden', 1]] }) }],
      },
      crystals: {
        text: 'Crystallised life-force, left over from the old wars. They hum with vitality - absorb one and you\'ll find yourself hardier for good. I\'ve heard there are eight hidden across the valley, in dangerous places.',
        options: [{ text: 'I\'ll keep an eye out.', next: 'start', do: (g) => g.quests.start('crystals') }],
      },
      alchemy: {
        text: 'Of course! Redbloom from the meadows mends wounds. Capcrown mushrooms from the forests restore the body and sharpen the mind. Ectoplasm from spirits, grave dust from the walking dead, troll fat... mix them right and wonders happen. The recipes are on my table.',
        options: [{ text: 'Thanks.', next: 'start' }],
      },
      magic: {
        text: 'Read a spell tome and you\'ll learn its spell. Hold R to choose a spell from your wheel and cast it with F. Destruction burns, freezes and shocks; Restoration mends and protects. Magicka returns with rest - or a good robe.',
        options: [{ text: 'Thanks.', next: 'start' }],
      },
    },
  },
  {
    id: 'holt', rig: 'guard', name: 'Holt', title: 'Guard Captain', spot: 'holt', wander: 3, guard: true,
    look: { skin: 0xc68858, hair: 0x2a1a10, hairStyle: 1, beard: true, cloth: 0x2a4a8a, pants: 0x3a3a3a, width: 1.08 },
    weapon: 'steel_sword', shield: 'steel_shield', helmet: 'steel_helmet', body: 'steel_armor',
    barks: ['Stay out of trouble.', 'The western road isn\'t safe. Bandits.', 'Report anything strange to me.'],
    dialogue: {
      start: {
        text: 'Captain Holt, Oakvale Guard. State your business.',
        options: [
          { text: 'Any work for a sword-arm?', next: 'bounty', if: (g) => g.quests.stage('bandits') === 0 },
          { text: 'Varek Redfang is dead.', next: 'bountyDone', if: (g) => g.quests.stage('bandits') === 20 },
          { text: 'Anything else need doing?', next: 'rift', if: (g) => g.quests.done('bandits') && g.quests.stage('rift') === 0 },
          { text: 'The Rift is closed.', next: 'riftDone', if: (g) => g.quests.stage('rift') === 20 },
          { text: 'Heard any rumours?', next: 'rumour' },
          bye,
        ],
      },
      bounty: {
        text: 'Aye. Varek Redfang and his cutthroats hole up at Redfang Hideout, west in the forest. They\'ve robbed every caravan on the road this season. Bring me proof he\'s dead and the bounty\'s yours.',
        options: [{ text: 'I\'ll hunt him down.', end: true, do: (g) => g.quests.start('bandits') }, bye],
      },
      rift: {
        text: 'Aye. My scouts came back singed from the north-east - past Greywatch Tower. A crack in the earth, belching fire, and things crawling out of it. Imps, they said, and something bigger. Find out what\'s holding it open and put an end to it.',
        options: [{ text: 'I\'ll close it.', end: true, do: (g) => g.quests.start('rift') }, bye],
      },
      riftDone: {
        text: 'Malgrath? A demon lord, a day\'s ride from my walls... Gods. You\'ve earned this - our smiths made it from the ember cores the scouts brought back. It wants to burn something.',
        options: [{ text: 'It will.', end: true, do: (g) => g.quests.complete('rift', { gold: 350, xp: 420, items: [['ember_staff', 1]] }) }],
      },
      bountyDone: {
        text: (g) => g.inv.count('bandit_letter') > 0
          ? 'Good work. And this letter... "the Ember"? Show it to Elder Maren. Here\'s your bounty, with a little extra for the intelligence.'
          : 'Good riddance. Here\'s your bounty, as promised.',
        options: [{ text: 'A pleasure.', end: true, do: (g) => g.quests.complete('bandits', { gold: g.inv.count('bandit_letter') > 0 ? 250 : 200, xp: 200, items: [['steel_helmet', 1]] }) }],
      },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    },
  },
  {
    id: 'tilda', rig: 'townswoman', name: 'Tilda', title: 'Farmer', spot: 'tilda', wander: 4,
    look: { skin: 0xf1c9a5, hair: 0xd0b060, hairStyle: 3, beard: false, cloth: 0x8a7a3a, pants: 0x5a4a2a },
    barks: ['The harvest won\'t bring itself in.', 'Those wolves took three sheep last week!', 'Fresh apples, if you need some.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('wolves') === 20 ? 'Have you dealt with those wolves?' : 'Hello there! Watch your step, the soil\'s soft.',
        options: [
          { text: 'You seem worried.', next: 'wolves', if: (g) => g.quests.stage('wolves') === 0 },
          { text: 'The wolves won\'t trouble you again.', next: 'wolvesDone', if: (g) => g.quests.stage('wolves') === 20 },
          bye,
        ],
      },
      wolves: {
        text: 'Wolves! They come down from the woods at night and take our sheep. Jory\'s too scared to watch the fields. If you could thin them out - five should scare the rest off - I\'d pay you what I can.',
        options: [{ text: 'I\'ll take care of it.', end: true, do: (g) => g.quests.start('wolves') }, bye],
      },
      wolvesDone: {
        text: 'Oh, thank you! It\'s not much, but take this - and some of our bread.',
        options: [{ text: 'Thank you.', end: true, do: (g) => g.quests.complete('wolves', { gold: 80, xp: 100, items: [['bread', 2], ['potion_health_minor', 2]] }) }],
      },
    },
  },
  {
    id: 'bram', rig: 'townsman', name: 'Bram', title: 'Hunter', spot: 'bram', wander: 4,
    look: { skin: 0xc68858, hair: 0x5a3a20, hairStyle: 2, beard: true, cloth: 0x4a5a2a, pants: 0x4a3a2a },
    weapon: 'long_bow',
    merchant: { stock: [{ id: 'iron_arrow', qty: 40 }, { id: 'hunting_bow', qty: 1 }, { id: 'venison', qty: 5 }, { id: 'leather_armor', qty: 1 }, { id: 'leather_hood', qty: 1 }], gold: 300, buys: ['misc', 'food', 'ammo'] },
    barks: ['Quiet. You\'ll scare the deer.', 'The mountain wind cuts deep up here.', 'Wolves are getting bolder.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('troll') === 20 ? 'Is that Frostjaw\'s blood on you?' : 'Not many visitors up here. What do you want?',
        options: [
          { text: 'Elder Maren sent me. I need to reach Hollowpeak Barrow.', next: 'barrow', if: (g) => g.quests.stage('ember') === 10 },
          { text: 'Anything dangerous around here?', next: 'troll', if: (g) => g.quests.stage('troll') === 0 },
          { text: 'Frostjaw is dead.', next: 'trollDone', if: (g) => g.quests.stage('troll') === 20 },
          { text: 'Seen anything else up here?', next: 'wyvern', if: (g) => g.quests.stage('skyrend') === 0 },
          { text: 'Skyrend is dead.', next: 'wyvernDone', if: (g) => g.quests.stage('skyrend') === 20 },
          trade('bram', 'I need hunting supplies.'),
          bye,
        ],
      },
      barrow: {
        text: 'Hollowpeak? Follow the road north into the snow. You\'ll see the great stone door in the mountainside. I saw bandits sniffing around there a week ago - none came back out. Take these arrows. You\'ll need them.',
        options: [{ text: 'Thank you, Bram.', end: true, do: (g) => { g.giveItem('iron_arrow', 15); g.quests.set('ember', 20); } }],
      },
      troll: {
        text: 'There\'s a troll in the north-west snowfields. Big brute, white as death. We call him Frostjaw. He\'s killed two hunters this winter. Kill him and I\'ll give you the best bow I\'ve ever owned. Trolls hate fire, mind.',
        options: [{ text: 'I\'ll hunt him.', end: true, do: (g) => g.quests.start('troll') }, bye],
      },
      wyvern: {
        text: 'Seen it? I\'ve hidden from it. A wyvern - Skyrend, the old songs call it - circles the foothills by the barrow road. It dives on anything that moves. You\'ll never catch it with a sword while it flies: shoot it, burn it, and when it lands to fight, that\'s your moment.',
        options: [{ text: 'I\'ll bring it down.', end: true, do: (g) => g.quests.start('skyrend') }, bye],
      },
      wyvernDone: {
        text: 'By the old gods... you did it! Take its scales to Greta - she can work them into armour like nothing you\'ve seen. And take this, for the hunters it won\'t eat.',
        options: [{ text: 'Thanks, Bram.', end: true, do: (g) => g.quests.complete('skyrend', { gold: 300, xp: 350, items: [['steel_arrow', 30], ['potion_health', 2]] }) }],
      },
      trollDone: {
        text: 'Ha! I\'ll drink to that. A promise is a promise - here, take her. Silverleaf, from my elven days.',
        options: [{ text: 'A fine bow.', end: true, do: (g) => g.quests.complete('troll', { gold: 150, xp: 180, items: [['silverleaf_bow', 1]] }) }],
      },
    },
  },
  {
    id: 'odo', rig: 'townsman', name: 'Odo', title: 'Trader', spot: 'merchant', wander: 1.5,
    look: { skin: 0x8d5a34, hair: 0x1a1a1a, hairStyle: 1, beard: true, cloth: 0x7a2a5a, pants: 0x3a2a3a },
    merchant: {
      stock: [{ id: 'apple', qty: 8 }, { id: 'cheese', qty: 4 }, { id: 'potion_health_minor', qty: 4 }, { id: 'potion_stamina', qty: 2 },
        { id: 'iron_arrow', qty: 30 }, { id: 'ring_vigor', qty: 1 }, { id: 'tome_light', qty: 1 }, { id: 'iron_dagger', qty: 1 }, { id: 'wooden_shield', qty: 1 }],
      gold: 700, buys: ['misc', 'jewelry', 'potion', 'food', 'weapon', 'armor', 'shield', 'book', 'ammo'],
    },
    barks: ['Wares from every corner of the realm!', 'Gems, pelts, trinkets - I buy it all.', 'Come, come, have a look!'],
    dialogue: {
      start: {
        text: 'Odo\'s Goods! I buy anything and sell everything. Mostly.',
        options: [trade('odo'), { text: 'Heard any rumours?', next: 'rumour' }, bye],
      },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    },
  },
  // ---- Saltmere
  {
    id: 'fenna', name: 'Fenna', title: 'Fisher', spot: 'fenna', wander: 4, rig: 'townswoman',
    look: { skin: 0xc68858, hair: 0x2a1a10, hairStyle: 3, beard: false, cloth: 0x3a6a8a, pants: 0x3a3a2a },
    barks: ['The lake gives, the goblins take.', 'Mind the nets!', 'Fresh catch every morning.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('goblins') === 20 ? 'Is it true? Is Snagtooth dead?' : 'Welcome to Saltmere. Not much here but fish and stubborn folk.',
        options: [
          { text: 'You look worried.', next: 'gob', if: (g) => g.quests.stage('goblins') === 0 },
          { text: 'Snagtooth is dead.', next: 'gobDone', if: (g) => g.quests.stage('goblins') === 20 },
          bye,
        ],
      },
      gob: {
        text: 'Goblins. A whole warren of them south of here, at Gnarlroot. They raid our racks at night and cut the nets for sport. Their "king", Snagtooth, has grown bold. If he falls, the rest will scatter.',
        options: [{ text: 'I\'ll deal with Snagtooth.', end: true, do: (g) => g.quests.start('goblins') }, bye],
      },
      gobDone: {
        text: 'Ha! The whole village will feast tonight. Here - silver from the last good season, and the best fish you\'ll ever eat.',
        options: [{ text: 'Thank you.', end: true, do: (g) => g.quests.complete('goblins', { gold: 220, xp: 240, items: [['grilled_fish', 5]] }) }],
      },
    },
  },
  {
    id: 'aldric', name: 'Brother Aldric', title: 'Priest of the Tide', spot: 'aldric', wander: 3, rig: 'elder',
    look: { skin: 0xe0ac80, hair: 0xd8d8d8, hairStyle: 0, beard: true, cloth: 0x2a5a6a, pants: 0x2a3a3a },
    barks: ['May the tide carry you home.', 'The drowned do not rest easily.', 'Light a candle for the lost.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('shores') === 20 ? 'I felt it - the shrines are clean. You have done holy work.' : 'Peace, traveller. The chapel is open to all who seek it.',
        options: [
          { text: 'Is something troubling the chapel?', next: 'shores', if: (g) => g.quests.stage('shores') === 0 },
          { text: 'The wayshrines are reconsecrated.', next: 'shoresDone', if: (g) => g.quests.stage('shores') === 20 },
          { text: 'Tell me about the drowned dead.', next: 'drowned' },
          bye,
        ],
      },
      shores: {
        text: 'Three wayshrines ring the lake - west, north-east and south. Someone has defiled them, and now the drowned gather there, restless and angry. Drive them off, then kneel and pray at each shrine. The Tide will do the rest.',
        options: [{ text: 'I will cleanse them.', end: true, do: (g) => g.quests.start('shores') }, bye],
      },
      shoresDone: {
        text: 'Take this light, and this pendant. The light burns the dead; the pendant reminds the Tide whom to protect.',
        options: [{ text: 'Thank you, Brother.', end: true, do: (g) => g.quests.complete('shores', { gold: 120, xp: 260, items: [['tome_holylight', 1], ['tidecaller_amulet', 1]] }) }],
      },
      drowned: {
        text: 'Those the lake keeps do not always stay kept. Vessa\'s work, some say. Fire and holy light serve best against them.',
        options: [{ text: 'Thank you.', next: 'start' }],
      },
    },
  },
  {
    id: 'oswin', name: 'Oswin', title: 'Trader', spot: 'oswin', wander: 2, rig: 'townsman',
    look: { skin: 0xf1c9a5, hair: 0x9a6a30, hairStyle: 1, beard: true, cloth: 0x6a4a2a, pants: 0x3a2a1a },
    merchant: { stock: [{ id: 'raw_fish', qty: 8 }, { id: 'grilled_fish', qty: 4 }, { id: 'bread', qty: 4 }, { id: 'iron_ore', qty: 6 }, { id: 'potion_health_minor', qty: 3 },
      { id: 'silver_band', qty: 1 }, { id: 'iron_arrow', qty: 30 }, { id: 'redbloom', qty: 4 }], gold: 500, buys: ['misc', 'food', 'jewelry', 'potion', 'ammo', 'weapon'] },
    barks: ['Ore, fish, trinkets - Oswin has it all!', 'The bell\'s been cracked since spring.', 'Business is slow with goblins about.'],
    dialogue: {
      start: {
        text: 'Oswin\'s Wares! What can I do for you?',
        options: [
          trade('oswin'),
          { text: 'Any work?', next: 'silver', if: (g) => g.quests.stage('silver') === 0 },
          { text: 'I have the silver ingots.', next: 'silverDone', if: (g) => g.quests.stage('silver') === 10 && g.inv.count('silver_ingot') >= 3 },
          bye,
        ],
      },
      silver: {
        text: 'Our chapel bell cracked in the spring frost. Three silver ingots would mend it. There\'s silver in the old Ironhold Mine, west past the Warden Stones - mine the ore and smelt it at a forge, two ore to an ingot.',
        options: [{ text: 'I\'ll bring the silver.', end: true, do: (g) => g.quests.start('silver') }, bye],
      },
      silverDone: {
        text: 'Wonderful! Brother Aldric will weep with joy. Here, take this - I had it made for a buyer who never came.',
        options: [{ text: 'Glad to help.', end: true, do: (g) => { g.inv.remove('silver_ingot', 3); g.quests.complete('silver', { gold: 260, xp: 180, items: [['silver_amulet', 1]] }); } }],
      },
    },
  },
  ...[0, 1].map((i): NPCDef => ({
    id: `saltguard${i}`, name: 'Saltmere Watch', spot: `saltguard${i}`, wander: 2, guard: true, rig: 'guard',
    look: { skin: [0xc68858, 0xe0ac80][i], hair: 0x2a1a10, hairStyle: 1, beard: i === 0, cloth: 0x2a5a6a, pants: 0x3a3a3a },
    weapon: 'iron_sword', shield: 'iron_shield', helmet: 'iron_helmet', body: 'leather_armor',
    barks: ['Goblins about. Keep your eyes open.', 'Quiet on the water tonight.'],
  })),
  ...([['nell', 'Nell', 0x6a4a3a], ['bryn', 'Bryn', 0x3a5a4a]] as [string, string, number][]).map(([id, name, cloth], i): NPCDef => ({
    id, name, spot: `saltfolk${i}`, wander: 14, rig: i ? 'villager' : 'townswoman', look: { cloth, skin: 0xe0ac80, hair: 0x5a3a20, hairStyle: 2, beard: false, pants: 0x3a3a2a },
    barks: ['The fish are biting today.', 'Have you seen the chapel? Aldric keeps it lovely.', 'Goblins took my best net!'],
  })),
  // ---- guards & villagers
  ...[0, 1, 2, 3, 4].map((i): NPCDef => ({
    id: `guard${i}`, name: 'Oakvale Guard', rig: 'guard', spot: `guard${i}`, wander: 1.5, guard: true,
    look: { skin: [0xe0ac80, 0xc68858, 0xf1c9a5, 0x8d5a34, 0xd8a080][i], hair: 0x3a2a1a, hairStyle: 1, beard: i % 2 === 0, cloth: 0x2a4a8a, pants: 0x3a3a3a },
    weapon: i % 2 ? 'iron_axe' : 'iron_sword', shield: 'steel_shield', helmet: 'iron_helmet', body: 'iron_armor',
    barks: ['Keep your weapons sheathed in town.', 'Quiet night. Too quiet.', 'Watch yourself on the roads.', 'Heard the dead walk near Hollowpeak.', 'Move along, citizen.'],
  })),
  ...([
    ['edwin', 'Edwin', 0x5a6a3a, 0xf1c9a5, 0x9a6a30, 1, true],
    ['mira', 'Mira', 0x8a3a3a, 0xe0ac80, 0x2a1a10, 2, false],
    ['tobin', 'Tobin', 0x3a5a7a, 0xc68858, 0x5a3a20, 4, false],
    ['hilde', 'Hilde', 0x6a4a7a, 0xffdcc0, 0xd8d8d8, 3, false],
  ] as [string, string, number, number, number, number, boolean][]).map(([id, name, cloth, skin, hair, hs, beard]): NPCDef => ({
    id, name, spot: 'villageCenter', wander: 45, rig: ['townsman', 'townswoman', 'villager', 'townswoman'][['edwin', 'mira', 'tobin', 'hilde'].indexOf(id)], look: { cloth, skin, hair, hairStyle: hs, beard, pants: 0x4a3a2a },
    barks: ['Lovely weather, isn\'t it?', 'Have you tried Rolf\'s mead?', 'My cousin swears she saw a ghost by the lake.', 'Greta made my father\'s plough. Still works!', 'Mind the guards, they\'re touchy lately.'],
  })),
  {
    id: 'jory', rig: 'villager', name: 'Jory', title: 'Farmhand', spot: 'jory', wander: 8,
    look: { skin: 0xe0ac80, hair: 0xd0b060, hairStyle: 1, beard: false, cloth: 0x7a6a4a, pants: 0x4a3a2a, scale: 0.95 },
    barks: ['I-I\'m not scared of wolves. Not really.', 'Tilda works us hard.', 'The windmill squeaks at night.'],
  },
];

export const RUMOURS = [
  'They say there\'s a Vitality Crystal at the top of Greywatch Tower, east of here. Bandits too, mind.',
  'Old Sunken Keep in the south-west is haunted. I wouldn\'t go there at night.',
  'Hunters say Frostjaw the troll can heal his wounds - unless you burn him.',
  'Some folk swear by the Warden Stones. Pick one blessing and stick with it.',
  'There\'s a little rocky islet in the lake. Something glitters on it.',
  'Bandits have been seen at the old crossroads. Travel in daylight.',
  'Varek Redfang keeps his loot in a red tent at the heart of his camp.',
  'If you sneak up on an unaware foe, you can strike them for triple damage. Or so the hunters say.',
  'Time your block just as the blow lands, and you\'ll stagger your enemy. Greta swears by it.',
  'The notice board in the square always has work for a sword-arm. Bounties pay well.',
  'Hunters swear there\'s a wyvern over the northern peaks. I thought those were just stories.',
  'Old Ilsa can brew anything if you bring her the right herbs. Or use her table yourself.',
  'There\'s a fishing hamlet on the east shore of the lake, Saltmere. Good folk, but goblin trouble.',
  'Ironhold Mine closed years ago, but the veins are still rich, they say. Iron and silver both.',
  'Smoke rises from the hills north-east of Greywatch. Something burns there that shouldn\'t.',
  'Nobody goes near the Sunken Keep anymore. Folk say there\'s a stair under it that goes down forever.',
];
