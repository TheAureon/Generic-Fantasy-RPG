import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { EnemyType } from '../data/enemies';
import { POIS, WATER_LEVEL, WORLD_HALF, LAKE } from '../data/world';

/** one kind of encounter that can wander the open world */
interface Roam {
  types: EnemyType[];
  /** how likely, before biome and time multipliers */
  w: number;
  biome: 'meadow' | 'forest' | 'snow' | 'any';
  when?: 'day' | 'night';
  /** player level at which it starts turning up */
  level?: number;
  /** only up on high ground */
  high?: boolean;
  /** only on the roads */
  road?: boolean;
}

const ROAMS: Roam[] = [
  // animals
  { types: ['deer', 'deer'], w: 5, biome: 'meadow' },
  { types: ['stag', 'deer', 'deer'], w: 3, biome: 'forest' },
  { types: ['fox'], w: 3, biome: 'any' },
  // predators
  { types: ['wolf', 'wolf'], w: 4, biome: 'forest' },
  { types: ['wolf', 'wolf', 'wolf'], w: 2, biome: 'meadow', when: 'night' },
  // the lich's servants walk the dark once you are strong enough to matter to him
  { types: ['necro_acolyte', 'skeleton', 'skeleton'], w: 1.2, biome: 'any', when: 'night', level: 8 },
  { types: ['death_knight', 'death_knight'], w: 0.7, biome: 'any', when: 'night', level: 11 },
  { types: ['spider', 'spider'], w: 2.5, biome: 'forest' },
  { types: ['ice_wolf', 'ice_wolf'], w: 4, biome: 'snow' },
  { types: ['frost_troll'], w: 1.5, biome: 'snow', level: 5 },
  // people with bad intentions
  { types: ['bandit', 'bandit_archer'], w: 2.5, biome: 'any' },
  { types: ['bandit_shield', 'bandit', 'bandit_archer'], w: 1.2, biome: 'any', level: 4 },
  { types: ['goblin', 'goblin', 'goblin_bomber'], w: 2, biome: 'forest', level: 2 },
  { types: ['goblin', 'goblin_shaman', 'goblin'], w: 1.2, biome: 'meadow', level: 3 },
  { types: ['orc', 'orc'], w: 1.2, biome: 'any', level: 6 },
  { types: ['giant_rat', 'giant_rat', 'giant_rat'], w: 1.2, biome: 'meadow' },
  // things that come out after dark
  { types: ['zombie', 'zombie'], w: 3, biome: 'any', when: 'night' },
  { types: ['skeleton', 'skeleton_archer'], w: 2.5, biome: 'any', when: 'night' },
  { types: ['ghost'], w: 1.5, biome: 'any', when: 'night', level: 3 },
  { types: ['shade'], w: 1, biome: 'any', when: 'night', level: 5 },
  { types: ['frost_wight', 'frost_wight'], w: 2, biome: 'snow', when: 'night', level: 4 },
  // creatures of legend
  { types: ['werewolf'], w: 1.4, biome: 'forest', when: 'night', level: 4 },
  { types: ['werewolf'], w: 0.6, biome: 'meadow', when: 'night', level: 6 },
  { types: ['basilisk'], w: 0.9, biome: 'any', level: 4 },
  { types: ['dullahan'], w: 2.5, biome: 'any', when: 'night', level: 5, road: true },
  // big things on the hills
  { types: ['ogre'], w: 1.5, biome: 'any', high: true, level: 4 },
];

/**
 * Keeps the countryside alive: a handful of creatures and wandering bands always roam
 * somewhere out of sight around you, chosen by terrain, time of day and your level. They
 * appear beyond the fog, and when you leave them far behind they fade away for others.
 */
export class Roamers {
  private live = new Map<Enemy, number>();
  private seq = 0;
  private t = 3;
  /** how many groups to keep alive around the player */
  cap = 4;

  constructor(private g: Game) {}

  get count() { return this.live.size; }
  get groups() { return new Set([...this.live].filter(([e]) => !e.dead).map(([, k]) => k)).size; }

  update(dt: number) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 4;
    const g = this.g, p = g.player;
    // forget the dead and drop the ones left far behind
    for (const [e] of this.live) {
      if (!g.enemies.includes(e)) { this.live.delete(e); continue; }
      const d = e.distTo(p);
      if ((e.dead && e.deadTime > 90) || d > 230) {
        g.despawnEnemy(e);
        this.live.delete(e);
        continue;
      }
    }
    if (p.indoor || g.arena.active || this.groups >= this.cap) return;
    // fewer roamers right next to towns
    if (POIS.some((q) => q.kind === 'village' && Math.hypot(q.x - p.pos.x, q.z - p.pos.z) < q.flatten + 40)) return;
    this.spawnOne();
  }

  private spawnOne() {
    const g = this.g, p = g.player, T = g.terrain;
    const night = g.hours < 5.5 || g.hours > 20.5;
    for (let tries = 0; tries < 16; tries++) {
      const a = Math.random() * Math.PI * 2, r = 85 + Math.random() * 55;
      const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      if (Math.abs(x) > WORLD_HALF - 30 || Math.abs(z) > WORLD_HALF - 30) continue;
      const h = T.heightAt(x, z);
      if (h < WATER_LEVEL + 0.6 || Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 4) continue;
      if (POIS.some((q) => Math.hypot(q.x - x, q.z - z) < (q.kind === 'village' ? q.flatten + 30 : (q.flatten ?? 15) + 10))) continue;
      if (g.col.pointBlocked(x, h + 0.8, z)) continue;
      // in front of the camera and close, it would pop in where you can see it
      const camF = Math.atan2(x - p.pos.x, z - p.pos.z) - (p.camYaw + Math.PI);
      if (Math.cos(camF) > 0.6 && r < 110) continue;
      const b = T.biomeAt(x, z);
      const biome = b.snow > 0.5 ? 'snow' : b.forest > 0.5 ? 'forest' : 'meadow';
      const high = h > 38;
      const road = T.roadDistanceAt(x, z) < 4;
      const pool = ROAMS.map((o) => {
        if (o.level && g.stats.level < o.level) return 0;
        if (o.biome !== 'any' && o.biome !== biome) return 0;
        if (o.biome === 'any' && biome === 'snow' && !o.high && !o.when) return 0; // no bandit picnics in the snowfields
        if (o.when === 'night' && !night) return 0;
        if (o.when === 'day' && night) return 0;
        if (o.high && !high) return 0;
        if (o.road && !road) return 0;
        return o.w * (night && !o.when && o.types[0] !== 'wolf' ? 0.5 : 1);
      });
      const sum = pool.reduce((s, v) => s + v, 0);
      if (sum <= 0) continue;
      let k = Math.random() * sum, pick = ROAMS[0];
      for (let i = 0; i < ROAMS.length; i++) { k -= pool[i]; if (k <= 0) { pick = ROAMS[i]; break; } }
      const n = ++this.seq, group = `roam_${n}`;
      pick.types.forEach((type, i) => {
        const ox = (i % 2 ? 1 : -1) * (1.5 + i), oz = (i - 1) * 1.8;
        const e = g.spawnEnemy({ type, x: x + ox, z: z + oz, leash: 70, group }, false);
        this.live.set(e, n);
      });
      return;
    }
  }
}
