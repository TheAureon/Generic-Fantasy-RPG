import * as THREE from 'three';
import type { Terrain } from './Terrain';
import { RNG } from '../core/math';
import { WATER_LEVEL, WORLD_HALF } from '../data/world';

/** side of one shoreline patch in metres */
const PATCH = 40;

import { addWind } from '../render/Wind';

/**
 * Life along the water's edge: reed beds and bulrushes in the margins,
 * lily pads (some in flower) on still shallows, and rounded stones half
 * sunk at the waterline.
 */
export class Shore {
  group = new THREE.Group();
  private patches: THREE.InstancedMesh[] = [];

  constructor(private terrain: Terrain) {}

  build(blocked: (x: number, z: number) => boolean) {
    const T = this.terrain, rng = new RNG(4242);
    const reeds: THREE.Matrix4[] = [], pads: THREE.Matrix4[] = [], flowers: THREE.Matrix4[] = [], stones: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const place = (list: THREE.Matrix4[], x: number, y: number, z: number, s: number, rx = 0, rz = 0, sy = s) => {
      e.set(rx, rng.range(0, Math.PI * 2), rz);
      q.setFromEuler(e);
      list.push(new THREE.Matrix4().compose(v.set(x, y, z), q, sc.set(s, sy, s)));
    };
    const step = 2.2;
    for (let x = -WORLD_HALF + 4; x < WORLD_HALF - 4; x += step) {
      for (let z = -WORLD_HALF + 4; z < WORLD_HALF - 4; z += step) {
        const h = T.heightAt(x, z);
        if (h > WATER_LEVEL + 0.8 || h < WATER_LEVEL - 1.8) continue;
        const px = x + rng.range(-1, 1), pz = z + rng.range(-1, 1);
        const ph = T.heightAt(px, pz);
        const b = T.biomeAt(px, pz);
        if (b.snow > 0.4 || T.roadDistanceAt(px, pz) < 4 || blocked(px, pz)) continue;
        const clump = T.noise.noise(px * 0.05 + 11, pz * 0.05 - 7) * 0.5 + 0.5;
        // reed beds stand in the shallow margin, thickest where the noise clumps them
        if (ph > WATER_LEVEL - 0.7 && ph < WATER_LEVEL + 0.35 && clump > 0.55 && rng.chance(0.75)) {
          const n = 2 + Math.floor(rng.next() * 3);
          for (let k = 0; k < n; k++) place(reeds, px + rng.range(-0.8, 0.8), ph, pz + rng.range(-0.8, 0.8), rng.range(0.8, 1.3), rng.range(-0.1, 0.1), rng.range(-0.1, 0.1));
        }
        // lily pads float on still shallows a little further out
        if (ph > WATER_LEVEL - 1.6 && ph < WATER_LEVEL - 0.5 && clump < 0.4 && rng.chance(0.45)) {
          const n = 2 + Math.floor(rng.next() * 4);
          for (let k = 0; k < n; k++) {
            const lx = px + rng.range(-1.2, 1.2), lz = pz + rng.range(-1.2, 1.2);
            place(pads, lx, WATER_LEVEL + 0.04, lz, rng.range(0.7, 1.2), 0, 0, 1);
            if (rng.chance(0.12)) place(flowers, lx + 0.1, WATER_LEVEL + 0.08, lz, rng.range(0.8, 1.1));
          }
        }
        // stones at the waterline
        if (ph > WATER_LEVEL - 0.5 && ph < WATER_LEVEL + 0.6 && rng.chance(0.05)) place(stones, px, ph - 0.1, pz, rng.range(0.4, 1.1), rng.range(0, 1), rng.range(0, 1), rng.range(0.25, 0.6));
      }
    }

    // a clump of reeds: thin tapering blades and a couple of brown bulrush heads
    const reedParts: THREE.BufferGeometry[] = [];
    const reedRng = new RNG(7);
    for (let k = 0; k < 9; k++) {
      const hgt = reedRng.range(1.2, 2.1);
      const g = new THREE.ConeGeometry(0.035, hgt, 3, 1, true); // open underneath: that end is in the ground
      g.translate(0, hgt / 2, 0);
      g.rotateZ(reedRng.range(-0.18, 0.18)); g.rotateX(reedRng.range(-0.18, 0.18));
      g.translate(reedRng.range(-0.25, 0.25), 0, reedRng.range(-0.25, 0.25));
      colorize(g, k % 3 ? 0x6a8a3a : 0x8a9a4a);
      reedParts.push(g);
    }
    for (let k = 0; k < 2; k++) {
      const stalk = new THREE.CylinderGeometry(0.015, 0.015, 1.6, 3, 1, true); stalk.translate(0, 0.8, 0);
      const head = new THREE.CylinderGeometry(0.05, 0.05, 0.28, 5); head.translate(0, 1.55, 0);
      colorize(stalk, 0x6a7a3a); colorize(head, 0x5a3a22);
      for (const g of [stalk, head]) { g.translate(k ? 0.12 : -0.1, 0, k ? -0.08 : 0.1); reedParts.push(g); }
    }
    const reedGeo = merge(reedParts);
    const reedMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    addWind(reedMat, 0.06, 0, false);

    // a lily pad: a disc with a notch cut out
    const pad = new THREE.CircleGeometry(0.42, 9, 0.35, Math.PI * 2 - 0.35);
    pad.rotateX(-Math.PI / 2);
    colorize(pad, 0x4a7a34);
    const padMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // a water lily: white petals round a yellow heart
    const fl: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) { const p = new THREE.ConeGeometry(0.06, 0.2, 3); p.rotateZ(-1.1); p.translate(0.08, 0.05, 0); p.rotateY((k / 6) * Math.PI * 2); colorize(p, k % 2 ? 0xf0ece4 : 0xf4d8e0); fl.push(p); }
    const heart = new THREE.SphereGeometry(0.045, 5, 3); heart.translate(0, 0.06, 0); colorize(heart, 0xe8c040); fl.push(heart);
    const flowerGeo = merge(fl);
    const stoneGeo = new THREE.IcosahedronGeometry(0.6, 0);
    colorize(stoneGeo, 0x7a7a72);
    const stoneMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

