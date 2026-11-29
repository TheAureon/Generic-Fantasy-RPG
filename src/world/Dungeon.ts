import * as THREE from 'three';
import { Builder } from './Builder';
import type { Collision, BoxCollider } from './Collision';
import type { ChestSpec, DoorSpec, LightSpec, PickupSpec, SpawnSpec } from './Structures';
import type { EnemyType } from '../data/enemies';
import { hash2 } from '../core/math';
import { boxGeo, mat, mesh } from '../render/Materials';

/** Hollowpeak Barrow. Tile = 4m. Row 0 is the far north end. */
const MAP = [
  '#########################',
  '##########XaH.L##########',
  '#########.......#########',
  '#########..P...P..#######',
  '########T.........T######',
  '#########..P...P..#######',
  '##########.......########',
  '#############D###########',
  '############...##########',
  '#######...T#...##..C#####',
  '#######.S.......W..K#####',
  '#######...#####....######',
  '######..T##   ##.A.######',
  '######..###   ###..######',
  '######.c..#   #..c.######',
  '#####..S..#####..S.T#####',
  '#####c....P...P....c#####',
  '#####..A.........W..#####',
  '#####...T..c.c..T...#####',
  '###########...###########',
  '###########.S.###########',
  '###########...###########',
  '##########T...T##########',
  '###########...###########',
  '###########.E.###########',
  '#########################',
];

export const DUNGEON_ORIGIN = new THREE.Vector3(2000, 0, 0);
const T = 4;
const WALL_H = 6;

export class Dungeon {
  group = new THREE.Group();
  chests: ChestSpec[] = [];
  spawns: SpawnSpec[] = [];
  pickups: PickupSpec[] = [];
  doors: DoorSpec[] = [];
  lights: LightSpec[] = [];
  flames: THREE.Mesh[] = [];
  entry = new THREE.Vector3();
  clawDoor: { mesh: THREE.Mesh; collider: BoxCollider; pos: THREE.Vector3 } | null = null;

  constructor(private col: Collision) {}

  tile(i: number, j: number): string {
    if (j < 0 || j >= MAP.length || i < 0 || i >= MAP[0].length) return '#';
    return MAP[j][i];
  }

  pos(i: number, j: number): THREE.Vector3 {
    const W = MAP[0].length, H = MAP.length;
    return new THREE.Vector3(DUNGEON_ORIGIN.x + (i - W / 2 + 0.5) * T, DUNGEON_ORIGIN.y, DUNGEON_ORIGIN.z + (j - H / 2 + 0.5) * T);
  }

