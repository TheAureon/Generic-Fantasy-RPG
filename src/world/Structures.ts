import * as THREE from 'three';
import { INTERIOR_NAMES } from './Interiors';
import { Builder } from './Builder';
import type { Terrain } from './Terrain';
import type { Collision } from './Collision';
import { RNG } from '../core/math';
import { LAKE, POIS, ROADS, WATER_LEVEL, WORLD_HALF } from '../data/world';
import type { EnemyType } from '../data/enemies';
import type { ItemStack } from '../game/types';
import { coneGeo, mat, mesh, boxGeo, sphereGeo } from '../render/Materials';

export interface ChestSpec { id: string; name: string; x: number; y: number; z: number; rot: number; items: ItemStack[]; gold: number; indoor?: boolean }
import type { BreakKind, BreakSpec } from '../game/Breakables';
export interface SpawnSpec { type: EnemyType; x: number; z: number; y?: number; unique?: string; name?: string; indoor?: boolean; leash?: number; night?: boolean; group?: string; elite?: string }
export interface PickupSpec { id: string; item: string; qty: number; x: number; y: number; z: number; indoor?: boolean }
export interface DoorSpec { id: string; name: string; verb: string; x: number; y: number; z: number; indoor?: boolean; /** the way out of a building's door, as a yaw */ out?: number }
export interface LightSpec { x: number; y: number; z: number; color: number; intensity: number; dist: number; flicker: boolean; night: boolean; indoor?: boolean }
export interface Spot { x: number; z: number; rot: number }

const WOOD = 0x7a5232, DARKWOOD = 0x4a3220, STONE = 0x8a8a88, DSTONE = 0x6a6a6c, PLASTER = 0xe8dcc0, THATCH = 0xb89a50;
const ROOF_RED = 0x8a3a2a, ROOF_BLUE = 0x3a4a6a, ROOF_GREEN = 0x3a5a3a;

export class Structures {
  group = new THREE.Group();
  b: Builder;
  chests: ChestSpec[] = [];
  spawns: SpawnSpec[] = [];
  pickups: PickupSpec[] = [];
  doors: DoorSpec[] = [];
  lights: LightSpec[] = [];
  spots: Record<string, Spot> = {};
  /** random wander points for villagers */
  villagePoints: THREE.Vector3[] = [];
  flames: THREE.Mesh[] = [];
  windmill: THREE.Group | null = null;
  stonePositions: Record<string, THREE.Vector3> = {};
  stations: { id: string; kind: 'forge' | 'alchemy' | 'cooking'; x: number; y: number; z: number }[] = [];
  board = new THREE.Vector3();
  veins: { id: string; ore: 'iron_ore' | 'silver_ore' | 'gold_ore'; x: number; y: number; z: number; bits: THREE.Group; indoor?: boolean }[] = [];
  wayshrines: { id: string; x: number; y: number; z: number }[] = [];
  private rng = new RNG(77);

  constructor(private terrain: Terrain, private col: Collision) {
    this.b = new Builder(col);
  }

  h(x: number, z: number) { return this.terrain.heightAt(x, z); }

  build() {
    this.village();
    this.farms();
    this.banditCamp();
    this.hunterLodge();
    this.barrowEntrance();
    this.watchtower();
    this.lakeShrine();
    this.wardenStones();
    this.trollLair();
    this.spiderGrove();
    this.oldRuins();
    this.roadside();
    this.wildlife();
    this.expansion();
    this.saltmere();
    this.gnarlroot();
    this.cinderRift();
    this.ironhold();
    this.pit();
    this.legends();
    this.lakeWayshrines();
    this.highcrest();
    this.sunfall();
    this.thornwallKeep();
    this.mirefen();
    this.blackwater();
    this.warcamp();
    this.wennCamp();
    this.frostholm();
    this.rimeholdEntrance();
    this.ashvale();
    this.giantsRest();
    this.legendLairs();
    this.duskspire();
    this.obelisks();
    this.scatterPots();
    this.wilds();
    this.signposts();
    this.townGreenery();
    this.group.add(this.b.build());
  }

  /** like blocked, but a whole town's footprint does not count: grass grows in its yards */
  blockedSmall = (x: number, z: number) => {
    for (const f of this.b.footprints) {
      if (f.r > 30) continue;
      const dx = x - f.x, dz = z - f.z;
      if (dx * dx + dz * dz < f.r * f.r) return true;
    }
    return false;
  };

  blocked = (x: number, z: number) => {
    for (const f of this.b.footprints) {
      const dx = x - f.x, dz = z - f.z;
      if (dx * dx + dz * dz < f.r * f.r) return true;
    }
    return false;
  };

