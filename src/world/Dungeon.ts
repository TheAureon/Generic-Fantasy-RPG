import * as THREE from 'three';
import { Builder, SURF } from './Builder';
import type { Collision, BoxCollider } from './Collision';
import type { ChestSpec, DoorSpec, LightSpec, PickupSpec, SpawnSpec } from './Structures';
import type { EnemyType } from '../data/enemies';
import type { ItemStack } from '../game/types';
import { hash2 } from '../core/math';
import type { BreakSpec } from '../game/Breakables';
import { boxGeo, mat, mesh } from '../render/Materials';

/**
 * Tile-map dungeons. Tile = 4 m, row 0 is the far north end.
 * Legend: # wall, . floor, E exit, T torch, P pillar, c coffin (+skeleton), O ritual circle,
 * D claw door, a altar with relic; letters in `enemies` / `chests` / `pickups` per dungeon.
 */
export interface DungeonDef {
  id: string;
  name: string;
  origin: THREE.Vector3;
  map: string[];
  wall: [number, number, number];
  floor: [number, number, number];
  torch: number;
  enemies: Record<string, { type: EnemyType; unique?: string }>;
  chests: Record<string, { id: string; name: string; rot?: number; items: ItemStack[]; gold: number }>;
  pickups: Record<string, { id: string; item: string; altar?: boolean; light?: number }>;
  /** ore veins you can mine, by map letter */
  veins?: Record<string, 'iron_ore' | 'silver_ore' | 'gold_ore'>;
  /** raw cave rock instead of dressed stone */
  rough?: boolean;
}

export const BARROW: DungeonDef = {
  id: 'barrow', name: 'Hollowpeak Barrow', origin: new THREE.Vector3(2000, 0, 0),
  wall: [0.36, 0.98, 0.92], floor: [0.28, 0.95, 0.88], torch: 0xff8a40,
  map: [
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
  ],
  enemies: { S: { type: 'skeleton' }, A: { type: 'skeleton_archer' }, W: { type: 'wight' }, L: { type: 'barrow_lord', unique: 'barrow_lord' } },
  chests: {
    C: { id: 'barrow_chest1', name: 'Burial Urn', items: [{ id: 'potion_health', qty: 1 }, { id: 'potion_magicka', qty: 1 }, { id: 'steel_helmet', qty: 1 }], gold: 45 },
    K: { id: 'barrow_keychest', name: 'Ornate Chest', rot: Math.PI / 2, items: [{ id: 'barrow_key', qty: 1 }, { id: 'potion_health_minor', qty: 2 }, { id: 'tome_stoneskin', qty: 1 }], gold: 30 },
    X: { id: 'barrow_bosschest', name: 'Lord\'s Sarcophagus Hoard', items: [{ id: 'runic_blade', qty: 1 }, { id: 'gold_ingot', qty: 2 }, { id: 'potion_regen', qty: 1 }], gold: 220 },
  },
  pickups: { a: { id: 'ember_amulet', item: 'amulet_ember', altar: true, light: 0xff6020 }, H: { id: 'crystal_barrow', item: 'heart_crystal' } },
};

export const CRYPT: DungeonDef = {
  id: 'crypt', name: 'The Sunken Crypt', origin: new THREE.Vector3(2200, 0, 0),
  wall: [0.3, 1.0, 1.08], floor: [0.24, 0.98, 1.05], torch: 0x60c0ff,
  map: [
    '########################',
    '#####X..V..H############',
    '#####......#############',
    '####T.O...O.T###########',
    '#####.......############',
    '######..c..#############',
    '#######...##############',
    '#######.G.###...C.######',
    '###..........Z...#######',
    '###.Z.###T##.###..######',
    '###...########...G.#####',
    '###.T.########.....#####',
    '###...####.....Z..T#####',
    '###.C.####.c..c...######',
    '######...........#######',
    '#########...Z...########',
    '##########.....#########',
    '##########T...T#########',
    '###########...##########',
    '###########.E.##########',
    '########################',
  ],
  enemies: { Z: { type: 'zombie' }, G: { type: 'ghost' }, S: { type: 'skeleton' }, V: { type: 'vessa', unique: 'vessa' } },
  chests: {
    C: { id: 'crypt_chest', name: 'Mouldering Chest', items: [{ id: 'potion_magicka', qty: 2 }, { id: 'capcrown', qty: 3 }, { id: 'tome_lightning', qty: 1 }], gold: 60 },
    X: { id: 'crypt_bosschest', name: 'Vessa\'s Reliquary', items: [{ id: 'gravestaff', qty: 1 }, { id: 'ring_warding', qty: 1 }, { id: 'potion_regen', qty: 2 }, { id: 'amethyst', qty: 2 }], gold: 260 },
  },
  pickups: { H: { id: 'crystal_crypt', item: 'heart_crystal' } },
};

