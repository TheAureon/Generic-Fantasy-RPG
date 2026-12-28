import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RNG, smoothstep } from '../core/math';
import type { Terrain } from './Terrain';
import type { Collision } from './Collision';
import { POIS, WATER_LEVEL, WORLD_HALF } from '../data/world';
import { addWind } from '../render/Wind';
import { staticGeometry, type ModelName } from '../render/Assets';

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  /** surface kind for the structure shader (0 plain, 1 stone, 2 wood, 3 roof, 4 plaster) */
  surf?: number;
}

/** Merge primitive parts into one non-indexed, vertex-coloured geometry. */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const withSurf = parts.some((p) => p.surf !== undefined);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const p of parts) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    const keep = p.color < 0 ? g.getAttribute('color') : null;
    g.deleteAttribute('uv');
    if (g.getAttribute('normal')) g.deleteAttribute('normal');
    e.set(...(p.rot ?? [0, 0, 0]));
    q.setFromEuler(e);
    m.compose(new THREE.Vector3(...(p.pos ?? [0, 0, 0])), q, new THREE.Vector3(...(p.scale ?? [1, 1, 1])));
    g.applyMatrix4(m);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(Math.max(0, p.color));
    for (let i = 0; i < n; i++) {
      if (keep) { col[i * 3] = keep.getX(i); col[i * 3 + 1] = keep.getY(i); col[i * 3 + 2] = keep.getZ(i); }
      else { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (withSurf) g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(n).fill(p.surf ?? 0), 1));
    geos.push(g);
  }
  const out = mergeGeometries(geos, false)!;
  out.computeVertexNormals();
  return out;
}

const hash01 = (x: number) => { const v = Math.sin(x * 127.1) * 43758.5453; return v - Math.floor(v); };
const vcMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

function pineGeo(snowy: boolean): THREE.BufferGeometry {
  const leaf = 0x2e4a30, leaf2 = 0x3a5638, snowC = 0xe8ecf0;
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.18, 0.28, 2, 5), color: 0x5a3a22, pos: [0, 1, 0] },
    { geo: new THREE.ConeGeometry(2.2, 3.2, 7), color: snowy ? snowC : leaf, pos: [0, 2.8, 0] },
    { geo: new THREE.ConeGeometry(1.75, 2.8, 7), color: leaf2, pos: [0, 4.4, 0], rot: [0, 0.4, 0] },
    { geo: new THREE.ConeGeometry(1.2, 2.4, 7), color: snowy ? snowC : leaf, pos: [0, 5.9, 0] },
  ]);
}

function oakGeo(): THREE.BufferGeometry {
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.25, 0.4, 3, 6), color: 0x6a4428, pos: [0, 1.5, 0] },
    { geo: new THREE.CylinderGeometry(0.12, 0.18, 1.6, 5), color: 0x6a4428, pos: [0.6, 3, 0], rot: [0, 0, -0.7] },
    { geo: new THREE.IcosahedronGeometry(2.2, 0), color: 0x4a6a38, pos: [0, 4.4, 0] },
    { geo: new THREE.IcosahedronGeometry(1.6, 0), color: 0x557540, pos: [1.4, 3.8, 0.6] },
    { geo: new THREE.IcosahedronGeometry(1.5, 0), color: 0x426236, pos: [-1.2, 3.9, -0.6] },
  ]);
}

function birchGeo(): THREE.BufferGeometry {
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.14, 0.2, 4.5, 5), color: 0xe8e4d8, pos: [0, 2.25, 0] },
    { geo: new THREE.CylinderGeometry(0.15, 0.15, 0.15, 5), color: 0x303030, pos: [0, 1.4, 0] },
    { geo: new THREE.CylinderGeometry(0.15, 0.15, 0.12, 5), color: 0x303030, pos: [0, 2.7, 0] },
    { geo: new THREE.IcosahedronGeometry(1.5, 0), color: 0x8c9a50, pos: [0, 5, 0], scale: [1, 1.4, 1] },
    { geo: new THREE.IcosahedronGeometry(1.0, 0), color: 0x9aa65a, pos: [0.6, 4.2, 0.3] },
  ]);
}

function deadTreeGeo(): THREE.BufferGeometry {
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.15, 0.3, 3.5, 5), color: 0x5a4a3a, pos: [0, 1.75, 0] },
    { geo: new THREE.CylinderGeometry(0.06, 0.1, 1.5, 4), color: 0x5a4a3a, pos: [0.5, 3, 0], rot: [0, 0, -0.8] },
    { geo: new THREE.CylinderGeometry(0.06, 0.1, 1.2, 4), color: 0x5a4a3a, pos: [-0.4, 2.6, 0.2], rot: [0.3, 0, 0.9] },
  ]);
}

function rockGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 0);
  const p = g.getAttribute('position');
  const rng = new RNG(7);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * rng.range(0.8, 1.2), p.getY(i) * rng.range(0.6, 0.9), p.getZ(i) * rng.range(0.8, 1.2));
  return mergeParts([{ geo: g, color: 0xffffff }]);
}

function bushGeo(): THREE.BufferGeometry {
  return mergeParts([
    { geo: new THREE.IcosahedronGeometry(0.8, 0), color: 0x3e5c34, pos: [0, 0.5, 0] },
    { geo: new THREE.IcosahedronGeometry(0.6, 0), color: 0x48663a, pos: [0.5, 0.4, 0.2] },
  ]);
}

function grassGeo(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    parts.push({ geo: new THREE.ConeGeometry(0.06, 0.5, 3, 1, true), color: 0xffffff, pos: [Math.cos(i * 2.1) * 0.12, 0.25, Math.sin(i * 2.1) * 0.12], rot: [Math.cos(i * 2.1) * 0.3, 0, Math.sin(i * 2.1) * 0.3] });
  }
  const g = mergeParts(parts);
  // darker at the root, lighter at the tip
  const pos = g.getAttribute('position'), col = g.getAttribute('color');
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 0.5));
    const k = 0.45 + 0.65 * t;
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k * 0.9);
  }
  return g;
}

/** Side of one vegetation patch in metres (small ground decorations use double). */
const PATCH = 240;

interface Placement { x: number; y: number; z: number; s: number; r: number; c: THREE.Color }

export class Vegetation {
  group = new THREE.Group();
  private patches: THREE.InstancedMesh[] = [];

  constructor(private terrain: Terrain, private col: Collision) {}

  /** Returns false where nothing should be placed (roads, POIs, water...). */
  private blocked(x: number, z: number, margin = 1): boolean {
    if (this.terrain.roadDistanceAt(x, z) < 5 * margin) return true;
    for (const p of POIS) {
      const r = p.flatten > 0 ? p.flatten * (p.kind === 'village' ? 1.05 : 0.85) : 12;
      if (Math.hypot(x - p.x, z - p.z) < r * margin) return true;
    }
    return false;
  }

