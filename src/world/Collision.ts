import type { Terrain } from './Terrain';

export interface CircleCollider {
  type: 'circle';
  x: number; z: number; r: number;
  yMin: number; yMax: number;
  disabled?: boolean;
}

export interface BoxCollider {
  type: 'box';
  x: number; z: number;
  hw: number; hd: number; // half extents (local x / z)
  rot: number; // rotation around Y
  yMin: number; yMax: number;
  /** if true characters can stand on top */
  walkable: boolean;
  cos: number; sin: number;
  disabled?: boolean;
}

export type Collider = CircleCollider | BoxCollider;

const CELL = 16;
const STEP = 0.55;

/** Static world collision with a spatial hash. */
export class Collision {
  private grid = new Map<number, Collider[]>();
  useTerrain = true;
  constructor(public terrain: Terrain) {}

  private key(ix: number, iz: number) {
    return (ix + 1000) * 4096 + (iz + 1000);
  }

  private insert(c: Collider, minX: number, minZ: number, maxX: number, maxZ: number) {
    for (let ix = Math.floor(minX / CELL); ix <= Math.floor(maxX / CELL); ix++) {
      for (let iz = Math.floor(minZ / CELL); iz <= Math.floor(maxZ / CELL); iz++) {
        const k = this.key(ix, iz);
        let arr = this.grid.get(k);
        if (!arr) { arr = []; this.grid.set(k, arr); }
        arr.push(c);
      }
    }
  }

  addCircle(x: number, z: number, r: number, yMin: number, yMax: number): CircleCollider {
    const c: CircleCollider = { type: 'circle', x, z, r, yMin, yMax };
    this.insert(c, x - r, z - r, x + r, z + r);
    return c;
  }

  addBox(x: number, z: number, w: number, d: number, rot: number, yMin: number, yMax: number, walkable = false): BoxCollider {
    const c: BoxCollider = {
      type: 'box', x, z, hw: w / 2, hd: d / 2, rot, yMin, yMax, walkable,
      cos: Math.cos(rot), sin: Math.sin(rot),
    };
    const rad = Math.hypot(w, d) / 2;
    this.insert(c, x - rad, z - rad, x + rad, z + rad);
    return c;
  }

  private seen = new Set<Collider>();
  query(x: number, z: number, r: number, out: Collider[] = []): Collider[] {
    out.length = 0;
    this.seen.clear();
    for (let ix = Math.floor((x - r) / CELL); ix <= Math.floor((x + r) / CELL); ix++) {
      for (let iz = Math.floor((z - r) / CELL); iz <= Math.floor((z + r) / CELL); iz++) {
        const arr = this.grid.get(this.key(ix, iz));
        if (!arr) continue;
        for (const c of arr) {
          if (!c.disabled && !this.seen.has(c)) { this.seen.add(c); out.push(c); }
        }
      }
    }
    return out;
  }

  /** Highest supporting surface at (x,z) not more than STEP above `y`. */
  groundAt(x: number, z: number, y: number): number {
    let g = this.useTerrain ? this.terrain.heightAt(x, z) : -1e9;
    const list = this.query(x, z, 0.1, _q);
    for (const c of list) {
      if (c.type !== 'box' || !c.walkable) continue;
      if (c.yMax > y + STEP || c.yMax <= g) continue;
      const dx = x - c.x, dz = z - c.z;
      const lx = dx * c.cos - dz * c.sin;
      const lz = dx * c.sin + dz * c.cos;
      if (Math.abs(lx) <= c.hw && Math.abs(lz) <= c.hd) g = c.yMax;
    }
    return g;
  }

  /**
   * Push a vertical capsule (circle in xz between feetY and feetY+height)
   * out of all colliders. Returns true if anything was hit.
   */
  resolve(pos: { x: number; y: number; z: number }, radius: number, height: number): boolean {
    let hit = false;
    const list = this.query(pos.x, pos.z, radius + 4, _q2);
    for (let iter = 0; iter < 2; iter++) {
      for (const c of list) {
        if (pos.y + height < c.yMin || pos.y > c.yMax - STEP) continue;
        if (c.type === 'circle') {
          const dx = pos.x - c.x, dz = pos.z - c.z;
          const rr = c.r + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < rr * rr) {
            const d = Math.sqrt(d2) || 0.0001;
            pos.x = c.x + (dx / d) * rr;
            pos.z = c.z + (dz / d) * rr;
            hit = true;
          }
        } else {
          const dx = pos.x - c.x, dz = pos.z - c.z;
          // to local
          const lx = dx * c.cos - dz * c.sin;
          const lz = dx * c.sin + dz * c.cos;
          const cx = Math.max(-c.hw, Math.min(c.hw, lx));
          const cz = Math.max(-c.hd, Math.min(c.hd, lz));
          let ox = lx - cx, oz = lz - cz;
          const d2 = ox * ox + oz * oz;
          if (d2 < radius * radius) {
            let nlx: number, nlz: number;
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              nlx = cx + (ox / d) * radius;
              nlz = cz + (oz / d) * radius;
            } else {
              // centre inside box: push out along smallest axis
              const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
              if (px < pz) { nlx = Math.sign(lx || 1) * (c.hw + radius); nlz = lz; }
              else { nlx = lx; nlz = Math.sign(lz || 1) * (c.hd + radius); }
            }
            // back to world
            pos.x = c.x + nlx * c.cos + nlz * c.sin;
            pos.z = c.z - nlx * c.sin + nlz * c.cos;
            hit = true;
            ox = oz = 0;
          }
        }
      }
    }
    return hit;
  }

  /** Point-inside test (for projectiles). */
  pointBlocked(x: number, y: number, z: number): boolean {
    if (this.useTerrain && y < this.terrain.heightAt(x, z)) return true;
    const list = this.query(x, z, 0.5, _q);
    for (const c of list) {
      if (y < c.yMin || y > c.yMax) continue;
      if (c.type === 'circle') {
        const dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz < c.r * c.r) return true;
      } else {
        const dx = x - c.x, dz = z - c.z;
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        if (Math.abs(lx) <= c.hw && Math.abs(lz) <= c.hd) return true;
      }
    }
    return false;
  }

  /** March from a to b, return fraction [0..1] of the first blocked point. */
  raycast(ax: number, ay: number, az: number, bx: number, by: number, bz: number, step = 0.4): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this.pointBlocked(ax + dx * t, ay + dy * t, az + dz * t)) return (i - 1) / n;
    }
    return 1;
  }
}

const _q: Collider[] = [];
const _q2: Collider[] = [];