export const THORNWALL: DungeonDef = {
  id: 'thornwall', name: 'Thornwall Keep', origin: new THREE.Vector3(2400, 0, 0),
  wall: [0.4, 0.96, 0.86], floor: [0.3, 0.95, 0.85], torch: 0xffc860,
  map: [
    '##########################',
    '########X....K....H#######',
    '########..P.....P..#######',
    '#######T...........T######',
    '########..P..O..P..#######',
    '#########.........########',
    '############...###########',
    '####...#####.N.#####...###',
    '###.g..T####...####T..C.##',
    '###.....................##',
    '###..N..P....P....P..N..##',
    '###.....................##',
    '####..######...######..###',
    '#####.####  #.S.# ####.###',
    '#####.####  #...# ####.###',
    '####...###  #.N.# ###...##',
    '####.A.###  #...# ###.A.##',
    '####...#######T#####...###',
    '####.c....G.......G..c.###',
    '#####..................###',
    '##########.......#########',
    '###########T...T##########',
    '############.S.###########',
    '############...###########',
    '############.E.###########',
    '##########################',
  ],
  enemies: { N: { type: 'pale_knight' }, S: { type: 'skeleton' }, A: { type: 'skeleton_archer' }, G: { type: 'ghost' }, K: { type: 'pale_king', unique: 'pale_king' } },
  chests: {
    C: { id: 'thornwall_chest', name: 'Knight\'s Coffer', items: [{ id: 'potion_health', qty: 2 }, { id: 'steel_arrow', qty: 20 }, { id: 'highcrest_armor', qty: 1 }], gold: 90 },
    X: { id: 'thornwall_bosschest', name: 'Treasury of the Sun Knights', items: [{ id: 'gold_ingot', qty: 3 }, { id: 'potion_regen', qty: 2 }, { id: 'ruby', qty: 2 }, { id: 'tome_holylight', qty: 1 }], gold: 400 },
  },
  pickups: { H: { id: 'crystal_thornwall', item: 'heart_crystal' }, g: { id: 'page_thornwall', item: 'legend_page' } },
};

const T = 4;
const WALL_H = 6;

export class Dungeon {
  group = new THREE.Group();
  chests: ChestSpec[] = [];
  spawns: SpawnSpec[] = [];
  pickups: PickupSpec[] = [];
  breakables: BreakSpec[] = [];
  doors: DoorSpec[] = [];
  lights: LightSpec[] = [];
  flames: THREE.Mesh[] = [];
  entry = new THREE.Vector3();
  veins: { ore: 'iron_ore' | 'silver_ore' | 'gold_ore'; x: number; y: number; z: number }[] = [];
  clawDoor: { mesh: THREE.Mesh; collider: BoxCollider; pos: THREE.Vector3 } | null = null;

  constructor(private col: Collision, public def: DungeonDef = BARROW) {}

  get map() { return this.def.map; }

  tile(i: number, j: number): string {
    const M = this.map;
    if (j < 0 || j >= M.length || i < 0 || i >= M[0].length) return '#';
    return M[j][i];
  }

  pos(i: number, j: number): THREE.Vector3 {
    const W = this.map[0].length, H = this.map.length, O = this.def.origin;
    return new THREE.Vector3(O.x + (i - W / 2 + 0.5) * T, O.y, O.z + (j - H / 2 + 0.5) * T);
  }

