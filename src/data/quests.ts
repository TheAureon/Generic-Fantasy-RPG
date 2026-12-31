import type * as THREE from 'three';
import type { Game } from '../game/Game';
import type { EnemyType } from './enemies';

export interface QuestStage {
  text: string;
  marker?: (g: Game) => THREE.Vector3 | null;
}

export interface QuestDef {
  id: string;
  name: string;
  giver: string;
  summary: string;
  kind: 'main' | 'side' | 'misc';
  stages: Record<number, QuestStage>;
}

export type QuestEvent =
  | { type: 'kill'; enemy: EnemyType; unique?: string }
  | { type: 'pickup'; item: string }
  | { type: 'location'; id: string }
  | { type: 'door'; id: string };

const npc = (id: string) => (g: Game) => g.npcPos(id);
const poi = (id: string) => (g: Game) => g.poiPos(id);

export const CHART_GOAL = 20;

export const QUESTS: Record<string, QuestDef> = {
  ember: {
    id: 'ember', name: 'The Ember of Oakvale', giver: 'maren', kind: 'main',
    summary: 'Elder Maren fears the bandits of Redfang Hideout are after the Ember Amulet, a relic buried with the ancient lord of Hollowpeak Barrow. The dead have begun to stir.',
    stages: {
      10: { text: "Speak with Hunter Bram at his lodge north of Oakvale.", marker: npc('bram') },
      20: { text: 'Enter Hollowpeak Barrow in the northern mountains.', marker: poi('barrow') },
      30: { text: 'Find a way past the Claw Door.', marker: (g) => g.chestPos('barrow_keychest') },
      40: { text: 'Defeat the Hollowpeak Lord.', marker: (g) => g.enemyPos('barrow_lord') },
      50: { text: 'Claim the Ember Amulet from the altar.', marker: (g) => g.pickupPos('ember_amulet') },
      60: { text: 'Return to Elder Maren in Oakvale.', marker: npc('maren') },
      100: { text: 'Oakvale is safe. The Ember is yours to bear.' },
    },
  },
  wolves: {
    id: 'wolves', name: 'Wolves at the Door', giver: 'tilda', kind: 'side',
    summary: 'Farmer Tilda of Brightfield Farms has lost sheep to wolves. She wants the packs thinned out.',
    stages: {
      10: { text: 'Kill wolves near Oakvale', marker: poi('farms') },
      20: { text: 'Return to Tilda at Brightfield Farms.', marker: npc('tilda') },
      100: { text: 'The farms are safer now.' },
    },
  },
  bandits: {
    id: 'bandits', name: "Redfang's Bounty", giver: 'holt', kind: 'side',
    summary: 'Captain Holt has put a bounty on Varek Redfang, leader of the bandits terrorising the western road.',
    stages: {
      10: { text: 'Kill Varek Redfang at Redfang Hideout.', marker: poi('banditcamp') },
      20: { text: 'Return to Captain Holt in Oakvale.', marker: npc('holt') },
      100: { text: 'The bounty on Varek Redfang has been paid.' },
    },
  },
  heirloom: {
    id: 'heirloom', name: "Rolf's Heirloom", giver: 'rolf', kind: 'side',
    summary: "Rolf the innkeeper left his late wife's silver ring at the Shrine of the Still Water. Now skeletons haunt the shrine.",
    stages: {
      10: { text: 'Retrieve the silver ring from the Shrine of the Still Water.', marker: poi('lakeshrine') },
      20: { text: 'Return the ring to Rolf at the Sleeping Boar.', marker: npc('rolf') },
      100: { text: 'Rolf has his ring back.' },
    },
  },
  troll: {
    id: 'troll', name: 'The Frostjaw', giver: 'bram', kind: 'side',
    summary: 'A monstrous troll called Frostjaw has been mauling hunters in the north-western snowfields.',
    stages: {
      10: { text: 'Slay Frostjaw at Frostjaw Hollow.', marker: poi('trolllair') },
      20: { text: 'Return to Bram at his lodge.', marker: npc('bram') },
      100: { text: 'Frostjaw is dead.' },
    },
  },
  brood: {
    id: 'brood', name: 'Webwood Infestation', giver: 'ilsa', kind: 'side',
    summary: 'Ilsa the alchemist wants the giant spiders of Webwood Thicket dealt with. A Broodmother is spawning them.',
    stages: {
      10: { text: 'Slay the Broodmother in Webwood Thicket.', marker: poi('spidergrove') },
      20: { text: 'Return to Ilsa in Oakvale.', marker: npc('ilsa') },
      100: { text: 'The Webwood is quiet again.' },
    },
  },
  vessa: {
    id: 'vessa', name: 'The Hand of V.', giver: 'maren', kind: 'main',
    summary: 'The bandit letter was signed "V." Elder Maren believes it was Vessa, an exiled necromancer, and that she has made her lair in a crypt beneath the Sunken Keep ruins in the south-west.',
    stages: {
      10: { text: 'Search the Sunken Keep Ruins for a way below.', marker: poi('oldruins') },
      20: { text: 'Find Vessa in the Sunken Crypt.', marker: (g) => g.enemyPos('vessa') },
      30: { text: 'Return to Elder Maren.', marker: npc('maren') },
      100: { text: 'Vessa is dead and her thralls rest at last.' },
    },
  },
  skyrend: {
    id: 'skyrend', name: 'Skyrend', giver: 'bram', kind: 'side',
    summary: 'A wyvern called Skyrend has been seen circling the Frostpeaks, snatching elk and travellers alike. Bram wants it brought down. Arrows and spells will force it to land.',
    stages: {
      10: { text: 'Hunt Skyrend in the northern foothills.', marker: (g) => g.enemyPos('skyrend') ?? g.poiPos('barrow') },
      20: { text: 'Bring news of Skyrend\'s death to Bram.', marker: npc('bram') },
      100: { text: 'Skyrend has fallen. The skies are clear.' },
    },
  },
  goblins: {
    id: 'goblins', name: 'Teeth in the Nets', giver: 'fenna', kind: 'side',
    summary: 'Goblins from Gnarlroot Warren, south of Saltmere, raid the fishers\' nets and drying racks. Their self-styled king, Snagtooth, leads them.',
    stages: {
      10: { text: 'Slay Snagtooth at Gnarlroot Warren.', marker: poi('gnarlroot') },
      20: { text: 'Return to Fenna in Saltmere.', marker: npc('fenna') },
      100: { text: 'The nets of Saltmere are safe again.' },
    },
  },
  shores: {
    id: 'shores', name: 'Restless Shores', giver: 'aldric', kind: 'side',
    summary: 'Brother Aldric says three old wayshrines around the lake have been defiled, and drowned spirits gather at them. Clear the spirits away, then pray at each shrine to reconsecrate it.',
    stages: {
      10: { text: 'Reconsecrate the lake wayshrines', marker: (g) => g.nextWayshrine() },
      20: { text: 'Return to Brother Aldric in Saltmere.', marker: npc('aldric') },
      100: { text: 'The shores of Mirrorlake are at peace.' },
    },
  },
  silver: {
    id: 'silver', name: 'Silver for Saltmere', giver: 'oswin', kind: 'side',
    summary: 'Oswin the trader needs silver to mend the hamlet\'s chapel bell. Silver ore can be mined at Ironhold Mine and smelted at a forge.',
    stages: {
      10: { text: 'Bring 3 silver ingots to Oswin.', marker: (g) => (g.inv.count('silver_ingot') >= 3 ? g.npcPos('oswin') : g.poiPos('ironhold')) },
      100: { text: 'Saltmere\'s bell rings again.' },
    },
  },
  rift: {
    id: 'rift', name: 'The Cinder Rift', giver: 'holt', kind: 'side',
    summary: 'Fire and smoke pour from a fissure in the north-eastern hills. Captain Holt\'s scouts saw demons. Something is holding the Rift open.',
    stages: {
      10: { text: 'Close the Cinder Rift by slaying whatever guards it.', marker: (g) => g.enemyPos('malgrath') ?? g.poiPos('cinderrift') },
      20: { text: 'Report to Captain Holt.', marker: npc('holt') },
      100: { text: 'The Rift has gone cold.' },
    },
  },
  // ---------------------------------------------------------- expansion 3
  legend: {
    id: 'legend', name: 'The Golden Legend', giver: 'maren', kind: 'main',
    summary: 'Among Vessa\'s papers, Elder Maren found a name: Aurelian, the first Sun Knight, whose tale is told in the old chronicle called the Golden Legend. Vessa meant to wake him from beneath Thornwall Keep as the Pale King. Even with Vessa dead, the dead knights are stirring. Archivist Edda of Highcrest knows the old tale.',
    stages: {
      10: { text: 'Travel west to Highcrest and speak with Archivist Edda.', marker: npc('edda') },
      20: { text: 'Recover the Sunstone from Sunfall Monastery.', marker: (g) => g.pickupPos('sunstone') ?? g.poiPos('sunfall') },
      30: { text: 'Bring the Sunstone to Archivist Edda.', marker: npc('edda') },
      40: { text: 'Enter Thornwall Keep in the north-eastern mountains.', marker: poi('thornwall') },
      50: { text: 'Defeat Aurelian, the Pale King.', marker: (g) => g.enemyPos('pale_king') },
      60: { text: 'Return to Lady Ysolde in Highcrest.', marker: npc('ysolde') },
      100: { text: 'Aurelian rests. A new name has been written into the Golden Legend: yours.' },
    },
  },
  undying: {
    id: 'undying', name: 'The Undying', giver: 'edda', kind: 'main',
    summary: 'Aurelian is at rest, but the oath that raised him is older than Vessa. In the Pale King\'s crown Archivist Edda found the name of the one who taught her: Malthas the Undying, a lich who has waited four hundred years in his black tower of Duskspire, south of Oakvale.',
    stages: {
      10: { text: 'Hear Archivist Edda out.', marker: npc('edda') },
      20: { text: 'Destroy the three Oathbound Wardens at their black obelisks', marker: (g) => wardenMarker(g) },
      30: { text: 'Bring the broken oath-sigils to Archivist Edda in Highcrest.', marker: npc('edda') },
      40: { text: 'Carry the Dawn Lantern to Duskspire, south of Oakvale, and enter the tower.', marker: poi('duskspire') },
      50: { text: 'Climb Duskspire and destroy Malthas the Undying.', marker: (g) => g.enemyPos('malthas') },
      60: { text: 'Return to Lady Ysolde in Highcrest.', marker: npc('ysolde') },
      100: { text: 'The Undying is ended. Dawn comes to Duskspire for the first time in four hundred years.' },
    },
  },
  acolytes: {
    id: 'acolytes', name: 'Ashes to Ashes', giver: 'caddoc', kind: 'side',
    summary: 'Brother Caddoc has seen hooded figures digging in the graves around Ashvale: grave acolytes of the lich, raising the dead to serve him. He asks you to put an end to six of them.',
    stages: {
      10: { text: 'Destroy grave acolytes. They gather at the black obelisks and around Duskspire', marker: poi('duskspire') },
      20: { text: 'Return to Brother Caddoc at Ashvale.', marker: npc('caddoc') },
      100: { text: 'The graves of the south are quiet again.' },
    },
  },
  blackoath: {
    id: 'blackoath', name: 'Knights of the Black Oath', giver: 'corvin', kind: 'side',
    summary: 'Captain Corvin has lost two patrols to dead knights in black plate: Oath-Knights, sworn to the lich. He wants four of them put down.',
    stages: {
      10: { text: 'Destroy Oath-Knights. They guard Duskspire and walk its halls', marker: poi('duskspire') },
      20: { text: 'Report to Captain Corvin in Highcrest.', marker: npc('corvin') },
      100: { text: 'The Oath-Knights have learned that Highcrest bites back.' },
    },
  },
  orcs: {
    id: 'orcs', name: 'Smoke on the Border', giver: 'ysolde', kind: 'side',
    summary: 'Orc raiders of the Gorebrand clan have been burning Highcrest\'s outlying farms. Lady Ysolde wants their warlord, Ugrak, dead.',
    stages: {
      10: { text: 'Slay Ugrak Gorebrand at the Gorebrand Warcamp.', marker: (g) => g.enemyPos('ugrak') ?? g.poiPos('warcamp') },
      20: { text: 'Return to Lady Ysolde in Highcrest.', marker: npc('ysolde') },
      100: { text: 'The Gorebrand clan is broken.' },
    },
  },
  paleknights: {
    id: 'paleknights', name: 'Knights of Ash', giver: 'corvin', kind: 'side',
    summary: 'Pale Knights - the risen Sun Knights of old - ride the roads at night. Captain Corvin of Highcrest wants five of them put down.',
    stages: {
      10: { text: 'Destroy Pale Knights', marker: poi('thornwall') },
      20: { text: 'Return to Captain Corvin in Highcrest.', marker: npc('corvin') },
      100: { text: 'The roads are a little safer at night.' },
    },
  },
  hag: {
    id: 'hag', name: 'The Mire Hag', giver: 'mirelle', kind: 'side',
    summary: 'Sister Mirelle says children from the eastern farms have been lured into the Mirefen by a hag called Morwen. She asks you to end the witch.',
    stages: {
      10: { text: 'Slay Morwen the Mire Hag in Mirefen Bog.', marker: (g) => g.enemyPos('morwen') ?? g.poiPos('mirefen') },
      20: { text: 'Return to Sister Mirelle in Highcrest.', marker: npc('mirelle') },
      100: { text: 'Morwen is dead. The bog is only a bog again.' },
    },
  },
  smugglers: {
    id: 'smugglers', name: 'Stolen Goods', giver: 'odo', kind: 'side',
    summary: 'Odo\'s wagons keep vanishing on the south road. He blames Black Tam\'s smugglers at Blackwater Den, who stole his ledger along with the cargo.',
    stages: {
      10: { text: 'Kill Black Tam at Blackwater Den and recover Odo\'s ledger.', marker: (g) => g.enemyPos('black_tam') ?? g.poiPos('blackwater') },
      20: { text: 'Return the ledger to Odo in Oakvale.', marker: npc('odo') },
      100: { text: 'Odo\'s wagons roll safely again.' },
    },
  },
  lostHunter: {
    id: 'lostHunter', name: 'The Lost Hunter', giver: 'bram', kind: 'side',
    summary: 'Bram\'s friend Wenn went after a white stag in the Frostpeaks weeks ago and never came back.',
    stages: {
      10: { text: 'Search for Wenn at his last camp in the Frostpeaks.', marker: (g) => g.pickupPos('wenn_journal') ?? g.poiPos('wenncamp') },
      20: { text: 'Bring Wenn\'s journal to Bram.', marker: npc('bram') },
      100: { text: 'Bram knows what became of his friend.' },
    },
  },
  herbs: {
    id: 'herbs', name: 'Ilsa\'s Remedy', giver: 'ilsa', kind: 'side',
    summary: 'A fever is going around Oakvale. Ilsa needs fresh herbs to brew a remedy: 8 redbloom from the meadows and 4 capcrown mushrooms from the forests.',
    stages: {
      10: { text: 'Gather 8 redbloom and 4 capcrown for Ilsa.', marker: (g) => (g.inv.count('redbloom') >= 8 && g.inv.count('capcrown') >= 4 ? g.npcPos('ilsa') : null) },
      100: { text: 'The fever has broken.' },
    },
  },
  courier: {
    id: 'courier', name: 'A Parcel for Greta', giver: 'pell', kind: 'side',
    summary: 'Pell, the Highcrest trader, needs a heavy parcel delivered to Greta the smith in Oakvale.',
    stages: {
      10: { text: 'Deliver the sealed parcel to Greta in Oakvale.', marker: npc('greta') },
      100: { text: 'The parcel was delivered.' },
    },
  },
  pages: {
    id: 'pages', name: 'Pages of the Legend', giver: 'edda', kind: 'misc',
    summary: 'The pages of the Golden Legend were scattered when Sunfall fell. Archivist Edda will pay well for every one returned, and more for the full set.',
    stages: {
      10: { text: 'Find the lost pages of the Golden Legend' },
      20: { text: 'Bring the pages to Archivist Edda in Highcrest.', marker: npc('edda') },
      100: { text: 'The Golden Legend is whole again.' },
    },
  },
  crystals: {
    id: 'crystals', name: 'Vitality Crystals', giver: 'ilsa', kind: 'misc',
    summary: 'Vitality Crystals are scattered across the land. Each one permanently strengthens your body.',
    stages: {
      10: { text: 'Find Vitality Crystals' },
      100: { text: 'You have found every Vitality Crystal.' },
    },
  },
  stones: {
    id: 'stones', name: 'The Warden Stones', giver: 'maren', kind: 'misc',
    summary: 'The ancient Warden Stones lie north-west of Oakvale. Each grants a different blessing.',
    stages: {
      10: { text: 'Visit the Warden Stones and choose a blessing.', marker: poi('stones') },
      100: { text: 'You have received a Warden blessing.' },
    },
  },
  // ---------------------------------------------------------- expansion 4: the frozen north
  rimebound: {
    id: 'rimebound', name: 'The Rimebound King', giver: 'sigrun', kind: 'side',
    summary: 'Jarl Sigrun of Frostholm says the wells freeze in summer and the dead walk down from Rimehold Barrow at night. Hrodmar, the first king of the north, has woken in his tomb, and his Heart of Winter feeds the cold.',
    stages: {
      10: { text: 'Enter Rimehold Barrow, west of Frostholm.', marker: poi('rimehold') },
      20: { text: 'Defeat Hrodmar the Rimebound.', marker: (g) => g.enemyPos('hrodmar') },
      30: { text: 'Take the Heart of Winter from Hrodmar\'s altar.', marker: (g) => g.pickupPos('heart_of_winter') },
      40: { text: 'Bring the Heart of Winter to Jarl Sigrun in Frostholm.', marker: npc('sigrun') },
      100: { text: 'The Rimebound King sleeps again. Frostholm\'s wells run clear.' },
    },
  },
  greymaw: {
    id: 'greymaw', name: 'The Wolf-King', giver: 'ragna', kind: 'side',
    summary: 'Ragna the huntress has tracked Greymaw, a wolf the size of a horse, to the snowfields west of Frostholm. She wants his pelt, and she wants him gone.',
    stages: {
      10: { text: 'Hunt down Greymaw in the snowfields south-west of Frostholm.', marker: (g) => g.enemyPos('greymaw') },
      20: { text: 'Bring Greymaw\'s pelt to Ragna in Frostholm.', marker: npc('ragna') },
      100: { text: 'Greymaw\'s pelt hangs in Ragna\'s yard.' },
    },
  },
  coldforge: {
    id: 'coldforge', name: 'Salt for the Forge', giver: 'ulf', kind: 'side',
    summary: 'Ulf, the smith of Frostholm, quenches his blades in frost salts. His stock has run dry. Ice wolves, imps and the rimebound dead all carry them.',
    stages: {
      10: { text: 'Bring 5 Frost Salts to Ulf in Frostholm.', marker: npc('ulf') },
      100: { text: 'Ulf\'s forge is hissing again.' },
    },
  },
  skald: {
    id: 'skald', name: 'A Taste of the South', giver: 'eirik', kind: 'misc',
    summary: 'Eirik the skald of Frostholm swears Oakvale mead is the finest drink in the land, and he has not tasted it in ten years.',
    stages: {
      10: { text: 'Bring 3 bottles of mead to Eirik in Frostholm. Rolf sells it in Oakvale.', marker: npc('eirik') },
      100: { text: 'Eirik has his mead, and a new song about you.' },
    },
  },
  wightcull: {
    id: 'wightcull', name: 'Cold Watch', giver: 'torvald', kind: 'side',
    summary: 'Captain Torvald\'s guards are exhausted by the rimebound dead that come down to Frostholm at night.',
    stages: {
      10: { text: 'Destroy rimebound dead around Frostholm and Rimehold' },
      20: { text: 'Report to Captain Torvald in Frostholm.', marker: npc('torvald') },
      100: { text: 'Frostholm\'s guards sleep a little easier.' },
    },
  },
  giant: {
    id: 'giant', name: 'The Giant\'s Toll', giver: 'fenna', kind: 'side',
    summary: 'A giant called Old Grumbold has made his home east of Saltmere and takes a cow from the village every week as his "toll". Fenna wants it stopped.',
    stages: {
      10: { text: 'Defeat Old Grumbold at Grumbold\'s Rest, east of Saltmere.', marker: poi('giantsrest') },
      20: { text: 'Return to Fenna in Saltmere.', marker: npc('fenna') },
      100: { text: 'Saltmere keeps its cattle.' },
    },
  },
  ashvale: {
    id: 'ashvale', name: 'Embers of Ashvale', giver: 'caddoc', kind: 'side',
    summary: 'Ashvale burned forty years ago, and its people have never rested. Brother Caddoc believes that if their keepsakes are gathered and the Reeve who locked the doors is put down, the village can finally sleep.',
    stages: {
      10: { text: 'Gather keepsakes from the ashes of Ashvale', marker: (g) => g.nearestPickup('ashvale_memento') },
      20: { text: 'Destroy the Ashen Reeve in the burned chapel.', marker: (g) => g.enemyPos('reeve') ?? g.poiPos('ashvale') },
      30: { text: 'Return to Brother Caddoc.', marker: npc('caddoc') },
      100: { text: 'The fires of Ashvale have gone out at last.' },
    },
  },
  legends: {
    id: 'legends', name: 'Legends of the Wild', giver: 'bram', kind: 'side',
    summary: 'Bram keeps a ledger of five beasts that hunters only whisper about. His father hunted them and never caught one. Bring them down and Bram will give you his father\'s bow.',
    stages: {
      10: { text: 'Slay the five legends in Bram\'s ledger', marker: (g) => {
        let best: THREE.Vector3 | null = null, bd = 1e9;
        for (const [u, poiId] of LEGENDS) {
          if (g.flags[`legend_${u}`]) continue;
          const p = g.poiPos(poiId); if (!p) continue;
          const d = Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z);
          if (d < bd) { bd = d; best = p; }
        }
        return best;
      } },
      20: { text: 'Return to Bram at his hunting lodge.', marker: npc('bram') },
      100: { text: 'The legends of the wild are legends no longer.' },
    },
  },
  pilgrim: {
    id: 'pilgrim', name: "The Pilgrim's Road", giver: 'mirelle', kind: 'side',
    summary: 'Sister Mirelle asks you to walk the old pilgrim road of the Sun Knights and pray at its three holy places: the Shrine of the Still Water, the Warden Stones and the ruined chapel of Sunfall Monastery.',
    stages: {
      10: { text: 'Pray at the three holy places of the pilgrim road', marker: (g) => {
        let best: THREE.Vector3 | null = null, bd = 1e9;
        for (const id of PILGRIM_SHRINES) {
          if (g.flags[`pilgrim_${id}`]) continue;
          const p = g.poiPos(id); if (!p) continue;
          const d = Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z);
          if (d < bd) { bd = d; best = p; }
        }
        return best;
      } },
      20: { text: 'Return to Sister Mirelle in Highcrest.', marker: npc('mirelle') },
      100: { text: 'You walked the pilgrim road, as the Sun Knights once did.' },
    },
  },
  nightwatch: {
    id: 'nightwatch', name: 'The Night Watch', giver: 'corvin', kind: 'side',
    summary: 'Captain Corvin says shades drift out of the ruins after dark and his watchmen will not go near them. He wants them destroyed.',
    stages: {
      10: { text: 'Destroy shades. They walk the ruins and standing stones at night', marker: poi('stones') },
      20: { text: 'Report to Captain Corvin in Highcrest.', marker: npc('corvin') },
      100: { text: 'The Highcrest watch sleeps a little easier.' },
    },
  },
  ogres: {
    id: 'ogres', name: 'Ogre Country', giver: 'jory', kind: 'side',
    summary: 'Jory, Tilda\'s farmhand, saw two hill ogres eat a cow whole. He is too scared to tell Tilda. He begs you to deal with the ogres roaming the hills.',
    stages: {
      10: { text: 'Kill hill ogres in the wild hills' },
      20: { text: 'Tell Jory at Brightfield Farms.', marker: npc('jory') },
      100: { text: 'Jory can sleep again. Mostly.' },
    },
  },
  cellar: {
    id: 'cellar', name: 'Rats!', giver: 'rolf', kind: 'misc',
    summary: 'Rolf swears giant rats are coming up from the old tunnels under the hills and eating his cheese. He will pay a bounty on their tails.',
    stages: {
      10: { text: 'Kill giant rats. They nest in barrows and crypts', marker: poi('barrow') },
      20: { text: 'Bring the good news to Rolf at the Sleeping Boar.', marker: npc('rolf') },
      100: { text: 'The Sleeping Boar\'s cheese is safe.' },
    },
  },
  hammer: {
    id: 'hammer', name: "Greta's Hammer", giver: 'greta', kind: 'side',
    summary: 'A goblin called Nibs the Quick slipped into Greta\'s forge and stole the hammer her master left her. She has heard he is hiding in the Sunken Keep Ruins.',
    stages: {
      10: { text: 'Find Nibs the Quick at the Sunken Keep Ruins.', marker: (g) => g.enemyPos('nibs') ?? g.poiPos('oldruins') },
      20: { text: 'Return the hammer to Greta in Oakvale.', marker: npc('greta') },
      100: { text: 'Greta\'s hammer rings on the anvil again.' },
    },
  },
  orders: {
    id: 'orders', name: 'Sealed Orders', giver: 'holt', kind: 'side',
    summary: 'Captain Holt needs sealed orders carried north to Captain Torvald of Frostholm, and an answer brought back. The roads are too dangerous for his runners.',
    stages: {
      10: { text: 'Deliver the sealed orders to Captain Torvald in Frostholm.', marker: npc('torvald') },
      20: { text: 'Bring Torvald\'s reply back to Captain Holt in Oakvale.', marker: npc('holt') },
      100: { text: 'Oakvale and Frostholm stand together.' },
    },
  },
  heretics: {
    id: 'heretics', name: 'False Prophets', giver: 'ysolde', kind: 'side',
    summary: 'Hedge-priests are preaching to the bandit gangs, mending their wounds and blessing their raids. Lady Ysolde wants them silenced before the gangs grow bold.',
    stages: {
      10: { text: 'Slay hedge-priests among the bandit gangs', marker: poi('banditcamp') },
      20: { text: 'Return to Lady Ysolde in Highcrest.', marker: npc('ysolde') },
      100: { text: 'The bandits pray to no one now.' },
    },
  },
  charting: {
    id: 'charting', name: 'Charting the Realm', giver: 'odo', kind: 'misc',
    summary: `Odo wants to sell proper maps, and for that he needs someone who has been everywhere. Discover ${CHART_GOAL} places across the realm.`,
    stages: {
      10: { text: `Discover ${CHART_GOAL} places` },
      20: { text: 'Bring your notes to Odo in Oakvale.', marker: npc('odo') },
      100: { text: 'Odo\'s maps now bear your name in small letters.' },
    },
  },
  deephalls: {
    id: 'deephalls', name: 'The Deep Halls', giver: 'dunmar', kind: 'side',
    summary: 'Ironhold Mine was abandoned when something huge woke in its lowest gallery. Foreman Dunmar wants his mine back.',
    stages: {
      10: { text: 'Enter Ironhold Mine.', marker: poi('ironhold') },
      20: { text: 'Find what drove the miners out, deep in the mine.', marker: (g) => g.enemyPos('maw') },
      30: { text: 'Bring news to Foreman Dunmar at the miners\' camp.', marker: npc('dunmar') },
      100: { text: 'Ironhold Mine is open again.' },
    },
  },
  lostshift: {
    id: 'lostshift', name: 'The Lost Shift', giver: 'hesk', kind: 'side',
    summary: 'Three of Hesk\'s shift never came out of Ironhold. She asks you to bring back their brass tags, so their families can stop waiting.',
    stages: {
      10: { text: 'Find the miners\' tags in Ironhold Mine', marker: (g) => g.nearestPickup('miner_tag') ?? g.poiPos('ironhold') },
      20: { text: 'Return the tags to Hesk.', marker: npc('hesk') },
      100: { text: 'Three families know now.' },
    },
  },
  goldseam: {
    id: 'goldseam', name: 'A Seam of Gold', giver: 'dunmar', kind: 'misc',
    summary: 'With the Maw gone, Dunmar wants proof the deep gold seam is real before he sends his crews down. Bring him five pieces of gold ore.',
    stages: {
      10: { text: 'Mine 5 gold ore from the deep veins of Ironhold.', marker: poi('ironhold') },
      20: { text: 'Bring the gold ore to Dunmar.', marker: npc('dunmar') },
      100: { text: 'Ironhold has struck gold.' },
    },
  },
  voyage: {
    id: 'voyage', name: 'Across the Jade Sea', giver: 'captain_ysra', kind: 'side',
    summary: 'Captain Ysra of the Swallow sails from Saltmere to the Jade Isles, far to the east, and offered you passage.',
    stages: {
      10: { text: 'Sail with Captain Ysra to the Jade Isles.', marker: npc('captain_ysra') },
      20: { text: 'Find Shen, the harbourmaster of Lantern Harbour.', marker: npc('shen') },
      100: { text: 'You have reached the Jade Isles.' },
    },
  },
  oniraid: {
    id: 'oniraid', name: 'Red Horns at Harvest', giver: 'hiro', kind: 'side',
    summary: 'Oni from the camp on the eastern hill burned Hiro\'s rice fields. Their chief, Akaoni the Red, carries an iron club bigger than a man.',
    stages: {
      10: { text: 'Kill Akaoni the Red at the oni camp.', marker: (g) => g.enemyPos('akaoni') ?? g.isles.marks.oni },
      20: { text: 'Tell Hiro that Akaoni is dead.', marker: npc('hiro') },
      100: { text: 'The fields will be planted again.' },
    },
  },
  kumiho: {
    id: 'kumiho', name: 'Nine Tails', giver: 'tama', kind: 'side',
    summary: 'A thousand-year-old fox with nine tails haunts the old fox shrine at night. Tama believes it cursed the Fenghuang.',
    stages: {
      10: { text: 'Slay the Kumiho at the fox shrine. It only appears at night.', marker: (g) => g.isles.marks.foxshrine },
      20: { text: 'Return to Tama on Shrine Hill.', marker: npc('tama') },
      100: { text: 'The fox shrine is quiet.' },
    },
  },
  fenghuang: {
    id: 'fenghuang', name: 'Wings of Ash', giver: 'shen', kind: 'side',
    summary: 'The Fenghuang, guardian fire-bird of Ember Peak, has been filled with ash by the fox\'s curse and burns everything near it.',
    stages: {
      10: { text: 'Bring the Ashen Fenghuang down on Ember Peak.', marker: (g) => g.enemyPos('fenghuang') ?? g.isles.marks.peak },
      20: { text: 'Return to Shen in Lantern Harbour.', marker: npc('shen') },
      100: { text: 'The fire on Ember Peak has gone out.' },
    },
  },
  qilin: {
    id: 'qilin', name: 'Hoofprints of Light', giver: 'tama', kind: 'misc',
    summary: 'A qilin walks Shrine Hill by the pagoda. It blesses those who come quietly and bow.',
    stages: {
      10: { text: 'Find the qilin by the pagoda on Shrine Hill and bow to it. Do not run.', marker: (g) => g.isles.marks.shrine },
      100: { text: 'The qilin blessed you.' },
    },
  },
  westvoyage: {
    id: 'westvoyage', name: 'Beyond the Western Sea', giver: 'captain_ysra', kind: 'side',
    summary: 'Captain Ysra sometimes sails west, past where the charts go blank, to a jungle coast called the Sunscale Coast.',
    stages: {
      10: { text: 'Sail west with Captain Ysra to the Sunscale Coast.', marker: npc('captain_ysra') },
      20: { text: 'Find Itza, the elder of Tecalli.', marker: npc('itza') },
      100: { text: 'You have reached the Sunscale Coast.' },
    },
  },
  ixcoatl: {
    id: 'ixcoatl', name: 'The Feathered Storm', giver: 'itza', kind: 'side',
    summary: 'Ixcoatl, the plumed serpent who guarded the Pyramid of the Sun, was burned by a fallen star and now rains fire on anyone who climbs the steps.',
    stages: {
      10: { text: 'Climb the Pyramid of the Sun and defeat Ixcoatl when it lands on the summit.', marker: (g) => g.enemyPos('ixcoatl') ?? g.coast.marks.pyramid },
      20: { text: 'Return to Elder Itza in Tecalli.', marker: npc('itza') },
      100: { text: 'The rains have come back to the Sunscale Coast.' },
    },
  },
  balam: {
    id: 'balam', name: 'Claws of Balam', giver: 'nakum', kind: 'side',
    summary: 'Balam, lord of the jaguar knights, drank from a fallen star and thinks he is a god. His knights and his cats follow him.',
    stages: {
      10: { text: 'Kill Balam at the Jaguar Lodge, east of Tecalli.', marker: (g) => g.enemyPos('balam') ?? g.coast.marks.lodge },
      20: { text: 'Tell Nakum that Balam is dead.', marker: npc('nakum') },
      100: { text: 'Balam is free of the star.' },
    },
  },
  cenote: {
    id: 'cenote', name: 'The Drowned Well', giver: 'ixel', kind: 'side',
    summary: 'An old ahuizotl, big as a bull, lives in the cenote west of Tecalli with its brood. It took Ixel\'s brother.',
    stages: {
      10: { text: 'Kill the Old Ahuizotl at the Drowned Cenote.', marker: (g) => g.enemyPos('old_ahuizotl') ?? g.coast.marks.cenote },
      20: { text: 'Return to Ixel on the beach.', marker: npc('ixel') },
      100: { text: 'The cenote is safe again.' },
    },
  },
  starfall: {
    id: 'starfall', name: 'When Stars Fall', giver: 'chimal', kind: 'side',
    summary: 'Star demons climb out of fallen stars around the old watch-tower in the north-west, and walk only at night.',
    stages: {
      10: { text: 'Destroy star demons around the Star-Watchers\' Tower. They walk at night', marker: (g) => g.coast.marks.observatory },
      20: { text: 'Return to Chimal in Tecalli.', marker: npc('chimal') },
      100: { text: 'Chimal is back at his tower.' },
    },
  },
  cacao: {
    id: 'cacao', name: 'Bitter Harvest', giver: 'tlali', kind: 'misc',
    summary: 'Jaguars prowl Tlali\'s cacao grove and her pickers will not go in.',
    stages: {
      10: { text: 'Kill jaguars in the jungle', marker: (g) => g.coast.marks.cacao },
      20: { text: 'Return to Tlali at the cacao grove.', marker: npc('tlali') },
      100: { text: 'The cacao harvest is in.' },
    },
  },
  hydra: {
    id: 'hydra', name: 'Heads You Lose', giver: 'ilsa', kind: 'side',
    summary: 'Ilsa\'s herb-gatherers have stopped going to Mirefen Bog. Something with many heads lives in the drowned hollow past Morwen\'s hut, and it grows two back for every one you cut.',
    stages: {
      10: { text: 'Slay the Mirefen Hydra. Bring fire: burn each stump before it regrows.', marker: (g) => g.enemyPos('hydra') ?? g.poiPos('mirefen') },
      20: { text: 'Tell Ilsa the hydra is dead.', marker: npc('ilsa') },
      100: { text: 'The bog is safe for herb-gatherers again.' },
    },
  },
  whiskers: {
    id: 'whiskers', name: 'The One That Got Away', giver: 'fenna', kind: 'side',
    summary: 'Old Whiskers, a catfish as long as a boat, has broken the lines of three generations of Saltmere fishers. He lives under the south pier and feeds at night.',
    stages: {
      10: { text: 'Catch Old Whiskers off the end of Saltmere\'s south pier, at night.', marker: (g) => g.fishing.spots.find((s) => s.id === 'fish_pier')?.stand ?? null },
      20: { text: 'Show Old Whiskers to Fenna.', marker: npc('fenna') },
      100: { text: 'Old Whiskers is caught at last.' },
    },
  },
  fishfeast: {
    id: 'fishfeast', name: 'A Fish of Every Kind', giver: 'oswin', kind: 'misc',
    summary: 'Oswin promised Saltmere a harvest feast with a fish of every kind in the lake: a lake trout, a pike, a salmon and an eel.',
    stages: {
      10: { text: 'Catch a lake trout, a pike, a salmon and an eel, then bring them to Oswin.', marker: npc('oswin') },
      100: { text: 'Saltmere feasts.' },
    },
  },
  pit: {
    id: 'pit', name: 'Blood and Sand', giver: 'orsolya', kind: 'side',
    summary: 'Orsolya runs the Highcrest Pit. Six bouts, each harder than the last. Win them all and the crowd will call you Champion.',
    stages: {
      10: { text: 'Win bouts in the Highcrest Pit', marker: npc('orsolya') },
      100: { text: 'You are the Champion of the Pit.' },
    },
  },
};