  build(extraBlocked: (x: number, z: number) => boolean) {
    const rng = new RNG(2024);
    const T = this.terrain;
    const pines: Placement[] = [], snowPines: Placement[] = [], oaks: Placement[] = [], birches: Placement[] = [],
      dead: Placement[] = [], rocks: Placement[] = [], bushes: Placement[] = [], grass: Placement[] = [];
    const step = 6.5;
    for (let z = -WORLD_HALF + 10; z < WORLD_HALF - 10; z += step) {
      for (let x = -WORLD_HALF + 10; x < WORLD_HALF - 10; x += step) {
        const px = x + rng.range(-step * 0.45, step * 0.45);
        const pz = z + rng.range(-step * 0.45, step * 0.45);
        const h = T.heightAt(px, pz);
        if (h < WATER_LEVEL + 0.8) continue;
        const slope = T.slopeAt(px, pz);
        const b = T.biomeAt(px, pz);
        const roll = rng.next();
        const blocked = this.blocked(px, pz) || extraBlocked(px, pz);
        const cluster = T.noise.noise(px * 0.02, pz * 0.02) * 0.5 + 0.5;
        // rocks anywhere, more on slopes and mountains
        if (!blocked && roll < 0.012 + slope * 0.25 + b.snow * 0.02) {
          rocks.push({ x: px, y: h - 0.3 - slope * 4, z: pz, s: rng.range(0.6, 2.6), r: rng.range(0, 6.28), c: new THREE.Color().setScalar(rng.range(0.42, 0.6)) });
          continue;
        }
        if (blocked || slope > 0.18) continue;
        const tree = rng.next();
        if (b.snow > 0.5) {
          if (tree < 0.12 * (1 - smoothstep(110, 150, h))) snowPines.push(this.pl(px, h, pz, rng, 0.8, 1.4));
          else if (tree < 0.14) dead.push(this.pl(px, h, pz, rng, 0.8, 1.2));
        } else if (b.forest > 0.4) {
          const dens = 0.42 * b.forest * (0.5 + cluster);
          if (tree < dens) {
            const kind = rng.next();
            if (kind < 0.55) pines.push(this.pl(px, h, pz, rng, 0.9, 1.6));
            else if (kind < 0.85) oaks.push(this.pl(px, h, pz, rng, 0.8, 1.3));
            else birches.push(this.pl(px, h, pz, rng, 0.9, 1.3));
          } else if (tree < dens + 0.1) bushes.push(this.pl(px, h, pz, rng, 0.7, 1.4));
        } else {
          if (tree < 0.035 * (0.3 + cluster * 1.6)) {
            if (rng.chance(0.6)) oaks.push(this.pl(px, h, pz, rng, 0.8, 1.4));
            else birches.push(this.pl(px, h, pz, rng, 0.9, 1.3));
          } else if (tree < 0.06) bushes.push(this.pl(px, h, pz, rng, 0.6, 1.2));
        }
      }
    }
    // dense grass in meadows/forests
    for (let i = 0; i < 70000 && grass.length < 26000; i++) {
      const px = rng.range(-WORLD_HALF + 20, WORLD_HALF - 20);
      const pz = rng.range(-WORLD_HALF + 20, WORLD_HALF - 20);
      const b = T.biomeAt(px, pz);
      if (b.snow > 0.3) continue;
      const h = T.heightAt(px, pz);
      if (h < WATER_LEVEL + 0.6 || T.roadDistanceAt(px, pz) < 3 || T.slopeAt(px, pz) > 0.2) continue;
      const c = new THREE.Color().setRGB(0.36 + b.meadow * 0.06, 0.48 + b.meadow * 0.05, 0.24).multiplyScalar(rng.range(0.8, 1.1));
      if (b.forest > 0.5) c.multiplyScalar(0.7);
      grass.push({ x: px, y: h, z: pz, s: rng.range(0.7, 1.4), r: rng.range(0, 6.28), c });
    }

    // Prefer the CC0 model library; fall back to procedural shapes if a model is missing.
    const split = <T,>(list: T[], n: number) => { const out: T[][] = Array.from({ length: n }, () => []); list.forEach((p, i) => out[Math.floor(hash01(i * 7.13) * n)].push(p)); return out; };
    const tree = (name: ModelName, h: number, list: Placement[], fallback: () => THREE.BufferGeometry, wind: number, radius: number) => {
      const geo = staticGeometry(name, h) ?? fallback();
      addWind(this.instanced(geo, list, true, radius), wind, 2);
    };
    const [pA, pB] = split(pines, 2);
    tree('tree_pine', 8, pA, () => pineGeo(false), 0.016, 0.45);
    tree('tree_pine_tall', 10, pB, () => pineGeo(false), 0.014, 0.4);
    const [oA, oB, oC] = split(oaks, 3);
    tree('tree_oak', 7, oA, oakGeo, 0.022, 0.5);
    tree('tree_fat', 6.5, oB, oakGeo, 0.022, 0.55);
    tree('tree_dark', 8, oC, oakGeo, 0.02, 0.5);
    tree('tree_autumn', 7, birches, birchGeo, 0.03, 0.35);
    addWind(this.instanced(pineGeo(true), snowPines, true, 0.45), 0.015, 2);
    this.instanced(deadTreeGeo(), dead, true, 0.3);
    const [rA, rB, rC] = split(rocks, 3);
    this.instanced(staticGeometry('rock_large', 1.1) ?? rockGeo(), rA, true, 0.9, true);
    this.instanced(staticGeometry('rock_small', 1.0) ?? rockGeo(), rB, true, 0.9, true);
    this.instanced(staticGeometry('rock_tall', 1.6) ?? rockGeo(), rC, true, 0.7, true);
    const [bA, bB] = split(bushes, 2);
    addWind(this.instanced(staticGeometry('bush', 1.1) ?? bushGeo(), bA, false, 0), 0.05, 0.2);
    addWind(this.instanced(staticGeometry('bush_large', 1.6) ?? bushGeo(), bB, false, 0), 0.04, 0.2);
    this.decor(rng, extraBlocked);
    const grassMat = this.instanced(grassGeo(), grass, false, 0, false, false);
    addWind(grassMat, 0.35, 0);
    grassMat.side = THREE.DoubleSide;
  }

