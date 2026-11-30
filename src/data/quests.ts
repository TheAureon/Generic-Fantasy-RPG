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
};

export const TOTAL_CRYSTALS = 9;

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
      if (ev.item === 'bandit_letter') g.notify('The letter speaks of the Ember. Elder Maren should hear of this.', 'quest');
      break;
    }
    case 'location': {
      if (ev.id === 'barrow_inside' && q.stage('ember') > 0 && q.stage('ember') <= 20) q.set('ember', 30);
      if (ev.id === 'barrow_inside' && q.stage('ember') === 0) { q.start('ember'); q.set('ember', 30); }
      if (ev.id === 'stones' && q.stage('stones') === 0) q.start('stones');
      if (ev.id === 'crypt_inside') { if (q.stage('vessa') === 0) q.start('vessa'); if (q.stage('vessa') < 20) q.set('vessa', 20); }
      break;
    }
    case 'door': {
      if (ev.id === 'claw_door' && q.stage('ember') === 30) q.set('ember', 40);
      break;
    }
  }
}
