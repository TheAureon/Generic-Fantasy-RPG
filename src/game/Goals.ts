/**
 * Reasons to come back: daily deeds and a weekly hunt on the real calendar with a streak,
 * a bestiary codex with permanent "bane" bonuses, a fortune (pity) meter that guarantees
 * an epic drop after a long dry spell, combo milestones, glints on chests that hold
 * something good, and a "next goals" summary.
 */
import * as THREE from 'three';
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { ENEMIES, type EnemyType } from '../data/enemies';
import { POIS } from '../data/world';
import { QUESTS } from '../data/quests';
import { item, RARITY_COLOR, type Rarity } from '../data/items';
import { RNG } from '../core/math';
import { randomGear } from './Loot';

export type DeedKind = 'kill' | 'killType' | 'combo' | 'loot' | 'discover' | 'crit' | 'chest' | 'elite' | 'gold';

export interface Deed {
  id: string;
  kind: DeedKind;
  text: string;
  need: number;
  count: number;
  types?: EnemyType[];
  /** loot: minimum rarity rank (2 rare, 3 epic) */
  min?: number;
  gold: number;
  xp: number;
  done: boolean;
}

const RANK: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
const RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
/** kills without an epic-or-better drop before one is guaranteed */
export const PITY_KILLS = 50;
/** bestiary kill counts for bane tiers I, II and III, and their damage bonus */
export const BANE_TIERS = [5, 25, 100];
const BANE_BONUS = [0, 0.03, 0.06, 0.1];
const BANE_XP = [0, 25, 75, 200];

const HUNT_TYPES: { types: EnemyType[]; name: string; need: [number, number] }[] = [
  { types: ['wolf', 'ice_wolf'], name: 'wolves', need: [4, 6] },
  { types: ['skeleton', 'skeleton_archer'], name: 'skeletons', need: [3, 5] },
  { types: ['bandit', 'bandit_archer'], name: 'bandits', need: [3, 5] },
  { types: ['spider'], name: 'spiders', need: [2, 4] },
  { types: ['goblin', 'goblin_shaman'], name: 'goblins', need: [3, 5] },
  { types: ['zombie'], name: 'zombies', need: [3, 5] },
  { types: ['ghost'], name: 'spirits', need: [2, 3] },
];

// ------------------------------------------------------------ calendar
const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dateKey(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dateKey(d); };
/** the Monday that starts this week */
const weekKey = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dateKey(d); };
const seedOf = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function untilMidnight() {
  const now = new Date();
  const m = new Date(now); m.setHours(24, 0, 0, 0);
  const mins = Math.max(1, Math.round((m.getTime() - now.getTime()) / 60000));
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}

interface Saved {
  dailyDate: string; daily: Deed[];
  weekKey: string; weekly: Deed[];
  streak: number; bestStreak: number; lastStreakDate: string;
  pity: number;
  codex: Partial<Record<EnemyType, number>>;
}

export class Goals {
  s: Saved = Goals.fresh();
  private chestT = 0;
  private clockT = 0;
  /** chest id → best rarity rank inside, for glints */
  private glints = new Map<string, number>();

  constructor(private g: Game) {}

  static fresh(): Saved {
    return { dailyDate: '', daily: [], weekKey: '', weekly: [], streak: 0, bestStreak: 0, lastStreakDate: '', pity: 0, codex: {} };
  }

  // ------------------------------------------------------------ deeds
  /** Post new daily deeds or a new weekly hunt when the real date has moved on. */
  rollover(announce = true) {
    const t = today(), w = weekKey();
    let fresh = false;
    if (this.s.dailyDate !== t) {
      this.s.dailyDate = t;
      this.s.daily = this.makeDaily(t);
      fresh = true;
      // a missed day breaks the streak
      if (this.s.lastStreakDate !== yesterday() && this.s.lastStreakDate !== t) this.s.streak = 0;
    }
    if (this.s.weekKey !== w) {
      this.s.weekKey = w;
      this.s.weekly = this.makeWeekly(w);
    }
    if (fresh && announce) this.g.notify('New daily deeds are posted. Open the journal (J) → Deeds.', 'quest');
  }