  /** Small ground decorations: flowers, mushrooms, stumps, logs, crystals, pumpkins. */
  private decor(rng: RNG, extraBlocked: (x: number, z: number) => boolean) {
    const T = this.terrain;
    const lists: Record<string, Placement[]> = { flower_red: [], mushroom_red: [], stump: [], log: [], crystal_rock: [] };
    for (let i = 0; i < 26000; i++) {
      const x = rng.range(-WORLD_HALF + 30, WORLD_HALF - 30), z = rng.range(-WORLD_HALF + 30, WORLD_HALF - 30);
      const h = T.heightAt(x, z);
      if (h < WATER_LEVEL + 0.8 || T.slopeAt(x, z) > 0.2 || this.blocked(x, z, 0.8) || extraBlocked(x, z)) continue;
      const b = T.biomeAt(x, z);
      const r = rng.next();
      if (b.snow > 0.6) { if (r < 0.03) lists.crystal_rock.push(this.pl(x, h, z, rng, 0.6, 1.3)); continue; }
      if (b.meadow > 0.6 && r < 0.12) lists.flower_red.push(this.pl(x, h, z, rng, 0.6, 1.1));
      else if (b.forest > 0.5 && r < 0.05) lists.mushroom_red.push(this.pl(x, h, z, rng, 0.6, 1.3));
      else if (b.forest > 0.4 && r < 0.075) lists.stump.push(this.pl(x, h, z, rng, 0.8, 1.2));
      else if (r < 0.085) lists.log.push(this.pl(x, h - 0.05, z, rng, 0.8, 1.2));
    }
    const sizes: Record<string, number> = { flower_red: 0.45, mushroom_red: 0.35, stump: 0.6, log: 0.55, crystal_rock: 0.9 };
    for (const [name, list] of Object.entries(lists)) {
      const geo = staticGeometry(name as ModelName, sizes[name]);
      if (!geo || !list.length) continue;
      const collide = name === 'stump' || name === 'log' || name === 'crystal_rock';
      const m = this.instanced(geo, list, collide, name === 'log' ? 0.6 : 0.45, false, name !== 'flower_red', PATCH * 2);
      if (name === 'crystal_rock') { (m as THREE.MeshLambertMaterial).emissive = new THREE.Color(0x203048); }
      if (name === 'flower_red') addWind(m, 0.25, 0);
    }
  }

  private pl(x: number, y: number, z: number, rng: RNG, s0: number, s1: number): Placement {
    const v = rng.range(0.85, 1.1);
    return { x, y, z, s: rng.range(s0, s1), r: rng.range(0, 6.28), c: new THREE.Color(v, v, v) };
  }

  /**
   * One species is split into square patches of the map, each its own InstancedMesh
   * sharing one geometry and material. A single mesh spanning the whole 1.6 km map
   * can never be skipped, so every tree was drawn every frame (and again into the
   * shadow map) even when it was behind the camera. Per-patch meshes let the
   * renderer skip patches outside the view and outside the sun's shadow box, and
   * `update()` hides patches that lie wholly inside the fog where nothing shows.
   */
  private instanced(geo: THREE.BufferGeometry, list: Placement[], collide: boolean, radius: number, rock = false, shadow = true, cell = PATCH): THREE.Material {
    const material = vcMat();
    const mat4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const cells = new Map<number, Placement[]>();
    const per = Math.ceil((WORLD_HALF * 2) / cell);
    for (const p of list) {
      const ci = Math.min(per - 1, Math.max(0, Math.floor((p.x + WORLD_HALF) / cell)));
      const cj = Math.min(per - 1, Math.max(0, Math.floor((p.z + WORLD_HALF) / cell)));
      const k = cj * per + ci;
      let c = cells.get(k);
      if (!c) cells.set(k, (c = []));
      c.push(p);
      if (collide) {
        const r = rock ? p.s * 1.05 : radius * p.s;
        this.col.addCircle(p.x, p.z, r, p.y - 2, p.y + (rock ? p.s * 0.8 : 8 * p.s));
      }
    }
    if (!list.length) cells.set(0, []);
    for (const items of cells.values()) {
      const m = new THREE.InstancedMesh(geo, material, Math.max(1, items.length));
      m.count = items.length;
      items.forEach((p, i) => {
        q.setFromAxisAngle(up, p.r);
        const sc = rock ? new THREE.Vector3(p.s * 1.2, p.s, p.s) : new THREE.Vector3(p.s, p.s, p.s);
        mat4.compose(new THREE.Vector3(p.x, p.y, p.z), q, sc);
        m.setMatrixAt(i, mat4);
        m.setColorAt(i, p.c);
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      m.computeBoundingSphere();
      // wind sways tops by up to ~0.3 m: pad the bounds so swaying edges are never clipped
      if (m.boundingSphere) m.boundingSphere.radius += 1;
      this.group.add(m);
      if (m.boundingSphere) this.patches.push(m);
    }
    return material;
  }

  /** Hide patches that sit entirely beyond the fog's far edge, where they render as pure fog colour. */
  update(camera: THREE.Vector3, fogFar: number) {
    for (const m of this.patches) {
      const b = m.boundingSphere!;
      m.visible = b.center.distanceTo(camera) - b.radius < fogFar;
    }
  }
}
