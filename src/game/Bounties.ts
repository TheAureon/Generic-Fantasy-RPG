import * as THREE from 'three';
import type { Game } from './Game';
import { QUESTS } from '../data/quests';
import { ENEMIES, type EnemyType } from '../data/enemies';
import { RNG } from '../core/math';
import type { Enemy } from '../entities/Enemy';

export interface Bounty {
  id: string; // quest id: bounty_<n>
  kind: 'cull' | 'elite';
  title: string;
  desc: string;
  targets: EnemyType[];
  need: number;
  /** elite spawn */
  elite?: { name: string; type: EnemyType; x: number; z: number };
  gold: number;
  xp: number;
  accepted: boolean;
}

const CULLS: { title: string; desc: string; targets: EnemyType[]; need: number; gold: number }[] = [
  { title: 'Thin the Packs', desc: 'Wolves have been harrying travellers. Kill 6 wolves.', targets: ['wolf', 'ice_wolf'], need: 6, gold: 90 },
  { title: 'Bones in the Night', desc: 'The restless dead wander after dark. Destroy 5 skeletons.', targets: ['skeleton', 'skeleton_archer'], need: 5, gold: 110 },
  { title: 'Webs and Fangs', desc: 'Giant spiders spread from the eastern woods. Kill 3 spiders.', targets: ['spider'], need: 3, gold: 100 },
  { title: 'Road Wardens', desc: 'Bandits still prey on the roads. Defeat 4 bandits.', targets: ['bandit', 'bandit_archer'], need: 4, gold: 120 },
  { title: 'Restless Spirits', desc: 'Spirits haunt the lake at night. Banish 3 of them.', targets: ['ghost'], need: 3, gold: 130 },
  { title: 'Tusks for Coin', desc: 'Gorebrand raiders threaten the west. Kill 3 orcs.', targets: ['orc'], need: 3, gold: 170 },
  { title: 'Ashen Riders', desc: 'Pale Knights ride the western roads at night. Destroy 2 of them.', targets: ['pale_knight'], need: 2, gold: 160 },
  { title: 'Drain the Bog', desc: 'Bog Lurkers prowl the Mirefen. Slay 2 of them.', targets: ['bog_lurker'], need: 2, gold: 150 },
  { title: 'Cold Dead', desc: 'The rimebound walk the northern roads. Destroy 3 of them.', targets: ['frost_wight', 'rime_archer'], need: 3, gold: 180 },
  { title: 'Ashes to Ashes', desc: 'Ash Wraiths drift from Ashvale. Banish 3 of them.', targets: ['ash_wraith'], need: 3, gold: 170 },
  { title: 'Goblin Trouble', desc: 'Goblins raid the eastern shores. Kill 5 goblins.', targets: ['goblin', 'goblin_shaman'], need: 5, gold: 110 },
];

const ELITES: { name: string; type: EnemyType; x: number; z: number; gold: number; where: string }[] = [
  { name: 'Grimfang the Pack-Lord', type: 'wolf', x: -500, z: -150, gold: 160, where: 'the far western woods' },
  { name: 'Old Bonehand', type: 'skeleton', x: 100, z: -300, gold: 170, where: 'the northern road' },
  { name: 'Silkmaw', type: 'spider', x: 520, z: 300, gold: 180, where: 'the south-eastern forest' },
  { name: 'Rask the Cutthroat', type: 'bandit', x: -200, z: 85, gold: 190, where: 'the western road' },
  { name: 'Hoarfrost', type: 'ice_wolf', x: -420, z: -320, gold: 200, where: 'the western snowfields' },
  { name: 'Gorrak the Mountain', type: 'frost_troll', x: -80, z: -380, gold: 260, where: 'the northern snowfields' },
  { name: 'Skullsplitter Durga', type: 'orc', x: -600, z: -120, gold: 280, where: 'the hills north of Highcrest' },
  { name: 'Sir Hollow', type: 'pale_knight', x: 300, z: -200, gold: 300, where: 'the road to the Cinder Rift' },
  { name: 'The Sludge', type: 'bog_lurker', x: 600, z: 160, gold: 260, where: 'the marshes east of Webwood' },
  { name: 'Knife-Eyed Nessa', type: 'smuggler', x: -200, z: 560, gold: 220, where: 'the far southern hills' },
  { name: 'Jarl-Bane', type: 'frost_wight', x: 400, z: -520, gold: 300, where: 'the road to Frostholm' },
  { name: 'Cinderwisp', type: 'ash_wraith', x: -640, z: 520, gold: 260, where: 'the woods past Ashvale' },
  { name: 'Whitefang', type: 'ice_wolf', x: 680, z: -700, gold: 240, where: 'the snowfields east of Frostholm' },
];

