import * as THREE from 'three';
import { RNG } from '../core/math';
import type { Terrain } from './Terrain';
import { POIS, WATER_LEVEL } from '../data/world';

const PIT = POIS.find((p) => p.id === 'arena') ?? { x: 1e9, z: 1e9 };
import { windStrength, windTime } from '../render/Wind';

/**
 * Dense ground cover around the player: grass, wildflowers, ferns and pebbles.
 *
 * The map is too big to fill with grass everywhere, so the ground near the
 * player is cut into 12 m cells. Each cell is filled from a seed made from its
 * grid position, so it always looks the same when you come back. As the player
 * moves, cells that fall out of range are refilled with the cells coming into
 * range. A shader shrinks everything near the edge of the range so there is no
 * hard line where the grass stops.
 */

const CELL = 12;
/** cells on each side of the player's cell */
const R = 6;
const SIDE = R * 2 + 1;
const FAR = R * CELL - 4;

interface Ctx { x: number; z: number; h: number; slope: number; snow: number; forest: number; meadow: number; patch: number; road: number }

interface LayerDef {
  geo: THREE.BufferGeometry;
  perCell: number;
  wind: number;
  /** returns an instance colour (null = skip this spot) */
  pick: (c: Ctx, rng: RNG) => THREE.Color | null;
  scale: [number, number];
  /** tilt the instance to the slope a little */
  shadow?: boolean;
}

interface Layer { def: LayerDef; mesh: THREE.InstancedMesh; mat: THREE.MeshLambertMaterial }

// ---------------------------------------------------------------- geometry
function tri(out: number[], col: number[], a: number[], b: number[], c: number[], ca: number[], cb: number[], cc: number[]) {
  out.push(...a, ...b, ...c);
  col.push(...ca, ...cb, ...cc);
}

function finish(pos: number[], col: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // grass normals point up so blades are lit like the ground they grow from
  const n = g.getAttribute('normal');
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.25, 1, n.getZ(i) * 0.25);
  return g;
}

/** a clump of flat, bent blades; dark at the root, light at the tip */
function grassClump(blades: number, height: number, seed: number) {
  const rng = new RNG(seed);
  const pos: number[] = [], col: number[] = [];
  const root = [0.42, 0.42, 0.4], tip = [1.08, 1.08, 0.92];
  for (let i = 0; i < blades; i++) {
    const a = rng.range(0, Math.PI * 2), r = rng.range(0, 0.22);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = rng.range(0.045, 0.075), h = height * rng.range(0.6, 1.15);
    const yaw = rng.range(0, Math.PI);
    const lean = rng.range(0.1, 0.35), la = rng.range(0, Math.PI * 2);
    const dx = Math.cos(yaw) * w, dz = Math.sin(yaw) * w;
    const tx = x + Math.cos(la) * lean * h, tz = z + Math.sin(la) * lean * h;
    tri(pos, col, [x - dx, 0, z - dz], [x + dx, 0, z + dz], [tx, h, tz], root, root, tip);
  }
  return finish(pos, col);
}

/** dry seed-head grass: a few long stalks with a pale tuft */
function seedGrass(seed: number) {
  const rng = new RNG(seed);
  const pos: number[] = [], col: number[] = [];
  const stem = [0.55, 0.55, 0.45], head = [1.25, 1.15, 0.8];
  for (let i = 0; i < 4; i++) {
    const a = rng.range(0, 6.28), r = rng.range(0, 0.15);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = rng.range(0.7, 1.0), lean = rng.range(0.05, 0.2), la = rng.range(0, 6.28);
    const tx = x + Math.cos(la) * lean, tz = z + Math.sin(la) * lean;
    const w = 0.018;
    tri(pos, col, [x - w, 0, z], [x + w, 0, z], [tx, h, tz], stem, stem, stem);
    // seed head: a small diamond near the top
    const hx = tx, hz = tz, hy = h;
    tri(pos, col, [hx - 0.04, hy - 0.12, hz], [hx + 0.04, hy - 0.12, hz], [hx, hy + 0.06, hz], head, head, head);
    tri(pos, col, [hx, hy - 0.12, hz - 0.04], [hx, hy - 0.12, hz + 0.04], [hx, hy + 0.06, hz], head, head, head);
  }
  return finish(pos, col);
}

