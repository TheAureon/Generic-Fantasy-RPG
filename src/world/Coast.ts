import * as THREE from 'three';
import { Builder } from './Builder';
import type { Collision } from './Collision';
import { Dungeon, type DungeonDef } from './Dungeon';
import type { Spot } from './Structures';
import type { EnemyType } from '../data/enemies';
import { RNG, Simplex2 } from '../core/math';
import { mat, mesh } from '../render/Materials';

/** where the coast lies: far over the western sea */
export const COAST_ORIGIN = new THREE.Vector3(-3400, 0, 0);
export const COAST_HALF = 98;

const COAST_DEF: DungeonDef = {
  id: 'coast', name: 'The Sunscale Coast', origin: COAST_ORIGIN, map: [], wall: [0, 0, 0], floor: [0, 0, 0], torch: 0,
  enemies: {}, chests: {}, pickups: {},
};

const LIME = 0xd8ccb0, OCHRE = 0xc89a5a, THATCH = 0xb89a5a, TIMBER = 0x5a3e28, STONE = 0xa89a82, STONE_D = 0x7a6e5e, MOSS = 0x5a7a3a;
const JADE = 0x3a9a7a, RED = 0xa83a28, GOLD = 0xd8b040;

/**
 * The Sunscale Coast: a jungle shore across the western sea, reached by ship from Saltmere. Built
 * like the Jade Isles (its own floor and collision, lit by the open sky). North is -z.
 * Tecalli, the harbour village, lies on the south shore with its ball court and cacao grove; the
 * Pyramid of the Sun rises from the jungle in the middle; the drowned cenote lies to the west, the
 * Jaguar Lodge to the east and the old star-watchers' tower to the north-west.
 */
export class Coast extends Dungeon {
  spots: Record<string, Spot & { y?: number }> = {};
  marks: Record<string, THREE.Vector3> = {};
  private b!: Builder;
  private noise = new Simplex2(1919);
  /** places kept clear of jungle */
  private clear: [number, number, number][] = [];

  constructor(private c: Collision) { super(c, COAST_DEF); }

  private W(x: number, z: number, y = 0) { return new THREE.Vector3(COAST_ORIGIN.x + x, y, COAST_ORIGIN.z + z); }

  override build() {
    const b = this.b = new Builder(this.c);
    b.push(COAST_ORIGIN.x, 0, COAST_ORIGIN.z);
    this.ground();
    this.village();
    this.ballCourt();
    this.cacaoGrove();
    this.pyramid();
    this.cenote();
    this.lodge();
    this.observatory();
    this.jungle();
    b.pop();
    this.group.add(b.build());
    this.entry.copy(this.W(-10, 116, 0.05));
  }