  private makeDaily(key: string): Deed[] {
    const rng = new RNG(seedOf('daily' + key));
    const g = this.g;
    const pool: (() => Deed)[] = [
      () => { const n = rng.int(10, 16); return this.deed('kill', `Defeat ${n} foes`, n, 60, 40); },
      () => { const h = rng.pick(HUNT_TYPES); const n = rng.int(h.need[0], h.need[1]); return { ...this.deed('killType', `Slay ${n} ${h.name}`, n, 70, 50), types: h.types }; },
      () => { const n = rng.int(3, 4); return this.deed('combo', `Reach a ×${n} kill combo`, n, 60, 50); },
      () => ({ ...this.deed('loot', 'Find a rare or better item', 1, 50, 40), min: 2 }),
      () => { const n = rng.int(6, 10); return this.deed('crit', `Land ${n} critical hits`, n, 60, 40); },
      () => { const n = rng.int(2, 3); return this.deed('chest', `Open ${n} chests you haven't opened before`, n, 50, 40); },
      () => { const n = rng.int(120, 200); return this.deed('gold', `Collect ${n} gold`, n, 0, 60); },
    ];
    if (g.discovered.size < POIS.length) pool.push(() => this.deed('discover', 'Discover a new place', 1, 60, 60));
    const out: Deed[] = [];
    const used = new Set<number>();
    while (out.length < 3 && used.size < pool.length) {
      const i = rng.int(0, pool.length - 1);
      if (used.has(i)) continue;
      used.add(i);
      out.push({ ...pool[i](), id: `d${out.length}` });
    }
    return out;
  }

  private makeWeekly(key: string): Deed[] {
    const rng = new RNG(seedOf('weekly' + key));
    const opts: Deed[] = [
      this.deed('kill', 'Defeat 60 foes this week', 60, 400, 300),
      this.deed('elite', 'Slay 3 champions, elites or bosses', 3, 450, 300),
      { ...this.deed('loot', 'Find 2 epic or better items', 2, 400, 300), min: 3 },
      this.deed('chest', 'Open 8 chests you haven\'t opened before', 8, 400, 300),
    ];
    return [{ ...rng.pick(opts), id: 'w0' }];
  }

  private deed(kind: DeedKind, text: string, need: number, gold: number, xp: number): Deed {
    return { id: '', kind, text, need, count: 0, gold, xp, done: false };
  }

  /** Something happened that deeds may count. */
  event(kind: DeedKind, amount = 1, opts: { type?: EnemyType; rank?: number } = {}) {
    for (const d of [...this.s.daily, ...this.s.weekly]) {
      if (d.done || d.kind !== kind) continue;
      if (kind === 'killType' && (!opts.type || !d.types?.includes(opts.type))) continue;
      if (kind === 'loot' && (opts.rank ?? 0) < (d.min ?? 2)) continue;
      // combo deeds track the best combo, not a sum
      d.count = kind === 'combo' ? Math.max(d.count, amount) : d.count + amount;
      if (d.count >= d.need) this.complete(d);
    }
  }

  private complete(d: Deed) {
    const g = this.g;
    d.done = true;
    d.count = d.need;
    const weekly = d.id.startsWith('w');
    this.payGold(d.gold);
    if (d.xp) g.stats.addXP(d.xp);
    g.notify(`${weekly ? 'Weekly hunt' : 'Daily deed'} done: ${d.text} (+${d.xp} XP${d.gold ? `, +${d.gold} gold` : ''})`, 'quest');
    g.audio.play('quest');
    if (weekly) {
      const id = randomGear(Math.max(1, g.stats.level) + 1, 2, 'epic');
      g.giveItem(id, 1, true);
      g.notify(`Weekly reward: ${item(id).name}`, 'level');
      g.audio.play('loot', 0.9, RANK[item(id).rarity ?? 'epic']);
      g.ui.hud.showBanner('Weekly hunt complete', item(id).name);
    } else if (this.s.daily.every((x) => x.done)) this.dailyAllDone();
  }

