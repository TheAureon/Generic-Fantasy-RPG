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
            b.box(p.x, Y + 0.6, p.z, 1.6, 1.2, 1.2, 0x6a6660, 'walk');
            b.box(p.x, Y + 1.25, p.z, 1.0, 0.1, 0.6, pk.light ?? 0xff6020, false, 0, true);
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
            b.box(p.x, Y + 1.6, p.z + T / 2 - 0.2, 2.6, 3.2, 0.3, 0x4a3a2a);
            b.box(p.x, Y + 3.5, p.z + T / 2 - 0.2, 3.2, 0.6, 0.5, 0x5a5a5a);
            break;
          case 'T': {
            let tx = p.x, tz = p.z;
            for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              if (solid(this.tile(i + di, j + dj))) { tx = p.x + di * (T / 2 - 0.2); tz = p.z + dj * (T / 2 - 0.2); break; }
            }
            b.box(tx, Y + 2.4, tz, 0.15, 0.6, 0.15, 0x4a3220);
            this.flame(tx, Y + 2.7, tz, d.torch);
            this.lights.push({ x: tx, y: Y + 3.2, z: tz, color: d.torch, intensity: 4, dist: 18, flicker: true, night: false, indoor: true });
            break;
          }
          case 'P':
            b.cyl(p.x, Y + WALL_H / 2, p.z, 0.7, 0.8, WALL_H, 0x5a5854, 8, true);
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
            b.box(p.x, Y + 0.5, p.z, 1.2, 1.0, 2.4, 0x5a5650, 'walk');
            b.box(p.x, Y + 1.05, p.z, 1.3, 0.15, 2.5, 0x6a6660);
            S(d.id === 'crypt' ? 'zombie' : 'skeleton', p.clone().add(new THREE.Vector3(1.5, 0, 0)));
            break;
          case 'D': {
            const dm = mesh(boxGeo(T, WALL_H, 0.6), mat(0x6a5a40), p.x, Y + WALL_H / 2, p.z);
            dm.add(mesh(boxGeo(1.4, 1.4, 0.1), mat(0xd0b050), 0, 0.5, 0.36));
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
      if (this.tile(i, j) !== '.' || hash2(i, j, 8 + d.id.length) > 0.12) continue;
      const p = this.pos(i, j);
      b.cyl(p.x + 1.2, Y + 0.4, p.z + 1.2, 0.3, 0.4, 0.8, 0x7a5a40, 6, true);
    }
    this.group.add(b.build());
    this.group.visible = false;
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

export const IRONHOLD: DungeonDef = {
  id: 'ironhold', name: 'The Deep Halls of Ironhold', origin: new THREE.Vector3(2850, 0, 0),
  wall: [0.42, 0.86, 0.72], floor: [0.36, 0.88, 0.74], torch: 0xffa040, rough: true,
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

/** Which dungeon a world x-coordinate belongs to (dungeons sit east of the map). */
export function dungeonAt(x: number): string | null {
  if (x > 3200) return 'isles';
  if (x > 2750) return 'ironhold';
  if (x > 2500) return 'rimehold';
  if (x > 2300) return 'thornwall';
  if (x > 2100) return 'crypt';
  if (x > 1500) return 'barrow';
  return null;
}