/** a few flower stems with small four-petal heads in one colour */
function flowerClump(petal: number, seed: number) {
  const rng = new RNG(seed);
  const pos: number[] = [], col: number[] = [];
  const stem = [0.3, 0.45, 0.22];
  const c = new THREE.Color(petal);
  const pc = [c.r, c.g, c.b], mid = [1, 0.85, 0.3];
  const n = 3 + Math.floor(rng.next() * 3);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, 6.28), r = rng.range(0, 0.25);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = rng.range(0.22, 0.42);
    tri(pos, col, [x - 0.015, 0, z], [x + 0.015, 0, z], [x, h, z], stem, stem, stem);
    const s = rng.range(0.05, 0.075);
    for (let k = 0; k < 4; k++) {
      const pa = (k / 4) * Math.PI * 2 + a;
      const px = x + Math.cos(pa) * s, pz = z + Math.sin(pa) * s;
      const qa = pa + Math.PI / 4;
      tri(pos, col, [x, h + 0.01, z], [px + Math.cos(qa) * s * 0.5, h + 0.02, pz + Math.sin(qa) * s * 0.5], [px - Math.cos(qa) * s * 0.5, h + 0.02, pz - Math.sin(qa) * s * 0.5], mid, pc, pc);
    }
  }
  const g = finish(pos, col);
  return g;
}

/** a fern: fronds arching out from the centre */
function fern(seed: number) {
  const rng = new RNG(seed);
  const pos: number[] = [], col: number[] = [];
  const base = [0.32, 0.46, 0.26], tipc = [0.5, 0.7, 0.36];
  const n = 6 + Math.floor(rng.next() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const L = rng.range(0.6, 0.9), up = rng.range(0.35, 0.55);
    const ca = Math.cos(a), sa = Math.sin(a);
    const w = 0.12;
    const mid = [ca * L * 0.5, up, sa * L * 0.5], end = [ca * L, up * 0.55, sa * L];
    const px = -sa * w, pz = ca * w;
    tri(pos, col, [0, 0.02, 0], [mid[0] + px, mid[1], mid[2] + pz], [mid[0] - px, mid[1], mid[2] - pz], base, tipc, tipc);
    tri(pos, col, [mid[0] + px, mid[1], mid[2] + pz], end, [mid[0] - px, mid[1], mid[2] - pz], tipc, tipc, tipc);
  }
  return finish(pos, col);
}