  private dailyAllDone() {
    const g = this.g;
    const t = today();
    if (this.s.lastStreakDate === t) return;
    this.s.streak = this.s.lastStreakDate === yesterday() ? this.s.streak + 1 : 1;
    this.s.lastStreakDate = t;
    this.s.bestStreak = Math.max(this.s.bestStreak, this.s.streak);
    const n = this.s.streak;
    const gold = 50 * Math.min(n, 7);
    this.payGold(gold);
    let extra = '';
    const r = this.streakReward(n);
    if (r) {
      const id = randomGear(Math.max(1, g.stats.level), r === 'epic' ? 2 : 1, r);
      g.giveItem(id, 1, true);
      extra = item(id).name;
      g.audio.play('loot', 0.9, RANK[item(id).rarity ?? r]);
    }
    g.ui.hud.showBanner(`${n}-day streak`, extra || `+${gold} gold`);
    g.notify(`All daily deeds done! Streak: ${n} day${n > 1 ? 's' : ''}. +${gold} gold${extra ? `, ${extra}` : ''}.`, 'level');
    g.juice.levelUp(g.stats.level);
  }

  /** gear given for finishing every daily deed on streak day `n` */
  streakReward(n: number): Rarity | null { return n % 7 === 0 ? 'epic' : n % 3 === 0 ? 'rare' : null; }

  /** Pays deed gold without counting toward "collect gold" deeds. */
  private payGold(n: number) {
    if (n <= 0) return;
    this.g.inv.gold += n;
    this.g.audio.play('coin');
    this.g.juice.goldGained(n);
  }

  // ------------------------------------------------------------ kills
  /** Called on every kill, before the kill feedback, so loot it adds still gets a beam. */
  onKill(e: Enemy) {
    const g = this.g;
    const type = e.def.id as EnemyType;
    const before = this.s.codex[type] ?? 0;
    this.s.codex[type] = before + 1;
    const t0 = this.baneTier(type, before), t1 = this.baneTier(type, before + 1);
    if (t1 > t0 && !e.def.boss) {
      g.stats.addXP(BANE_XP[t1]);
      g.notify(`${ENEMIES[type].name} Bane ${'I'.repeat(t1)}: +${Math.round(BANE_BONUS[t1] * 100)}% damage against them (+${BANE_XP[t1]} XP)`, 'level');
      g.audio.play('skill');
    } else if (before === 0) g.notify(`New bestiary entry: ${ENEMIES[type].name}`, 'skill');
    if (e.def.passive) return;

    this.event('kill');
    this.event('killType', 1, { type });
    if (e.def.boss || e.eliteName || e.champ) this.event('elite');

    // fortune meter: a long run without an epic drop guarantees one
    let best = this.bestRank(e.loot);
    if (best >= 3) this.s.pity = 0;
    else if (++this.s.pity >= PITY_KILLS) {
      this.s.pity = 0;
      e.loot.push({ id: randomGear(Math.max(1, g.stats.level), 2, 'epic'), qty: 1 });
      best = Math.max(best, 3);
      g.notify('Fortune favours the persistent: something special dropped!', 'level');
    }

    // combo milestones (the combo counter itself goes up in the kill feedback that follows)
    const combo = g.juice.comboT > 0 ? g.juice.combo + 1 : 1;
    this.event('combo', combo);
    if (combo === 10) {
      g.stats.addBuff({ id: 'battle_fury', name: 'Battle Fury', time: 30, damage: 0.2 });
      g.ui.hud.showBanner('×10 combo', 'Battle Fury');
      g.notify('Battle Fury: +20% damage for 30 seconds.', 'level');
    } else if (combo === 20) {
      e.loot.push({ id: randomGear(Math.max(1, g.stats.level) + 1, 2, 'rare'), qty: 1 });
      best = Math.max(best, 2);
      g.ui.hud.showBanner('×20 combo', 'Spoils of the Rampage');
    }
    if (best >= 2) this.event('loot', 1, { rank: best });
  }

  private bestRank(items: { id: string }[]) {
    let best = 0;
    for (const l of items) { const r = item(l.id)?.rarity; if (r) best = Math.max(best, RANK[r]); }
    return best;
  }

  baneTier(type: EnemyType, kills = this.s.codex[type] ?? 0) {
    let t = 0;
    for (const n of BANE_TIERS) if (kills >= n) t++;
    return t;
  }

  /** damage multiplier against a type from bestiary progress */
  baneMul(type: EnemyType) { return 1 + BANE_BONUS[this.baneTier(type)]; }

  // ------------------------------------------------------------ chests
  /** A chest was opened for the first time and rolled its contents. */
  onChestRolled(items: { id: string }[]) {
    this.event('chest');
    const best = this.bestRank(items);
    if (best >= 2) this.event('loot', 1, { rank: best });
  }

