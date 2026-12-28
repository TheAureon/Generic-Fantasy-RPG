/**
 * Mixes the newer fighting styles into the world without touching hand-placed spawns:
 * camps gain shieldbearers, healers, bombers and berserkers; dungeons gain rat swarms
 * and shades; the hills gain roaming ogres; graveyards gain shades at night.
 */
import type { SpawnSpec } from '../world/Structures';
import type { EnemyType } from '../data/enemies';
import { POIS, WATER_LEVEL } from '../data/world';
import type { Terrain } from '../world/Terrain';

/** small deterministic RNG so the world is the same every session */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}
const hashStr = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };

export function addVariety(specs: SpawnSpec[], terrain: Terrain) {
  const out: SpawnSpec[] = [];
  const groups = new Map<string, SpawnSpec[]>();
  for (const s of specs) if (s.group && !s.unique) (groups.get(s.group) ?? groups.set(s.group, []).get(s.group)!).push(s);

  const near = (s: SpawnSpec, type: EnemyType, r: () => number, dist = 3): SpawnSpec => {
    const a = r() * Math.PI * 2;
    return { type, x: s.x + Math.cos(a) * dist, z: s.z + Math.sin(a) * dist, y: s.y, indoor: s.indoor, leash: s.leash, night: s.night, group: s.group };
  };

  for (const [name, list] of groups) {
    const r = rng(hashStr(name));
    const types = new Set(list.map((s) => s.type));
    const first = list[0];
    if (types.has('bandit') || types.has('smuggler')) {
      if (list.length >= 2 || r() < 0.5) out.push(near(first, 'bandit_shield', r));
      if (list.length >= 3 && r() < 0.8) out.push(near(first, 'hedge_priest', r, 6));
    }
    if (types.has('goblin') && r() < 0.85) out.push(near(first, 'goblin_bomber', r, 5));
    if (types.has('orc') && r() < 0.9) out.push(near(first, 'orc_berserker', r));
    if (first.indoor && (types.has('skeleton') || types.has('zombie') || types.has('wight') || types.has('pale_knight') || types.has('frost_wight'))) {
      const roll = r();
      // dungeon spawns sit in the middle of 4 m tiles: stay well inside the tile
      if (roll < 0.3) for (let i = 0; i < 3; i++) out.push(near(first, 'giant_rat', r, 0.6 + r() * 0.6));
      else if (roll < 0.5) out.push(near(first, 'shade', r, 1.1));
    }
  }

  // roaming hill ogres, in pairs, well away from settlements
  const r = rng(77123);
  let ogres = 0;
  for (let tries = 0; tries < 400 && ogres < 9; tries++) {
    const x = (r() * 2 - 1) * 640, z = (r() * 2 - 1) * 640;
    const h = terrain.heightAt(x, z);
    if (h < WATER_LEVEL + 3 || h > 60 || terrain.normalAt(x, z).y < 0.85) continue;
    if (POIS.some((p) => Math.hypot(p.x - x, p.z - z) < 110)) continue;
    if (terrain.roadDistanceAt(x, z) < 25) continue;
    const group = `ogres_${ogres}`;
    out.push({ type: 'ogre', x, z, group, leash: 45 });
    if (r() < 0.5) out.push({ type: 'ogre', x: x + 5, z: z + 3, group, leash: 45 });
    ogres++;
  }
  // shades drift through ruins and graveyards after dark
  for (const p of POIS) {
    if (p.kind !== 'ruin' && p.kind !== 'shrine' && p.kind !== 'stone') continue;
    out.push({ type: 'shade', x: p.x + 14, z: p.z - 10, night: true, group: `shade_${p.id}`, leash: 35 });
  }
  return out;
}