  // ------------------------------------------------------------- primitives
  /** Simple rotated-roof house (roof ridge along X/width). */
  private homeN = 0;
  /** door: an interior id for a building of its own, 'home' for an ordinary house, null for none */
  cottage(x: number, z: number, rot: number, w: number, d: number, roof = THATCH, wall = PLASTER, floors = 1, door: string | null = 'home') {
    const b = this.b;
    const c = Math.cos(rot), s = Math.sin(rot);
    let lo = 1e9, hi = -1e9;
    for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
      const hh = this.h(x + lx * c + lz * s, z - lx * s + lz * c);
      lo = Math.min(lo, hh); hi = Math.max(hi, hh);
    }
    const base = hi + 0.25;
    b.push(x, base, z, rot);
    const fh = base - lo + 1.5;
    b.box(0, -fh / 2 + 0.25, 0, w + 0.5, fh, d + 0.5, DSTONE);
    const H = 3 * floors;
    const hash = Math.abs(Math.floor(x * 7.31 + z * 13.17)) % 9973;
    const wc = new THREE.Color(wall), light = wc.r + wc.g + wc.b > 1.9;
    // a jettied upper storey overhangs the street on taller houses
    const jet = floors > 1 ? 0.35 : 0;
    b.box(0, 0.25 + 1.5, 0, w, 3, d, wall, 'solid');
    if (floors > 1) {
      b.box(0, 0.25 + 3 + (H - 3) / 2, 0, w + jet * 2, H - 3, d + jet * 2, wall);
      for (let k = -Math.floor(w / 2); k <= Math.floor(w / 2); k += 1.5) b.box(k, 3.1, d / 2 + jet / 2, 0.18, 0.18, jet + 0.2, DARKWOOD); // joist ends
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * w / 2, 0.25 + 1.5, sz * d / 2, 0.3, 3, 0.3, DARKWOOD);
    if (light) {
      // half-timbering: braces in the corners of the gable walls, studs on long walls
      for (let f = 0; f < floors; f++) {
        const ww = f ? w + jet * 2 : w, dd = f ? d + jet * 2 : d, y0 = 0.25 + f * 3;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const zc = sz * (dd / 2 - 0.75);
          if (Math.abs(zc) < 1.3) continue;
          b.add(new THREE.BoxGeometry(0.06, 2.2, 0.16), DARKWOOD, sx * (ww / 2 + 0.03), y0 + 1.45, zc, -sz * 0.55, 0, 0);
        }
        // studs between the openings on the long walls
        for (let sx = -ww / 2 + 0.8; sx < ww / 2 - 0.5; sx += 1.15) {
          const nearWin = Math.abs(Math.abs(sx) - (w / 4 + 0.5)) < 0.85, nearDoor = f === 0 && Math.abs(sx) < 1.0;
          if (!nearWin && !nearDoor) b.box(sx, y0 + 1.45, dd / 2 + 0.035, 0.13, 2.1, 0.06, DARKWOOD);
          if (!nearWin) b.box(sx, y0 + 1.45, -dd / 2 - 0.035, 0.13, 2.1, 0.06, DARKWOOD);
        }
        for (const sz of [-1, 1]) b.box(0, y0 + 2.5, sz * (dd / 2 + 0.03), ww, 0.14, 0.08, DARKWOOD); // head rail
        for (const sx of [-1, 1]) b.box(sx * (ww / 2 + 0.03), y0 + 2.5, 0, 0.08, 0.14, dd, DARKWOOD);
      }
    }
    for (let f = 0; f <= floors; f++) {
      const yy = 0.25 + f * 3;
      b.box(0, yy, d / 2 + 0.02, w + 0.1, 0.22, 0.12, DARKWOOD);
      b.box(0, yy, -d / 2 - 0.02, w + 0.1, 0.22, 0.12, DARKWOOD);
      b.box(w / 2 + 0.02, yy, 0, 0.12, 0.22, d + 0.1, DARKWOOD);
      b.box(-w / 2 - 0.02, yy, 0, 0.12, 0.22, d + 0.1, DARKWOOD);
    }
    for (const sx of [-1, 1]) b.box(sx * 0.68, 1.35, d / 2 + 0.07, 0.16, 2.3, 0.14, DARKWOOD);
    b.box(0, 2.55, d / 2 + 0.08, 1.6, 0.2, 0.16, WOOD);
    for (let k = -1; k <= 1; k++) b.box(k * 0.4, 1.3, d / 2 + 0.05, 0.38, 2.1, 0.08, k ? 0x5e3e26 : 0x6a4630);
    for (const yy of [0.7, 1.9]) b.box(0, yy, d / 2 + 0.1, 1.15, 0.07, 0.03, 0x2a2a2c);
    b.add(new THREE.TorusGeometry(0.07, 0.015, 4, 8), 0x2a2a2c, 0.35, 1.3, d / 2 + 0.12);
    b.box(0, 0.12, d / 2 + 0.45, 1.6, 0.24, 0.7, STONE); // doorstep
    if (hash % 3 === 0) { // a little awning over the door
      b.add(new THREE.BoxGeometry(2.0, 0.08, 1.0), roof, 0, 2.85, d / 2 + 0.5, 0.35, 0, 0);
      for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.08, 0.08, 0.9), DARKWOOD, sx * 0.8, 2.6, d / 2 + 0.35, -0.7, 0, 0);
    }
    const shutter = [0x3a5a3a, 0x6a2a24, 0x2a4a6a, 0x5a4a2a][Math.floor(Math.abs(x * 7 + z * 13)) % 4];
    const pane = (lx: number, ly: number, lz: number, ry: number) => {
      b.push(lx, ly, lz, ry);
      b.box(0, 0, -0.02, 1.0, 1.0, 0.08, DARKWOOD);
      b.box(0, 0, 0.03, 0.8, 0.8, 0.04, 0xffd890, false, 0, true);
      b.box(0, 0, 0.07, 0.06, 0.8, 0.04, DARKWOOD);
      b.box(0, 0, 0.07, 0.8, 0.06, 0.04, DARKWOOD);
      b.box(0, -0.56, 0.08, 1.15, 0.1, 0.22, WOOD);
      if (hash % 2 === 0) {
        b.box(0, -0.7, 0.18, 1.0, 0.2, 0.26, DARKWOOD);
        for (let k = 0; k < 4; k++) b.add(new THREE.IcosahedronGeometry(0.1, 0), [0xc84040, 0xe8c040, 0xd070b0, 0x6a9a3a][(k + hash) % 4], -0.36 + k * 0.24, -0.55, 0.2);
      }
      for (const s of [-1, 1]) {
        b.box(s * 0.72, 0, 0.05, 0.42, 0.95, 0.05, shutter);
        b.box(s * 0.72, 0.2, 0.08, 0.36, 0.05, 0.02, DARKWOOD);
        b.box(s * 0.72, -0.2, 0.08, 0.36, 0.05, 0.02, DARKWOOD);
      }
      b.pop();
    };
    for (let f = 0; f < floors; f++) {
      const wy = 0.25 + f * 3 + 1.7;
      for (const wx of [-w / 4 - 0.5, w / 4 + 0.5]) if (Math.abs(wx) < w / 2 - 0.4) pane(wx, wy, d / 2, 0);
      pane(w / 2, wy, 0, Math.PI / 2);
      pane(-w / 2, wy, 0, -Math.PI / 2);
    }
    const ry = 0.25 + H;
    // ridge along X: prism len = w, width = d
    b.roof(0, ry - 0.1, 0, w + 1.0, d + 1.4, Math.min(w, d) * 0.5 + 0.6, roof);
    const rh = Math.min(w, d) * 0.5 + 0.6;
    b.box(0, ry - 0.1 + rh * 0.98, 0, w + 1.1, 0.22, 0.34, new THREE.Color(roof).multiplyScalar(0.7).getHex()); // ridge cap
    b.box(w / 2 - 1, ry + 1.8, -d / 4, 0.8, 2.4, 0.8, DSTONE);
    b.box(w / 2 - 1, ry + 3.05, -d / 4, 1.0, 0.16, 1.0, DSTONE);
    b.cyl(w / 2 - 1, ry + 3.3, -d / 4, 0.16, 0.18, 0.35, 0x8a5a3a, 6);
    b.pop();
    this.yard(x, z, rot, w, d, base, hash);
    b.footprint(x, z, Math.max(w, d) * 0.75 + 2);
    const front = new THREE.Vector3(x + (d / 2 + 1.5) * s, base, z + (d / 2 + 1.5) * c);
    if (door) {
      const home = door === 'home', kind = floors > 1 ? 'townhouse' : 'cottage';
      const dx = x + (d / 2 + 0.9) * s, dz = z + (d / 2 + 0.9) * c;
      this.doors.push({ id: home ? `${kind}_enter_${this.homeN++}` : `${door}_enter`, name: home ? (floors > 1 ? 'Townhouse' : 'House') : (INTERIOR_NAMES as Record<string, string>)[door], verb: 'Enter', x: dx, y: base, z: dz, out: rot });
    }
    return { base, top: base + H, front };
  }

  fence(x0: number, z0: number, x1: number, z1: number, color = WOOD) {
    const b = this.b;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 2.4));
    const rot = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const y = this.h(x, z);
      b.push(x, y, z, rot);
      b.box(0, 0.6, 0, 0.15, 1.2, 0.15, color);
      if (i < n) {
        const seg = len / n;
        b.box(0, 0.85, seg / 2, 0.08, 0.12, seg, color);
        b.box(0, 0.45, seg / 2, 0.08, 0.12, seg, color);
      }
      b.pop();
    }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    this.b.col.addBox(cx, cz, 0.3, len, rot, this.h(cx, cz) - 2, this.h(cx, cz) + 1.2);
  }

  barrel(x: number, z: number) {
    const y = this.h(x, z);
    const cluster = this.rng.chance(0.3);
    const rot = this.rng.range(0, 6);
    if (!cluster) { this.breakable('barrel', x, y, z, 1, rot); return; }
    if (this.b.model('barrels', x, y, z, 1.15, rot, 'circle')) return;
    this.b.push(x, y, z, 0);
    this.b.cyl(0, 0.55, 0, 0.4, 0.4, 1.1, WOOD, 8, true);
    this.b.cyl(0, 0.3, 0, 0.42, 0.42, 0.08, 0x555555, 8);
    this.b.cyl(0, 0.8, 0, 0.42, 0.42, 0.08, 0x555555, 8);
    this.b.pop();
  }

  /** smashable crates, barrels and pots (built by the game, not merged into the static world) */
  breakables: BreakSpec[] = [];
  breakable(kind: BreakKind, x: number, y: number, z: number, s = 1, rot = 0) {
    const w = this.b.toWorld(x, y, z);
    this.breakables.push({ kind, x: w.x, y: w.y, z: w.z, s, rot: rot + this.b.rot });
  }

  /** a little cluster of clay pots (world coordinates) */
  pots(x: number, z: number, n = 3) {
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, 6.28), r = i === 0 ? 0 : this.rng.range(0.55, 0.9);
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      this.breakables.push({ kind: 'pot', x: px, y: this.h(px, pz), z: pz, s: this.rng.range(0.8, 1.15), rot: this.rng.range(0, 6) });
    }
  }

  /** pots around settlements, ruins and camps */
  private scatterPots() {
    const spots: [number, number, number][] = [
      // Oakvale
      [8, 140, 3], [-14, 158, 2], [20, 168, 3], [-6, 128, 2],
      // Highcrest market and keep
      [-502, 150, 3], [-517, 156, 2], [-497, 141, 2], [-525, 128, 3],
      // Saltmere
      [392, 246, 3], [378, 258, 2],
      // Sunfall cloister
      [-163, 474, 3], [-178, 488, 2], [-160, 490, 2],
      // camps and lairs
      [-296, 484, 3], [-304, 476, 2], [-514, -324, 2], [-526, -336, 3], [536, 16, 2], [-36, -466, 2],
    ];
    for (const [x, z, n] of spots) this.pots(x, z, n);
  }

  crate(x: number, z: number, s = 1, rot = 0) {
    const y = this.h(x, z);
    this.breakable('crate', x, y, z, s, rot);
  }

  campfire(x: number, z: number, lightIntensity = 3) {
    const y = this.h(x, z);
    const b = this.b;
    if (b.model('campfire', x, y, z, 0.5, 0)) {
      this.b.col.addCircle(x, z, 0.8, y - 1, y + 0.5);
      this.flame(x, y + 0.15, z, 1);
      this.lights.push({ x, y: y + 1.2, z, color: 0xff8030, intensity: lightIntensity, dist: 16, flicker: true, night: false });
      return;
    }
    b.push(x, y, z, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.rock(Math.cos(a) * 0.8, 0.1, Math.sin(a) * 0.8, 0.22, 0x5a5a5a, false);
    }
    for (let i = 0; i < 3; i++) b.add(boxGeo(0.12, 0.12, 1.2), DARKWOOD, 0, 0.12, 0, 0, i * 1.05, 0.2);
    b.pop();
    this.b.col.addCircle(x, z, 0.8, y - 1, y + 0.5);
    this.flame(x, y + 0.1, z, 1);
    this.lights.push({ x, y: y + 1.2, z, color: 0xff8030, intensity: lightIntensity, dist: 16, flicker: true, night: false });
  }

  flame(x: number, y: number, z: number, s: number) {
    const f1 = mesh(coneGeo(0.35 * s, 1.0 * s, 5), mat(0xff7020, { emissive: 0xff5010 }), x, y + 0.45 * s, z, false);
    const f2 = mesh(coneGeo(0.2 * s, 0.7 * s, 5), mat(0xffd040, { emissive: 0xffc020 }), x, y + 0.35 * s, z, false);
    f1.userData.base = s; f2.userData.base = s * 0.8;
    this.group.add(f1, f2);
    this.flames.push(f1, f2);
  }

  lamp(x: number, z: number) {
    const y = this.h(x, z), b = this.b, IRON = 0x2a2a2e;
    b.push(x, y, z, 0);
    b.cyl(0, 0.2, 0, 0.2, 0.26, 0.4, DSTONE, 6); // plinth
    b.cyl(0, 0.48, 0, 0.11, 0.13, 0.16, IRON, 6);
    b.cyl(0, 1.75, 0, 0.055, 0.075, 2.5, IRON, 6); // the iron post
    b.add(new THREE.SphereGeometry(0.09, 6, 4), IRON, 0, 3.05, 0);
    b.box(0.32, 2.95, 0, 0.66, 0.06, 0.06, IRON); // arm, with a brace and a curl
    b.add(new THREE.BoxGeometry(0.05, 0.5, 0.05), IRON, 0.18, 2.75, 0, 0, 0, 0.85);
    b.add(new THREE.TorusGeometry(0.08, 0.018, 4, 8, Math.PI * 1.5), IRON, 0.05, 3.06, 0);
    // the lantern: cap, glass, cage bars and a drip plate
    b.box(0.62, 2.9, 0, 0.03, 0.12, 0.03, IRON);
    b.cone(0.62, 2.78, 0, 0.2, 0.16, IRON, 4);
    b.box(0.62, 2.53, 0, 0.24, 0.34, 0.24, 0xffd070, false, 0, true);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.62 + dx * 0.13, 2.53, dz * 0.13, 0.035, 0.38, 0.035, IRON);
    b.box(0.62, 2.33, 0, 0.3, 0.05, 0.3, IRON);
    b.pop();
    this.b.col.addCircle(x, z, 0.25, y, y + 3);
    this.lights.push({ x: x + 0.62, y: y + 2.5, z, color: 0xffa050, intensity: 1.3, dist: 13, flicker: true, night: true });
  }

  /** a straw practice dummy on a post, with a painted target */
  dummy(x: number, z: number, rot: number) {
    const y = this.h(x, z), b = this.b, ROPE = 0x6a5a3a;
    b.push(x, y, z, rot);
    b.box(0, 0.05, 0, 0.9, 0.1, 0.14, DARKWOOD); b.box(0, 0.05, 0, 0.14, 0.1, 0.9, DARKWOOD);
    b.cyl(0, 1.0, 0, 0.065, 0.08, 2.0, DARKWOOD, 6, true);
    b.cyl(0, 1.38, 0, 0.27, 0.22, 0.95, THATCH, 8);
    for (const yy of [1.02, 1.38, 1.74]) b.cyl(0, yy, 0, 0.275, 0.275, 0.05, ROPE, 8);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.add(new THREE.ConeGeometry(0.05, 0.22, 3), THATCH, Math.sin(a) * 0.22, 0.86, Math.cos(a) * 0.22, Math.PI, 0, 0); }
    b.add(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 6), DARKWOOD, 0, 1.62, 0, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) b.add(new THREE.ConeGeometry(0.1, 0.28, 5), THATCH, sx * 0.78, 1.62, 0, 0, 0, sx * Math.PI / 2);
    b.add(new THREE.SphereGeometry(0.2, 7, 5), 0xcab894, 0, 2.03, 0);
    b.cyl(0, 2.23, 0, 0.035, 0.07, 0.12, ROPE, 5);
    b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 10), 0xa03020, 0, 1.4, 0.255, Math.PI / 2, 0, 0);
    b.add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10), 0xe8dcc0, 0, 1.4, 0.265, Math.PI / 2, 0, 0);
    b.add(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 8), 0xa03020, 0, 1.4, 0.275, Math.PI / 2, 0, 0);
    b.pop();
  }

  /** the Sleeping Boar: a porch over the door, a swinging boar sign, a stable lean-to and a second chimney */
  private innDressing(x: number, z: number, rot: number, base: number) {
    const b = this.b, w = 13, d = 9;
    b.push(x, base, z, rot);
    // porch: posts, a shingled roof, a rail
    for (const sx of [-3, -1, 1, 3]) b.box(sx, 1.45, d / 2 + 2.2, 0.22, 2.9, 0.22, DARKWOOD, sx === -3 || sx === 3 ? 'solid' : false);
    b.add(new THREE.BoxGeometry(7, 0.12, 2.8), ROOF_RED, 0, 3.05, d / 2 + 1.25, 0.28, 0, 0);
    b.box(0, 2.85, d / 2 + 2.25, 7, 0.18, 0.18, DARKWOOD);
    for (const sx of [-1, 1]) b.box(sx * 2.0, 0.85, d / 2 + 2.2, 1.8, 0.1, 0.1, WOOD);
    b.box(0, 0.06, d / 2 + 1.2, 7.2, 0.12, 2.6, 0x6a5a48);
    // the boar sign on a bracket off the corner
    b.box(w / 2 + 0.9, 4.2, d / 2 + 0.2, 1.9, 0.12, 0.12, DARKWOOD);
    b.add(new THREE.BoxGeometry(0.08, 1.0, 0.08), DARKWOOD, w / 2 + 0.45, 3.85, d / 2 + 0.2, 0, 0, -0.75);
    for (const sx of [0.4, 1.3]) b.box(w / 2 + sx + 0.2, 3.95, d / 2 + 0.2, 0.03, 0.45, 0.03, 0x2a2a2c);
    b.box(w / 2 + 1.05, 3.3, d / 2 + 0.2, 1.4, 0.95, 0.08, 0x6a4628);
    b.box(w / 2 + 1.05, 3.3, d / 2 + 0.2, 1.25, 0.8, 0.1, 0x8a2a20);
    // a boar in profile, painted dark on the board
    b.add(new THREE.SphereGeometry(0.28, 7, 5), 0x2a1a12, w / 2 + 1.0, 3.3, d / 2 + 0.27, 0, 0, 0, false, [1.4, 0.8, 0.2]);
    b.add(new THREE.SphereGeometry(0.15, 6, 4), 0x2a1a12, w / 2 + 0.55, 3.27, d / 2 + 0.27, 0, 0, 0, false, [1.2, 0.9, 0.2]);
    for (const lx of [0.85, 1.2]) b.box(w / 2 + lx, 3.0, d / 2 + 0.27, 0.06, 0.2, 0.02, 0x2a1a12);
    b.box(w / 2 + 0.42, 3.2, d / 2 + 0.28, 0.12, 0.03, 0.02, 0xe8dcc0);
    // second chimney at the other gable
    b.box(-w / 2 + 1, 6.25 + 3.4, d / 4, 0.9, 3.0, 0.9, DSTONE);
    b.box(-w / 2 + 1, 6.25 + 5.0, d / 4, 1.1, 0.16, 1.1, DSTONE);
    // stable lean-to on the gable end, with hay and a trough
    const sx0 = w / 2 + 2.3;
    for (const zz of [-3.5, 0, 3.5]) b.box(sx0 + 1.8, 1.3, zz, 0.25, 2.6, 0.25, DARKWOOD, 'solid');
    b.add(new THREE.BoxGeometry(4.6, 0.12, 8.2), 0x7a6a44, sx0, 2.9, 0, 0, 0, -0.3);
    b.box(sx0, 0.06, 0, 4.2, 0.12, 7.6, 0x6a5a3a);
    for (let k = 0; k < 3; k++) b.box(sx0 - 0.6, 0.4 + k * 0.5, -2.2 + k * 0.3, 1.2, 0.5, 1.0, 0xc8a850);
    b.box(sx0 + 1.2, 0.35, 1.8, 0.6, 0.5, 2.0, WOOD); b.box(sx0 + 1.2, 0.58, 1.8, 0.45, 0.06, 1.8, 0x3a5a6a);
    b.pop();
  }

  /** shade trees and flower beds in the open ground of every town */
  private townGreenery() {
    const b = this.b, rng = new RNG(777);
    const free = (x: number, z: number, r: number) => {
      const p = { x, y: this.h(x, z), z };
      return !this.col.resolve(p, r, 2.5) && this.terrain.roadDistanceAt(x, z) > r + 2.5 && this.terrain.slopeAt(x, z) < 0.35;
    };
    for (const town of POIS.filter((p) => p.kind === 'village' && p.flatten > 40)) {
      const snowy = this.terrain.biomeAt(town.x, town.z).snow > 0.5;
      let trees = 0, beds = 0;
      for (let tries = 0; tries < 160 && (trees < 9 || beds < 7); tries++) {
        const a = rng.range(0, Math.PI * 2), rr = rng.range(12, town.flatten * 0.85);
        const x = town.x + Math.cos(a) * rr, z = town.z + Math.sin(a) * rr, y = this.h(x, z);
        if (trees < 9 && free(x, z, 2.6)) {
          trees++;
          const k = rng.range(0.85, 1.25);
          b.push(x, y, z, rng.range(0, 6));
          if (snowy) {
            b.cyl(0, 0.6 * k, 0, 0.14 * k, 0.2 * k, 1.2 * k, 0x4a3424, 6);
            for (let t = 0; t < 4; t++) { const ty = (1.2 + t * 0.95) * k, tr = (1.7 - t * 0.38) * k; b.cone(0, ty, 0, tr, 1.6 * k, t % 2 ? 0x2a4a34 : 0x335a3c, 7); b.cone(0, ty + 0.35 * k, 0, tr * 0.7, 0.9 * k, 0xe8eef4, 7); }
          } else {
            b.cyl(0, 1.3 * k, 0, 0.18 * k, 0.28 * k, 2.6 * k, 0x5a4230, 6);
            for (const [dx, dz, ang] of [[0.35, 0, 0.5], [-0.3, 0.2, -0.6], [0, -0.3, 0.3]]) b.add(new THREE.CylinderGeometry(0.05 * k, 0.09 * k, 1.2 * k, 5), 0x5a4230, dx * k, 2.6 * k, dz * k, ang * 0.6, 0, ang);
            const leaf = [0x4a6a2e, 0x56763a, 0x3e5e28, 0x6a7a34];
            for (let q = 0; q < 6; q++) { const qa = q * 1.1, qr = q ? 0.9 * k : 0; b.add(new THREE.IcosahedronGeometry((q ? 1.0 : 1.4) * k * rng.range(0.85, 1.15), 0), leaf[(q + trees) % 4], Math.cos(qa) * qr, (3.4 + (q % 3) * 0.35) * k + (q ? 0 : 0.5 * k), Math.sin(qa) * qr); }
          }
          b.pop();
          this.col.addCircle(x, z, 0.3 * k, y, y + 3);
          continue;
        }
        if (!snowy && beds < 7 && free(x, z, 1.4)) {
          beds++;
          b.push(x, y, z, rng.range(0, 6));
          b.cyl(0, 0.06, 0, 1.05, 1.1, 0.14, 0x4a3828, 10);
          for (let q = 0; q < 12; q++) { const qa = (q / 12) * Math.PI * 2; b.add(new THREE.IcosahedronGeometry(0.16, 0), q % 2 ? 0x8a8a84 : 0x9a9890, Math.cos(qa) * 1.12, 0.1, Math.sin(qa) * 1.12); }
          const pal = [[0xc84040, 0xe8c040], [0xd070b0, 0xf0f0f0], [0x6a7ad0, 0xe8c040], [0xe88040, 0xc84040]][beds % 4];
          for (let q = 0; q < 14; q++) {
            const qa = rng.range(0, Math.PI * 2), qr = rng.range(0, 0.8);
            b.add(new THREE.IcosahedronGeometry(0.12, 0), 0x4a7a2e, Math.cos(qa) * qr, 0.22, Math.sin(qa) * qr);
            b.add(new THREE.IcosahedronGeometry(0.08, 0), pal[q % 2], Math.cos(qa) * qr, 0.36, Math.sin(qa) * qr);
          }
          b.pop();
        }
      }
    }
  }

  /** dress the ground round a house: firewood, barrels, a bench by the door, a kitchen garden */
  private yard(x: number, z: number, rot: number, w: number, d: number, base: number, hash: number) {
    const b = this.b, c = Math.cos(rot), s = Math.sin(rot);
    const at = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
    const clear = (lx: number, lz: number, r: number) => { const p = at(lx, lz); return this.terrain.roadDistanceAt(p.x, p.z) > r + 1.2 && Math.abs(this.h(p.x, p.z) - base) < 1.2; };
    const side = hash % 2 ? 1 : -1;
    // a log pile under a lean-to against the gable wall
    if (hash % 4 !== 3 && clear(side * (w / 2 + 0.7), -d / 4, 1.2)) {
      const p = at(side * (w / 2 + 0.6), -d / 4), y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, rot);
      for (let row = 0; row < 3; row++) for (let k = 0; k < 5 - row; k++)
        b.add(new THREE.CylinderGeometry(0.13, 0.13, 1.6, 6), [0x8a6a44, 0x7a5a38, 0x9a7a50][(k + row) % 3], 0, 0.14 + row * 0.24, -0.55 + (k + row * 0.5) * 0.27, 0, 0, Math.PI / 2);
      for (const zz of [-0.95, 0.95]) b.box(side * 0.45, 0.8, zz, 0.1, 1.6, 0.1, DARKWOOD);
      b.add(new THREE.BoxGeometry(1.3, 0.07, 2.3), 0x6a5a48, side * 0.05, 1.55, 0, 0, 0, side * 0.35);
      b.pop();
      b.col.addBox(p.x, p.z, 1.0, 2.2, rot, y, y + 1.6);
    }
    // barrels and a sack by the front corner
    if (hash % 5 < 3 && clear(-side * (w / 2 - 0.4), d / 2 + 0.9, 0.8)) {
      const p = at(-side * (w / 2 - 0.4), d / 2 + 0.9), y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, rot + hash);
      b.cyl(0, 0.45, 0, 0.32, 0.3, 0.9, WOOD, 8, true);
      for (const yy of [0.2, 0.7]) b.cyl(0, yy, 0, 0.335, 0.335, 0.06, 0x3a3a3c, 8);
      b.cyl(0.62, 0.35, 0.1, 0.26, 0.24, 0.7, 0x8a6a44, 8, true);
      b.add(new THREE.SphereGeometry(0.24, 6, 4), 0xb8a478, -0.5, 0.2, 0.3, 0, 0, 0, false, [1, 0.8, 1]);
      b.pop();
    }
    // a bench beside the door
    if (hash % 3 !== 1 && clear(1.7, d / 2 + 0.6, 0.6)) {
      const p = at(1.75, d / 2 + 0.55), y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, rot);
      b.box(0, 0.45, 0, 1.4, 0.08, 0.38, WOOD, 'solid');
      for (const sx of [-0.55, 0.55]) b.box(sx, 0.22, 0, 0.1, 0.44, 0.32, DARKWOOD);
      b.pop();
    }
    // a fenced kitchen garden behind
    if (hash % 2 === 1 && this.terrain.biomeAt(x, z).snow < 0.5 && clear(0, -(d / 2 + 2.4), 2.5)) {
      const gw = Math.max(3, w - 1.5), gd = 3, p = at(0, -(d / 2 + 2.3)), y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, rot);
      for (let k = 0; k < 3; k++) {
        const rz = -gd / 2 + 0.6 + k * 0.9;
        b.box(0, 0.08, rz, gw - 0.5, 0.16, 0.5, 0x4a3a28);
        for (let q = 0; q < Math.floor(gw / 0.6) - 1; q++) b.add(new THREE.IcosahedronGeometry(0.16 + ((q + k) % 3) * 0.03, 0), [0x5a8a32, 0x6a9a3a, 0x7aa048][(q + k) % 3], -gw / 2 + 0.6 + q * 0.6, 0.26, rz);
      }
      for (const [fx, fz, fw, fd] of [[0, -gd / 2, gw, 0.06], [-gw / 2, 0, 0.06, gd], [gw / 2, 0, 0.06, gd]] as [number, number, number, number][]) {
        b.box(fx, 0.55, fz, fw, 0.06, fd, WOOD); b.box(fx, 0.3, fz, fw, 0.06, fd, WOOD);
      }
      for (const [fx, fz] of [[-gw / 2, -gd / 2], [gw / 2, -gd / 2], [-gw / 2, gd / 2], [gw / 2, gd / 2], [0, -gd / 2]]) b.box(fx, 0.38, fz, 0.1, 0.76, 0.1, DARKWOOD);
      b.pop();
      b.col.addBox(p.x, p.z, gw, gd, rot, y, y + 0.8);
    }
  }

  tent(x: number, z: number, rot: number, color = 0x8a6a4a) {
    const y = this.h(x, z);
    const b = this.b;
    if (color === 0x8a6a4a && b.model('tent', x, y, z, 2.6, rot, 'solid', { colorRed: 0x9a7a52, wood: 0x5a4030 })) return;
    b.push(x, y, z, rot);
    // canvas pitched over a ridge pole, guyed out with ropes and pegs
    const L = 3.6, half = 1.5, H = 2.1, slope = Math.atan2(H, half), panel = Math.hypot(H, half);
    for (const sx of [-1, 1]) {
      b.add(new THREE.BoxGeometry(0.05, panel, L), color, sx * half / 2, H / 2, 0, 0, 0, sx * (Math.PI / 2 - slope));
      b.add(new THREE.BoxGeometry(0.06, panel * 0.98, 0.08), new THREE.Color(color).multiplyScalar(0.75).getHex(), sx * half / 2, H / 2, L / 2 - 0.05, 0, 0, sx * (Math.PI / 2 - slope)); // hem
    }
    b.add(new THREE.CylinderGeometry(0.05, 0.05, L + 0.5, 5), DARKWOOD, 0, H + 0.02, 0, Math.PI / 2, 0, 0);
    for (const zz of [-L / 2 - 0.05, L / 2 + 0.05]) b.box(0, H / 2, zz, 0.08, H, 0.08, DARKWOOD);
    // the back closed, the front pinned open on a dark interior
    b.add(new THREE.ConeGeometry(half, H, 3), color, 0, H / 2, -L / 2 + 0.02, 0, Math.PI, 0, false, [1, 1, 0.02]);
    b.add(new THREE.ConeGeometry(half * 0.8, H * 0.85, 3), 0x1a1410, 0, H * 0.42, L / 2 - 0.1, 0, Math.PI, 0, false, [1, 1, 0.02]);
    for (const sx of [-1, 1]) b.add(new THREE.BoxGeometry(0.5, 1.4, 0.04), color, sx * 0.55, 0.7, L / 2 + 0.15, 0, sx * 0.6, sx * 0.4);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.add(new THREE.BoxGeometry(0.02, 1.9, 0.02), 0xb8a888, px * (half + 0.5), 0.75, pz * (L / 2 + 0.3), pz * 0.55, 0, -px * 0.9);
      b.box(px * (half + 1.15), 0.1, pz * (L / 2 + 0.75), 0.06, 0.25, 0.06, DARKWOOD);
    }
    b.box(0, 0.03, 0.4, 2.0, 0.06, 2.6, 0x6a5a3a);
    b.pop();
    this.b.col.addBox(x, z, 3.6, 3.2, rot, y - 1, y + 2.2);
  }

  palisade(cx: number, cz: number, r: number, gaps: number[], gapHalf = 0.09, height = 3.6) {
    const n = Math.round((Math.PI * 2 * r) / 0.9);
    const b = this.b;
    let segStart: number | null = null;
    const isGap = (a: number) => gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < gapHalf);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const gap = isGap(a);
      if (!gap && i < n) {
        const y = this.h(x, z);
        const hh = height + ((i * 7) % 5) * 0.12;
        b.add(new THREE.CylinderGeometry(0.22, 0.26, hh + 1.5, 5), 0x6a4a2e, x, y + hh / 2 - 0.75, z);
        b.add(new THREE.ConeGeometry(0.22, 0.5, 5), 0x6a4a2e, x, y + hh + 0.25, z);
        if (segStart === null) segStart = a;
      }
      if ((gap || i === n) && segStart !== null) {
        // collision boxes along arc in ~4m chunks
        const a0 = segStart, a1 = a;
        const steps = Math.max(1, Math.ceil(((a1 - a0) * r) / 4));
        for (let k = 0; k < steps; k++) {
          const t0 = a0 + ((a1 - a0) * k) / steps, t1 = a0 + ((a1 - a0) * (k + 1)) / steps;
          const x0 = cx + Math.cos(t0) * r, z0 = cz + Math.sin(t0) * r;
          const x1 = cx + Math.cos(t1) * r, z1 = cz + Math.sin(t1) * r;
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          const len = Math.hypot(x1 - x0, z1 - z0) + 0.3;
          const my = this.h(mx, mz);
          this.b.col.addBox(mx, mz, 0.6, len, Math.atan2(x1 - x0, z1 - z0), my - 3, my + height + 0.5);
        }
        segStart = null;
      }
      if (gap && i < n) {
        // gate posts at gap edges
        const prevGap = isGap(((i - 1) / n) * Math.PI * 2), nextGap = isGap(((i + 1) / n) * Math.PI * 2);
        if (!prevGap || !nextGap) {
          const y = this.h(x, z);
          b.add(new THREE.BoxGeometry(0.6, height + 2.5, 0.6), DARKWOOD, x, y + (height + 2.5) / 2 - 0.5, z);
          b.add(new THREE.BoxGeometry(0.4, 0.4, 0.4), 0xd0b050, x, y + height + 2.2, z, 0, 0.7, 0, true);
        }
      }
    }
  }

  // ------------------------------------------------------------------- POIs
  private village() {
    const VX = 0, VZ = 150;
    const vy = this.h(VX, VZ);
    const b = this.b;
    const polar = (ang: number, r: number) => ({ x: VX + Math.cos(ang) * r, z: VZ + Math.sin(ang) * r });
    const face = (x: number, z: number) => Math.atan2(VX - x, VZ - z);
    const deg = Math.PI / 180;

    // well in the square
    b.push(VX, vy, VZ, 0);
    b.cyl(0, 0.5, 0, 1.3, 1.4, 1.0, STONE, 10, true);
    b.cyl(0, 1.02, 0, 1.0, 1.0, 0.06, 0x2a4a6a, 10);
    b.box(-1.2, 1.8, 0, 0.18, 2.6, 0.18, DARKWOOD);
    b.box(1.2, 1.8, 0, 0.18, 2.6, 0.18, DARKWOOD);
    b.roof(0, 3.0, 0, 3.0, 2.2, 1.0, ROOF_RED);
    b.pop();

    // buildings: [name, angleDeg, radius, w, d, roof, floors]
    const inn = polar(22 * deg, 30);
    const innR = face(inn.x, inn.z);
    const innInfo = this.cottage(inn.x, inn.z, innR, 13, 9, ROOF_RED, PLASTER, 2, 'boar');
    this.sign(innInfo.front.x, innInfo.front.z, innR, 0xa03020);
    this.innDressing(inn.x, inn.z, innR, innInfo.base);
    this.spots.rolf = { x: innInfo.front.x + Math.cos(innR) * 3, z: innInfo.front.z - Math.sin(innR) * 3, rot: innR };
    // inn tables
    for (const off of [-4.5, 4.5]) {
      const tx = innInfo.front.x + Math.cos(innR) * off + Math.sin(innR) * 2.5;
      const tz = innInfo.front.z - Math.sin(innR) * off + Math.cos(innR) * 2.5;
      const ty = this.h(tx, tz);
      b.push(tx, ty, tz, innR);
      b.box(0, 0.75, 0, 1.8, 0.1, 1.0, WOOD, 'solid');
      b.box(0, 0.37, 0, 0.2, 0.74, 0.2, DARKWOOD);
      b.box(0, 0.45, 0.9, 1.8, 0.08, 0.35, WOOD);
      b.box(0, 0.45, -0.9, 1.8, 0.08, 0.35, WOOD);
      b.pop();
    }

    const smith = polar(112 * deg, 31);
    const smR = face(smith.x, smith.z);
    this.forge(smith.x, smith.z, smR);

    const alch = polar(165 * deg, 30);
    const alR = face(alch.x, alch.z);
    const alInfo = this.cottage(alch.x, alch.z, alR, 7, 6, ROOF_GREEN, 0xd8d0b0, 1, 'apothecary');
    this.sign(alInfo.front.x, alInfo.front.z, alR, 0x3a8a4a);
    this.spots.ilsa = { x: alInfo.front.x + Math.sin(alR) * 1.5, z: alInfo.front.z + Math.cos(alR) * 1.5, rot: alR };
    // herb garden
    for (let i = 0; i < 6; i++) {
      const gx = alch.x + Math.cos(alR + Math.PI / 2) * (5 + (i % 3) * 0.9), gz = alch.z - Math.sin(alR + Math.PI / 2) * (5 + (i % 3) * 0.9) + Math.floor(i / 3) * 1.1;
      const gy = this.h(gx, gz);
      b.add(new THREE.IcosahedronGeometry(0.35, 0), [0x6a9a3a, 0x8a5aa0, 0xd0c040][i % 3], gx, gy + 0.3, gz);
    }

    const elder = polar(238 * deg, 33);
    const elR = face(elder.x, elder.z);
    const elInfo = this.cottage(elder.x, elder.z, elR, 14, 8, ROOF_BLUE, PLASTER, 1, 'elder');
    this.spots.maren = { x: elInfo.front.x + Math.sin(elR) * 1.5, z: elInfo.front.z + Math.cos(elR) * 1.5, rot: elR };
    {
      // the elder's hall gets a covered porch with turned posts and a bell on the gable
      b.push(elder.x, elInfo.base, elder.z, elR);
      for (const sx of [-4.5, -1.6, 1.6, 4.5]) { b.cyl(sx, 1.45, 6.1, 0.14, 0.17, 2.9, DARKWOOD, 8, true); b.box(sx, 0.12, 6.1, 0.45, 0.24, 0.45, STONE); b.box(sx, 2.85, 6.1, 0.4, 0.15, 0.4, DARKWOOD); }
      b.add(new THREE.BoxGeometry(10.2, 0.14, 2.6), ROOF_BLUE, 0, 3.15, 5.0, 0.25, 0, 0);
      b.box(0, 2.98, 6.15, 10, 0.2, 0.2, DARKWOOD);
      b.box(0, 0.1, 5.0, 10.4, 0.2, 2.6, STONE);
      for (const sz of [-0.4, 0.4]) b.box(-6.6, 8.4, sz, 0.16, 1.4, 0.16, DARKWOOD);
      b.box(-6.6, 9.2, 0, 1.0, 0.14, 1.2, ROOF_BLUE);
      b.add(new THREE.CylinderGeometry(0.12, 0.3, 0.45, 8), 0xb08a40, -6.6, 8.6, 0);
      b.pop();
    }
    // banners
    for (const off of [-3, 3]) {
      const bx = elInfo.front.x + Math.cos(elR) * off, bz = elInfo.front.z - Math.sin(elR) * off;
      const by = this.h(bx, bz);
      b.push(bx, by, bz, elR);
      b.box(0, 2.2, 0, 0.12, 4.4, 0.12, DARKWOOD);
      b.box(0, 3.3, 0.08, 0.8, 1.6, 0.04, 0x2a4a8a);
      b.box(0, 3.4, 0.11, 0.3, 0.3, 0.02, 0xd0b050);
      b.pop();
    }

    const barracks = polar(-51 * deg, 32);
    const baR = face(barracks.x, barracks.z);
    const baInfo = this.cottage(barracks.x, barracks.z, baR, 10, 7, DSTONE, 0xb8b0a0, 1, null);
    this.spots.holt = { x: baInfo.front.x + Math.sin(baR) * 2, z: baInfo.front.z + Math.cos(baR) * 2, rot: baR };
    // training dummies
    for (let i = 0; i < 2; i++) {
      const dx = baInfo.front.x + Math.cos(baR) * (5 + i * 2.5) + Math.sin(baR) * 3;
      const dz = baInfo.front.z - Math.sin(baR) * (5 + i * 2.5) + Math.cos(baR) * 3;
      this.dummy(dx, dz, baR);
    }

    // residential houses
    const homes: [number, number, number, number, number][] = [
      [48, 34, 8, 6, ROOF_RED], [72, 52, 7, 6, THATCH], [130, 52, 8, 6, THATCH], [195, 52, 7, 6, ROOF_RED],
      [262, 55, 8, 6, THATCH], [215, 34, 7, 5, THATCH], [-20, 55, 8, 6, ROOF_RED], [8, 55, 7, 6, THATCH],
      [-75, 50, 7, 6, ROOF_BLUE], [150, 50, 7, 5, THATCH],
    ];
    const homeFronts: THREE.Vector3[] = [];
    for (const [a, r, w, d, roof] of homes) {
      const p = polar(a * deg, r);
      if (this.terrain.roadDistanceAt(p.x, p.z) < 8) continue;
      const info = this.cottage(p.x, p.z, face(p.x, p.z), w, d, roof);
      homeFronts.push(info.front);
    }
    // market stalls
    const stalls = [[60, 13], [95, 14], [-30, 13]];
    const stallColors = [0xa03030, 0x3060a0, 0xd0a030];
    stalls.forEach(([a, r], i) => {
      const p = polar(a * deg, r);
      const y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, face(p.x, p.z));
      b.box(0, 0.5, 0, 2.6, 1.0, 1.2, WOOD, 'solid');
      for (const sx of [-1.2, 1.2]) b.box(sx, 1.4, -0.5, 0.12, 2.8, 0.12, DARKWOOD);
      for (const sx of [-1.2, 1.2]) b.box(sx, 1.2, 0.5, 0.12, 2.4, 0.12, DARKWOOD);
      b.box(0, 2.65, 0, 2.9, 0.08, 1.6, stallColors[i], false, 0);
      for (let k = 0; k < 4; k++) b.add(new THREE.IcosahedronGeometry(0.15, 0), [0xd04020, 0xe0c040, 0x60a040, 0xa06030][k], -0.9 + k * 0.6, 1.1, 0.1);
      b.pop();
    });
    this.spots.merchant = { ...polar(95 * deg, 11.5), rot: 0 };
    this.spots.merchant.rot = face(this.spots.merchant.x, this.spots.merchant.z) + Math.PI;

    // lamps along the roads
    for (const a of [0, 45, 100, 150, 200, 255, 300]) { const p = polar(a * deg, 18); this.lamp(p.x, p.z); }
    for (const a of [80, 260, 330, 190]) { const p = polar(a * deg, 46); if (this.terrain.roadDistanceAt(p.x, p.z) > 3) this.lamp(p.x, p.z); }
    // props
    for (let i = 0; i < 14; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(20, 58);
      const p = polar(a, r);
      if (this.terrain.roadDistanceAt(p.x, p.z) < 4 || this.blocked(p.x, p.z)) continue;
      if (i % 2) this.barrel(p.x, p.z); else this.crate(p.x, p.z, this.rng.range(0.8, 1.1), this.rng.range(0, 3));
    }

    // palisade with road gaps
    const gaps: number[] = [];
    for (const road of ROADS) {
      for (let k = 0; k < road.length - 1; k++) {
        const [x0, z0] = road[k], [x1, z1] = road[k + 1];
        const d0 = Math.hypot(x0 - VX, z0 - VZ), d1 = Math.hypot(x1 - VX, z1 - VZ);
        const R = 70;
        if ((d0 - R) * (d1 - R) < 0) {
          const t = (R - d0) / (d1 - d0);
          gaps.push(Math.atan2(z0 + (z1 - z0) * t - VZ, x0 + (x1 - x0) * t - VX));
        }
      }
    }
    this.palisade(VX, VZ, 70, gaps, 0.075);
    // gate guards
    gaps.forEach((g, i) => {
      const p = polar(g + 0.1, 66);
      this.spots[`guard${i}`] = { x: p.x, z: p.z, rot: face(p.x, p.z) + Math.PI };
    });
    // wander points for villagers
    for (let i = 0; i < 24; i++) {
      const p = polar(this.rng.range(0, Math.PI * 2), this.rng.range(6, 55));
      if (!this.blocked(p.x, p.z)) this.villagePoints.push(new THREE.Vector3(p.x, 0, p.z));
    }
    homeFronts.forEach((f) => this.villagePoints.push(f.clone()));
    this.spots.villageCenter = { x: VX, z: VZ, rot: 0 };
  }

  sign(x: number, z: number, rot: number, color: number) {
    const sx = x + Math.cos(rot) * 2.2, sz = z - Math.sin(rot) * 2.2;
    const y = this.h(sx, sz);
    this.b.push(sx, y, sz, rot);
    this.b.box(0, 1.4, 0, 0.14, 2.8, 0.14, DARKWOOD);
    this.b.box(0.55, 2.6, 0, 1.0, 0.1, 0.1, DARKWOOD);
    this.b.box(0.6, 2.2, 0, 0.8, 0.6, 0.06, color);
    this.b.pop();
  }

  forge(x: number, z: number, rot: number) {
    const b = this.b;
    const y = this.h(x, z) + 0.15;
    b.push(x, y, z, rot);
    b.box(0, 0.05, 0, 10, 0.3, 8, DSTONE, 'walk');
    for (const sx of [-4.6, 4.6]) for (const sz of [-3.6, 3.6]) b.box(sx, 1.8, sz, 0.35, 3.6, 0.35, DARKWOOD, 'solid');
    b.roof(0, 3.6, 0, 11, 9, 2.2, DSTONE);
    // back wall
    b.box(0, 1.8, -3.8, 9.2, 3.6, 0.3, STONE, 'solid');
    // forge
    b.box(-2.6, 0.9, -2.6, 2.4, 1.6, 2.0, STONE, 'solid');
    b.box(-2.6, 1.72, -2.4, 1.6, 0.06, 1.2, 0xff6020, false, 0, true);
    b.box(-2.6, 3.8, -3.0, 1.0, 4.4, 1.0, STONE);
    // anvil
    b.box(1, 0.45, 0, 0.5, 0.7, 0.5, DSTONE, 'solid');
    b.box(1, 0.9, 0, 1.0, 0.25, 0.4, 0x404048);
    // weapon rack
    b.box(3.6, 1.2, -3.4, 1.8, 0.1, 0.3, WOOD);
    for (let i = 0; i < 4; i++) b.box(3.0 + i * 0.4, 1.2, -3.3, 0.06, 1.6, 0.04, 0xb0b4b8);
    // the chimney climbs through the roof
    b.box(-2.6, 6.6, -3.0, 1.2, 1.6, 1.2, STONE); b.box(-2.6, 7.45, -3.0, 1.45, 0.18, 1.45, DSTONE);
    // a hood over the hearth
    b.add(new THREE.CylinderGeometry(0.55, 1.4, 1.0, 4), DSTONE, -2.6, 2.3, -2.6, 0, Math.PI / 4, 0);
    // bellows beside it
    b.add(new THREE.BoxGeometry(0.9, 0.22, 1.3), 0x5a3a24, -0.9, 0.85, -2.6, 0, 0, 0.12);
    b.add(new THREE.BoxGeometry(0.85, 0.08, 1.2), WOOD, -0.9, 1.0, -2.6, 0, 0, 0.3);
    b.add(new THREE.CylinderGeometry(0.06, 0.1, 0.9, 6), 0x2a2a2c, -1.45, 0.85, -2.6, 0, 0, Math.PI / 2);
    for (const zz of [-3.1, -2.1]) b.box(-0.9, 0.4, zz, 0.12, 0.8, 0.12, DARKWOOD);
    // quench trough and a water barrel
    b.box(-2.6, 0.45, -0.6, 1.6, 0.6, 0.8, DARKWOOD, 'solid'); b.box(-2.6, 0.72, -0.6, 1.4, 0.04, 0.6, 0x2a4a5a);
    b.cyl(-4.0, 0.5, -0.4, 0.38, 0.35, 1.0, WOOD, 8); b.cyl(-4.0, 1.0, -0.4, 0.33, 0.33, 0.04, 0x2a4a5a, 8);
    // tools hung on the back wall
    for (let k = 0; k < 5; k++) {
      const tx = -0.6 + k * 0.55;
      b.box(tx, 2.1, -3.6, 0.06, 0.8, 0.05, 0x5a4030);
      b.box(tx, 2.55, -3.6, k % 2 ? 0.35 : 0.18, 0.18, 0.08, 0x3a3a3e);
    }
    b.box(0.5, 2.9, -3.62, 3.2, 0.1, 0.1, DARKWOOD);
    // a grindstone on its frame
    b.add(new THREE.CylinderGeometry(0.45, 0.45, 0.16, 12), 0x8a8478, 3.4, 0.9, 1.6, 0, 0, Math.PI / 2);
    for (const zz of [-0.35, 0.35]) b.box(3.4, 0.45, 1.6 + zz, 0.1, 0.9, 0.1, DARKWOOD);
    b.box(3.4, 0.2, 1.6, 0.1, 0.1, 0.9, DARKWOOD);
    // finished blades and a horseshoe-studded beam at the front
    b.box(0, 3.35, 3.65, 9.2, 0.25, 0.3, DARKWOOD);
    for (let k = 0; k < 6; k++) b.add(new THREE.TorusGeometry(0.13, 0.03, 4, 8, Math.PI * 1.4), 0x3a3a3e, -3 + k * 1.2, 3.1, 3.82, 0, 0, Math.PI * 0.8);
    b.pop();
    const fx = x + (-2.6 * Math.cos(rot) + -2.4 * Math.sin(rot)), fz = z - (-2.6 * Math.sin(rot)) + -2.4 * Math.cos(rot);
    this.flame(fx, y + 1.7, fz, 0.6);
    this.lights.push({ x: fx, y: y + 2.4, z: fz, color: 0xff7030, intensity: 3, dist: 14, flicker: true, night: false });
    // the first forge built is Oakvale's, and Greta's; Frostholm and Highcrest have their own smiths
    if (!this.spots.greta) this.spots.greta = { x: x + Math.sin(rot) * 1 + Math.cos(rot) * 1, z: z + Math.cos(rot) * 1 - Math.sin(rot) * 1, rot: rot };
    b.footprint(x, z, 8);
  }

  private farms() {
    const FX = -120, FZ = 255;
    const b = this.b;
    const fh = this.cottage(FX + 12, FZ - 14, Math.PI * 0.85, 9, 7, THATCH, 0xd8c8a0);
    this.spots.tilda = { x: fh.front.x, z: fh.front.z, rot: Math.PI * 0.85 };
    // barn
    const bx = FX - 16, bz = FZ - 12, by = this.h(bx, bz);
    b.push(bx, by, bz, 0.3);
    b.box(0, 2.25, 0, 9, 4.5, 12, 0x8a2a20, 'solid');
    b.box(0, -0.5, 0, 9.4, 1.5, 12.4, DSTONE);
    b.roof(0, 4.4, 0, 9.8, 12.8, 3.4, 0x4a3a2a);
    b.box(0, 1.6, 6.05, 3.4, 3.2, 0.1, DARKWOOD);
    b.box(0, 1.6, 6.1, 3.4, 0.15, 0.05, 0xe0e0d0);
    b.pop();
    b.footprint(bx, bz, 9);
    // windmill
    const wx = FX + 30, wz = FZ + 18, wy = this.h(wx, wz);
    b.push(wx, wy, wz, 0);
    b.cyl(0, 4, 0, 1.8, 2.6, 8, 0xd8d0c0, 8, true);
    b.cone(0, 9.2, 0, 2.4, 2.6, THATCH, 8);
    b.pop();
    b.footprint(wx, wz, 5);
    const blades = new THREE.Group();
    blades.position.set(wx, wy + 7, wz + 2.7);
    const bm = mat(0xe8e0d0), fm = mat(DARKWOOD);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      arm.add(mesh(boxGeo(0.18, 5.5, 0.12), fm, 0, 2.75, 0));
      arm.add(mesh(boxGeo(1.1, 4.2, 0.05), bm, 0.6, 3.2, 0));
      blades.add(arm);
    }
    blades.add(mesh(sphereGeo(0.4, 0), fm));
    this.group.add(blades);
    this.windmill = blades;
    // fields
    for (let f = 0; f < 3; f++) {
      const ox = FX - 20 + f * 18, oz = FZ + 14;
      for (let row = 0; row < 6; row++) {
        for (let k = 0; k < 7; k++) {
          const cx = ox + k * 2, cz = oz + row * 2;
          const cy = this.h(cx, cz);
          b.add(new THREE.BoxGeometry(1.6, 0.25, 0.8), 0x6a4a2a, cx, cy + 0.05, cz);
          const crop = [0xd0b040, 0x5a9a3a, 0x8ab040][f];
          b.add(new THREE.ConeGeometry(0.35, 0.9, 4), crop, cx - 0.4, cy + 0.6, cz);
          b.add(new THREE.ConeGeometry(0.3, 0.8, 4), crop, cx + 0.4, cy + 0.55, cz);
        }
      }
    }
    this.fence(FX - 24, FZ + 10, FX + 30, FZ + 10);
    this.fence(FX - 24, FZ + 28, FX + 30, FZ + 28);
    this.fence(FX - 24, FZ + 10, FX - 24, FZ + 28);
    // scarecrow
    const sx = FX + 4, sz = FZ + 20, sy = this.h(sx, sz);
    b.push(sx, sy, sz, 0);
    b.box(0, 1.2, 0, 0.12, 2.4, 0.12, DARKWOOD);
    b.box(0, 1.8, 0, 1.8, 0.1, 0.1, DARKWOOD);
    b.box(0, 1.6, 0, 0.5, 0.7, 0.3, 0x5a6a8a);
    b.add(new THREE.IcosahedronGeometry(0.22, 0), THATCH, 0, 2.3, 0);
    b.cone(0, 2.6, 0, 0.35, 0.4, 0x6a4a2a);
    b.pop();
    this.spots.jory = { x: FX, z: FZ + 8, rot: 0 };
    this.pickups.push({ id: 'farm_apples', item: 'apple', qty: 3, x: FX + 8, y: this.h(FX + 8, FZ - 6) + 0.05, z: FZ - 6 });
    this.barrel(FX + 6, FZ - 8);
    this.crate(FX + 7, FZ - 10);
    // wolves harass the farms
    this.spawns.push({ type: 'wolf', x: FX - 70, z: FZ + 60, group: 'farmwolves', leash: 60 });
    this.spawns.push({ type: 'wolf', x: FX - 66, z: FZ + 64, group: 'farmwolves', leash: 60 });
    this.spawns.push({ type: 'wolf', x: FX - 74, z: FZ + 56, group: 'farmwolves', leash: 60 });
    this.spawns.push({ type: 'wolf', x: FX + 70, z: FZ + 90, group: 'farmwolves', leash: 60 });
    this.spawns.push({ type: 'wolf', x: FX + 74, z: FZ + 94, group: 'farmwolves', leash: 60 });
  }

  private banditCamp() {
    const CX = -360, CZ = 30;
    const b = this.b;
    this.campfire(CX, CZ, 3.5);
    const tents = [[0.3, 9], [1.5, 9], [2.6, 10], [3.8, 9.5], [5.0, 10]];
    tents.forEach(([a, r], i) => this.tent(CX + Math.cos(a) * r, CZ + Math.sin(a) * r, -a + Math.PI / 2, i === 4 ? 0x7a2a20 : 0x8a6a4a));
    this.palisade(CX, CZ, 24, [0.15, Math.PI + 0.3], 0.18, 3.2);
    // lookout platform (walkable)
    const lx = CX + 14, lz = CZ - 12, ly = this.h(lx, lz);
    b.push(lx, ly, lz, 0.4);
    for (const sx of [-1.4, 1.4]) for (const sz of [-1.4, 1.4]) b.box(sx, 2.5, sz, 0.3, 5, 0.3, DARKWOOD);
    b.box(0, 5.0, 0, 3.4, 0.25, 3.4, WOOD, 'walk');
    b.box(0, 5.6, 1.7, 3.4, 0.8, 0.12, WOOD, 'solid');
    b.box(0, 5.6, -1.7, 3.4, 0.8, 0.12, WOOD, 'solid');
    b.box(1.7, 5.6, 0, 0.12, 0.8, 3.4, WOOD, 'solid');
    // ramp (walkable)
    for (let i = 0; i < 10; i++) b.box(-2.0 - (9 - i) * 0.5, 0.5 * i + 0.25, 0, 0.6, 0.25, 1.2, WOOD, 'walk');
    b.pop();
    for (let i = 0; i < 6; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(3, 16);
      const x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r;
      if (this.blocked(x, z) || Math.hypot(x - CX, z - CZ) < 3) continue;
      if (i % 2) this.crate(x, z, 1, a); else this.barrel(x, z);
    }
    // chief's chest inside the red tent
    const ta = 5.0, tr = 10;
    const tx = CX + Math.cos(ta) * tr, tz = CZ + Math.sin(ta) * tr;
    this.chests.push({ id: 'bandit_chest', name: "Varek's Strongbox", x: tx, y: this.h(tx, tz), z: tz, rot: -ta,
      items: [{ id: 'steel_sword', qty: 1 }, { id: 'potion_health', qty: 2 }, { id: 'steel_arrow', qty: 12 }, { id: 'gold_ingot', qty: 1 }], gold: 75 });
    this.pickups.push({ id: 'crystal_bandit', item: 'heart_crystal', qty: 1, x: CX + Math.cos(2.6) * 10, y: this.h(CX + Math.cos(2.6) * 10, CZ + Math.sin(2.6) * 10) + 0.1, z: CZ + Math.sin(2.6) * 10 });
    b.footprint(CX, CZ, 28);
    const S = (type: EnemyType, dx: number, dz: number, extra: Partial<SpawnSpec> = {}) =>
      this.spawns.push({ type, x: CX + dx, z: CZ + dz, group: 'bandits', leash: 45, ...extra });
    S('bandit', 4, 3); S('bandit', -5, 2); S('bandit', 2, -6); S('bandit', -14, 18);
    S('bandit_archer', 14, -12, { y: ly + 5.2 }); S('bandit_archer', -10, -8);
    S('bandit_chief', 4, -2, { unique: 'varek' });
    // road ambush
    this.spawns.push({ type: 'bandit', x: -200, z: 85, group: 'roadbandits', leash: 40 });
    this.spawns.push({ type: 'bandit_archer', x: -206, z: 92, group: 'roadbandits', leash: 40 });
  }

  private hunterLodge() {
    const HX = 70, HZ = -200;
    const info = this.cottage(HX + 6, HZ - 5, -0.6, 6, 5, 0x5a4a3a, 0x8a6a4a);
    this.campfire(HX - 2, HZ + 3, 2.5);
    this.spots.bram = { x: HX - 3, z: HZ + 6, rot: 2.5 };
    // drying racks
    const b = this.b;
    for (const off of [-4, -7]) {
      const x = HX + off, z = HZ - 2, y = this.h(x, z);
      b.push(x, y, z, 0.3);
      b.box(-1, 1, 0, 0.1, 2, 0.1, DARKWOOD); b.box(1, 1, 0, 0.1, 2, 0.1, DARKWOOD);
      b.box(0, 1.9, 0, 2.2, 0.08, 0.08, DARKWOOD);
      b.box(-0.4, 1.4, 0, 0.6, 0.9, 0.05, 0x8a7a6a); b.box(0.45, 1.45, 0, 0.6, 0.8, 0.05, 0x6a6a6a);
      b.pop();
    }
    this.pickups.push({ id: 'lodge_venison', item: 'venison', qty: 2, x: HX - 1, y: this.h(HX - 1, HZ + 1) + 0.05, z: HZ + 1 });
    this.pickups.push({ id: 'lodge_arrows', item: 'iron_arrow', qty: 10, x: info.front.x, y: info.base, z: info.front.z });
    // wolves & ice wolves nearby
    this.spawns.push({ type: 'wolf', x: HX + 50, z: HZ - 30, group: 'lodgewolves' });
    this.spawns.push({ type: 'wolf', x: HX + 54, z: HZ - 26, group: 'lodgewolves' });
    this.spawns.push({ type: 'ice_wolf', x: HX - 40, z: HZ - 90, group: 'icewolves' });
    this.spawns.push({ type: 'ice_wolf', x: HX - 44, z: HZ - 86, group: 'icewolves' });
  }

  private barrowEntrance() {
    const BX = 140, BZ = -430;
    const y = this.h(BX, BZ);
    const b = this.b;
    b.push(BX, y, BZ, 0);
    // massive stone arch facing south (+z)
    b.box(-3.2, 3, 0, 1.6, 6, 1.6, DSTONE, 'solid');
    b.box(3.2, 3, 0, 1.6, 6, 1.6, DSTONE, 'solid');
    b.box(0, 6.6, 0, 8.4, 1.4, 2.0, DSTONE);
    b.box(0, 7.6, 0, 5, 0.8, 1.6, STONE);
    b.box(0, 2.6, -1.2, 4.8, 5.2, 0.4, 0x1a1a1e, 'solid'); // dark doorway
    b.box(0, 2.0, -0.95, 2.6, 3.6, 0.1, 0x4a3a2a); // door
    for (let i = 0; i < 4; i++) b.box(0, 0.1 + i * 0.2 - 0.6, 1.8 + i * 0.9, 6 - i * 0.2, 0.4, 1.0, STONE, 'walk');
    // mound behind
    b.add(new THREE.IcosahedronGeometry(12, 1), 0x7a7a70, 0, 0, -12, 0, 0, 0, false, [1.4, 0.8, 1.2]);
    this.b.col.addCircle(BX, BZ - 12, 15, y - 5, y + 10);
    // claw symbol
    b.box(0, 5.4, 1.01, 1.2, 0.8, 0.05, 0xd0b050);
    // braziers
    for (const sx of [-5, 5]) {
      b.cyl(sx, 0.6, 2.5, 0.4, 0.5, 1.2, DSTONE, 6, true);
    }
    b.pop();
    for (const sx of [-5, 5]) {
      this.flame(BX + sx, y + 1.2, BZ + 2.5, 0.5);
      this.lights.push({ x: BX + sx, y: y + 2, z: BZ + 2.5, color: 0x60a0ff, intensity: 2, dist: 12, flicker: true, night: false });
    }
    for (let i = 0; i < 10; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(8, 22);
      const x = BX + Math.cos(a) * r, z = BZ + Math.sin(a) * r;
      if (z < BZ - 4) continue;
      b.rock(x, this.h(x, z), z, this.rng.range(0.5, 1.5));
    }
    this.doors.push({ id: 'barrow_enter', name: 'Hollowpeak Barrow', verb: 'Enter', x: BX, y, z: BZ + 0.4 });
    b.footprint(BX, BZ, 22);
    this.spawns.push({ type: 'skeleton', x: BX - 6, z: BZ + 10, group: 'barrowgate', night: false });
    this.spawns.push({ type: 'skeleton_archer', x: BX + 6, z: BZ + 12, group: 'barrowgate' });
    this.spawns.push({ type: 'ice_wolf', x: BX + 40, z: BZ + 50, group: 'barrowwolves' });
  }

  private watchtower() {
    const TX = 360, TZ = -70;
    const y = this.h(TX, TZ);
    const b = this.b;
    const R = 3.6, H = 14;
    b.push(TX, y, TZ, 0);
    b.cyl(0, H / 2 - 1, 0, R, R + 0.4, H + 2, STONE, 10, true);
    // crenellations
    for (let i = 0; i < 10; i++) {
      if (i === 3 || i === 7) continue;
      const a = (i / 10) * Math.PI * 2;
      b.box(Math.cos(a) * (R - 0.3), H + 0.6, Math.sin(a) * (R - 0.3), 1.2, 1.2, 0.6, DSTONE, 'solid', -a + Math.PI / 2);
    }
    b.cyl(0, H - 0.1, 0, R + 0.2, R + 0.2, 0.3, DSTONE, 10);
    b.pop();
    // walkable top
    this.b.col.addBox(TX, TZ, R * 2.4, R * 2.4, 0, y + H - 1, y + H, true);
    // spiral stair around outside
    const steps = 30;
    for (let i = 0; i < steps; i++) {
      const a = -1.3 * Math.PI + ((i + 1) / steps) * Math.PI * 1.9;
      const sr = R + 1.1;
      const sx = TX + Math.cos(a) * sr, sz = TZ + Math.sin(a) * sr;
      const sy = y + (i + 1) * (H / steps);
      b.push(sx, sy, sz, -a);
      b.box(0, -0.2, 0, 1.9, 0.4, 1.5, DSTONE, 'walk');
      b.pop();
      // fill support under each step
      b.push(sx, y, sz, -a);
      b.box(0, (sy - y) / 2 - 0.4, 0.0, 1.6, Math.max(0.2, sy - y - 0.4), 1.0, STONE);
      b.pop();
    }
    this.chests.push({ id: 'tower_chest', name: 'Old Footlocker', x: TX + 1, y: y + H, z: TZ - 1, rot: 0.4,
      items: [{ id: 'long_bow', qty: 1 }, { id: 'steel_arrow', qty: 20 }, { id: 'potion_stamina', qty: 1 }, { id: 'ring_warding', qty: 1 }], gold: 40 });
    this.pickups.push({ id: 'crystal_tower', item: 'heart_crystal', qty: 1, x: TX - 1.2, y: y + H, z: TZ + 0.5 });
    b.footprint(TX, TZ, 10);
    this.spawns.push({ type: 'bandit_archer', x: TX - 0.5, z: TZ + 1, y: y + H, group: 'tower', leash: 5 });
    this.spawns.push({ type: 'bandit', x: TX + 9, z: TZ + 8, group: 'tower' });
    this.spawns.push({ type: 'bandit', x: TX - 8, z: TZ + 9, group: 'tower' });
  }

  private lakeShrine() {
    const SX = 300, SZ = 340;
    const y = this.h(SX, SZ);
    const b = this.b;
    b.push(SX, y, SZ, 0);
    b.cyl(0, 0.1, 0, 6, 6.5, 0.6, 0xc8c8c0, 12, false);
    this.b.col.addBox(SX, SZ, 8.4, 8.4, 0, y - 1, y + 0.4, true);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const broken = i === 2 || i === 5;
      b.cyl(Math.cos(a) * 5, 2.4, Math.sin(a) * 5, 0.4, 0.45, broken ? 2.6 : 4.8, 0xd8d8d0, 8, true);
      if (!broken) b.box(Math.cos(a) * 5, 4.9, Math.sin(a) * 5, 1.1, 0.3, 1.1, 0xd8d8d0);
    }
    b.box(0, 0.9, 0, 1.6, 1.2, 1.0, 0xc8c8c0, 'walk');
    b.box(0, 1.55, 0, 1.0, 0.1, 0.6, 0x60a0d0, false, 0, true);
    b.pop();
    this.lights.push({ x: SX, y: y + 2.5, z: SZ, color: 0x80c0ff, intensity: 1.8, dist: 12, flicker: false, night: true });
    this.pickups.push({ id: 'silver_ring', item: 'silver_ring', qty: 1, x: SX, y: y + 1.62, z: SZ });
    this.pickups.push({ id: 'shrine_tome', item: 'tome_heal', qty: 1, x: SX + 3, y: y + 0.4, z: SZ - 2 });
    b.footprint(SX, SZ, 10);
    this.spawns.push({ type: 'skeleton', x: SX + 6, z: SZ + 5, group: 'shrine', leash: 25 });
    this.spawns.push({ type: 'skeleton', x: SX - 6, z: SZ + 4, group: 'shrine', leash: 25 });
    this.spawns.push({ type: 'skeleton_archer', x: SX - 2, z: SZ - 8, group: 'shrine', leash: 25 });
    // island crystal in the lake
    const IX = 262, IZ = 212;
    const iy = this.h(IX, IZ);
    const top = 0.3;
    b.push(IX, iy, IZ, 0);
    b.cyl(0, (top - iy) / 2, 0, 2.4, 3.4, top - iy, 0x7a7a72, 7);
    b.add(new THREE.IcosahedronGeometry(1.2, 0), 0x8a8a80, 1.2, top - iy, 0.6, 0.3, 0.5, 0);
    b.pop();
    this.b.col.addBox(IX, IZ, 4.2, 4.2, 0, iy - 2, top, true);
    this.pickups.push({ id: 'crystal_lake', item: 'heart_crystal', qty: 1, x: IX, y: top, z: IZ });
  }

  private wardenStones() {
    const WX = -150, WZ = -110;
    const y = this.h(WX, WZ);
    const b = this.b;
    const names = ['warrior', 'mage', 'thief'];
    const glow = [0xff5030, 0x4080ff, 0x40d070];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const x = WX + Math.cos(a) * 7, z = WZ + Math.sin(a) * 7;
      const sy = this.h(x, z);
      b.push(x, sy, z, -a + Math.PI / 2);
      b.box(0, 2.6, 0, 1.6, 5.4, 0.9, 0x7a7a80, 'solid');
      b.box(0, 3.6, -0.46, 0.7, 0.9, 0.05, glow[i], false, 0, true);
      b.box(0, 0.2, 0, 2.6, 0.4, 1.8, DSTONE);
      b.pop();
      this.stonePositions[names[i]] = new THREE.Vector3(x - Math.cos(a) * 1.4, sy, z - Math.sin(a) * 1.4);
    }
    b.push(WX, y, WZ, 0);
    b.cyl(0, 0.15, 0, 2.5, 2.8, 0.3, DSTONE, 8);
    b.pop();
    this.pickups.push({ id: 'crystal_stones', item: 'heart_crystal', qty: 1, x: WX, y: y + 0.4, z: WZ });
    b.footprint(WX, WZ, 12);
  }

  private trollLair() {
    const LX = -240, LZ = -470;
    const y = this.h(LX, LZ);
    const b = this.b;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 1.6 + Math.PI * 0.9;
      const r = 14 + (i % 3);
      const x = LX + Math.cos(a) * r, z = LZ + Math.sin(a) * r;
      b.rock(x, this.h(x, z) + 1, z, 2.2 + (i % 4) * 0.6, 0x8a9098);
    }
    for (let i = 0; i < 12; i++) {
      const x = LX + this.rng.range(-8, 8), z = LZ + this.rng.range(-8, 8);
      b.add(new THREE.BoxGeometry(0.12, 0.12, 0.9), 0xe8e0c8, x, this.h(x, z) + 0.06, z, 0, this.rng.range(0, 3), 0);
    }
    b.add(new THREE.IcosahedronGeometry(0.25, 0), 0xe8e0c8, LX + 2, y + 0.2, LZ + 1);
    this.chests.push({ id: 'troll_chest', name: 'Frozen Chest', x: LX - 4, y: this.h(LX - 4, LZ - 6), z: LZ - 6, rot: 0.5,
      items: [{ id: 'steel_shield', qty: 1 }, { id: 'potion_health', qty: 2 }, { id: 'tome_frost', qty: 1 }, { id: 'ruby', qty: 1 }], gold: 120 });
    this.pickups.push({ id: 'crystal_troll', item: 'heart_crystal', qty: 1, x: LX + 3, y: this.h(LX + 3, LZ - 8) + 0.1, z: LZ - 8 });
    this.spawns.push({ type: 'frostjaw', x: LX, z: LZ, unique: 'frostjaw', group: 'troll', leash: 35 });
    this.spawns.push({ type: 'frost_troll', x: -80, z: -380, group: 'troll2', leash: 50 });
    this.spawns.push({ type: 'ice_wolf', x: LX + 40, z: LZ + 60, group: 'trollwolves' });
    this.spawns.push({ type: 'ice_wolf', x: LX + 44, z: LZ + 56, group: 'trollwolves' });
    b.footprint(LX, LZ, 20);
  }

  private spiderGrove() {
    const GX = 430, GZ = 120;
    const b = this.b;
    // webs: transparent planes between trees
    const webM = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 10; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(4, 16);
      const x = GX + Math.cos(a) * r, z = GZ + Math.sin(a) * r;
      const w = new THREE.Mesh(new THREE.CircleGeometry(this.rng.range(1.5, 3), 6), webM);
      w.position.set(x, this.h(x, z) + this.rng.range(1.5, 4), z);
      w.rotation.y = this.rng.range(0, 3);
      this.group.add(w);
      b.add(new THREE.IcosahedronGeometry(0.5, 0), 0xe8e8d8, x + 1, this.h(x + 1, z) + 0.3, z, 0, 0, 0, false, [1, 1.3, 1]);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = GX + Math.cos(a) * 18, z = GZ + Math.sin(a) * 18;
      const y = this.h(x, z);
      b.add(new THREE.CylinderGeometry(0.35, 0.6, 9, 5), 0x3a2a20, x, y + 4.5, z);
      b.add(new THREE.IcosahedronGeometry(3, 0), 0x2a3a2a, x, y + 9, z);
      this.b.col.addCircle(x, z, 0.6, y - 1, y + 9);
    }
    this.chests.push({ id: 'grove_chest', name: 'Webbed Chest', x: GX + 2, y: this.h(GX + 2, GZ - 3), z: GZ - 3, rot: 1,
      items: [{ id: 'silverleaf_sword', qty: 1 }, { id: 'potion_health_minor', qty: 3 }, { id: 'amethyst', qty: 1 }], gold: 55 });
    this.pickups.push({ id: 'crystal_grove', item: 'heart_crystal', qty: 1, x: GX - 3, y: this.h(GX - 3, GZ + 2) + 0.1, z: GZ + 2 });
    this.spawns.push({ type: 'broodmother', x: GX, z: GZ, unique: 'broodmother', group: 'grove', leash: 30 });
    this.spawns.push({ type: 'spider', x: GX + 8, z: GZ + 6, group: 'grove', leash: 30 });
    this.spawns.push({ type: 'spider', x: GX - 9, z: GZ + 4, group: 'grove', leash: 30 });
    this.spawns.push({ type: 'spider', x: GX + 3, z: GZ - 10, group: 'grove', leash: 30 });
    this.spawns.push({ type: 'spider', x: 300, z: 40, group: 'forestspiders' });
    this.spawns.push({ type: 'wolf', x: 250, z: -10, group: 'eastwolves' });
    this.spawns.push({ type: 'wolf', x: 254, z: -6, group: 'eastwolves' });
    b.footprint(GX, GZ, 20);
  }

  private oldRuins() {
    const RX = -420, RZ = 330;
    const b = this.b;
    const y = this.h(RX, RZ);
    b.push(RX, y, RZ, 0.2);
    b.box(0, 0.1, 0, 22, 0.4, 18, DSTONE, 'walk');
    // broken walls
    const walls: [number, number, number, number, number, number][] = [
      [-10, 0, 0.8, 4.5, 18, 0], [10, -4, 0.8, 3, 10, 0], [0, -8.6, 22, 5, 0.8, 0], [-4, 8.6, 12, 2.2, 0.8, 0], [7, 8.6, 6, 3.5, 0.8, 0],
    ];
    for (const [x, z, w, h, d] of walls) b.box(x, h / 2, z, w, h, d, STONE, 'solid');
    for (let i = 0; i < 4; i++) {
      const x = -6 + i * 4;
      if (!b.model(i % 2 ? 'column_broken' : 'column', x, 0, 0, i % 2 ? 2.8 : 6.4, i, 'circle')) b.cyl(x, i % 2 ? 1.4 : 3.2, 0, 0.5, 0.55, i % 2 ? 2.8 : 6.4, 0xb0b0a8, 8, true);
    }
    b.box(4, 0.6, 3, 2.4, 0.8, 1.4, DSTONE, 'walk');
    b.pop();
    this.chests.push({ id: 'ruins_chest', name: 'Ancient Coffer', x: RX + 4, y: y + 1.0, z: RZ + 3, rot: 0.2,
      items: [{ id: 'tome_lightning', qty: 1 }, { id: 'potion_magicka', qty: 2 }, { id: 'amethyst', qty: 1 }, { id: 'mage_robe', qty: 1 }], gold: 65 });
    this.pickups.push({ id: 'crystal_ruins', item: 'heart_crystal', qty: 1, x: RX - 6, y: y + 0.35, z: RZ - 5 });
    this.spawns.push({ type: 'skeleton', x: RX + 3, z: RZ - 3, group: 'ruins', leash: 30 });
    this.spawns.push({ type: 'skeleton', x: RX - 4, z: RZ + 4, group: 'ruins', leash: 30 });
    this.spawns.push({ type: 'skeleton_archer', x: RX + 6, z: RZ + 6, group: 'ruins', leash: 30 });
    this.spawns.push({ type: 'wight', x: RX, z: RZ, group: 'ruins', leash: 30 });
    b.footprint(RX, RZ, 18);
  }

  /** Milestones, shrines and wayside props along roads. */
  private roadside() {
    const b = this.b;
    // signpost at crossroads (20,40)
    const sy = this.h(24, 42);
    b.push(24, sy, 42, 0);
    b.box(0, 1.6, 0, 0.18, 3.2, 0.18, DARKWOOD);
    b.box(0.7, 2.6, 0, 1.4, 0.3, 0.06, WOOD, false, 0.4);
    b.box(-0.7, 2.2, 0, 1.4, 0.3, 0.06, WOOD, false, -0.6);
    b.box(0.6, 1.8, 0, 1.2, 0.3, 0.06, WOOD, false, 2.2);
    b.pop();
    // waystones every so often
    let k = 0;
    for (const road of ROADS) {
      for (let i = 1; i < road.length - 1; i++) {
        if ((k++ % 2) !== 0) continue;
        const [x, z] = road[i];
        const px = x + 4, pz = z + 1;
        if (Math.hypot(px, pz - 150) < 75) continue;
        const py = this.h(px, pz);
        b.push(px, py, pz, k);
        b.box(0, 0.7, 0, 0.6, 1.4, 0.4, 0x9a9a90, 'solid');
        b.box(0, 1.1, 0.21, 0.3, 0.3, 0.02, 0x4080c0, false, 0, true);
        b.pop();
      }
    }
    // travellers' pickups
    this.pickups.push({ id: 'road_potion', item: 'potion_health_minor', qty: 1, x: 6, y: this.h(6, 360) + 0.05, z: 360 });
    this.pickups.push({ id: 'road_tome', item: 'tome_firebolt', qty: 1, x: 45, y: this.h(45, -90) + 0.05, z: -90 });
  }

  /** Free-roaming wildlife spread across the world. */
  private wildlife() {
    const packs: [number, number, EnemyType][] = [
      [-260, 180, 'wolf'], [180, 420, 'wolf'], [-500, -150, 'wolf'], [500, -250, 'ice_wolf'],
      [-420, -320, 'ice_wolf'], [380, 480, 'wolf'], [-560, 120, 'spider'], [520, 300, 'spider'],
    ];
    packs.forEach(([x, z, t], i) => {
      this.spawns.push({ type: t, x, z, group: `pack${i}` });
      this.spawns.push({ type: t, x: x + 4, z: z + 3, group: `pack${i}` });
    });
    // grazing wildlife
    const herds: [number, number, EnemyType, number][] = [
      [-60, 330, 'deer', 3], [160, 420, 'deer', 3], [-250, 400, 'deer', 2], [320, 220, 'deer', 2], [-200, -20, 'stag', 1],
      [260, -160, 'stag', 1], [-460, 180, 'deer', 3], [100, 60, 'deer', 2], [-380, -60, 'fox', 1], [420, -20, 'fox', 1],
      [-90, 400, 'fox', 1], [200, -260, 'fox', 1], [480, 380, 'stag', 1], [-30, -150, 'deer', 2],
    ];
    herds.forEach(([x, z, t, n], i) => {
      for (let k = 0; k < n; k++) this.spawns.push({ type: t, x: x + k * 3, z: z + (k % 2) * 3, group: `herd${i}`, leash: 80 });
    });
    // night-time skeletons wandering near ruins / barrow road
    this.spawns.push({ type: 'skeleton', x: 100, z: -300, night: true, group: 'nightskel1' });
    this.spawns.push({ type: 'skeleton', x: -300, z: 260, night: true, group: 'nightskel2' });
    this.spawns.push({ type: 'skeleton', x: 200, z: 160, night: true, group: 'nightskel3' });
  }

  /** Act II, crafting stations, notice board, herbs and the wyvern. */
  private expansion() {
    const b = this.b;
    // ---- Nibs the Quick, the goblin who stole Greta's hammer, and his lookouts
    this.spawns.push({ type: 'goblin', x: -432, z: 318, unique: 'nibs', elite: 'Nibs the Quick', leash: 30, group: 'nibs' });
    this.spawns.push({ type: 'goblin', x: -428, z: 312, leash: 30, group: 'nibs' });
    this.spawns.push({ type: 'goblin_bomber', x: -436, z: 324, leash: 30, group: 'nibs' });
    // ---- crypt entrance: a stone stairwell in the Sunken Keep ruins
    const CX = -420 + 9, CZ = 330 - 5, cy = this.h(CX, CZ);
    b.push(CX, cy, CZ, 0.2);
    b.box(0, 0.35, 0, 4.4, 0.7, 4.4, 0x5a5a60, 'walk');
    b.box(0, 0.72, 0, 3.0, 0.06, 3.0, 0x0a0a10);
    for (const s of [-1, 1]) b.box(s * 2.1, 1.4, 0, 0.5, 2.1, 0.5, 0x6a6a70, 'solid');
    b.box(0, 2.6, 0, 4.7, 0.4, 0.6, 0x6a6a70);
    b.pop();
    this.doors.push({ id: 'crypt_enter', name: 'The Sunken Crypt', verb: 'Descend', x: CX, y: cy + 0.7, z: CZ });
    this.lights.push({ x: CX, y: cy + 1.5, z: CZ, color: 0x9a50ff, intensity: 2, dist: 10, flicker: true, night: false });
    this.spawns.push({ type: 'ghost', x: CX + 6, z: CZ + 6, night: true, group: 'ruinghosts', leash: 25 });

    // ---- notice board in the village square
    const VX = 0, VZ = 150;
    const bx = VX + 7, bz = VZ + 5, by = this.h(bx, bz);
    b.push(bx, by, bz, -0.6);
    for (const s of [-1, 1]) b.box(s * 1.1, 1.2, 0, 0.15, 2.4, 0.15, 0x4a3220, 'solid');
    b.box(0, 1.65, 0, 2.4, 1.3, 0.1, 0x7a5232);
    b.box(0, 2.42, 0, 2.7, 0.18, 0.4, 0x5a3a20);
    const notes = [0xe8e0c8, 0xd8d0b0, 0xf0e8d8, 0xe0d0a8];
    notes.forEach((c, i) => b.box(-0.75 + i * 0.5, 1.7 + (i % 2) * 0.12, 0.06, 0.38, 0.5, 0.02, c));
    b.pop();
    this.board.set(bx, by, bz);

    // ---- crafting stations
    const st = (id: string, kind: 'forge' | 'alchemy' | 'cooking', x: number, z: number) => this.stations.push({ id, kind, x, y: this.h(x, z), z });
    const gs = this.spots.greta;
    st('station_forge', 'forge', gs.x + Math.sin(gs.rot) * 1.5, gs.z + Math.cos(gs.rot) * 1.5);
    const il = this.spots.ilsa;
    const ax = il.x + Math.cos(il.rot) * 2.5, az = il.z - Math.sin(il.rot) * 2.5, ay = this.h(ax, az);
    b.push(ax, ay, az, il.rot);
    b.box(0, 0.45, 0, 1.6, 0.9, 0.8, 0x6a4a2a, 'solid');
    b.box(0, 0.92, 0, 1.7, 0.06, 0.9, 0x8a6a48);
    [0x40c040, 0xc04040, 0x4060e0].forEach((c, i) => b.cyl(-0.5 + i * 0.5, 1.08, 0, 0.07, 0.09, 0.25, c, 6, false, true));
    b.cyl(0.4, 1.0, -0.2, 0.18, 0.14, 0.14, 0x7a7a80, 8);
    b.pop();
    st('station_alchemy', 'alchemy', ax, az);
    const rf = this.spots.rolf;
    const kx = rf.x - Math.cos(rf.rot) * 4, kz = rf.z + Math.sin(rf.rot) * 4, ky = this.h(kx, kz);
    b.push(kx, ky, kz, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.box(Math.cos(a) * 0.55, 0.6, Math.sin(a) * 0.55, 0.08, 1.2, 0.08, 0x3a2a1a); }
    b.cyl(0, 0.62, 0, 0.42, 0.32, 0.5, 0x2a2a2e, 10, true);
    b.cyl(0, 0.88, 0, 0.36, 0.36, 0.02, 0x8a6a30, 10, false, true);
    b.pop();
    this.flame(kx, ky, kz, 0.45);
    st('station_cooking', 'cooking', kx, kz);
    const hl = this.spots.bram;
    st('station_cooking_lodge', 'cooking', hl.x + 2, hl.z - 3);

    // ---- harvestable herbs and mushrooms
    let herbs = 0, shrooms = 0;
    for (let i = 0; i < 4000 && (herbs < 70 || shrooms < 50); i++) {
      const x = this.rng.range(-560, 560), z = this.rng.range(-300, 560);
      const h = this.h(x, z);
      if (h < 1 || this.terrain.slopeAt(x, z) > 0.2 || this.blocked(x, z) || this.terrain.roadDistanceAt(x, z) < 4) continue;
      const bio = this.terrain.biomeAt(x, z);
      if (bio.meadow > 0.6 && herbs < 70) this.pickups.push({ id: `herb_${herbs++}`, item: 'redbloom', qty: 1, x, y: h, z });
      else if (bio.forest > 0.6 && shrooms < 50) this.pickups.push({ id: `shroom_${shrooms++}`, item: 'capcrown', qty: 1, x, y: h, z });
    }

    // ---- Skyrend's eyrie and wandering spirits
    this.spawns.push({ type: 'wyvern', x: 230, z: -370, y: this.h(230, -370) + 24, unique: 'skyrend', group: 'skyrend', leash: 200 });
    this.spawns.push({ type: 'ghost', x: 300, z: 352, night: true, group: 'lakeghosts', leash: 30 });
    this.spawns.push({ type: 'ghost', x: 290, z: 330, night: true, group: 'lakeghosts', leash: 30 });
    this.spawns.push({ type: 'ghost', x: 60, z: -250, night: true, group: 'roadghost', leash: 40 });
    // a few more ingots out in the world
    this.pickups.push({ id: 'ingot_lodge', item: 'iron_ingot', qty: 3, x: this.spots.bram.x + 1, y: this.h(this.spots.bram.x + 1, this.spots.bram.z + 1) + 0.05, z: this.spots.bram.z + 1 });
  }

  // ============================================================ expansion 2
  private saltmere() {
    const SX = 385, SZ = 250;
    const b = this.b;
    const face = (x: number, z: number) => Math.atan2(SX - x, SZ - z);
    const polar = (deg: number, r: number) => ({ x: SX + Math.cos((deg * Math.PI) / 180) * r, z: SZ + Math.sin((deg * Math.PI) / 180) * r });
    const roofs = [0x3a5a7a, 0x4a6a8a, 0x5a4a3a, 0x3a5a7a, 0x6a5a40];
    const homes: [number, number][] = [[40, 24], [100, 26], [150, 27], [-20, 26], [210, 30]];
    const fronts: THREE.Vector3[] = [];
    homes.forEach(([a, r], i) => {
      const p = polar(a, r);
      if (this.terrain.roadDistanceAt(p.x, p.z) < 7) return;
      const info = this.cottage(p.x, p.z, face(p.x, p.z), 7, 5.5, roofs[i], 0xd8d0c0);
      fronts.push(info.front);
    });
    // chapel with bell tower (north side)
    const cp = polar(-80, 26);
    const ch = this.cottage(cp.x, cp.z, face(cp.x, cp.z), 8, 12, 0x4a4a5a, 0xc8c8c0, 1, null);
    const cr = face(cp.x, cp.z);
    const tx = cp.x - Math.sin(cr) * 5.5, tz = cp.z - Math.cos(cr) * 5.5;
    b.push(tx, ch.base, tz, cr);
    b.box(0, 4.5, 0, 3, 9, 3, 0xc8c8c0, 'solid');
    b.roof(0, 9, 0, 3.6, 3.6, 2.4, 0x4a4a5a);
    b.box(0, 7.6, 1.52, 1.2, 1.4, 0.06, 0x2a2a30);
    b.cyl(0, 7.4, 0, 0.45, 0.6, 0.8, 0xb8a070, 8);
    b.pop();
    this.spots.aldric = { x: ch.front.x, z: ch.front.z, rot: cr };
    // piers into the lake (west)
    for (let k = 0; k < 2; k++) {
      const pz = SZ - 8 + k * 16, x0 = SX - 34;
      for (let i = 0; i < 7; i++) {
        const x = x0 - i * 3;
        const g = this.h(x, pz);
        const top = Math.max(g + 0.3, 0.7);
        b.box(x, top - 0.12, pz, 3.1, 0.24, 2.4, 0x7a5a3a, 'walk');
        for (const s of [-1, 1]) b.box(x, (top + Math.min(g, -1)) / 2, pz + s * 1.1, 0.22, top - Math.min(g, -1), 0.22, 0x4a3220);
      }
      // moored boat
      const bx = x0 - 12, bz = pz + 3.5;
      b.push(bx, 0.15, bz, 0.1);
      b.box(0, 0.2, 0, 1.4, 0.5, 4, 0x6a4a2a);
      b.box(0, 0.48, 0, 1.2, 0.08, 3.6, 0x4a3220);
      b.box(0, 0.55, 0.8, 1.2, 0.1, 0.3, 0x5a3a20);
      b.pop();
    }
    // fish drying racks and barrels
    for (const [a, r] of [[200, 14], [230, 16], [-120, 15]] as [number, number][]) {
      const p = polar(a, r);
      const y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, face(p.x, p.z));
      b.box(-1.2, 1, 0, 0.1, 2, 0.1, 0x4a3220); b.box(1.2, 1, 0, 0.1, 2, 0.1, 0x4a3220);
      b.box(0, 1.9, 0, 2.6, 0.08, 0.08, 0x4a3220);
      for (let i = 0; i < 5; i++) b.box(-0.9 + i * 0.45, 1.55, 0, 0.18, 0.55, 0.06, 0x9ab0b8);
      b.pop();
    }
    this.barrel(SX + 6, SZ + 6); this.barrel(SX + 7, SZ + 8); this.crate(SX - 6, SZ + 9);
    this.campfire(SX, SZ, 2.8);
    // low wooden fence palisade with road gaps
    this.palisade(SX, SZ, 44, [Math.atan2(120 - SZ, 330 - SX), Math.atan2(360 - SZ, 430 - SX), Math.PI], 0.12, 2.4);
    this.spots.fenna = { ...polar(190, 10), rot: 0 };
    this.spots.oswin = { ...polar(30, 11), rot: face(polar(30, 11).x, polar(30, 11).z) };
    this.spots.saltguard0 = { ...polar(-50, 40), rot: 0 };
    this.spots.saltguard1 = { ...polar(70, 40), rot: 0 };
    this.spots.saltfolk0 = { ...polar(120, 12), rot: 0 };
    this.spots.saltfolk1 = { ...polar(-10, 14), rot: 0 };
    this.stations.push({ id: 'station_cooking_salt', kind: 'cooking', x: SX + 2, y: this.h(SX + 2, SZ + 2), z: SZ + 2 });
    this.lamp(SX + 10, SZ - 4); this.lamp(SX - 10, SZ + 4);
    b.footprint(SX, SZ, 46);
    void fronts;
  }

  private gnarlroot() {
    const GX = 470, GZ = 470;
    const b = this.b;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, r = 13 + (i % 2) * 3;
      const x = GX + Math.cos(a) * r, z = GZ + Math.sin(a) * r, y = this.h(x, z);
      b.push(x, y, z, -a);
      b.cone(0, 1.6, 0, 2.6, 3.4, 0x8a7a40, 7);
      b.box(0, 0.7, 2.2, 1.0, 1.4, 0.2, 0x1a1208);
      b.box(0, 3.4, 0, 0.12, 1.2, 0.12, 0x4a3220);
      b.pop();
      this.b.col.addCircle(x, z, 2.4, y - 1, y + 3);
    }
    // totems with skulls
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2, x = GX + Math.cos(a) * 7, z = GZ + Math.sin(a) * 7, y = this.h(x, z);
      b.push(x, y, z, a);
      b.box(0, 1.4, 0, 0.35, 2.8, 0.35, 0x5a3a20, 'solid');
      b.box(0, 2.9, 0.05, 0.4, 0.4, 0.4, 0xe8e0c8);
      b.box(-0.1, 2.92, 0.26, 0.1, 0.1, 0.02, 0x101010); b.box(0.1, 2.92, 0.26, 0.1, 0.1, 0.02, 0x101010);
      b.box(0, 2.2, 0, 0.9, 0.12, 0.12, 0x5a3a20);
      b.pop();
    }
    this.palisade(GX, GZ, 24, [Math.atan2(360 - GZ, 430 - GX)], 0.16, 2.6);
    this.campfire(GX, GZ, 3);
    // throne
    const ty = this.h(GX, GZ - 9);
    b.push(GX, ty, GZ - 9, 0);
    b.box(0, 0.4, 0, 2.2, 0.8, 1.6, 0x4a3a2a, 'walk');
    b.box(0, 1.6, -0.7, 2.2, 2.4, 0.3, 0x4a3a2a);
    b.box(0, 2.9, -0.7, 0.4, 0.4, 0.4, 0xe8e0c8);
    b.pop();
    this.chests.push({ id: 'goblin_chest', name: 'Goblin Hoard', x: GX + 3, y: ty, z: GZ - 10, rot: 0,
      items: [{ id: 'silver_ore', qty: 3 }, { id: 'potion_health', qty: 2 }, { id: 'amethyst', qty: 1 }, { id: 'steel_arrow', qty: 15 }], gold: 120 });
    const S = (type: EnemyType, dx: number, dz: number, extra: Partial<SpawnSpec> = {}) => this.spawns.push({ type, x: GX + dx, z: GZ + dz, group: 'goblins', leash: 40, ...extra });
    S('goblin', 5, 4); S('goblin', -6, 2); S('goblin', 3, -5); S('goblin', -4, -6); S('goblin', 10, 10); S('goblin', -11, 8);
    S('goblin_shaman', 0, 8); S('goblin_shaman', 8, -3);
    S('snagtooth', 0, -7, { unique: 'snagtooth' });
    // raiders near Saltmere
    this.spawns.push({ type: 'goblin', x: 430, z: 330, group: 'goblinraid', leash: 40 });
    this.spawns.push({ type: 'goblin', x: 434, z: 334, group: 'goblinraid', leash: 40 });
    this.spawns.push({ type: 'goblin_shaman', x: 428, z: 338, group: 'goblinraid', leash: 40 });
    b.footprint(GX, GZ, 26);
  }

  private cinderRift() {
    const RX = 400, RZ = -290;
    const b = this.b;
    const y0 = this.h(RX, RZ);
    // jagged fissures of glowing lava
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7, r = i * 2.2 - 8;
      const x = RX + Math.cos(a * 0.3) * r, z = RZ + Math.sin(a) * 3 + r * 0.4;
      const y = this.h(x, z);
      b.push(x, y, z, a);
      b.box(0, -0.02, 0, 1.0 + (i % 3) * 0.3, 0.12, 5, 0xff5010, false, 0, true);
      b.box(0.8, 0.1, 0, 0.5, 0.4, 5.2, 0x1a1414);
      b.box(-0.8, 0.1, 0, 0.5, 0.4, 5.2, 0x1a1414);
      b.pop();
      if (i % 2 === 0) this.lights.push({ x, y: y + 1.2, z, color: 0xff5010, intensity: 3.5, dist: 16, flicker: true, night: false });
      if (i % 3 === 0) this.flame(x, y, z, 0.9);
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, r = 14 + (i % 4) * 2.5;
      const x = RX + Math.cos(a) * r, z = RZ + Math.sin(a) * r;
      b.rock(x, this.h(x, z) + 0.5, z, 1 + (i % 3) * 0.6, 0x2a2626);
    }
    this.chests.push({ id: 'rift_chest', name: 'Scorched Chest', x: RX - 5, y: this.h(RX - 5, RZ + 9), z: RZ + 9, rot: 0.4,
      items: [{ id: 'ember_core', qty: 1 }, { id: 'potion_regen', qty: 1 }, { id: 'ruby', qty: 1 }, { id: 'steel_ingot', qty: 3 }], gold: 150 });
    const S = (type: EnemyType, dx: number, dz: number, extra: Partial<SpawnSpec> = {}) => this.spawns.push({ type, x: RX + dx, z: RZ + dz, group: 'rift', leash: 40, ...extra });
    S('imp', 6, 6); S('imp', -7, 4); S('imp', 4, -8); S('imp', -5, -6);
    S('cinder_demon', 9, -2); S('cinder_demon', -9, 1);
    S('malgrath', 0, 0, { unique: 'malgrath' });
    b.footprint(RX, RZ, 22);
    void y0;
  }

  private ironhold() {
    const MX = -330, MZ = -230;
    const b = this.b;
    const y = this.h(MX, MZ);
    // timbered entrance cut into a rock face (north side)
    b.push(MX, y, MZ - 10, 0);
    b.add(new THREE.IcosahedronGeometry(9, 1), 0x6a6a68, 0, 0, -6, 0, 0, 0, false, [1.4, 0.9, 1]);
    b.box(0, 2, 1, 4.4, 4, 0.5, 0x0a0a0a, 'solid');
    for (const s of [-1, 1]) b.box(s * 2.3, 2, 1.3, 0.4, 4.2, 0.4, 0x5a3a20, 'solid');
    b.box(0, 4.2, 1.3, 5.2, 0.4, 0.5, 0x5a3a20);
    b.pop();
    this.b.col.addCircle(MX, MZ - 16, 11, y - 3, y + 8);
    this.doors.push({ id: 'ironhold_enter', name: 'Ironhold Mine', verb: 'Enter', x: MX, y, z: MZ - 8.2 });
    this.lights.push({ x: MX - 2.3, y: y + 3.4, z: MZ - 8.4, color: 0xffa040, intensity: 1.8, dist: 12, flicker: true, night: true });
    this.flame(MX - 2.3, y + 3.2, MZ - 8.4, 0.3);
    // Dunmar's camp: the miners who were driven out, waiting to go back in
    const CX = MX + 26, CZ = MZ + 16, cr = Math.atan2(MX - CX, MZ - CZ);
    this.tent(CX + Math.cos(cr) * 5, CZ - Math.sin(cr) * 5, cr + Math.PI, 0x6a5a48);
    this.tent(CX - Math.cos(cr) * 5, CZ + Math.sin(cr) * 5, cr + Math.PI, 0x5a5a4a);
    this.campfire(CX, CZ, 2.6);
    this.crate(CX + 3, CZ + 4, 1, 0.3); this.crate(CX + 4.2, CZ + 3.6, 0.8, 1.1);
    for (let i = 0; i < 3; i++) { const px = CX - 4 + i * 0.6, pz = CZ + 5; b.push(px, this.h(px, pz), pz, 0.2 + i * 0.3); b.box(0, 0.9, 0, 0.08, 1.8, 0.08, 0x6a4a2a, false, 0, false); b.box(0.2, 1.75, 0, 0.5, 0.1, 0.1, 0x7a7a7a); b.pop(); }
    this.spots.dunmar = { x: CX + Math.sin(cr) * 3, z: CZ + Math.cos(cr) * 3, rot: cr };
    this.spots.hesk = { x: CX - 3, z: CZ - 2, rot: cr + 0.8 };
    b.footprint(CX, CZ, 12);
    // rails and a cart
    for (let i = 0; i < 6; i++) b.box(MX, this.h(MX, MZ - 6 + i * 2) + 0.05, MZ - 6 + i * 2, 1.6, 0.1, 0.25, 0x4a3220);
    for (const s of [-0.6, 0.6]) b.box(MX + s, y + 0.12, MZ - 1, 0.08, 0.08, 12, 0x5a5a5a);
    b.push(MX, y, MZ + 2, 0);
    b.box(0, 0.7, 0, 1.3, 0.8, 1.8, 0x5a4030, 'walk');
    for (let i = 0; i < 4; i++) b.rock(-0.3 + (i % 2) * 0.5, 1.2, -0.4 + Math.floor(i / 2) * 0.7, 0.25, 0x7a6a5a, false);
    b.pop();
    // veins: a cluster here plus scattered ones in rocky hills
    const local: [number, number, 'iron_ore' | 'silver_ore'][] = [[-8, -4, 'iron_ore'], [8, -6, 'iron_ore'], [-12, 4, 'iron_ore'], [11, 5, 'silver_ore'], [-4, 10, 'silver_ore'], [5, 12, 'iron_ore'], [14, -1, 'silver_ore']];
    local.forEach(([dx, dz, ore]) => this.vein(MX + dx, MZ + dz, ore));
    let n = 0;
    for (let i = 0; i < 3000 && n < 22; i++) {
      const x = this.rng.range(-600, 600), z = this.rng.range(-560, 300);
      const h = this.h(x, z);
      const sl = this.terrain.slopeAt(x, z);
      if (h < 8 || sl < 0.08 || sl > 0.3 || this.blocked(x, z)) continue;
      this.vein(x, z, this.rng.chance(0.3) ? 'silver_ore' : 'iron_ore');
      n++;
    }
    this.spawns.push({ type: 'goblin', x: MX + 6, z: MZ + 8, group: 'minegob', leash: 30 });
    this.spawns.push({ type: 'goblin', x: MX - 6, z: MZ + 6, group: 'minegob', leash: 30 });
    this.spawns.push({ type: 'goblin_shaman', x: MX, z: MZ + 12, group: 'minegob', leash: 30 });
    b.footprint(MX, MZ, 20);
  }

  /** a vein inside a dungeon: its own rock and crystals, added to the dungeon's group */
  addIndoorVein(x: number, y: number, z: number, ore: 'iron_ore' | 'silver_ore' | 'gold_ore', parent: THREE.Group) {
    const rock = mesh(new THREE.IcosahedronGeometry(1.2, 1), mat(0x8a8078), x, y + 0.5, z, true);
    rock.scale.set(1.2, 1, 1);
    parent.add(rock);
    const bits = this.veinBits(ore);
    bits.position.set(x, y, z);
    parent.add(bits);
    this.veins.push({ id: `vein_${this.veins.length}`, ore, x, y, z, bits, indoor: true });
  }

  private veinBits(ore: 'iron_ore' | 'silver_ore' | 'gold_ore') {
    const bits = new THREE.Group();
    const col = ore === 'silver_ore' ? 0xd8e4f0 : ore === 'gold_ore' ? 0xf0c040 : 0xb06a40;
    const m = mat(col, { emissive: ore === 'silver_ore' ? 0x405060 : ore === 'gold_ore' ? 0x604010 : 0x301008 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const c = mesh(new THREE.OctahedronGeometry(0.22 + (i % 2) * 0.08, 0), m, Math.cos(a) * 0.9, 0.7 + (i % 3) * 0.25, Math.sin(a) * 0.9, false);
      c.rotation.set(i, i * 2, 0);
      bits.add(c);
    }
    return bits;
  }

  /** creatures of legend with homes of their own: the hydra, griffin eyries, leshies, kelpies and rusalki */
  private legends() {
    const T = this.terrain, b = this.b;
    const clear = (x: number, z: number, r: number) => !POIS.some((p) => Math.hypot(p.x - x, p.z - z) < (p.flatten ?? 15) + r) && T.roadDistanceAt(x, z) > 10;
    // the Mirefen Hydra: in the drowned hollow east of Morwen's hut
    const mf = POIS.find((p) => p.id === 'mirefen')!;
    // the lowest dry ground in a ring round the bog, away from the hut
    let hx = mf.x + 40, hz = mf.z, best = Infinity;
    for (let k = 0; k < 48; k++) for (const rr of [26, 34, 42]) {
      const a = (k / 48) * Math.PI * 2, x = mf.x + Math.cos(a) * rr, z = mf.z + Math.sin(a) * rr, h = T.heightAt(x, z);
      if (h < WATER_LEVEL + 0.5 || this.col.pointBlocked(x, h + 1, z)) continue;
      const slope = Math.abs(T.heightAt(x + 4, z) - T.heightAt(x - 4, z)) + Math.abs(T.heightAt(x, z + 4) - T.heightAt(x, z - 4));
      const score = h + slope * 3;
      if (score < best) { best = score; hx = x; hz = z; }
    }
    const hy = this.h(hx, hz);
    this.spawns.push({ type: 'hydra', x: hx, z: hz, unique: 'hydra', group: 'hydra', leash: 30 });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1, rr = 8 + (i % 3) * 2, x = hx + Math.cos(a) * rr, z = hz + Math.sin(a) * rr;
      b.add(new THREE.SphereGeometry(0.35, 6, 4), 0xe0d8c0, x, this.h(x, z) + 0.15, z, 0, 0, 0, false); // old bones
      b.add(new THREE.CylinderGeometry(0.06, 0.08, 1.1, 5), 0xd8d0b8, x + 0.5, this.h(x + 0.5, z) + 0.12, z, Math.PI / 2, a, 0, false);
    }
    this.chests.push({ id: 'hydra_hoard', name: 'Drowned Coffer', x: hx + 3, y: hy + 0.2, z: hz - 4, rot: 0.4, items: [{ id: 'potion_health', qty: 2 }, { id: 'ruby', qty: 2 }, { id: 'potion_regen', qty: 1 }], gold: 240 });
    // griffins nest on the highest crags
    const peaks: { x: number; z: number; h: number }[] = [];
    for (let x = -740; x <= 740; x += 16) for (let z = -500; z <= 740; z += 16) {
      const h = T.heightAt(x, z);
      if (h > 48 && clear(x, z, 60) && T.biomeAt(x, z).snow < 0.6) peaks.push({ x, z, h });
    }
    peaks.sort((p, q) => q.h - p.h);
    const eyries: typeof peaks = [];
    for (const p of peaks) { if (eyries.length >= 3) break; if (eyries.every((e) => Math.hypot(e.x - p.x, e.z - p.z) > 320)) eyries.push(p); }
    eyries.forEach((e, i) => {
      this.spawns.push({ type: 'griffin', x: e.x, z: e.z, y: e.h + 20, unique: `griffin_${i}`, group: `griffin_${i}`, leash: 140 });
      // a ring of woven branches and old bones
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2, x = e.x + Math.cos(a) * 2.6, z = e.z + Math.sin(a) * 2.6;
        b.add(new THREE.CylinderGeometry(0.12, 0.14, 2.4, 5), 0x6a5034, x, this.h(x, z) + 0.35, z, Math.PI / 2, -a, 0.15);
      }
      b.add(new THREE.SphereGeometry(0.35, 6, 4), 0xe8e0d0, e.x + 0.6, e.h + 0.3, e.z - 0.4, 0, 0, 0, false);
      b.add(new THREE.SphereGeometry(0.35, 6, 4), 0xe0d4b8, e.x - 0.5, e.h + 0.3, e.z + 0.3, 0, 0, 0, false);
      this.chests.push({ id: `griffin_nest_${i}`, name: 'Griffin Nest', x: e.x, y: e.h + 0.2, z: e.z, rot: i, items: [{ id: 'griffin_feather', qty: 2 }, { id: 'amethyst', qty: 1 }], gold: 90 });
    });
    // leshies stand among the deepest woods, pretending to be trees
    const rng = new RNG(4471);
    const woods: { x: number; z: number }[] = [];
    for (let i = 0; i < 900 && woods.length < 6; i++) {
      const x = (rng.next() * 2 - 1) * 720, z = (rng.next() * 2 - 1) * 520 + 120;
      if (T.biomeAt(x, z).forest < 0.85 || !clear(x, z, 40) || T.heightAt(x, z) < 2 || this.col.pointBlocked(x, this.h(x, z) + 1, z)) continue;
      if (woods.some((w) => Math.hypot(w.x - x, w.z - z) < 180)) continue;
      woods.push({ x, z });
      this.spawns.push({ type: 'leshy', x, z, leash: 30 });
    }
    // Captain Ysra's ship ties up at Saltmere
    const smp = POIS.find((p) => p.id === 'saltmere')!;
    this.spots.captain = { x: smp.x - 30, z: smp.z + 10, rot: -Math.PI / 2 };
    { const dx = smp.x - 33, dz = smp.z + 10; this.doors.push({ id: 'isles_enter', name: 'The Swallow (east, to the Jade Isles, 50 gold)', verb: 'Board', x: dx, y: this.terrain.heightAt(dx, dz), z: dz }); }
    { const dx = smp.x - 33, dz = smp.z + 14; this.doors.push({ id: 'coast_enter', name: 'The Swallow (west, to the Sunscale Coast, 60 gold)', verb: 'Board', x: dx, y: this.terrain.heightAt(dx, dz), z: dz }); }
    // kelpies graze on the lakeshore by day; rusalki sing there at night
    for (let k = 0; k < 6; k++) {
      const a = 0.9 + k * 1.05, dx = Math.cos(a), dz = Math.sin(a);
      let shore = -1;
      for (let r = LAKE.r * 0.6; r < LAKE.r * 1.4; r += 0.5) if (T.heightAt(LAKE.x + dx * r, LAKE.z + dz * r) > WATER_LEVEL + 0.4) { shore = r; break; }
      if (shore < 0) continue;
      const x = LAKE.x + dx * (shore + 3), z = LAKE.z + dz * (shore + 3);
      if (POIS.some((p) => p.kind === 'village' && Math.hypot(p.x - x, p.z - z) < p.flatten + 15)) continue;
      if (k % 2 === 0) this.spawns.push({ type: 'kelpie', x, z, leash: 20 });
      else this.spawns.push({ type: 'rusalka', x, z, leash: 14, night: true });
    }
  }

  /** The Highcrest Pit: a sand ring behind a palisade, with stands for the crowd */
  private pit() {
    const AX = -429, AZ = 221, R = 16;
    const b = this.b;
    const y = this.h(AX, AZ);
    const gate = Math.atan2(140 - AZ, -510 - AX);
    // sand floor and a darker inner ring where the blood soaks in
    b.add(new THREE.CylinderGeometry(R, R, 0.3, 28), 0xc8b088, AX, y + 0.02, AZ, 0, 0, 0, false, undefined, 0);
    b.add(new THREE.CylinderGeometry(4, 4, 0.31, 20), 0xa88a68, AX, y + 0.03, AZ, 0, 0, 0, false, undefined, 0);
    this.palisade(AX, AZ, R + 0.6, [gate], 0.13, 2.4);
    // gate posts with a cross-beam and banners
    for (const s of [-1, 1]) {
      const a = gate + s * 0.16, x = AX + Math.cos(a) * (R + 0.6), z = AZ + Math.sin(a) * (R + 0.6), gy = this.h(x, z);
      b.box(x, gy + 2.4, z, 0.6, 4.8, 0.6, 0x5a3a20, 'solid');
      b.box(x, gy + 3.4, z, 0.08, 1.6, 0.9, 0x8a2a20, false, -gate);
      this.flame(x, gy + 5, z, 0.35);
      this.lights.push({ x, y: gy + 5.2, z, color: 0xffa050, intensity: 2, dist: 14, flicker: true, night: true });
    }
    // tiered stands on the far side
    for (let t = 0; t < 3; t++) {
      for (let k = -5; k <= 5; k++) {
        const a = gate + Math.PI + k * 0.11, r = R + 2.4 + t * 1.6;
        const x = AX + Math.cos(a) * r, z = AZ + Math.sin(a) * r;
        b.push(x, this.h(x, z), z, -a + Math.PI / 2);
        b.box(0, 0.6 + t * 0.9, 0, 1.9, 0.25, 1.3, 0x8a6a44, 'walk');
        b.box(0, (0.6 + t * 0.9) / 2, 0.55, 1.9, 0.6 + t * 0.9, 0.15, 0x6a4a2e);
        b.pop();
      }
    }
    // a pennant pole and a weapon rack by the gate
    const gx = AX + Math.cos(gate) * (R + 4), gz = AZ + Math.sin(gate) * (R + 4), gy = this.h(gx, gz);
    b.box(gx + 2, gy + 4, gz, 0.2, 8, 0.2, 0x5a3a20);
    b.box(gx + 2.6, gy + 7.2, gz, 1.2, 0.8, 0.05, 0xd0a030);
    b.push(gx - 2, gy, gz, -gate);
    b.box(0, 1, 0, 2, 0.12, 0.3, 0x5a3a20); b.box(0, 0.5, 0, 0.1, 1, 0.1, 0x5a3a20);
    for (let i = 0; i < 4; i++) b.box(-0.7 + i * 0.45, 1.1, 0.12, 0.06, 1.6, 0.04, 0xa0a0a8);
    b.pop();
    this.spots.pitmaster = { x: gx, z: gz + 1.5, rot: Math.atan2(AX - gx, AZ - gz) };
    this.spots.arenaCentre = { x: AX, z: AZ, rot: 0 };
    b.footprint(AX, AZ, R + 7);
  }

  private vein(x: number, z: number, ore: 'iron_ore' | 'silver_ore') {
    const y = this.h(x, z);
    this.b.rock(x, y + 0.3, z, 1.1, 0x5a5a5c);
    const bits = new THREE.Group();
    const col = ore === 'silver_ore' ? 0xd8e4f0 : 0xb06a40;
    const m = mat(col, { emissive: ore === 'silver_ore' ? 0x405060 : 0x301008 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const c = mesh(new THREE.OctahedronGeometry(0.22 + (i % 2) * 0.08, 0), m, Math.cos(a) * 0.9, 0.7 + (i % 3) * 0.25, Math.sin(a) * 0.9, false);
      c.rotation.set(i, i * 2, 0);
      bits.add(c);
    }
    bits.position.set(x, y, z);
    this.group.add(bits);
    this.veins.push({ id: `vein_${this.veins.length}`, ore, x, y, z, bits });
  }

  private lakeWayshrines() {
    const spots: [number, number][] = [[139, 190], [340, 154], [210, 341]];
    spots.forEach(([x, z], i) => {
      const y = this.h(x, z);
      this.b.push(x, y, z, i);
      this.b.box(0, 0.2, 0, 2.6, 0.4, 2.6, 0x8a8a84, 'walk');
      this.b.box(0, 1.1, 0, 0.6, 1.8, 0.6, 0x9a9a94, 'solid');
      this.b.cyl(0, 2.1, 0, 0.55, 0.35, 0.3, 0x8a8a84, 8);
      this.b.cyl(0, 2.27, 0, 0.45, 0.45, 0.04, 0x40a0c0, 8, false, true);
      this.b.pop();
      this.wayshrines.push({ id: `wayshrine_${i}`, x, y, z });
      this.spawns.push({ type: 'ghost', x: x + 4, z: z + 3, group: `wayshrine${i}`, leash: 20 });
      this.spawns.push({ type: 'ghost', x: x - 4, z: z - 2, group: `wayshrine${i}`, leash: 20 });
    });
  }



  // ============================================================ expansion 4: the frozen north
  private frostholm() {
    const FX = 600, FZ = -620;
    const b = this.b;
    const polar = (deg: number, r: number) => ({ x: FX + Math.cos((deg * Math.PI) / 180) * r, z: FZ + Math.sin((deg * Math.PI) / 180) * r });
    const face = (x: number, z: number) => Math.atan2(FX - x, FZ - z);
    const SNOW = 0xe8eef4, TIMBER = 0x5a4632, DARK = 0x3a2a1c;
    const gate = Math.atan2(-530 - FZ, 560 - FX);
    this.palisade(FX, FZ, 46, [gate], 0.11, 4.2);
    // gate towers
    for (const s of [-1, 1]) {
      const a = gate + s * 0.15;
      const tx = FX + Math.cos(a) * 46, tz = FZ + Math.sin(a) * 46, ty = this.h(tx, tz);
      b.push(tx, ty, tz, 0);
      for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) b.box(px, 3.2, pz, 0.35, 6.4, 0.35, DARK, 'solid');
      b.box(0, 5.2, 0, 3.4, 0.3, 3.4, TIMBER, 'walk');
      b.roof(0, 6.6, 0, 3.8, 3.8, 1.6, SNOW);
      b.pop();
      this.flame(tx, ty + 6, tz, 0.4);
      this.lights.push({ x: tx, y: ty + 6.2, z: tz, color: 0xffa040, intensity: 2, dist: 14, flicker: true, night: true });
    }
    // ---- the Jarl's longhouse, across the square from the gate
    const lp = polar((gate * 180) / Math.PI + 180, 22);
    const lr = face(lp.x, lp.z);
    const ly = this.h(lp.x, lp.z);
    b.push(lp.x, ly, lp.z, lr);
    b.box(0, 0.1, 0, 12, 1.2, 22, 0x6a6a68, 'walk');
    b.box(0, 3.0, 0, 10, 5, 20, TIMBER, 'solid');
    for (let i = -4; i <= 4; i++) b.box(5.05, 3.0, i * 2.2, 0.25, 5, 0.3, DARK);
    for (let i = -4; i <= 4; i++) b.box(-5.05, 3.0, i * 2.2, 0.25, 5, 0.3, DARK);
    b.push(0, 0, 0, Math.PI / 2); // the ridge runs the length of the hall
    b.roof(0, 5.5, 0, 21, 12.4, 4.6, 0x4a3a2a);
    b.roof(0, 5.75, 0, 20.4, 12.8, 4.5, SNOW);
    b.pop();
    // carved gable posts with dragon heads
    for (const sz of [-1, 1]) {
      b.box(0, 9.2, sz * 10.4, 0.4, 3.6, 0.4, DARK);
      b.box(0, 10.8, sz * 10.9, 0.35, 0.5, 1.2, DARK);
      b.box(0, 10.5, sz * 11.4, 0.3, 0.3, 0.3, 0xd0a040, false, 0, true);
    }
    // crossed bargeboards at the gables, ending in carved heads
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      b.add(new THREE.BoxGeometry(8.4, 0.5, 0.35), DARK, sx * 2.9, 8.0, sz * 10.6, 0, 0, -sx * 0.64);
    }
    // a row of painted round shields along each long wall
    const SH = [0x8a2a20, 0x2a4a7a, 0xd0b050, 0x3a5a3a];
    for (const sx of [-1, 1]) for (let i = -3; i <= 3; i++) {
      b.add(new THREE.CylinderGeometry(0.6, 0.6, 0.1, 10), SH[(i + 3 + (sx > 0 ? 1 : 0)) % 4], sx * 5.2, 3.6, i * 2.2 + 1.1, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 8), 0x6a6a70, sx * 5.26, 3.6, i * 2.2 + 1.1, 0, 0, Math.PI / 2);
    }
    // smoke vents on the ridge
    for (const zz of [-5, 0, 5]) { b.box(0, 10.4, zz, 1.4, 0.6, 1.0, DARK); b.box(0, 10.8, zz, 1.8, 0.12, 1.4, SNOW); }
    // carved door posts
    for (const sx of [-1, 1]) { b.box(sx * 1.55, 2.2, 10.15, 0.4, 4.4, 0.3, DARK); for (let k = 0; k < 4; k++) b.box(sx * 1.55, 0.8 + k, 10.32, 0.3, 0.12, 0.06, 0xd0a040); }
    b.box(0, 2.2, 10.05, 2.6, 4, 0.2, 0x2a1a10);
    b.box(0, 4.5, 10.1, 3.4, 0.5, 0.4, DARK);
    for (const sx of [-1, 1]) b.box(sx * 2.6, 3.4, 10.1, 1.2, 3.2, 0.06, 0x2a4a7a);
    for (let i = 0; i < 4; i++) b.box(0, 0.6 - i * 0.2, 11.2 + i * 0.7, 5 - i * 0.2, 0.3, 0.8, 0x7a7870, 'walk');
    b.pop();
    b.footprint(lp.x, lp.z, 15);
    const lf = { x: lp.x + Math.sin(lr) * 14, z: lp.z + Math.cos(lr) * 14 };
    this.spots.sigrun = { x: lf.x, z: lf.z, rot: lr };
    { const dx = lp.x + Math.sin(lr) * 12.6, dz = lp.z + Math.cos(lr) * 12.6; this.doors.push({ id: 'longhouse_enter', name: INTERIOR_NAMES.longhouse, verb: 'Enter', x: dx, y: this.h(dx, dz), z: dz, out: lr }); }
    for (const s of [-1, 1]) {
      const bx = lf.x + Math.cos(lr) * s * 4, bz = lf.z - Math.sin(lr) * s * 4;
      b.push(bx, this.h(bx, bz), bz, 0);
      b.cyl(0, 0.6, 0, 0.45, 0.55, 1.2, DSTONE, 6, true);
      b.pop();
      this.flame(bx, this.h(bx, bz) + 1.25, bz, 0.5);
      this.lights.push({ x: bx, y: this.h(bx, bz) + 2, z: bz, color: 0xffa040, intensity: 2.3, dist: 12, flicker: true, night: true });
    }
    this.chests.push({ id: 'frostholm_chest', name: 'Jarl\'s Coffer', x: lf.x + Math.cos(lr) * 2, y: this.h(lf.x, lf.z), z: lf.z - Math.sin(lr) * 2 - Math.cos(lr) * 1.5, rot: lr,
      items: [{ id: 'frost_mead', qty: 2 }, { id: 'potion_health', qty: 1 }], gold: 60 });
    // ---- homes with snowy roofs
    const g0 = (gate * 180) / Math.PI;
    const homes: [number, number][] = [[g0 + 50, 27], [g0 + 85, 29], [g0 + 120, 28], [g0 - 50, 27], [g0 - 85, 29], [g0 - 125, 28]];
    homes.forEach(([a, r], i) => {
      const p = polar(a, r);
      if (this.terrain.roadDistanceAt(p.x, p.z) < 5 || this.blocked(p.x, p.z)) return;
      this.cottage(p.x, p.z, face(p.x, p.z), 7 + (i % 2), 6, SNOW, i % 2 ? 0x7a6650 : 0x8a7458);
    });
    // ---- mead hall (the skald's)
    const mp = polar(g0 + 155, 27);
    this.cottage(mp.x, mp.z, face(mp.x, mp.z), 11, 8, SNOW, 0x6a5440, 1);
    const mr = face(mp.x, mp.z);
    this.spots.eirik = { x: mp.x + Math.sin(mr) * 6.5, z: mp.z + Math.cos(mr) * 6.5, rot: mr };
    this.lamp(mp.x + Math.sin(mr) * 5 + Math.cos(mr) * 3, mp.z + Math.cos(mr) * 5 - Math.sin(mr) * 3);
    for (let i = 0; i < 4; i++) this.barrel(mp.x + Math.sin(mr) * 5 - Math.cos(mr) * (3 + i * 0.9), mp.z + Math.cos(mr) * 5 + Math.sin(mr) * (3 + i * 0.9));
    // ---- forge
    const fp = polar(g0 - 155, 26);
    this.forge(fp.x, fp.z, face(fp.x, fp.z));
    const fr = face(fp.x, fp.z);
    this.spots.ulf = { x: fp.x + Math.sin(fr) * 2.5, z: fp.z + Math.cos(fr) * 2.5, rot: fr };
    this.stations.push({ id: 'station_forge_fh', kind: 'forge', x: fp.x, y: this.h(fp.x, fp.z), z: fp.z });
    // ---- hunter's yard: tent, drying racks, pelts
    const hp = polar(g0 + 30, 18);
    this.tent(hp.x, hp.z, face(hp.x, hp.z) + Math.PI, 0x7a6a5a);
    this.spots.ragna = { x: hp.x + Math.sin(face(hp.x, hp.z)) * 3, z: hp.z + Math.cos(face(hp.x, hp.z)) * 3, rot: face(hp.x, hp.z) };
    for (let i = 0; i < 2; i++) {
      const rx = hp.x + Math.cos(face(hp.x, hp.z)) * (3.5 + i * 2.4), rz = hp.z - Math.sin(face(hp.x, hp.z)) * (3.5 + i * 2.4), ry = this.h(rx, rz);
      b.push(rx, ry, rz, face(hp.x, hp.z));
      b.box(-0.9, 1, 0, 0.1, 2, 0.1, DARK); b.box(0.9, 1, 0, 0.1, 2, 0.1, DARK); b.box(0, 1.9, 0, 1.9, 0.08, 0.08, DARK);
      b.box(-0.35, 1.4, 0, 0.6, 0.9, 0.04, i ? 0xd8dce0 : 0x8a6a4a); b.box(0.4, 1.45, 0, 0.55, 0.8, 0.04, 0x6a5a4a);
      b.pop();
    }
    // ---- central fire, market stall and lamps
    this.campfire(FX, FZ, 3);
    this.stations.push({ id: 'station_cooking_fh', kind: 'cooking', x: FX, y: this.h(FX, FZ), z: FZ });
    const st = polar(g0 - 30, 14), sr = face(st.x, st.z), sy = this.h(st.x, st.z);
    b.push(st.x, sy, st.z, sr);
    for (const sx of [-1.4, 1.4]) for (const sz of [-0.9, 0.9]) b.box(sx, 1.2, sz, 0.12, 2.4, 0.12, DARK);
    b.box(0, 0.9, 0.6, 3, 0.12, 1, TIMBER, 'solid');
    b.roof(0, 2.4, 0, 3.4, 2.4, 0.8, 0x2a4a7a);
    b.box(-0.6, 1.05, 0.6, 0.6, 0.2, 0.4, 0xe08060); b.box(0.6, 1.05, 0.6, 0.6, 0.2, 0.4, 0xd8dce0);
    b.pop();
    this.spots.fhfolk = { x: FX + 6, z: FZ + 4, rot: 0 };
    for (const [dx, dz] of [[10, -8], [-10, 8], [16, 16], [-16, -6], [20, -18], [-20, 18]]) this.lamp(FX + dx, FZ + dz);
    this.crate(st.x + 2.5, st.z + 1); this.crate(st.x + 3.2, st.z + 2, 0.8, 0.5);
    // guards and captain
    const gp = (a: number, r: number) => ({ x: FX + Math.cos(a) * r, z: FZ + Math.sin(a) * r });
    this.spots.fhguard0 = { ...gp(gate + 0.09, 42), rot: 0 };
    this.spots.fhguard1 = { ...gp(gate - 0.09, 42), rot: 0 };
    this.spots.fhguard2 = { ...gp(gate + Math.PI * 0.6, 30), rot: 0 };
    this.spots.torvald = { ...gp(gate + 0.5, 30), rot: 0 };
    this.villagePoints.push(new THREE.Vector3(FX, 0, FZ));
    b.footprint(FX, FZ, 48);
    // the rimebound dead creep down from the barrow at night; Greymaw's pack roams the snowfields
    for (const [x, z] of [[520, -560], [650, -540], [430, -600], [560, -700]] as [number, number][]) this.spawns.push({ type: 'frost_wight', x, z, night: true, group: `rimenight_${x}`, leash: 50 });
    this.spawns.push({ type: 'greymaw', x: 470, z: -720, unique: 'greymaw', group: 'greymawpack', leash: 60 });
    for (const [dx, dz] of [[8, 5], [-7, 6], [5, -8]]) this.spawns.push({ type: 'ice_wolf', x: 470 + dx, z: -720 + dz, group: 'greymawpack', leash: 60 });
  }

  /** Duskspire: the lich's black tower in a ring of dead trees, its door sealed by black fire */
  private duskspire() {
    const X = 150, Z = 500, y = this.h(X, Z), b = this.b;
    const BLACK = 0x2a2630, DARK = 0x3a3442, TRIM = 0x4a4452, GREEN = 0x60ff80;
    b.footprint(X, Z, 34);
    b.push(X, y, Z, 0);
    b.cyl(0, 0.3, 0, 11, 11.5, 0.6, 0x4a4650, 16, false); // the plinth
    b.cyl(0, 0.62, 0, 9.5, 9.5, 0.06, 0x3a3640, 16);
    // the tower in five tiers, each a little narrower
    const tiers: [number, number, number][] = [[7.2, 0, 11], [6.2, 11, 10], [5.2, 21, 9], [4.2, 30, 8], [3.2, 38, 6]];
    tiers.forEach(([r, y0, hh], k) => {
      b.cyl(0, y0 + hh / 2, 0, r, r + 0.35, hh, k % 2 ? DARK : BLACK, 14);
      b.cyl(0, y0 + hh, 0, r + 0.55, r + 0.55, 0.6, TRIM, 14); // a band of trim at each tier
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        b.box(Math.sin(a) * (r + 0.4), y0 + hh + 0.75, Math.cos(a) * (r + 0.4), 0.7, 0.8, 0.5, TRIM, false, a); // crenels
      }
      // slit windows glowing green, round the tier
      const n = Math.max(4, Math.round(r * 1.1));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + k * 0.4;
        if (k === 0 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.5) continue; // not over the door
        b.box(Math.sin(a) * (r + 0.02), y0 + hh * 0.55, Math.cos(a) * (r + 0.02), 0.45, 1.6, 0.2, GREEN, false, a, true);
      }
    });
    // flying buttresses round the base
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      b.push(Math.sin(a) * 8.6, 0, Math.cos(a) * 8.6, a);
      b.box(0, 3, 0, 1.2, 6, 2.6, DARK, 'solid');
      b.add(new THREE.BoxGeometry(1.1, 1.2, 4.2), DARK, 0, 6.6, -1.3, 0.75, 0, 0);
      b.pop();
    }
    // the spire and its green crystal
    b.cone(0, 50, 0, 3.6, 12, BLACK, 10);
    b.add(new THREE.OctahedronGeometry(1.1, 0), GREEN, 0, 57.5, 0, 0, 0, 0, true, [1, 1.8, 1]);
    // the door: a pointed arch filled with black fire
    b.box(0, 2.8, 7.1, 4.4, 5.6, 0.7, TRIM);
    b.add(new THREE.CylinderGeometry(2.2, 2.2, 0.72, 3), TRIM, 0, 5.4, 7.1, Math.PI / 2, 0, 0);
    b.box(0, 2.4, 7.5, 3, 4.8, 0.1, 0x0a120c);
    b.box(0, 2.4, 7.56, 2.6, 4.4, 0.04, 0x30a050, false, 0, true);
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.35, 1.4 + (i % 2) * 0.8, 4), 0x40d060, -1 + i * 0.5, 0.9 + (i % 2) * 0.3, 7.62, 0, 0, 0, true);
    // steps up to it
    for (let i = 0; i < 3; i++) b.box(0, 0.2 + i * 0.2 - 0.6, 8.6 + (2 - i) * 0.8, 6, 0.4, 0.8, 0x4a4650, 'walk');
    // braziers of green fire either side
    for (const sx of [-1, 1]) {
      b.cyl(sx * 3.6, 0.9, 9.2, 0.25, 0.35, 1.8, TRIM, 6);
      b.cyl(sx * 3.6, 1.95, 9.2, 0.7, 0.35, 0.4, TRIM, 8);
      b.add(new THREE.ConeGeometry(0.45, 1.1, 5), GREEN, sx * 3.6, 2.6, 9.2, 0, 0, 0, true);
    }
    b.pop();
    this.b.col.addCircle(X, Z, 7.5, y - 2, y + 60);
    for (const sx of [-1, 1]) this.lights.push({ x: X + sx * 3.6, y: y + 3, z: Z + 9.2, color: 0x60ff80, intensity: 2.4, dist: 16, flicker: true, night: false });
    this.lights.push({ x: X, y: y + 58, z: Z, color: 0x60ff80, intensity: 3, dist: 40, flicker: false, night: true });
    this.doors.push({ id: 'duskspire_enter', name: 'Duskspire', verb: 'Enter', x: X, y, z: Z + 8.2, out: 0 });
    // a ring of dead trees and leaning graves
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + this.rng.range(-0.15, 0.15), r = this.rng.range(17, 27);
      const x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r;
      if (Math.abs(x - X) < 6 && z > Z) continue; // keep the approach clear
      const ty = this.h(x, z), th = this.rng.range(4, 7);
      b.push(x, ty, z, this.rng.range(0, 6));
      b.add(new THREE.CylinderGeometry(0.18, 0.38, th, 5), 0x2a2420, 0, th / 2, 0, this.rng.range(-0.12, 0.12), 0, this.rng.range(-0.12, 0.12));
      for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.05, 0.12, 2.2, 4), 0x2a2420, 0.6, th * (0.55 + k * 0.15), 0, 0, k * 2.1, 0.9 + k * 0.1);
      b.pop();
      this.b.col.addCircle(x, z, 0.45, ty - 1, ty + th);
    }
    for (let i = 0; i < 10; i++) {
      const x = X + this.rng.range(-20, 20), z = Z + this.rng.range(10, 24);
      if (Math.abs(x - X) < 4) continue;
      const gy = this.h(x, z);
      b.push(x, gy, z, this.rng.range(-0.3, 0.3));
      b.box(0, 0.55, 0, 0.7, 1.1, 0.18, 0x6a6670, 'solid', 0);
      b.pop();
    }
    const S = (type: EnemyType, dx: number, dz: number) => this.spawns.push({ type, x: X + dx, z: Z + dz, group: 'duskspire', leash: 40 });
    S('death_knight', -4, 14); S('death_knight', 4, 14); S('necro_acolyte', 0, 20); S('skeleton', -9, 18); S('skeleton', 9, 18); S('skeleton_archer', -12, 4);
  }

  /** the three black obelisks that bind the lich's wardens, each with its warden and a little court */
  private obelisks() {
    const sites: [string, string, number, number, number][] = [['warden_ash', 'Sir Corvane, Warden of Ash', 150, -120, 0xff7040], ['warden_grief', 'Dame Ysolt, Warden of Grief', -250, 300, 0x80a0ff], ['warden_bone', 'Sir Haldor, Warden of Bone', 520, 330, 0xe8dcc0]];
    for (const [id, name, X, Z, tint] of sites) {
      const y = this.h(X, Z), b = this.b;
      b.footprint(X, Z, 18);
      b.push(X, y, Z, 0);
      b.cyl(0, 0.15, 0, 7, 7.4, 0.3, 0x4a4650, 12);
      // a ring of broken pillars
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, hh = 2 + ((i * 5) % 4) * 0.8;
        b.cyl(Math.sin(a) * 6.2, hh / 2, Math.cos(a) * 6.2, 0.45, 0.55, hh, 0x6a6670, 7);
        this.b.col.addCircle(X + Math.sin(a) * 6.2, Z + Math.cos(a) * 6.2, 0.6, y - 1, y + hh);
      }
      // the obelisk: black stone, green runes, a crown of the warden's colour
      b.box(0, 0.6, 0, 2.6, 1.2, 2.6, 0x3a3442, 'solid');
      b.add(new THREE.CylinderGeometry(0.55, 1.0, 8, 4), 0x2a2630, 0, 5.2, 0, 0, Math.PI / 4, 0);
      b.add(new THREE.ConeGeometry(0.6, 1.4, 4), 0x2a2630, 0, 9.9, 0, 0, Math.PI / 4, 0);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        b.add(new THREE.BoxGeometry(0.18, 4.5, 0.04), 0x60ff80, Math.sin(a) * 0.72, 5, Math.cos(a) * 0.72, 0, a, 0, true);
      }
      b.add(new THREE.OctahedronGeometry(0.5, 0), tint, 0, 11.2, 0, 0, 0, 0, true);
      b.pop();
      this.b.col.addCircle(X, Z, 1.6, y - 1, y + 10);
      this.lights.push({ x: X, y: y + 3, z: Z, color: 0x60ff80, intensity: 2.2, dist: 18, flicker: true, night: false });
      this.spawns.push({ type: 'oathwarden', x: X, z: Z + 4, unique: id, name, group: id, leash: 35 });
      this.spawns.push({ type: 'necro_acolyte', x: X - 4, z: Z - 3, group: id, leash: 35 });
      this.spawns.push({ type: 'skeleton', x: X + 4, z: Z - 3, group: id, leash: 35 });
    }
  }

  private rimeholdEntrance() {
    const RX = 220, RZ = -600;
    const y = this.h(RX, RZ);
    const b = this.b;
    b.push(RX, y, RZ, 0);
    b.add(new THREE.IcosahedronGeometry(13, 1), 0xc8d4e0, 0, 0, -13, 0, 0, 0, false, [1.5, 0.85, 1.2]);
    // a long low barrow-hall front of black stone, rimed with ice
    b.box(0, 3.2, 0, 11, 6.4, 2.2, 0x4a4e56, 'solid');
    b.roof(0, 6.4, 0, 2.6, 13, 2.6, 0xd8e4f0);
    for (const s of [-1, 1]) {
      b.box(s * 4.2, 3.6, 1.4, 1.4, 7.2, 1.4, 0x3a3e46, 'solid');
      b.cone(s * 4.2, 8.2, 1.4, 0.9, 2, 0xd8e4f0, 6);
    }
    b.box(0, 2.6, 1.15, 3.6, 5, 0.2, 0x101418);
    b.box(0, 2.3, 1.25, 2.8, 4.4, 0.1, 0x3a4a5a);
    b.box(0, 5.4, 1.3, 1.2, 1.2, 0.06, 0x80d8ff, false, Math.PI / 4, true);
    for (let i = 0; i < 4; i++) b.box(0, -0.3 + i * 0.22, 2.6 + (3 - i) * 0.9, 6, 0.5, 1, 0x5a5e66, 'walk');
    b.pop();
    this.b.col.addCircle(RX, RZ - 13, 16, y - 5, y + 11);
    this.doors.push({ id: 'rimehold_enter', name: 'Rimehold Barrow', verb: 'Enter', x: RX, y, z: RZ + 1.6 });
    // standing stones down the approach, with cold blue fires
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const x = RX + s * 5.5, z = RZ + 7 + i * 5, sy = this.h(x, z);
      b.push(x, sy, z, s * 0.1);
      b.box(0, 1.4, 0, 0.9, 2.8 + (i % 2) * 0.6, 0.6, 0x5a5e66, 'solid');
      b.pop();
      if (i === 0) {
        this.flame(x, sy + 3.2, z, 0.45);
        this.lights.push({ x, y: sy + 3.4, z, color: 0x60c0ff, intensity: 2.2, dist: 14, flicker: true, night: false });
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(10, 24);
      const x = RX + Math.cos(a) * r, z = RZ + Math.sin(a) * r;
      if (z < RZ - 4) continue;
      b.rock(x, this.h(x, z), z, this.rng.range(0.5, 1.4), 0xb8c4d0);
    }
    b.footprint(RX, RZ, 24);
    const S = (type: EnemyType, dx: number, dz: number) => this.spawns.push({ type, x: RX + dx, z: RZ + dz, group: 'rimeholdgate', leash: 35 });
    S('frost_wight', -5, 14); S('frost_wight', 5, 16); S('rime_archer', 0, 24);
  }

  private ashvale() {
    const AX = -560, AZ = 600;
    const b = this.b;
    const polar = (deg: number, r: number) => ({ x: AX + Math.cos((deg * Math.PI) / 180) * r, z: AZ + Math.sin((deg * Math.PI) / 180) * r });
    const face = (x: number, z: number) => Math.atan2(AX - x, AZ - z);
    const CHAR = 0x2a2420, BURNT = 0x3a3430;
    // burned-out houses: blackened shells, fallen beams, no roofs
    const homes: [number, number][] = [[20, 22], [80, 24], [140, 22], [200, 25], [260, 23], [320, 21]];
    const fronts: { x: number; z: number }[] = [];
    homes.forEach(([a, r], i) => {
      const p = polar(a, r);
      const rot = face(p.x, p.z);
      const y = this.h(p.x, p.z);
      b.push(p.x, y, p.z, rot);
      const w = 7, d = 5.5;
      b.box(0, 0.15, 0, w + 0.4, 0.3, d + 0.4, 0x4a4440, 'walk');
      b.box(-w / 2, 1.2, 0, 0.35, 2.4 - (i % 3) * 0.4, d, BURNT, 'solid');
      b.box(w / 2, 0.9, 0, 0.35, 1.8, d, BURNT, 'solid');
      b.box(0, 1.4, -d / 2, w, 2.8, 0.35, BURNT, 'solid');
      b.box(-2.2, 0.8, d / 2, 2.4, 1.6, 0.35, BURNT, 'solid');
      b.box(2.4, 1.3, d / 2, 2.2, 2.6, 0.35, BURNT, 'solid');
      for (const [cx, cz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2]]) b.box(cx, 2.2, cz, 0.35, 4.4 - (i % 2), 0.35, CHAR);
      b.box(0.5, 0.5, 0.4, 0.25, 0.25, 6, CHAR, false, 0.5);
      b.box(-1, 1.1, -0.6, 0.25, 0.25, 5, CHAR, false, -0.3);
      b.pop();
      b.footprint(p.x, p.z, 5);
      fronts.push({ x: p.x + Math.sin(rot) * 0.5, z: p.z + Math.cos(rot) * 0.5 });
      if (i % 2 === 0) { this.flame(p.x + Math.sin(rot) * -1.5, y + 0.3, p.z + Math.cos(rot) * -1.5, 0.35); this.lights.push({ x: p.x, y: y + 1, z: p.z, color: 0xff5010, intensity: 1.4, dist: 8, flicker: true, night: true }); }
    });
    // four keepsakes in the ashes
    [0, 2, 3, 5].forEach((hi, k) => {
      const f = fronts[hi];
      this.pickups.push({ id: `ashvale_memento${k}`, item: 'ashvale_memento', qty: 1, x: f.x, y: this.h(f.x, f.z) + 0.35, z: f.z });
    });
    // the chapel, half-collapsed, where the Reeve keeps his vigil
    const cy = this.h(AX, AZ);
    b.push(AX, cy, AZ, 0.4);
    b.box(0, 0.2, 0, 9, 0.4, 13, 0x5a5450, 'walk');
    b.box(-4.3, 2.6, 0, 0.5, 5.2, 12, BURNT, 'solid');
    b.box(4.3, 1.6, -2, 0.5, 3.2, 8, BURNT, 'solid');
    b.box(0, 3.6, -6.3, 9, 7.2, 0.5, BURNT, 'solid');
    b.box(0, 8.6, -6.3, 2.6, 3, 0.5, BURNT);
    b.box(0, 8.4, -6.3, 1.2, 1.2, 0.6, 0x101010);
    b.box(-2, 0.6, -4.6, 3, 1.2, 1, 0x6a6460, 'walk');
    b.pop();
    b.footprint(AX, AZ, 10);
    this.lights.push({ x: AX, y: cy + 3, z: AZ, color: 0xff6020, intensity: 2.2, dist: 16, flicker: true, night: true });
    // Brother Caddoc keeps a lonely camp by the road in
    const cp = polar(-35, 34), cr = face(cp.x, cp.z);
    this.tent(cp.x, cp.z, cr + Math.PI, 0x6a5a4a);
    this.campfire(cp.x + Math.sin(cr) * 3, cp.z + Math.cos(cr) * 3, 2.4);
    this.spots.caddoc = { x: cp.x + Math.sin(cr) * 5, z: cp.z + Math.cos(cr) * 5, rot: cr };
    // dead trees
    for (let i = 0; i < 12; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(14, 34);
      const x = AX + Math.cos(a) * r, z = AZ + Math.sin(a) * r, y = this.h(x, z);
      if (this.blocked(x, z)) continue;
      b.push(x, y, z, a);
      b.cyl(0, 2, 0, 0.12, 0.25, 4, CHAR, 5, true);
      b.box(0.5, 3, 0, 1.2, 0.12, 0.12, CHAR, false, 0.6);
      b.box(-0.4, 2.4, 0.1, 0.9, 0.1, 0.1, CHAR, false, -0.8);
      b.pop();
    }
    b.footprint(AX, AZ, 38);
    for (const [a, r, night] of [[40, 16, false], [170, 18, false], [250, 14, true], [300, 26, true], [100, 30, true]] as [number, number, boolean][]) {
      const p = polar(a, r);
      this.spawns.push({ type: 'ash_wraith', x: p.x, z: p.z, night, group: `ashvale_${a}`, leash: 35 });
    }
    this.spawns.push({ type: 'ashen_reeve', x: AX, z: AZ - 2, unique: 'reeve', group: 'ashvalereeve', leash: 30 });
  }

  private giantsRest() {
    const GX = 640, GZ = 280;
    const b = this.b;
    const y = this.h(GX, GZ);
    // a giant's hearth: ring of boulders, a spit big enough for a cow
    b.push(GX, y, GZ, 0);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.rock(Math.cos(a) * 3.2, 0.3, Math.sin(a) * 3.2, 0.8, 0x6a6660, true); }
    b.box(0, 0.1, 0, 4.6, 0.2, 4.6, 0x1a1410);
    for (const s of [-1, 1]) { b.box(s * 3.6, 2.2, 0, 0.4, 4.4, 0.4, DARKWOOD, 'solid', s * 0.2); }
    b.box(0, 4.1, 0, 8, 0.3, 0.3, DARKWOOD);
    b.box(0, 3.4, 0, 2.6, 1.3, 1.2, 0x8a4a2a);
    // fur bed and a lean-to of whole tree trunks
    b.box(-9, 0.3, -6, 7, 0.6, 4, 0x6a5a48, 'walk', 0.3);
    for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.35, 0.45, 11, 6), 0x5a4030, -9 + (i - 2.5) * 1.3, 3.2, -9, -0.6, 0.3, 0);
    // bone piles
    for (let i = 0; i < 9; i++) b.rock(6 + (i % 3) * 1.4, 0.2, 5 + Math.floor(i / 3) * 1.2, 0.35, 0xe8e0c8, false);
    for (let i = 0; i < 5; i++) b.box(8 + i * 0.4, 0.3, 8, 2.2, 0.18, 0.18, 0xe8e0c8, false, i * 0.7);
    // a cage, empty but for a ruined cart wheel
    b.push(9, 0, -7, 0.4);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(Math.cos(a) * 1.4, 1.4, Math.sin(a) * 1.4, 0.12, 2.8, 0.12, DARKWOOD, 'solid'); }
    b.roof(0, 2.8, 0, 3.2, 3.2, 0.8, 0x5a4a32);
    b.pop();
    b.pop();
    this.flame(GX, y + 0.5, GZ, 1.0);
    this.lights.push({ x: GX, y: y + 2, z: GZ, color: 0xff8030, intensity: 3, dist: 20, flicker: true, night: false });
    this.chests.push({ id: 'giant_hoard', name: 'Giant\'s Hoard', x: GX - 8, y: this.h(GX - 8, GZ - 3), z: GZ - 3, rot: 0.5,
      items: [{ id: 'cheese', qty: 4 }, { id: 'giant_toe', qty: 1 }, { id: 'potion_health', qty: 2 }], gold: 180 });
    this.pickups.push({ id: 'crystal_giantsrest', item: 'heart_crystal', qty: 1, x: GX - 9, y: this.h(GX - 9, GZ - 6) + 0.7, z: GZ - 6 });
    b.footprint(GX, GZ, 18);
    this.spawns.push({ type: 'giant', x: GX + 4, z: GZ + 3, unique: 'grumbold', group: 'grumbold', leash: 40 });
  }

  // ============================================================ legendary hunts
  /** five lairs for the legends in Bram's ledger */
  private legendLairs() {
    const b = this.b;
    // ---- Stormcrag Eyrie: a ring of shattered crags, a nest of bones and scorched stone
    {
      const X = -700, Z = -200, y = this.h(X, Z);
      b.footprint(X, Z, 20);
      b.push(X, y, Z, 0.3);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI * 2, r = 14 + (i % 3) * 2;
        b.push(Math.cos(a) * r, 0, Math.sin(a) * r, -a);
        b.box(0, 2.5 + (i % 4), 0, 2.4, 5 + (i % 4) * 2, 2, i % 2 ? 0x6a6e78 : 0x5a5e68, 'solid', 0.2);
        b.pop();
      }
      // the nest: woven branches and old bones
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; b.add(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 5), 0x4a3a2a, Math.cos(a) * 3.2, 0.5, Math.sin(a) * 3.2, Math.PI / 2, -a + 0.4, 0.15); }
      for (let i = 0; i < 10; i++) b.rock(-2 + (i % 4) * 1.3, 0.2, -1 + Math.floor(i / 4) * 1.2, 0.3, 0xe8e0c8, false);
      for (let i = 0; i < 6; i++) b.box(5 + i * 0.7, 0.06, -4 + (i % 2), 1.6, 0.1, 1.6, 0x2a2a2e); // scorch marks
      b.pop();
      this.chests.push({ id: 'eyrie_hoard', name: 'Drake\'s Hoard', x: X + 1, y: y + 0.4, z: Z + 1.5, rot: 0.6, items: [{ id: 'storm_scale', qty: 2 }, { id: 'potion_health', qty: 2 }], gold: 260 });
      this.spawns.push({ type: 'storm_drake', x: X, z: Z, unique: 'vharzul', group: 'vharzul', leash: 90 });
    }
    // ---- The Ossuary Field: an old battlefield of cairns, broken spears and a toppled gate
    {
      const X = 300, Z = 620, y = this.h(X, Z);
      b.footprint(X, Z, 26);
      b.push(X, y, Z, 0);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39, r = 6 + (i % 7) * 2.6;
        const lx = Math.cos(a) * r, lz = Math.sin(a) * r;
        if (i % 3 === 0) { for (let k = 0; k < 4; k++) b.rock(lx + (k % 2) * 0.5, 0.25 + Math.floor(k / 2) * 0.4, lz, 0.45 - k * 0.06, 0x8a8a84, k === 0); } // cairn
        else if (i % 3 === 1) b.box(lx, 0.8, lz, 0.08, 2.2, 0.08, 0x5a4a3a, false, a, false); // spear
        else { b.rock(lx, 0.15, lz, 0.32, 0xe8e0c8, false); b.box(lx + 0.4, 0.1, lz, 1.0, 0.12, 0.12, 0xe8e0c8, false, a); } // bones
      }
      // a ruined gate, two pillars and a fallen lintel
      for (const sx of [-4, 4]) b.box(sx, 3, -16, 1.6, 6, 1.6, 0x8a8680, 'solid');
      b.box(1, 0.5, -13, 9, 1, 1.4, 0x7e7a74, 'solid', 0.4);
      b.pop();
      this.lights.push({ x: X, y: y + 2, z: Z, color: 0x80ff60, intensity: 1.6, dist: 22, flicker: true, night: true });
      this.chests.push({ id: 'ossuary_chest', name: 'War Chest', x: X - 2, y, z: Z - 14, rot: 0, items: [{ id: 'steel_arrow', qty: 20 }, { id: 'potion_health', qty: 2 }], gold: 220 });
      this.spawns.push({ type: 'bone_colossus', x: X, z: Z, unique: 'colossus', group: 'colossus', leash: 45 });
      for (const [dx, dz] of [[10, 6], [-9, 8], [6, -10]]) this.spawns.push({ type: 'skeleton', x: X + dx, z: Z + dz, group: 'colossus', leash: 45 });
    }
    // ---- Ironbelly's Pit: a palisaded hollow with a throne of shields and a cookfire
    {
      const X = 700, Z = -260, y = this.h(X, Z);
      b.footprint(X, Z, 22);
      for (let i = 0; i < 18; i++) {
        if (i === 4 || i === 5) continue; // gate
        const a0 = (i / 18) * Math.PI * 2, a1 = ((i + 1) / 18) * Math.PI * 2;
        this.fence(X + Math.cos(a0) * 19, Z + Math.sin(a0) * 19, X + Math.cos(a1) * 19, Z + Math.sin(a1) * 19, DARKWOOD);
      }
      b.push(X, y, Z, 0);
      // the throne
      b.box(0, 0.6, -10, 4, 1.2, 3, 0x5a4a3a, 'solid');
      b.box(0, 2.6, -11.3, 4, 3, 0.5, 0x5a4a3a, 'solid');
      for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.8, 0.8, 0.12, 10), i % 2 ? 0x8a2a1a : 0x7a7a80, -1.8 + i * 0.9, 3.4, -11, Math.PI / 2, 0, 0);
      // cookfire and spit
      b.box(6, 0.1, 4, 3.5, 0.2, 3.5, 0x1a1410);
      for (const s of [-1, 1]) b.box(6 + s * 2, 1.4, 4, 0.3, 2.8, 0.3, DARKWOOD, 'solid');
      b.box(6, 2.6, 4, 4.4, 0.25, 0.25, DARKWOOD);
      // bone piles and a heap of loot
      for (let i = 0; i < 8; i++) b.rock(-8 + (i % 3) * 1.2, 0.2, 6 + Math.floor(i / 3), 0.35, 0xe8e0c8, false);
      b.pop();
      this.flame(X + 6, y + 0.3, Z + 4, 1.1);
      this.lights.push({ x: X + 6, y: y + 2, z: Z + 4, color: 0xff8030, intensity: 3, dist: 20, flicker: true, night: false });
      this.crate(X - 6, Z - 8); this.crate(X - 7, Z - 6.5, 0.8, 0.4);
      this.chests.push({ id: 'ironbelly_hoard', name: 'Ogre\'s Plunder', x: X + 2.6, y: y + 0.1, z: Z - 9.5, rot: 0, items: [{ id: 'gold_ingot', qty: 1 }, { id: 'potion_health', qty: 2 }, { id: 'cheese', qty: 3 }], gold: 300 });
      this.spawns.push({ type: 'ogre_chief', x: X, z: Z - 6, unique: 'gorm', group: 'gorm', leash: 40 });
      this.spawns.push({ type: 'ogre', x: X + 8, z: Z - 2, group: 'gorm', leash: 40 });
      this.spawns.push({ type: 'goblin_bomber', x: X - 6, z: Z + 6, group: 'gorm', leash: 40 });
    }
    // ---- Moonfang Glade: a ring of dead white trees around a flat moonstone
    {
      const X = -620, Z = -40, y = this.h(X, Z);
      b.footprint(X, Z, 18);
      b.push(X, y, Z, 0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2, r = 13;
        b.add(new THREE.CylinderGeometry(0.25, 0.45, 7, 6), 0xd8d4cc, Math.cos(a) * r, 3.5, Math.sin(a) * r, 0.08 * Math.sin(i * 3), 0, 0.08 * Math.cos(i * 2));
        b.add(new THREE.CylinderGeometry(0.08, 0.15, 3, 5), 0xd8d4cc, Math.cos(a) * r + 0.6, 6, Math.sin(a) * r, 0, 0, 0.9);
      }
      b.add(new THREE.CylinderGeometry(3, 3.2, 0.4, 20), 0xb8c0d8, 0, 0.2, 0, 0, 0, 0, true);
      for (let i = 0; i < 9; i++) b.rock(5 + (i % 3), 0.2, -5 + Math.floor(i / 3), 0.3, 0xe8e0c8, false);
      b.pop();
      this.lights.push({ x: X, y: y + 2, z: Z, color: 0xa0b8ff, intensity: 2.2, dist: 24, flicker: false, night: true });
      this.chests.push({ id: 'moonfang_cache', name: 'Hunter\'s Cache', x: X + 9, y: this.h(X + 9, Z + 4), z: Z + 4, rot: 2, items: [{ id: 'steel_arrow', qty: 25 }, { id: 'wolf_pelt', qty: 2 }], gold: 120 });
      this.spawns.push({ type: 'moonhound', x: X, z: Z, unique: 'moonhound', group: 'moonhound', leash: 50, night: true });
    }
    // ---- The Weeping Chapel: a roofless chapel with an altar, a bridal arch and graves
    {
      const X = -60, Z = 660, y = this.h(X, Z);
      b.footprint(X, Z, 16);
      b.push(X, y, Z, 0.2);
      const W = 8, L = 14;
      b.box(0, 0.1, 0, W, 0.2, L, 0x6a6660, 'walk');
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const hgt = 3 + ((i * 7 + (sx > 0 ? 3 : 0)) % 4);
          b.box(sx * W / 2, hgt / 2, -L / 2 + 1.4 + i * 2.8, 0.7, hgt, 2.4, 0xb0a898, 'solid');
        }
      }
      b.box(-2.4, 3, L / 2, 3, 6, 0.7, 0xb0a898, 'solid'); b.box(2.4, 2, L / 2, 3, 4, 0.7, 0xb0a898, 'solid');
      b.box(0, 0.6, L / 2 - 2, 2.4, 1.2, 1.2, 0xc8c0b0, 'solid'); // altar
      // a bridal arch of dead roses
      for (const sx of [-1.4, 1.4]) b.box(sx, 1.5, -L / 2 - 0.5, 0.2, 3, 0.2, 0x3a2a2a);
      b.box(0, 3, -L / 2 - 0.5, 3, 0.2, 0.2, 0x3a2a2a);
      for (let i = 0; i < 7; i++) b.rock(-1.4 + i * 0.47, 3.1 + Math.sin(i) * 0.15, -L / 2 - 0.5, 0.14, 0x6a1a2a, false);
      for (let i = 0; i < 6; i++) { b.box(-8 + (i % 3) * 2.2, 0.5, -3 + Math.floor(i / 3) * 3, 0.7, 1.0, 0.18, 0x8a8a88, 'solid', 0.1); }
      b.pop();
      for (const [dx, dz] of [[-1.2, 5], [1.2, 5]]) this.lights.push({ x: X + dx, y: y + 1.6, z: Z + dz, color: 0x9ab0ff, intensity: 1.5, dist: 14, flicker: true, night: false });
      this.chests.push({ id: 'chapel_dowry', name: 'Dowry Chest', x: X + 2, y: y + 0.2, z: Z + 4, rot: 0, items: [{ id: 'silver_band', qty: 1 }, { id: 'potion_magicka', qty: 2 }], gold: 180 });
      this.spawns.push({ type: 'weeping_bride', x: X, z: Z + 2, unique: 'ysmeine', group: 'ysmeine', leash: 35 });
      this.spawns.push({ type: 'ghost', x: X + 7, z: Z - 3, group: 'ysmeine', leash: 35 });
    }
  }

  // ============================================================ the wilds
  /**
   * Small sites scattered between the towns so the countryside always has
   * something on the horizon: ruined towers, standing stones, abandoned carts,
   * hunters' camps, graves, wayside shrines, woodpiles and old wells.
   */
  /** wilderness landmarks, for the world map and debugging */
  readonly wildSites: { kind: string; x: number; z: number }[] = [];

  private wilds() {
    const rng = new RNG(9137);
    const T = this.terrain;
    const placed: { x: number; z: number }[] = [];
    const kinds = ['tower', 'stones', 'cart', 'camp', 'graves', 'shrine', 'woodpile', 'well', 'statue', 'cart', 'camp', 'stones'] as const;
    let n = 0;
    for (let tries = 0; tries < 4000 && n < 64; tries++) {
      const x = rng.range(-WORLD_HALF + 60, WORLD_HALF - 60), z = rng.range(-WORLD_HALF + 60, WORLD_HALF - 60);
      const h = T.heightAt(x, z);
      if (h < WATER_LEVEL + 1.5 || T.slopeAt(x, z) > 0.12) continue;
      if (POIS.some((p) => Math.hypot(p.x - x, p.z - z) < (p.kind === 'village' ? p.flatten + 45 : 70))) continue;
      if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 85)) continue;
      if (this.blocked(x, z)) continue;
      const road = T.roadDistanceAt(x, z);
      const b = T.biomeAt(x, z);
      let kind = kinds[n % kinds.length] as string;
      // carts sit by the road; everything else keeps off it
      if (kind === 'cart' && (road < 6 || road > 16)) continue;
      if (kind !== 'cart' && road < 9) continue;
      if (b.snow > 0.6 && (kind === 'woodpile' || kind === 'well' || kind === 'camp')) kind = 'stones';
      placed.push({ x, z });
      this.wildSites.push({ kind, x, z });
      const rot = rng.range(0, Math.PI * 2);
      const id = `wild${n}`;
      switch (kind) {
        case 'tower': this.wildTower(id, x, z, rng); break;
        case 'stones': this.wildStones(id, x, z, rng); break;
        case 'cart': this.wildCart(id, x, z, rot, rng); break;
        case 'camp': this.wildCamp(id, x, z, rot, rng); break;
        case 'graves': this.wildGraves(id, x, z, rot, rng); break;
        case 'shrine': this.wildShrine(x, z, rot); break;
        case 'woodpile': this.wildWoodpile(x, z, rot, rng); break;
        case 'well': this.wildWell(x, z, rng); break;
        case 'statue': this.wildStatue(id, x, z, rot, rng); break;
      }
      n++;
    }
  }

  private wildTower(id: string, x: number, z: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 9);
    b.push(x, y, z, rng.range(0, 6));
    const R = 4, n = 14;
    for (let i = 0; i < n; i++) {
      if (i === 3) continue; // doorway
      const a = (i / n) * Math.PI * 2;
      const hgt = i > 7 && i < 12 ? rng.range(5, 9) : rng.range(1.2, 4);
      const lx = Math.cos(a) * R, lz = Math.sin(a) * R;
      b.push(lx, 0, lz, -a + Math.PI / 2);
      b.box(0, hgt / 2 - 0.5, 0, 1.95, hgt + 1, 0.9, i % 2 ? 0x8a8680 : 0x7e7a74, 'solid');
      b.pop();
    }
    for (let i = 0; i < 9; i++) b.rock(rng.range(-7, 7), 0, rng.range(-7, 7), rng.range(0.3, 0.8), 0x7a7672, i % 3 === 0);
    b.pop();
    this.crate(x + 1.5, z - 1);
    if (rng.chance(0.6)) this.chests.push({ id: `${id}_chest`, name: 'Mossy Chest', x: x - 1.5, y, z: z + 1.2, rot: rng.range(0, 6), items: [], gold: Math.floor(rng.range(10, 40)) });
    if (rng.chance(0.6)) {
      const t: EnemyType[] = rng.chance(0.5) ? ['skeleton', 'skeleton_archer'] : ['bandit', 'bandit_archer'];
      t.forEach((type, i) => this.spawns.push({ type, x: x + 6 + i * 2, z: z + 5, leash: 30 }));
    }
  }

  private wildStones(id: string, x: number, z: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 10);
    const n = 7 + Math.floor(rng.next() * 3), R = rng.range(5, 7);
    for (let i = 0; i < n; i++) {
      if (rng.chance(0.15)) continue;
      const a = (i / n) * Math.PI * 2;
      const sx = x + Math.cos(a) * R, sz = z + Math.sin(a) * R;
      const sy = this.h(sx, sz);
      const hgt = rng.range(2.2, 3.8);
      b.push(sx, sy, sz, -a);
      b.box(0, hgt / 2 - 0.3, 0, 1.0, hgt, 0.6, 0x8a8a86, 'solid', 0);
      b.pop();
    }
    // a fallen lintel and a flat altar stone
    b.box(x, y + 0.35, z, 2.2, 0.5, 1.2, 0x7a7874, 'walk');
    this.lights.push({ x, y: y + 1.5, z, color: 0x80a0ff, intensity: 1.4, dist: 10, flicker: true, night: true });
    if (rng.chance(0.5)) this.pickups.push({ id: `${id}_gem`, item: rng.chance(0.5) ? 'amethyst' : 'ruby', qty: 1, x, y: y + 0.62, z });
    if (rng.chance(0.4)) this.spawns.push({ type: 'ghost', x: x + 3, z: z - 3, night: true, leash: 25 });
  }

  private wildCart(id: string, x: number, z: number, rot: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 5);
    b.push(x, y, z, rot);
    // tipped cart: bed, sides, wheels (one fallen off) and shafts
    b.push(0, 0.75, 0, 0);
    b.box(0, 0, 0, 1.6, 0.12, 2.6, 0x7a5232, 'solid');
    b.box(0.78, 0.3, 0, 0.08, 0.5, 2.6, 0x6a4428);
    b.box(-0.78, 0.3, 0, 0.08, 0.5, 2.6, 0x6a4428);
    b.box(0, 0.3, -1.28, 1.6, 0.5, 0.08, 0x6a4428);
    b.pop();
    for (const [wx, wz] of [[0.9, 0.8], [0.9, -0.8], [-0.9, -0.8]]) {
      b.push(wx, 0.5, wz, 0);
      b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 10), 0x4a3220, 0, 0, 0, 0, 0, Math.PI / 2);
      b.pop();
    }
    b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 10), 0x4a3220, -1.6, 0.06, 1.2, 0, 0.6, 0);
    b.box(0.4, 0.35, 2.2, 0.08, 0.08, 2, 0x5a3a20, false, 0.2);
    b.box(-0.4, 0.15, 2.3, 0.08, 0.08, 2, 0x5a3a20, false, -0.1);
    b.pop();
    const c = Math.cos(rot), s = Math.sin(rot);
    const at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as const;
    const [c1x, c1z] = at(2.2, 0.5); this.crate(c1x, c1z, 0.9, rot);
    const [c2x, c2z] = at(-2.4, -1.5); this.barrel(c2x, c2z);
    const [p1x, p1z] = at(1.8, -2.2); this.pots(p1x, p1z, 2);
    if (rng.chance(0.55)) {
      const [cx, cz] = at(-2.5, 1.5);
      this.chests.push({ id: `${id}_chest`, name: 'Merchant\'s Strongbox', x: cx, y: this.h(cx, cz), z: cz, rot, items: [{ id: 'bread', qty: 2 }], gold: Math.floor(rng.range(15, 60)) });
    }
    const foe: EnemyType = rng.chance(0.5) ? 'bandit' : 'wolf';
    for (let i = 0; i < 2 + (rng.chance(0.4) ? 1 : 0); i++) this.spawns.push({ type: i === 2 && foe === 'bandit' ? 'bandit_archer' : foe, x: x + rng.range(-10, 10), z: z + rng.range(-10, 10), leash: 35 });
  }

  private wildCamp(id: string, x: number, z: number, rot: number, rng: RNG) {
    const b = this.b;
    b.footprint(x, z, 7);
    this.campfire(x, z, 2.5);
    const c = Math.cos(rot), s = Math.sin(rot);
    const at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as const;
    const [tx, tz] = at(0, 4); this.tent(tx, tz, rot + Math.PI, rng.chance(0.5) ? 0x7a6a4a : 0x5a6a4a);
    // log benches
    for (const [lx, lz, r] of [[2.2, 0, Math.PI / 2], [-2.2, 0, Math.PI / 2], [0, -2.3, 0]] as const) {
      const [bx, bz] = at(lx, lz);
      const by = this.h(bx, bz);
      b.push(bx, by, bz, rot + r);
      b.add(new THREE.CylinderGeometry(0.22, 0.25, 1.8, 6), 0x6a4a2a, 0, 0.22, 0, 0, 0, Math.PI / 2);
      b.pop();
    }
    // drying rack with pelts
    const [rx, rz] = at(-3.5, 3); const ry = this.h(rx, rz);
    b.push(rx, ry, rz, rot);
    b.box(-0.8, 0.9, 0, 0.08, 1.8, 0.08, 0x4a3220); b.box(0.8, 0.9, 0, 0.08, 1.8, 0.08, 0x4a3220);
    b.box(0, 1.75, 0, 1.8, 0.07, 0.07, 0x4a3220);
    b.box(-0.35, 1.3, 0, 0.6, 0.8, 0.04, 0x8a6a4a); b.box(0.4, 1.35, 0, 0.5, 0.7, 0.04, 0x6a5a4a);
    b.pop();
    const [px, pz] = at(2.5, 3.2); this.pots(px, pz, 2);
    if (rng.chance(0.7)) {
      const [cx, cz] = at(1.2, 4.6);
      this.chests.push({ id: `${id}_pack`, name: 'Traveller\'s Pack', x: cx, y: this.h(cx, cz), z: cz, rot: rot + Math.PI, items: [{ id: rng.chance(0.5) ? 'venison' : 'raw_meat', qty: 2 }, { id: 'iron_arrow', qty: 8 }], gold: Math.floor(rng.range(5, 25)) });
    }
  }

  private wildGraves(id: string, x: number, z: number, rot: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 7);
    b.push(x, y, z, rot);
    const n = 3 + Math.floor(rng.next() * 4);
    for (let i = 0; i < n; i++) {
      const lx = (i % 3 - 1) * 2.2, lz = Math.floor(i / 3) * 3 - 1.5;
      const tilt = rng.range(-0.15, 0.15);
      if (rng.chance(0.5)) {
        b.box(lx, 0.5, lz, 0.75, 1.0, 0.18, 0x8a8a88, 'solid', tilt);
        b.box(lx, 1.0, lz, 0.5, 0.2, 0.18, 0x8a8a88, false, tilt);
      } else {
        b.box(lx, 0.6, lz, 0.12, 1.2, 0.12, 0x5a4a3a, false, tilt); // wooden marker
        b.box(lx, 0.85, lz, 0.6, 0.1, 0.1, 0x5a4a3a, false, tilt);
      }
      b.box(lx, 0.06, lz + 1.0, 0.9, 0.12, 1.6, 0x4a3a2a); // grave mound
    }
    b.pop();
    // a broken fence around them
    for (let i = 0; i < 4; i++) {
      const a0 = rot + (i / 4) * Math.PI * 2 + Math.PI / 4, a1 = a0 + Math.PI / 2 * 0.8;
      if (rng.chance(0.3)) continue;
      this.fence(x + Math.cos(a0) * 6, z + Math.sin(a0) * 6, x + Math.cos(a1) * 6, z + Math.sin(a1) * 6, 0x5a4a3a);
    }
    this.spawns.push({ type: 'zombie', x: x + 2, z: z + 2, night: true, leash: 25 });
    if (rng.chance(0.5)) this.spawns.push({ type: 'skeleton', x: x - 2, z: z - 1, night: true, leash: 25 });
    if (rng.chance(0.5)) this.pickups.push({ id: `${id}_dust`, item: 'grave_dust', qty: 2, x: x + 0.5, y: this.h(x + 0.5, z) + 0.05, z });
  }

  private wildShrine(x: number, z: number, rot: number) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 4);
    b.push(x, y, z, rot);
    b.box(0, 0.25, 0, 1.6, 0.5, 1.6, 0x8a8680, 'walk');
    b.box(0, 1.2, 0, 0.7, 1.5, 0.5, 0x9a968e, 'solid');
    b.roof(0, 2.0, 0, 1.0, 1.2, 0.5, 0x6a3a2a);
    b.box(0, 1.15, 0.27, 0.35, 0.45, 0.04, 0xd8b040, false, 0, true);
    b.cyl(0.55, 0.55, 0.45, 0.05, 0.05, 0.12, 0xf0e8d0, 6);
    b.cyl(-0.55, 0.55, 0.45, 0.05, 0.05, 0.12, 0xf0e8d0, 6);
    b.pop();
    this.lights.push({ x, y: y + 1, z, color: 0xffc060, intensity: 1.6, dist: 8, flicker: true, night: true });
    this.pots(x + Math.cos(rot) * 1.6, z - Math.sin(rot) * 1.6, 2);
  }

  private wildWoodpile(x: number, z: number, rot: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 5);
    b.push(x, y, z, rot);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
      b.add(new THREE.CylinderGeometry(0.22, 0.22, 2.4, 6), row % 2 ? 0x7a5232 : 0x6a4428, (i - (3 - row) / 2) * 0.46, 0.22 + row * 0.4, 0, Math.PI / 2, 0, 0);
    }
    b.pop();
    this.col.addBox(x, z, 2.2, 1.0, rot, y - 0.5, y + 1.2, false);
    // chopping block with an axe in it
    const cx = x + Math.cos(rot) * 2.5, cz = z - Math.sin(rot) * 2.5, cy = this.h(cx, cz);
    b.push(cx, cy, cz, rng.range(0, 6));
    b.cyl(0, 0.3, 0, 0.35, 0.4, 0.6, 0x8a6a42, 8, true);
    b.box(0, 0.95, 0.1, 0.05, 0.8, 0.05, 0x5a3a20, false, 0);
    b.box(0, 0.62, 0.1, 0.06, 0.2, 0.3, 0x9a9a9a);
    b.pop();
    this.barrel(x - Math.cos(rot) * 2.4, z + Math.sin(rot) * 2.4);
  }

  private wildWell(x: number, z: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 4);
    b.push(x, y, z, rng.range(0, 6));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      b.box(Math.cos(a) * 0.95, 0.4, Math.sin(a) * 0.95, 0.62, 0.8, 0.3, i % 2 ? 0x8a8680 : 0x7a7670, 'solid', -a + Math.PI / 2);
    }
    b.cyl(0, 0.05, 0, 0.8, 0.8, 0.1, 0x1a2a30, 10);
    b.box(-1.1, 1.2, 0, 0.12, 2.4, 0.12, 0x5a3a20); b.box(1.1, 1.2, 0, 0.12, 2.4, 0.12, 0x5a3a20);
    b.box(0, 2.3, 0, 2.4, 0.1, 0.1, 0x5a3a20);
    b.roof(0, 2.45, 0, 2.6, 1.6, 0.6, 0x7a5a3a);
    b.pop();
    this.pots(x + 2, z + 1, 2);
  }

  private wildStatue(id: string, x: number, z: number, rot: number, rng: RNG) {
    const b = this.b, y = this.h(x, z);
    b.footprint(x, z, 6);
    b.push(x, y, z, rot);
    b.box(0, 0.4, 0, 2.4, 0.8, 2.4, 0x8a8680, 'walk');
    // a knight's statue, toppled: legs on the plinth, torso in the grass
    b.box(-0.3, 1.3, 0, 0.35, 1.0, 0.4, 0x9a968e, 'solid'); b.box(0.3, 1.3, 0, 0.35, 1.0, 0.4, 0x9a968e, 'solid');
    b.box(0, 0.45, 2.8, 1.1, 0.9, 1.9, 0x9a968e, 'solid', 0.3);
    b.box(0.2, 0.35, 4.2, 0.6, 0.6, 0.6, 0x9a968e, 'solid', 0.5);
    b.box(-1.4, 0.15, 3.2, 0.2, 0.2, 2.6, 0x8a8a8a, false, 0.8); // stone sword
    b.pop();
    for (let i = 0; i < 5; i++) b.rock(x + rng.range(-4, 4), y, z + rng.range(-4, 4), rng.range(0.25, 0.6), 0x8a8680, false);
    if (rng.chance(0.4)) this.pickups.push({ id: `${id}_coin`, item: 'gold_ingot', qty: 1, x: x + 0.8, y: y + 0.85, z: z - 0.6 });
  }

  /** signposts where roads leave the settlements */
  private signposts() {
    const named = (x: number, z: number) => {
      let best = POIS[0], bd = Infinity;
      for (const p of POIS) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
      return best;
    };
    let k = 0;
    for (const road of ROADS) {
      if (road.length < 2) continue;
      for (const [end, prev, far] of [[road[0], road[1], road[road.length - 1]], [road[road.length - 1], road[road.length - 2], road[0]]] as const) {
        const from = named(end[0], end[1]);
        const dist = from.kind === 'village' ? from.flatten + 12 : 30;
        // walk out along the road until clear of the settlement
        const dx = prev[0] - end[0], dz = prev[1] - end[1];
        const l = Math.hypot(dx, dz);
        if (l < dist + 5) continue;
        const t = dist / l;
        const nx = -dz / l, nz = dx / l;
        const sx = end[0] + dx * t + nx * 3.6, sz = end[1] + dz * t + nz * 3.6;
        if (this.h(sx, sz) < WATER_LEVEL + 0.5) continue;
        const dest = named(far[0], far[1]);
        if (dest === from) continue;
        const y = this.h(sx, sz);
        const b = this.b;
        b.push(sx, y, sz, Math.atan2(dx, dz));
        b.box(0, 1.3, 0, 0.14, 2.6, 0.14, 0x4a3220, 'solid');
        // two arrow boards: onward, and back home
        b.box(0, 2.25, 0.45, 0.06, 0.26, 0.9, 0xb89a6a);
        b.box(0, 2.25, 0.95, 0.06, 0.16, 0.16, 0xb89a6a, false, Math.PI / 4);
        b.box(0, 1.85, -0.4, 0.06, 0.26, 0.8, 0xa88a5a);
        b.box(0, 1.85, -0.85, 0.06, 0.16, 0.16, 0xa88a5a, false, Math.PI / 4);
        b.box(0, 2.6, 0, 0.2, 0.08, 0.2, 0x4a3220);
        b.pop();
        b.footprint(sx, sz, 1.5);
        k++;
      }
    }
    void k;
  }

  // ============================================================ expansion 3
  /** Ring of stone curtain wall with towers; gaps (angles) become gatehouses. */
  private stoneWall(cx: number, cz: number, r: number, gaps: number[], height = 6) {
    const b = this.b;
    const n = 28;
    const isGap = (a: number) => gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.12);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
      const x0 = cx + Math.cos(a0) * r, z0 = cz + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r, z1 = cz + Math.sin(a1) * r;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.4;
      const rot = Math.atan2(x1 - x0, z1 - z0);
      const y = Math.min(this.h(x0, z0), this.h(x1, z1), this.h(mx, mz));
      if (isGap(am)) {
        // gatehouse: two towers and an arch
        for (const s of [-1, 1]) {
          const tx = mx + Math.sin(rot) * s * (len / 2), tz = mz + Math.cos(rot) * s * (len / 2);
          const ty = this.h(tx, tz);
          b.push(tx, ty, tz, rot);
          b.box(0, (height + 3) / 2 - 1, 0, 3.4, height + 3, 3.4, 0x8a8880, 'solid');
          for (let k = 0; k < 4; k++) b.box((k % 2 ? 1 : -1) * 1.2, height + 2.4, (k < 2 ? 1 : -1) * 1.2, 0.8, 1, 0.8, 0x8a8880);
          b.pop();
        }
        b.push(mx, y, mz, rot);
        b.box(0, height + 0.4, 0, 2.2, 1.6, len - 3.4, 0x7a7870);
        b.box(0.9, height + 1.6, 0, 0.1, 1.2, 1.6, 0x6a1a2a);
        b.pop();
        continue;
      }
      b.push(mx, y, mz, rot);
      b.box(0, height / 2 - 1, 0, 1.6, height + 2, len, 0x8a8880, 'solid');
      b.box(0, height + 1.0, 0, 1.8, 0.2, len, 0x7a7870);
      for (let k = 0; k < Math.floor(len / 1.6); k++) b.box(0.6, height + 1.5, -len / 2 + 0.8 + k * 1.6, 0.5, 0.8, 0.8, 0x8a8880);
      b.pop();
      if (i % 4 === 0) {
        const ty = this.h(x0, z0);
        b.push(x0, ty, z0, 0);
        b.cyl(0, (height + 4) / 2 - 1, 0, 2.2, 2.4, height + 4, 0x8a8880, 10, true);
        b.cone(0, height + 4.4, 0, 2.8, 3.2, 0x6a1a2a, 10);
        b.pop();
      }
    }
  }

  private highcrest() {
    const HX = -510, HZ = 140;
    const b = this.b;
    const polar = (deg: number, r: number) => ({ x: HX + Math.cos((deg * Math.PI) / 180) * r, z: HZ + Math.sin((deg * Math.PI) / 180) * r });
    const face = (x: number, z: number) => Math.atan2(HX - x, HZ - z);
    const gateE = Math.atan2(80 - HZ, -440 - HX), gateS = Math.atan2(240 - HZ, -470 - HX);
    this.stoneWall(HX, HZ, 56, [gateE, gateS]);
    // ---- the keep (north-west, on the high side of town)
    const KX = HX - 22, KZ = HZ - 22;
    const ky = this.h(KX, KZ);
    const kr = Math.atan2(HX - KX, HZ - KZ);
    b.push(KX, ky, KZ, kr);
    b.box(0, 0, 0, 20, 2, 18, 0x6a6a68, 'walk');
    b.box(0, 6, -2, 16, 11, 12, 0x9a968c, 'solid');
    b.roof(0, 11.4, -2, 17, 13, 5, 0x5a2a30);
    const KS = 0x9a968c, KD = 0x7a766e, KR = 0x5a2a30;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const tx = sx * 8, tz = -2 + sz * 6;
      b.cyl(tx, 8, tz, 2.2, 2.5, 16, KS, 12, true);
      b.cyl(tx, 0.6, tz, 2.7, 2.8, 1.2, KD, 12); // batter at the foot
      b.cyl(tx, 15.7, tz, 2.75, 2.3, 0.6, KD, 12); // corbelled parapet
      b.cyl(tx, 16.4, tz, 2.75, 2.75, 0.9, KS, 12);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; b.box(tx + Math.sin(a) * 2.65, 17.15, tz + Math.cos(a) * 2.65, 0.7, 0.7, 0.35, KS, false, a); }
      b.cone(tx, 19.0, tz, 2.2, 4.6, KR, 12);
      // arrow slits and a pennant
      for (const [a, yy] of [[sx * Math.PI / 2, 6], [sz > 0 ? 0 : Math.PI, 10], [sx * Math.PI / 2 + (sz > 0 ? -0.6 : 0.6), 13]]) b.box(tx + Math.sin(a) * 2.24, yy, tz + Math.cos(a) * 2.24, 0.22, 1.2, 0.1, 0x1a1614, false, a);
      b.box(tx, 22.2, tz, 0.08, 1.6, 0.08, 0x3a3a3c);
      b.add(new THREE.ConeGeometry(0.35, 1.4, 3), sx > 0 ? 0xd0b050 : 0x6a1a2a, tx + 0.7, 22.6, tz, 0, 0, -Math.PI / 2, false, [1, 1, 0.1]);
    }
    // the hall block: plinth, string course, a crenellated wall-walk under the roof
    b.box(0, 0.9, -2, 16.6, 0.8, 12.6, KD);
    b.box(0, 6.6, 4.05, 16, 0.3, 0.25, KD);
    b.box(0, 11.0, -2, 16.8, 0.5, 12.8, KD);
    for (let k = -7; k <= 7; k += 2) { b.box(k, 11.65, 4.3, 0.9, 0.8, 0.4, KS); b.box(k, 11.65, -8.3, 0.9, 0.8, 0.4, KS); }
    // buttresses between the bays
    for (const sx of [-4.4, 4.4]) b.add(new THREE.BoxGeometry(0.8, 6.5, 1.0), KD, sx, 3.25, 4.3, -0.12, 0, 0);
    // a gate arch with a portcullis over the door
    b.add(new THREE.TorusGeometry(1.75, 0.35, 4, 10, Math.PI), KD, 0, 4.9, 4.15);
    for (const sx of [-1, 1]) b.box(sx * 1.75, 2.45, 4.15, 0.7, 4.9, 0.5, KD);
    b.add(new THREE.CircleGeometry(1.45, 10, 0, Math.PI), 0x1a1410, 0, 4.9, 4.08);
    b.box(0, 2.45, 4.08, 2.9, 4.9, 0.1, 0x1a1410);
    for (let k = -2; k <= 2; k++) b.box(k * 0.55, 3.5, 4.2, 0.08, 4.4, 0.08, 0x2a2a2c);
    for (const yy of [1.6, 3.0, 4.4]) b.box(0, yy, 4.2, 2.8, 0.08, 0.08, 0x2a2a2c);
    b.box(0, 7.2, 4.2, 1.6, 1.0, 0.1, 0xd0b050); b.box(0, 7.2, 4.24, 1.2, 0.7, 0.06, 0x6a1a2a);
    for (const sx of [-1, 1]) {
      b.box(sx * 3.2, 4.8, 4.1, 1.4, 3.2, 0.08, 0x6a1a2a);
      b.box(sx * 3.2, 4.8, 4.14, 0.5, 0.5, 0.04, 0xd0b050, false, 0, true);
    }
    for (let i = 0; i < 5; i++) b.box(0, 0.95 - i * 0.22, 5.4 + i * 0.7, 6 - i * 0.2, 0.3, 0.8, 0x7a7870, 'walk');
    for (const wx of [-5.5, 5.5]) for (const wy of [4, 8]) {
      b.box(wx, wy, 4.05, 1, 1.6, 0.1, 0xffd890, false, 0, true);
      b.box(wx, wy - 0.95, 4.15, 1.4, 0.18, 0.3, KD);
      b.add(new THREE.TorusGeometry(0.55, 0.13, 4, 8, Math.PI), KD, wx, wy + 0.8, 4.12);
      for (const sx of [-1, 1]) b.box(wx + sx * 0.62, wy, 4.12, 0.22, 1.7, 0.2, KD);
      b.box(wx, wy, 4.12, 0.08, 1.6, 0.12, 0x2a2a2c);
    }
    b.pop();
    b.footprint(KX, KZ, 16);
    const kf = { x: KX + Math.sin(kr) * 10, z: KZ + Math.cos(kr) * 10 };
    this.spots.ysolde = { x: kf.x, z: kf.z, rot: kr };
    this.doors.push({ id: 'keep_enter', name: INTERIOR_NAMES.keep, verb: 'Enter', x: kf.x, y: this.h(kf.x, kf.z), z: kf.z, out: kr });
    this.lights.push({ x: kf.x, y: ky + 3, z: kf.z, color: 0xffc070, intensity: 2.5, dist: 16, flicker: true, night: true });
    // ---- temple of the Sun (east side)
    const tp = polar(10, 30);
    const tr = face(tp.x, tp.z);
    const ty = this.h(tp.x, tp.z);
    b.push(tp.x, ty, tp.z, tr);
    {
      const MARB = 0xe4dcc6, MD = 0xbab09a, GOLD = 0xd0a040, TROOF = 0x8a6a30;
      // stepped platform
      b.box(0, 0.2, 0, 12.4, 0.8, 15, 0x8a8a84, 'walk');
      for (let k = 0; k < 3; k++) b.box(0, 0.62 + k * 0.18, 6.9 - k * 0.45, 10.6 - k * 0.3, 0.18, 0.5, MD, 'walk');
      // the sanctuary, with pilasters, a base and a cornice
      b.box(0, 4.1, -2.2, 9, 6.6, 9.6, MARB, 'solid');
      b.box(0, 1.05, -2.2, 9.3, 0.5, 9.9, MD);
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) b.box(sx * 4.55, 4.1, -6.2 + k * 2.6, 0.3, 6.4, 0.55, MD);
      // tall arched windows down the sides
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
        const zz = -5 + k * 2.6;
        b.box(sx * 4.52, 4.3, zz, 0.1, 2.4, 0.9, 0xffd890, false, 0, true);
        b.add(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 8, 1, false, 0, Math.PI), 0xffd890, sx * 4.52, 5.5, zz, Math.PI / 2, 0, Math.PI / 2, true);
      }
      // the portico: six columns with bases and capitals, an architrave and a pediment
      for (const sx of [-3.9, -2.35, -0.8, 0.8, 2.35, 3.9]) {
        b.box(sx, 1.15, 5.6, 0.95, 0.3, 0.95, MD);
        b.cyl(sx, 4.0, 5.6, 0.36, 0.42, 5.4, MARB, 10, true);
        for (let f = 0; f < 6; f++) { const a = (f / 6) * Math.PI * 2; b.box(sx + Math.sin(a) * 0.38, 4.0, 5.6 + Math.cos(a) * 0.38, 0.06, 5.2, 0.06, MD, false, a); }
        b.box(sx, 6.85, 5.6, 1.0, 0.3, 1.0, MD);
        b.cyl(sx, 6.65, 5.6, 0.5, 0.38, 0.2, MD, 10);
      }
      b.box(0, 7.3, 1.6, 9.6, 0.6, 9.4, MARB); // architrave all round the portico
      b.box(0, 7.68, 1.6, 9.9, 0.16, 9.7, MD);
      for (let k = -4; k <= 4; k++) b.box(k * 1.05, 7.3, 6.32, 0.3, 0.5, 0.04, MD); // triglyphs
      // the roof with its ridge running front to back, so the pediment faces the square
      b.push(0, 0, -0.6, Math.PI / 2);
      b.roof(0, 7.76, 0, 14.6, 10.4, 3.0, TROOF);
      b.pop();
      b.add(new THREE.ConeGeometry(4.95, 2.9, 3), MARB, 0, 9.2, 6.55, 0, Math.PI, 0, false, [1, 1, 0.03]);
      b.add(new THREE.CircleGeometry(0.75, 16), GOLD, 0, 8.6, 6.62);
      for (let k = 0; k < 12; k++) b.add(new THREE.BoxGeometry(0.08, 0.5, 0.02), GOLD, Math.sin(k * 0.524) * 1.0, 8.6 + Math.cos(k * 0.524) * 1.0, 6.62, 0, 0, -k * 0.524);
      // the door: bronze leaves in a moulded frame
      b.box(0, 2.6, 2.65, 2.6, 3.6, 0.15, MD);
      for (const sx of [-0.55, 0.55]) { b.box(sx, 2.4, 2.75, 1.0, 3.1, 0.08, 0x7a5a30); b.add(new THREE.CircleGeometry(0.22, 10), GOLD, sx, 2.6, 2.8); }
      // a bell cupola on the ridge with the sun on top
      b.push(0, 0, -5, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * 0.7, 11.3, sz * 0.7, 0.22, 1.6, 0.22, MARB);
      b.box(0, 10.4, 0, 1.9, 0.3, 1.9, MD);
      b.box(0, 12.2, 0, 1.9, 0.25, 1.9, MD);
      b.add(new THREE.CylinderGeometry(0.18, 0.4, 0.55, 8), 0xb08a40, 0, 11.6, 0);
      b.cone(0, 12.9, 0, 1.3, 1.2, TROOF, 4);
      b.pop();
      b.cyl(0, 14.25, -5, 0.05, 0.05, 0.6, GOLD, 5);
      b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), 0xffd040, 0, 14.75, -5, Math.PI / 2, 0, 0, true);
      // braziers either side of the steps
      for (const sx of [-1, 1]) {
        b.cyl(sx * 5.6, 0.95, 7.2, 0.18, 0.28, 1.1, 0x3a3a3c, 6);
        b.cyl(sx * 5.6, 1.6, 7.2, 0.5, 0.25, 0.3, 0x3a3a3c, 8);
      }
    }
    b.pop();
    for (const sx of [-1, 1]) this.flame(tp.x + Math.cos(tr) * sx * 5.6 + Math.sin(tr) * 7.2, ty + 1.95, tp.z - Math.sin(tr) * sx * 5.6 + Math.cos(tr) * 7.2, 0.45);
    b.footprint(tp.x, tp.z, 10);
    this.spots.mirelle = { x: tp.x + Math.sin(tr) * 9, z: tp.z + Math.cos(tr) * 9, rot: tr };
    { const dx = tp.x + Math.sin(tr) * 5.2, dz = tp.z + Math.cos(tr) * 5.2; this.doors.push({ id: 'temple_enter', name: INTERIOR_NAMES.temple, verb: 'Enter', x: dx, y: ty + 1.2, z: dz, out: tr }); }
    this.lights.push({ x: tp.x + Math.sin(tr) * 6, y: ty + 3, z: tp.z + Math.cos(tr) * 6, color: 0xffe0a0, intensity: 2.5, dist: 14, flicker: false, night: true });
    // ---- archive tower (south-west)
    const ap = polar(200, 32);
    const ay = this.h(ap.x, ap.z);
    b.push(ap.x, ay, ap.z, face(ap.x, ap.z));
    {
      const AS = 0xc8c0a8, AD = 0x9a9280, BL = 0x3a4a6a;
      b.cyl(0, 6, 0, 4.2, 4.6, 14, AS, 14, true);
      b.cyl(0, 0.5, 0, 4.9, 5.0, 1.0, AD, 14);
      for (const yy of [4.6, 9.4]) b.cyl(0, yy, 0, 4.45, 4.45, 0.3, AD, 14); // string courses
      // a reading gallery: a corbelled balcony with a rail
      b.cyl(0, 12.6, 0, 5.4, 4.4, 0.8, AD, 14);
      b.cyl(0, 13.05, 0, 5.4, 5.4, 0.12, 0x6a5a48, 14);
      for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; b.box(Math.sin(a) * 5.25, 13.5, Math.cos(a) * 5.25, 0.1, 0.8, 0.1, DARKWOOD); }
      b.cyl(0, 13.9, 0, 5.3, 5.3, 0.1, DARKWOOD, 14);
      b.cyl(0, 15.2, 0, 3.8, 3.8, 3.0, AS, 14);
      b.cone(0, 18.8, 0, 4.4, 4.4, BL, 14);
      b.cone(0, 21.4, 0, 0.6, 1.4, BL, 8);
      b.cyl(0, 22.4, 0, 0.04, 0.04, 1.2, 0x3a3a3c, 4);
      b.add(new THREE.ConeGeometry(0.3, 1.1, 3), 0xd0b050, 0.55, 22.6, 0, 0, 0, -Math.PI / 2, false, [1, 1, 0.1]);
      // an arched door with steps
      b.box(0, 1.6, 4.45, 1.6, 3, 0.2, 0x4a3220);
      b.add(new THREE.TorusGeometry(1.05, 0.22, 4, 10, Math.PI), AD, 0, 3.1, 4.5);
      for (const sx of [-1, 1]) b.box(sx * 1.05, 1.6, 4.5, 0.4, 3.1, 0.3, AD);
      for (let k = 0; k < 2; k++) b.box(0, 0.15 + k * 0.25, 5.2 - k * 0.35, 2.6 - k * 0.4, 0.25, 0.8, AD, 'walk');
      // tall arched windows in two tiers
      for (let i = 0; i < 6; i++) for (const yy of [7.2, 11.0]) {
        const a = (i / 6) * Math.PI * 2 + (yy > 9 ? 0.52 : 0);
        b.box(Math.sin(a) * 4.42, yy, Math.cos(a) * 4.42, 0.7, 1.6, 0.2, 0xffd890, false, a, true);
        b.box(Math.sin(a) * 4.5, yy + 0.95, Math.cos(a) * 4.5, 0.95, 0.3, 0.25, AD, false, a);
        b.box(Math.sin(a) * 4.5, yy - 0.9, Math.cos(a) * 4.5, 0.95, 0.15, 0.35, AD, false, a);
      }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.box(Math.sin(a) * 3.82, 15.4, Math.cos(a) * 3.82, 0.5, 1.0, 0.15, 0xffd890, false, a, true); }
    }
    b.pop();
    b.footprint(ap.x, ap.z, 7);
    const ar = face(ap.x, ap.z);
    this.spots.edda = { x: ap.x + Math.sin(ar) * 6.5, z: ap.z + Math.cos(ar) * 6.5, rot: ar };
    { const dx = ap.x + Math.sin(ar) * 5.2, dz = ap.z + Math.cos(ar) * 5.2; this.doors.push({ id: 'archive_enter', name: INTERIOR_NAMES.archive, verb: 'Enter', x: dx, y: ay, z: dz, out: ar }); }
    // ---- houses (two-storey townhouses)
    const roofs = [0x5a2a30, 0x3a4a6a, 0x6a5a40, 0x4a4a52, 0x5a2a30, 0x3a4a6a, 0x6a5a40, 0x4a4a52];
    const homes: [number, number][] = [[60, 38], [95, 36], [130, 40], [165, 38], [250, 40], [285, 38], [320, 42], [-25, 40]];
    homes.forEach(([a, r], i) => {
      const p = polar(a, r);
      if (this.terrain.roadDistanceAt(p.x, p.z) < 6 || this.blocked(p.x, p.z)) return;
      this.cottage(p.x, p.z, face(p.x, p.z), 7 + (i % 2), 6, roofs[i], i % 3 ? PLASTER : 0xd8ccb0, i % 2 ? 2 : 1);
    });
    // ---- market square with stalls, well and smithy
    const stall = (x: number, z: number, rot: number, cloth: number) => {
      const y = this.h(x, z);
      b.push(x, y, z, rot);
      for (const sx of [-1.4, 1.4]) for (const sz of [-0.9, 0.9]) b.box(sx, 1.2, sz, 0.12, 2.4, 0.12, DARKWOOD);
      b.box(0, 0.9, 0.6, 3, 0.12, 1, WOOD, 'solid');
      b.roof(0, 2.4, 0, 3.4, 2.4, 0.8, cloth);
      b.pop();
    };
    stall(HX + 6, HZ + 10, 0.3, 0x8a2a2a); stall(HX - 6, HZ + 12, -0.2, 0x2a5a8a); stall(HX + 12, HZ + 2, 1.2, 0xc0a040);
    this.spots.pell = { x: HX + 6 + Math.sin(0.3) * 2, z: HZ + 10 + Math.cos(0.3) * 2, rot: 0.3 };
    const wy = this.h(HX, HZ);
    b.push(HX, wy, HZ, 0);
    b.cyl(0, 0.5, 0, 1.4, 1.5, 1.0, 0x8a8880, 10, true);
    b.cyl(0, 1.02, 0, 1.1, 1.1, 0.04, 0x2a4a6a, 10);
    for (const s of [-1, 1]) b.box(s * 1.2, 1.8, 0, 0.15, 2.2, 0.15, DARKWOOD);
    b.box(0, 2.9, 0, 2.6, 0.15, 0.2, DARKWOOD);
    b.roof(0, 2.9, 0, 3, 2, 0.8, 0x5a2a30);
    b.pop();
    const sm = polar(330, 24);
    this.forge(sm.x, sm.z, face(sm.x, sm.z));
    this.spots.garrick = { x: sm.x + Math.sin(face(sm.x, sm.z)) * 2.5, z: sm.z + Math.cos(face(sm.x, sm.z)) * 2.5, rot: face(sm.x, sm.z) };
    this.stations.push({ id: 'station_forge_hc', kind: 'forge', x: sm.x, y: this.h(sm.x, sm.z), z: sm.z });
    this.stations.push({ id: 'station_alchemy_hc', kind: 'alchemy', x: this.spots.mirelle.x + 2, y: this.h(this.spots.mirelle.x + 2, this.spots.mirelle.z), z: this.spots.mirelle.z });
    this.stations.push({ id: 'station_cooking_hc', kind: 'cooking', x: HX + 3, y: this.h(HX + 3, HZ - 4), z: HZ - 4 });
    this.campfire(HX + 3, HZ - 4, 2);
    for (const [dx, dz] of [[8, -6], [-8, 6], [14, 14], [-14, -2], [20, -16], [-18, 20]]) this.lamp(HX + dx, HZ + dz);
    for (let i = 0; i < 6; i++) this.barrel(HX + 9 + (i % 3), HZ + 13 + Math.floor(i / 3));
    this.crate(HX - 9, HZ + 14); this.crate(HX - 10, HZ + 15.2, 0.8, 0.4);
    // guards at the gates and in the square
    const gp = (a: number, r: number) => ({ x: HX + Math.cos(a) * r, z: HZ + Math.sin(a) * r });
    this.spots.hcguard0 = { ...gp(gateE + 0.08, 50), rot: 0 };
    this.spots.hcguard1 = { ...gp(gateE - 0.08, 50), rot: 0 };
    this.spots.hcguard2 = { ...gp(gateS + 0.08, 50), rot: 0 };
    this.spots.hcguard3 = { ...gp(gateS - 0.08, 50), rot: 0 };
    this.spots.corvin = { x: HX + 14, z: HZ - 12, rot: 0 };
    this.spots.hcfolk = { x: HX, z: HZ + 4, rot: 0 };
    // practice yard with dummies by the captain
    for (let i = 0; i < 3; i++) {
      this.dummy(HX + 18 + i * 2.5, HZ - 16, 0.3);
    }
    this.chests.push({ id: 'highcrest_chest', name: 'Town Strongbox', x: KX + Math.sin(kr) * 7 + 3, y: this.h(KX + Math.sin(kr) * 7 + 3, KZ + Math.cos(kr) * 7), z: KZ + Math.cos(kr) * 7, rot: kr,
      items: [{ id: 'potion_health', qty: 1 }, { id: 'ring_highcrest', qty: 1 }], gold: 40 });
    // pale knights ride the western roads at night
    for (const [x, z] of [[-420, 70], [-470, 250], [-300, 60], [-560, 230]] as [number, number][]) this.spawns.push({ type: 'pale_knight', x, z, night: true, group: `paleroad_${x}`, leash: 60 });
    this.villagePoints.push(new THREE.Vector3(HX, 0, HZ));
    b.footprint(HX, HZ, 58);
  }

  private sunfall() {
    const SX = -170, SZ = 480;
    const b = this.b;
    const y = this.h(SX, SZ);
    b.push(SX, y, SZ, 0.4);
    b.box(0, 0.1, 0, 26, 0.4, 22, DSTONE, 'walk');
    // broken cloister walls
    const walls: [number, number, number, number, number][] = [
      [-12.6, -2, 0.8, 5, 14], [12.6, 3, 0.8, 3, 12], [-4, -10.6, 16, 6, 0.8], [8, -10.6, 6, 2.5, 0.8], [-8, 10.6, 9, 3, 0.8], [9, 10.6, 5, 4, 0.8],
    ];
    for (const [x, z, w, h, d] of walls) b.box(x, h / 2, z, w, h, d, 0xb8b0a0, 'solid');
    // collapsed bell tower
    b.box(-9, 4, -7, 4, 8, 4, 0xb8b0a0, 'solid');
    b.box(-9, 8.6, -7, 3, 1.2, 3, 0xa8a090);
    for (let i = 0; i < 6; i++) {
      const x = -6 + (i % 3) * 6, z = i < 3 ? -4 : 4;
      if (!b.model(i % 2 ? 'column_broken' : 'column', x, 0, z, i % 2 ? 3 : 6.4, i, 'circle')) b.cyl(x, i % 2 ? 1.5 : 3.2, z, 0.5, 0.55, i % 2 ? 3 : 6.4, 0xd0c8b0, 8, true);
    }
    // sun altar
    b.box(0, 0.8, -6, 3.2, 1.2, 2, 0xd8d0b8, 'walk');
    b.cyl(0, 1.5, -6, 1.0, 1.0, 0.15, 0xffd040, 12, false, true);
    b.box(0, 4, -8.5, 0.4, 6, 0.4, 0xd8d0b8);
    b.cyl(0, 7.2, -8.5, 1.4, 1.4, 0.2, 0xffd040, 12, false, true);
    b.pop();
    const ax = SX + Math.sin(0.4) * -6, az = SZ + Math.cos(0.4) * -6;
    this.pickups.push({ id: 'sunstone', item: 'sunstone', qty: 1, x: ax, y: y + 1.6, z: az });
    this.lights.push({ x: ax, y: y + 3, z: az, color: 0xffd040, intensity: 3, dist: 16, flicker: true, night: false });
    this.pickups.push({ id: 'crystal_sunfall', item: 'heart_crystal', qty: 1, x: SX - 9 * Math.cos(0.4) - 7 * Math.sin(0.4), y: y + 9.3, z: SZ + 9 * Math.sin(0.4) - 7 * Math.cos(0.4) });
    this.pickups.push({ id: 'page_sunfall', item: 'legend_page', qty: 1, x: SX + 8, y: y + 0.45, z: SZ + 4 });
    this.chests.push({ id: 'sunfall_chest', name: 'Monk\'s Reliquary', x: SX + 6, y: y + 0.3, z: SZ - 6, rot: 0.4,
      items: [{ id: 'sunfall_staff', qty: 1 }, { id: 'potion_magicka', qty: 2 }, { id: 'tome_heal', qty: 1 }], gold: 120 });
    // a rubble stair to the bell tower top for the crystal
    b.push(SX, y, SZ, 0.4);
    for (let i = 0; i < 17; i++) b.box(-9, 9.15 - i * 0.54 - 0.25, -4.75 + i * 0.6, 2.2, 0.5, 0.62, 0xa8a090, 'walk');
    b.pop();
    const S = (type: EnemyType, dx: number, dz: number, extra: Partial<SpawnSpec> = {}) => this.spawns.push({ type, x: SX + dx, z: SZ + dz, group: 'sunfall', leash: 35, ...extra });
    S('sun_warden', 0, -2, { unique: 'sun_warden' });
    S('ghost', 6, 4); S('ghost', -6, 5); S('skeleton', 9, -3); S('skeleton_archer', -10, 6); S('wight', 4, 8);
    b.footprint(SX, SZ, 20);
  }

  private thornwallKeep() {
    const TX = 520, TZ = -430;
    const b = this.b;
    const y = this.h(TX, TZ);
    // ruined curtain walls around a gate cut into the mountain
    b.push(TX, y, TZ, 0.3);
    b.add(new THREE.IcosahedronGeometry(14, 1), 0x7a7874, 0, 0, -16, 0, 0, 0, false, [1.5, 1.1, 1]);
    b.box(0, 5, -2, 14, 10, 3, 0x8a8478, 'solid');
    for (const s of [-1, 1]) {
      b.cyl(s * 8, 7, -2, 2.6, 2.9, 14, 0x8a8478, 10, true);
      b.box(s * 8, 14.6, -2, 3.4, 1.2, 3.4, 0x7a7468);
      b.box(s * 15, 2.2, 2, 10, 4.4, 1.4, 0x8a8478, 'solid');
    }
    b.box(0, 3, -0.45, 4.4, 6, 0.2, 0x14120e);
    b.box(0, 2.6, -0.3, 3.2, 5.2, 0.1, 0x5a4a30);
    b.box(0, 7, -0.4, 6, 1.4, 0.5, 0xd0b050);
    b.box(0, 7, -0.12, 1.4, 1.4, 0.05, 0xffd040, false, 0, true);
    for (let i = 0; i < 4; i++) b.box(0, -0.4 + i * 0.25, 2 + (3 - i) * 0.9, 6, 0.5, 1, 0x7a7468, 'walk');
    // tattered banners
    for (const s of [-1, 1]) b.box(s * 3.4, 6, -0.4, 1.4, 4, 0.06, 0xe8d8a0);
    b.pop();
    this.b.col.addCircle(TX + Math.sin(0.3) * -16, TZ + Math.cos(0.3) * -16, 17, y - 5, y + 14);
    const dx = TX + Math.sin(0.3) * 0.2, dz = TZ + Math.cos(0.3) * 0.2;
    this.doors.push({ id: 'thornwall_enter', name: 'Thornwall Keep', verb: 'Enter', x: dx, y, z: dz });
    for (const s of [-1, 1]) {
      const fx = TX + Math.cos(0.3) * s * 4.5 + Math.sin(0.3) * 3, fz = TZ - Math.sin(0.3) * s * 4.5 + Math.cos(0.3) * 3;
      this.flame(fx, this.h(fx, fz) + 1.2, fz, 0.5);
      this.lights.push({ x: fx, y: this.h(fx, fz) + 2, z: fz, color: 0xffd060, intensity: 2.2, dist: 12, flicker: true, night: false });
      this.b.push(fx, this.h(fx, fz), fz, 0);
      this.b.cyl(0, 0.6, 0, 0.4, 0.5, 1.2, DSTONE, 6, true);
      this.b.pop();
    }
    for (let i = 0; i < 14; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(10, 26);
      const x = TX + Math.cos(a) * r, z = TZ + Math.sin(a) * r;
      if (z < TZ - 6) continue;
      b.rock(x, this.h(x, z), z, this.rng.range(0.6, 1.6), 0x8a8478);
    }
    const S = (type: EnemyType, ddx: number, ddz: number) => this.spawns.push({ type, x: TX + ddx, z: TZ + ddz, group: 'thornwallgate', leash: 35 });
    S('pale_knight', -6, 12); S('pale_knight', 6, 14); S('skeleton_archer', 0, 20); S('ghost', -12, 18);
    b.footprint(TX, TZ, 24);
  }

  private mirefen() {
    const MX = 540, MZ = 10;
    const b = this.b;
    // stagnant pools, reeds and drowned trees
    for (let i = 0; i < 9; i++) {
      const a = i * 0.9, r = 6 + (i % 4) * 5;
      const x = MX + Math.cos(a) * r, z = MZ + Math.sin(a) * r, y = this.h(x, z);
      b.push(x, y, z, a);
      b.cyl(0, 0.03, 0, 3 + (i % 3), 3 + (i % 3), 0.06, 0x2a3a26, 10);
      for (let k = 0; k < 6; k++) b.box(Math.cos(k) * (3 + (i % 3)), 0.6, Math.sin(k * 1.7) * 2.6, 0.06, 1.2, 0.06, 0x6a7a3a);
      b.pop();
    }
    for (let i = 0; i < 12; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(8, 32);
      const x = MX + Math.cos(a) * r, z = MZ + Math.sin(a) * r, y = this.h(x, z);
      b.push(x, y, z, a);
      b.cyl(0, 2.5, 0, 0.2, 0.35, 5, 0x3a3428, 5, true);
      b.add(boxGeo(0.1, 1.6, 0.1), 0x3a3428, 0.4, 4, 0, 0, 0, -0.8);
      b.add(boxGeo(0.1, 1.2, 0.1), 0x3a3428, -0.3, 3.4, 0.2, 0.4, 0, 0.9);
      b.pop();
    }
    // the hag's hut on stilts
    const hx = MX - 4, hz = MZ - 12, hy = this.h(hx, hz);
    b.push(hx, hy, hz, 0.5);
    for (const sx of [-1.8, 1.8]) for (const sz of [-1.8, 1.8]) b.box(sx, 1.2, sz, 0.25, 2.4, 0.25, 0x3a3020);
    b.box(0, 2.5, 0, 4.4, 0.2, 4.4, 0x4a3a28, 'walk');
    b.box(0, 3.9, 0, 3.8, 2.6, 3.8, 0x5a4a30, 'solid');
    b.roof(0, 5.2, 0, 4.4, 4.6, 2, 0x5a6a3a);
    b.box(0, 3.6, 1.95, 1, 1.8, 0.1, 0x1a1408);
    for (let i = 0; i < 5; i++) b.box(0, 0.2 + i * 0.5, 2.6 + (4 - i) * 0.55, 1.2, 0.15, 0.5, 0x4a3a28, 'walk');
    b.cyl(1.4, 3.0, 2.0, 0.3, 0.25, 0.5, 0x2a2a2e, 8);
    b.pop();
    this.lights.push({ x: hx, y: hy + 4.5, z: hz + 2.5, color: 0x80ff60, intensity: 2.5, dist: 14, flicker: true, night: false });
    this.chests.push({ id: 'hag_chest', name: 'Hag\'s Cauldron Stash', x: hx + 1, y: hy + 2.6, z: hz - 0.5, rot: 0.5,
      items: [{ id: 'potion_health_grand', qty: 2 }, { id: 'bog_moss', qty: 4 }, { id: 'potion_shadow', qty: 1 }, { id: 'amethyst', qty: 2 }], gold: 95 });
    this.pickups.push({ id: 'crystal_mirefen', item: 'heart_crystal', qty: 1, x: MX + 14, y: this.h(MX + 14, MZ + 12) + 0.1, z: MZ + 12 });
    this.pickups.push({ id: 'page_mirefen', item: 'legend_page', qty: 1, x: MX + 6, y: this.h(MX + 6, MZ - 18) + 0.1, z: MZ - 18 });
    let moss = 0;
    for (let i = 0; i < 60 && moss < 10; i++) {
      const a = this.rng.range(0, Math.PI * 2), r = this.rng.range(6, 34);
      const x = MX + Math.cos(a) * r, z = MZ + Math.sin(a) * r;
      if (this.blocked(x, z)) continue;
      this.pickups.push({ id: `bogmoss_${moss++}`, item: 'bog_moss', qty: 1, x, y: this.h(x, z), z });
    }
    const S = (type: EnemyType, ddx: number, ddz: number, extra: Partial<SpawnSpec> = {}) => this.spawns.push({ type, x: MX + ddx, z: MZ + ddz, group: 'mirefen', leash: 40, ...extra });
    S('mire_hag', -4, -6, { unique: 'morwen' });
    S('bog_lurker', 10, 6); S('bog_lurker', -14, 10); S('zombie', 4, 14); S('zombie', -8, -2); S('zombie', 16, -8);
    b.footprint(MX - 4, MZ - 12, 6);
  }

  private blackwater() {
    const BX = -300, BZ = 480;
    const b = this.b;
    // a smugglers' den under a rocky overhang
    const y = this.h(BX, BZ);
    b.push(BX, y, BZ, -0.5);
    b.add(new THREE.IcosahedronGeometry(10, 1), 0x6a6460, 0, 1, -12, 0, 0, 0, false, [1.6, 0.9, 1]);
    b.box(0, 4.5, -4, 16, 0.6, 6, 0x5a5450);
    for (const sx of [-6, 0, 6]) b.box(sx, 2.2, -1.5, 0.35, 4.4, 0.35, DARKWOOD, 'solid');
    b.box(0, 0.05, -2, 16, 0.1, 8, 0x4a4038);
    b.pop();
    this.b.col.addCircle(BX + Math.sin(-0.5) * -12, BZ + Math.cos(-0.5) * -12, 13, y - 4, y + 9);
    this.tent(BX + 8, BZ + 4, 0.8, 0x2a2a3a);
    this.tent(BX - 8, BZ + 6, -0.6, 0x2a2a3a);
    this.campfire(BX, BZ + 6, 3);
    for (let i = 0; i < 8; i++) this.crate(BX - 4 + (i % 4) * 1.1, BZ - 2 + Math.floor(i / 4) * 1.1, 1, i * 0.3);
    for (let i = 0; i < 5; i++) this.barrel(BX + 4 + (i % 2) * 1.1, BZ - 3 + i * 0.9);
    this.palisade(BX, BZ + 2, 20, [Math.atan2(410 - BZ, -360 - BX)], 0.16, 2.8);
    this.chests.push({ id: 'smuggler_chest', name: 'Contraband Chest', x: BX - 2, y, z: BZ - 4, rot: -0.5,
      items: [{ id: 'mead', qty: 6 }, { id: 'potion_shadow', qty: 2 }, { id: 'amethyst', qty: 1 }, { id: 'ruby', qty: 1 }, { id: 'steel_arrow', qty: 25 }], gold: 180 });
    this.pickups.push({ id: 'page_blackwater', item: 'legend_page', qty: 1, x: BX + 2, y: this.h(BX + 2, BZ - 3) + 0.9, z: BZ - 3 });
    const S = (type: EnemyType, ddx: number, ddz: number, extra: Partial<SpawnSpec> = {}) => this.spawns.push({ type, x: BX + ddx, z: BZ + ddz, group: 'smugglers', leash: 35, ...extra });
    S('smuggler_captain', 0, 0, { unique: 'black_tam' });
    S('smuggler', 5, 8); S('smuggler', -6, 9); S('smuggler', 9, -1); S('smuggler', -9, 1); S('bandit_archer', 0, 14); S('bandit_archer', 12, 10);
    b.footprint(BX, BZ, 22);
  }

  private warcamp() {
    const WX = -520, WZ = -330;
    const b = this.b;
    this.palisade(WX, WZ, 30, [Math.atan2(-280 - WZ, -430 - WX)], 0.14, 4.2);
    // hide tents and a great war-tent
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5, r = 18;
      this.tent(WX + Math.cos(a) * r, WZ + Math.sin(a) * r, -a, 0x6a4a3a);
    }
    const gy = this.h(WX, WZ - 10);
    b.push(WX, gy, WZ - 10, 0);
    b.cone(0, 3, 0, 6, 6, 0x5a3a2a, 8);
    b.box(0, 1.2, 5.6, 2, 2.4, 0.3, 0x1a1008);
    b.box(0, 6.4, 0, 0.2, 2, 0.2, DARKWOOD);
    b.box(0.6, 6.8, 0, 1.2, 0.8, 0.05, 0x8a1a1a);
    b.pop();
    this.b.col.addCircle(WX, WZ - 10, 5.5, gy - 1, gy + 6);
    // skull poles and a war drum
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, x = WX + Math.cos(a) * 9, z = WZ + Math.sin(a) * 9, y = this.h(x, z);
      b.push(x, y, z, a);
      b.box(0, 1.6, 0, 0.3, 3.2, 0.3, 0x4a3020, 'solid');
      b.box(0, 3.4, 0, 0.45, 0.45, 0.45, 0xe8e0c8);
      b.box(0, 2.8, 0, 1.1, 0.14, 0.14, 0x4a3020);
      b.pop();
    }
    const dy = this.h(WX + 6, WZ + 2);
    b.push(WX + 6, dy, WZ + 2, 0);
    b.cyl(0, 0.7, 0, 1.1, 1.0, 1.4, 0x6a4a2a, 10, true);
    b.cyl(0, 1.42, 0, 1.12, 1.12, 0.04, 0xd8c8a0, 10);
    b.pop();
    this.campfire(WX, WZ + 4, 3.5);
    this.chests.push({ id: 'warcamp_chest', name: 'Gorebrand Plunder', x: WX + 3, y: gy, z: WZ - 13, rot: 0,
      items: [{ id: 'orcish_helmet', qty: 1 }, { id: 'steel_ingot', qty: 4 }, { id: 'potion_health', qty: 2 }, { id: 'gold_ingot', qty: 1 }], gold: 160 });
    this.pickups.push({ id: 'crystal_warcamp', item: 'heart_crystal', qty: 1, x: WX - 4, y: gy + 0.1, z: WZ - 14 });
    this.pickups.push({ id: 'page_warcamp', item: 'legend_page', qty: 1, x: WX + 7, y: dy + 1.5, z: WZ + 2 });
    const S = (type: EnemyType, ddx: number, ddz: number, extra: Partial<SpawnSpec> = {}) => this.spawns.push({ type, x: WX + ddx, z: WZ + ddz, group: 'warcamp', leash: 40, ...extra });
    S('orc_warlord', 0, -4, { unique: 'ugrak' });
    S('orc', 8, 6); S('orc', -8, 6); S('orc', 12, -6); S('orc', -12, -4); S('orc', 2, 14);
    S('goblin', -5, 12); S('goblin_shaman', 6, 12);
    // a raiding party out near Highcrest's farms
    this.spawns.push({ type: 'orc', x: -560, z: 20, group: 'orcraid', leash: 40 });
    this.spawns.push({ type: 'orc', x: -566, z: 26, group: 'orcraid', leash: 40 });
    b.footprint(WX, WZ, 32);
  }

  private wennCamp() {
    const CX = -40, CZ = -470;
    const y = this.h(CX, CZ);
    this.tent(CX + 3, CZ - 2, 0.4, 0x7a6a5a);
    const b = this.b;
    b.push(CX - 1, y, CZ + 1, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.rock(Math.cos(a) * 0.7, 0.1, Math.sin(a) * 0.7, 0.2, 0x4a4a4a, false); }
    b.box(0, 0.05, 0, 1, 0.1, 1, 0x1a1a1a);
    b.box(2, 0.15, 2, 1.6, 0.3, 0.6, 0x8a7a6a);
    b.pop();
    this.pickups.push({ id: 'wenn_journal', item: 'wenn_journal', qty: 1, x: CX + 1, y: y + 0.35, z: CZ + 3 });
    this.pickups.push({ id: 'page_wenncamp', item: 'legend_page', qty: 1, x: CX + 4, y: y + 0.1, z: CZ + 1 });
    this.chests.push({ id: 'wenn_pack', name: 'Wenn\'s Pack', x: CX + 5, y, z: CZ - 1, rot: 0.4, items: [{ id: 'long_bow', qty: 1 }, { id: 'steel_arrow', qty: 20 }, { id: 'antlers', qty: 1 }], gold: 25 });
    for (const [dx, dz] of [[10, 6], [-8, 9], [6, -10], [-12, -4]]) this.spawns.push({ type: 'ice_wolf', x: CX + dx, z: CZ + dz, group: 'wennwolves', leash: 40 });
    b.footprint(CX, CZ, 8);
  }
}