  build() {
    const d = this.def;
    const b = new Builder(this.col);
    const W = this.map[0].length, H = this.map.length;
    const Y = d.origin.y;
    const solid = (c: string) => c === '#' || c === ' ';
    const c0 = this.pos(0, 0), c1 = this.pos(W - 1, H - 1);
    this.col.addBox((c0.x + c1.x) / 2, (c0.z + c1.z) / 2, W * T, H * T, 0, Y - 2, Y, true);
    const S = (type: EnemyType, p: THREE.Vector3, unique?: string) =>
      this.spawns.push({ type, x: p.x, z: p.z, y: Y, indoor: true, unique, group: `${d.id}_${type}_${Math.round(p.x)}_${Math.round(p.z)}`, leash: 30 });

    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const c = this.tile(i, j);
        const p = this.pos(i, j);
        if (solid(c)) {
          let border = false;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (!solid(this.tile(i + di, j + dj))) border = true;
          if (border) {
            const shade = d.wall[0] + hash2(i, j, 4) * 0.1;
            const wc = new THREE.Color(shade, shade * d.wall[1], shade * d.wall[2]).getHex();
            if (d.rough) {
              // hewn rock: a plain block with boulders bulging out of every open face
              b.add(new THREE.BoxGeometry(T, WALL_H, T), wc, p.x, Y + WALL_H / 2, p.z, 0, 0, 0, false, undefined, SURF.plain);
              this.col.addBox(p.x, p.z, T, T, 0, Y, Y + WALL_H, false);
              for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (solid(this.tile(i + di, j + dj))) continue;
                for (let k = 0; k < 2; k++) {
                  const h = hash2(i * 3 + k, j * 5 + di + dj * 2, 13);
                  const side = (k - 0.5) * 2 * (0.6 + h * 0.6);
                  const rr = 1.1 + h * 0.6;
                  const lc = new THREE.Color(shade * (0.9 + h * 0.2), shade * d.wall[1] * (0.9 + h * 0.2), shade * d.wall[2]).getHex();
                  b.add(new THREE.IcosahedronGeometry(rr, 0), lc, p.x + di * (T / 2 - rr * 0.45) + dj * side, Y + 0.6 + k * 2.6 + h * 1.2, p.z + dj * (T / 2 - rr * 0.45) + di * side,
                    h * 3, h * 5, k, false, [1, 1.3 + h * 0.5, 1], SURF.plain);
                }
              }
            } else {
              b.box(p.x, Y + WALL_H / 2, p.z, T, WALL_H, T, wc, 'solid');
              b.box(p.x, Y + 1.0, p.z, T + 0.15, 0.3, T + 0.15, 0x3a3834);
            }
          }
          continue;
        }
        const fs = d.floor[0] + hash2(i, j, 1) * 0.08;
        if (d.rough) {
          b.add(new THREE.BoxGeometry(T, 0.2, T), new THREE.Color(fs, fs * d.floor[1], fs * d.floor[2]).getHex(), p.x, Y - 0.1, p.z, 0, 0, 0, false, undefined, SURF.plain);
          b.add(new THREE.BoxGeometry(T, 0.2, T), 0x2a2622, p.x, Y + WALL_H + 0.1, p.z, 0, 0, 0, false, undefined, SURF.plain);
        } else {
          b.box(p.x, Y - 0.1, p.z, T, 0.2, T, new THREE.Color(fs, fs * d.floor[1], fs * d.floor[2]).getHex());
          b.box(p.x, Y + WALL_H + 0.1, p.z, T, 0.2, T, 0x2a2826);
        }
        const enemy = d.enemies[c];
        if (enemy) { S(enemy.type, p, enemy.unique); continue; }
        const chest = d.chests[c];
        if (chest) {
          this.chests.push({ id: chest.id, name: chest.name, x: p.x, y: Y, z: p.z, rot: chest.rot ?? 0, indoor: true, items: chest.items, gold: chest.gold });
          continue;
        }
        const vein = d.veins?.[c];
        if (vein) {
          // push the vein against the nearest wall so it reads as part of the rock
          let vx = p.x, vz = p.z;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (solid(this.tile(i + di, j + dj))) { vx = p.x + di * (T / 2 - 1.1); vz = p.z + dj * (T / 2 - 1.1); break; }
          this.veins.push({ ore: vein, x: vx, y: Y, z: vz });
          continue;
        }
        const pk = d.pickups[c];
        if (pk) {
          if (pk.altar) {
            b.box(p.x, Y + 0.1, p.z, 3.0, 0.2, 2.4, 0x4a4640);
            b.box(p.x, Y + 0.3, p.z, 2.4, 0.2, 1.9, 0x5a5650);
            b.box(p.x, Y + 0.75, p.z, 1.5, 0.9, 1.0, 0x6a6660, 'walk');
            b.box(p.x, Y + 1.25, p.z, 1.8, 0.14, 1.25, 0x7a766e);
            b.box(p.x, Y + 0.75, p.z + 0.51, 0.9, 0.55, 0.03, 0x4a4640);
            b.box(p.x, Y + 0.75, p.z + 0.53, 0.3, 0.3, 0.02, pk.light ?? 0xff6020, false, Math.PI / 4, true);
            b.box(p.x, Y + 1.34, p.z, 1.0, 0.04, 0.6, pk.light ?? 0xff6020, false, 0, true);
            for (const [cx, cz] of [[-0.7, -0.45], [0.7, -0.45], [-0.75, 0.4], [0.72, 0.42]]) { b.cyl(p.x + cx, Y + 1.45, p.z + cz, 0.05, 0.05, 0.25, 0xe8dcc0, 6); b.box(p.x + cx, Y + 1.63, p.z + cz, 0.04, 0.1, 0.04, 0xffd070, false, 0, true); }
          }
          this.pickups.push({ id: pk.id, item: pk.item, qty: 1, x: p.x, y: Y + (pk.altar ? 1.3 : 0), z: p.z, indoor: true });
          if (pk.light) this.lights.push({ x: p.x, y: Y + 2.5, z: p.z, color: pk.light, intensity: 3, dist: 14, flicker: true, night: false, indoor: true });
          continue;
        }
        // clay pots along the walls
        if (c === '.' && hash2(i, j, 9) < 0.09) {
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (!solid(this.tile(i + di, j + dj))) continue;
            const off = T / 2 - 0.55;
            const n = 1 + Math.floor(hash2(i, j, 10) * 3);
            for (let k = 0; k < n; k++) {
              const side = (k - (n - 1) / 2) * 0.75;
              this.breakables.push({ kind: 'pot', x: p.x + di * off + dj * side, y: Y, z: p.z + dj * off + di * side, s: 0.85 + hash2(i + k, j, 11) * 0.3, rot: k, indoor: true });
            }
            break;
          }
        }
        switch (c) {
          case 'E':
            this.entry.copy(p).add(new THREE.Vector3(0, 0, -T));
            this.doors.push({ id: `${d.id}_exit`, name: `${d.name} Exit`, verb: 'Leave', x: p.x, y: Y, z: p.z + 1.5, indoor: true });
            {
              const st = new THREE.Color(d.wall[0] * 1.3, d.wall[0] * 1.3 * d.wall[1], d.wall[0] * 1.3 * d.wall[2]).getHex();
              const zz = p.z + T / 2 - 0.2;
              for (const sx of [-1, 1]) b.box(p.x + sx * 1.5, Y + 1.6, zz, 0.5, 3.2, 0.6, st);
              b.add(new THREE.TorusGeometry(1.5, 0.27, 4, 10, Math.PI), st, p.x, Y + 3.2, zz);
              b.add(new THREE.CircleGeometry(1.25, 10, 0, Math.PI), 0x3a2a1a, p.x, Y + 3.2, zz + 0.05);
              for (let k = -2; k <= 2; k++) b.box(p.x + k * 0.5, Y + 1.6, zz + 0.04, 0.47, 3.2, 0.12, k % 2 ? 0x5a4028 : 0x4e3622);
              for (const yy of [0.6, 2.6]) b.box(p.x, Y + yy, zz + 0.12, 2.5, 0.12, 0.04, 0x2a2826);
              b.add(new THREE.TorusGeometry(0.15, 0.03, 4, 8), 0x2a2826, p.x + 0.6, Y + 1.5, zz + 0.16);
              b.box(p.x, Y + 0.08, zz - 0.5, 3.4, 0.16, 0.8, st);
              this.flame(p.x - 2.0, Y + 2.95, zz - 0.25, d.torch); this.flame(p.x + 2.0, Y + 2.95, zz - 0.25, d.torch);
              for (const sx of [-1, 1]) { b.add(new THREE.CylinderGeometry(0.17, 0.07, 0.22, 6), 0x2a2826, p.x + sx * 2.0, Y + 2.6, zz - 0.25); b.box(p.x + sx * 2.0, Y + 2.3, zz - 0.05, 0.25, 0.5, 0.06, 0x2a2826); }
            }
            break;
          case 'T': {
            let tx = p.x, tz = p.z;
            for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              if (solid(this.tile(i + di, j + dj))) { tx = p.x + di * (T / 2 - 0.2); tz = p.z + dj * (T / 2 - 0.2); break; }
            }
            {
              const nx = Math.sign(p.x - tx), nz = Math.sign(p.z - tz), IRON = 0x2a2826;
              b.push(tx, Y, tz, Math.atan2(nx, nz));
              b.box(0, 2.3, 0.02, 0.32, 0.55, 0.06, IRON); // wall plate
              b.add(new THREE.BoxGeometry(0.07, 0.07, 0.5), IRON, 0, 2.25, 0.25, -0.5, 0, 0); // arm
              b.add(new THREE.CylinderGeometry(0.17, 0.07, 0.22, 6), IRON, 0, 2.5, 0.45); // cup
              b.add(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 5), 0x4a3220, 0, 2.62, 0.45);
              b.pop();
            }
            this.flame(tx + (p.x - tx) * 0.3, Y + 2.95, tz + (p.z - tz) * 0.3, d.torch);
            this.lights.push({ x: tx, y: Y + 3.2, z: tz, color: d.torch, intensity: 4, dist: 18, flicker: true, night: false, indoor: true });
            break;
          }
          case 'P':
            {
              const pc = new THREE.Color(d.wall[0] * 1.25, d.wall[0] * 1.25 * d.wall[1], d.wall[0] * 1.25 * d.wall[2]).getHex();
              const dark = new THREE.Color(pc).multiplyScalar(0.75).getHex();
              b.box(p.x, Y + 0.25, p.z, 2.0, 0.5, 2.0, dark);
              b.box(p.x, Y + 0.65, p.z, 1.7, 0.3, 1.7, pc);
              b.cyl(p.x, Y + WALL_H / 2, p.z, 0.62, 0.7, WALL_H - 1.6, pc, 10, true);
              for (const yy of [1.1, WALL_H - 1.1]) b.cyl(p.x, Y + yy, p.z, 0.78, 0.78, 0.22, dark, 10);
              b.box(p.x, Y + WALL_H - 0.6, p.z, 1.7, 0.4, 1.7, pc);
              b.box(p.x, Y + WALL_H - 0.2, p.z, 2.1, 0.4, 2.1, dark);
              if (d.id === 'thornwall') for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; b.add(new THREE.BoxGeometry(0.7, 1.6, 0.04), 0x7a2420, p.x + Math.sin(a) * 0.72, Y + 3.6, p.z + Math.cos(a) * 0.72, 0, a, 0); b.add(new THREE.BoxGeometry(0.3, 0.3, 0.02), 0xd0b050, p.x + Math.sin(a) * 0.75, Y + 3.8, p.z + Math.cos(a) * 0.75, 0, a + Math.PI / 4, 0); }
              if (d.id === 'rimehold') for (let k = 0; k < 6; k++) { const a = k * 1.05; b.add(new THREE.ConeGeometry(0.1, 0.5 + (k % 3) * 0.25, 4), 0xc8e4f4, p.x + Math.sin(a) * 0.9, Y + WALL_H - 0.6 - (k % 3) * 0.12, p.z + Math.cos(a) * 0.9, Math.PI, 0, 0); }
            }
            break;
          case 'R': {
            // a timber pit-prop: two posts and a cap beam holding up the roof
            const ns = solid(this.tile(i - 1, j)) || solid(this.tile(i + 1, j));
            for (const s of [-1, 1]) {
              const ox = ns ? 0 : s * 1.5, oz = ns ? s * 1.5 : 0;
              b.box(p.x + ox, Y + WALL_H / 2, p.z + oz, 0.35, WALL_H, 0.35, 0x8a6038, 'solid');
            }
            b.box(p.x, Y + WALL_H - 0.4, p.z, ns ? 0.4 : 3.6, 0.4, ns ? 3.6 : 0.4, 0x7a5430);
            break;
          }
          case 'm':
            // an abandoned ore cart on a short length of rail
            for (const s of [-0.55, 0.55]) b.box(p.x + s, Y + 0.05, p.z, 0.08, 0.08, T, 0x5a5a5a);
            for (let k = 0; k < 4; k++) b.box(p.x, Y + 0.03, p.z - T / 2 + 0.5 + k, 1.5, 0.06, 0.22, 0x4a3220);
            b.box(p.x, Y + 0.65, p.z, 1.2, 0.8, 1.7, 0x5a4030, 'walk');
            b.box(p.x, Y + 1.08, p.z, 1.0, 0.1, 1.5, 0x6a5a4a);
            break;
          case 'O': {
            // glowing ritual circle
            const ring = mesh(new THREE.RingGeometry(1.2, 1.5, 16), mat(0x9040ff, { emissive: 0x6020c0 }), p.x, Y + 0.02, p.z, false);
            ring.rotation.x = -Math.PI / 2;
            this.group.add(ring);
            this.lights.push({ x: p.x, y: Y + 1.5, z: p.z, color: 0x9a50ff, intensity: 2.5, dist: 12, flicker: true, night: false, indoor: true });
            break;
          }
          case 'c':
            if (d.id === 'ironhold') break;
            {
              const st = d.id === 'crypt' ? 0x4e5a52 : d.id === 'rimehold' ? 0x7a8a96 : 0x6a645a;
              const lt = new THREE.Color(st).multiplyScalar(1.2).getHex(), dk = new THREE.Color(st).multiplyScalar(0.7).getHex();
              b.box(p.x, Y + 0.15, p.z, 1.6, 0.3, 2.8, dk);
              b.box(p.x, Y + 0.6, p.z, 1.25, 0.7, 2.45, st, 'walk');
              for (const sz of [-0.8, 0, 0.8]) for (const sx of [-1, 1]) b.box(p.x + sx * 0.63, Y + 0.6, p.z + sz, 0.03, 0.45, 0.6, dk); // carved panels
              b.box(p.x, Y + 1.03, p.z, 1.4, 0.16, 2.6, lt);
              // the effigy on the lid: a knight laid out with hands folded on a sword
              b.add(new THREE.SphereGeometry(0.2, 7, 5), lt, p.x, Y + 1.22, p.z - 0.95, 0, 0, 0, false, [1, 0.75, 1.1]);
              b.box(p.x, Y + 1.18, p.z - 0.6, 0.62, 0.14, 0.45, lt);
              b.box(p.x, Y + 1.19, p.z - 0.05, 0.55, 0.16, 0.85, lt);
              b.box(p.x, Y + 1.15, p.z + 0.65, 0.42, 0.1, 0.65, lt);
              b.box(p.x, Y + 1.3, p.z - 0.25, 0.08, 0.06, 1.1, dk);
              b.box(p.x, Y + 1.31, p.z - 0.62, 0.3, 0.06, 0.08, dk);
              b.box(p.x, Y + 1.3, p.z - 0.3, 0.26, 0.12, 0.18, lt);
              if (d.id === 'crypt') for (let k = 0; k < 3; k++) b.add(new THREE.IcosahedronGeometry(0.22, 0), 0x3a5a32, p.x + (k - 1) * 0.5, Y + 0.3 + k * 0.15, p.z + 1.1, 0, k, 0, false, [1, 0.4, 1]);
            }
            S(d.id === 'crypt' ? 'zombie' : 'skeleton', p.clone().add(new THREE.Vector3(1.5, 0, 0)));
            break;
          case 'D': {
            const dm = mesh(boxGeo(T, WALL_H, 0.6), mat(0x6a5a40), p.x, Y + WALL_H / 2, p.z);
            for (let k = -3; k <= 3; k++) dm.add(mesh(boxGeo(0.55, WALL_H - 0.3, 0.1), mat(k % 2 ? 0x5a4a32 : 0x6a5a3c), k * 0.57, -0.15, 0.33));
            for (const yy of [-2, 0.2, 2.2]) dm.add(mesh(boxGeo(T, 0.18, 0.08), mat(0x2a2826), 0, yy, 0.42));
            dm.add(mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 12), mat(0xd0b050), 0, 0.5, 0.42));
            for (let k = -1; k <= 1; k++) { const cl = mesh(new THREE.ConeGeometry(0.12, 0.8, 4), mat(0x8a6a2a), k * 0.32, 0.45 - Math.abs(k) * 0.12, 0.5); cl.rotation.z = Math.PI - k * 0.25; dm.add(cl); }
            this.group.add(dm);
            const collider = this.col.addBox(p.x, p.z, T, 0.6, 0, Y, Y + WALL_H, false);
            this.clawDoor = { mesh: dm, collider, pos: p.clone() };
            this.doors.push({ id: 'claw_door', name: 'Claw Door', verb: 'Open', x: p.x, y: Y, z: p.z + 1.2, indoor: true });
            break;
          }
        }
      }
    }
    this.dress(b);
    this.group.add(b.build());
    this.group.visible = false;
  }

  /** walls, ceilings and floors: cornices, pilasters, ribs, niches, banners, frost, rubble, bones and urns */
  private dress(b: Builder) {
    const d = this.def, Y = d.origin.y, W = this.map[0].length, H = this.map.length;
    const solid = (c: string) => c === '#' || c === ' ';
    const wallCol = (k: number) => new THREE.Color(d.wall[0] * k, d.wall[0] * k * d.wall[1], d.wall[0] * k * d.wall[2]).getHex();
    const light = wallCol(1.3), dark = wallCol(0.7), BONE = 0xd8ccb0;
    const skull = (x: number, y: number, z: number, ry: number) => {
      b.push(x, y, z, ry);
      b.add(new THREE.SphereGeometry(0.15, 7, 5), BONE, 0, 0.14, 0, 0, 0, 0, false, [1, 0.95, 1.15]);
      b.box(0, 0.04, 0.07, 0.16, 0.08, 0.14, BONE);
      for (const sx of [-1, 1]) b.add(new THREE.SphereGeometry(0.045, 5, 4), 0x141210, sx * 0.06, 0.15, 0.14);
      b.pop();
    };
    const bones = (x: number, z: number, n: number, seed: number) => {
      for (let k = 0; k < n; k++) {
        const h = hash2(seed + k, k * 3, 21), a = h * 6.28;
        b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.45 + h * 0.2, 5), BONE, x + Math.cos(a) * h * 0.5, Y + 0.05, z + Math.sin(a) * h * 0.5, Math.PI / 2, a, 0);
      }
      skull(x + 0.1, Y, z - 0.1, seed);
    };
    const urn = (x: number, y: number, z: number, s: number, col: number) => {
      const pts = [[0, 0], [0.18, 0], [0.26, 0.15], [0.3, 0.35], [0.24, 0.55], [0.14, 0.65], [0.17, 0.72], [0, 0.72]].map(([a, c]) => new THREE.Vector2(a * s, c * s));
      b.add(new THREE.LatheGeometry(pts, 8), col, x, y, z);
    };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const c = this.tile(i, j);
      if (solid(c)) continue;
      const p = this.pos(i, j);
      const hh = hash2(i, j, 31);
      // ceiling ribs every other row, carried on corbels where they meet the wall
      if (!d.rough && j % 2 === 0) {
        b.box(p.x, Y + WALL_H - 0.3, p.z, T, 0.5, 0.55, dark);
        for (const di of [-1, 1]) if (solid(this.tile(i + di, j))) b.box(p.x + di * (T / 2 - 0.25), Y + WALL_H - 0.9, p.z, 0.5, 0.7, 0.6, dark);
      }
      if (d.rough) {
        // stalactites, gravel
        if (hh < 0.3) for (let k = 0; k < 3; k++) { const h2 = hash2(i + k, j, 33); b.add(new THREE.ConeGeometry(0.15 + h2 * 0.2, 0.6 + h2 * 1.2, 5), wallCol(0.9), p.x + (h2 - 0.5) * 3, Y + WALL_H - 0.3 - h2 * 0.5, p.z + (hash2(i, j + k, 34) - 0.5) * 3, Math.PI, 0, 0); }
        for (let k = 0; k < 5; k++) { const h2 = hash2(i * 7 + k, j, 35); b.add(new THREE.IcosahedronGeometry(0.08 + h2 * 0.15, 0), wallCol(0.8 + h2 * 0.3), p.x + (h2 - 0.5) * 3.6, Y + 0.02, p.z + (hash2(i, j * 7 + k, 36) - 0.5) * 3.6, h2, h2 * 2, 0, false, [1, 0.5, 1]); }
      }
      // what lies about on the floor
      if (c === '.' && hh > 0.88) {
        const ox = p.x + (hash2(i, j, 37) - 0.5) * 2, oz = p.z + (hash2(i, j, 38) - 0.5) * 2;
        if (d.id === 'ironhold') {
          b.box(ox, Y + 0.3, oz, 0.7, 0.6, 0.7, 0x6a4a2c); b.box(ox, Y + 0.61, oz, 0.75, 0.04, 0.75, 0x4a3220);
          b.add(new THREE.BoxGeometry(0.05, 1.2, 0.05), 0x5a4030, ox + 0.5, Y + 0.5, oz, 0, 0, 0.4);
          b.add(new THREE.BoxGeometry(0.5, 0.08, 0.08), 0x3a3a3c, ox + 0.75, Y + 1.05, oz, 0, 0, 0.4);
        } else if (hh > 0.94) bones(ox, oz, 4, i * 31 + j);
        else urn(ox, Y, oz, 1.2, d.id === 'crypt' ? 0x5a6a5a : 0x8a5a3a);
      }
      if (d.id === 'crypt' && hh < 0.08) { const pd = mesh(new THREE.CircleGeometry(0.9 + hh * 6, 9), mat(0x1a2a30), p.x + (hh - 0.04) * 20, Y + 0.015, p.z, false); pd.rotation.x = -Math.PI / 2; this.group.add(pd); }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!solid(this.tile(i + di, j + dj))) continue;
        const nx = -di, nz = -dj, fx = p.x + di * T / 2, fz = p.z + dj * T / 2, ry = Math.atan2(nx, nz);
        const fh = hash2(i * 5 + di + 7, j * 5 + dj + 7, 41);
        if (d.rough) {
          if (fh < 0.12) { b.push(fx + nx * 0.3, Y, fz + nz * 0.3, ry); for (let k = 0; k < 4; k++) b.add(new THREE.IcosahedronGeometry(0.3 + k * 0.08, 0), wallCol(0.85 + k * 0.08), (k - 1.5) * 0.45, 0.15, 0.2 + (k % 2) * 0.3); b.pop(); }
          continue;
        }
        b.push(fx, Y, fz, ry);
        // base course and cornice on every face
        b.box(0, 0.25, 0.12, T, 0.5, 0.25, dark);
        b.box(0, WALL_H - 0.75, 0.15, T, 0.3, 0.3, light);
        // pilasters frame each tile of wall
        const pil = (i + j) % 2 === 0;
        if (pil) {
          b.box(-T / 2, WALL_H / 2, 0.15, 0.7, WALL_H, 0.3, light);
          b.box(-T / 2, WALL_H - 1.1, 0.25, 0.95, 0.35, 0.5, light);
          b.box(-T / 2, 0.55, 0.2, 0.9, 0.6, 0.4, dark);
        }
        if (d.id === 'barrow' || d.id === 'crypt') {
          if (fh < 0.32 && c !== 'T') {
            // a burial niche: a dark recess, a stone frame, a shelf and its dead
            b.box(0, 2.0, 0.03, 1.7, 1.1, 0.05, 0x121010);
            b.box(0, 2.6, 0.12, 2.1, 0.18, 0.22, light); b.box(0, 1.42, 0.16, 2.1, 0.14, 0.3, light);
            for (const sx of [-1, 1]) b.box(sx * 0.95, 2.0, 0.12, 0.2, 1.3, 0.22, light);
            if (fh < 0.18) { for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 5), BONE, -0.3 + k * 0.08, 1.55, 0.18, 0, 0, Math.PI / 2 + k * 0.1); b.pop(); skull(fx + nx * 0.15 + nz * 0.35, Y + 1.49, fz + nz * 0.15 - nx * 0.35, ry); b.push(fx, Y, fz, ry); }
            else { b.pop(); urn(fx + nx * 0.2, Y + 1.49, fz + nz * 0.2, 0.9, d.id === 'crypt' ? 0x5a6a5a : 0x8a5a3a); b.push(fx, Y, fz, ry); }
          }
        } else if (d.id === 'thornwall') {
          if (fh < 0.3 && c !== 'T') {
            // a hanging banner of the sun knights
            b.box(0, 4.6, 0.2, 1.6, 0.08, 0.08, 0x3a2a1a);
            b.box(0, 3.3, 0.18, 1.3, 2.6, 0.04, 0x7a2420);
            b.add(new THREE.ConeGeometry(0.65, 0.5, 3), 0x7a2420, 0, 1.85, 0.18, Math.PI, 0, 0, false, [1, 1, 0.06]);
            b.add(new THREE.CircleGeometry(0.36, 12), 0xd0b050, 0, 3.6, 0.21);
            for (let k = 0; k < 8; k++) b.add(new THREE.BoxGeometry(0.06, 0.28, 0.02), 0xd0b050, Math.sin(k * 0.785) * 0.5, 3.6 + Math.cos(k * 0.785) * 0.5, 0.21, 0, 0, -k * 0.785);
          } else if (fh > 0.82) {
            // a shield with crossed spears
            for (const s2 of [-1, 1]) b.add(new THREE.BoxGeometry(0.05, 2.4, 0.05), 0x5a4030, 0, 3.0, 0.22, 0, 0, s2 * 0.6);
            b.add(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 10), 0x8a8a90, 0, 3.0, 0.27, Math.PI / 2, 0, 0);
            b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 8), 0xd0b050, 0, 3.0, 0.3, Math.PI / 2, 0, 0);
          }
        } else if (d.id === 'duskspire') {
          if (fh < 0.3 && c !== 'T') {
            // a black banner with the lich's green sigil
            b.box(0, 4.7, 0.2, 1.5, 0.08, 0.08, 0x1a1a1a);
            b.box(0, 3.4, 0.18, 1.2, 2.5, 0.04, 0x1a1422);
            b.add(new THREE.ConeGeometry(0.6, 0.5, 3), 0x1a1422, 0, 1.97, 0.18, Math.PI, 0, 0, false, [1, 1, 0.06]);
            b.add(new THREE.TorusGeometry(0.34, 0.05, 4, 12), 0x60ff80, 0, 3.6, 0.21, 0, 0, 0, true);
            b.add(new THREE.BoxGeometry(0.06, 0.6, 0.02), 0x60ff80, 0, 3.6, 0.21, 0, 0, 0, true);
          } else if (fh > 0.75) {
            // chains hanging from the cornice, with a cage of bones
            for (const s2 of [-0.5, 0.5]) b.add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 4), 0x2a2826, s2, WALL_H - 2.2, 0.35);
            b.add(new THREE.CylinderGeometry(0.35, 0.35, 0.9, 6, 1, true), 0x2a2826, 0, WALL_H - 3.6, 0.45);
            b.add(new THREE.SphereGeometry(0.16, 6, 5), 0xd8d0b8, 0, WALL_H - 3.8, 0.45);
          } else if (fh > 0.55) {
            // a green rune burned into the stone
            b.add(new THREE.CircleGeometry(0.4, 6), 0x60ff80, 0, 2.2, 0.06, 0, 0, fh * 4, true);
          }
        } else if (d.id === 'rimehold') {
          // icicles off the cornice and frost creeping up from the floor
          for (let k = 0; k < 4; k++) { const h2 = hash2(i + k * 3, j + di * 5 + dj * 9, 43); b.add(new THREE.ConeGeometry(0.07 + h2 * 0.08, 0.4 + h2 * 0.9, 4), 0xc8e4f4, -1.5 + k + h2 * 0.4, WALL_H - 1.1 - h2 * 0.4, 0.3, Math.PI, 0, 0); }
          if (fh < 0.5) b.add(new THREE.IcosahedronGeometry(0.9, 0), 0xe0ecf4, (fh - 0.25) * 4, 0.05, 0.4, 0, fh * 6, 0, false, [1.3, 0.35, 0.7]);
        }
        b.pop();
      }
    }
  }

  private flame(x: number, y: number, z: number, color: number) {
    const f = mesh(new THREE.ConeGeometry(0.18, 0.5, 5), mat(color, { emissive: color }), x, y, z, false);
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

export const RIMEHOLD: DungeonDef = {
  id: 'rimehold', name: 'Rimehold Barrow', origin: new THREE.Vector3(2600, 0, 0),
  wall: [0.42, 1.0, 1.12], floor: [0.36, 1.0, 1.1], torch: 0x70c8ff,
  map: [
    '##########################',
    '#########X..K..H##########',
    '########..........########',
    '#######T.P..aa..P.T#######',
    '########..........########',
    '#########.N....N.#########',
    '###########....###########',
    '###########.T..###########',
    '####....####..####...C####',
    '###..N..T##....##T.N...###',
    '###.A....................#',
    '###......P...P...P..A...##',
    '####..####...O...####..###',
    '#####.####.......####.####',
    '####...###...W...###...###',
    '####.c.###########.c.A.###',
    '####...#####....###...####',
    '#####.......N.N.......####',
    '###########......#########',
    '##########T......T########',
    '###########.W..W.#########',
    '############....##########',
    '############.N..##########',
    '############.E..##########',
    '##########################',
  ],
  enemies: { N: { type: 'frost_wight' }, A: { type: 'rime_archer' }, W: { type: 'wight' }, K: { type: 'rime_king', unique: 'hrodmar' } },
  chests: {
    C: { id: 'rimehold_chest', name: 'Frozen Coffer', items: [{ id: 'potion_health', qty: 2 }, { id: 'frost_salt', qty: 3 }, { id: 'frostholm_axe', qty: 1 }], gold: 110 },
    X: { id: 'rimehold_bosschest', name: 'Hoard of the Rime Kings', items: [{ id: 'gold_ingot', qty: 3 }, { id: 'potion_regen', qty: 2 }, { id: 'amethyst', qty: 2 }, { id: 'tome_frost', qty: 1 }], gold: 450 },
  },
  pickups: { a: { id: 'heart_of_winter', item: 'heart_of_winter', altar: true, light: 0x60d0ff }, H: { id: 'crystal_rimehold', item: 'heart_crystal' } },
};

/** The lich's black tower, south of Oakvale: the end of Act III */
export const DUSKSPIRE: DungeonDef = {
  id: 'duskspire', name: 'Duskspire', origin: new THREE.Vector3(3050, 0, 0),
  wall: [0.3, 0.92, 1.18], floor: [0.22, 0.95, 1.12], torch: 0x70ff90,
  map: [
    '##########################',
    '########T....O..X..T######',
    '########.P.......P..######',
    '########.....L......######',
    '########.PN.....NP..######',
    '########T..........T######',
    '############T.T###########',
    '############.K.###########',
    '############...###########',
    '###T...................T##',
    '###...K..P...A...P..K...##',
    '###........N............##',
    '###.....####...####.....##',
    '###.c.c.#T.......T#..Nc.##',
    '###.....#....N....#.....##',
    '###..WA.#.S.....S.#.S...##',
    '###.C...#....K....#...H.##',
    '#########.P.c.c.P.########',
    '#########.........########',
    '###########.....##########',
    '###########.S.S.##########',
    '###########T...T##########',
    '###########.....##########',
    '###########..E..##########',
    '##########################',
    '##########################',
  ],
  enemies: { S: { type: 'skeleton' }, A: { type: 'skeleton_archer' }, N: { type: 'necro_acolyte' }, K: { type: 'death_knight' }, W: { type: 'wight' }, L: { type: 'malthas', unique: 'malthas' } },
  chests: {
    C: { id: 'duskspire_chest', name: 'Acolyte\'s Coffer', items: [{ id: 'potion_health', qty: 2 }, { id: 'potion_magicka', qty: 2 }, { id: 'bone_dust', qty: 4 }], gold: 160 },
    X: { id: 'duskspire_bosschest', name: 'The Lich\'s Reliquary', items: [{ id: 'gold_ingot', qty: 4 }, { id: 'amethyst', qty: 3 }, { id: 'potion_regen', qty: 2 }, { id: 'blackoath_plate', qty: 1 }], gold: 600 },
  },
  pickups: { H: { id: 'crystal_duskspire', item: 'heart_crystal' } },
};

export const IRONHOLD: DungeonDef = {
  id: 'ironhold', name: 'The Deep Halls of Ironhold', origin: new THREE.Vector3(2850, 0, 0),
  wall: [0.42, 0.86, 0.72], floor: [0.24, 0.88, 0.74], torch: 0xffa040, rough: true,
  map: [
    '############################',
    '#########X....M....#########',
    '#######T...g......g.T#######',
    '######......P...P.....######',
    '######.g............g.######',
    '#######....r....r....#######',
    '##########...R..R..#########',
    '###########........#########',
    '####3#####T...R..T####...C##',
    '###...####..........R...i.##',
    '##.s..R.....G...G.......B.##',
    '##..i...###...m....###....##',
    '###R..#####...R....######.##',
    '###.S.####.........#####2.##',
    '##....S###..B...H..####..i##',
    '##......##.........###...###',
    '###..s..###.R....R.###.r.###',
    '####.T..####......####.r..##',
    '######..........m.........##',
    '#######..i......T.....R..###',
    '##########.G..G....G..######',
    '###########..R...R..########',
    '###########.1.......########',
    '############T.....T#########',
    '#############..E..##########',
    '############################',
  ],
  enemies: { G: { type: 'goblin' }, B: { type: 'goblin_bomber' }, H: { type: 'goblin_shaman' }, r: { type: 'giant_rat' }, S: { type: 'spider' }, M: { type: 'deep_maw', unique: 'maw' } },
  chests: {
    C: { id: 'ironhold_cache', name: 'Miners\' Supply Cache', items: [{ id: 'potion_health', qty: 2 }, { id: 'iron_ingot', qty: 4 }, { id: 'steel_arrow', qty: 20 }, { id: 'bread', qty: 2 }], gold: 60 },
    X: { id: 'ironhold_hoard', name: 'The Maw\'s Midden', items: [{ id: 'gold_ore', qty: 4 }, { id: 'silver_ingot', qty: 3 }, { id: 'ruby', qty: 1 }, { id: 'potion_health_grand', qty: 1 }], gold: 320 },
  },
  pickups: { 1: { id: 'tag_1', item: 'miner_tag' }, 2: { id: 'tag_2', item: 'miner_tag' }, 3: { id: 'tag_3', item: 'miner_tag' } },
  veins: { i: 'iron_ore', s: 'silver_ore', g: 'gold_ore' },
};

/** the walk-in building interiors, on a 60 m grid from x = 1000 (see Interiors.ts) */
export const INTERIOR_IDS = ['boar', 'elder', 'apothecary', 'keep', 'temple', 'archive', 'longhouse', 'cottage', 'townhouse'] as const;
export type InteriorId = (typeof INTERIOR_IDS)[number];
const IX0 = 1000, ISTEP = 60;
export const interiorX = (id: InteriorId) => IX0 + INTERIOR_IDS.indexOf(id) * ISTEP;
export function interiorAt(x: number): InteriorId | null {
  if (x < IX0 - 30 || x > IX0 + ISTEP * INTERIOR_IDS.length - 30) return null;
  return INTERIOR_IDS[Math.max(0, Math.min(INTERIOR_IDS.length - 1, Math.round((x - IX0) / ISTEP)))];
}

/** Which dungeon a world x-coordinate belongs to (dungeons sit east of the map). */
export function dungeonAt(x: number): string | null {
  const ins = interiorAt(x);
  if (ins) return ins;
  if (x > 3200) return 'isles';
  if (x < -3200) return 'coast';
  if (x > 3000) return 'duskspire';
  if (x > 2750) return 'ironhold';
  if (x > 2500) return 'rimehold';
  if (x > 2300) return 'thornwall';
  if (x > 2100) return 'crypt';
  if (x > 1500) return 'barrow';
  return null;
}
