import type { Game } from '../game/Game';
import { CHART_GOAL, LEGENDS, legendCount } from './quests';
import { randomGear } from '../game/Loot';
import { BOUTS } from '../game/Arena';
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
const FEAST_FISH = ['lake_trout', 'pike', 'salmon', 'eel'];
const trade = (id: string, label = 'Let me see your wares.'): DOption => ({ text: label, end: true, do: (g) => g.ui.openTrade(id) });

export const NPCS: NPCDef[] = [
  {
    id: 'maren', rig: 'elder', name: 'Maren', title: 'Village Elder', spot: 'maren', wander: 3,
    look: { skin: 0xe8c0a0, hair: 0xd8d8d8, hairStyle: 2, cloth: 0x2a4a8a, pants: 0x2a3a5a, beard: false },
    barks: ['The stones remember what men forget.', 'Walk in the light, child.', 'Oakvale has stood for three hundred winters.'],
    dialogue: {
      legend1: {
        text: 'Her papers, yes. Most were madness. But one name appears again and again: Aurelian. In the old tales he was the first of the Sun Knights, the hero of the Golden Legend. Vessa believed he still sleeps beneath Thornwall Keep, and she meant to wake him as her Pale King.',
        options: [{ text: 'Vessa is dead. Surely that ends it?', next: 'legend2' }],
      },
      legend2: {
        text: 'I wish it did. Travellers speak of pale knights riding the western roads at night. Something has already begun. Go west, to Highcrest. Their archivist, Edda, knows the Golden Legend better than anyone alive.',
        options: [{ text: 'I will go to Highcrest.', end: true, do: (g) => g.quests.start('legend') }, bye],
      },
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
          { text: 'Did Vessa leave anything behind?', next: 'legend1', if: (g) => g.quests.done('vessa') && g.quests.stage('legend') === 0 },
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
      rats: {
        text: 'Rats! Big as dogs! They come up from the old tunnels under the hills and they eat my cheese. Wheels of it! The barrows are full of them, folk say. A gold piece a tail, and I\'ll throw in supper.',
        options: [{ text: 'I\'ll hunt some rats.', end: true, do: (g) => g.quests.start('cellar') }, bye],
      },
      ratsDone: {
        text: 'Ten! You\'re a hero of the cheese. Here, your bounty, and a proper supper.',
        options: [{ text: 'Thanks, Rolf.', end: true, do: (g) => g.quests.complete('cellar', { gold: 60, xp: 120, items: [['cheese', 3], ['apple_pie', 2], ['mead', 2]] }) }],
      },
      start: {
        text: (g) => g.quests.done('heirloom') ? 'My friend! Your room is always free here.' : 'Welcome to the Sleeping Boar! What\'ll it be?',
        options: [
          trade('rolf', 'Show me your food and drink.'),
          { text: (g) => g.quests.done('heirloom') ? 'I\'d like to rest. (Free)' : 'I\'d like to rent a room. (10 gold)', end: true, do: (g) => g.rentRoom() },
          { text: 'You look troubled.', next: 'ring', if: (g) => g.quests.stage('heirloom') === 0 },
          { text: 'I found your ring.', next: 'ringBack', if: (g) => g.inv.count('silver_ring') > 0 && !g.quests.done('heirloom') },
          { text: 'Heard any rumours?', next: 'rumour' },
          { text: 'Fancy a game of knucklebones?', next: 'dice' },
          { text: 'Something gnawing at you?', next: 'rats', if: (g) => g.quests.stage('cellar') === 0 },
          { text: 'Your rats are dealt with.', next: 'ratsDone', if: (g) => g.quests.stage('cellar') === 20 },
          bye,
        ],
      },
      dice: {
        text: 'Ha! Always. Two bones each, highest total wins. Roll doubles and win, and I pay you triple. Double sixes, and they say the gods themselves take notice. What\'s your stake?',
        options: [
          ...[10, 50, 100, 250].map((bet): DOption => ({ text: `Bet ${bet} gold.`, if: (g) => g.inv.gold >= bet, next: 'diceResult', do: (g) => { g.flags.diceBet = bet; g.playDice(bet); } })),
          { text: 'Maybe later.', next: 'start' },
        ],
      },
      diceResult: {
        text: (g) => String(g.flags.diceMsg ?? ''),
        options: [
          { text: (g) => `Again. (${g.flags.diceBet} gold)`, if: (g) => g.inv.gold >= Number(g.flags.diceBet ?? 0), next: 'diceResult', do: (g) => g.playDice(Number(g.flags.diceBet)) },
          { text: 'Change my stake.', next: 'dice' },
          { text: 'That\'s enough for me.', next: 'start' },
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
      hammer: {
        text: 'A GOBLIN. In MY forge. Nibs the Quick, he calls himself, quick enough to grab my master\'s hammer and run. That hammer made every blade I ever sold. The guards say he\'s holed up in the Sunken Keep Ruins, south-west.',
        options: [{ text: 'I\'ll get it back.', end: true, do: (g) => g.quests.start('hammer') }, bye],
      },
      hammerDone: {
        text: 'Oh, look at you. Not a scratch on her. Give me an hour at the anvil. Here, I made this with the first heat.',
        options: [{ text: 'Fine work, Greta.', end: true, do: (g) => { g.inv.remove('greta_hammer', 1); g.quests.complete('hammer', { gold: 100, xp: 300, items: [[randomGear(g.stats.level + 2, 2, 'rare'), 1], ['steel_ingot', 3]] }); } }],
      },
      parcel: {
        text: 'Highcrest steel! Pell finally came through. Here, for your trouble, and keep a few ingots. You\'ve earned them.',
        options: [{ text: 'Thanks, Greta.', end: true, do: (g) => { g.inv.remove('sealed_parcel', 1); g.quests.complete('courier', { gold: 120, xp: 120, items: [['steel_ingot', 4]] }); } }],
      },
      start: {
        text: 'Need something sharp? Or something to stop sharp things?',
        options: [
          trade('greta'),
          { text: 'A parcel for you, from Pell of Highcrest.', next: 'parcel', if: (g) => g.quests.stage('courier') === 10 && g.inv.count('sealed_parcel') > 0 },
          { text: 'Any advice for a fighter?', next: 'advice' },
          { text: 'Can I use your forge?', next: 'forge' },
          { text: 'Heard any rumours?', next: 'rumour' },
          { text: 'You look furious.', next: 'hammer', if: (g) => g.quests.stage('hammer') === 0 },
          { text: 'I have your hammer.', next: 'hammerDone', if: (g) => g.quests.stage('hammer') === 20 && g.inv.count('greta_hammer') > 0 },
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
      hydra: {
        text: 'My gatherers won\'t go near Mirefen any more. They say something lives in the drowned hollow past the witch\'s hut, with more heads than they could count. Cut one off and two grow back, unless the stump is burned. Take fire if you go. A lot of fire.',
        options: [{ text: 'I\'ll bring a torch.', end: true, do: (g) => g.quests.start('hydra') }, bye],
      },
      hydraDone: {
        text: 'Dead? Truly? Then the bog-myrtle and marsh-mallow are ours again. Take these, and come to me first whenever you need a remedy.',
        options: [{ text: 'Glad to help.', end: true, do: (g) => g.quests.complete('hydra', { gold: 320, xp: 450, items: [['potion_health_grand', 2], ['potion_regen', 2]] }) }],
      },
      herbs: {
        text: 'Run off my feet! There\'s a fever going round the village and I\'m out of herbs. Eight redbloom from the meadows and four capcrown mushrooms from the forests would make enough remedy for everyone.',
        options: [{ text: 'I\'ll gather them.', end: true, do: (g) => g.quests.start('herbs') }, bye],
      },
      herbsDone: {
        text: 'Perfect, and fresh too. Here, a little of what I\'ll brew from them, and a few tricks of the trade.',
        options: [{ text: 'Glad to help.', end: true, do: (g) => { g.inv.remove('redbloom', 8); g.inv.remove('capcrown', 4); g.stats.useSkill('restoration', 25); g.quests.complete('herbs', { gold: 90, xp: 150, items: [['potion_health', 3], ['potion_regen', 1]] }); } }],
      },
      start: {
        text: 'Ah, a customer. Potions, tomes, a little magic for the road?',
        options: [
          trade('ilsa'),
          { text: 'Do you need help with anything?', next: 'brood', if: (g) => g.quests.stage('brood') === 0 },
          { text: 'The Broodmother is dead.', next: 'broodDone', if: (g) => g.quests.stage('brood') === 20 },
          { text: 'You look busy.', next: 'herbs', if: (g) => g.quests.stage('herbs') === 0 },
          { text: 'I have the herbs for your remedy.', next: 'herbsDone', if: (g) => g.quests.stage('herbs') === 10 && g.inv.count('redbloom') >= 8 && g.inv.count('capcrown') >= 4 },
          { text: 'What are Vitality Crystals?', next: 'crystals' },
          { text: 'Can you teach me about magic?', next: 'magic' },
          { text: 'Can I use your alchemy table?', next: 'alchemy' },
          { text: 'Any trouble lately?', next: 'hydra', if: (g) => g.quests.stage('hydra') === 0 && g.stats.level >= 5 },
          { text: 'The hydra is dead.', next: 'hydraDone', if: (g) => g.quests.stage('hydra') === 20 },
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
      orders: {
        text: 'As it happens. These orders must reach Captain Torvald in Frostholm, far to the north. Sealed, and they stay sealed. My last two runners didn\'t make it past the passes. Bring me his reply.',
        options: [{ text: 'I\'ll carry them.', end: true, do: (g) => { g.inv.add('holt_orders', 1); g.quests.start('orders'); } }, bye],
      },
      ordersDone: {
        text: 'Frostholm will send men if the dead rise again, and so will we for them. That\'s worth more than you know. Here\'s your pay, and the guard\'s thanks.',
        options: [{ text: 'Glad to help.', end: true, do: (g) => { g.inv.remove('torvald_reply', 1); g.quests.complete('orders', { gold: 300, xp: 400, items: [['potion_health', 2]] }); } }],
      },
      start: {
        text: 'Captain Holt, Oakvale Guard. State your business.',
        options: [
          { text: 'Any work for a sword-arm?', next: 'bounty', if: (g) => g.quests.stage('bandits') === 0 },
          { text: 'Varek Redfang is dead.', next: 'bountyDone', if: (g) => g.quests.stage('bandits') === 20 },
          { text: 'Anything else need doing?', next: 'rift', if: (g) => g.quests.done('bandits') && g.quests.stage('rift') === 0 },
          { text: 'The Rift is closed.', next: 'riftDone', if: (g) => g.quests.stage('rift') === 20 },
          { text: 'Heard any rumours?', next: 'rumour' },
          { text: 'Need a runner?', next: 'orders', if: (g) => g.quests.done('bandits') && g.quests.stage('orders') === 0 },
          { text: 'Torvald sends his answer.', next: 'ordersDone', if: (g) => g.quests.stage('orders') === 20 && g.inv.count('torvald_reply') > 0 },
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
      wenn: {
        text: 'My old hunting partner, Wenn. He went up into the Frostpeaks after a white stag, a month ago. Said he\'d camp past the ridge, south-west of the Barrow. He never came back. I can\'t leave the lodge, but you could look.',
        options: [{ text: 'I\'ll find him.', end: true, do: (g) => g.quests.start('lostHunter') }, bye],
      },
      wennDone: {
        text: '...Wolves. Of course it was wolves. And the fool still went after that stag. Thank you for bringing him home, in a way. Take his arrows, and this. He\'d want them used.',
        options: [{ text: 'I\'m sorry, Bram.', end: true, do: (g) => { g.inv.remove('wenn_journal', 1); g.quests.complete('lostHunter', { gold: 150, xp: 220, items: [['highcrest_bow', 1], ['steel_arrow', 30]] }); } }],
      },
      start: {
        text: (g) => g.quests.stage('troll') === 20 ? 'Is that Frostjaw\'s blood on you?' : 'Not many visitors up here. What do you want?',
        options: [
          { text: 'Elder Maren sent me. I need to reach Hollowpeak Barrow.', next: 'barrow', if: (g) => g.quests.stage('ember') === 10 },
          { text: 'Anything dangerous around here?', next: 'troll', if: (g) => g.quests.stage('troll') === 0 },
          { text: 'Frostjaw is dead.', next: 'trollDone', if: (g) => g.quests.stage('troll') === 20 },
          { text: 'Seen anything else up here?', next: 'wyvern', if: (g) => g.quests.stage('skyrend') === 0 },
          { text: 'Skyrend is dead.', next: 'wyvernDone', if: (g) => g.quests.stage('skyrend') === 20 },
          { text: 'You seem troubled.', next: 'wenn', if: (g) => g.quests.done('troll') && g.quests.stage('lostHunter') === 0 },
          { text: 'I found Wenn\'s camp. And this journal.', next: 'wennDone', if: (g) => g.quests.stage('lostHunter') === 20 },
          { text: 'Any bigger game out there?', next: 'legends', if: (g) => g.quests.done('troll') && g.quests.stage('legends') === 0 },
          { text: 'The five legends are dead.', next: 'legendsDone', if: (g) => g.quests.stage('legends') === 20 },
          trade('bram', 'I need hunting supplies.'),
          bye,
        ],
      },
      legends: {
        text: 'Bigger? ...Sit down. My father kept this ledger. Five beasts, the kind hunters only talk about after the third mead. A storm drake over the western peaks. A giant made of bones in the south-east fields. Gorm Ironbelly, the ogre-chief, in the eastern hills. A black hound that hunts west of Highcrest, only by moonlight. And a weeping ghost in a chapel in the far south. He never caught one. Bring down all five and his bow is yours.',
        options: [{ text: 'Give me the ledger.', end: true, do: (g) => { g.giveItem('hunters_ledger', 1); g.quests.start('legends'); if (legendCount(g) >= LEGENDS.length) g.quests.set('legends', 20); } }, bye],
      },
      legendsDone: {
        text: 'All five. All five! My father would have... well. He\'d have wanted this bow in the hands of the one who did it. Take it. And tell me everything. Twice.',
        options: [{ text: 'It was a long hunt, Bram.', end: true, do: (g) => { g.inv.remove('hunters_ledger', 1); g.quests.complete('legends', { gold: 800, xp: 1500, items: [['huntmaster_bow', 1], ['steel_arrow', 40]] }); } }],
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
      chart: {
        text: `Not yet! I want to. Real maps, not this "here be wolves" nonsense. But I need someone who has actually been places. See ${CHART_GOAL} of them, come back, and tell me what you saw.`,
        options: [{ text: 'I\'ll see the world for you.', end: true, do: (g) => { g.quests.start('charting'); if (g.discovered.size >= CHART_GOAL) g.quests.set('charting', 20); } }, bye],
      },
      chartDone: {
        text: 'Wonderful, wonderful. Hold still while I copy all of this. ... There. Your share, and a few of the treasure maps that came with the lot.',
        options: [{ text: 'Sell them well.', end: true, do: (g) => g.quests.complete('charting', { gold: 350, xp: 300, items: [['treasure_map', 2]] }) }],
      },
      start: {
        text: 'Odo\'s Goods! I buy anything and sell everything. Mostly.',
        options: [
          trade('odo'),
          { text: 'Business looks slow.', next: 'smug', if: (g) => g.quests.stage('smugglers') === 0 },
          { text: 'Black Tam is dead. Here is your ledger.', next: 'smugDone', if: (g) => g.quests.stage('smugglers') === 20 },
          { text: 'Heard any rumours?', next: 'rumour' },
          { text: 'You sell maps?', next: 'chart', if: (g) => g.quests.stage('charting') === 0 },
          { text: 'I have charted the realm.', next: 'chartDone', if: (g) => g.quests.stage('charting') === 20 },
          bye,
        ],
      },
      smug: {
        text: 'Slow? It\'s stopped! Three wagons gone on the south road this season. Black Tam and his smugglers hole up at Blackwater Den, south-west past the old keep. They took my ledger too, and every debt I\'m owed is in it.',
        options: [{ text: 'I\'ll get your ledger back.', end: true, do: (g) => g.quests.start('smugglers') }, bye],
      },
      smugDone: {
        text: 'My ledger! Oh, you beautiful soul. Here, take your pick of these. And a share of what I can now collect.',
        options: [{ text: 'A pleasure doing business.', end: true, do: (g) => { g.inv.remove('odo_ledger', g.inv.count('odo_ledger')); g.quests.complete('smugglers', { gold: 300, xp: 260, items: [['ring_warding', 1], ['potion_health', 2]] }); } }],
      },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    },
  },
  // ---- Saltmere
  {
    id: 'fenna', name: 'Fenna', title: 'Fisher', spot: 'fenna', wander: 4, rig: 'townswoman',
    look: { skin: 0xc68858, hair: 0x2a1a10, hairStyle: 3, beard: false, cloth: 0x3a6a8a, pants: 0x3a3a2a },
    merchant: { stock: [{ id: 'fishing_rod', qty: 3 }, { id: 'raw_fish', qty: 6 }, { id: 'grilled_fish', qty: 3 }], gold: 250, buys: ['food', 'misc'] },
    barks: ['The lake gives, the goblins take.', 'Mind the nets!', 'Fresh catch every morning.'],
    dialogue: {
      whiskers: {
        text: 'Big? Ha! Old Whiskers. A catfish as long as my boat. My grandmother hooked him once, and my mother, and me. He broke all three lines. He lives under our south pier and feeds at night. Get yourself a rod and try your luck.',
        options: [{ text: 'I\'ll catch him.', end: true, do: (g) => g.quests.start('whiskers') }, bye],
      },
      whiskersDone: {
        text: 'By the tides... that\'s him. That\'s really him! Three generations of Saltmere women just got their revenge. Take my ring, angler. You\'ve earned it.',
        options: [{ text: 'He put up a fight.', end: true, do: (g) => { g.inv.remove('old_whiskers', 1); g.quests.complete('whiskers', { gold: 200, xp: 300, items: [['ring_angler', 1], ['fish_stew', 3]] }); } }],
      },
      start: {
        text: (g) => g.quests.stage('goblins') === 20 ? 'Is it true? Is Snagtooth dead?' : 'Welcome to Saltmere. Not much here but fish and stubborn folk.',
        options: [
          { text: 'You look worried.', next: 'gob', if: (g) => g.quests.stage('goblins') === 0 },
          { text: 'Snagtooth is dead.', next: 'gobDone', if: (g) => g.quests.stage('goblins') === 20 },
          { text: 'Anything else troubling Saltmere?', next: 'giant', if: (g) => g.quests.done('goblins') && g.quests.stage('giant') === 0 },
          { text: 'Old Grumbold won\'t take any more cattle.', next: 'giantDone', if: (g) => g.quests.stage('giant') === 20 },
          trade('fenna', 'Can I buy a rod?'),
          { text: 'Any big fish in this lake?', next: 'whiskers', if: (g) => g.quests.stage('whiskers') === 0 },
          { text: 'Meet Old Whiskers.', next: 'whiskersDone', if: (g) => g.quests.stage('whiskers') === 20 && g.inv.count('old_whiskers') > 0 },
          bye,
        ],
      },
      gob: {
        text: 'Goblins. A whole warren of them south of here, at Gnarlroot. They raid our racks at night and cut the nets for sport. Their "king", Snagtooth, has grown bold. If he falls, the rest will scatter.',
        options: [{ text: 'I\'ll deal with Snagtooth.', end: true, do: (g) => g.quests.start('goblins') }, bye],
      },
      giant: {
        text: 'A giant. Old Grumbold, folk call him. He camps east of the village and every week he takes a cow as his "toll". We\'re down to six. One more winter of this and Saltmere starves.',
        options: [{ text: 'I\'ll pay Grumbold a visit.', end: true, do: (g) => g.quests.start('giant') }, bye],
      },
      giantDone: {
        text: 'You killed a GIANT? I\'ll be telling this one to my grandchildren. Here, the hearthstone from my mother\'s house. It\'s kept us warm for fifty years.',
        options: [{ text: 'Thank you, Fenna.', end: true, do: (g) => g.quests.complete('giant', { gold: 350, xp: 520, items: [['amulet_hearth', 1]] }) }],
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
      feast: {
        text: 'The harvest feast is coming, and I promised the village a fish of every kind in the lake. A lake trout, a pike, a salmon and an eel. Eels only come out at night, mind. Bring me one of each and I\'ll pay handsomely.',
        options: [{ text: 'One of each. Got it.', end: true, do: (g) => g.quests.start('fishfeast') }, bye],
      },
      feastDone: {
        text: 'Trout, pike, salmon, eel... perfect! The feast is saved. Here, and come by on feast night.',
        options: [{ text: 'Enjoy the feast.', end: true, do: (g) => { FEAST_FISH.forEach((f) => g.inv.remove(f, 1)); g.quests.complete('fishfeast', { gold: 180, xp: 220, items: [['fish_stew', 2], ['frost_mead', 2]] }); } }],
      },
      start: {
        text: 'Oswin\'s Wares! What can I do for you?',
        options: [
          trade('oswin'),
          { text: 'Any work?', next: 'silver', if: (g) => g.quests.stage('silver') === 0 },
          { text: 'I have the silver ingots.', next: 'silverDone', if: (g) => g.quests.stage('silver') === 10 && g.inv.count('silver_ingot') >= 3 },
          { text: 'Need anything?', next: 'feast', if: (g) => g.quests.stage('fishfeast') === 0 },
          { text: 'I have the fish for your feast.', next: 'feastDone', if: (g) => g.quests.stage('fishfeast') >= 10 && !g.quests.done('fishfeast') && FEAST_FISH.every((f) => g.inv.count(f) > 0) },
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
  // ---- Highcrest
  {
    id: 'ysolde', rig: 'elder', name: 'Lady Ysolde', title: 'Lady of Highcrest', spot: 'ysolde', wander: 2,
    look: { skin: 0xf1c9a5, hair: 0x8a6a30, hairStyle: 2, beard: false, cloth: 0x6a1a2a, pants: 0x3a1a20 },
    barks: ['Highcrest has never fallen. It will not fall now.', 'Speak plainly. I have little time.', 'The Sun Knights built these walls.'],
    dialogue: {
      undyingDone: {
        text: 'The lich of Duskspire... the one our grandmothers frightened us with. And you climbed his tower and threw him down. Twice, Edda tells me. Kneel. This is the Amulet of the Dawn. It has been given four times in Highcrest\'s history. You are the fifth.',
        options: [{ text: 'I am honoured, my lady.', end: true, do: (g) => { g.inv.remove('dawn_lantern', g.inv.count('dawn_lantern')); g.quests.complete('undying', { gold: 900, xp: 2000, items: [['amulet_dawn', 1], ['potion_regen', 3]] }); g.flags.undyingEnded = true; } }],
      },
      heretics: {
        text: 'Too much. False priests walk with the bandit gangs, healing their wounds and blessing their raids in the Sun\'s name. While they live, the gangs fight twice as hard. Find three and end them.',
        options: [{ text: 'It will be done.', end: true, do: (g) => g.quests.start('heretics') }, bye],
      },
      hereticsDone: {
        text: 'Then the gangs will bleed like other men. Highcrest owes you again. Take this from the keep\'s armoury.',
        options: [{ text: 'My lady.', end: true, do: (g) => g.quests.complete('heretics', { gold: 280, xp: 420, items: [[randomGear(g.stats.level + 2, 2, 'rare'), 1]] }) }],
      },
      start: {
        text: (g) => g.quests.stage('legend') === 60 ? 'They tell me Thornwall is silent. Is it true? Is Aurelian at rest?'
          : g.quests.done('legend') ? 'Welcome back, champion of Highcrest.' : 'You stand before the Lady of Highcrest. State your business.',
        options: [
          { text: 'Aurelian is at rest. The Pale King is no more.', next: 'legendDone', if: (g) => g.quests.stage('legend') === 60 },
          { text: 'Malthas the Undying is destroyed.', next: 'undyingDone', if: (g) => g.quests.stage('undying') === 60 },
          { text: 'Is Highcrest in danger?', next: 'orcs', if: (g) => g.quests.stage('orcs') === 0 },
          { text: 'Ugrak Gorebrand is dead.', next: 'orcsDone', if: (g) => g.quests.stage('orcs') === 20 },
          { text: 'Tell me about Highcrest.', next: 'town' },
          { text: 'What do you know of the hedge-priests?', next: 'heretics', if: (g) => g.quests.stage('heretics') === 0 },
          { text: 'The hedge-priests are silenced.', next: 'hereticsDone', if: (g) => g.quests.stage('heretics') === 20 },
          bye,
        ],
      },
      town: {
        text: 'Highcrest was raised by the Sun Knights four hundred years ago, as a fortress against the north. The knights are long gone, but their walls remain, and so do we.',
        options: [{ text: 'I see.', next: 'start' }],
      },
      orcs: {
        text: 'From every side. The Gorebrand orcs have come down from the north-west mountains and are burning our outlying farms. Their warlord, Ugrak, camps beyond the old Ironhold Mine. Kill him and the clan will scatter.',
        options: [{ text: 'Ugrak will fall.', end: true, do: (g) => g.quests.start('orcs') }, bye],
      },
      orcsDone: {
        text: 'Then my farmers can sleep. Highcrest pays its debts. Take this armour from my own armoury, and the gold besides.',
        options: [{ text: 'Thank you, my lady.', end: true, do: (g) => g.quests.complete('orcs', { gold: 400, xp: 450, items: [['highcrest_armor', 1]] }) }],
      },
      legendDone: {
        text: 'Then the oldest debt of this city is paid. Edda will write your name into the Golden Legend beside Aurelian\'s own. Take Goldenbrand. It was forged from the Sunstone while you fought, and it belongs to the hero of the tale. And wear this sigil, so all of Highcrest knows you.',
        options: [{ text: 'I am honoured.', end: true, do: (g) => { g.quests.complete('legend', { gold: 600, xp: 1200, items: [['goldenbrand', 1], ['golden_sigil', 1]] }); g.flags.goldenLegend = true; } }],
      },
    },
  },
  {
    id: 'edda', rig: 'townswoman', name: 'Edda', title: 'Archivist', spot: 'edda', wander: 2,
    look: { skin: 0xe0ac80, hair: 0xd8d8d8, hairStyle: 3, beard: false, cloth: 0x3a4a6a, pants: 0x2a2a3a },
    barks: ['Every story is true, somewhere.', 'Mind the dust. It\'s older than you are.', 'The Legend has more pages than anyone has read.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('legend') === 10 ? 'Maren sent you? Then it is happening. Sit. You\'ll want to hear this.' : 'The archive of Highcrest. Mind the dust, and do not touch the scrolls.',
        options: [
          { text: 'Tell me about Aurelian and the Pale King.', next: 'legend1', if: (g) => g.quests.stage('legend') === 10 },
          { text: 'I have the Sunstone.', next: 'stone', if: (g) => g.quests.stage('legend') === 30 && g.inv.count('sunstone') > 0 },
          { text: 'You look troubled, Edda.', next: 'undying1', if: (g) => g.quests.done('legend') && g.quests.stage('undying') === 0 },
          { text: 'The three wardens are destroyed. Here are their sigils.', next: 'undyingSigils', if: (g) => g.quests.stage('undying') === 30 },
          { text: 'What is the Golden Legend?', next: 'pages', if: (g) => g.quests.stage('pages') === 0 },
          { text: 'I found some pages of the Legend.', next: 'pagesSome', if: (g) => g.quests.stage('pages') === 10 && g.inv.count('legend_page') > 0 },
          { text: 'I have the last pages of the Legend.', next: 'pagesDone', if: (g) => g.quests.stage('pages') === 20 },
          bye,
        ],
      },
      undying1: {
        text: 'I have been reading the Pale King\'s crown. There are words cut inside the band, in a hand four hundred years old: an oath, and the name of the one it was sworn to. Malthas. Vessa did not invent the necromancy that raised Aurelian. She was taught it.',
        options: [{ text: 'Who is Malthas?', next: 'undying2' }],
      },
      undying2: {
        text: 'A court mage of the first Sun Knights who would not die. He made himself a lich, hid his heart in a phylactery, and bound three of Aurelian\'s own knights to guard it, each chained to a black obelisk. His tower is Duskspire, south of Oakvale. Its door burns with black fire that no hand can pass.',
        options: [{ text: 'Then how do I reach him?', next: 'undying3' }],
      },
      undying3: {
        text: 'Break the oath. Destroy the three Oathbound Wardens at their obelisks, and bring me the sigils they carry. The Sunstone left an ember in my lamp when Garrick took it. With the sigils, I can turn that ember into a light the black fire cannot stand.',
        options: [{ text: 'I will find the wardens.', end: true, do: (g) => { g.quests.start('undying'); g.quests.set('undying', 20); } }, bye],
      },
      undyingSigils: {
        text: 'Three oaths, broken. Feel how cold they are... Give them here. There: the Dawn Lantern. Carry it to Duskspire and the fire will part. Malthas will not die easily. His heart is kept apart from him, so the first time he falls, he will rise. Strike him down twice.',
        options: [{ text: 'Twice, then.', end: true, do: (g) => { g.inv.remove('oath_sigil', g.inv.count('oath_sigil')); g.inv.add('dawn_lantern', 1); g.notify('Received the Dawn Lantern', 'quest'); g.quests.set('undying', 40); } }],
      },
      legend1: {
        text: 'Aurelian was the first Sun Knight. He drove back the darkness of the north and built Thornwall Keep. When he died, his knights buried him beneath it with his sword, and they swore to guard him even in death. That oath is what Vessa twisted. The knights rise, and their king with them.',
        options: [{ text: 'How do I stop him?', next: 'legend2' }],
      },
      legend2: {
        text: 'The Sunstone. The monks of Sunfall kept it, south of Oakvale, until their monastery fell. The Legend says the stone\'s light broke the darkness once. Bring it to me, and I will show you how to use it. But the monastery has a guardian that never left its post.',
        options: [{ text: 'I\'ll bring you the Sunstone.', end: true, do: (g) => g.quests.set('legend', 20) }],
      },
      stone: {
        text: 'It\'s warm... it remembers him. Listen: the Sunstone\'s light is what keeps the Pale King\'s knights from rising again once they fall. I will take it to Garrick to set it in a blade. You must go to Thornwall Keep, north-east past the Cinder Rift, and end Aurelian before he wakes fully. Go now, and walk in the sun.',
        options: [{ text: 'To Thornwall, then.', end: true, do: (g) => { g.inv.remove('sunstone', 1); g.quests.set('legend', 40); } }],
      },
      pages: {
        text: 'The chronicle of the Sun Knights. When Sunfall burned, its pages were scattered across the land, carried off by looters, wolves, worse. There are six missing. I will pay for every page you find, and handsomely for the full set.',
        options: [{ text: 'I\'ll keep an eye out.', end: true, do: (g) => g.quests.start('pages') }, bye],
      },
      pagesSome: {
        text: (g) => `${g.inv.count('legend_page')} page${g.inv.count('legend_page') > 1 ? 's' : ''}! Here is your payment. Bring me the rest when you find them.`,
        options: [{ text: 'Thank you.', end: true, do: (g) => { const n = g.inv.count('legend_page'); g.inv.remove('legend_page', n); g.quests.state.pages.count += n; g.inv.gold += n * 50; g.stats.addXP(n * 30); g.notify(`Received ${n * 50} gold`, 'info'); } }],
      },
      pagesDone: {
        text: 'The Golden Legend... whole, for the first time in a century. I could weep. Take this, and know that your name will be in the next chapter.',
        options: [{ text: 'It was my pleasure.', end: true, do: (g) => { const n = g.inv.count('legend_page'); g.inv.remove('legend_page', n); g.quests.complete('pages', { gold: 300 + n * 50, xp: 400, items: [['tome_holylight', 1], ['potion_regen', 2]] }); } }],
      },
    },
  },
  {
    id: 'corvin', rig: 'guard', name: 'Corvin', title: 'Captain of Highcrest', spot: 'corvin', wander: 3, guard: true,
    look: { skin: 0xc68858, hair: 0x3a2a1a, hairStyle: 1, beard: true, cloth: 0x6a1a2a, pants: 0x3a3a3a },
    weapon: 'steel_sword', shield: 'iron_shield', helmet: 'steel_helmet', body: 'steel_armor',
    barks: ['Eyes on the road, soldier.', 'Three riders lost this month.', 'Keep your blade oiled.'],
    dialogue: {
      night: {
        text: 'Worse. Shades. Shadows with knives. They come out of the ruins and the old stones after dark, and my watchmen won\'t go near them. Destroy four and I\'ll believe they can die.',
        options: [{ text: 'Leave them to me.', end: true, do: (g) => g.quests.start('nightwatch') }, bye],
      },
      oath: {
        text: 'Two patrols on the south road. We found them in a ditch, cut clean through mail. The one boy who lived said the knights were dead men in black plate with green fire in their helms. Oath-Knights, Edda calls them. The lich\'s. Put four of them down and I\'ll have something worth your while.',
        options: [{ text: 'Four Oath-Knights. Done.', end: true, do: (g) => g.quests.start('blackoath') }, bye],
      },
      oathDone: {
        text: 'Four. My men will drink to that tonight. Take this: we pulled it off one of the first ones, and the priests have scoured it clean. Better on you than in our armoury.',
        options: [{ text: 'My thanks, Captain.', end: true, do: (g) => g.quests.complete('blackoath', { gold: 400, xp: 700, items: [['blackoath_plate', 1], ['potion_health', 2]] }) }],
      },
      nightDone: {
        text: 'Four? Then they can die. I\'ll have the men double the night patrols. Take this, and these arrows. Shades hate silver.',
        options: [{ text: 'Glad to help.', end: true, do: (g) => g.quests.complete('nightwatch', { gold: 260, xp: 400, items: [['steel_arrow', 30], [randomGear(g.stats.level + 1, 1.5, 'rare'), 1]] }) }],
      },
      start: {
        text: (g) => g.quests.stage('paleknights') === 20 ? 'Back in one piece? Report.' : 'Captain Corvin. If you\'re here to help, good. If not, keep out of the way.',
        options: [
          { text: 'What threatens the roads?', next: 'knights', if: (g) => g.quests.stage('paleknights') === 0 },
          { text: 'Five Pale Knights are destroyed.', next: 'knightsDone', if: (g) => g.quests.stage('paleknights') === 20 },
          { text: 'Any advice?', next: 'advice' },
          { text: 'What about the nights?', next: 'night', if: (g) => g.quests.stage('nightwatch') === 0 },
          { text: 'The shades are destroyed.', next: 'nightDone', if: (g) => g.quests.stage('nightwatch') === 20 },
          { text: 'You look like a man who has lost men.', next: 'oath', if: (g) => g.quests.stage('undying') >= 20 && g.quests.stage('blackoath') === 0 },
          { text: 'Four Oath-Knights are dust.', next: 'oathDone', if: (g) => g.quests.stage('blackoath') === 20 },
          bye,
        ],
      },
      knights: {
        text: 'Pale Knights. Dead men in old Sun Knight steel, riding the western roads after dark. Arrows barely scratch them. Fire and holy light work better. Put five of them down and I\'ll see you paid from the garrison chest.',
        options: [{ text: 'Consider it done.', end: true, do: (g) => g.quests.start('paleknights') }, bye],
      },
      knightsDone: {
        text: 'Good work. Here, garrison pay, and a Highcrest warbow. Better than anything you\'ll find in Oakvale.',
        options: [{ text: 'Thank you, Captain.', end: true, do: (g) => g.quests.complete('paleknights', { gold: 280, xp: 350, items: [['highcrest_bow', 1], ['steel_arrow', 30]] }) }],
      },
      advice: {
        text: 'Undead don\'t feel fear and don\'t tire, but they burn. Holy light, fire, or a blessed blade. And never fight a Pale Knight with your back to the open road.',
        options: [{ text: 'Thanks.', next: 'start' }],
      },
    },
  },
  {
    id: 'mirelle', rig: 'townswoman', name: 'Sister Mirelle', title: 'Priestess of the Sun', spot: 'mirelle', wander: 2,
    look: { skin: 0x8d5a34, hair: 0x1a1a1a, hairStyle: 2, beard: false, cloth: 0xe8d8a0, pants: 0xb8a070 },
    merchant: { stock: [{ id: 'potion_health', qty: 4 }, { id: 'potion_health_grand', qty: 2 }, { id: 'potion_magicka', qty: 4 }, { id: 'tome_heal', qty: 1 },
      { id: 'tome_holylight', qty: 1 }, { id: 'tome_stoneskin', qty: 1 }, { id: 'bog_moss', qty: 3 }, { id: 'redbloom', qty: 6 }], gold: 600, buys: ['potion', 'book', 'misc'] },
    barks: ['The sun rises for everyone.', 'Be at peace, traveller.', 'The temple doors are always open.'],
    dialogue: {
      pilgrim: {
        text: 'Before the Sun Knights took their vows, each walked the pilgrim road and prayed at its three holy places: the Shrine of the Still Water by the lake, the Warden Stones, and the chapel of Sunfall Monastery. No one has walked it in a hundred years. Will you?',
        options: [{ text: 'I will walk it.', end: true, do: (g) => g.quests.start('pilgrim') }, bye],
      },
      pilgrimDone: {
        text: 'I can see it in you. The road leaves a little light behind. This medallion was carried by the last pilgrim. It is yours now.',
        options: [{ text: 'Thank you, Sister.', end: true, do: (g) => g.quests.complete('pilgrim', { gold: 150, xp: 350, items: [['sun_medallion', 1], ['potion_health', 2]] }) }],
      },
      start: {
        text: (g) => g.quests.stage('hag') === 20 ? 'Your face tells me the Mirefen is free. Is it so?' : 'Welcome to the temple of the Sun, child.',
        options: [
          trade('mirelle', 'I need potions or tomes.'),
          { text: 'Is something wrong?', next: 'hag', if: (g) => g.quests.stage('hag') === 0 },
          { text: 'Morwen is dead.', next: 'hagDone', if: (g) => g.quests.stage('hag') === 20 },
          { text: 'Is there a way I can serve the temple?', next: 'pilgrim', if: (g) => g.quests.stage('pilgrim') === 0 },
          { text: 'I have walked the pilgrim road.', next: 'pilgrimDone', if: (g) => g.quests.stage('pilgrim') === 20 },
          bye,
        ],
      },
      hag: {
        text: 'Children from the eastern farms have been wandering into the Mirefen, east of Greywatch Tower. They follow a green light and a sweet voice. The hag Morwen calls them. Please, end her before she takes another.',
        options: [{ text: 'She won\'t take another.', end: true, do: (g) => g.quests.start('hag') }, bye],
      },
      hagDone: {
        text: 'Then the Sun shines on you today. Please, take these. They were gifts to the temple, but they belong in better hands.',
        options: [{ text: 'Thank you, Sister.', end: true, do: (g) => g.quests.complete('hag', { gold: 220, xp: 380, items: [['potion_health_grand', 2], ['amulet_warden', 1]] }) }],
      },
    },
  },
  {
    id: 'pell', rig: 'townsman', name: 'Pell', title: 'Trader', spot: 'pell', wander: 2,
    look: { skin: 0xf1c9a5, hair: 0xb07030, hairStyle: 1, beard: true, cloth: 0x2a5a8a, pants: 0x3a2a1a },
    merchant: { stock: [{ id: 'bread', qty: 6 }, { id: 'apple_pie', qty: 3 }, { id: 'mead', qty: 6 }, { id: 'potion_health_minor', qty: 5 }, { id: 'iron_arrow', qty: 50 },
      { id: 'steel_arrow', qty: 30 }, { id: 'ring_highcrest', qty: 1 }, { id: 'tome_frost', qty: 1 }, { id: 'long_bow', qty: 1 }], gold: 900, buys: ['misc', 'jewelry', 'potion', 'food', 'weapon', 'armor', 'shield', 'book', 'ammo'] },
    barks: ['Highcrest goods, finest in the west!', 'Everything has a price.', 'Fresh pies, still warm!'],
    dialogue: {
      start: {
        text: 'Pell\'s Provisions! Pies, arrows, trinkets, I\'ve got it all.',
        options: [
          trade('pell'),
          { text: 'Got any work?', next: 'courier', if: (g) => g.quests.stage('courier') === 0 },
          { text: 'Heard any rumours?', next: 'rumour' },
          bye,
        ],
      },
      courier: {
        text: 'As it happens, yes. Greta, the smith in Oakvale, ordered Highcrest steel from me months ago. Nobody wants to carry it with orcs about. Take it to her and she\'ll pay you on delivery.',
        options: [{ text: 'I\'ll deliver it.', end: true, do: (g) => { g.inv.add('sealed_parcel', 1); g.quests.start('courier'); } }, bye],
      },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    },
  },
  {
    id: 'garrick', rig: 'villager', name: 'Garrick', title: 'Blacksmith', spot: 'garrick', wander: 2,
    look: { skin: 0xc68858, hair: 0x2a1a10, hairStyle: 0, beard: true, cloth: 0x4a3a2a, pants: 0x2a2a2a },
    merchant: { stock: [{ id: 'steel_sword', qty: 2 }, { id: 'steel_axe', qty: 1 }, { id: 'steel_greatsword', qty: 1 }, { id: 'orcish_waraxe', qty: 1 }, { id: 'steel_armor', qty: 1 },
      { id: 'steel_helmet', qty: 1 }, { id: 'highcrest_armor', qty: 1 }, { id: 'iron_shield', qty: 2 }, { id: 'steel_ingot', qty: 10 }, { id: 'iron_ingot', qty: 12 }, { id: 'steel_arrow', qty: 40 }],
      gold: 800, buys: ['weapon', 'armor', 'shield', 'misc', 'ammo'] },
    barks: ['Good steel takes patience.', 'Orc tusks make a fine rivet, believe it or not.', 'Hammer, heat, repeat.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('legend') >= 40 && !g.quests.done('legend') ? 'The Sunstone\'s in the fire now. Strangest metal I ever worked. It sings.' : 'Garrick\'s forge. Buy something or mind the sparks.',
        options: [trade('garrick'), { text: 'Can I use your forge?', next: 'forge' }, bye],
      },
      forge: {
        text: 'Go on, then. Orc tusks and steel make good orcish gear, if you can get the tusks off an orc.',
        options: [{ text: 'Thanks.', next: 'start' }],
      },
    },
  },
  ...[0, 1, 2, 3].map((i): NPCDef => ({
    id: `hcguard${i}`, name: 'Highcrest Guard', rig: 'guard', spot: `hcguard${i}`, wander: 1.5, guard: true,
    look: { skin: [0xe0ac80, 0xc68858, 0xf1c9a5, 0x8d5a34][i], hair: 0x3a2a1a, hairStyle: 1, beard: i % 2 === 0, cloth: 0x6a1a2a, pants: 0x3a3a3a },
    weapon: i % 2 ? 'steel_axe' : 'steel_sword', shield: 'iron_shield', helmet: 'steel_helmet', body: 'steel_armor',
    barks: ['Halt. State your business. ...Fine, go on.', 'Pale knights on the road again last night.', 'Orc smoke on the horizon.', 'The Lady\'s keep is up the hill.'],
  })),
  ...([['ada', 'Ada', 0x8a5a3a, 'townswoman'], ['hob', 'Hob', 0x4a5a3a, 'villager'], ['lise', 'Lise', 0x6a3a5a, 'townswoman']] as [string, string, number, string][]).map(([id, name, cloth, rig], i): NPCDef => ({
    id, name, spot: 'hcfolk', wander: 32, rig, look: { cloth, skin: [0xe0ac80, 0xf1c9a5, 0xc68858][i], hair: [0x5a3a20, 0xd0b060, 0x1a1a1a][i], hairStyle: i + 1, beard: false, pants: 0x3a3a2a },
    barks: ['Have you seen the archive? Edda never sleeps.', 'Pell\'s pies are the best in the west.', 'My brother saw a Pale Knight. White as bone, he said.', 'The temple bell rings at dawn.'],
  })),
  // ---- expansion 4: Frostholm
  {
    id: 'sigrun', rig: 'elder', name: 'Jarl Sigrun', title: 'Jarl of Frostholm', spot: 'sigrun', wander: 2,
    look: { skin: 0xf1d0b5, hair: 0xe0c890, hairStyle: 2, beard: false, cloth: 0x2a4a7a, pants: 0x3a2a20 },
    barks: ['The north does not forgive weakness.', 'Mind the ice on the steps.', 'My grandmother held this hall against worse than wights.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('rimebound') === 40 ? 'You carry the cold with you. Is that... the Heart?'
          : g.quests.done('rimebound') ? 'Welcome, friend of Frostholm. The hall is yours whenever you need it.'
          : 'A southerner, this far north? Speak, then. The fire is warm and my patience is short.',
        options: [
          { text: 'I have the Heart of Winter.', next: 'done', if: (g) => g.quests.stage('rimebound') === 40 && g.inv.count('heart_of_winter') > 0 },
          { text: 'Your people look frightened.', next: 'quest', if: (g) => g.quests.stage('rimebound') === 0 },
          { text: 'Tell me about Frostholm.', next: 'town' },
          { text: 'Who was Hrodmar?', next: 'hrodmar' },
          bye,
        ],
      },
      town: {
        text: 'Frostholm is the last hall before the ice. We trade furs and salmon south, and in return the south mostly leaves us alone. Ulf keeps our blades sharp, Ragna keeps our larders full, and Eirik keeps our spirits up, more or less.',
        options: [{ text: 'I see.', next: 'start' }],
      },
      hrodmar: {
        text: 'The first king of the north. He drove the giants out of these valleys and was buried with the Heart of Winter, a stone that holds the cold itself. The songs say he will wake when the north needs him. The songs did not mention that he would wake angry.',
        options: [{ text: 'Go on.', next: 'start' }],
      },
      quest: {
        text: 'Our wells froze in midsummer. Then the dead came down from Rimehold Barrow, wearing the old kings\' iron. Hrodmar is awake, and the Heart of Winter feeds his cold. Go into the barrow, put him back in his grave, and bring me the Heart so it can be sealed.',
        options: [{ text: 'I will go to Rimehold.', end: true, do: (g) => g.quests.start('rimebound') }, bye],
      },
      done: {
        text: 'Ice that beats like a heart. I will have it sealed in lead and sunk in the deepest lake. You have saved this hall, southerner. Wear my ring, so every northerner knows it.',
        options: [{ text: 'Thank you, Jarl.', end: true, do: (g) => { g.inv.remove('heart_of_winter', 1); g.quests.complete('rimebound', { gold: 550, xp: 950, items: [['ring_frostholm', 1], ['frost_mead', 3]] }); g.flags.friendOfFrostholm = true; } }],
      },
    },
  },
  {
    id: 'torvald', rig: 'guard', name: 'Captain Torvald', title: 'Captain of the Watch', spot: 'torvald', wander: 4, guard: true,
    look: { skin: 0xe0ac80, hair: 0xa05a2a, hairStyle: 1, beard: true, cloth: 0x2a4a7a, pants: 0x3a3a3a },
    weapon: 'frostholm_axe', shield: 'iron_shield', helmet: 'frostholm_helm', body: 'frostholm_armor',
    barks: ['Eyes on the barrow road.', 'Three nights without sleep. Four, maybe.', 'Frostholm stands.'],
    dialogue: {
      orders: {
        text: 'Holt! Still alive, the old goat. ... Hm. He asks for an alliance between the watches. Bold. Wait here. ... There. My answer. Tell him Frostholm keeps its word.',
        options: [{ text: 'I\'ll take it south.', end: true, do: (g) => { g.inv.remove('holt_orders', 1); g.inv.add('torvald_reply', 1); g.quests.set('orders', 20); } }],
      },
      start: {
        text: (g) => g.quests.stage('wightcull') === 20 ? 'The lads say the nights have gone quiet. That your doing?' : 'Captain Torvald. If you can swing that thing, I have work for you.',
        options: [
          { text: 'What work?', next: 'quest', if: (g) => g.quests.stage('wightcull') === 0 },
          { text: 'The rimebound dead are thinned out.', next: 'done', if: (g) => g.quests.stage('wightcull') === 20 },
          { text: 'Sealed orders, from Captain Holt of Oakvale.', next: 'orders', if: (g) => g.quests.stage('orders') === 10 && g.inv.count('holt_orders') > 0 },
          bye,
        ],
      },
      quest: {
        text: 'The rimebound. Dead men in old iron, walking down from Rimehold every night. My guards can hold the gate, but we cannot hunt them. Destroy six of them, around the town or in the barrow itself, and I will see you paid.',
        options: [{ text: 'Six it is.', end: true, do: (g) => g.quests.start('wightcull') }, bye],
      },
      done: {
        text: 'Good work. Take this axe, Ulf made it for me and I never use it. And the coin.',
        options: [{ text: 'Thanks, Captain.', end: true, do: (g) => g.quests.complete('wightcull', { gold: 260, xp: 320, items: [['frostholm_axe', 1]] }) }],
      },
    },
  },
  {
    id: 'ulf', rig: 'villager', name: 'Ulf', title: 'Blacksmith', spot: 'ulf', wander: 2,
    look: { skin: 0xf1c9a5, hair: 0xd8c890, hairStyle: 0, beard: true, cloth: 0x3a3a3a, pants: 0x2a2a2a, scale: 1.08 },
    merchant: { stock: [{ id: 'frostholm_axe', qty: 2 }, { id: 'steel_sword', qty: 1 }, { id: 'steel_greatsword', qty: 1 }, { id: 'frostholm_armor', qty: 1 }, { id: 'frostholm_helm', qty: 1 },
      { id: 'iron_shield', qty: 2 }, { id: 'steel_ingot', qty: 8 }, { id: 'iron_ingot', qty: 10 }, { id: 'frost_salt', qty: 1 }],
      gold: 900, buys: ['weapon', 'armor', 'shield', 'misc'] },
    barks: ['Cold steel is honest steel.', 'Hand me that tongs. No, the other tongs.', 'Frost salts make the edge sing.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('coldforge') === 10 && g.inv.count('frost_salt') >= 5 ? 'Is that frost salt I smell? Hand it over, quick, before it melts.' : 'Ulf\'s forge. Northern steel, made in the cold, made to last.',
        options: [
          trade('ulf'),
          { text: 'Here are 5 Frost Salts.', next: 'done', if: (g) => g.quests.stage('coldforge') === 10 && g.inv.count('frost_salt') >= 5 },
          { text: 'Your forge seems quiet.', next: 'quest', if: (g) => g.quests.stage('coldforge') === 0 },
          bye,
        ],
      },
      quest: {
        text: 'No salt. I quench in frost salts, it gives the steel that blue edge. Ice wolves carry it in their bellies, and the rimebound dead have it crusted in their bones. Bring me five and I will make you something worth wearing.',
        options: [{ text: 'Five frost salts. Got it.', end: true, do: (g) => g.quests.start('coldforge') }, bye],
      },
      done: {
        text: 'Ah, that\'s the stuff. Here, I had this mail on the anvil waiting for the right quench. It\'s yours.',
        options: [{ text: 'Fine work, Ulf.', end: true, do: (g) => { g.inv.remove('frost_salt', 5); g.quests.complete('coldforge', { gold: 80, xp: 250, items: [['frostholm_armor', 1]] }); } }],
      },
    },
  },
  {
    id: 'eirik', rig: 'townsman', name: 'Eirik', title: 'Skald & Innkeeper', spot: 'eirik', wander: 3,
    look: { skin: 0xe0ac80, hair: 0x8a4a2a, hairStyle: 3, beard: true, cloth: 0x7a3a2a, pants: 0x3a2a1a },
    merchant: { stock: [{ id: 'frost_mead', qty: 6 }, { id: 'smoked_salmon', qty: 8 }, { id: 'bread', qty: 6 }, { id: 'cheese', qty: 4 }, { id: 'venison', qty: 4 }, { id: 'potion_health_minor', qty: 3 }],
      gold: 400, buys: ['food', 'misc', 'book'] },
    barks: ['A song for a coin! Or a coin for silence.', 'Sit, sit. The mead is cold, the fire is not.', 'Have you heard the one about the giant and the goat?'],
    dialogue: {
      start: {
        text: 'Welcome to the mead hall of Frostholm! Eirik, skald, innkeeper and the best singer between here and the ice.',
        options: [
          trade('eirik', 'What are you serving?'),
          { text: 'Here, three bottles of Oakvale mead.', next: 'done', if: (g) => g.quests.stage('skald') === 10 && g.inv.count('mead') >= 3 },
          { text: 'You look like a man who misses something.', next: 'quest', if: (g) => g.quests.stage('skald') === 0 },
          { text: 'Sing me a song.', next: 'song' },
          bye,
        ],
      },
      song: {
        text: (g) => g.quests.done('rimebound') ? '"The southerner came with the sun at their back, and put the old king back in the black..." It\'s a work in progress.'
          : '"Hrodmar, Hrodmar, king of the snow, sleeps under Rimehold, sleeps far below..." It used to be a lullaby. Nobody sings it to children now.',
        options: [{ text: 'Lovely.', next: 'start' }],
      },
      quest: {
        text: 'Oakvale mead. Ten years since I tasted it. Rolf at the Oakvale inn brews it with clover honey. Our mead is fine, but it is not THAT. Bring me three bottles and I will pay you in our best.',
        options: [{ text: 'I\'ll bring you some.', end: true, do: (g) => g.quests.start('skald') }, bye],
      },
      done: {
        text: 'Oh. Oh, that\'s it. That\'s the taste. Here, take some of ours in return, and I\'ll be writing you into a song before the night is out.',
        options: [{ text: 'Enjoy it.', end: true, do: (g) => { g.inv.remove('mead', 3); g.quests.complete('skald', { gold: 120, xp: 160, items: [['frost_mead', 4], ['smoked_salmon', 3]] }); } }],
      },
    },
  },
  {
    id: 'ragna', rig: 'townswoman', name: 'Ragna', title: 'Huntress', spot: 'ragna', wander: 4,
    look: { skin: 0xf1c9a5, hair: 0xd8d0c0, hairStyle: 2, beard: false, cloth: 0x5a4a3a, pants: 0x3a2a1a },
    weapon: 'long_bow',
    merchant: { stock: [{ id: 'frostholm_bow', qty: 1 }, { id: 'long_bow', qty: 1 }, { id: 'steel_arrow', qty: 60 }, { id: 'iron_arrow', qty: 80 }, { id: 'leather_armor', qty: 1 }, { id: 'venison', qty: 4 }, { id: 'treasure_map', qty: 1 }],
      gold: 500, buys: ['misc', 'food', 'ammo', 'weapon'] },
    barks: ['Snow tells you everything, if you can read it.', 'Greymaw took two of my dogs this winter.', 'Quiet. You\'ll scare the game.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('greymaw') === 20 ? 'You smell of wolf. A big wolf.' : 'Ragna. I hunt. You want arrows or advice? Arrows cost less.',
        options: [
          trade('ragna'),
          { text: 'Here is Greymaw\'s pelt.', next: 'done', if: (g) => g.quests.stage('greymaw') === 20 && g.inv.count('greymaw_pelt') > 0 },
          { text: 'Advice, then.', next: 'quest', if: (g) => g.quests.stage('greymaw') === 0 },
          bye,
        ],
      },
      quest: {
        text: 'Here\'s some: stay out of the snowfields to the south-west. A wolf called Greymaw runs there, big as a horse and older than me. He leads a pack of ice wolves and he has learned to hunt people. If you\'re foolish enough to go after him, bring me his pelt.',
        options: [{ text: 'I\'ll hunt him.', end: true, do: (g) => g.quests.start('greymaw') }, bye],
      },
      done: {
        text: 'By the old gods. He was even bigger than I thought. Take my best bow, and this helm. The crest is wolf-hair. Seems fitting.',
        options: [{ text: 'Good hunting, Ragna.', end: true, do: (g) => { g.inv.remove('greymaw_pelt', 1); g.quests.complete('greymaw', { gold: 250, xp: 380, items: [['frostholm_bow', 1], ['frostholm_helm', 1]] }); } }],
      },
    },
  },
  ...[0, 1, 2].map((i): NPCDef => ({
    id: `fhguard${i}`, name: 'Frostholm Guard', rig: 'guard', spot: `fhguard${i}`, wander: 1.5, guard: true,
    look: { skin: [0xf1c9a5, 0xe0ac80, 0xf1d0b5][i], hair: [0xd8c890, 0x8a4a2a, 0x3a2a1a][i], hairStyle: 1, beard: true, cloth: 0x2a4a7a, pants: 0x3a3a3a },
    weapon: 'frostholm_axe', shield: 'iron_shield', helmet: 'iron_helmet', body: 'frostholm_armor',
    barks: ['Cold enough for you, southerner?', 'Wights on the barrow road again.', 'The Jarl\'s hall is up the hill.', 'Don\'t go near the snowfields alone.'],
  })),
  ...([['solvi', 'Solvi', 0x5a6a7a, 'villager'], ['asa', 'Asa', 0x7a4a5a, 'townswoman']] as [string, string, number, string][]).map(([id, name, cloth, rig], i): NPCDef => ({
    id, name, spot: 'fhfolk', wander: 28, rig, look: { cloth, skin: [0xf1c9a5, 0xf1d0b5][i], hair: [0xd8c890, 0xa05a2a][i], hairStyle: i + 1, beard: i === 0, pants: 0x3a3a2a },
    barks: ['The salmon run is late this year.', 'Eirik\'s songs get longer every winter.', 'My father saw Hrodmar\'s ghost once. Or a very tall snowdrift.', 'Ulf can forge anything, if you bring him the salt.'],
  })),
  // ---- the voyage east
  {
    id: 'captain_ysra', rig: 'townswoman', name: 'Captain Ysra', title: 'of the Swallow', spot: 'captain', wander: 2,
    look: { skin: 0xb88a60, hair: 0x2a1a10, hairStyle: 3, beard: false, cloth: 0x2a3a5a, pants: 0x3a2a1a },
    barks: ['Fair wind for the east today.', 'The Swallow sails when you\'re ready.', 'Ever seen a lantern harbour at dusk? You should.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('voyage') === 0 ? 'Ysra, captain of the Swallow. I run spice and silk to the Jade Isles, ten days east over open water. I could use a sword aboard.' : 'Ready to cross?',
        options: [
          { text: 'Tell me about the Jade Isles.', next: 'isles' },
          { text: 'Do you ever sail west?', next: 'west' },
          { text: (g) => g.quests.stage('voyage') === 0 ? 'I\'ll sail with you. (Free passage)' : 'Sail to the Jade Isles. (50 gold)', end: true,
            do: (g) => {
              if (g.quests.stage('voyage') === 0) g.quests.start('voyage');
              else { if (g.inv.gold < 50) { g.notify('You need 50 gold for passage.', 'warn'); return; } g.inv.gold -= 50; }
              g.sail('isles');
            } },
          bye,
        ],
      },
      west: {
        text: 'Now and then. Twelve days west, past where the charts go blank, there is a jungle coast: the Sunscale Coast. Hot, green, loud with birds. The people of Tecalli trade cacao and jade for iron. Lately their elder sends word of a great serpent with wings over their pyramid.',
        options: [
          { text: (g) => g.quests.stage('westvoyage') === 0 ? 'Take me west. (Free passage)' : 'Sail to the Sunscale Coast. (60 gold)', end: true,
            do: (g) => {
              if (g.quests.stage('westvoyage') === 0) g.quests.start('westvoyage');
              else { if (g.inv.gold < 60) { g.notify('You need 60 gold for passage.', 'warn'); return; } g.inv.gold -= 60; }
              g.sail('coast');
            } },
          { text: 'Not yet.', next: 'start' },
        ],
      },
      isles: {
        text: 'Green islands, red gates and paper lanterns. Good people, good tea. Lately, bad nights: oni burning the farms, a fox spirit at the old shrine, and something huge and burning that circles the peak. The harbourmaster will pay for help.',
        options: [{ text: 'Sounds like work.', next: 'start' }],
      },
    },
  },
  {
    id: 'mate_kell', rig: 'townsman', name: 'Kell', title: 'First Mate', spot: 'mate_kell', wander: 1,
    look: { skin: 0xd8a080, hair: 0x8a5a30, hairStyle: 2, beard: true, cloth: 0x3a4a6a, pants: 0x3a3028 },
    barks: ['The Swallow\'s ready when you are.', 'Captain\'s gone ashore for tea. Again.'],
    dialogue: {
      start: {
        text: 'Heading home? The Swallow can have you in Saltmere by the morning after next.',
        options: [{ text: 'Take me back to Saltmere.', end: true, do: (g) => g.sail('home') }, bye],
      },
    },
  },
  {
    id: 'shen', rig: 'elder', name: 'Shen', title: 'Harbourmaster', spot: 'shen', wander: 3,
    look: { skin: 0xe0b890, hair: 0xd8d8d8, hairStyle: 2, beard: true, cloth: 0x3a5a4a, pants: 0x2a2a2a },
    barks: ['Every lantern lit, every ship home.', 'Mind the nets on the pier.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('voyage') === 20 ? 'A traveller from the west, on Ysra\'s ship! Welcome to Lantern Harbour. You picked a hard season to visit.'
          : g.quests.done('fenghuang') ? 'The sky is quiet again. The harbour will not forget you.' : 'Welcome back to Lantern Harbour.',
        options: [
          { text: 'A hard season?', next: 'welcome', if: (g) => g.quests.stage('voyage') === 20 },
          { text: 'What burns above the peak?', next: 'bird', if: (g) => g.quests.done('voyage') && g.quests.stage('fenghuang') === 0 },
          { text: 'The Fenghuang is at rest.', next: 'birdDone', if: (g) => g.quests.stage('fenghuang') === 20 },
          bye,
        ],
      },
      welcome: {
        text: 'Oni from the hills burn Hiro\'s rice. A fox with many tails haunts the old shrine at night. And the Fenghuang, the fire-bird that has guarded the peak since my grandmother\'s time, has gone mad and burns everything that flies or walks. Talk to Hiro at the fields and old Tama on Shrine Hill. Come back to me when you are ready for the bird.',
        options: [{ text: 'I\'ll see what I can do.', end: true, do: (g) => g.quests.complete('voyage', { gold: 100, xp: 200, items: [['green_tea', 3], ['rice_ball', 4]] }) }],
      },
      bird: {
        text: 'Tama says the fox\'s curse reached the Fenghuang, filled it with ash. It will not stop until it burns out, or someone ends it. It rests on Ember Peak, north-east. Fight it when it lands. Bring water skins. And courage.',
        options: [{ text: 'I\'ll climb Ember Peak.', end: true, do: (g) => g.quests.start('fenghuang') }, bye],
      },
      birdDone: {
        text: 'We saw the fire go out on the peak, and a single plume drift down into the sea. Tama is lighting incense for it. Take this armour: it was made for a hero, and none has worn it in sixty years.',
        options: [{ text: 'Thank you, Shen.', end: true, do: (g) => g.quests.complete('fenghuang', { gold: 500, xp: 900, items: [['lacquered_armor', 1], ['kabuto_helm', 1]] }) }],
      },
    },
  },
  {
    id: 'tama', rig: 'townswoman', name: 'Tama', title: 'Shrine Keeper', spot: 'tama', wander: 3,
    look: { skin: 0xe0b890, hair: 0xe0e0e0, hairStyle: 3, beard: false, cloth: 0xe8e0d0, pants: 0xa83a2a },
    barks: ['The bell rings at dusk. Listen for it.', 'Bow at the gate. The spirits notice manners.'],
    dialogue: {
      start: {
        text: 'Tama. I sweep the steps and ring the bell, and lately I pray more than I used to.',
        options: [
          { text: 'What haunts the fox shrine?', next: 'fox', if: (g) => g.quests.stage('kumiho') === 0 },
          { text: 'The nine-tailed fox is gone.', next: 'foxDone', if: (g) => g.quests.stage('kumiho') === 20 },
          { text: 'Is anything still good on these islands?', next: 'qilin', if: (g) => g.quests.stage('qilin') === 0 },
          bye,
        ],
      },
      fox: {
        text: 'A kumiho: a fox that lived a thousand years and grew nine tails. It feeds on fear and it cursed the fire-bird. It appears only at night, at the old fox shrine through the red gates in the bamboo. Cut it down, and the curse weakens.',
        options: [{ text: 'I\'ll go after dark.', end: true, do: (g) => g.quests.start('kumiho') }, bye],
      },
      foxDone: {
        text: 'I felt it go. The bamboo stopped whispering for the first time in a year. Wear its pearl: what was its strength can be yours.',
        options: [{ text: 'Rest easy, Tama.', end: true, do: (g) => g.quests.complete('kumiho', { gold: 300, xp: 700, items: [['green_tea', 4]] }) }],
      },
      qilin: {
        text: 'Oh yes. A qilin walks Shrine Hill, by the pagoda. It only blesses those who come quietly and bow. Do not run at it, it will bolt. Go and pay your respects.',
        options: [{ text: 'I\'ll go quietly.', end: true, do: (g) => g.quests.start('qilin') }, bye],
      },
    },
  },
  {
    id: 'hiro', rig: 'villager', name: 'Hiro', title: 'Rice Farmer', spot: 'hiro', wander: 4,
    look: { skin: 0xd8a878, hair: 0x1a1a1a, hairStyle: 1, beard: false, cloth: 0x5a6a4a, pants: 0x3a3a2a },
    barks: ['Three seasons of rice, and they burned it in a night.', 'Oni do not plant. They only take.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('oniraid') ? 'The fields are green again. Come back at harvest, I\'ll feed you till you burst.' : 'My farm. What\'s left of it.',
        options: [
          { text: 'Who burned it?', next: 'oni', if: (g) => g.quests.stage('oniraid') === 0 },
          { text: 'Akaoni is dead.', next: 'oniDone', if: (g) => g.quests.stage('oniraid') === 20 },
          bye,
        ],
      },
      oni: {
        text: 'Oni, from the camp on the eastern hill. Their chief is Akaoni, the red one, with an iron club bigger than me. Kill him and the rest will scatter. Please.',
        options: [{ text: 'I\'ll deal with Akaoni.', end: true, do: (g) => g.quests.start('oniraid') }, bye],
      },
      oniDone: {
        text: 'Truly? Then we plant again tomorrow. I have little gold, but take this: my grandfather\'s blade. It never killed an oni. Maybe it will now.',
        options: [{ text: 'Plant well, Hiro.', end: true, do: (g) => g.quests.complete('oniraid', { gold: 150, xp: 520, items: [['jade_sabre', 1], ['rice_ball', 6]] }) }],
      },
    },
  },
  {
    id: 'ren', rig: 'townsman', name: 'Ren', title: 'Smith', spot: 'ren', wander: 1,
    look: { skin: 0xd8a878, hair: 0x1a1a1a, hairStyle: 4, beard: true, cloth: 0x3a3a3a, pants: 0x2a2a2a },
    merchant: { stock: [{ id: 'jade_sabre', qty: 1 }, { id: 'kabuto_helm', qty: 1 }, { id: 'steel_arrow', qty: 30 }, { id: 'steel_ingot', qty: 4 }, { id: 'jade', qty: 2 }], gold: 900, buys: ['weapon', 'armor', 'misc'] },
    barks: ['Fold the steel, fold it again.', 'Oni horn makes good handles.'],
    dialogue: { start: { text: 'Ren. I make blades. Want one?', options: [trade('ren', 'Show me your work.'), bye] } },
  },
  {
    id: 'mei', rig: 'townswoman', name: 'Mei', title: 'Tea House Keeper', spot: 'mei', wander: 2,
    look: { skin: 0xe8c0a0, hair: 0x1a1010, hairStyle: 3, beard: false, cloth: 0x8a3a5a, pants: 0x3a2a3a },
    merchant: { stock: [{ id: 'green_tea', qty: 8 }, { id: 'rice_ball', qty: 10 }, { id: 'grilled_fish', qty: 4 }, { id: 'potion_health', qty: 3 }, { id: 'potion_magicka', qty: 3 }], gold: 400, buys: ['food', 'potion', 'misc'] },
    barks: ['Tea is ready.', 'Sit, rest. The oni will still be there in an hour.'],
    dialogue: { start: { text: 'Welcome. Tea? Something to eat? You look like you have walked a long way.', options: [trade('mei', 'What do you have?'), { text: 'Any news?', next: 'rumour' }, bye] },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] } },
  },
  // ---- the Sunscale Coast
  {
    id: 'bosun_tarro', rig: 'townsman', name: 'Tarro', title: 'Bosun', spot: 'bosun_tarro', wander: 1,
    look: { skin: 0x9a6a4a, hair: 0x1a1a1a, hairStyle: 1, beard: true, cloth: 0x3a4a6a, pants: 0x3a3028 },
    barks: ['Hot enough to cook on the deck.', 'The Swallow sails when you say.'],
    dialogue: { start: { text: 'Had your fill of jungle? We can have you back in Saltmere in a few days.', options: [{ text: 'Take me back to Saltmere.', end: true, do: (g) => g.sail('home') }, bye] } },
  },
  {
    id: 'itza', rig: 'elder', name: 'Itza', title: 'Elder of Tecalli', spot: 'itza', wander: 2,
    look: { skin: 0x9a6440, hair: 0xd8d8d8, hairStyle: 3, beard: false, cloth: 0xe8e0c8, pants: 0xa83a28 },
    barks: ['The sun climbs the pyramid every morning. So should we.', 'Welcome, traveller.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('westvoyage') === 20 ? 'A traveller from over the sea, on the Swallow. Welcome to Tecalli. You come in a dark season.'
          : g.quests.done('ixcoatl') ? 'The sky over the pyramid is clear again. Tecalli remembers you.' : 'Welcome back to Tecalli.',
        options: [
          { text: 'A dark season?', next: 'welcome', if: (g) => g.quests.stage('westvoyage') === 20 },
          { text: 'Tell me of the serpent.', next: 'serpent', if: (g) => g.quests.done('westvoyage') && g.quests.stage('ixcoatl') === 0 },
          { text: 'Ixcoatl is at rest.', next: 'serpentDone', if: (g) => g.quests.stage('ixcoatl') === 20 },
          { text: 'Any news?', next: 'rumour' },
          bye,
        ],
      },
      welcome: {
        text: 'Stars have been falling on the old watch-tower, and what climbs out of them walks at night. The jaguar knights of the lodge have gone wild under their lord, Balam. Something old lives in the cenote again. And Ixcoatl, the plumed serpent who guards the pyramid, has turned on us. Talk to my people. They will tell you more.',
        options: [{ text: 'I\'ll help where I can.', end: true, do: (g) => g.quests.complete('westvoyage', { gold: 120, xp: 220, items: [['tamale', 4], ['cacao', 3]] }) }],
      },
      serpent: {
        text: 'Ixcoatl brought the rains for a thousand years. Then a star fell into its nest on top of the pyramid, and it has burned with that cold light ever since. It calls down fire on anyone who climbs the steps. It must be ended. The summit is the only place it lands.',
        options: [{ text: 'I\'ll climb the pyramid.', end: true, do: (g) => g.quests.start('ixcoatl') }, bye],
      },
      serpentDone: {
        text: 'We saw it fall and the clouds came back over the jungle. Tonight it rains for the first time in a year. Take this, from our temple: it belonged to the last hero who climbed those steps.',
        options: [{ text: 'Thank you, Itza.', end: true, do: (g) => g.quests.complete('ixcoatl', { gold: 600, xp: 1100, items: [['chocolate', 4], ['jaguar_helm', 1]] }) }],
      },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    },
  },
  {
    id: 'oxa', rig: 'townswoman', name: 'Oxa', title: 'Trader', spot: 'oxa', wander: 2,
    look: { skin: 0xa06a48, hair: 0x1a1010, hairStyle: 3, beard: false, cloth: 0x2a8a6a, pants: 0x8a3a2a },
    merchant: { stock: [{ id: 'cacao', qty: 10 }, { id: 'chocolate', qty: 4 }, { id: 'tamale', qty: 10 }, { id: 'potion_health', qty: 4 }, { id: 'potion_stamina', qty: 3 }, { id: 'obsidian', qty: 3 }, { id: 'jade', qty: 2 }], gold: 700, buys: ['food', 'potion', 'misc'] },
    barks: ['Cacao, fresh from the grove!', 'Iron? You have iron? I will pay in jade.'],
    dialogue: { start: { text: 'Oxa. I trade anything that fits in a canoe. What do you need?', options: [trade('oxa', 'Show me.'), bye] } },
  },
  {
    id: 'nakum', rig: 'guard', name: 'Nakum', title: 'Hunter', spot: 'nakum', wander: 3,
    look: { skin: 0x8a5a3a, hair: 0x1a1a1a, hairStyle: 4, beard: false, cloth: 0xd8a040, pants: 0x3a2a1a },
    weapon: 'macuahuitl',
    merchant: { stock: [{ id: 'macuahuitl', qty: 1 }, { id: 'jaguar_helm', qty: 1 }, { id: 'steel_arrow', qty: 30 }, { id: 'hunting_bow', qty: 1 }], gold: 900, buys: ['weapon', 'armor', 'misc'] },
    barks: ['A jaguar is never where you are looking.', 'I was a jaguar knight once. Before Balam.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('balam') ? 'The lodge is quiet. I may go back and light the fire there one day.' : 'Nakum. I hunt, and I trade what I hunt.',
        options: [
          trade('nakum', 'What have you got?'),
          { text: 'Who is Balam?', next: 'balam', if: (g) => g.quests.done('westvoyage') && g.quests.stage('balam') === 0 },
          { text: 'Balam is dead.', next: 'balamDone', if: (g) => g.quests.stage('balam') === 20 },
          bye,
        ],
      },
      balam: {
        text: 'The lord of the jaguar knights, and once my friend. He drank from the fallen star and now he thinks he is a jaguar god. His knights follow him, his cats come when he roars. The lodge is east, past the ball court. He leaps like a cat: keep moving.',
        options: [{ text: 'I\'ll put him down.', end: true, do: (g) => g.quests.start('balam') }, bye],
      },
      balamDone: {
        text: 'Then he is free of it. Thank you. Take my old blade, I will not need it again.',
        options: [{ text: 'Rest, Nakum.', end: true, do: (g) => g.quests.complete('balam', { gold: 320, xp: 780, items: [['macuahuitl', 1]] }) }],
      },
    },
  },
  {
    id: 'ixel', rig: 'villager', name: 'Ixel', title: 'Fisher', spot: 'ixel', wander: 3,
    look: { skin: 0x9a6a4a, hair: 0x1a1a1a, hairStyle: 1, beard: false, cloth: 0x5a8a8a, pants: 0x3a3a2a },
    barks: ['The sea gives. The cenote takes.', 'Don\'t swim in the well.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('cenote') ? 'I took my daughter to the cenote today. First time in years.' : 'Ixel. I fish the reef.',
        options: [
          { text: 'What lives in the cenote?', next: 'well', if: (g) => g.quests.done('westvoyage') && g.quests.stage('cenote') === 0 },
          { text: 'The Old Ahuizotl is dead.', next: 'wellDone', if: (g) => g.quests.stage('cenote') === 20 },
          bye,
        ],
      },
      well: {
        text: 'An ahuizotl. A water-dog with a hand on its tail. The old one is as big as a bull, and its brood follows it. It took my brother when he went down for water. It sinks and comes up behind you. Watch the water.',
        options: [{ text: 'I\'ll go to the cenote.', end: true, do: (g) => g.quests.start('cenote') }, bye],
      },
      wellDone: {
        text: 'Then my brother can rest. Here, the village put this together for whoever did it.',
        options: [{ text: 'For your brother.', end: true, do: (g) => g.quests.complete('cenote', { gold: 280, xp: 680, items: [['tamale', 4], ['potion_health', 2]] }) }],
      },
    },
  },
  {
    id: 'chimal', rig: 'elder', name: 'Chimal', title: 'Star-Watcher', spot: 'chimal', wander: 2,
    look: { skin: 0x8a5a3a, hair: 0x3a3a3a, hairStyle: 2, beard: true, cloth: 0x1a1a3a, pants: 0x3a2a3a },
    barks: ['Count the stars. Then count them again.', 'Something fell last night. I saw it.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('starfall') ? 'The tower is ours again. Come and look at the sky with me some night.' : 'Chimal. I watched the stars from the old tower until the stars came down to watch me.',
        options: [
          { text: 'What came down?', next: 'stars', if: (g) => g.quests.done('westvoyage') && g.quests.stage('starfall') === 0 },
          { text: 'The star demons are destroyed.', next: 'starsDone', if: (g) => g.quests.stage('starfall') === 20 },
          bye,
        ],
      },
      stars: {
        text: 'Star demons: bones wrapped in cold light. They walk only at night, around the tower in the north-west. Destroy five and the rest will not stay. I cannot work with them there.',
        options: [{ text: 'I\'ll go after dark.', end: true, do: (g) => g.quests.start('starfall') }, bye],
      },
      starsDone: {
        text: 'Five! Then the tower is mine again. Take this bow: the string is a thread of starlight. I wove it myself from what they left.',
        options: [{ text: 'Clear skies, Chimal.', end: true, do: (g) => g.quests.complete('starfall', { gold: 260, xp: 720, items: [['starfall_bow', 1], ['steel_arrow', 30]] }) }],
      },
    },
  },
  {
    id: 'tlali', rig: 'villager', name: 'Tlali', title: 'Cacao Farmer', spot: 'tlali', wander: 4,
    look: { skin: 0x9a6440, hair: 0x1a1a1a, hairStyle: 3, beard: false, cloth: 0xa86a3a, pants: 0x3a3a2a },
    barks: ['The pods are ripe and I cannot pick them.', 'Jaguars in my grove. Again.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('cacao') ? 'The pickers are back. Have some chocolate, I insist.' : 'Tlali. This is my grove, when the jaguars let me have it.',
        options: [
          { text: 'Jaguars?', next: 'cats', if: (g) => g.quests.done('westvoyage') && g.quests.stage('cacao') === 0 },
          { text: 'The jaguars are dealt with.', next: 'catsDone', if: (g) => g.quests.stage('cacao') === 20 },
          bye,
        ],
      },
      cats: {
        text: 'Since Balam went mad his cats roam everywhere. Two took my pickers\' goats, and now nobody will go into the grove. Kill four of them, anywhere, and the rest will learn.',
        options: [{ text: 'Four jaguars. Done.', end: true, do: (g) => g.quests.start('cacao') }, bye],
      },
      catsDone: {
        text: 'You smell like jaguar. Good. Here: the first chocolate of the harvest, and a little coin.',
        options: [{ text: 'Sweet.', end: true, do: (g) => g.quests.complete('cacao', { gold: 200, xp: 420, items: [['chocolate', 5], ['cacao', 6]] }) }],
      },
    },
  },
  ...([['yaotl', 'Yaotl', 0xe8e0c8, 'villager'], ['cuetla', 'Cuetla', 0x2a8a6a, 'townswoman'], ['malin', 'Malin', 0xa83a28, 'townsman']] as [string, string, number, string][]).map(([id, name, cloth, rig], i): NPCDef => ({
    id, name, spot: 'coastfolk', wander: 14, rig, look: { cloth, skin: [0x9a6440, 0xa06a48, 0x8a5a3a][i], hair: 0x1a1210, hairStyle: i + 1, beard: false, pants: 0x3a2a1a },
    barks: ['Have you tried the chocolate? With chilli. Trust me.', 'The ball game is on at the feast. You should watch.', 'My grandmother says the serpent used to bring the rain.', 'Don\'t go into the jungle at night.'],
  })),
  // ---- folk inside the towns' buildings
  ...([
    ['patron_a', 'Wat', 'Drinker', 'patron_0', 'townsman', 0x6a5a3a, ['Another round!', 'Rolf\'s stew is the best in the valley. Don\'t tell him I said so.', 'I saw wolves on the north road. Big ones.']],
    ['patron_b', 'Hild', 'Drover', 'patron_1', 'townswoman', 0x7a3a2a, ['Three days on the road. My feet are done.', 'Mind the barrow on the hill. Nobody comes back from there.']],
    ['patron_c', 'Osric', 'Farmhand', 'patron_2', 'villager', 0x4a5a3a, ['One more and then home. Probably.', 'Have you tried the dice? Rolf cheats. I think.']],
    ['patron_d', 'Brenna', 'Weaver', 'patron_3', 'townswoman', 0x3a4a6a, ['Warm in here, isn\'t it?', 'They say the Golden Legend is real. My grandmother swore it.']],
    ['bard_lute', 'Finn', 'Bard', 'bard', 'townsman', 0x8a2a5a, ['A song? A coin first, friend.', '♪ Oh the gold-hilted blade of the king long asleep... ♪', 'Every inn needs a song. This one needs a better audience.']],
    ['keep_guard_a', 'Sergeant Ada', 'Hall Guard', 'keep_guard_0', 'guard', 0x8a2a22, ['Mind your manners before the Lady.', 'Weapons stay sheathed in the hall.']],
    ['keep_guard_b', 'Roderic', 'Hall Guard', 'keep_guard_1', 'guard', 0x8a2a22, ['The Lady is busy. Be brief.', 'Long live the House of Highcrest.']],
    ['keep_guard_c', 'Tamsin', 'Door Warden', 'keep_guard_2', 'guard', 0x8a2a22, ['Welcome to the great hall.', 'Wipe your boots.']],
    ['keep_guard_d', 'Bertram', 'Door Warden', 'keep_guard_3', 'guard', 0x8a2a22, ['Quiet shift. I like quiet shifts.']],
    ['worshipper_a', 'Old Mabel', 'Worshipper', 'worshipper_0', 'elder', 0xd8d0b8, ['May the sun find you.', 'I come every morning. Fifty years now.']],
    ['worshipper_b', 'Piers', 'Novice', 'worshipper_1', 'villager', 0xe8dcb0, ['Sister Mirelle says I have the voice for hymns. I have the voice for sweeping.']],
    ['worshipper_c', 'Agnes', 'Pilgrim', 'worshipper_2', 'townswoman', 0x8a6a3a, ['I walked from Saltmere to pray here.', 'The light through those windows... worth every mile.']],
    ['carl_a', 'Bjorn', 'Housecarl', 'carl_0', 'guard', 0x2a4a7a, ['Skål!', 'The Jarl\'s mead is strong. So is the Jarl.']],
    ['carl_b', 'Gudrun', 'Shieldmaiden', 'carl_1', 'guard', 0x2a4a7a, ['I hear Rimehold stirs again.', 'Sit, eat. Winter is long.']],
    ['carl_c', 'Leif', 'Housecarl', 'carl_2', 'townsman', 0x5a4a3a, ['Eirik\'s verses get worse with every cup.', 'Pass the salmon.']],
  ] as [string, string, string, string, string, number, string[]][]).map(([id, name, title, spot, rig, cloth, barks], i): NPCDef => ({
    id, name, title, spot, wander: 1, rig,
    look: { cloth, skin: [0xe0ac80, 0xc89068, 0xf0c8a0, 0xa87050][i % 4], hair: [0x3a2a1a, 0x8a6a3a, 0x1a1a1a, 0xb8b0a0][i % 4], hairStyle: (i % 4) + 1, beard: rig !== 'townswoman' && i % 2 === 0, pants: 0x3a3028 },
    barks,
    dialogue: { start: { text: (g) => barks[Math.floor(g.time / 6) % barks.length], options: [{ text: 'Any news?', next: 'rumour' }, bye] }, rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }, bye] } },
  })),
  // ---- the Highcrest Pit
  {
    id: 'orsolya', rig: 'guard', name: 'Orsolya', title: 'Pit Master', spot: 'pitmaster', wander: 1,
    look: { skin: 0xc08860, hair: 0x1a1a1a, hairStyle: 3, beard: false, cloth: 0x6a2a20, pants: 0x3a2a1a },
    weapon: 'steel_greatsword',
    barks: ['Blood on the sand, coin in the purse!', 'The crowd wants a show.', 'Nobody dies in my Pit. Usually.'],
    dialogue: {
      start: {
        text: (g) => g.arena.wins >= BOUTS.length ? 'The Champion of the Pit! Back for more?' : g.arena.wins > 0 ? `Back again? You\'ve won ${g.arena.wins} of ${BOUTS.length} bouts. The crowd remembers you.` : 'Orsolya, master of the Highcrest Pit. Six bouts, each harder than the last. Win them all and you\'re Champion.',
        options: [
          { text: (g) => `Next bout: ${BOUTS[Math.min(g.arena.wins, BOUTS.length - 1)].name}`, next: 'bout', if: (g) => g.arena.wins < BOUTS.length },
          { text: 'I want a rematch.', next: 'rematch', if: (g) => g.arena.wins > 0 },
          { text: 'What are the rules?', next: 'rules' },
          bye,
        ],
      },
      bout: {
        text: (g) => { const b = BOUTS[g.arena.wins]; return `${b.name}. ${b.blurb} Purse: ${b.gold} gold. Ready?`; },
        options: [{ text: 'Open the gate.', end: true, do: (g) => { g.quests.start('pit'); g.arena.start(g.arena.wins); } }, { text: 'Not yet.', next: 'start' }],
      },
      rematch: {
        text: 'Pick your bout. The purse is smaller the second time, but the crowd still cheers.',
        options: [
          ...BOUTS.map((b, i): DOption => ({ text: b.name, end: true, if: (g) => g.arena.wins > i, do: (g) => g.arena.start(i) })),
          { text: 'Never mind.', next: 'start' },
        ],
      },
      rules: {
        text: 'Simple. Step into the ring, beat everything in it. Leave the ring and you forfeit. Get knocked down and you yield: no one dies in my Pit unless they\'re already dead. You fight at full strength, I see to that.',
        options: [{ text: 'Understood.', next: 'start' }],
      },
    },
  },
  // ---- Ironhold miners' camp
  {
    id: 'dunmar', rig: 'townsman', name: 'Dunmar', title: 'Mine Foreman', spot: 'dunmar', wander: 3,
    look: { skin: 0xd8a080, hair: 0x5a5a5a, hairStyle: 1, beard: true, cloth: 0x5a4a3a, pants: 0x3a3028 },
    merchant: { stock: [{ id: 'iron_ore', qty: 10 }, { id: 'silver_ore', qty: 4 }, { id: 'iron_ingot', qty: 6 }, { id: 'steel_ingot', qty: 3 }, { id: 'bread', qty: 4 }, { id: 'potion_health_minor', qty: 3 }],
      gold: 600, buys: ['misc', 'food', 'weapon', 'armor'] },
    barks: ['Forty years I worked that rock.', 'You hear it? Down there? No? Good.', 'Mind the rails.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('deephalls') === 30 ? 'You came back up. Nobody comes back up. Tell me.'
          : g.quests.done('deephalls') ? 'Ironhold\'s breathing again. Crews go down tomorrow.' : 'Dunmar. Foreman of Ironhold, for what that\'s worth now.',
        options: [
          trade('dunmar', 'Selling ore?'),
          { text: 'Why aren\'t you working the mine?', next: 'quest', if: (g) => g.quests.stage('deephalls') === 0 },
          { text: 'The thing in the deep is dead.', next: 'done', if: (g) => g.quests.stage('deephalls') === 30 },
          { text: 'What now for Ironhold?', next: 'gold', if: (g) => g.quests.done('deephalls') && g.quests.stage('goldseam') === 0 },
          { text: 'Five pieces of gold ore, as promised.', next: 'goldDone', if: (g) => g.quests.stage('goldseam') >= 10 && !g.quests.done('goldseam') && g.inv.count('gold_ore') >= 5 },
          bye,
        ],
      },
      quest: {
        text: 'We broke into an old gallery at the bottom. Something was asleep in there. Big. It ate the whole night shift and the goblins moved in after, like rats behind a dog. I want my mine back. Go down, find it, kill it.',
        options: [{ text: 'I\'ll go down.', end: true, do: (g) => g.quests.start('deephalls') }, bye],
      },
      done: {
        text: 'That tooth... gods. Then it\'s really over. Take this, it\'s my father\'s ring, and your pick of the first gold out of that hole.',
        options: [{ text: 'Thank you, Dunmar.', end: true, do: (g) => g.quests.complete('deephalls', { gold: 300, xp: 500, items: [['foremans_signet', 1]] }) }],
      },
      gold: {
        text: 'The old gallery where it slept runs with gold. Or so the night shift swore. Bring me five pieces of gold ore from down there and I\'ll stake the whole camp on it, and pay you like a partner.',
        options: [{ text: 'Five gold ore. Done.', end: true, do: (g) => { g.quests.start('goldseam'); if (g.inv.count('gold_ore') >= 5) g.quests.set('goldseam', 20); } }, bye],
      },
      goldDone: {
        text: 'Look at the colour of that. We\'re rich. Well, I\'m rich, and you\'re a little rich. Here.',
        options: [{ text: 'Pleasure doing business.', end: true, do: (g) => { g.inv.remove('gold_ore', 5); g.quests.complete('goldseam', { gold: 500, xp: 300, items: [['gold_ingot', 2]] }); } }],
      },
    },
  },
  {
    id: 'hesk', rig: 'townswoman', name: 'Hesk', title: 'Miner', spot: 'hesk', wander: 2,
    look: { skin: 0xe0ac80, hair: 0x2a1a10, hairStyle: 2, beard: false, cloth: 0x4a4a3a, pants: 0x3a3028 },
    weapon: 'iron_axe',
    barks: ['Three of mine are still down there.', 'Dunmar means well.', 'Don\'t whistle in the tunnels.'],
    dialogue: {
      start: {
        text: (g) => g.quests.done('lostshift') ? 'Thank you, again. I can sleep now.' : 'Hesk. Shift-leader. What\'s left of the shift.',
        options: [
          { text: 'What happened to your shift?', next: 'quest', if: (g) => g.quests.stage('lostshift') === 0 },
          { text: 'I found their tags.', next: 'done', if: (g) => !g.quests.done('lostshift') && g.inv.count('miner_tag') >= 3 },
          bye,
        ],
      },
      quest: {
        text: 'Brann, Olen and little Tamsin. They were working the lower drifts when it woke. Every miner wears a brass tag. If you find theirs... bring them to me. Their families should have something to bury.',
        options: [{ text: 'I\'ll look for them.', end: true, do: (g) => g.quests.start('lostshift') }, bye],
      },
      done: {
        text: 'Brann. Olen. Tamsin. ... Thank you. Their families will want you to have this. It isn\'t much.',
        options: [{ text: 'I\'m sorry for your loss.', end: true, do: (g) => { g.inv.remove('miner_tag', 3); g.quests.complete('lostshift', { gold: 150, xp: 300, items: [['potion_health', 2], ['amethyst', 1]] }); } }],
      },
    },
  },
  // ---- Ashvale
  {
    id: 'caddoc', rig: 'elder', name: 'Brother Caddoc', title: 'Wandering Priest', spot: 'caddoc', wander: 3,
    look: { skin: 0xc68858, hair: 0x9a9a9a, hairStyle: 0, beard: true, cloth: 0x5a4a3a, pants: 0x3a2a20 },
    barks: ['They are still here. Can you feel them?', 'Forty years. Forty years and the ash is still warm.', 'Rest, little ones. Rest.'],
    dialogue: {
      start: {
        text: (g) => g.quests.stage('ashvale') === 30 ? 'The air has changed. It is lighter. You did it, didn\'t you?' : 'Peace, traveller. Few come to Ashvale. Fewer leave without nightmares.',
        options: [
          { text: 'The Reeve is gone, and I have the keepsakes.', next: 'done', if: (g) => g.quests.stage('ashvale') === 30 },
          { text: 'What happened here?', next: 'story' },
          { text: 'How can I help?', next: 'quest', if: (g) => g.quests.stage('ashvale') === 0 },
          { text: 'You seem uneasy, Brother.', next: 'acolytes', if: (g) => g.quests.done('ashvale') && g.quests.stage('undying') >= 20 && g.quests.stage('acolytes') === 0 },
          { text: 'Six grave acolytes will dig no more graves.', next: 'acolytesDone', if: (g) => g.quests.stage('acolytes') === 20 },
          bye,
        ],
      },
      acolytes: {
        text: 'Figures in hoods, at night, in the graves south of here. They dig, and they chant, and what they dig up walks. Grave acolytes, servants of the thing in the black tower. I am too old to fight them. You are not. Six of them, and the dead of the south can sleep.',
        options: [{ text: 'I will see to it.', end: true, do: (g) => g.quests.start('acolytes') }, bye],
      },
      acolytesDone: {
        text: 'I felt it, each time. Like a held breath let go. Take these: the last of Ashvale\'s chapel silver, and my blessing, for what it is worth.',
        options: [{ text: 'It is worth a great deal.', end: true, do: (g) => g.quests.complete('acolytes', { gold: 320, xp: 600, items: [['silver_band', 1], ['potion_regen', 1], [randomGear(g.stats.level + 1, 1.5, 'rare'), 1]] }) }],
      },
      story: {
        text: 'A fever came to Ashvale. The Reeve, the man meant to protect them, barred the doors of the sick houses and set them alight, to save the rest. The fire took the rest too. He burned with them, in the chapel, and he has never stopped guarding his doors.',
        options: [{ text: 'How can I help?', next: 'quest', if: (g) => g.quests.stage('ashvale') === 0 }, { text: 'That is terrible.', next: 'start' }],
      },
      quest: {
        text: 'The dead hold on to small things. A toy, a locket. Gather four keepsakes from the ashes of the houses, and put down the Reeve in his chapel. Then I can say the rites, and they can finally go.',
        options: [{ text: 'I\'ll do it.', end: true, do: (g) => g.quests.start('ashvale') }, bye],
      },
      done: {
        text: 'Then let us begin. ... There. Did you hear it? Like a breath let out. Take this ring. It belonged to the Reeve\'s daughter. She would want someone kind to have it.',
        options: [{ text: 'Rest well, Ashvale.', end: true, do: (g) => { g.inv.remove('ashvale_memento', 4); if (g.inv.count('reeve_seal')) g.inv.remove('reeve_seal', 1); g.quests.complete('ashvale', { gold: 200, xp: 480, items: [['ring_ashvale', 1]] }); } }],
      },
    },
  },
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
    dialogue: {
      start: {
        text: (g) => g.quests.stage('ogres') === 20 ? 'Y-you did it? They\'re really dead?' : g.quests.done('ogres') ? 'I told Tilda about the cow. She laughed. Can you believe it?' : 'Oh! Sorry. I thought you were... never mind.',
        options: [
          { text: 'Thought I was what?', next: 'ogres', if: (g) => g.quests.stage('ogres') === 0 },
          { text: 'The ogres are dead.', next: 'ogresDone', if: (g) => g.quests.stage('ogres') === 20 },
          bye,
        ],
      },
      ogres: {
        text: 'An ogre. Two of them! They ate Daisy. Our cow. Whole! I was supposed to be watching her. They roam the hills, away from the roads. Please, if Tilda finds out I ran... Could you deal with them?',
        options: [{ text: 'I\'ll find them.', end: true, do: (g) => g.quests.start('ogres') }, bye],
      },
      ogresDone: {
        text: 'Thank you! It\'s not much, it\'s all my wages, and my grandad\'s ring. He\'d want someone brave to have it.',
        options: [{ text: 'Keep your wages, Jory.', end: true, do: (g) => g.quests.complete('ogres', { xp: 350, items: [['ring_vigor', 1]] }) },
          { text: 'Thank you, Jory.', end: true, do: (g) => g.quests.complete('ogres', { gold: 40, xp: 350, items: [['ring_vigor', 1]] }) }],
      },
    },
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
  'Dunmar\'s miners are camped outside Ironhold. Something drove them out of the deep. Something with teeth.',
  'Nobody goes near the Sunken Keep anymore. Folk say there\'s a stair under it that goes down forever.',
  'Highcrest, out west, still has the old Sun Knights\' walls. Lady Ysolde rules it with an iron hand.',
  'Orcs have come down from the north-west mountains. The Gorebrand clan, they call themselves.',
  'Don\'t follow green lights in the Mirefen. Not if you want to come back.',
  'Smugglers run mead and worse out of a den in the south-west hills. Black Tam\'s lot.',
  'There\'s an old monastery south of Oakvale, Sunfall. Burned a century ago. They say the abbot still walks there.',
  'Pages of some old chronicle keep turning up in odd places. The archivist in Highcrest pays for them.',
  'The Mirefen bog moss makes the strongest healing draughts, if you can stand the smell.',
  'Far to the north-east, past Thornwall, there\'s a hall called Frostholm. Hardy folk. They say their wells froze in summer.',
  'A giant has made camp east of Saltmere. Takes a cow a week, and nobody dares say no.',
  'Ashvale, in the far south-west, burned forty years back. They say the fires still glow at night.',
  'Hunters in the north speak of a wolf called Greymaw, big as a horse.',
  'Eirik the skald of Frostholm would sell his own boots for a bottle of Oakvale mead.',
];
