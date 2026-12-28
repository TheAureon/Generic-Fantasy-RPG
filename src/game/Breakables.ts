import * as THREE from 'three';
import type { Game } from './Game';
import { ITEMS } from '../data/items';
import { propObject } from '../render/Assets';
import { mat, mesh } from '../render/Materials';
import type { CircleCollider } from '../world/Collision';
import { structureMaterial, SURF } from '../world/Builder';
import { mergeParts } from '../world/Vegetation';
import { chance, pick, randi, randomGear } from './Loot';

export type BreakKind = 'crate' | 'barrel' | 'pot';
export interface BreakSpec { x: number; y: number; z: number; kind: BreakKind; s?: number; rot?: number; indoor?: boolean }

interface Breakable { id: string; spec: BreakSpec; obj: THREE.Object3D; col: CircleCollider; broken: boolean; yMin: number; yMax: number }

const HEIGHT: Record<BreakKind, number> = { crate: 0.8, barrel: 1.15, pot: 0.62 };
const RADIUS: Record<BreakKind, number> = { crate: 0.5, barrel: 0.45, pot: 0.32 };

/** a squat clay pot (lathe) */
/** A wooden crate: plank body, dark battens on every edge and a diagonal brace on each side. */
const crateGeos = new Map<number, THREE.BufferGeometry>();
function crateMesh(h: number): THREE.Object3D {
  const key = Math.round(h * 100);
  let geo = crateGeos.get(key);
  if (!geo) {
    const body = 0xa07a48, batten = 0x5a3e24, w = SURF.wood;
    const B = (sx: number, sy: number, sz: number, x: number, y: number, z: number, c: number, rot: [number, number, number] = [0, 0, 0]) =>
      ({ geo: new THREE.BoxGeometry(sx, sy, sz), color: c, pos: [x, y, z] as [number, number, number], rot, surf: w });
    const e = h * 0.09, o = h / 2 - e / 2 + 0.005;
    const parts = [B(h * 0.96, h * 0.96, h * 0.96, 0, h / 2, 0, body)];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      parts.push(B(e, h, e, a * o, h / 2, b * o, batten));
      parts.push(B(h, e, e, 0, h / 2 + a * (h / 2 - e / 2), b * o, batten));
      parts.push(B(e, e, h, a * o, h / 2 + b * (h / 2 - e / 2), 0, batten));
    }
    const diag = h * 1.18;
    for (const s of [-1, 1]) {
      parts.push(B(diag, e * 0.8, e * 0.5, 0, h / 2, s * (h / 2 + 0.005), batten, [0, 0, Math.PI / 4 * s]));
      parts.push(B(e * 0.5, e * 0.8, diag, s * (h / 2 + 0.005), h / 2, 0, batten, [Math.PI / 4 * s, 0, 0]));
    }
    geo = mergeParts(parts);
    crateGeos.set(key, geo);
  }
  const m = new THREE.Mesh(geo, structureMaterial());
  m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m);
  return g;
}

