import { QUESTS } from '../data/quests';
import type { Notifier } from './types';

export interface QuestState {
  stage: number;
  done: boolean;
  count: number;
  order: number;
}

export interface Reward {
  gold?: number;
  xp?: number;
  items?: [string, number][];
}

export class QuestLog {
  state: Record<string, QuestState> = {};
  tracked: string | null = null;
  private order = 0;
  onReward: ((r: Reward) => void) | null = null;

  constructor(private n: Notifier) {}

  stage(id: string) { return this.state[id]?.stage ?? 0; }
  done(id: string) { return !!this.state[id]?.done; }
  active(id: string) { const s = this.state[id]; return !!s && !s.done; }

  start(id: string) {
    if (this.state[id]) return;
    this.state[id] = { stage: 10, done: false, count: 0, order: this.order++ };
    this.n.notify(`Quest started: ${QUESTS[id].name}`, 'quest');
    if (!this.tracked || QUESTS[id].kind === 'main') this.tracked = id;
    const st = QUESTS[id].stages[10];
    if (st) this.n.notify(st.text, 'info');
  }

  set(id: string, stage: number) {
    const s = this.state[id];
    if (!s) return;
    if (stage <= s.stage) return;
    s.stage = stage;
    const st = QUESTS[id].stages[stage];
    if (st) this.n.notify(st.text, 'quest');
  }

  incr(id: string) {
    const s = this.state[id];
    if (!s) return 0;
    return ++s.count;
  }

  complete(id: string, reward: Reward = {}) {
    const s = this.state[id] ?? (this.state[id] = { stage: 10, done: false, count: 0, order: this.order++ });
    if (s.done) return;
    s.stage = 100;
    s.done = true;
    this.n.notify(`Quest completed: ${QUESTS[id].name}`, 'quest');
    this.onReward?.(reward);
    if (this.tracked === id) {
      const next = Object.entries(this.state).filter(([, v]) => !v.done).sort((a, b) => (QUESTS[a[0]].kind === 'main' ? -1 : 0) - (QUESTS[b[0]].kind === 'main' ? -1 : 0))[0];
      this.tracked = next ? next[0] : null;
    }
  }

  list() {
    return Object.entries(this.state).sort((a, b) => b[1].order - a[1].order);
  }

  serialize() { return { state: this.state, tracked: this.tracked, order: this.order }; }
  load(d: ReturnType<QuestLog['serialize']>) { this.state = d.state; this.tracked = d.tracked; this.order = d.order; }
}