function pebbles(seed: number) {
  const rng = new RNG(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.IcosahedronGeometry(rng.range(0.07, 0.16), 0).toNonIndexed();
    g.scale(1, rng.range(0.45, 0.7), 1);
    g.translate(rng.range(-0.3, 0.3), 0.02, rng.range(-0.3, 0.3));
    parts.push(g);
  }
  const pos: number[] = [], col: number[] = [];
  for (const g of parts) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(1, 1, 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** merge a few variants into one geometry so clumps don't all look alike */
function variants(make: (seed: number) => THREE.BufferGeometry) {
  // one geometry per layer keeps it to one draw call; variety comes from rotation and scale
  return make(Math.floor(Math.random() * 1000));
}

// ---------------------------------------------------------------- material
function coverMaterial(wind: number, far: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWindTime = windTime;
    sh.uniforms.uWindStrength = windStrength;
    sh.uniforms.uFar = far;
    sh.vertexShader = 'uniform float uWindTime;\nuniform float uWindStrength;\nuniform float uFar;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        // shrink toward the edge of the covered area so it fades out instead of ending in a line
        float d = distance(ip.xz, cameraPosition.xz);
        float k = 1.0 - smoothstep(uFar - 26.0, uFar, d);
        transformed *= k;
        float h = max(0.0, position.y);
        float ph = ip.x * 0.31 + ip.z * 0.23;
        float gust = 0.55 + 0.45 * sin(uWindTime * 0.4 + ip.x * 0.013 + ip.z * 0.007);
        float sway = (sin(uWindTime * 2.1 + ph) * 0.7 + sin(uWindTime * 3.7 + ph * 1.9) * 0.3) * gust * uWindStrength;
        transformed.x += sway * h * ${wind.toFixed(3)};
        transformed.z += sway * h * ${(wind * 0.7).toFixed(3)} * cos(ph);
      }`,
    );
    // both faces of a blade use the upward normal, so the back side isn't black
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
    );
  };
  m.customProgramCacheKey = () => `cover_${wind}`;
  return m;
}

// ---------------------------------------------------------------- the system
export class GroundCover {
  group = new THREE.Group();
  private layers: Layer[] = [];
  /** cell key -> slot */
  private slots = new Map<string, number>();
  private slotKey: (string | null)[] = new Array(SIDE * SIDE).fill(null);
  private centre: [number, number] | null = null;
  private far = { value: FAR };
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(private terrain: Terrain, private blocked: (x: number, z: number) => boolean) {
    const grassCol = (c: Ctx, rng: RNG) => {
      // meadow green with drier, yellower patches; darker in forests
      const dry = Math.max(0, c.patch - 0.35) * 1.2;
      const col = this.c.setRGB(0.34 + dry * 0.16, 0.47 + dry * 0.02, 0.22 - dry * 0.04).multiplyScalar(rng.range(0.85, 1.12));
      if (c.forest > 0.5) col.multiplyScalar(0.78);
      return col.clone();
    };
    const defs: LayerDef[] = [
      {
        geo: variants((s) => grassClump(7, 0.55, s)), perCell: 90, wind: 0.42, scale: [0.7, 1.35],
        pick: (c, rng) => (c.snow > 0.35 || c.road < 2.2 || c.slope > 0.32 ? null : rng.next() < (c.forest > 0.6 ? 0.55 : 1) ? grassCol(c, rng) : null),
      },
      {
        geo: variants(seedGrass), perCell: 14, wind: 0.5, scale: [0.8, 1.25],
        pick: (c, rng) => (c.meadow < 0.5 || c.road < 3 || c.slope > 0.25 || rng.next() > 0.25 + c.patch * 0.7 ? null : new THREE.Color().setScalar(rng.range(0.85, 1.1))),
      },
      ...[0xf4e070, 0xf2f0e8, 0xa070d0, 0x6a90e0, 0xe85a4a].map((petal, i): LayerDef => ({
        geo: flowerClump(petal, 100 + i), perCell: 3, wind: 0.45, scale: [0.8, 1.3],
        pick: (c, rng) => {
          if (c.meadow < 0.45 || c.road < 3 || c.slope > 0.25) return null;
          // flowers grow in drifts: each colour favours its own patches
          const drift = Math.sin(c.x * 0.045 + i * 1.7) * Math.cos(c.z * 0.038 - i * 2.3);
          return rng.next() < 0.15 + Math.max(0, drift) * 1.1 ? new THREE.Color().setScalar(rng.range(0.85, 1.1)) : null;
        },
      })),
      {
        geo: variants(fern), perCell: 7, wind: 0.18, scale: [0.8, 1.5],
        pick: (c, rng) => (c.forest < 0.45 || c.road < 3 || c.slope > 0.3 || rng.next() > c.forest * 0.9 ? null : new THREE.Color().setScalar(rng.range(0.8, 1.1))),
      },
      {
        geo: variants(pebbles), perCell: 3, wind: 0, scale: [0.7, 1.6],
        pick: (c, rng) => (c.road < 1.5 ? null : new THREE.Color().setScalar(c.snow > 0.5 ? rng.range(0.55, 0.7) : rng.range(0.38, 0.55))),
      },
    ];
    for (const def of defs) {
      const mat = coverMaterial(def.wind, this.far);
      const mesh = new THREE.InstancedMesh(def.geo, mat, def.perCell * SIDE * SIDE);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < mesh.count; i++) { mesh.setMatrixAt(i, this.zero); mesh.setColorAt(i, this.c.setRGB(1, 1, 1)); }
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.layers.push({ def, mesh, mat });
    }
  }

  /** call every frame with the camera / player position */
  update(x: number, z: number) {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    if (this.centre && this.centre[0] === ci && this.centre[1] === cj) return;
    this.centre = [ci, cj];
    // which cells should exist now
    const want = new Set<string>();
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) want.add(`${ci + di},${cj + dj}`);
    // free slots whose cell went out of range
    const free: number[] = [];
    for (let s = 0; s < this.slotKey.length; s++) {
      const k = this.slotKey[s];
      if (k === null || !want.has(k)) { if (k !== null) this.slots.delete(k); this.slotKey[s] = null; free.push(s); }
    }
    let changed = false;
    for (const k of want) {
      if (this.slots.has(k)) continue;
      const s = free.pop()!;
      this.slots.set(k, s);
      this.slotKey[s] = k;
      const [i, j] = k.split(',').map(Number);
      this.fill(s, i, j);
      changed = true;
    }
    if (changed) for (const l of this.layers) { l.mesh.instanceMatrix.needsUpdate = true; if (l.mesh.instanceColor) l.mesh.instanceColor.needsUpdate = true; }
  }

  private fill(slot: number, ci: number, cj: number) {
    const T = this.terrain;
    const cx = (ci + 0.5) * CELL, cz = (cj + 0.5) * CELL;
    const b = T.biomeAt(cx, cz);
    // settlements: keep streets and yards mostly clear
    let town = 1;
    for (const p of POIS) if (p.kind === 'village' && Math.hypot(p.x - cx, p.z - cz) < p.flatten * 0.9) town = 0.55;
    const patch = T.noise.noise(cx * 0.012 + 40, cz * 0.012 - 17) * 0.5 + 0.5;
    this.layers.forEach((l, li) => {
      const rng = new RNG(((ci * 73856093) ^ (cj * 19349663) ^ (li * 83492791)) >>> 0);
      const base = slot * l.def.perCell;
      for (let n = 0; n < l.def.perCell; n++) {
        const idx = base + n;
        const x = ci * CELL + rng.next() * CELL, z = cj * CELL + rng.next() * CELL;
        const rot = rng.range(0, Math.PI * 2), sc = rng.range(l.def.scale[0], l.def.scale[1]);
        if (rng.next() > town) { l.mesh.setMatrixAt(idx, this.zero); continue; }
        const h = T.heightAt(x, z);
        if (h < WATER_LEVEL + 0.35) { l.mesh.setMatrixAt(idx, this.zero); continue; }
        const ctx: Ctx = { x, z, h, slope: T.slopeAt(x, z), snow: b.snow, forest: b.forest, meadow: b.meadow, patch, road: T.roadDistanceAt(x, z) };
        const col = l.def.pick(ctx, rng);
        if (!col || this.blocked(x, z) || Math.hypot(x - PIT.x, z - PIT.z) < 18) { l.mesh.setMatrixAt(idx, this.zero); continue; }
        this.e.set(0, rot, 0);
        this.q.setFromEuler(this.e);
        this.m4.compose(this.v.set(x, h - 0.02, z), this.q, this.s.set(sc, sc, sc));
        l.mesh.setMatrixAt(idx, this.m4);
        l.mesh.setColorAt(idx, col);
      }
    });
  }

  /** force a full refill next update (after teleporting etc.) */
  reset() { this.centre = null; }
}