/** the lich's three wardens: unique spawn id and their obelisk */
export const WARDENS: [string, string][] = [['warden_ash', 'obelisk_ash'], ['warden_grief', 'obelisk_grief'], ['warden_bone', 'obelisk_bone']];
export const wardenCount = (g: Game) => WARDENS.filter(([u]) => g.flags[u]).length;
/** the nearest warden still standing */
function wardenMarker(g: Game) {
  let best: THREE.Vector3 | null = null, bd = Infinity;
  for (const [u, site] of WARDENS) {
    if (g.flags[u]) continue;
    const p = g.enemyPos(u) ?? g.poiPos(site);
    if (!p) continue;
    const d = Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** the five legends: the boss's unique spawn id and its lair */
export const LEGENDS: [string, string][] = [['vharzul', 'eyrie'], ['colossus', 'ossuary'], ['gorm', 'ironbellypit'], ['moonhound', 'moonfang'], ['ysmeine', 'weepingchapel']];
export const legendCount = (g: Game) => LEGENDS.filter(([u]) => g.flags[`legend_${u}`]).length;

export const TOTAL_MEMENTOS = 4;
/** the three holy places of the pilgrim road */
export const PILGRIM_SHRINES = ['lakeshrine', 'stones', 'sunfall'];
/** kill-count quests: quest id, enemies that count, how many, what the counter calls them */
const KILL_COUNTS: [string, EnemyType[], number, string][] = [
  ['nightwatch', ['shade'], 4, 'Shades destroyed'],
  ['ogres', ['ogre'], 2, 'Hill ogres slain'],
  ['cellar', ['giant_rat'], 10, 'Giant rats slain'],
  ['heretics', ['hedge_priest'], 3, 'Hedge-priests slain'],
  ['starfall', ['star_demon'], 5, 'Star demons destroyed'],
  ['cacao', ['jaguar', 'shadow_jaguar'], 4, 'Jaguars slain'],
  ['acolytes', ['necro_acolyte'], 6, 'Grave acolytes destroyed'],
  ['blackoath', ['death_knight'], 4, 'Oath-Knights destroyed'],
];

export const TOTAL_CRYSTALS = 16;
export const TOTAL_PAGES = 6;

/** Central quest logic, reacting to game events. */
export function questEvent(g: Game, ev: QuestEvent) {
  const q = g.quests;
  switch (ev.type) {
    case 'kill': {
      if ((ev.enemy === 'wolf' || ev.enemy === 'ice_wolf') && q.stage('wolves') === 10) {
        const n = q.incr('wolves');
        if (n >= 5) q.set('wolves', 20);
        else g.notify(`Wolves slain: ${n}/5`, 'quest');
      }
      if (ev.unique === 'varek' && q.stage('bandits') === 10) q.set('bandits', 20);
      if (ev.unique === 'varek' && q.stage('bandits') === 0) { q.start('bandits'); q.set('bandits', 20); }
      if (ev.unique === 'akaoni') { if (q.stage('oniraid') === 0) q.start('oniraid'); if (q.stage('oniraid') === 10) q.set('oniraid', 20); }
      if (ev.unique === 'kumiho') { if (q.stage('kumiho') === 0) q.start('kumiho'); if (q.stage('kumiho') === 10) q.set('kumiho', 20); }
      if (ev.unique === 'fenghuang') { if (q.stage('fenghuang') === 0) q.start('fenghuang'); if (q.stage('fenghuang') === 10) q.set('fenghuang', 20); }
      if (ev.unique === 'ixcoatl') { if (q.stage('ixcoatl') === 0) q.start('ixcoatl'); if (q.stage('ixcoatl') === 10) q.set('ixcoatl', 20); }
      if (ev.unique === 'balam') { if (q.stage('balam') === 0) q.start('balam'); if (q.stage('balam') === 10) q.set('balam', 20); }
      if (ev.unique === 'old_ahuizotl') { if (q.stage('cenote') === 0) q.start('cenote'); if (q.stage('cenote') === 10) q.set('cenote', 20); }
      if (ev.unique === 'hydra') { if (q.stage('hydra') === 0) q.start('hydra'); if (q.stage('hydra') === 10) q.set('hydra', 20); }
      if (ev.unique === 'frostjaw') {
        if (q.stage('troll') === 0) q.start('troll');
        if (q.stage('troll') < 20) q.set('troll', 20);
      }
      if (ev.unique === 'broodmother') {
        if (q.stage('brood') === 0) q.start('brood');
        if (q.stage('brood') < 20) q.set('brood', 20);
      }
      if (ev.unique === 'barrow_lord' && q.stage('ember') > 0 && q.stage('ember') < 50) q.set('ember', 50);
      if (ev.unique === 'vessa') { if (q.stage('vessa') === 0) q.start('vessa'); if (q.stage('vessa') < 30) q.set('vessa', 30); }
      if (ev.unique === 'snagtooth') { if (q.stage('goblins') === 0) q.start('goblins'); if (q.stage('goblins') < 20) q.set('goblins', 20); }
      if (ev.unique === 'malgrath') { if (q.stage('rift') === 0) q.start('rift'); if (q.stage('rift') < 20) q.set('rift', 20); }
      if (ev.unique === 'skyrend') { if (q.stage('skyrend') === 0) q.start('skyrend'); if (q.stage('skyrend') < 20) q.set('skyrend', 20); }
      if (ev.enemy === 'pale_knight' && q.stage('paleknights') === 10) {
        const n = q.incr('paleknights');
        if (n >= 5) q.set('paleknights', 20);
        else g.notify(`Pale Knights destroyed: ${n}/5`, 'quest');
      }
      if (ev.unique === 'pale_king') { if (q.stage('legend') === 0) q.start('legend'); if (q.stage('legend') < 60) q.set('legend', 60); }
      if (ev.unique === 'sun_warden') g.notify('The Warden fades. The Sunstone lies unguarded.', 'quest');
      if (ev.unique === 'ugrak') { if (q.stage('orcs') === 0) q.start('orcs'); if (q.stage('orcs') < 20) q.set('orcs', 20); }
      if (ev.unique === 'morwen') { if (q.stage('hag') === 0) q.start('hag'); if (q.stage('hag') < 20) q.set('hag', 20); }
      if (ev.unique === 'hrodmar') { if (q.stage('rimebound') === 0) q.start('rimebound'); if (q.stage('rimebound') < 30) q.set('rimebound', 30); }
      if (ev.unique === 'greymaw') { if (q.stage('greymaw') === 0) q.start('greymaw'); if (q.stage('greymaw') < 20) q.set('greymaw', 20); }
      if (ev.unique && LEGENDS.some(([u]) => u === ev.unique)) {
        g.flags[`legend_${ev.unique}`] = true;
        const n = legendCount(g);
        if (q.stage('legends') === 10) {
          if (n >= LEGENDS.length) q.set('legends', 20);
          else g.notify(`Legends slain: ${n}/${LEGENDS.length}`, 'quest');
        }
      }
      if (ev.unique === 'grumbold') { if (q.stage('giant') === 0) q.start('giant'); if (q.stage('giant') < 20) q.set('giant', 20); }
      if (ev.unique === 'reeve') {
        g.flags.reeveDead = true;
        if (q.stage('ashvale') === 0) q.start('ashvale');
        if (q.stage('ashvale') === 20) q.set('ashvale', 30);
        else if (q.stage('ashvale') === 10) g.notify('The Reeve is gone. Gather the rest of the keepsakes.', 'quest');
      }
      if ((ev.enemy === 'frost_wight' || ev.enemy === 'rime_archer') && q.stage('wightcull') === 10) {
        const n = q.incr('wightcull');
        if (n >= 6) q.set('wightcull', 20);
        else g.notify(`Rimebound destroyed: ${n}/6`, 'quest');
      }
      if (ev.unique === 'black_tam') { if (q.stage('smugglers') === 0) q.start('smugglers'); if (q.stage('smugglers') < 20) q.set('smugglers', 20); }
      for (const [qid, types, need, label] of KILL_COUNTS) {
        if (!types.includes(ev.enemy) || q.stage(qid) !== 10) continue;
        const n = q.incr(qid);
        if (n >= need) q.set(qid, 20);
        else g.notify(`${label}: ${n}/${need}`, 'quest');
      }
      if (ev.unique && WARDENS.some(([u]) => u === ev.unique) && !g.flags[ev.unique]) {
        g.flags[ev.unique] = true;
        const n = wardenCount(g);
        if (q.stage('undying') === 20) {
          if (n >= WARDENS.length) q.set('undying', 30);
          else g.notify(`Oathbound Wardens destroyed: ${n}/${WARDENS.length}`, 'quest');
        }
      }
      if (ev.unique === 'malthas') { if (q.stage('undying') === 0) q.start('undying'); if (q.stage('undying') < 60) q.set('undying', 60); }
      if (ev.unique === 'maw') { if (q.stage('deephalls') === 0) q.start('deephalls'); if (q.stage('deephalls') < 30) q.set('deephalls', 30); }
      if (ev.unique === 'nibs') {
        if (q.stage('hammer') === 0) q.start('hammer');
        if (q.stage('hammer') < 20) { g.inv.add('greta_hammer', 1); g.notify('You take Greta\'s hammer from the goblin.', 'quest'); q.set('hammer', 20); }
      }
      g.bounties.onKill(ev.enemy, ev.unique);
      break;
    }
    case 'pickup': {
      if (ev.item === 'silver_ring') {
        if (q.stage('heirloom') === 0) q.start('heirloom');
        if (q.stage('heirloom') < 20) q.set('heirloom', 20);
      }
      if (ev.item === 'amulet_ember') {
        if (q.stage('ember') === 0) q.start('ember');
        if (q.stage('ember') < 60) q.set('ember', 60);
      }
      if (ev.item === 'barrow_key' && q.stage('ember') === 30) g.notify('The claw key should open the great door.', 'quest');
      if (ev.item === 'heart_crystal') {
        if (q.stage('crystals') === 0) q.start('crystals');
        g.notify(`Vitality Crystals: ${g.stats.crystals}/${TOTAL_CRYSTALS}`, 'quest');
        if (g.stats.crystals >= TOTAL_CRYSTALS) q.complete('crystals', { xp: 300 });
      }
      if (ev.item === 'sunstone') { if (q.stage('legend') === 0) q.start('legend'); if (q.stage('legend') < 30) q.set('legend', 30); }
      if (ev.item === 'wenn_journal') { if (q.stage('lostHunter') === 0) q.start('lostHunter'); if (q.stage('lostHunter') < 20) q.set('lostHunter', 20); }
      if (ev.item === 'legend_page') {
        if (q.stage('pages') === 0) q.start('pages');
        const n = g.inv.count('legend_page') + (q.state.pages?.count ?? 0);
        if (n >= TOTAL_PAGES && q.stage('pages') === 10) q.set('pages', 20);
        else if (q.stage('pages') === 10) g.notify(`Pages of the Legend: ${n}/${TOTAL_PAGES}`, 'quest');
      }
      if (ev.item === 'heart_of_winter') { if (q.stage('rimebound') === 0) q.start('rimebound'); if (q.stage('rimebound') < 40) q.set('rimebound', 40); }
      if (ev.item === 'ashvale_memento') {
        if (q.stage('ashvale') === 0) q.start('ashvale');
        const n = g.inv.count('ashvale_memento');
        if (n >= TOTAL_MEMENTOS && q.stage('ashvale') === 10) q.set('ashvale', g.flags.reeveDead ? 30 : 20);
        else if (q.stage('ashvale') === 10) g.notify(`Keepsakes of Ashvale: ${n}/${TOTAL_MEMENTOS}`, 'quest');
      }
      if (ev.item === 'frost_salt' && q.stage('coldforge') === 10 && g.inv.count('frost_salt') === 5) g.notify('You have enough Frost Salts for Ulf.', 'quest');
      if (ev.item === 'miner_tag') {
        if (q.stage('lostshift') === 0) q.start('lostshift');
        const n = g.inv.count('miner_tag');
        if (n >= 3 && q.stage('lostshift') === 10) q.set('lostshift', 20);
        else if (q.stage('lostshift') === 10) g.notify(`Miners' tags: ${n}/3`, 'quest');
      }
      if (ev.item === 'gold_ore' && q.stage('goldseam') === 10 && g.inv.count('gold_ore') >= 5) q.set('goldseam', 20);
      if (ev.item === 'old_whiskers' && q.stage('whiskers') === 10) q.set('whiskers', 20);
      if (ev.item === 'bandit_letter') g.notify('The letter speaks of the Ember. Elder Maren should hear of this.', 'quest');
      break;
    }
    case 'location': {
      if (ev.id === 'isles_arrive' && q.stage('voyage') === 10) q.set('voyage', 20);
      if (ev.id === 'coast_arrive' && q.stage('westvoyage') === 10) q.set('westvoyage', 20);
      if (ev.id === 'qilin_bow') { if (q.stage('qilin') === 0) q.start('qilin'); q.complete('qilin', { xp: 250, items: [['jade', 2]] }); }
      if (ev.id.startsWith('arena_win_')) {
        const n = Number(ev.id.slice(10));
        if (q.stage('pit') === 0) q.start('pit');
        if (n >= 6) q.complete('pit', { xp: 300 });
        else g.notify(`Pit bouts won: ${n}/6`, 'quest');
      }
      if (q.stage('charting') === 10) {
        const n = g.discovered.size;
        if (n >= CHART_GOAL) q.set('charting', 20);
        else if (n % 5 === 0) g.notify(`Places discovered: ${n}/${CHART_GOAL}`, 'quest');
      }
      if (ev.id === 'barrow_inside' && q.stage('ember') > 0 && q.stage('ember') <= 20) q.set('ember', 30);
      if (ev.id === 'barrow_inside' && q.stage('ember') === 0) { q.start('ember'); q.set('ember', 30); }
      if (ev.id === 'stones' && q.stage('stones') === 0) q.start('stones');
      if (ev.id === 'thornwall_inside' && q.stage('legend') > 0 && q.stage('legend') <= 40) q.set('legend', 50);
      if (ev.id === 'duskspire_inside' && q.stage('undying') === 40) q.set('undying', 50);
      if (ev.id === 'rimehold_inside') { if (q.stage('rimebound') === 0) q.start('rimebound'); if (q.stage('rimebound') < 20) q.set('rimebound', 20); }
      if (ev.id === 'ironhold_inside' && q.stage('deephalls') === 10) q.set('deephalls', 20);
      if (ev.id === 'crypt_inside') { if (q.stage('vessa') === 0) q.start('vessa'); if (q.stage('vessa') < 20) q.set('vessa', 20); }
      break;
    }
    case 'door': {
      if (ev.id === 'claw_door' && q.stage('ember') === 30) q.set('ember', 40);
      break;
    }
  }
}

/** called twice a second: objectives that depend on where you stand rather than on an event */
export function questTick(g: Game) {
  const q = g.quests;
  if (q.stage('pilgrim') === 10 && !g.player.indoor) {
    for (const id of PILGRIM_SHRINES) {
      if (g.flags[`pilgrim_${id}`]) continue;
      const p = g.poiPos(id);
      if (!p || Math.hypot(p.x - g.player.pos.x, p.z - g.player.pos.z) > 16) continue;
      g.flags[`pilgrim_${id}`] = true;
      g.audio.play('bell', 0.5);
      const n = PILGRIM_SHRINES.filter((s) => g.flags[`pilgrim_${s}`]).length;
      g.notify(`You kneel and pray. Holy places visited: ${n}/${PILGRIM_SHRINES.length}`, 'quest');
      if (n >= PILGRIM_SHRINES.length) q.set('pilgrim', 20);
    }
  }
}
