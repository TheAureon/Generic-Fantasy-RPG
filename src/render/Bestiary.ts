import { Beast, WerewolfBeast, LeshyBeast, HydraBeast, OniBeast, LanternBeast, FenghuangBeast, GriffinBeast, type BeastKind } from './Beasts';
import { BruteBeast, WraithBeast, BRUTES, WRAITHS } from './Folk';

export { Beast };

/** a body made in code for this enemy, if it has one */
export function sculptedFor(id: string, kind?: BeastKind, scale = 1, tint?: number): Beast | null {
  if (kind) return makeBeast(kind, scale, tint);
  if (BRUTES[id]) return new BruteBeast(BRUTES[id]);
  if (WRAITHS[id]) return new WraithBeast(WRAITHS[id]);
  return null;
}

export function makeBeast(kind: BeastKind, scale = 1, tint?: number): Beast {
  switch (kind) {
    case 'werewolf': return new WerewolfBeast(scale);
    case 'leshy': return new LeshyBeast(scale);
    case 'hydra': return new HydraBeast(scale);
    case 'oni': return tint ? new OniBeast(scale, tint, 0xe8e0d0, 0xd8b040) : new OniBeast(scale);
    case 'lantern': return new LanternBeast(scale);
    case 'fenghuang': return new FenghuangBeast(scale);
    case 'griffin': return new GriffinBeast(scale);
  }
}