export class Bounties {
  list: Bounty[] = [];
  refreshDay = 0;
  private n = 0;
  private elites = new Map<string, Enemy>();

  constructor(private g: Game) {}

  /** offer a fresh set every 3 days (accepted bounties stay) */
  refresh() {
    const g = this.g;
    if (this.refreshDay && g.day < this.refreshDay) return;
    this.refreshDay = g.day + 3;
    this.list = this.list.filter((b) => b.accepted && !g.quests.done(b.id));
    const rng = new RNG(g.day * 7919 + 13);
    while (this.list.length < 3) {
      const elite = rng.chance(0.5);
      const n = this.n++;
      if (elite) {
        const e = rng.pick(ELITES);
        if (this.list.some((b) => b.elite?.name === e.name)) continue;
        this.list.push({ id: `bounty_${n}`, kind: 'elite', title: `Wanted: ${e.name}`, desc: `A dangerous ${ENEMIES[e.type].name.toLowerCase()} called ${e.name} stalks ${e.where}. Hunt it down.`,
          targets: [e.type], need: 1, elite: { name: e.name, type: e.type, x: e.x + rng.range(-20, 20), z: e.z + rng.range(-20, 20) }, gold: e.gold, xp: 150, accepted: false });
      } else {
        const c = rng.pick(CULLS);
        if (this.list.some((b) => b.title === c.title)) continue;
        this.list.push({ id: `bounty_${n}`, kind: 'cull', title: c.title, desc: c.desc, targets: c.targets, need: c.need, gold: c.gold, xp: 90, accepted: false });
      }
    }
  }

  private register(b: Bounty) {
    QUESTS[b.id] = {
      id: b.id, name: b.title, giver: 'board', kind: 'misc', summary: `${b.desc} Reward: ${b.gold} gold.`,
      stages: {
        10: { text: b.kind === 'elite' ? `Slay ${b.elite!.name}.` : `${b.desc.split('. ').slice(-1)[0].replace(/\.$/, '')}`,
          marker: b.elite ? () => this.elites.get(b.id)?.pos ?? new THREE.Vector3(b.elite!.x, 0, b.elite!.z) : undefined },
        20: { text: 'Collect the bounty at the Oakvale notice board.', marker: (g) => g.boardPos() },
        100: { text: 'Bounty collected.' },
      },
    };
  }

  private spawnElite(b: Bounty) {
    if (!b.elite || this.elites.has(b.id) || this.g.quests.stage(b.id) >= 20) return;
    const e = this.g.spawnEnemy({ type: b.elite.type, x: b.elite.x, z: b.elite.z, unique: `elite_${b.id}`, group: `elite_${b.id}`, leash: 60 }, false);
    e.makeElite(b.elite.name);
    this.elites.set(b.id, e);
  }

  accept(id: string) {
    const b = this.list.find((x) => x.id === id);
    if (!b || b.accepted) return;
    b.accepted = true;
    this.register(b);
    this.g.quests.start(b.id);
    this.g.quests.tracked = b.id;
    this.spawnElite(b);
  }

  turnIn(id: string) {
    const b = this.list.find((x) => x.id === id);
    if (!b || this.g.quests.stage(id) !== 20) return;
    this.g.quests.complete(id, { gold: b.gold, xp: b.xp });
    this.list.splice(this.list.indexOf(b), 1);
  }

  onKill(type: EnemyType, unique?: string) {
    for (const b of this.list) {
      if (!b.accepted || this.g.quests.stage(b.id) !== 10) continue;
      if (b.kind === 'elite' ? unique === `elite_${b.id}` : b.targets.includes(type)) {
        const n = this.g.quests.incr(b.id);
        if (n >= b.need) this.g.quests.set(b.id, 20);
        else this.g.notify(`${b.title}: ${n}/${b.need}`, 'quest');
      }
    }
  }

  progress(b: Bounty) {
    const s = this.g.quests.state[b.id];
    return s ? Math.min(b.need, s.count) : 0;
  }

  serialize() {
    return { list: this.list, refreshDay: this.refreshDay, n: this.n };
  }

  load(d: ReturnType<Bounties['serialize']> | undefined) {
    for (const e of this.elites.values()) if (!e.dead) e.remove();
    this.elites.clear();
    this.list = d?.list ?? [];
    this.refreshDay = d?.refreshDay ?? 0;
    this.n = d?.n ?? 0;
    for (const b of this.list) {
      if (!b.accepted) continue;
      this.register(b);
      this.spawnElite(b);
    }
  }
}
