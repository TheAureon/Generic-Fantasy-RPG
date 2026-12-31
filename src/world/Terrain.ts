import * as THREE from 'three';
import { Simplex2, clamp, lerp, smoothstep, hash2 } from '../core/math';
import { CELL, LAKE, PASS_ROADS, POIS, ROADS, WATER_LEVEL, WORLD_HALF } from '../data/world';

export interface BiomeWeights {
  snow: number;
  forest: number;
  meadow: number;
}

const N = Math.round((WORLD_HALF * 2) / CELL) + 1; // grid vertices per side

/**
 * Procedural terrain. Heights are evaluated once into a grid; all gameplay
 * queries use the same triangle interpolation as the rendered mesh so that
 * characters stand exactly on the visible surface.
 */
export class Terrain {
  readonly noise = new Simplex2(1337);
  readonly noise2 = new Simplex2(4242);
  readonly heights = new Float32Array(N * N);
  readonly roadDist = new Float32Array(N * N);
  readonly group = new THREE.Group();
  private flatTargets: { x: number; z: number; r: number; h: number }[] = [];

  constructor() {
    for (const p of POIS) {
      if (p.flatten <= 0) continue;
      const h = Math.max(3, this.rawHeight(p.x, p.z));
      this.flatTargets.push({ x: p.x, z: p.z, r: p.flatten, h: p.id === 'oakvale' ? Math.max(h, 6) : h });
    }
    this.computeRoadDistances();
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = -WORLD_HALF + i * CELL;
        const z = -WORLD_HALF + j * CELL;
        this.heights[j * N + i] = this.shapedHeight(x, z, this.roadDist[j * N + i]);
      }
    }
    this.cutPasses();
  }

  /** Grade the mountain passes: a smooth climb from one end to the other, cut into the rock. */
  private cutPasses() {
    for (const road of PASS_ROADS) {
      const lens: number[] = [0];
      for (let k = 1; k < road.length; k++) lens.push(lens[k - 1] + Math.hypot(road[k][0] - road[k - 1][0], road[k][1] - road[k - 1][1]));
      const L = lens[lens.length - 1];
      const a = road[0], z1 = road[road.length - 1];
      const hA = this.shapedHeight(a[0], a[1], 99), hB = this.shapedHeight(z1[0], z1[1], 99);
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of road) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
      const pad = 30;
      const i0 = Math.max(0, Math.floor((minX - pad + WORLD_HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((maxX + pad + WORLD_HALF) / CELL));
      const j0 = Math.max(0, Math.floor((minZ - pad + WORLD_HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((maxZ + pad + WORLD_HALF) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x0 = -WORLD_HALF + i * CELL, zz0 = -WORLD_HALF + j * CELL;
        // same meander jitter as the road itself
        const x = x0 + this.noise2.noise(x0 * 0.01, zz0 * 0.01) * 8;
        const z = zz0 + this.noise2.noise(zz0 * 0.01 + 50, x0 * 0.01) * 8;
        let best = 1e9, along = 0;
        for (let k = 0; k < road.length - 1; k++) {
          const sx = road[k][0], sz = road[k][1], dx = road[k + 1][0] - sx, dz = road[k + 1][1] - sz;
          const l2 = dx * dx + dz * dz;
          const t = clamp(((x - sx) * dx + (z - sz) * dz) / l2, 0, 1);
          const px = sx + dx * t - x, pz = sz + dz * t - z;
          const d = px * px + pz * pz;
          if (d < best) { best = d; along = lens[k] + Math.sqrt(l2) * t; }
        }
        const d = Math.sqrt(best);
        if (d > 18) continue;
        const u = along / L;
        const grade = lerp(hA, hB, u * u * (3 - 2 * u)) - 0.3;
        const w = 1 - smoothstep(6, 18, d);
        const idx = j * N + i;
        this.heights[idx] = lerp(this.heights[idx], grade, w);
      }
    }
  }

  // ---------------------------------------------------------------- height
  private rawHeight(x: number, z: number): number {
    const n = this.noise;
    let h = 6 + n.fbm(x * 0.0022, z * 0.0022, 4) * 16 + n.fbm(x * 0.012, z * 0.012, 2) * 3;
    // northern mountains
    const north = smoothstep(-170, -520, z + n.noise(x * 0.004, 7.3) * 90);
    h += north * (35 + n.ridged(x * 0.004, z * 0.004, 5) * 150);
    // ring of mountains at the edge of the world
    const r = Math.max(Math.abs(x), Math.abs(z)) + n.noise(x * 0.01, z * 0.01) * 30;
    const edge = smoothstep(560, 760, r);
    h += edge * (60 + n.ridged(x * 0.006 + 30, z * 0.006, 4) * 120);
    // lake basin
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z) + n.noise(x * 0.02, z * 0.02) * 18;
    const lake = 1 - smoothstep(LAKE.r * 0.45, LAKE.r, dl);
    h = lerp(h, -7, lake);
    return h;
  }

  private shapedHeight(x: number, z: number, roadD: number): number {
    let h = this.rawHeight(x, z);
    for (const f of this.flatTargets) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.r) {
        const t = 1 - smoothstep(f.r * 0.55, f.r, d);
        h = lerp(h, f.h, t);
      }
    }
    // gently smooth roads toward a slightly lowered surface
    if (roadD < 6) {
      const t = 1 - smoothstep(2.5, 6, roadD);
      h = lerp(h, Math.max(h - 0.3, WATER_LEVEL + 0.6), t * 0.6);
    }
    return h;
  }

  private computeRoadDistances() {
    const segs: number[][] = [];
    for (const road of ROADS) {
      for (let k = 0; k < road.length - 1; k++) {
        segs.push([road[k][0], road[k][1], road[k + 1][0], road[k + 1][1]]);
      }
    }
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        // jitter roads slightly so they meander
        const x0 = -WORLD_HALF + i * CELL;
        const z0 = -WORLD_HALF + j * CELL;
        const x = x0 + this.noise2.noise(x0 * 0.01, z0 * 0.01) * 8;
        const z = z0 + this.noise2.noise(z0 * 0.01 + 50, x0 * 0.01) * 8;
        let best = 1e9;
        for (const s of segs) {
          const dx = s[2] - s[0], dz = s[3] - s[1];
          const l2 = dx * dx + dz * dz;
          let t = ((x - s[0]) * dx + (z - s[1]) * dz) / l2;
          t = clamp(t, 0, 1);
          const px = s[0] + dx * t - x, pz = s[1] + dz * t - z;
          const d = px * px + pz * pz;
          if (d < best) best = d;
        }
        this.roadDist[j * N + i] = Math.sqrt(best);
      }
    }
  }

  /** Height of the rendered surface (triangle interpolation). */
  heightAt(x: number, z: number): number {
    const gx = (x + WORLD_HALF) / CELL;
    const gz = (z + WORLD_HALF) / CELL;
    let i = Math.floor(gx), j = Math.floor(gz);
    i = clamp(i, 0, N - 2); j = clamp(j, 0, N - 2);
    const fx = clamp(gx - i, 0, 1), fz = clamp(gz - j, 0, 1);
    const H = this.heights;
    const ha = H[j * N + i], hb = H[j * N + i + 1];
    const hc = H[(j + 1) * N + i], hd = H[(j + 1) * N + i + 1];
    if (fx > fz) return ha + (hb - ha) * fx + (hd - hb) * fz;
    return ha + (hd - hc) * fx + (hc - ha) * fz;
  }

  /** Approximate surface normal (via central differences). */
  normalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    const e = 1.0;
    const hl = this.heightAt(x - e, z), hr = this.heightAt(x + e, z);
    const hd = this.heightAt(x, z - e), hu = this.heightAt(x, z + e);
    return out.set(hl - hr, 2 * e, hd - hu).normalize();
  }

  slopeAt(x: number, z: number): number {
    const n = this.normalAt(x, z, _tmpN);
    return 1 - n.y; // 0 flat, ~0.3 steep
  }

  roadDistanceAt(x: number, z: number): number {
    const i = clamp(Math.round((x + WORLD_HALF) / CELL), 0, N - 1);
    const j = clamp(Math.round((z + WORLD_HALF) / CELL), 0, N - 1);
    return this.roadDist[j * N + i];
  }

  biomeAt(x: number, z: number): BiomeWeights {
    const n = this.noise2;
    const h = this.heightAt(x, z);
    let snow = smoothstep(-200, -330, z + n.noise(x * 0.005, 3.1) * 70);
    snow = Math.max(snow, smoothstep(70, 105, h));
    const fv = n.fbm(x * 0.0035 + 100, z * 0.0035, 3) * 0.7 + smoothstep(110, 330, Math.abs(x)) * 0.65 - 0.3;
    const forest = smoothstep(0, 0.22, fv) * (1 - snow);
    const meadow = Math.max(0, 1 - snow - forest);
    return { snow, forest, meadow };
  }

  private lows: Float32Array | null = null;
  /** Whether any ground in this rectangle is lower than `y` (to the nearest 16 m; true outside the map). */
  anyBelow(x0: number, z0: number, x1: number, z1: number, y: number): boolean {
    if (x0 < -WORLD_HALF || z0 < -WORLD_HALF || x1 > WORLD_HALF || z1 > WORLD_HALF) return true;
    const B = 4, M = Math.ceil((N - 1) / B); // blocks of 4 x 4 grid cells
    if (!this.lows) {
      this.lows = new Float32Array(M * M).fill(Infinity);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const h = this.heights[j * N + i];
        // a grid point on a block's edge belongs to the blocks on both sides
        for (const bj of [Math.floor(j / B), Math.ceil(j / B) - 1]) for (const bi of [Math.floor(i / B), Math.ceil(i / B) - 1]) {
          if (bi < 0 || bj < 0 || bi >= M || bj >= M) continue;
          if (h < this.lows[bj * M + bi]) this.lows[bj * M + bi] = h;
        }
      }
    }
    const S = B * CELL, at = (v: number) => clamp(Math.floor((v + WORLD_HALF) / S), 0, M - 1);
    for (let j = at(z0); j <= at(z1); j++) for (let i = at(x0); i <= at(x1); i++) if (this.lows[j * M + i] < y) return true;
    return false;
  }

  /** Height grid as a half-float texture (for the water shader). */
  heightTexture(): THREE.DataTexture {
    const data = new Uint16Array(N * N);
    for (let i = 0; i < N * N; i++) data[i] = THREE.DataUtils.toHalfFloat(this.heights[i]);
    const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  // ------------------------------------------------------------------ mesh
  build() {
    const CHUNK = 25; // cells per chunk side (100 m)
    const chunks = Math.ceil((N - 1) / CHUNK);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float road;\nvarying float vRoad;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vRoad = road;');
      sh.fragmentShader = TERRAIN_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = applyRoad(diffuseColor.rgb);\n  diffuseColor.rgb *= terrainDetail(diffuseColor.rgb);\n  diffuseColor.rgb *= mix(1.0, 0.66, smoothstep(0.6, 0.08, vWPos.y) * step(-2.5, vWPos.y)); // wet sand at the waterline');
    };
    mat.customProgramCacheKey = () => 'terrain_v3';
    for (let cj = 0; cj < chunks; cj++) {
      for (let ci = 0; ci < chunks; ci++) {
        const geo = this.buildChunk(ci * CHUNK, cj * CHUNK, Math.min(CHUNK, N - 1 - ci * CHUNK), Math.min(CHUNK, N - 1 - cj * CHUNK));
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        // the ground is the dearest surface to shade: draw it after what stands on it,
        // so ground hidden behind trees, walls and grass is never shaded at all
        mesh.renderOrder = 5;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        this.group.add(mesh);
      }
    }
    this.group.name = 'terrain';
  }

  private buildChunk(i0: number, j0: number, w: number, d: number): THREE.BufferGeometry {
    const tris = w * d * 2;
    const pos = new Float32Array(tris * 9);
    const col = new Float32Array(tris * 9);
    const road = new Float32Array(tris * 3);
    const H = this.heights;
    let p = 0;
    const c = new THREE.Color();
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
    const pushTri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, ha: number, hb: number, hc: number) => {
      v[0].set(ax, ha, az); v[1].set(bx, hb, bz); v[2].set(cx, hc, cz);
      e1.subVectors(v[1], v[0]); e2.subVectors(v[2], v[0]);
      nrm.crossVectors(e1, e2).normalize();
      const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, mh = (ha + hb + hc) / 3;
      this.surfaceColor(mx, mz, mh, nrm.y, c, false);
      const roadK = this.biomeAt(mx, mz).snow > 0.6 ? 0.5 : 0.92;
      // cheap ambient occlusion: darken concave faces, brighten ridges
      const ring = (this.heightAt(mx + 6, mz) + this.heightAt(mx - 6, mz) + this.heightAt(mx, mz + 6) + this.heightAt(mx, mz - 6)) * 0.25;
      const cav = Math.max(-0.16, Math.min(0.12, (mh - ring) * 0.035));
      c.multiplyScalar(1 + cav);
      for (let k = 0; k < 3; k++) {
        pos[p] = v[k].x; pos[p + 1] = v[k].y; pos[p + 2] = v[k].z;
        col[p] = c.r; col[p + 1] = c.g; col[p + 2] = c.b;
        // per-vertex road weight: blended per pixel in the shader, so road edges are soft instead of stepped triangles
        const rd = this.roadDistanceAt(v[k].x, v[k].z);
        road[p / 3] = v[k].y > WATER_LEVEL + 0.3 ? (1 - smoothstep(1.4, 4.4, rd)) * roadK : 0;
        p += 3;
      }
    };
    for (let j = j0; j < j0 + d; j++) {
      for (let i = i0; i < i0 + w; i++) {
        const xa = -WORLD_HALF + i * CELL, za = -WORLD_HALF + j * CELL;
        const xb = xa + CELL, zc = za + CELL;
        const ha = H[j * N + i], hb = H[j * N + i + 1];
        const hc = H[(j + 1) * N + i], hd = H[(j + 1) * N + i + 1];
        pushTri(xa, za, xa, zc, xb, zc, ha, hc, hd); // a c d
        pushTri(xa, za, xb, zc, xb, za, ha, hd, hb); // a d b
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('road', new THREE.BufferAttribute(road, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  /** Colour of the ground at a point (used by mesh and map). */
  surfaceColor(x: number, z: number, h: number, ny: number, out: THREE.Color, roads = true): THREE.Color {
    const b = this.biomeAt(x, z);
    const jitter = (hash2(Math.floor(x * 0.5), Math.floor(z * 0.5), 9) - 0.5) * 0.06;
    // base biome colours
    const r = b.meadow * 0.3 + b.forest * 0.2 + b.snow * 0.84;
    const g = b.meadow * 0.43 + b.forest * 0.31 + b.snow * 0.87;
    const bl = b.meadow * 0.21 + b.forest * 0.17 + b.snow * 0.9;
    out.setRGB(r + jitter, g + jitter, bl + jitter);
    // large patches of dry/lush grass for variety
    const patch = this.noise2.fbm(x * 0.012 + 40, z * 0.012, 2);
    if (b.snow < 0.5) {
      if (patch > 0.15) out.lerp(_dryC.setRGB(0.46, 0.46, 0.28), Math.min(0.45, (patch - 0.15) * 1.5) * (b.meadow + b.forest * 0.4));
      else if (patch < -0.2) out.lerp(_lushC.setRGB(0.24, 0.38, 0.2), Math.min(0.4, (-0.2 - patch) * 1.5));
    }
    // altitude: rocky grey-green towards the foothills
    if (h > 40 && b.snow < 0.6) out.lerp(_hillC.setRGB(0.46, 0.47, 0.4), Math.min(0.5, (h - 40) / 80));
    // flowers dots in meadow
    if (b.meadow > 0.6 && hash2(Math.floor(x), Math.floor(z), 3) > 0.985) out.setRGB(0.72, 0.64, 0.36);
    // steep slopes -> rock
    const rock = smoothstep(0.82, 0.7, ny);
    if (rock > 0) {
      const rc = b.snow > 0.5 ? 0.42 : 0.46;
      const strata = Math.sin(h * 0.9 + this.noise.noise(x * 0.05, z * 0.05) * 2) * 0.04;
      out.lerp(_rockC.setRGB(rc + jitter + strata, rc + jitter + strata, rc + 0.06 + jitter + strata), rock);
    }
    // snow caps on high flat areas
    if (b.snow > 0.3 && ny > 0.8) out.lerp(_snowC.setRGB(0.86, 0.87, 0.89), b.snow * smoothstep(0.8, 0.9, ny));
    // scorched ash around the Cinder Rift
    const rift = Math.hypot(x - 400, z + 290);
    if (rift < 48) {
      const t = 1 - smoothstep(22, 48, rift + this.noise.noise(x * 0.08, z * 0.08) * 8);
      out.lerp(_ashC.setRGB(0.16 + jitter, 0.13 + jitter, 0.12 + jitter), t);
    }
    // roads
    const rd = this.roadDistanceAt(x, z);
    if (roads && rd < 3.2 && h > WATER_LEVEL + 0.3) {
      const t = 1 - smoothstep(2.0, 3.2, rd);
      out.lerp(_roadC.setRGB(0.5 + jitter, 0.44 + jitter, 0.35 + jitter), t * (b.snow > 0.6 ? 0.5 : 0.9));
    }
    // beach / lake bed
    if (h < WATER_LEVEL + 1.4) {
      const t = smoothstep(WATER_LEVEL + 1.4, WATER_LEVEL + 0.2, h);
      out.lerp(_sandC.setRGB(0.7 + jitter, 0.65 + jitter, 0.52), t);
    }
    if (h < WATER_LEVEL - 1.5) out.lerp(_bedC.setRGB(0.35, 0.4, 0.36), 0.6);
    return out;
  }
}

const _tmpN = new THREE.Vector3();

/** Procedural ground detail: soil and grass mottling, pebbly roads, layered rock on cliffs, wind-carved snow. */
const TERRAIN_GLSL = /* glsl */ `
varying vec3 vWPos;
float th21(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float tvn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(th21(i), th21(i + vec2(1.0, 0.0)), f.x), mix(th21(i + vec2(0.0, 1.0)), th21(i + vec2(1.0, 1.0)), f.x), f.y);
}
varying float vRoad;
vec3 applyRoad(vec3 c) {
  // off the road the blend below is always zero: skip its noise
  if (vRoad <= 0.0) return c;
  vec2 p = vWPos.xz;
  // ragged, worn edges: noise pushes the boundary in and out
  float edge = vRoad + (tvn(p * 0.7) - 0.5) * 0.35 + (tvn(p * 3.1) - 0.5) * 0.12;
  float w = smoothstep(0.32, 0.5, edge) * min(1.0, vRoad * 1.3);
  vec3 dirt = vec3(0.5, 0.44, 0.35) * (0.9 + 0.2 * tvn(p * 1.9));
  return mix(c, dirt, clamp(w, 0.0, 0.95));
}
vec3 terrainDetail(vec3 base) {
  vec3 N = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
  vec2 p = vWPos.xz;
  float n1 = tvn(p * 0.045), n2 = tvn(p * 0.31), n3 = tvn(p * 1.7);
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  float snowy = smoothstep(0.62, 0.8, lum) * (1.0 - smoothstep(0.08, 0.2, abs(base.r - base.b)));
  float sat = max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b));
  float dirt = (1.0 - smoothstep(0.08, 0.2, sat)) * (1.0 - snowy);
  // broad patches + fine grain
  vec3 m = vec3(0.9 + 0.14 * n1 + 0.07 * n2 + 0.05 * n3);
  // dry / lush tint shifts on grass
  m *= mix(vec3(1.0), vec3(1.07, 1.04, 0.86), smoothstep(0.55, 0.85, n1) * (1.0 - dirt) * (1.0 - snowy));
  // pebbles and ruts on bare ground and roads
  if (dirt > 0.0) { float n4 = tvn(p * 6.0); m *= mix(1.0, 0.82 + 0.3 * step(0.5, n4) * n4, dirt * 0.6); }
  // layered rock on steep faces
  float steep = 1.0 - smoothstep(0.5, 0.78, N.y);
  if (steep > 0.0) {
  float layer = tvn(vec2(vWPos.y * 1.3 + tvn(p * 0.04) * 5.0, (vWPos.x + vWPos.z) * 0.035));
  float crack = smoothstep(0.03, 0.0, abs(fract(vWPos.y * 0.55 + n2 * 0.6) - 0.5) - 0.44);
  m *= mix(vec3(1.0), vec3(0.8 + 0.32 * layer) * (1.0 - 0.25 * crack), steep);
  }
  // snow: soft drifts, slightly blue in the hollows
  m = mix(m, vec3(0.96 + 0.06 * n2) * mix(vec3(0.92, 0.95, 1.04), vec3(1.0), n3), snowy * (1.0 - steep));
  return m;
}
`;
const _rockC = new THREE.Color();
const _snowC = new THREE.Color();
const _roadC = new THREE.Color();
const _sandC = new THREE.Color();
const _bedC = new THREE.Color();
const _dryC = new THREE.Color();
const _ashC = new THREE.Color();
const _lushC = new THREE.Color();
const _hillC = new THREE.Color();
