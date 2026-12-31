import * as THREE from 'three';
import { Builder } from './Builder';
import type { Collision } from './Collision';
import { Dungeon, type DungeonDef, INTERIOR_IDS, interiorX, type InteriorId } from './Dungeon';
import type { Spot } from './Structures';
import { RNG } from '../core/math';
import { mat, mesh } from '../render/Materials';

/**
 * Walk-in interiors for the towns' buildings. Each is a room built off the map (x 1000-1500, on a
 * 60 m grid), entered through a door on the building outside, like the dungeons. Most belong to one
 * building; 'cottage' and 'townhouse' are shared by the ordinary houses, and the game remembers
 * which door you came in by.
 */
export { INTERIOR_IDS, interiorX, interiorAt, type InteriorId } from './Dungeon';
export const INTERIOR_NAMES: Record<InteriorId, string> = {
  boar: 'The Sleeping Boar Inn', elder: 'The Elder\'s Hall', apothecary: 'Ilsa\'s Apothecary', keep: 'The Great Hall of Highcrest', temple: 'The Temple of the Sun',
  archive: 'The Highcrest Archive', longhouse: 'The Jarl\'s Longhouse', cottage: 'A Cottage', townhouse: 'A Townhouse',
};

// palette
const PLANK = 0x8a6440, PLANK_D = 0x6a4a30, BEAM = 0x3e2a1a, PLASTER_IN = 0xd8ccb0, STONE_IN = 0x9a948a, STONE_D = 0x6a6660, IRON = 0x3a3a3c;
const CLOTH_R = 0x8a2a22, CLOTH_B = 0x2a4a7a, CLOTH_G = 0x3a6a3a, GOLD = 0xd0a040, FUR = 0x8a7a68, MARBLE = 0xe4dcc6, MARBLE_D = 0xbab09a;

export class Interior extends Dungeon {
  spots: Record<string, Spot & { y?: number }> = {};
  stations: { id: string; kind: 'forge' | 'alchemy' | 'cooking'; x: number; y: number; z: number; indoor: true }[] = [];
  private b!: Builder;
  private rng: RNG;
  readonly X: number;

  constructor(private c: Collision, public id: InteriorId) {
    super(c, { id, name: INTERIOR_NAMES[id], origin: new THREE.Vector3(interiorX(id), 0, 0), map: [], wall: [0, 0, 0], floor: [0, 0, 0], torch: 0, enemies: {}, chests: {}, pickups: {} } as DungeonDef);
    this.X = interiorX(id);
    this.rng = new RNG(INTERIOR_IDS.indexOf(id) * 977 + 13);
  }

  override build() {
    const b = this.b = new Builder(this.c);
    b.push(this.X, 0, 0);
    switch (this.id) {
      case 'boar': this.boar(); break;
      case 'elder': this.elder(); break;
      case 'apothecary': this.apothecary(); break;
      case 'keep': this.keep(); break;
      case 'temple': this.temple(); break;
      case 'archive': this.archive(); break;
      case 'longhouse': this.longhouse(); break;
      case 'cottage': this.cottage(); break;
      case 'townhouse': this.townhouse(); break;
    }
    b.pop();
    this.group.add(b.build());
  }

  private W(x: number, z: number, y = 0) { return new THREE.Vector3(this.X + x, y, z); }
  private spot(name: string, x: number, z: number, rot = 0, y = 0) { this.spots[name] = { x: this.X + x, z, rot, y }; }

  // ----------------------------------------------------------------- the shell
  /**
   * A rectangular room w × d, h high, its door in the middle of the south (+z) wall. Walls are
   * solid from outside in; the floor is walkable; beams cross the ceiling.
   */
  private room(w: number, d: number, h: number, o: { wall?: number; floor?: number; stone?: boolean; beams?: boolean; base?: number; posts?: boolean; ceiling?: number } = {}) {
    const b = this.b, wall = o.wall ?? PLASTER_IN, floor = o.floor ?? PLANK;
    // floor
    b.box(0, -0.1, 0, w, 0.2, d, floor, 'walk');
    if (!o.stone) for (let x = -w / 2 + 0.5; x < w / 2; x += 1) b.box(x, 0.005, 0, 0.03, 0.01, d, PLANK_D); // plank seams
    else for (let x = -w / 2 + 1; x < w / 2; x += 2) for (let z = -d / 2 + 1; z < d / 2; z += 2) if ((x + z) % 4 === 0) b.box(x, 0.005, z, 1.96, 0.01, 1.96, STONE_D);
    // walls: four slabs, the south one with a doorway
    const T = 0.5;
    b.box(0, h / 2, -d / 2 - T / 2, w + T * 2, h, T, wall, 'solid');
    b.box(-w / 2 - T / 2, h / 2, 0, T, h, d, wall, 'solid');
    b.box(w / 2 + T / 2, h / 2, 0, T, h, d, wall, 'solid');
    const dw = 2.2, dh = 2.8;
    b.box(-(w + dw) / 4 - T / 2, h / 2, d / 2 + T / 2, (w - dw) / 2 + T, h, T, wall, 'solid');
    b.box((w + dw) / 4 + T / 2, h / 2, d / 2 + T / 2, (w - dw) / 2 + T, h, T, wall, 'solid');
    b.box(0, (h + dh) / 2, d / 2 + T / 2, dw, h - dh, T, wall);
    this.c.addBox(this.X, d / 2 + 0.6, dw, 0.6, 0, 0, h, false); // the closed door
    // the door itself, planked and strapped
    b.box(0, dh / 2, d / 2 + 0.1, dw, dh, 0.12, PLANK_D);
    for (const y of [0.6, 2.2]) b.box(0, y, d / 2 + 0.03, dw - 0.1, 0.1, 0.04, IRON);
    b.add(new THREE.TorusGeometry(0.13, 0.025, 5, 10), IRON, 0.6, 1.3, d / 2 + 0.02);
    b.box(0, dh + 0.12, d / 2 + 0.02, dw + 0.4, 0.24, 0.1, BEAM);
    for (const sx of [-1, 1]) b.box(sx * (dw / 2 + 0.12), dh / 2, d / 2 + 0.02, 0.24, dh, 0.1, BEAM);
    // skirting and a wainscot band
    const base = o.base ?? (o.stone ? STONE_D : PLANK_D);
    b.box(0, 0.15, -d / 2 + 0.03, w, 0.3, 0.06, base);
    for (const sx of [-1, 1]) b.box(sx * (w / 2 - 0.03), 0.15, 0, 0.06, 0.3, d, base);
    // ceiling
    b.box(0, h + 0.1, 0, w + 1, 0.2, d + 1, o.ceiling ?? (o.stone ? STONE_D : PLANK_D));
    if (o.beams !== false) {
      for (let z = -d / 2 + 2; z < d / 2 - 0.5; z += 2.5) b.box(0, h - 0.15, z, w, 0.3, 0.3, BEAM);
      b.box(0, h - 0.35, 0, 0.35, 0.35, d, BEAM);
    }
    if (o.posts) for (const sx of [-1, 1]) for (let z = -d / 2 + 0.2; z <= d / 2 - 0.2; z += (d - 0.4) / Math.max(1, Math.round(d / 4))) b.box(sx * (w / 2 - 0.15), h / 2, z, 0.3, h, 0.3, BEAM);
    // way out
    this.doors.push({ id: `${this.id}_exit`, name: 'Outside', verb: 'Leave', x: this.X, y: 0, z: d / 2 - 0.6, indoor: true });
    this.entry.set(this.X, 0.05, d / 2 - 1.6);
  }

