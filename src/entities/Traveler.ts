import * as THREE from 'three';
import { NPC } from './NPC';
import type { Game } from '../game/Game';
import type { NPCDef, DOption, DTree } from '../data/npcs';
import { POIS, ROADS } from '../data/world';

/**
 * People on the roads: pilgrims, pedlars, patrols, hunters and a wandering
 * minstrel. Each walks one road end to end, rests a while, and walks back.
 * They are ordinary NPCs, so they can be talked to (and pedlars traded with).
 */

type Kind = 'pilgrim' | 'pedlar' | 'patrol' | 'hunter' | 'minstrel' | 'courier';

const NAMES_M = ['Aldric', 'Bertram', 'Cedric', 'Dunstan', 'Edmund', 'Godwin', 'Hamon', 'Osric', 'Wystan', 'Tobin', 'Garrett', 'Merek'];
const NAMES_F = ['Agnes', 'Beatrix', 'Clemence', 'Edith', 'Isolde', 'Juliana', 'Matilda', 'Rosamund', 'Sybil', 'Wynne', 'Alys', 'Maud'];
const pickOf = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

const LINES: Record<Kind, string[]> = {
  pilgrim: [
    'Blessings on your road, friend. I walk to every wayshrine in the vale before winter.',
    'The old shrines are falling to ruin. Someone ought to tend them.',
    'They say the Sun Knights once walked these very roads. I like to think they still watch over us.',
  ],
  pedlar: [
    'Pots, potions, pies and maps! Whatever you need, I\'ve probably got it somewhere in this pack.',
    'Business is slow with all these bandits about. Buy something, would you?',
    'I trade between the villages. Every road has its own price for bread.',
  ],
  patrol: [
    'Keep to the road, traveller. Wolves have been bold this season.',
    'We ride the roads so the farmers can sleep. Mostly.',
    'Seen anything strange out there? Report it at the nearest garrison.',
  ],
  hunter: [
    'Good tracking out past the treeline. Deer, foxes... the odd troll, if you\'re unlucky.',
    'Rabbits everywhere this year. Stew every night, and I\'m sick of it.',
    'If you hear wolves howling at dusk, find a fire and stay by it.',
  ],
  minstrel: [
    '♪ Oh, the Pale King sleeps in his thorny hall, and the gold sun weeps for the knights that fall... ♪',
    'A song for a coin? No? Then a song for free, the saddest kind.',
    'I collect stories on the road. Done anything worth singing about?',
  ],
  courier: [
    'Can\'t stop long. Letters for half the valley in this satchel.',
    'Highcrest to Oakvale in a day and a half, that\'s my record.',
    'If you\'re heading my way, watch the bridges. Trolls like bridges.',
  ],
};

interface KindSpec { title: string; rig: string; female?: boolean; cloth: number[]; weapon?: string; shield?: string; helmet?: string; body?: string; guard?: boolean; pause: [number, number] }
const KINDS: Record<Kind, KindSpec> = {
  pilgrim: { title: 'Pilgrim', rig: 'villager', cloth: [0xb8a888, 0x8a7a68, 0xd0c8b0], pause: [20, 50] },
  pedlar: { title: 'Pedlar', rig: 'townsman', cloth: [0x7a3a2a, 0x2a5a4a, 0x5a4a8a], pause: [30, 70] },
  patrol: { title: 'Road Warden', rig: 'guard', cloth: [0x2a4a8a], weapon: 'iron_sword', shield: 'iron_shield', helmet: 'iron_helmet', guard: true, pause: [10, 25] },
  hunter: { title: 'Hunter', rig: 'townswoman', female: true, cloth: [0x4a5a2a, 0x5a4a2a], weapon: 'hunting_bow', pause: [20, 40] },
  minstrel: { title: 'Minstrel', rig: 'townswoman', female: true, cloth: [0x8a2a5a, 0xa06020], pause: [25, 60] },
  courier: { title: 'Courier', rig: 'townsman', cloth: [0x6a5a2a, 0x3a4a6a], pause: [6, 14] },
};

/** where they go: [kind, road index] */
const ROSTER: [Kind, number][] = [
  ['pedlar', 2], ['patrol', 1], ['pilgrim', 0], ['hunter', 3], ['minstrel', 4], ['courier', 5],
  ['patrol', 6], ['pilgrim', 7], ['pedlar', 8], ['courier', 9], ['hunter', 10], ['patrol', 11],
];

function densify(road: [number, number][], side: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < road.length - 1; i++) {
    const [ax, az] = road[i], [bx, bz] = road[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    const n = Math.max(1, Math.ceil(len / 6));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(new THREE.Vector3(ax + (bx - ax) * t + nx * side, 0, az + (bz - az) * t + nz * side));
    }
  }
  const last = road[road.length - 1];
  out.push(new THREE.Vector3(last[0], 0, last[1]));
  return out;
}

function placeName(x: number, z: number) {
  let best = POIS[0], bd = Infinity;
  for (const p of POIS) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
  return best.name;
}

export class Traveler extends NPC {
  path: THREE.Vector3[];
  idx: number;
  dir: 1 | -1;
  pauseT = 0;
  kind: Kind;
  partner: Traveler | null = null;

  constructor(game: Game, def: NPCDef, kind: Kind, path: THREE.Vector3[], startIdx: number) {
    super(game, def, { x: path[startIdx].x, z: path[startIdx].z, rot: 0 });
    this.kind = kind;
    this.path = path;
    this.idx = startIdx;
    this.dir = Math.random() < 0.5 ? 1 : -1;
  }