  update(dt: number) {
    const g = this.g;
    this.clockT -= dt;
    if (this.clockT <= 0) { this.clockT = 20; this.rollover(); }
    // roll chests as the player comes near, so the ones holding something good can glint
    this.chestT -= dt;
    if (this.chestT <= 0) {
      this.chestT = 0.5;
      const p = g.player.pos;
      for (const c of g.chests) {
        if (!c.it.enabled) continue;
        const d = c.mesh.getWorldPosition(_w).distanceTo(p);
        if (d > 22 || c.it.indoor !== g.player.indoor) continue;
        if (!c.container.rolled) g.rollChest(c.container);
        const best = this.bestRank(c.container.items);
        if (best >= 2) this.glints.set(c.id, best); else this.glints.delete(c.id);
      }
    }
    for (const c of g.chests) {
      const best = this.glints.get(c.id);
      if (!best || !c.mesh.visible) continue;
      if (!c.container.items.length) { this.glints.delete(c.id); continue; }
      if (Math.random() < dt * (2 + best * 1.5)) {
        const w = c.mesh.getWorldPosition(_w);
        if (w.distanceTo(g.player.pos) > 30) continue;
        const col = parseInt(RARITY_COLOR[RARITIES[best]].slice(1), 16);
        g.effects.burst(new THREE.Vector3(w.x + (Math.random() - 0.5) * 0.9, w.y + 0.75, w.z + (Math.random() - 0.5) * 0.5), 1, col, 0.6, 1.1, -1.2, 'glows', 0.3);
      }
    }
  }

  // ------------------------------------------------------------ summary
  /** Short list of the nearest things to do, for the pause menu and the welcome-back card. */
  nextGoals(): string[] {
    const g = this.g;
    const st = g.stats;
    const out: string[] = [];
    out.push(`Level ${st.level + 1} in ${Math.max(0, Math.round(st.xpToNext - st.xp))} XP`);
    const open = this.s.daily.filter((d) => !d.done);
    if (open.length) {
      const d = open.reduce((a, b) => (b.count / b.need > a.count / a.need ? b : a));
      out.push(`Daily deed: ${d.text} (${d.count}/${d.need})${this.s.streak && this.s.lastStreakDate !== today() ? ` to keep your ${this.s.streak}-day streak` : ''}`);
    } else if (this.s.daily.length) out.push(`Daily deeds done. New ones in ${untilMidnight()}`);
    const tq = g.quests.tracked;
    if (tq && !g.quests.done(tq)) {
      const s = QUESTS[tq]?.stages[g.quests.stage(tq)];
      if (s) out.push(`${QUESTS[tq].name}: ${s.text}`);
    }
    // the bestiary tier closest to done
    let bane: [string, number] | null = null;
    for (const [type, n] of Object.entries(this.s.codex) as [EnemyType, number][]) {
      if (ENEMIES[type].boss || ENEMIES[type].passive) continue;
      const next = BANE_TIERS.find((x) => x > n);
      if (next && (!bane || next - n < bane[1])) bane = [`${next - n} more ${ENEMIES[type].name.toLowerCase()} kill${next - n > 1 ? 's' : ''} for ${ENEMIES[type].name} Bane ${'I'.repeat(this.baneTier(type) + 1)}`, next - n];
    }
    if (bane) out.push(bane[0]);
    if (!g.player.indoor) {
      let best: { d: number; a: number } | null = null;
      for (const poi of POIS) {
        if (g.discovered.has(poi.id)) continue;
        const d = Math.hypot(poi.x - g.player.pos.x, poi.z - g.player.pos.z);
        if (!best || d < best.d) best = { d, a: Math.atan2(poi.x - g.player.pos.x, -(poi.z - g.player.pos.z)) };
      }
      if (best) {
        const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
        const i = ((Math.round(best.a / (Math.PI / 4)) % 8) + 8) % 8;
        out.push(`An undiscovered place lies ${Math.round(best.d / 10) * 10} m to the ${dirs[i]}`);
      }
    }
    return out.slice(0, 5);
  }

  // ------------------------------------------------------------ save
  serialize() { return this.s; }

  load(d: Saved | undefined) {
    this.s = { ...Goals.fresh(), ...(d ?? {}) };
    this.glints.clear();
    this.rollover(false);
  }
}

const _w = new THREE.Vector3();