  build() {
    const b = new Builder(this.col);
    const W = MAP[0].length, H = MAP.length;
    const Y = DUNGEON_ORIGIN.y;
    const solid = (c: string) => c === '#' || c === ' ';
    // single walkable floor across the whole dungeon
    const c0 = this.pos(0, 0), c1 = this.pos(W - 1, H - 1);
    const cx = (c0.x + c1.x) / 2, cz = (c0.z + c1.z) / 2;
    this.col.addBox(cx, cz, W * T, H * T, 0, Y - 2, Y, true);
    const S = (type: EnemyType, p: THREE.Vector3, unique?: string) =>
      this.spawns.push({ type, x: p.x, z: p.z, y: Y, indoor: true, unique, group: `barrow_${type}_${Math.round(p.x)}_${Math.round(p.z)}`, leash: 30 });

    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const c = this.tile(i, j);
        const p = this.pos(i, j);
        if (solid(c)) {
          // only build walls that border open space
          let border = false;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            if (!solid(this.tile(i + di, j + dj))) border = true;
          }
          if (border) {
            const shade = 0.36 + hash2(i, j, 4) * 0.1;
            const col = new THREE.Color(shade, shade * 0.98, shade * 0.92).getHex();
            b.box(p.x, Y + WALL_H / 2, p.z, T, WALL_H, T, col, 'solid');
            // stone block detail
            b.box(p.x, Y + 1.0, p.z, T + 0.15, 0.3, T + 0.15, 0x3a3834);
          }
          continue;
        }
        // floor tile
        const fs = 0.28 + hash2(i, j, 1) * 0.08;
        b.box(p.x, Y - 0.1, p.z, T, 0.2, T, new THREE.Color(fs, fs * 0.95, fs * 0.88).getHex());
        // ceiling
        b.box(p.x, Y + WALL_H + 0.1, p.z, T, 0.2, T, 0x2a2826);
        switch (c) {
          case 'E':
            this.entry.copy(p).add(new THREE.Vector3(0, 0, -T));
            this.doors.push({ id: 'barrow_exit', name: 'Hollowpeak Barrow Exit', verb: 'Leave', x: p.x, y: Y, z: p.z + 1.5, indoor: true });
            b.box(p.x, Y + 1.6, p.z + T / 2 - 0.2, 2.6, 3.2, 0.3, 0x4a3a2a);
            b.box(p.x, Y + 3.5, p.z + T / 2 - 0.2, 3.2, 0.6, 0.5, 0x5a5a5a);
            break;
          case 'T': {
            // torch on the nearest wall
            let tx = p.x, tz = p.z;
            for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              if (solid(this.tile(i + di, j + dj))) { tx = p.x + di * (T / 2 - 0.2); tz = p.z + dj * (T / 2 - 0.2); break; }
            }
            b.box(tx, Y + 2.4, tz, 0.15, 0.6, 0.15, 0x4a3220);
            this.flame(tx, Y + 2.7, tz);
            this.lights.push({ x: tx, y: Y + 3.2, z: tz, color: 0xff8a40, intensity: 4, dist: 18, flicker: true, night: false, indoor: true });
            break;
          }
          case 'P':
            b.cyl(p.x, Y + WALL_H / 2, p.z, 0.7, 0.8, WALL_H, 0x5a5854, 8, true);
            break;
          case 'c':
            b.box(p.x, Y + 0.5, p.z, 1.2, 1.0, 2.4, 0x5a5650, 'walk');
            b.box(p.x, Y + 1.05, p.z, 1.3, 0.15, 2.5, 0x6a6660);
            S('skeleton', p.clone().add(new THREE.Vector3(1.5, 0, 0)));
            break;
          case 'S': S('skeleton', p); break;
          case 'A': S('skeleton_archer', p); break;
          case 'W': S('wight', p); break;
          case 'L': S('barrow_lord', p, 'barrow_lord'); break;
          case 'C':
            this.chests.push({ id: 'barrow_chest1', name: 'Burial Urn', x: p.x, y: Y, z: p.z, rot: 0, indoor: true,
              items: [{ id: 'potion_health', qty: 1 }, { id: 'potion_magicka', qty: 1 }, { id: 'steel_helmet', qty: 1 }], gold: 45 });
            break;
          case 'K':
            this.chests.push({ id: 'barrow_keychest', name: 'Ornate Chest', x: p.x, y: Y, z: p.z, rot: Math.PI / 2, indoor: true,
              items: [{ id: 'barrow_key', qty: 1 }, { id: 'potion_health_minor', qty: 2 }, { id: 'tome_stoneskin', qty: 1 }], gold: 30 });
            break;
          case 'X':
            this.chests.push({ id: 'barrow_bosschest', name: 'Lord\'s Sarcophagus Hoard', x: p.x, y: Y, z: p.z, rot: 0, indoor: true,
              items: [{ id: 'runic_blade', qty: 1 }, { id: 'gold_ingot', qty: 2 }, { id: 'potion_regen', qty: 1 }], gold: 220 });
            break;
          case 'a':
            b.box(p.x, Y + 0.6, p.z, 1.6, 1.2, 1.2, 0x6a6660, 'walk');
            b.box(p.x, Y + 1.25, p.z, 1.0, 0.1, 0.6, 0xff6020, false, 0, true);
            this.pickups.push({ id: 'ember_amulet', item: 'amulet_ember', qty: 1, x: p.x, y: Y + 1.3, z: p.z, indoor: true });
            this.lights.push({ x: p.x, y: Y + 2.5, z: p.z, color: 0xff6020, intensity: 3, dist: 14, flicker: true, night: false, indoor: true });
            break;
          case 'H':
            this.pickups.push({ id: 'crystal_barrow', item: 'heart_crystal', qty: 1, x: p.x, y: Y, z: p.z, indoor: true });
            break;
          case 'D': {
            const dm = mesh(boxGeo(T, WALL_H, 0.6), mat(0x6a5a40), p.x, Y + WALL_H / 2, p.z);
            const claw = mesh(boxGeo(1.4, 1.4, 0.1), mat(0xd0b050), 0, 0.5, 0.36);
            dm.add(claw);
            this.group.add(dm);
            const collider = this.col.addBox(p.x, p.z, T, 0.6, 0, Y, Y + WALL_H, false);
            this.clawDoor = { mesh: dm, collider, pos: p.clone() };
            this.doors.push({ id: 'claw_door', name: 'Claw Door', verb: 'Open', x: p.x, y: Y, z: p.z + 1.2, indoor: true });
            break;
          }
        }
      }
    }
    // bones and urns
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (this.tile(i, j) !== '.' || hash2(i, j, 8) > 0.12) continue;
      const p = this.pos(i, j);
      b.cyl(p.x + 1.2, Y + 0.4, p.z + 1.2, 0.3, 0.4, 0.8, 0x7a5a40, 6, true);
    }
    this.group.add(b.build());
    this.group.visible = false;
  }

  private flame(x: number, y: number, z: number) {
    const f = mesh(new THREE.ConeGeometry(0.18, 0.5, 5), mat(0xff8030, { emissive: 0xff6010 }), x, y, z, false);
    f.userData.base = 0.5;
    this.group.add(f);
    this.flames.push(f);
  }

  openClawDoor() {
    if (!this.clawDoor) return;
    this.clawDoor.collider.disabled = true;
    this.clawDoor.mesh.visible = false;
  }
}