  // ----------------------------------------------------------------- ground & sea
  private ground() {
    const O = COAST_ORIGIN, H = COAST_HALF;
    this.c.addBox(O.x, O.z, H * 2, H * 2, 0, -2, 0, true);
    const wall = (x: number, z: number, w: number, d: number) => this.c.addBox(O.x + x, O.z + z, w, d, 0, -2, 8, false);
    wall(0, -H - 1, H * 2 + 4, 2); wall(-H - 1, 0, 2, H * 2 + 4); wall(H + 1, 0, 2, H * 2 + 4);
    // a gap in the south wall for the pier at x = -10
    wall(-H / 2 - 9, H + 1, H - 18, 2); wall(H / 2 - 1, H + 1, H + 2, 2);
    const S = 240, seg = 110;
    const geo = new THREE.PlaneGeometry(S, S, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const edge = Math.max(Math.abs(x), Math.abs(z));
      const n = this.noise.noise(x * 0.04, z * 0.04), n2 = this.noise.noise(x * 0.15 + 9, z * 0.15);
      let y = 0;
      if (edge > H - 2) y = -Math.min(3, (edge - (H - 2)) * 0.22) + n * 0.2;
      pos.setY(i, y - 0.02);
      const beach = edge > H - 12 && z > -H + 6;
      if (beach) c.setHex(0xe0d0a8).offsetHSL(0, 0, n2 * 0.03);
      else c.setHex(0x3e6a2a).offsetHSL(n * 0.02, 0.04, n * 0.05 + n2 * 0.03); // the jungle floor: deep green
      // red-earth paths between the places
      const path = (Math.abs(x + 4) < 2.4 && z > -12 && z < 96) || (Math.abs(z - 20) < 2.2 && Math.abs(x) < 72) || (Math.abs(x + 40 + (z + 20) * 0.4) < 2 && z < 0 && z > -60);
      const plaza = Math.hypot(x + 2, z - 66) < 18;
      if ((path || plaza) && !beach) c.setHex(0xa8704a).offsetHSL(0, 0, n2 * 0.04);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const land = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    land.position.copy(O);
    land.receiveShadow = true;
    this.group.add(land);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.MeshLambertMaterial({ color: 0x1e6a72, transparent: true, opacity: 0.88 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(O.x, -0.45, O.z);
    this.group.add(sea);
    // a wall of limestone cliffs along the north
    const rng = new RNG(41);
    for (let x = -H; x <= H; x += 6) {
      const h = 7 + rng.next() * 9;
      this.b.rock(x + rng.next() * 3, h * 0.3, -H + 2 + rng.next() * 3, h, 0xb8ac90, true);
    }
  }

  // ----------------------------------------------------------------- shapes
  /** a lime-washed house of wattle and daub under a steep palm-thatch roof */
  private house(x: number, z: number, ry: number, w = 7, d = 5, round = false) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 0.2, 0, w + 0.6, 0.4, d + 0.6, STONE, 'walk');
    if (round) {
      b.cyl(0, 1.6, 0, w / 2, w / 2, 2.6, LIME, 10, true);
      b.add(new THREE.ConeGeometry(w / 2 + 0.9, 4.2, 10), THATCH, 0, 4.95, 0);
      b.add(new THREE.ConeGeometry(0.35, 0.8, 6), 0x8a6a3a, 0, 7.2, 0);
    } else {
      b.box(0, 1.6, 0, w, 2.6, d, LIME, 'solid');
      b.box(0, 0.45, 0, w + 0.02, 0.5, d + 0.02, OCHRE); // a painted base band
      b.roof(0, 2.9, 0, w + 1.6, d + 1.4, 3.2, THATCH);
      b.box(0, 4.55, 0, w + 1.7, 0.18, 0.3, 0x8a6a3a); // ridge binding
    }
    b.box(0, 1.15, (round ? w / 2 : d / 2) + 0.03, 1.0, 1.9, 0.05, 0x2a1a10); // dark doorway
    b.box(0, 2.15, (round ? w / 2 : d / 2) + 0.05, 1.3, 0.16, 0.08, TIMBER);
    if (!round) for (const sx of [-1, 1]) b.box(sx * w * 0.3, 1.7, d / 2 + 0.03, 0.6, 0.5, 0.04, 0x2a1a10);
    b.pop();
    b.footprint(x, z, Math.max(w, d) * 0.7);
    this.clear.push([x, z, Math.max(w, d) * 0.9]);
  }

  /** a torch on a carved post */
  private torch(x: number, z: number, y = 0) {
    const b = this.b;
    b.cyl(x, y + 1.0, z, 0.1, 0.12, 2.0, TIMBER);
    b.cyl(x, y + 2.1, z, 0.2, 0.12, 0.3, STONE_D);
    const f = mesh(new THREE.ConeGeometry(0.2, 0.6, 6), mat(0xff9040, { emissive: 0xff6010 }), 0, 0, 0, false);
    f.position.copy(this.W(x, z, y + 2.5)); f.userData.base = 1; this.flames.push(f); this.group.add(f);
    const w = this.W(x, z, y + 2.6);
    this.lights.push({ x: w.x, y: w.y, z: w.z, color: 0xffa050, intensity: 1.3, dist: 12, flicker: true, night: true, indoor: true });
  }

  private stairs(x: number, z: number, fromY: number, toY: number, width: number, dir: 1 | -1 = 1, color = STONE, depth = 0.9) {
    const n = Math.ceil((toY - fromY) / 0.42);
    const rise = (toY - fromY) / n;
    for (let i = 0; i < n; i++) {
      const top = fromY + rise * (i + 1);
      const zz = z + dir * (n - i - 0.5) * depth;
      this.b.box(x, (top + fromY - 0.1) / 2, zz, width, top - fromY + 0.1, depth, color, 'walk');
    }
  }

  /** a carved serpent's head, jaws open, at the foot of a stair */
  private serpentHead(x: number, y: number, z: number, ry: number, s = 1) {
    const b = this.b;
    b.push(x, y, z, ry);
    b.box(0, 0.5 * s, 0, 1.2 * s, 1.0 * s, 1.6 * s, STONE, 'solid');
    b.box(0, 0.95 * s, 0.75 * s, 1.1 * s, 0.25 * s, 0.6 * s, STONE); // upper jaw
    b.box(0, 0.2 * s, 0.75 * s, 1.0 * s, 0.2 * s, 0.6 * s, STONE); // lower jaw
    for (const sx of [-1, 1]) {
      b.add(new THREE.ConeGeometry(0.07 * s, 0.3 * s, 4), 0xe8e0c8, sx * 0.35 * s, 0.7 * s, 1.0 * s, Math.PI, 0, 0);
      b.box(sx * 0.4 * s, 1.0 * s, 0.35 * s, 0.22 * s, 0.18 * s, 0.1 * s, JADE, false, 0, true); // jade eyes
      b.box(sx * 0.62 * s, 0.6 * s, -0.2 * s, 0.1 * s, 0.9 * s, 1.0 * s, JADE); // feathered cheeks
    }
    b.pop();
  }

  private palm(x: number, z: number, h: number, rng: RNG, lean = 0.2) {
    const b = this.b, a = rng.next() * Math.PI * 2;
    const lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = i / n, t1 = (i + 1) / n;
      const x0 = x + lx * h * t * t, z0 = z + lz * h * t * t, x1 = x + lx * h * t1 * t1, z1 = z + lz * h * t1 * t1;
      const len = Math.hypot(x1 - x0, h / n, z1 - z0);
      const g = new THREE.CylinderGeometry(0.16 - t1 * 0.05, 0.2 - t * 0.05, len, 6);
      b.add(g, i % 2 ? 0x7a6448 : 0x6a5640, (x0 + x1) / 2, h * (t + t1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, h / n) * 1, 0, -Math.atan2(x1 - x0, h / n));
    }
    const tx = x + lx * h, tz = z + lz * h;
    for (let k = 0; k < 8; k++) {
      const fa = (k / 8) * Math.PI * 2 + rng.next() * 0.3, L = 3 + rng.next() * 1.2;
      const fr = new THREE.BoxGeometry(0.9, 0.05, L);
      fr.translate(0, 0, L / 2);
      b.add(fr, k % 2 ? 0x4a8a34 : 0x3a7a2a, tx, h - 0.1, tz, 0.35 + rng.next() * 0.25, fa, 0);
    }
    b.add(new THREE.SphereGeometry(0.3, 5, 4), 0x6a5a2a, tx, h - 0.4, tz);
    this.c.addCircle(COAST_ORIGIN.x + x, COAST_ORIGIN.z + z, 0.3, -1, h);
  }