function potMesh(): THREE.Object3D {
  const pts = [[0.0, 0], [0.16, 0], [0.24, 0.1], [0.28, 0.26], [0.24, 0.44], [0.13, 0.54], [0.12, 0.6], [0.16, 0.62], [0.15, 0.64]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const tint = pick([0xb0603a, 0x9a5434, 0xa8784a, 0x8a6a50]);
  const m = mesh(new THREE.LatheGeometry(pts, 9), mat(tint), 0, 0, 0);
  const g = new THREE.Group();
  g.add(m);
  const band = mesh(new THREE.TorusGeometry(0.265, 0.018, 4, 12), mat(0x4a2a1a), 0, 0.3, 0);
  band.rotation.x = Math.PI / 2;
  g.add(band);
  return g;
}

/**
 * Crates, barrels and clay pots that can be smashed with weapons, arrows or
 * spells. Each one spills a little random loot and they come back after a
 * couple of days.
 */
export class Breakables {
  list: Breakable[] = [];
  /** id -> day it was broken */
  brokenDay: Record<string, number> = {};
  private checkT = 0;

  constructor(private g: Game) {}

  build(specs: BreakSpec[], prefix: string) {
    specs.forEach((s, i) => {
      const id = `${prefix}${i}`;
      let obj: THREE.Object3D | null = null;
      if (s.kind === 'crate') obj = crateMesh(HEIGHT.crate * (s.s ?? 1));
      else if (s.kind !== 'pot') obj = propObject(s.kind, HEIGHT[s.kind] * (s.s ?? 1));
      if (!obj) {
        if (s.kind === 'pot') obj = potMesh();
        else {
          const h = HEIGHT[s.kind] * (s.s ?? 1);
          obj = s.kind === 'crate'
            ? mesh(new THREE.BoxGeometry(h, h, h), mat(0x9a7040), 0, h / 2, 0)
            : mesh(new THREE.CylinderGeometry(0.4, 0.4, h, 8), mat(0x7a5232), 0, h / 2, 0);
          const wrap = new THREE.Group(); wrap.add(obj); obj = wrap;
        }
      }
      if (s.kind === 'pot') obj.scale.setScalar(s.s ?? 1);
      obj.position.set(s.x, s.y, s.z);
      obj.rotation.y = s.rot ?? 0;
      this.g.scene.add(obj);
      if (s.indoor) this.g.dungeonGroup(s.x).add(obj);
      const yMin = s.y - 0.5, yMax = s.y + HEIGHT[s.kind] * (s.s ?? 1);
      const col = this.g.col.addCircle(s.x, s.z, RADIUS[s.kind] * (s.s ?? 1), yMin, yMax);
      this.list.push({ id, spec: s, obj, col, broken: false, yMin, yMax });
    });
  }

  private near(b: Breakable, x: number, y: number, z: number, r: number) {
    const s = b.spec;
    const rr = RADIUS[s.kind] * (s.s ?? 1) + r;
    return (s.x - x) ** 2 + (s.z - z) ** 2 < rr * rr && y > s.y - 0.6 && y < b.yMax + 0.8;
  }

  /** melee swing: everything in a cone in front of `from` */
  hitArc(from: THREE.Vector3, facing: number, reach: number, indoor: boolean): number {
    let n = 0;
    for (const b of this.list) {
      if (b.broken || !!b.spec.indoor !== indoor) continue;
      const dx = b.spec.x - from.x, dz = b.spec.z - from.z;
      const d = Math.hypot(dx, dz) - RADIUS[b.spec.kind];
      if (d > reach || Math.abs(b.spec.y - from.y) > 2) continue;
      let a = Math.atan2(dx, dz) - facing;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(a) > (d < 0.8 ? 1.6 : 1.0)) continue;
      this.smash(b);
      n++;
    }
    return n;
  }

  /** a projectile point: smashes the first breakable it touches */
  hitPoint(p: THREE.Vector3, indoor: boolean): boolean {
    for (const b of this.list) {
      if (b.broken || !!b.spec.indoor !== indoor) continue;
      if (this.near(b, p.x, p.y, p.z, 0.1)) { this.smash(b); return true; }
    }
    return false;
  }

  smashRadius(p: THREE.Vector3, r: number, indoor: boolean) {
    for (const b of this.list) if (!b.broken && !!b.spec.indoor === indoor && this.near(b, p.x, p.y, p.z, r)) this.smash(b);
  }

  private setBroken(b: Breakable, broken: boolean) {
    b.broken = broken;
    b.obj.visible = !broken;
    // a broken pot no longer blocks: drop its collider out of the world
    b.col.yMin = broken ? -9999 : b.yMin;
    b.col.yMax = broken ? -9998 : b.yMax;
  }

  smash(b: Breakable) {
    const g = this.g;
    this.setBroken(b, true);
    this.brokenDay[b.id] = g.day;
    const s = b.spec;
    const c = new THREE.Vector3(s.x, s.y + HEIGHT[s.kind] * 0.5, s.z);
    const wood = s.kind === 'pot' ? 0xa0583a : 0x8a6038;
    g.effects.burst(c, 22, wood, 4.5, 0.9, 14, 'sparks', 1.6);
    g.effects.burst(c, 10, 0xb8a888, 1.5, 0.8, 1, 'puffs', 1.4);
    g.audio.play(s.kind === 'pot' ? 'block' : 'hit', 0.9);
    g.juice.shake(0.15);
    this.loot(b, c);
  }

  private loot(b: Breakable, at: THREE.Vector3) {
    const g = this.g;
    const lvl = Math.max(1, g.stats.level);
    const pot = b.spec.kind === 'pot';
    if (chance(pot ? 0.6 : 0.4)) {
      const gold = randi(1, 4 + lvl) * (pot && b.spec.indoor ? 2 : 1);
      g.inv.gold += gold;
      g.inv.onChange?.();
      g.effects.text(at.clone().setY(at.y + 0.6), `+${gold} gold`, '#ffd860', false);
      g.audio.play('coin', 0.7);
    }
    const drops: string[] = [];
    if (chance(0.025)) drops.push(randomGear(lvl, 0.5, 'uncommon'));
    else if (chance(0.015)) drops.push('treasure_map');
    else if (chance(0.45)) {
      const table: [string, number, number, number][] = [
        ['iron_arrow', 3, 3, 7], ['apple', 3, 1, 2], ['bread', 2, 1, 1], ['cheese', 2, 1, 1], ['raw_meat', 1, 1, 1],
        ['potion_health_minor', 2, 1, 1], ['potion_magicka', 1, 1, 1], ['iron_ore', 1, 1, 2], ['mead', 1, 1, 1],
        ['redbloom', 1, 1, 2], ['amethyst', 0.3, 1, 1], ['steel_arrow', 0.6, 2, 4], ['potion_health', 0.5, 1, 1],
      ];
      const valid = table.filter(([id]) => ITEMS[id]);
      let r = Math.random() * valid.reduce((a, t) => a + t[1], 0);
      for (const [id, w, lo, hi] of valid) {
        r -= w;
        if (r < 0) { for (let i = randi(lo, hi); i > 0; i--) drops.push(id); break; }
      }
    }
    // stack same ids into one pickup each
    const counts = new Map<string, number>();
    for (const id of drops) counts.set(id, (counts.get(id) ?? 0) + 1);
    let k = 0;
    for (const [id, n] of counts) {
      const a = Math.random() * 6.28;
      const p = new THREE.Vector3(at.x + Math.cos(a) * 0.5, b.spec.y + 0.05, at.z + Math.sin(a) * 0.5);
      g.addPickup(`drop_${b.id}_${g.day}_${k++}_${Math.floor(Math.random() * 1e6)}`, id, n, p, !!b.spec.indoor);
    }
  }

  /** restore pots broken two or more days ago, when the player isn't watching */
  update(dt: number) {
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 3;
    const g = this.g;
    const p = g.player.pos;
    for (const b of this.list) {
      if (!b.broken) continue;
      const day = this.brokenDay[b.id] ?? 0;
      if (g.day - day < 2) continue;
      if (Math.hypot(b.spec.x - p.x, b.spec.z - p.z) < 60) continue;
      this.setBroken(b, false);
      delete this.brokenDay[b.id];
    }
  }

  serialize() { return { ...this.brokenDay }; }

  load(data: Record<string, number> | undefined) {
    this.brokenDay = { ...(data ?? {}) };
    for (const b of this.list) this.setBroken(b, b.id in this.brokenDay);
  }
}
