import * as THREE from 'three';
import { Builder } from './Builder';
import type { Collision } from './Collision';
import { Dungeon, type DungeonDef } from './Dungeon';
import type { Spot } from './Structures';
import type { EnemyType } from '../data/enemies';
import { RNG, Simplex2 } from '../core/math';
import { mat, mesh } from '../render/Materials';

/** where the isles sit: far across the sea, out past the dungeons */
export const ISLES_ORIGIN = new THREE.Vector3(3400, 0, 0);
export const ISLES_HALF = 98;

const ISLES_DEF: DungeonDef = {
  id: 'isles', name: 'The Jade Isles', origin: ISLES_ORIGIN, map: [], wall: [0, 0, 0], floor: [0, 0, 0], torch: 0,
  enemies: {}, chests: {}, pickups: {},
};

const RED = 0xa8382a, BLACK = 0x2a2624, PLASTER = 0xe8dcc0, TIMBER = 0x4a3424, ROOF = 0x3a4450, STONE = 0x8a8a84, MOSS = 0x6a7a5a;

/**
 * The Jade Isles: an open land across the sea, reached by ship from Saltmere. It is built like a
 * dungeon (its own ground, collision and lights, out of the main heightmap) but lit by the open sky.
 * North is -z. Lantern Harbour lies on the south shore; the bamboo grove and the fox shrine to the
 * west, the shrine hill and pagoda in the middle, rice terraces and the oni camp to the east, and
 * the fire-bird's peak in the north-east.
 */
export class Isles extends Dungeon {
  /** NPC standing places, merged into the world's spots */
  spots: Record<string, Spot & { y?: number }> = {};
  /** places the quests and markers point at */
  marks: Record<string, THREE.Vector3> = {};
  private b!: Builder;
  private noise = new Simplex2(808);

  constructor(private c: Collision) { super(c, ISLES_DEF); }

  private W(x: number, z: number, y = 0) { return new THREE.Vector3(ISLES_ORIGIN.x + x, y, ISLES_ORIGIN.z + z); }

  override build() {
    const O = ISLES_ORIGIN;
    const b = this.b = new Builder(this.c);
    b.push(O.x, 0, O.z);
    this.ground();
    this.harbour();
    this.bamboo();
    this.foxShrine();
    this.shrineHill();
    this.paddies();
    this.oniCamp();
    this.peak();
    this.scatter();
    b.pop();
    this.group.add(b.build());
    this.entry.copy(this.W(10, 116, 0.05));
  }

  // ----------------------------------------------------------------- ground & sea
  private ground() {
    const O = ISLES_ORIGIN, H = ISLES_HALF;
    // one wide floor, and invisible walls where the land meets the sea (a gap for the pier)
    this.c.addBox(O.x, O.z, H * 2, H * 2, 0, -2, 0, true);
    const wall = (x: number, z: number, w: number, d: number) => this.c.addBox(O.x + x, O.z + z, w, d, 0, -2, 8, false);
    wall(0, -H - 1, H * 2 + 4, 2); wall(-H - 1, 0, 2, H * 2 + 4); wall(H + 1, 0, 2, H * 2 + 4);
    wall(-H / 2 - 2, H + 1, H - 4 + 8, 2); wall(H / 2 + 10, H + 1, H - 20, 2);
    // the visible land: flat where you walk, falling away into the sea past the beach
    const S = 240, seg = 96;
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
      const beach = edge > H - 12;
      if (beach) c.setHex(0xd8c8a0).offsetHSL(0, 0, n2 * 0.03);
      else if (Math.hypot(x + 60, z - 12) < 34 || Math.hypot(x + 66, z + 56) < 20) c.setHex(0x4a6a34).offsetHSL(0, 0, n * 0.04); // grove floor
      else c.setHex(0x6e8a4a).offsetHSL(n * 0.02, 0, n * 0.05 + n2 * 0.02);
      // trodden paths between the places
      const path = Math.min(Math.abs(x - 3), 99) < 2.2 && z > -18 && z < 96 || (Math.abs(z - 30) < 2 && Math.abs(x) < 70);
      if (path && !beach) c.setHex(0xa08a64).offsetHSL(0, 0, n2 * 0.03);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const land = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    land.position.copy(O);
    land.receiveShadow = true;
    this.group.add(land);
    // the sea, out to the horizon
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), new THREE.MeshLambertMaterial({ color: 0x2a5a6a, transparent: true, opacity: 0.88 }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(O.x, -0.45, O.z);
    this.group.add(sea);
    // cliffs along the north shore
    const rng = new RNG(31);
    for (let x = -H; x <= H; x += 7) {
      const h = 5 + rng.next() * 7;
      this.b.rock(x + rng.next() * 3, h * 0.3, -H + 2 + rng.next() * 3, h, 0x7a7670, true);
    }
  }