  /** a jungle giant: a buttressed trunk and layered crowns */
  private bigTree(x: number, z: number, h: number, rng: RNG) {
    const b = this.b;
    b.cyl(x, h * 0.45, z, 0.5, 0.85, h * 0.9, 0x6a5a48, 7, true);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + rng.next(); b.add(new THREE.BoxGeometry(0.25, 2.2, 1.4), 0x5a4a3a, x + Math.cos(a) * 0.8, 1.0, z + Math.sin(a) * 0.8, 0, -a, 0); }
    const greens = [0x2e5e22, 0x3a6e2a, 0x2a5a2a, 0x4a7a32];
    for (let k = 0; k < 4; k++) {
      const a = rng.next() * 6.28, r = k === 0 ? 0 : 2 + rng.next() * 1.5;
      const ico = new THREE.IcosahedronGeometry(1, 0);
      b.add(ico, greens[k], x + Math.cos(a) * r, h + (k === 0 ? 0.6 : -0.8 + rng.next()), z + Math.sin(a) * r, 0, rng.next() * 6, 0, false, [3.4 - k * 0.3, 1.6, 3.2 - k * 0.3]);
    }
    // hanging vines
    for (let k = 0; k < 4; k++) { const a = rng.next() * 6.28, r = 2 + rng.next() * 1.5, L = 3 + rng.next() * 4; b.cyl(x + Math.cos(a) * r, h - 1 - L / 2, z + Math.sin(a) * r, 0.04, 0.04, L, 0x3a6a2a, 4); }
  }

  // ----------------------------------------------------------------- places
  private village() {
    const b = this.b;
    // the pier and the Swallow
    for (let z = 86; z <= 124; z += 2) {
      b.box(-10, -0.15, z, 5, 0.3, 2.05, 0x8a6a48, 'walk');
      if (z % 6 === 0) for (const sx of [-1, 1]) b.cyl(-10 + sx * 2.4, -0.6, z, 0.18, 0.2, 2.2, 0x4a3424);
    }
    b.push(-10, 0, 133);
    b.box(0, -0.2, 0, 6, 2.2, 16, 0x5a3a24, 'solid');
    b.box(0, 1.0, -7.6, 4.6, 0.6, 1.2, 0x5a3a24);
    b.box(0, 0.92, 0, 5.4, 0.12, 14.4, 0x8a6a44, 'walk');
    b.cyl(0, 6, 0, 0.18, 0.22, 11, 0x4a3424);
    b.box(0, 6.5, 0.2, 5.5, 6, 0.08, 0xe8dcc0);
    b.box(0, 9.6, 0, 6, 0.2, 0.2, 0x4a3424);
    b.pop();
    this.doors.push({ id: 'coast_exit', name: 'The Swallow (to Saltmere)', verb: 'Board', x: COAST_ORIGIN.x - 10, y: 0, z: COAST_ORIGIN.z + 124, indoor: true });
    this.spots.bosun_tarro = { x: COAST_ORIGIN.x - 7.5, z: COAST_ORIGIN.z + 112, rot: -Math.PI / 2, y: 0 };
    // fishing canoes drawn up on the sand
    for (const [x, z, r] of [[8, 90, 0.3], [14, 92, 0.1], [-26, 90, -0.2]] as [number, number, number][]) {
      b.push(x, 0, z, r);
      b.box(0, 0.25, 0, 0.9, 0.5, 5, 0x6a4a2a);
      b.box(0, 0.42, 0, 0.6, 0.2, 4.4, 0x3a2a1a);
      b.pop();
    }
    // Tecalli: houses round the plaza, the elder's house raised on a platform
    const houses: [number, number, number, boolean][] = [[-24, 56, 0.4, false], [-26, 74, Math.PI / 2, true], [20, 52, -0.4, false], [22, 74, -Math.PI / 2, true], [-14, 84, 0.1, false], [12, 84, -0.1, true], [-34, 64, 0.9, true], [32, 64, -0.9, false]];
    for (const [x, z, r, round] of houses) this.house(x, z, r, round ? 6 : 7, 5, round);
    // the elder's house on a stepped platform at the north of the plaza
    b.box(-2, 0.7, 46, 16, 1.4, 10, STONE, 'walk');
    b.box(-2, 1.45, 46, 15, 0.1, 9, 0xa8704a);
    this.stairs(-2, 51, 0, 1.4, 5, 1);
    b.push(-2, 1.4, 45);
    b.box(0, 1.8, 0, 10, 3.0, 6, LIME, 'solid');
    b.box(0, 0.5, 0, 10.02, 0.5, 6.02, RED);
    b.roof(0, 3.3, 0, 11.6, 7.4, 3.6, THATCH);
    b.box(0, 1.3, 3.03, 1.4, 2.2, 0.05, 0x2a1a10);
    for (const sx of [-1, 1]) b.box(sx * 2.6, 2.2, 3.04, 1.6, 0.4, 0.05, JADE); // painted frieze
    b.pop();
    b.footprint(-2, 45, 6);
    this.clear.push([-2, 46, 12]);
    this.spots.itza = { x: COAST_ORIGIN.x - 2, z: COAST_ORIGIN.z + 49.5, rot: 0, y: 1.4 };
    // a little shrine in the middle of the plaza: a stepped altar and a carved stone
    b.box(-2, 0.3, 66, 4, 0.6, 4, STONE, 'solid');
    b.box(-2, 0.8, 66, 2.6, 0.4, 2.6, STONE_D, 'solid');
    b.box(-2, 1.9, 66, 1.0, 1.8, 0.6, STONE, 'solid');
    b.box(-2, 2.2, 66.32, 0.7, 0.7, 0.05, JADE, false, 0, true);
    this.clear.push([-2, 66, 18]);
    // market stalls under palm-leaf awnings
    for (const [x, z, cc] of [[-12, 70, RED], [8, 70, JADE], [10, 60, GOLD], [-14, 60, 0x2a6ac8]] as [number, number, number][]) {
      b.box(x, 0.5, z, 3, 1.0, 1.6, TIMBER, 'solid');
      for (const sx of [-1, 1]) b.cyl(x + sx * 1.4, 1.3, z - 0.7, 0.06, 0.06, 2.6, TIMBER);
      b.add(new THREE.BoxGeometry(3.6, 0.1, 2.4), THATCH, x, 2.5, z + 0.2, 0.25, 0, 0);
      b.box(x, 1.08, z, 2.6, 0.1, 1.2, cc);
      b.box(x - 0.7, 1.25, z, 0.5, 0.25, 0.5, 0x8a4a2a); b.box(x + 0.6, 1.25, z, 0.6, 0.2, 0.5, 0xd8c070);
    }
    this.spots.oxa = { x: COAST_ORIGIN.x - 12, z: COAST_ORIGIN.z + 68.6, rot: Math.PI, y: 0 };
    this.spots.ixel = { x: COAST_ORIGIN.x + 6, z: COAST_ORIGIN.z + 92, rot: Math.PI, y: 0 };
    this.spots.nakum = { x: COAST_ORIGIN.x + 30, z: COAST_ORIGIN.z + 58, rot: -Math.PI / 2, y: 0 };
    this.spots.chimal = { x: COAST_ORIGIN.x - 30, z: COAST_ORIGIN.z + 58, rot: Math.PI / 2, y: 0 };
    for (const [x, z] of [[-10, 52], [6, 52], [-12, 80], [8, 80], [-2, 58]]) this.torch(x, z);
    this.spots.coastfolk = { x: COAST_ORIGIN.x + 6, z: COAST_ORIGIN.z + 64, rot: 0, y: 0 };
    this.marks.village = this.W(-2, 66);
  }

  /** a ball court: two long sloping walls, a stone ring high on each */
  private ballCourt() {
    const b = this.b, cx = 50, cz = 40;
    b.box(cx, 0.03, cz, 8, 0.06, 26, 0xc8a070);
    for (const s of [-1, 1]) {
      b.push(cx + s * 6, 0, cz, 0);
      b.box(0, 1.2, 0, 4, 2.4, 26, STONE, 'solid');
      b.add(new THREE.BoxGeometry(1.6, 0.4, 26), STONE_D, -s * 1.9, 2.0, 0, 0, 0, s * 0.6);
      b.box(-s * 1.0, 3.6, 0, 1.6, 2.4, 2.0, STONE, 'solid');
      b.add(new THREE.TorusGeometry(0.6, 0.15, 6, 12), STONE, -s * 2.0, 4.2, 0, 0, Math.PI / 2, 0);
      b.pop();
    }
    b.add(new THREE.SphereGeometry(0.3, 8, 6), 0x2a2420, cx + 1, 0.3, cz + 4);
    this.clear.push([cx, cz, 18]);
    this.marks.ballcourt = this.W(cx, cz);
  }

  private cacaoGrove() {
    const b = this.b, rng = new RNG(808), cx = 54, cz = 72;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = cx - 12 + i * 8 + rng.range(-1, 1), z = cz - 9 + j * 7 + rng.range(-1, 1);
      b.cyl(x, 1.2, z, 0.14, 0.2, 2.4, 0x5a4a38, 6, true);
      b.add(new THREE.IcosahedronGeometry(1, 0), 0x3a6a2a, x, 3.0, z, 0, rng.next() * 6, 0, false, [1.9, 1.3, 1.9]);
      for (let k = 0; k < 5; k++) { const a = k * 1.3; b.add(new THREE.SphereGeometry(0.16, 5, 4), k % 2 ? 0xd8a030 : 0x9a4a2a, x + Math.cos(a) * 0.2, 1.1 + k * 0.25, z + Math.sin(a) * 0.2, 0, 0, 0, false, [1, 1.6, 1]); }
    }
    // the drying racks
    b.box(cx + 18, 0.8, cz + 6, 4, 0.1, 2, 0x8a6a48, 'solid');
    b.box(cx + 18, 0.9, cz + 6, 3.6, 0.1, 1.6, 0x6a3a22);
    this.spots.tlali = { x: COAST_ORIGIN.x + cx + 15, z: COAST_ORIGIN.z + cz + 6, rot: -Math.PI / 2, y: 0 };
    this.clear.push([cx, cz, 18]);
    this.marks.cacao = this.W(cx, cz);
    for (const [x, z] of [[cx + 20, cz - 14], [cx - 16, cz - 16]]) this.spawn('jaguar', x, z, 0, { leash: 26 });
  }

  /** the Pyramid of the Sun: four great tiers, a stair up the south face, a temple on top */
  private pyramid() {
    const b = this.b, cx = 0, cz = -36;
    const tiers = [[44, 3.4], [35, 6.8], [26, 10.2], [17, 13.6]] as const;
    tiers.forEach(([s, top], i) => {
      const base = i ? tiers[i - 1][1] : 0;
      b.box(cx, (top + base) / 2 - 0.05, cz, s, top - base + 0.1, s, i % 2 ? STONE : 0xb0a28a, 'walk');
      // a recessed panel band round each tier, painted red
      b.box(cx, top - 0.5, cz, s + 0.06, 0.5, s + 0.06, RED);
      b.box(cx, top + 0.04, cz, s - 0.6, 0.08, s - 0.6, i === 3 ? 0xb0a28a : MOSS);
    });
    // the great stair, balustrades carved as serpents
    // the stair climbs the south face from the foot of the first tier to the summit's edge
    // it follows the line through the tiers' front corners, so no tier pokes up through it
    const z0 = cz + 8.5, run = 18, slope = Math.atan2(13.6, run);
    this.stairs(cx, z0, 0, 13.6, 7, 1, 0xb8aa92, run / Math.ceil(13.6 / 0.42));
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(1.0, 1.0, Math.hypot(run, 13.6) + 0.6);
      b.add(g, STONE, cx + s * 4.0, 6.8 + 0.6, z0 + run / 2, slope, 0, 0);
      for (let k = 1; k < 7; k++) b.box(cx + s * 4.0, 13.6 * (1 - k / 7) + 1.15, z0 + run * k / 7, 1.06, 0.3, 0.5, JADE, false);
      this.serpentHead(cx + s * 4.0, 0, z0 + run + 0.7, 0, 1.4);
      this.c.addBox(COAST_ORIGIN.x + cx + s * 4.0, COAST_ORIGIN.z + z0 + run / 2, 1.0, run, 0, 0, 14.5, false);
    }
    // the temple on the summit, with a tall roof comb
    const top = 13.6, tz = cz - 2;
    b.push(cx, top, tz);
    b.box(0, 1.8, 0, 10, 3.6, 7, LIME, 'solid');
    b.box(0, 0.4, 0, 10.05, 0.6, 7.05, RED);
    b.box(0, 3.85, 0, 10.6, 0.5, 7.6, STONE);
    b.box(0, 5.4, -1, 8, 2.6, 0.8, STONE);
    for (let k = -3; k <= 3; k++) b.box(k * 1.1, 5.4, -0.55, 0.5, 1.6, 0.1, k % 2 ? JADE : RED);
    b.box(0, 1.5, 3.53, 2.2, 3.0, 0.05, 0x1a1008);
    for (const sx of [-1, 1]) b.box(sx * 1.6, 1.6, 3.6, 0.5, 3.2, 0.3, STONE);
    b.pop();
    // braziers on the summit
    for (const sx of [-1, 1]) {
      const x = cx + sx * 6.5, z = tz + 5;
      b.cyl(x, top + 0.5, z, 0.6, 0.4, 1.0, STONE_D);
      const f = mesh(new THREE.ConeGeometry(0.5, 1.4, 6), mat(0xff9040, { emissive: 0xff6010 }), 0, 0, 0, false);
      f.position.copy(this.W(x, z, top + 1.7)); f.userData.base = 1; this.flames.push(f); this.group.add(f);
      const w = this.W(x, z, top + 2);
      this.lights.push({ x: w.x, y: w.y, z: w.z, color: 0xff8040, intensity: 2, dist: 16, flicker: true, night: false, indoor: true });
    }
    this.chests.push({ id: 'sun_offering', name: 'Offering of the Sun', x: COAST_ORIGIN.x + cx, y: top + 0.1, z: COAST_ORIGIN.z + tz + 4.6, rot: 0, items: [{ id: 'jade', qty: 3 }, { id: 'quetzal_feather', qty: 2 }, { id: 'potion_health_grand', qty: 1 }], gold: 360 });
    this.spawn('plumed_serpent', cx, tz + 6, top + 22, { unique: 'ixcoatl', leash: 80 });
    for (const [x, z] of [[-10, 0], [10, 0]]) this.spawn('eagle_warrior', cx + x, cz + 31 + z, 0, { leash: 20, group: 'pyramid_guard' });
    this.clear.push([cx, cz, 32], [cx, cz + 30, 8]);
    this.marks.pyramid = this.W(cx, tz + 6, top);
    this.marks.pyramidBase = this.W(cx, cz + 30);
  }

  /** a sinkhole into the jungle: a ring of white rock round deep green water */
  private cenote() {
    const b = this.b, cx = -62, cz = 6, R = 13;
    const water = new THREE.Mesh(new THREE.CircleGeometry(R, 28), new THREE.MeshLambertMaterial({ color: 0x1e6a5a, transparent: true, opacity: 0.85 }));
    water.rotation.x = -Math.PI / 2;
    water.position.copy(this.W(cx, cz, 0.04));
    this.group.add(water);
    b.add(new THREE.CircleGeometry(R + 0.2, 28), 0x0e3a32, cx, 0.02, cz, -Math.PI / 2, 0, 0);
    const rng = new RNG(61);
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      if (Math.abs(a - Math.PI * 0.15) < 0.35) continue; // a way down to the water's edge on the east side
      const s = 1.8 + rng.next() * 1.4;
      b.rock(cx + Math.cos(a) * (R + 1.5), s * 0.4, cz + Math.sin(a) * (R + 1.5), s, 0xd0c8b0, true);
    }
    // hanging roots and a broken stair of offerings
    for (let k = 0; k < 10; k++) { const a = rng.next() * 6.28; b.cyl(cx + Math.cos(a) * (R + 0.6), 1.5, cz + Math.sin(a) * (R + 0.6), 0.05, 0.05, 3, 0x3a5a2a, 4); }
    this.serpentHead(cx + R + 4, 0, cz + 3, -Math.PI / 2, 1.0);
    this.chests.push({ id: 'cenote_offerings', name: 'Drowned Offerings', x: COAST_ORIGIN.x + cx + R - 2, y: 0.04, z: COAST_ORIGIN.z + cz + 4, rot: -1.2, items: [{ id: 'jade', qty: 2 }, { id: 'gold_ingot', qty: 1 }, { id: 'potion_regen', qty: 1 }], gold: 220 });
    this.spawn('old_ahuizotl', cx, cz, 0, { unique: 'old_ahuizotl', leash: 22 });
    for (const [x, z] of [[-6, 6], [6, -6], [-4, -8]]) this.spawn('ahuizotl', cx + x, cz + z, 0, { leash: 18, group: 'cenote' });
    this.clear.push([cx, cz, R + 6]);
    this.marks.cenote = this.W(cx, cz);
  }

  /** the Jaguar Lodge: a ruined hall of the jaguar knights, with columns and stone cats */
  private lodge() {
    const b = this.b, cx = 64, cz = -16;
    b.box(cx, 0.8, cz, 26, 1.6, 20, STONE, 'walk');
    this.stairs(cx - 2, cz + 10 + 0.45, 0, 1.6, 6, 1);
    // rows of columns, some broken
    const rng = new RNG(73);
    for (let i = 0; i < 5; i++) for (const r of [-1, 1]) {
      const x = cx - 10 + i * 5, z = cz + r * 6, h = i % 2 === 0 ? 5 : 2.4 + rng.next() * 1.5;
      b.cyl(x, 1.6 + h / 2, z, 0.55, 0.6, h, i % 2 === 0 ? STONE : STONE_D, 8, true);
      for (let k = 0; k < 3; k++) b.cyl(x, 1.6 + 0.8 + k * (h / 3), z, 0.62, 0.62, 0.12, RED);
      if (i % 2 === 0) b.box(x, 1.6 + h + 0.2, z, 1.4, 0.4, 1.4, STONE);
    }
    // the back wall, half fallen, with a carved jaguar frieze
    b.box(cx, 1.6 + 2, cz - 9, 24, 4, 1.2, STONE, 'solid');
    for (let k = 0; k < 6; k++) b.box(cx - 9 + k * 3.6, 1.6 + 3, cz - 8.35, 2.2, 1.0, 0.1, k % 2 ? GOLD : 0x2a1a10);
    // stone jaguars guarding the steps
    for (const s of [-1, 1]) {
      b.push(cx - 2 + s * 4.6, 1.6, cz + 9);
      b.box(0, 0.5, 0, 0.9, 1.0, 1.8, 0xc8a050, 'solid');
      b.box(0, 1.2, 0.8, 0.8, 0.8, 0.8, 0xc8a050);
      for (const e of [-1, 1]) b.add(new THREE.ConeGeometry(0.12, 0.25, 4), 0xc8a050, e * 0.25, 1.7, 0.7);
      for (let k = 0; k < 6; k++) b.box(Math.sin(k * 2) * 0.4, 0.4 + (k % 3) * 0.3, -0.4 + k * 0.2, 0.15, 0.15, 0.04, 0x2a1a10);
      b.pop();
    }
    // a campfire and weapon racks
    b.add(new THREE.CylinderGeometry(1.0, 1.2, 0.3, 8), 0x3a3a38, cx + 2, 1.75, cz);
    const f = mesh(new THREE.ConeGeometry(0.7, 1.8, 6), mat(0xff8030, { emissive: 0xff6010 }), 0, 0, 0, false);
    f.position.copy(this.W(cx + 2, cz, 2.8)); f.userData.base = 1; this.flames.push(f); this.group.add(f);
    const w = this.W(cx + 2, cz, 3.3);
    this.lights.push({ x: w.x, y: w.y, z: w.z, color: 0xff7030, intensity: 2.2, dist: 18, flicker: true, night: false, indoor: true });
    this.chests.push({ id: 'lodge_tribute', name: 'Tribute of the Lodge', x: COAST_ORIGIN.x + cx, y: 1.6, z: COAST_ORIGIN.z + cz - 7, rot: 0, items: [{ id: 'obsidian', qty: 4 }, { id: 'jaguar_pelt', qty: 2 }, { id: 'chocolate', qty: 3 }], gold: 260 });
    for (const [x, z] of [[-6, 3], [4, 4], [-8, -3]]) this.spawn('jaguar_warrior', cx + x, cz + z, 1.6, { group: 'lodge' });
    for (const [x, z] of [[8, -4], [-4, -5]]) this.spawn('eagle_warrior', cx + x, cz + z, 1.6, { group: 'lodge' });
    this.spawn('balam', cx + 1, cz - 4, 1.6, { unique: 'balam', group: 'lodge' });
    for (const [x, z] of [[-18, 14], [16, 16]]) this.spawn('jaguar', cx + x, cz + z, 0, { leash: 24 });
    this.clear.push([cx, cz, 20]);
    this.marks.lodge = this.W(cx, cz, 1.6);
  }

  /** the star-watchers' tower: a round tower on a platform, open to the sky */
  private observatory() {
    const b = this.b, cx = -56, cz = -62;
    b.box(cx, 1.0, cz, 18, 2.0, 18, STONE, 'walk');
    this.stairs(cx, cz + 9 + 0.45, 0, 2.0, 5, 1);
    b.cyl(cx, 2.0 + 3, cz - 2, 4.2, 4.6, 6, LIME, 14, true);
    b.cyl(cx, 2.0 + 6.4, cz - 2, 4.4, 4.4, 0.8, STONE);
    b.add(new THREE.SphereGeometry(3.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), STONE_D, cx, 2.0 + 6.8, cz - 2);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.3; b.box(cx + Math.cos(a) * 3.6, 2.0 + 8.2, cz - 2 + Math.sin(a) * 3.6, 0.8, 0.9, 0.8, 0x1a1008); } // sighting windows
    b.box(cx, 2.0 + 1.5, cz + 2.4, 1.2, 2.6, 0.1, 0x1a1008);
    // standing stones marking where the stars rise
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; b.box(cx + Math.cos(a) * 7.5, 2.0 + 1.2, cz + Math.sin(a) * 7.5, 0.6, 2.4, 0.6, 0xd0c8b0, 'solid'); }
    this.chests.push({ id: 'star_chart', name: 'The Star-Watchers\' Chest', x: COAST_ORIGIN.x + cx + 4, y: 2.0, z: COAST_ORIGIN.z + cz + 4, rot: 0.5, items: [{ id: 'star_shard', qty: 2 }, { id: 'potion_magicka', qty: 2 }, { id: 'amethyst', qty: 1 }], gold: 180 });
    for (const [x, z] of [[-5, 4], [5, 4], [0, -9], [-8, -4], [8, -6]]) this.spawn('star_demon', cx + x, cz + z, 2.0, { night: true, leash: 28 });
    this.clear.push([cx, cz, 16]);
    this.marks.observatory = this.W(cx, cz, 2);
  }

  private jungle() {
    const b = this.b, rng = new RNG(2024);
    const blocked = (x: number, z: number, pad = 0) => this.clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + pad)
      || (Math.abs(x + 4) < 4.5 && z > -14 && z < 100) || (Math.abs(z - 20) < 4.2 && Math.abs(x) < 74)
      || (Math.abs(x + 40 + (z + 20) * 0.4) < 4 && z < 2 && z > -62);
    // palms along the beach and round the village
    for (let i = 0; i < 70; i++) {
      const x = rng.range(-92, 92), z = rng.range(40, 92);
      if (blocked(x, z, 2)) continue;
      this.palm(x, z, 6 + rng.next() * 4, rng, 0.15 + rng.next() * 0.25);
    }
    // the deep jungle: giants, palms and understorey
    for (let i = 0; i < 150; i++) {
      const x = rng.range(-92, 92), z = rng.range(-90, 44);
      if (blocked(x, z, 3)) continue;
      if (rng.next() < 0.45) this.bigTree(x, z, 9 + rng.next() * 6, rng);
      else this.palm(x, z, 7 + rng.next() * 5, rng, 0.1 + rng.next() * 0.2);
      if (i % 2 === 0) this.c.addCircle(COAST_ORIGIN.x + x, COAST_ORIGIN.z + z, 0.7, -1, 6);
    }
    for (let i = 0; i < 240; i++) {
      const x = rng.range(-94, 94), z = rng.range(-92, 90);
      if (blocked(x, z, 0)) continue;
      const k = rng.next();
      if (k < 0.5) {
        // a fern: leaves fanned from the ground
        for (let f = 0; f < 6; f++) { const fr = new THREE.BoxGeometry(0.35, 0.03, 1.2); fr.translate(0, 0, 0.6); b.add(fr, f % 2 ? 0x4a8a34 : 0x3a7a2a, x, 0.15, z, -0.5, (f / 6) * 6.28 + rng.next(), 0); }
      } else if (k < 0.8) b.model('bush', x, 0, z, 1.0 + rng.next() * 0.9, rng.next() * 6);
      else {
        // big-leafed plants
        for (let f = 0; f < 4; f++) { const fr = new THREE.BoxGeometry(0.9, 0.03, 1.5); fr.translate(0, 0, 0.75); b.add(fr, 0x2e6a2a, x, 0.6, z, -0.7, (f / 4) * 6.28 + rng.next(), 0); }
      }
    }
    // ruins half eaten by the jungle
    for (const [x, z] of [[-30, -10], [34, 4], [-74, -30], [76, 30], [20, -72]]) {
      b.box(x, 0.8, z, 3, 1.6, 3, STONE_D, 'solid');
      b.box(x + 1.8, 0.4, z + 1, 1.4, 0.8, 1.2, STONE);
      b.cyl(x - 1.2, 1.6, z + 1.6, 0.03, 0.03, 3, 0x3a6a2a, 4);
    }
    // jaguars prowl the jungle; shadow jaguars and star demons by night
    for (const [x, z] of [[-30, -26], [30, -48], [-70, 40], [74, 46]]) this.spawn('jaguar', x, z, 0, { leash: 28 });
    for (const [x, z] of [[-20, -60], [40, -66], [-80, -12]]) this.spawn('shadow_jaguar', x, z, 0, { night: true, leash: 30 });
    for (const [x, z] of [[-36, 24], [30, 24]]) this.spawn('jaguar_warrior', x, z, 0, { leash: 24 });
  }

  private spawn(type: EnemyType, x: number, z: number, y: number, o: { unique?: string; night?: boolean; leash?: number; group?: string } = {}) {
    this.spawns.push({ type, x: COAST_ORIGIN.x + x, z: COAST_ORIGIN.z + z, y, indoor: true, unique: o.unique, night: o.night, leash: o.leash ?? 30, group: o.group ?? `coast_${type}_${Math.round(x)}_${Math.round(z)}` });
  }
}
