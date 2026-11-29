import * as THREE from 'three';
import { mergeParts } from './Vegetation';
import type { Collision } from './Collision';
import { staticGeometry, type ModelName } from '../render/Assets';

export function prismGeo(len: number, width: number, height: number): THREE.BufferGeometry {
  const hx = len / 2, hw = width / 2;
  const A = [-hx, 0, -hw], B = [-hx, 0, hw], C = [-hx, height, 0];
  const D = [hx, 0, -hw], E = [hx, 0, hw], F = [hx, height, 0];
  const tris = [
    A, C, B, D, E, F, // ends
    B, C, F, B, F, E, // front slope
    A, D, F, A, F, C, // back slope
    A, B, E, A, E, D, // bottom
  ];
  const pos = new Float32Array(tris.flat());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

interface Frame { x: number; y: number; z: number; rot: number }

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  pos: [number, number, number];
  rot: [number, number, number];
  scale?: [number, number, number];
}

/**
 * Collects primitive parts in local "frames" (building origins) and merges
 * them into a couple of big meshes. Also registers collision.
 */
export class Builder {
  private parts: Part[] = [];
  private glow: Part[] = [];
  private frame: Frame = { x: 0, y: 0, z: 0, rot: 0 };
  private stack: Frame[] = [];
  /** footprints that block vegetation */
  footprints: { x: number; z: number; r: number }[] = [];

  constructor(public col: Collision) {}

  push(x: number, y: number, z: number, rot = 0) {
    this.stack.push(this.frame);
    const w = this.toWorld(x, y, z);
    this.frame = { x: w.x, y: w.y, z: w.z, rot: this.frame.rot + rot };
  }
  pop() {
    this.frame = this.stack.pop()!;
  }

  toWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
    const f = this.frame;
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    return new THREE.Vector3(f.x + lx * c + lz * s, f.y + ly, f.z - lx * s + lz * c);
  }
  get rot() { return this.frame.rot; }

  add(geo: THREE.BufferGeometry, color: number, lx: number, ly: number, lz: number, rx = 0, ry = 0, rz = 0, glow = false, scale?: [number, number, number]) {
    const w = this.toWorld(lx, ly, lz);
    (glow ? this.glow : this.parts).push({ geo, color, pos: [w.x, w.y, w.z], rot: [rx, ry + this.frame.rot, rz], scale });
  }

  /** Box; collide: false | 'solid' | 'walk' */
  box(lx: number, ly: number, lz: number, w: number, h: number, d: number, color: number, collide: false | 'solid' | 'walk' = false, ry = 0, glow = false) {
    this.add(new THREE.BoxGeometry(w, h, d), color, lx, ly, lz, 0, ry, 0, glow);
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      this.col.addBox(c.x, c.z, w, d, this.frame.rot + ry, c.y - h / 2, c.y + h / 2, collide === 'walk');
    }
  }

  cyl(lx: number, ly: number, lz: number, rt: number, rb: number, h: number, color: number, seg = 7, collide = false, glow = false) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, lx, ly, lz, 0, 0, 0, glow);
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      this.col.addCircle(c.x, c.z, Math.max(rt, rb), c.y - h / 2, c.y + h / 2);
    }
  }

  cone(lx: number, ly: number, lz: number, r: number, h: number, color: number, seg = 6) {
    this.add(new THREE.ConeGeometry(r, h, seg), color, lx, ly, lz);
  }

  rock(lx: number, ly: number, lz: number, s: number, color = 0x7a7a7a, collide = true) {
    this.add(new THREE.IcosahedronGeometry(1, 0), color, lx, ly, lz, s, s * 2, 0, false, [s * 1.3, s, s * 1.1]);
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      this.col.addCircle(c.x, c.z, s * 1.2, c.y - s, c.y + s);
    }
  }

  roof(lx: number, ly: number, lz: number, len: number, width: number, h: number, color: number) {
    this.add(prismGeo(len, width, h), color, lx, ly, lz);
  }

  /** Merge a library model (keeps its own colours). Returns false if unavailable. */
  model(name: ModelName, lx: number, ly: number, lz: number, height: number, ry = 0, collide: false | 'solid' | 'walk' | 'circle' = false, colors?: Record<string, number>): boolean {
    const geo = staticGeometry(name, height, colors);
    if (!geo) return false;
    this.add(geo, -1, lx, ly, lz, 0, ry, 0);
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      const bb = geo.boundingBox!;
      const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z;
      if (collide === 'circle') this.col.addCircle(c.x, c.z, Math.max(w, d) * 0.4, c.y - 1, c.y + height);
      else this.col.addBox(c.x, c.z, w * 0.9, d * 0.9, this.frame.rot + ry, c.y - 1, c.y + height, collide === 'walk');
    }
    return true;
  }

  footprint(lx: number, lz: number, r: number) {
    const w = this.toWorld(lx, 0, lz);
    this.footprints.push({ x: w.x, z: w.z, r });
  }

  build(): THREE.Group {
    const g = new THREE.Group();
    // merge in batches to keep frustum culling useful
    const batches = new Map<string, Part[]>();
    for (const p of this.parts) {
      const k = `${Math.floor(p.pos[0] / 120)},${Math.floor(p.pos[2] / 120)},${Math.floor(p.pos[1] / 150)}`;
      let arr = batches.get(k);
      if (!arr) { arr = []; batches.set(k, arr); }
      arr.push(p);
    }
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const arr of batches.values()) {
      const geo = mergeParts(arr);
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    if (this.glow.length) {
      const geo = mergeParts(this.glow);
      const gm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
      gm.name = 'glow';
      g.add(gm);
    }
    this.parts = [];
    this.glow = [];
    return g;
  }
}