  // ----------------------------------------------------------------- shapes
  private hipRoof(x: number, y: number, z: number, w: number, d: number, h: number, color: number, ry = 0) {
    const b = this.b;
    b.push(x, y, z, ry);
    const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    roof.rotateY(Math.PI / 4);
    b.add(roof, color, 0, h / 2, 0, 0, 0, 0, false, [w * 1.12, h, d * 1.12]);
    // upturned corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(new THREE.ConeGeometry(0.16, 0.7, 4), color, sx * w * 0.56, 0.12, sz * d * 0.56, sz * 0.5, 0, -sx * 0.5);
    b.pop();
  }

  private house(x: number, z: number, ry: number, w = 8, d = 6, wall = PLASTER) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 0.25, 0, w + 0.8, 0.5, d + 0.8, STONE, 'walk');
    b.box(0, 1.9, 0, w, 2.8, d, wall, 'solid');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (w / 2 - 0.1), 1.9, sz * (d / 2 - 0.1), 0.3, 2.9, 0.3, TIMBER);
    b.box(0, 2.6, d / 2 + 0.01, w, 0.18, 0.05, TIMBER);
    b.box(0, 1.5, d / 2 + 0.02, 1.4, 2.0, 0.06, 0x5a3a24); // sliding door
    b.box(-w / 4, 2.0, d / 2 + 0.02, 1.3, 0.9, 0.04, 0xf0e8d0, false, 0, true); // paper window
    this.hipRoof(0, 3.3, 0, w, d, 2.0, ROOF);
    b.pop();
    b.footprint(x, z, Math.max(w, d) * 0.7);
  }

  private torii(x: number, z: number, ry: number, s = 1, color = RED) {
    const b = this.b;
    b.push(x, 0, z, ry);
    for (const sx of [-1, 1]) b.cyl(sx * 2.0 * s, 2.2 * s, 0, 0.2 * s, 0.24 * s, 4.4 * s, color, 8, s > 0.6);
    b.box(0, 3.6 * s, 0, 5.0 * s, 0.28 * s, 0.32 * s, color);
    b.box(0, 4.45 * s, 0, 6.0 * s, 0.32 * s, 0.5 * s, BLACK);
    for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.7 * s, 0.25 * s, 0.5 * s), BLACK, sx * 3.1 * s, 4.55 * s, 0, 0, 0, sx * 0.25);
    b.box(0, 4.0 * s, 0, 0.25 * s, 0.6 * s, 0.2 * s, color);
    b.pop();
  }

  private lantern(x: number, z: number, y = 0) {
    const b = this.b;
    b.push(x, y, z);
    b.box(0, 0.2, 0, 0.7, 0.4, 0.7, STONE, 'solid');
    b.cyl(0, 0.8, 0, 0.12, 0.14, 0.9, STONE);
    b.box(0, 1.45, 0, 0.55, 0.45, 0.55, 0xffd890, false, 0, true);
    b.add(new THREE.ConeGeometry(0.55, 0.4, 4), STONE, 0, 1.85, 0, 0, Math.PI / 4, 0);
    b.pop();
    const w = this.W(x, z, y + 1.5);
    this.lights.push({ x: w.x, y: w.y, z: w.z, color: 0xffb860, intensity: 1.2, dist: 11, flicker: true, night: true, indoor: true });
  }

  /** a hanging paper lantern on a pole */
  private paperLantern(x: number, z: number) {
    const b = this.b;
    b.cyl(x, 1.6, z, 0.07, 0.08, 3.2, TIMBER);
    b.box(x + 0.5, 3.1, z, 1.1, 0.08, 0.08, TIMBER);
    b.add(new THREE.SphereGeometry(0.32, 8, 6), 0xe05030, x + 0.9, 2.7, z, 0, 0, 0, true, [1, 1.3, 1]);
    const w = this.W(x + 0.9, z, 2.7);
    this.lights.push({ x: w.x, y: w.y, z: w.z, color: 0xff7040, intensity: 0.9, dist: 9, flicker: true, night: true, indoor: true });
  }

  private stairs(x: number, z: number, fromY: number, toY: number, width: number, dir: 1 | -1 = 1) {
    // steps climb toward -z * dir (from the front edge at z going back into the terrace)
    const n = Math.ceil((toY - fromY) / 0.42);
    const rise = (toY - fromY) / n;
    for (let i = 0; i < n; i++) {
      const top = fromY + rise * (i + 1);
      const zz = z + dir * (n - i - 0.5) * 0.9;
      this.b.box(x, (top + fromY - 0.1) / 2, zz, width, top - fromY + 0.1, 0.9, 0x9a968c, 'walk');
    }
  }

  private terrace(x: number, z: number, w: number, d: number, top: number, color = STONE) {
    this.b.box(x, top / 2 - 0.1, z, w, top + 0.2, d, color, 'walk');
    this.b.box(x, top + 0.05, z, w - 0.4, 0.1, d - 0.4, MOSS);
  }

  private pagoda(x: number, z: number, y: number, tiers: number, base: number) {
    const b = this.b;
    let yy = y;
    b.box(x, y + 0.3, z, base + 1, 0.6, base + 1, STONE, 'solid');
    yy += 0.6;
    for (let i = 0; i < tiers; i++) {
      const w = base * (1 - i * 0.12), h = i === 0 ? 3 : 2.2;
      b.box(x, yy + h / 2, z, w * 0.72, h, w * 0.72, i === 0 ? RED : PLASTER, i === 0 ? 'solid' : false);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(x + sx * w * 0.35, yy + h / 2, z + sz * w * 0.35, 0.22, h, 0.22, RED);
      this.hipRoof(x, yy + h, z, w, w, 1.1, ROOF);
      yy += h + 0.7;
    }
    b.cyl(x, yy + 1.6, z, 0.06, 0.14, 3.2, 0xc8a040);
    for (let k = 0; k < 5; k++) b.cyl(x, yy + 0.5 + k * 0.45, z, 0.32 - k * 0.04, 0.32 - k * 0.04, 0.1, 0xc8a040);
  }

  // ----------------------------------------------------------------- places
  private harbour() {
    const b = this.b;
    // the pier out to the ship
    for (let z = 88; z <= 124; z += 2) {
      b.box(10, -0.15, z, 5, 0.3, 2.05, 0x7a5a3a, 'walk');
      if (z % 6 === 0) for (const sx of [-1, 1]) b.cyl(10 + sx * 2.4, -0.6, z, 0.18, 0.2, 2.2, 0x4a3424);
    }
    // the ship that brought you
    b.push(10, 0, 133);
    b.box(0, -0.2, 0, 6, 2.2, 16, 0x5a3a24, 'solid');
    b.box(0, 1.0, -7.6, 4.6, 0.6, 1.2, 0x5a3a24);
    b.box(0, 0.92, 0, 5.4, 0.12, 14.4, 0x8a6a44, 'walk');
    b.cyl(0, 6, 0, 0.18, 0.22, 11, 0x4a3424);
    b.box(0, 6.5, 0.2, 5.5, 6, 0.08, 0xe8dcc0);
    b.box(0, 9.6, 0, 6, 0.2, 0.2, 0x4a3424);
    b.pop();
    this.doors.push({ id: 'isles_exit', name: 'The Swallow (to Saltmere)', verb: 'Board', x: ISLES_ORIGIN.x + 10, y: 0, z: ISLES_ORIGIN.z + 124, indoor: true });
    this.spots.mate_kell = { x: ISLES_ORIGIN.x + 12.5, z: ISLES_ORIGIN.z + 112, rot: -Math.PI / 2, y: 0 };
    // Lantern Harbour: houses round a square
    const houses: [number, number, number][] = [[-18, 74, 0.1], [-20, 56, Math.PI / 2], [22, 72, -0.1], [24, 54, -Math.PI / 2], [-6, 82, 0], [30, 84, 0.2]];
    for (const [x, z, r] of houses) this.house(x, z, r);
    this.house(-30, 86, 0.3, 10, 7, 0xd8c8a8); // the tea house
    // the smithy: open-sided with a forge
    b.push(36, 0, 66, -Math.PI / 2);
    b.box(0, 0.2, 0, 8, 0.4, 6, STONE, 'walk');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 3.6, 1.8, sz * 2.6, 0.3, 3.2, 0.3, TIMBER, 'solid');
    this.hipRoof(0, 3.4, 0, 8, 6, 1.5, ROOF);
    b.box(-2, 0.9, -1.5, 1.6, 1.0, 1.2, 0x5a5a58, 'solid');
    b.box(-2, 1.45, -1.5, 0.8, 0.1, 0.6, 0xff6020, false, 0, true);
    b.box(1.5, 0.7, 0.5, 0.9, 0.6, 0.5, 0x3a3a3c, 'solid');
    b.pop();
    this.spots.ren = { x: ISLES_ORIGIN.x + 33, z: ISLES_ORIGIN.z + 64, rot: Math.PI / 2, y: 0.4 };
    this.spots.mei = { x: ISLES_ORIGIN.x - 27, z: ISLES_ORIGIN.z + 81, rot: Math.PI, y: 0.5 };
    this.spots.shen = { x: ISLES_ORIGIN.x + 4, z: ISLES_ORIGIN.z + 92, rot: Math.PI, y: 0 };
    // market stalls with awnings
    for (const [x, z, c] of [[-6, 62, 0xb84a2a], [8, 60, 0x3a6a8a], [-8, 48, 0x6a8a3a]] as [number, number, number][]) {
      b.box(x, 0.5, z, 3, 1.0, 1.6, TIMBER, 'solid');
      for (const sx of [-1, 1]) b.cyl(x + sx * 1.4, 1.3, z - 0.7, 0.06, 0.06, 2.6, TIMBER);
      b.add(new THREE.BoxGeometry(3.4, 0.08, 2.2), c, x, 2.5, z + 0.2, 0.25, 0, 0);
      b.box(x - 0.6, 1.1, z, 0.5, 0.2, 0.5, 0xd8c060); b.box(x + 0.6, 1.1, z, 0.5, 0.25, 0.5, 0x8a4a3a);
    }
    for (const [x, z] of [[-10, 66], [12, 66], [-12, 44], [14, 44], [4, 88], [-4, 36]]) this.paperLantern(x, z);
    this.torii(3, 38, 0, 1.1);
    this.lantern(-1, 40); this.lantern(7, 40);
    this.marks.harbour = this.W(3, 60);
  }

  private bamboo() {
    const b = this.b, rng = new RNG(77);
    const cx = -60, cz = 12, R = 32;
    for (let i = 0; i < 520; i++) {
      const a = rng.next() * Math.PI * 2, r = Math.sqrt(rng.next()) * R;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (Math.abs(z - 30) < 3 || Math.hypot(x + 50, z - 2) < 7) continue; // the path and a clearing
      const h = 7 + rng.next() * 6, rr = 0.07 + rng.next() * 0.05;
      const green = rng.next() < 0.5 ? 0x7a9a4a : 0x6a8a3a;
      b.add(new THREE.CylinderGeometry(rr, rr * 1.1, h, 5), green, x, h / 2, z, (rng.next() - 0.5) * 0.08, 0, (rng.next() - 0.5) * 0.08);
      for (let k = 1; k < 4; k++) b.add(new THREE.CylinderGeometry(rr * 1.25, rr * 1.25, 0.08, 5), 0x5a7a34, x, (h / 4) * k, z);
      b.add(new THREE.ConeGeometry(0.9 + rng.next() * 0.6, 1.6, 5), 0x5a8a3a, x, h - 0.4, z, Math.PI, rng.next() * 6, 0);
      if (i % 3 === 0) this.c.addCircle(ISLES_ORIGIN.x + x, ISLES_ORIGIN.z + z, 0.25, -1, h);
    }
    this.marks.grove = this.W(cx, cz);
  }

  private foxShrine() {
    const b = this.b;
    // a tunnel of small gates up to the shrine
    for (let i = 0; i < 9; i++) this.torii(-40 - i * 2.6, -26 - i * 2.8, -0.75, 0.62);
    const sx = -68, sz = -60;
    b.push(sx, 0, sz, 0.6);
    b.box(0, 0.3, 0, 9, 0.6, 7, STONE, 'walk');
    b.box(0, 2.0, -0.5, 6, 2.8, 4, RED, 'solid');
    this.hipRoof(0, 3.4, -0.5, 6, 4, 1.6, BLACK);
    // stone foxes either side of the steps
    for (const s of [-1, 1]) {
      b.box(s * 3.2, 0.9, 3, 0.9, 0.6, 0.9, STONE, 'solid');
      b.box(s * 3.2, 1.55, 3, 0.45, 0.8, 0.6, 0xb8b4a8);
      b.add(new THREE.ConeGeometry(0.22, 0.4, 4), 0xb8b4a8, s * 3.2, 2.2, 3.15, 0.3, 0, 0);
      for (const e of [-1, 1]) b.add(new THREE.ConeGeometry(0.08, 0.22, 4), 0xb8b4a8, s * 3.2 + e * 0.12, 2.35, 2.95);
      b.add(new THREE.SphereGeometry(0.12, 6, 4), 0xc83a2a, s * 3.2, 1.75, 3.32, 0, 0, 0, false, [1.6, 0.5, 0.6]); // red bib
    }
    b.pop();
    this.lantern(sx - 5, sz + 3); this.lantern(sx + 4, sz + 6);
    this.chests.push({ id: 'fox_offering', name: 'Offering Box', x: ISLES_ORIGIN.x + sx + 1, y: 0.6, z: ISLES_ORIGIN.z + sz + 1.5, rot: 0.6, items: [{ id: 'rice_ball', qty: 3 }, { id: 'potion_magicka', qty: 2 }], gold: 140 });
    this.marks.foxshrine = this.W(sx, sz + 4);
    this.spawn('kumiho', sx, sz + 6, 0, { unique: 'kumiho', night: true, leash: 40 });
  }

  private shrineHill() {
    const b = this.b;
    this.terrace(0, -38, 46, 34, 1.8);
    this.stairs(3, -21, 0, 1.8, 6);
    this.terrace(0, -44, 28, 22, 3.6);
    this.stairs(3, -33, 1.8, 3.6, 5);
    this.pagoda(0, -48, 3.6, 5, 8);
    this.torii(3, -18.5, 0, 1);
    this.lantern(-6, -25, 1.8); this.lantern(10, -25, 1.8);
    this.lantern(-3, -35, 3.6); this.lantern(9, -35, 3.6);
    // a prayer hall on the lower terrace
    b.push(-14, 1.8, -42, Math.PI / 2);
    b.box(0, 1.6, 0, 10, 3.0, 7, RED, 'solid');
    this.hipRoof(0, 3.1, 0, 10, 7, 2.2, BLACK);
    b.pop();
    // a great bell
    b.push(14, 1.8, -36);
    for (const sx of [-1, 1]) b.box(sx * 1.6, 1.8, 0, 0.3, 3.6, 0.3, RED, 'solid');
    b.box(0, 3.7, 0, 4, 0.3, 0.6, BLACK);
    b.cyl(0, 2.5, 0, 0.6, 0.85, 1.8, 0x6a7a5a);
    b.pop();
    this.spots.tama = { x: ISLES_ORIGIN.x - 8, z: ISLES_ORIGIN.z - 30, rot: 0, y: 1.8 };
    this.marks.shrine = this.W(3, -36, 3.6);
    this.spawn('qilin', 3, -37, 3.6, { leash: 12 });
  }

  private paddies() {
    const b = this.b;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = 46 + i * 12, z = 18 + j * 10;
      b.box(x, 0.06, z, 11, 0.12, 9, 0x5a8a7a);
      for (let k = 0; k < 14; k++) b.add(new THREE.ConeGeometry(0.12, 0.6, 4), 0x8aa84a, x - 4.5 + (k % 7) * 1.5, 0.35, z - 2.5 + Math.floor(k / 7) * 5);
    }
    // the burnt farm
    b.push(62, 0, 48, 0.4);
    b.box(0, 0.25, 0, 8, 0.5, 6, STONE, 'walk');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 3.7, 1.4, sz * 2.7, 0.3, 2.4 - (sx + sz + 2) * 0.3, 0.3, 0x2a2420, 'solid');
    b.box(-1, 0.7, 0, 3, 0.4, 0.3, 0x2a2420, false);
    b.pop();
    this.spots.hiro = { x: ISLES_ORIGIN.x + 54, z: ISLES_ORIGIN.z + 56, rot: Math.PI * 0.8, y: 0 };
    this.marks.farm = this.W(62, 48);
  }

  private oniCamp() {
    const b = this.b;
    const cx = 70, cz = -14;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, x = cx + Math.cos(a) * 9, z = cz + Math.sin(a) * 9;
      b.add(new THREE.ConeGeometry(2.6, 3.6, 6), i % 2 ? 0x8a2a20 : 0x5a4a3a, x, 1.8, z);
      this.c.addCircle(ISLES_ORIGIN.x + x, ISLES_ORIGIN.z + z, 2.2, -1, 3.6);
    }
    // a bonfire and skull poles
    b.add(new THREE.CylinderGeometry(1.4, 1.6, 0.4, 8), 0x3a3a38, cx, 0.2, cz);
    for (let k = 0; k < 5; k++) b.add(new THREE.CylinderGeometry(0.12, 0.14, 2.2, 5), 0x4a3424, cx + Math.cos(k) * 0.6, 0.6, cz + Math.sin(k) * 0.6, 1.0, k, 0);
    const f = mesh(new THREE.ConeGeometry(0.9, 2.2, 6), mat(0xff8030, { emissive: 0xff6010 }), 0, 0, 0, false);
    f.position.copy(this.W(cx, cz, 1.3)); f.userData.base = 1; this.flames.push(f); this.group.add(f);
    const w = this.W(cx, cz, 2);
    this.lights.push({ x: w.x, y: w.y, z: w.z, color: 0xff7030, intensity: 2.4, dist: 18, flicker: true, night: false, indoor: true });
    for (const [x, z] of [[cx - 14, cz + 4], [cx + 12, cz - 9], [cx - 4, cz + 14]]) {
      b.cyl(x, 1.4, z, 0.08, 0.1, 2.8, TIMBER);
      b.add(new THREE.SphereGeometry(0.22, 6, 5), 0xe8e0c8, x, 2.9, z);
    }
    for (const [x, z] of [[-5, 3], [6, -4], [3, 7], [-6, -6]]) this.spawn('oni', cx + x, cz + z, 0, { group: 'oni_camp' });
    this.spawn('akaoni', cx + 2, cz - 1, 0, { unique: 'akaoni', group: 'oni_camp' });
    this.chests.push({ id: 'oni_spoils', name: 'Oni Spoils', x: ISLES_ORIGIN.x + cx + 4, y: 0, z: ISLES_ORIGIN.z + cz - 6, rot: 2, items: [{ id: 'jade', qty: 2 }, { id: 'potion_health', qty: 2 }], gold: 180 });
    this.marks.oni = this.W(cx, cz);
  }

  private peak() {
    const cx = 62, cz = -70;
    const tiers = [[30, 2.2], [21, 4.4], [13, 6.6], [7, 8.8]] as const;
    tiers.forEach(([s, top], i) => {
      this.terrace(cx, cz - i * 1.5, s, s, top, 0x7a7470);
      this.stairs(cx + 2, cz - i * 1.5 + s / 2, i ? tiers[i - 1][1] : 0, top, 3);
    });
    const rng = new RNG(5);
    for (let k = 0; k < 18; k++) { const a = rng.next() * 6.28, r = 16 + rng.next() * 3; this.b.rock(cx + Math.cos(a) * r, 0.8, cz + Math.sin(a) * r, 2.5 + rng.next() * 2, 0x6a6660, true); }
    // a nest of scorched branches at the top
    const top = 8.8, nz = cz - 4.5;
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.28; this.b.add(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 5), 0x3a2a1c, cx + Math.cos(a) * 2, top + 0.3, nz + Math.sin(a) * 2, Math.PI / 2, -a, 0.2); }
    this.chests.push({ id: 'fenghuang_nest', name: 'Ember Nest', x: ISLES_ORIGIN.x + cx, y: top + 0.1, z: ISLES_ORIGIN.z + nz, rot: 0, items: [{ id: 'jade', qty: 3 }, { id: 'ruby', qty: 2 }, { id: 'potion_regen', qty: 2 }], gold: 300 });
    this.spawn('fenghuang', cx, nz, top + 20, { unique: 'fenghuang', leash: 90 });
    this.marks.peak = this.W(cx, nz, top);
  }

  private scatter() {
    const b = this.b, rng = new RNG(902);
    // maples and pines between the places
    for (let i = 0; i < 70; i++) {
      const x = (rng.next() * 2 - 1) * 88, z = (rng.next() * 2 - 1) * 84;
      if (Math.hypot(x + 60, z - 12) < 36 || Math.hypot(x, z + 40) < 30 || Math.hypot(x - 62, z + 70) < 22 || Math.hypot(x - 70, z + 14) < 18) continue;
      if (Math.abs(x - 3) < 6 && z > -20) continue;
      if (z > 30 && Math.abs(x) < 42) continue; // the harbour
      if (x > 38 && x < 82 && z > 10 && z < 52) continue; // the paddies
      const kind = rng.next() < 0.55 ? 'tree_autumn' : 'tree_pine';
      b.model(kind, x, 0, z, 7 + rng.next() * 5, rng.next() * 6, 'circle');
    }
    for (let i = 0; i < 40; i++) {
      const x = (rng.next() * 2 - 1) * 90, z = (rng.next() * 2 - 1) * 88;
      if (Math.abs(x - 3) < 4 || (z > 30 && Math.abs(x) < 42)) continue;
      b.model(rng.next() < 0.6 ? 'bush' : 'rock_small', x, 0, z, 0.8 + rng.next() * 0.8, rng.next() * 6);
    }
    // lantern spirits wander the grove and the graves at night; kitsune by day
    for (const [x, z] of [[-48, 4], [-70, 20], [-58, 30]]) this.spawn('kitsune', x, z, 0, { leash: 26 });
    for (const [x, z] of [[-46, -20], [-30, 10], [-64, -30]]) this.spawn('lantern_yokai', x, z, 0, { night: true, leash: 24 });
    for (const [x, z] of [[30, -36], [-30, -70]]) this.spawn('oni', x, z, 0, { leash: 30 });
  }

  private spawn(type: EnemyType, x: number, z: number, y: number, o: { unique?: string; night?: boolean; leash?: number; group?: string } = {}) {
    this.spawns.push({ type, x: ISLES_ORIGIN.x + x, z: ISLES_ORIGIN.z + z, y, indoor: true, unique: o.unique, night: o.night, leash: o.leash ?? 30, group: o.group ?? `isles_${type}_${Math.round(x)}_${Math.round(z)}` });
  }
}