    const add = (geo: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], shadow: boolean) => {
      if (!list.length) return;
      // one mesh per stretch of shore, so only the stretches in view (and in the sun's
      // shadow box) are drawn; as a single mesh every reed on the map was drawn, twice
      const cells = new Map<string, THREE.Matrix4[]>();
      for (const mx of list) {
        const k = `${Math.floor(mx.elements[12] / PATCH)},${Math.floor(mx.elements[14] / PATCH)}`;
        let c = cells.get(k);
        if (!c) cells.set(k, (c = []));
        c.push(mx);
      }
      for (const c of cells.values()) {
        const im = new THREE.InstancedMesh(geo, m, c.length);
        c.forEach((mx, i) => im.setMatrixAt(i, mx));
        im.castShadow = shadow; im.receiveShadow = true;
        im.matrixAutoUpdate = false;
        im.computeBoundingSphere();
        im.boundingSphere!.radius += 1; // room to sway in the wind
        this.group.add(im);
        this.patches.push(im);
      }
    };
    add(reedGeo, reedMat, reeds, true);
    add(pad, padMat, pads, false);
    add(flowerGeo, padMat, flowers, false);
    add(stoneGeo, stoneMat, stones, true);
    return { reeds: reeds.length, pads: pads.length, flowers: flowers.length, stones: stones.length };
  }

  /** hide stretches wholly inside the fog, where they show as plain fog colour */
  update(camera: THREE.Vector3, fogFar: number) {
    for (const m of this.patches) m.visible = m.boundingSphere!.center.distanceTo(camera) - m.boundingSphere!.radius < fogFar;
  }
}

function colorize(g: THREE.BufferGeometry, hex: number) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}

function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of flat) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of flat) { pos.set(g.attributes.position.array as Float32Array, o); col.set(g.attributes.color.array as Float32Array, o); o += g.attributes.position.count * 3; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}