  get destination() {
    const end = this.dir > 0 ? this.path[this.path.length - 1] : this.path[0];
    return placeName(end.x, end.z);
  }

  override update(dt: number) {
    // the "home" travels with them, so guards never walk back to where they started
    this.home.copy(this.pos);
    if (this.partner) { this.dir = this.partner.dir; if (this.partner.pauseT > 0) this.pauseT = Math.max(this.pauseT, 0.5); }
    if (!this.talking && !this.fightTarget) {
      if (this.pauseT > 0) {
        this.pauseT -= dt;
        this.target.copy(this.pos);
      } else {
        const wp = this.path[this.idx];
        if (Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z) < 1.6) {
          const next = this.idx + this.dir;
          if (next < 0 || next >= this.path.length) {
            this.dir = this.dir > 0 ? -1 : 1;
            const p = KINDS[this.kind].pause;
            this.pauseT = p[0] + Math.random() * (p[1] - p[0]);
          } else this.idx = next;
        }
        const t = this.path[this.idx];
        this.target.set(t.x, 0, t.z);
        // the second of a patrol pair keeps a couple of metres behind
        if (this.partner && !this.partner.pauseT) {
          const lead = this.partner.pos;
          if (Math.hypot(lead.x - this.pos.x, lead.z - this.pos.z) < 2.5) this.target.copy(this.pos);
        }
      }
      this.idleT = 999;
    }
    super.update(dt);
  }

  /** make the dialogue and look for one traveller */
  static def(kind: Kind, n: number, self: () => Traveler): NPCDef {
    const k = KINDS[kind];
    const female = k.female ?? Math.random() < 0.4;
    const name = pickOf(female ? NAMES_F : NAMES_M);
    const id = `trav_${kind}_${n}`;
    const options: DOption[] = [];
    if (kind === 'pedlar') options.push({ text: 'Let\'s see what you\'re carrying.', end: true, do: (g) => g.ui.openTrade(id) });
    options.push({ text: 'Where are you headed?', next: 'where' });
    options.push({ text: 'Heard any news on the road?', next: 'rumour' });
    if (kind === 'minstrel') options.push({ text: 'Play me a song. (5 gold)', if: (g) => g.inv.gold >= 5, end: true, do: (g) => {
      g.inv.gold -= 5; g.inv.onChange?.();
      g.stats.addBuff({ id: 'inspired', name: 'Inspired', time: 300, damage: 0.1, crit: 0.05 });
      g.notify('The song lifts your spirits. (Inspired: +10% damage, +5% critical chance for 5 minutes)', 'level');
      g.audio.play('quest', 0.6);
    } });
    options.push({ text: 'Safe travels.', end: true });
    const dialogue: DTree = {
      start: { text: () => pickOf(LINES[kind]), options },
      where: { text: () => {
        const t = self();
        if (t.pauseT > 0) return `Resting my feet a while. Then it's back to ${t.destination}.`;
        return `${t.destination}, if my legs hold out. ${kind === 'courier' ? 'And I\'m late.' : kind === 'patrol' ? 'Then back again. That\'s the job.' : 'You\'re welcome to walk with me.'}`;
      }, options: [{ text: 'Anything else?', next: 'start' }] },
      rumour: { text: (g) => g.pickRumour(), options: [{ text: 'Anything else?', next: 'start' }] },
    };
    const cloth = pickOf(k.cloth);
    return {
      id, name, title: k.title, rig: k.rig, spot: '', wander: 3,
      look: { skin: pickOf([0xe0ac80, 0xd8a070, 0xc08860, 0x8d5a34, 0xf0c8a0]), hair: pickOf([0x2a1a10, 0x6a4a2a, 0xa07040, 0x1a1a1a, 0x9a9a9a]), hairStyle: Math.floor(Math.random() * 4), beard: !female && Math.random() < 0.5, cloth, pants: 0x3a3028 },
      weapon: k.weapon, shield: k.shield, helmet: k.helmet, body: k.body, guard: k.guard,
      merchant: kind === 'pedlar' ? {
        stock: [{ id: 'potion_health_minor', qty: 5 }, { id: 'potion_magicka', qty: 3 }, { id: 'potion_stamina', qty: 3 }, { id: 'bread', qty: 6 }, { id: 'apple_pie', qty: 2 },
          { id: 'iron_arrow', qty: 40 }, { id: 'treasure_map', qty: 2 }, { id: 'silver_band', qty: 1 }, { id: 'mead', qty: 4 }],
        gold: 400, buys: ['misc', 'jewelry', 'potion', 'food', 'book', 'ammo'],
      } : undefined,
      dialogue,
      barks: LINES[kind],
    };
  }

  /** spawn everyone on the roster */
  static spawnAll(g: Game): Traveler[] {
    const out: Traveler[] = [];
    ROSTER.forEach(([kind, roadIdx], n) => {
      const road = ROADS[roadIdx % ROADS.length];
      if (!road || road.length < 2) return;
      const path = densify(road, kind === 'patrol' ? 1.4 : 1.1);
      const start = Math.floor(Math.random() * path.length);
      let me: Traveler | null = null;
      const def = Traveler.def(kind, n, () => me!);
      me = new Traveler(g, def, kind, path, start);
      out.push(me);
      // patrols walk in pairs
      if (kind === 'patrol') {
        let mate: Traveler | null = null;
        const d2 = Traveler.def(kind, n + 100, () => mate!);
        mate = new Traveler(g, d2, kind, path, Math.max(0, Math.min(path.length - 1, start - me.dir)));
        mate.dir = me.dir;
        mate.partner = me;
        out.push(mate);
      }
    });
    return out;
  }
}