  // ----------------------------------------------------------------- furniture
  private light(x: number, y: number, z: number, color = 0xffa850, intensity = 2, dist = 12, flicker = true) {
    const w = this.W(x, z, y);
    this.lights.push({ x: w.x, y, z: w.z, color, intensity, dist, flicker, night: false, indoor: true });
  }
  private fire(x: number, y: number, z: number, s = 0.3, color = 0xff9040) {
    const f = mesh(new THREE.ConeGeometry(s * 0.6, s * 1.8, 6), mat(color, { emissive: color }), 0, 0, 0, false);
    f.position.copy(this.W(x, z, y + s * 0.9)); f.userData.base = 1;
    this.flames.push(f); this.group.add(f);
  }
  private candle(x: number, y: number, z: number) {
    this.b.cyl(x, y + 0.1, z, 0.04, 0.045, 0.2, 0xe8e0c8, 6);
    this.fire(x, y + 0.2, z, 0.06, 0xffc060);
  }
  /** a stone hearth against a wall; dir is the way it faces */
  private hearth(x: number, z: number, ry: number, w = 2.6, chimney = 4) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 1.1, -0.35, w + 0.8, 2.2, 1.0, STONE_IN, 'solid');
    b.box(0, 0.75, 0.05, w - 0.4, 1.3, 0.3, 0x1a1410);
    b.box(0, 2.3, -0.2, w + 1.1, 0.25, 1.3, STONE_D);
    b.box(0, 2.3 + chimney / 2, -0.45, w * 0.6, chimney, 0.7, STONE_IN);
    b.box(0, 0.06, 0.45, w + 0.4, 0.12, 0.8, STONE_D);
    for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 6), 0x5a3a24, -0.3 + k * 0.3, 0.2, 0.05, 0, k * 0.5, Math.PI / 2);
    b.pop();
    const fx = x + Math.sin(ry) * 0.05, fz = z + Math.cos(ry) * 0.05;
    this.fire(fx, 0.2, fz, 0.55, 0xff8030);
    this.fire(fx + Math.cos(ry) * 0.35, 0.2, fz - Math.sin(ry) * 0.35, 0.35, 0xffa040);
    this.light(x + Math.sin(ry) * 1.2, 1.2, z + Math.cos(ry) * 1.2, 0xff8a40, 3, 14);
  }
  private table(x: number, z: number, w: number, d: number, ry = 0, color = PLANK, y = 0.82) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, y, 0, w, 0.08, d, color, 'solid');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (w / 2 - 0.12), y / 2, sz * (d / 2 - 0.12), 0.1, y, 0.1, PLANK_D);
    b.pop();
  }
  private bench(x: number, z: number, len: number, ry = 0) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 0.45, 0, len, 0.07, 0.36, PLANK, 'solid');
    for (const sx of [-1, 1]) b.box(sx * (len / 2 - 0.2), 0.22, 0, 0.08, 0.44, 0.3, PLANK_D);
    b.pop();
  }
  private stool(x: number, z: number) { this.b.cyl(x, 0.25, z, 0.2, 0.22, 0.5, PLANK, 7); this.b.cyl(x, 0.52, z, 0.22, 0.22, 0.05, PLANK_D, 7); }
  private chair(x: number, z: number, ry: number, color = PLANK) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 0.48, 0, 0.5, 0.06, 0.5, color);
    b.box(0, 0.95, -0.23, 0.5, 0.9, 0.06, color);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.2, 0.24, sz * 0.2, 0.06, 0.48, 0.06, PLANK_D);
    b.pop();
  }
  /** small things on a table top: mugs, plates, a loaf, a candle */
  private tableware(x: number, z: number, w: number, d: number, y = 0.86, ry = 0) {
    const b = this.b, r = this.rng;
    const c = Math.cos(ry), s = Math.sin(ry);
    const at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const n = Math.max(2, Math.round(w * d * 1.2));
    for (let k = 0; k < n; k++) {
      const [px, pz] = at(r.range(-w / 2 + 0.25, w / 2 - 0.25), r.range(-d / 2 + 0.2, d / 2 - 0.2));
      const t = r.next();
      if (t < 0.4) { b.cyl(px, y + 0.09, pz, 0.07, 0.06, 0.18, r.next() < 0.5 ? 0x8a6a48 : 0x8a8a88, 7); }
      else if (t < 0.7) b.cyl(px, y + 0.01, pz, 0.16, 0.14, 0.02, 0xd8d0c0, 9);
      else if (t < 0.85) b.add(new THREE.SphereGeometry(0.14, 6, 4), 0xc08a48, px, y + 0.06, pz, 0, r.next() * 3, 0, false, [1.4, 0.7, 1]);
      else b.cyl(px, y + 0.12, pz, 0.05, 0.08, 0.24, 0x2a5a3a, 6); // a bottle
    }
    const [cx, cz] = at(0, 0);
    this.candle(cx, y, cz);
  }
  private shelf(x: number, z: number, ry: number, w = 2.4, h = 2.2, kind: 'books' | 'jars' | 'pots' = 'books') {
    const b = this.b, r = this.rng;
    b.push(x, 0, z, ry);
    b.box(0, h / 2, -0.2, w, h, 0.06, PLANK_D, 'solid');
    for (const sx of [-1, 1]) b.box(sx * w / 2, h / 2, 0, 0.06, h, 0.45, PLANK_D);
    const rows = Math.round(h / 0.55);
    for (let i = 0; i <= rows; i++) {
      const y = 0.05 + i * (h - 0.1) / rows;
      b.box(0, y, 0, w, 0.05, 0.45, PLANK);
      if (i === rows) break;
      let px = -w / 2 + 0.1;
      while (px < w / 2 - 0.15) {
        if (kind === 'books') {
          const bw = r.range(0.06, 0.12), bh = r.range(0.28, 0.42);
          if (r.next() < 0.1) { px += 0.15; continue; }
          b.box(px + bw / 2, y + 0.03 + bh / 2, 0.02, bw, bh, r.range(0.22, 0.3), [0x6a2a22, 0x2a3a5a, 0x3a5a3a, 0x6a5a3a, 0x4a2a4a, 0x8a6a3a][Math.floor(r.next() * 6)]);
          px += bw + 0.01;
        } else {
          const jw = r.range(0.14, 0.22), jh = r.range(0.16, 0.3);
          const col = kind === 'jars' ? [0x4a9a6a, 0x8a3a6a, 0x4a6ab0, 0xc8a040, 0xa84a2a][Math.floor(r.next() * 5)] : [0xa86a4a, 0x8a6a4a, 0x7a7a6a][Math.floor(r.next() * 3)];
          b.cyl(px + jw / 2, y + 0.03 + jh / 2, 0.02, jw * 0.45, jw * 0.5, jh, col, 7, false, kind === 'jars' && r.next() < 0.3);
          px += jw + 0.05;
        }
      }
    }
    b.pop();
  }
  private bed(x: number, z: number, ry: number, cloth = CLOTH_R, w = 1.3) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 0.25, 0, w, 0.5, 2.1, PLANK_D, 'solid');
    b.box(0, 0.55, 0.05, w - 0.1, 0.16, 1.95, 0xe0d8c8);
    b.box(0, 0.65, 0.35, w - 0.05, 0.08, 1.3, cloth);
    b.box(0, 0.68, -0.75, w * 0.6, 0.14, 0.4, 0xf0e8d8);
    b.box(0, 0.75, -1.05, w + 0.1, 1.0, 0.12, PLANK_D);
    b.pop();
  }
  private rug(x: number, z: number, w: number, d: number, color = CLOTH_R, ry = 0) {
    const b = this.b;
    b.box(x, 0.012, z, w, 0.02, d, color, false, ry);
    b.box(x, 0.016, z, w - 0.3, 0.02, d - 0.3, new THREE.Color(color).multiplyScalar(0.7).getHex(), false, ry);
    b.box(x, 0.02, z, w - 0.6, 0.02, d - 0.6, color, false, ry);
  }
  private banner(x: number, y: number, z: number, ry: number, color = CLOTH_R, emblem = GOLD, h = 3) {
    const b = this.b;
    b.push(x, y, z, ry);
    b.box(0, 0, 0, 1.3, h, 0.04, color);
    b.box(0, h / 2 + 0.05, 0.02, 1.5, 0.08, 0.08, BEAM);
    b.add(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 12), emblem, 0, h * 0.15, 0.035, Math.PI / 2, 0, 0);
    b.add(new THREE.ConeGeometry(0.66, 0.5, 3), color, 0, -h / 2 - 0.2, 0, Math.PI, 0, 0, false, [1, 1, 0.06]);
    b.pop();
  }
  private chandelier(x: number, z: number, y: number, r = 0.9) {
    const b = this.b;
    b.cyl(x, y + 1, z, 0.02, 0.02, 2, IRON, 4);
    b.add(new THREE.TorusGeometry(r, 0.05, 5, 16), IRON, x, y, z, Math.PI / 2, 0, 0);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; this.candle(x + Math.cos(a) * r, y, z + Math.sin(a) * r); }
    this.light(x, y - 0.3, z, 0xffb060, 2.2, 13);
  }
  private barrel(x: number, z: number, y = 0, ry = 0, s = 1) {
    if (!this.b.model('barrel', x, y, z, 1.0 * s, ry, 'circle')) {
      this.b.cyl(x, y + 0.5 * s, z, 0.4 * s, 0.4 * s, 1 * s, 0x7a5232, 9, true);
    }
  }
  private crate(x: number, z: number, y = 0, ry = 0, s = 0.8) {
    const b = this.b;
    b.box(x, y + s / 2, z, s, s, s, 0x8a6a42, y === 0 ? 'solid' : false, ry);
    for (const k of [-1, 1]) b.box(x, y + s / 2 + k * (s / 2 - 0.05), z, s + 0.02, 0.08, s + 0.02, 0x5a4028, false, ry);
  }
  private window(x: number, y: number, z: number, ry: number, w = 1.0, h = 1.4, glow = 0xc8d8e0) {
    const b = this.b;
    b.push(x, y, z, ry);
    b.box(0, 0, 0, w, h, 0.05, glow, false, 0, true);
    b.box(0, 0, 0.03, w + 0.2, 0.1, 0.06, BEAM); b.box(0, h / 2 + 0.05, 0.03, w + 0.2, 0.1, 0.06, BEAM); b.box(0, -h / 2 - 0.05, 0.05, w + 0.3, 0.1, 0.16, BEAM);
    b.box(0, 0, 0.03, 0.06, h, 0.06, BEAM); b.box(0, 0, 0.03, w, 0.06, 0.06, BEAM);
    for (const sx of [-1, 1]) b.box(sx * (w / 2 + 0.05), 0, 0.03, 0.08, h + 0.1, 0.06, BEAM);
    b.pop();
  }
  private herbs(x: number, y: number, z: number, n: number, ry = 0) {
    const b = this.b, r = this.rng;
    b.box(x, y, z, 0.05, 0.05, n * 0.35, BEAM, false, ry);
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * 0.35;
      const px = x + Math.sin(ry) * off, pz = z + Math.cos(ry) * off;
      b.add(new THREE.ConeGeometry(0.1, 0.45, 5), [0x5a7a3a, 0x7a6a3a, 0x8a5a6a, 0x6a8a4a][k % 4], px, y - 0.3, pz, Math.PI, r.next() * 3, 0);
    }
  }
  private weaponRack(x: number, z: number, ry: number) {
    const b = this.b;
    b.push(x, 0, z, ry);
    b.box(0, 1.0, -0.1, 1.8, 0.1, 0.1, BEAM); b.box(0, 0.25, -0.1, 1.8, 0.1, 0.1, BEAM);
    for (const sx of [-1, 1]) b.box(sx * 0.9, 0.7, -0.1, 0.1, 1.4, 0.2, BEAM);
    for (let k = -2; k <= 2; k++) { b.box(k * 0.35, 1.0, 0, 0.05, 1.9, 0.02, 0xb8b8c0); b.box(k * 0.35, 1.95, 0, 0.04, 0.02, 0.2, IRON); }
    b.pop();
  }
  private shield(x: number, y: number, z: number, ry: number, color: number) {
    const b = this.b;
    // a round shield hung flat on the wall, facing along ry
    b.push(x, y, z, ry);
    b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 14), color, 0, 0, 0.05, Math.PI / 2, 0, 0);
    b.add(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10), IRON, 0, 0, 0.1, Math.PI / 2, 0, 0);
    for (const a of [0, Math.PI / 2]) b.add(new THREE.BoxGeometry(0.07, 0.95, 0.02), 0x5a4028, 0, 0, 0.085, 0, 0, a);
    b.pop();
  }
  private pillar(x: number, z: number, h: number, r = 0.4, color = STONE_IN) {
    const b = this.b;
    b.box(x, 0.2, z, r * 2.6, 0.4, r * 2.6, color === MARBLE ? MARBLE_D : STONE_D, 'solid');
    b.cyl(x, h / 2, z, r, r * 1.08, h, color, 10, true);
    b.box(x, h - 0.2, z, r * 2.6, 0.4, r * 2.6, color === MARBLE ? MARBLE_D : STONE_D);
  }
  private brazier(x: number, z: number, h = 1.0) {
    const b = this.b;
    b.cyl(x, h / 2, z, 0.12, 0.22, h, IRON, 6, true);
    b.cyl(x, h + 0.12, z, 0.45, 0.25, 0.3, IRON, 10);
    this.fire(x, h + 0.2, z, 0.4, 0xff8a30);
    this.light(x, h + 0.9, z, 0xff8a40, 2, 12);
  }

  // ----------------------------------------------------------------- the rooms
  private boar() {
    const W = 16, D = 22, H = 5.5, b = this.b;
    this.room(W, D, H, { posts: true });
    for (const z of [-5, 3]) { this.window(-W / 2 + 0.28, 2.2, z, Math.PI / 2); this.window(W / 2 - 0.28, 2.2, z + 3, -Math.PI / 2); }
    // the bar along the east wall, with Rolf behind it
    b.box(4.6, 0.55, -2, 0.7, 1.1, 9, PLANK_D, 'solid');
    b.box(4.6, 1.13, -2, 0.95, 0.07, 9.3, PLANK);
    b.box(4.2, 0.55, 2.55, 1.5, 1.1, 0.7, PLANK_D, 'solid');
    this.shelf(W / 2 - 0.3, -2, -Math.PI / 2, 5, 2.4, 'pots');
    for (let k = 0; k < 5; k++) this.b.cyl(4.6, 1.27, -5.5 + k * 1.7, 0.06, 0.05, 0.2, 0x8a6a48, 7);
    for (const z of [-7.5, -6.6]) for (const y of [0, 1.0]) this.barrel(6.9, z, y, Math.PI / 2, 1);
    this.spot('rolf', 6.6, 0, -Math.PI / 2);
    // the hearth on the north wall, a boar's head above it
    this.hearth(-2, -D / 2 + 0.6, 0, 3.2, 3);
    b.box(-2, 3.6, -D / 2 + 0.25, 0.6, 0.6, 0.6, 0x4a3426);
    b.box(-2, 3.5, -D / 2 + 0.6, 0.35, 0.3, 0.45, 0x5a4030);
    for (const sx of [-1, 1]) b.add(new THREE.ConeGeometry(0.06, 0.4, 5), 0xe8e0c8, -2 + sx * 0.2, 3.3, -D / 2 + 0.75, 0.5, 0, sx * 0.5);
    this.rug(-2, -7.2, 4.2, 2.6, CLOTH_R);
    for (const sx of [-1, 1]) this.chair(-2 + sx * 1.6, -7.4, sx * 0.4 + Math.PI);
    // tables and benches
    for (const [x, z] of [[-4.5, -2.5], [-4.5, 3], [0, 0.5], [0, 6.5], [-4.5, 7.8]]) {
      this.table(x, z, 2.4, 1.1);
      this.bench(x, z - 0.95, 2.2); this.bench(x, z + 0.95, 2.2);
      this.tableware(x, z, 2.4, 1.1);
    }
    this.chandelier(-2.2, -1.5, H - 1.6); this.chandelier(-2.2, 5.5, H - 1.6);
    // a stair up to the rooms
    for (let k = 0; k < 7; k++) b.box(-W / 2 + 1.0, 0.2 + k * 0.4, 7 - k * 0.6, 1.6, 0.4 + k * 0.4, 0.6, PLANK_D, 'walk');
    b.box(-W / 2 + 1.5, 2.95, 1.6, 2.6, 0.2, 2.4, PLANK_D, 'walk');
    b.box(-W / 2 + 0.3, 2.95 + 1.3, 1.6, 0.12, 2.6, 1.2, PLANK_D);
    this.doors.push({ id: 'inn_bed', name: 'Upstairs Rooms', verb: 'Rent a Room', x: this.X - W / 2 + 1.3, y: 3.05, z: 1.6, indoor: true });
    for (let k = 0; k < 8; k++) b.box(-W / 2 + 1.85, 0.9 + k * 0.4, 7.2 - k * 0.6, 0.06, 1.0, 0.06, BEAM); // banister
    for (const [x, z] of [[-6.6, -8.8], [5.2, 9]]) this.crate(x, z);
    this.barrel(-7, -6.8); this.barrel(6.8, 9.2);
    for (let k = 0; k < 4; k++) this.spot(`patron_${k}`, [-3.5, 1, -5.5, 3][k], [-1.5, 2.2, 4.4, -3][k], [0.5, -2.2, 2.6, -1.4][k]);
    this.spot('bard', 2.5, -8, Math.PI * 0.85);
  }

  private elder() {
    const W = 14, D = 12, H = 4.6, b = this.b;
    this.room(W, D, H, { posts: true });
    for (const x of [-4, 4]) this.window(x, 2.1, -D / 2 + 0.28, 0);
    this.window(-W / 2 + 0.28, 2.1, 0, Math.PI / 2);
    this.table(0, -1, 5, 1.6, 0, PLANK_D);
    for (let k = -2; k <= 2; k++) { this.chair(k * 1.1, -2.3, 0); this.chair(k * 1.1, 0.3, Math.PI); }
    this.chair(-3.1, -1, Math.PI / 2, CLOTH_R);
    // a map of the valley on the table and the wall
    b.box(0.5, 0.875, -1.1, 1.8, 0.01, 1.1, 0xd8c8a0);
    b.box(0, 2.4, -D / 2 + 0.03, 3.2, 1.9, 0.04, 0xd8c8a0);
    for (const [x, y, c] of [[-0.8, 2.6, 0x3a6a3a], [0.6, 2.2, 0x3a5a8a], [0.2, 2.9, 0x8a7a5a]] as [number, number, number][]) b.box(x, y, -D / 2 + 0.06, 0.8, 0.5, 0.02, c);
    this.tableware(-1.5, -1, 1.5, 1.2, 0.86);
    this.hearth(W / 2 - 0.6, -1, -Math.PI / 2, 2.4, 2.4);
    this.rug(W / 2 - 2.4, -1, 2.4, 3.4, CLOTH_B);
    this.shelf(-W / 2 + 0.3, -3.6, Math.PI / 2, 2.4, 2.2, 'books');
    this.bed(-5.4, 3.6, Math.PI / 2, CLOTH_B);
    this.crate(-6.2, 1.4);
    for (const sx of [-1, 1]) this.banner(sx * 6.0, 2.6, D / 2 - 0.3, Math.PI, CLOTH_B, GOLD, 2.2);
    this.chandelier(0, -1, H - 1.3, 0.8);
    this.spot('maren', 0, -3.2, 0);
  }

  private apothecary() {
    const W = 10, D = 10, H = 4.2, b = this.b;
    this.room(W, D, H, { wall: 0xd0c8a8, posts: true });
    this.window(0, 2.1, -D / 2 + 0.28, 0, 1.4);
    for (const [x, z, r] of [[-W / 2 + 0.3, -2, Math.PI / 2], [-W / 2 + 0.3, 1.5, Math.PI / 2], [W / 2 - 0.3, -2, -Math.PI / 2], [-2.8, -D / 2 + 0.3, 0], [2.8, -D / 2 + 0.3, 0]] as [number, number, number][]) this.shelf(x, z, r, 2.6, 2.4, 'jars');
    // the counter
    b.box(0, 0.55, 0.8, 4, 1.1, 0.7, PLANK_D, 'solid');
    b.box(0, 1.13, 0.8, 4.2, 0.07, 0.9, PLANK);
    for (let k = 0; k < 6; k++) b.cyl(-1.6 + k * 0.6, 1.3, 0.75, 0.07, 0.09, 0.25, [0x4a9a6a, 0x8a3a6a, 0x4a6ab0, 0xc8a040][k % 4], 7, false, true);
    b.add(new THREE.BoxGeometry(0.5, 0.06, 0.35), 0x8a6a3a, 1.4, 1.2, 0.6); // scales
    this.spot('ilsa', 0, -0.4, 0);
    // a bubbling cauldron in the corner, and the alchemy table
    b.cyl(3, 0.45, 2.6, 0.6, 0.45, 0.8, IRON, 12, true);
    b.cyl(3, 0.86, 2.6, 0.52, 0.52, 0.04, 0x60d070, 12, false, true);
    this.light(3, 1.4, 2.6, 0x70ff90, 0.7, 4.5, true);
    this.light(-1, H - 0.8, 2, 0xffc080, 1.2, 9);
    this.fire(3, 0, 2.6, 0.35);
    this.table(-2.6, 3, 2, 1, 0, PLANK_D);
    for (let k = 0; k < 4; k++) b.cyl(-3.3 + k * 0.45, 1.0, 3, 0.06, 0.08, 0.3, [0x4a6ab0, 0xa84a2a, 0x4a9a6a, 0x8a3a6a][k], 6, false, true);
    b.add(new THREE.SphereGeometry(0.2, 8, 6), 0xb8d8e8, -1.9, 1.06, 3.1);
    this.stations.push({ id: 'station_alchemy_apothecary', kind: 'alchemy', x: this.X - 2.6, y: 0, z: 3, indoor: true });
    this.herbs(-2, H - 0.4, 0, 6, Math.PI / 2); this.herbs(2, H - 0.4, -2, 5, Math.PI / 2);
    this.rug(0, 2.4, 2.6, 1.6, CLOTH_G);
    this.light(0, H - 0.8, -1, 0xffc080, 1.6, 10);
  }

  private keep() {
    const W = 18, D = 30, H = 9, b = this.b;
    this.room(W, D, H, { wall: STONE_IN, floor: 0x8a8478, stone: true, beams: false });
    // timber trusses under the roof
    for (let z = -D / 2 + 3; z < D / 2; z += 4) {
      b.box(0, H - 0.4, z, W, 0.5, 0.5, BEAM);
      for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.4, 3, 0.4), BEAM, sx * (W / 2 - 1.2), H - 1.4, z, 0, 0, sx * 0.6);
    }
    // two rows of pillars, banners between them
    for (let z = -10; z <= 8; z += 6) for (const sx of [-1, 1]) {
      this.pillar(sx * 5, z, H - 0.4, 0.5);
      this.banner(sx * (W / 2 - 0.3), 4.6, z + 3, sx * -Math.PI / 2, CLOTH_R, GOLD, 3.6);
    }
    for (let z = -11; z <= 9; z += 5) for (const sx of [-1, 1]) this.window(sx * (W / 2 - 0.28), 5.5, z + 2, -sx * Math.PI / 2, 1.0, 2.6, 0xd8d0b8);
    // a carpet up the middle to the dais
    this.rug(0, 1, 3.2, 24, CLOTH_R);
    // the dais and throne
    b.box(0, 0.3, -D / 2 + 2.6, 10, 0.6, 5, STONE_D, 'walk');
    b.box(0, 0.75, -D / 2 + 2.0, 6, 0.3, 3, STONE_IN, 'walk');
    for (let k = 0; k < 2; k++) b.box(0, 0.15 + k * 0.3, -D / 2 + 5.3 - k * 0.5 + 0.25, 4, 0.3 + k * 0.3, 0.5, STONE_D, 'walk');
    b.push(0, 0.9, -D / 2 + 1.4, 0);
    b.box(0, 0.3, 0, 1.4, 0.6, 1.2, PLANK_D, 'solid');
    b.box(0, 1.6, -0.5, 1.4, 2.6, 0.2, PLANK_D);
    b.box(0, 0.65, 0.05, 1.2, 0.1, 1.0, CLOTH_R);
    b.box(0, 1.6, -0.38, 1.0, 2.0, 0.05, CLOTH_R);
    for (const sx of [-1, 1]) { b.box(sx * 0.65, 0.85, 0, 0.15, 0.5, 1.2, PLANK_D); b.add(new THREE.SphereGeometry(0.13, 8, 6), GOLD, sx * 0.65, 3.0, -0.5); }
    b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 16), GOLD, 0, 3.2, -0.45, Math.PI / 2, 0, 0, false, undefined);
    b.pop();
    this.banner(0, 5.5, -D / 2 + 0.3, 0, CLOTH_R, GOLD, 4.5);
    for (const sx of [-1, 1]) this.brazier(sx * 3.6, -D / 2 + 3.4, 1.0);
    // long tables down the sides
    for (const sx of [-1, 1]) {
      this.table(sx * 7, -2, 1.3, 10, 0, PLANK_D);
      this.bench(sx * 7 - 0.95, -2, 9.6, Math.PI / 2); this.bench(sx * 7 + 0.95, -2, 9.6, Math.PI / 2);
      this.tableware(sx * 7, -5, 1.1, 2.6); this.tableware(sx * 7, 1, 1.1, 2.6);
      this.hearth(sx * (W / 2 - 0.6), 9.5, -sx * Math.PI / 2, 2.8, 3.5);
      this.weaponRack(sx * (W / 2 - 0.4), 12.5, -sx * Math.PI / 2);
    }
    for (let z = -8; z <= 8; z += 8) this.chandelier(0, z, H - 3, 1.3);
    this.spot('ysolde', 0, -D / 2 + 4.6, 0, 0.6);
    this.spot('keep_guard_0', -2.6, -D / 2 + 5.6, 0.3); this.spot('keep_guard_1', 2.6, -D / 2 + 5.6, -0.3);
    this.spot('keep_guard_2', -1.8, D / 2 - 3, Math.PI); this.spot('keep_guard_3', 1.8, D / 2 - 3, Math.PI);
  }

  private temple() {
    const W = 14, D = 26, H = 9, b = this.b;
    this.room(W, D, H, { wall: MARBLE, floor: MARBLE_D, stone: true, beams: false, base: MARBLE_D, ceiling: 0xc8bea6 });
    // a barrel vault suggested by ribs
    for (let z = -D / 2 + 2; z < D / 2; z += 3) b.add(new THREE.TorusGeometry(W / 2 - 0.2, 0.25, 5, 16, Math.PI), MARBLE_D, 0, H - W / 2 + 0.6, z);
    for (let z = -9; z <= 9; z += 4.5) for (const sx of [-1, 1]) {
      this.pillar(sx * (W / 2 - 0.9), z, H - 1.4, 0.38, MARBLE);
      this.window(sx * (W / 2 - 0.28), 5.2, z + 2.2, -sx * Math.PI / 2, 1.0, 3.2, 0xf0c870);
      this.light(sx * (W / 2 - 2), 5.0, z + 2.2, 0xffd890, 0.9, 8, false);
    }
    // pews in two blocks
    for (let k = 0; k < 6; k++) for (const sx of [-1, 1]) {
      const z = -3 + k * 2;
      this.bench(sx * 3.2, z, 3.6);
      b.box(sx * 3.2, 0.85, z + 0.2, 3.6, 0.7, 0.07, PLANK_D);
    }
    this.rug(0, 2.5, 2.2, 16, 0xa8782a);
    // the altar: steps, a stone table, the great sun disc behind
    b.box(0, 0.2, -D / 2 + 3, 8, 0.4, 5, MARBLE_D, 'walk');
    b.box(0, 0.5, -D / 2 + 2.4, 6, 0.3, 3.6, MARBLE, 'walk');
    b.box(0, 1.1, -D / 2 + 2.6, 2.8, 1.0, 1.1, MARBLE, 'solid');
    b.box(0, 1.62, -D / 2 + 2.6, 3.0, 0.08, 1.3, 0xe8d8a8);
    for (const sx of [-1, 0, 1]) this.candle(sx * 1.1, 1.66, -D / 2 + 2.6);
    b.add(new THREE.CylinderGeometry(1.6, 1.6, 0.12, 24), GOLD, 0, 5.2, -D / 2 + 0.4, Math.PI / 2, 0, 0, true);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; b.add(new THREE.ConeGeometry(0.22, 1.1, 4), GOLD, Math.cos(a) * 2.2, 5.2 + Math.sin(a) * 2.2, -D / 2 + 0.4, 0, 0, a - Math.PI / 2, true); }
    this.light(0, 4.6, -D / 2 + 2.5, 0xffd890, 2.6, 14, false);
    for (const sx of [-1, 1]) {
      this.brazier(sx * 3.2, -D / 2 + 3.6, 1.1);
      // racks of votive candles
      b.box(sx * 5.2, 0.6, -6, 1.6, 1.2, 0.6, MARBLE_D, 'solid');
      for (let k = 0; k < 8; k++) this.candle(sx * 5.2 - 0.6 + (k % 4) * 0.4, 1.2, -6.15 + Math.floor(k / 4) * 0.3);
    }
    this.spot('mirelle', 0, -D / 2 + 5, 0, 0.4);
    for (let k = 0; k < 3; k++) this.spot(`worshipper_${k}`, [-2.6, 3.4, -4][k], [1, 3, 5][k], Math.PI);
  }

  private archive() {
    const W = 13, D = 13, H = 9, b = this.b;
    this.room(W, D, H, { wall: 0xc8c0a8, floor: PLANK, beams: false, ceiling: 0x5a4030 });
    // two tiers of bookcases round the walls, a gallery walk between
    for (const [x, z, r, n] of [[0, -D / 2 + 0.3, 0, 4], [-W / 2 + 0.3, 0, Math.PI / 2, 4], [W / 2 - 0.3, 0, -Math.PI / 2, 4]] as [number, number, number, number][]) {
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * 2.7;
        const px = x + Math.cos(r) * off, pz = z - Math.sin(r) * off;
        this.shelf(px, pz, r, 2.6, 3.2, 'books');
      }
    }
    for (const [x, z, r] of [[0, -D / 2 + 0.3, 0], [-W / 2 + 0.3, 0, Math.PI / 2], [W / 2 - 0.3, 0, -Math.PI / 2]] as [number, number, number][]) {
      b.push(x, 0, z, r);
      for (let k = 0; k < 4; k++) { const off = (k - 1.5) * 2.7; b.push(off, 4.2, 0, 0); this.shelfAt(); b.pop(); }
      b.box(0, 4.0, 0.9, 11, 0.15, 1.4, PLANK_D); // gallery floor
      b.box(0, 5.0, 1.55, 11, 0.08, 0.08, BEAM); // rail
      for (let k = -5; k <= 5; k++) b.box(k, 4.5, 1.55, 0.06, 1.0, 0.06, BEAM);
      b.pop();
    }
    // a ladder to the gallery
    b.add(new THREE.BoxGeometry(0.7, 4.5, 0.08), PLANK_D, -3.2, 2.2, -D / 2 + 1.2, -0.22, 0, 0);
    // reading desks with lecterns and candles
    for (const [x, z] of [[-2.6, -1], [2.6, -1], [0, 2.4]]) {
      this.table(x, z, 2, 1, 0, PLANK_D);
      this.chair(x, z + 0.9, Math.PI);
      b.box(x - 0.3, 0.9, z, 0.6, 0.04, 0.45, 0xe8dcc0, false, 0.2); b.box(x + 0.35, 0.95, z - 0.1, 0.25, 0.14, 0.32, 0x6a2a22);
      this.candle(x + 0.7, 0.86, z + 0.25);
    }
    // a globe and a scroll rack
    b.cyl(4.4, 0.5, 4.2, 0.08, 0.25, 1.0, PLANK_D, 6);
    b.add(new THREE.SphereGeometry(0.45, 12, 8), 0x5a7a9a, 4.4, 1.45, 4.2);
    b.add(new THREE.TorusGeometry(0.5, 0.03, 4, 16), GOLD, 4.4, 1.45, 4.2, 0, 0, 0.4);
    b.box(-4.6, 0.9, 4.2, 2, 1.8, 0.6, PLANK_D, 'solid');
    for (let k = 0; k < 12; k++) b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6), 0xe0d4b0, -5.3 + (k % 6) * 0.28, 0.5 + Math.floor(k / 6) * 0.7, 4.5, Math.PI / 2, 0, 0);
    this.rug(0, 1, 6, 5, CLOTH_B);
    this.chandelier(0, 0.5, H - 3.5, 1.2);
    this.light(0, 6.5, -3, 0xffc070, 1.4, 12);
    this.spot('edda', 0, 1.2, 0);
  }
  /** an upper-tier bookcase without collision (used inside a pushed frame) */
  private shelfAt() { this.shelf(0, 0, 0, 2.6, 2.6, 'books'); }

  private longhouse() {
    const W = 12, D = 26, H = 7, b = this.b;
    this.room(W, D, H, { wall: 0x6a5238, floor: 0x5a4a38, beams: false, base: BEAM });
    // the roof trusses of a hall, and carved posts
    for (let z = -D / 2 + 2; z < D / 2 - 1; z += 3.6) {
      for (const sx of [-1, 1]) {
        this.pillar(sx * 3.6, z, H - 0.6, 0.28, 0x5a4030);
        b.add(new THREE.BoxGeometry(0.3, 4.2, 0.3), BEAM, sx * 1.8, H - 1.4, z, 0, 0, sx * 0.9);
      }
      b.box(0, H - 0.6, z, W, 0.35, 0.35, BEAM);
    }
    // the long hearth down the middle
    b.box(0, 0.15, 0, 2.2, 0.3, 14, STONE_D, 'solid');
    b.box(0, 0.32, 0, 1.6, 0.05, 13.4, 0x2a1a10);
    for (const z of [-5, 0, 5]) {
      this.fire(0, 0.3, z, 0.6, 0xff8030); this.fire(0.3, 0.3, z + 0.8, 0.4, 0xffa040);
      this.light(0, 1.6, z, 0xff8a40, 2.8, 12);
    }
    // long tables and benches either side, shields on the walls
    for (const sx of [-1, 1]) {
      this.table(sx * 3.2, 0, 1.1, 14);
      this.bench(sx * 2.3, 0, 13.6, Math.PI / 2); this.bench(sx * 4.1, 0, 13.6, Math.PI / 2);
      for (const z of [-5, -1, 3]) this.tableware(sx * 3.2, z, 0.9, 2.4);
      for (let z = -10; z <= 10; z += 2.5) this.shield(sx * (W / 2 - 0.08), 3.2, z, -sx * Math.PI / 2, [0x8a2a22, 0x2a4a7a, 0xc8a040, 0x3a6a3a][Math.abs(Math.round(z)) % 4]);
    }
    // the jarl's high seat at the north end, on a platform with furs
    b.box(0, 0.25, -D / 2 + 2, 6, 0.5, 3.6, PLANK_D, 'walk');
    b.push(0, 0.5, -D / 2 + 1.4, 0);
    b.box(0, 0.35, 0, 1.6, 0.7, 1.2, BEAM, 'solid');
    b.box(0, 1.6, -0.5, 1.6, 2.5, 0.2, BEAM);
    b.box(0, 0.72, 0.1, 1.5, 0.1, 1.1, FUR);
    for (const sx of [-1, 1]) { b.box(sx * 0.9, 2.6, -0.5, 0.2, 1.2, 0.2, BEAM); b.add(new THREE.ConeGeometry(0.15, 0.5, 5), BEAM, sx * 0.9, 3.4, -0.4, 0.4, 0, 0); }
    b.pop();
    this.rug(0, -D / 2 + 4.6, 3, 2, FUR);
    for (const sx of [-1, 1]) this.brazier(sx * 2.6, -D / 2 + 2.4, 0.9);
    this.banner(0, 4.4, -D / 2 + 0.3, 0, CLOTH_B, 0xd8d8d8, 3);
    for (const [x, z] of [[-5, 10], [5, 10.4], [-5, -9.6]]) this.barrel(x, z);
    this.barrel(4.9, 9.2, 0, 0, 0.9);
    this.spot('sigrun', 0, -D / 2 + 3.4, 0, 0.5);
    this.spot('eirik', -1.6, 6.5, Math.PI * 0.6);
    for (let k = 0; k < 3; k++) this.spot(`carl_${k}`, [2.3, -2.3, 2.3][k], [-4, 1.5, 4][k], [-Math.PI / 2, Math.PI / 2, -Math.PI / 2][k]);
  }

  private cottage() {
    const W = 8, D = 7, H = 3.6, b = this.b;
    this.room(W, D, H, { posts: true });
    this.window(0, 1.8, -D / 2 + 0.28, 0);
    this.window(W / 2 - 0.28, 1.8, 0.5, -Math.PI / 2);
    this.hearth(-W / 2 + 0.6, -1, Math.PI / 2, 1.8, 1.4);
    b.cyl(-W / 2 + 1.4, 0.4, -1, 0.35, 0.28, 0.5, IRON, 10); // a pot on the hearth
    this.bed(2.6, -2.1, Math.PI / 2, CLOTH_G);
    this.table(0.4, 1, 1.6, 1);
    this.stool(-0.5, 1.6); this.stool(1.3, 1.6);
    this.tableware(0.4, 1, 1.4, 0.8);
    this.shelf(-1.4, -D / 2 + 0.3, 0, 1.8, 1.8, 'pots');
    this.crate(3.4, 2.6); this.barrel(-3.3, 2.6);
    this.herbs(-1, H - 0.3, 0, 4, Math.PI / 2);
    this.rug(0.4, 0.8, 2.6, 2, CLOTH_R);
    this.light(0, H - 0.6, 0.5, 0xffb060, 1.2, 8);
  }

  private townhouse() {
    const W = 10, D = 9, H = 5.6, b = this.b;
    this.room(W, D, H, { posts: true });
    for (const x of [-2.5, 2.5]) this.window(x, 1.8, -D / 2 + 0.28, 0);
    this.window(W / 2 - 0.28, 1.8, 1, -Math.PI / 2);
    this.hearth(-W / 2 + 0.6, 0, Math.PI / 2, 2, 1.4);
    this.table(1, 0.6, 2.2, 1.1);
    for (const sx of [-1, 1]) { this.chair(1 + sx * 0.6, -0.3, 0); this.chair(1 + sx * 0.6, 1.5, Math.PI); }
    this.tableware(1, 0.6, 2, 0.9);
    this.shelf(2.6, -D / 2 + 0.3, 0, 2.4, 2.2, 'pots');
    this.barrel(4.4, 3.4); this.crate(3.4, 3.6);
    this.rug(1, 0.6, 3.4, 2.4, CLOTH_B);
    // a loft over the back half, reached by a stair
    b.box(0, 2.9, -D / 2 + 1.6, W, 0.2, 3.2, PLANK_D, 'walk');
    for (let k = -4; k <= 4; k++) b.box(k * 1.2, 2.3, -D / 2 + 3.15, 0.25, 0.25, 0.25, BEAM);
    b.box(0, 3.5, -D / 2 + 3.15, W, 0.08, 0.08, BEAM);
    for (let k = -4; k <= 4; k++) b.box(k * 1.2, 3.25, -D / 2 + 3.15, 0.06, 0.6, 0.06, BEAM);
    for (let k = 0; k < 7; k++) b.box(-W / 2 + 0.8, 0.2 + k * 0.4, 2.6 - k * 0.5, 1.2, 0.4 + k * 0.4, 0.5, PLANK_D, 'walk');
    this.bed(-1.8, -D / 2 + 1.2, Math.PI / 2, CLOTH_R);
    this.bed(2.6, -D / 2 + 1.2, Math.PI / 2, CLOTH_G, 1.1);
    this.light(0, H - 0.6, -2.4, 0xffb060, 1.0, 7);
    this.light(1, 2.4, 1.4, 0xffb060, 1.2, 8);
    this.candle(1, 0.86, 0.6);
  }
}
