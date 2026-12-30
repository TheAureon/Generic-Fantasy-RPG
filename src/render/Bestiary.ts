import { Beast, DrakeBeast, SerpentBeast, WerewolfBeast, LeshyBeast, HydraBeast, OniBeast, LanternBeast, FenghuangBeast, GriffinBeast, CatBeast, PlumedSerpentBeast, type BeastKind } from './Beasts';
import { BruteBeast, WraithBeast, BRUTES, WRAITHS } from './Folk';

export { Beast };

const DRAKES: Record<string, import('./Beasts').DrakeSpec> = {
  wyvern: { height: 3.2, scales: 0x6a4a32, belly: 0xc8a070, skin: 0x8a3a28, edge: 0x3a1a12, horn: 0xd8c8a8, eyes: 0xffb020 },
  storm_drake: { height: 3.9, four: true, scales: 0x4a5a78, belly: 0x9aaac0, skin: 0x3a4a6a, edge: 0x1a2236, horn: 0xc8d0e0, eyes: 0x80e0ff, runes: 0x60d0ff },
};

/** a body made in code for this enemy, if it has one */
export function sculptedFor(id: string, kind?: BeastKind, scale = 1, tint?: number): Beast | null {
  if (kind) return makeBeast(kind, scale, tint);
  if (DRAKES[id]) return new DrakeBeast(DRAKES[id]);
  if (id === 'basilisk') return new SerpentBeast(1.25);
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
    case 'jaguar': return new CatBeast(tint === 0x1a1a1e ? { fur: 0x2c2a34, belly: 0x3a3842, spots: 0x111014, eyes: 0x60ff90, seed: 5153 } : { fur: 0xd8a040, belly: 0xf0e0c0, spots: 0x2a1a10, eyes: 0xe8d040 }, scale);
    case 'ahuizotl': return new CatBeast({ fur: tint ?? 0x3a5560, belly: 0x6a7a78, eyes: 0x60e0ff, tailHand: true, length: 0.8, seed: 5252 }, scale);
    case 'plumed': return new PlumedSerpentBeast(scale);
  }
}
