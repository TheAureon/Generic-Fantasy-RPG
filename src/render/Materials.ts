import * as THREE from 'three';

const cache = new Map<string, THREE.Material>();

/** Shared flat-shaded Lambert material by colour. */
export function mat(color: number | string, opts: { emissive?: number; transparent?: number; side?: THREE.Side } = {}): THREE.MeshLambertMaterial {
  const key = `${color}|${opts.emissive ?? ''}|${opts.transparent ?? ''}|${opts.side ?? ''}`;
  let m = cache.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, flatShading: true });
    if (opts.emissive !== undefined) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = 1; }
    if (opts.transparent !== undefined) { m.transparent = true; m.opacity = opts.transparent; m.depthWrite = false; }
    if (opts.side !== undefined) m.side = opts.side;
    cache.set(key, m);
  }
  return m;
}

/** Unshared material (for per-instance tinting, e.g. hit flash). */
export function uniqueMat(color: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, flatShading: true });
}

const geoCache = new Map<string, THREE.BufferGeometry>();
export function boxGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const k = `b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  return g;
}
export function cylGeo(rt: number, rb: number, h: number, seg = 6): THREE.BufferGeometry {
  const k = `c${rt},${rb},${h},${seg}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.CylinderGeometry(rt, rb, h, seg); geoCache.set(k, g); }
  return g;
}
export function coneGeo(r: number, h: number, seg = 6): THREE.BufferGeometry {
  const k = `k${r},${h},${seg}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.ConeGeometry(r, h, seg); geoCache.set(k, g); }
  return g;
}
export function sphereGeo(r: number, detail = 0): THREE.BufferGeometry {
  const k = `s${r},${detail}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.IcosahedronGeometry(r, detail); geoCache.set(k, g); }
  return g;
}

export function mesh(geo: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

export function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  return mesh(boxGeo(w, h, d), mat(color), x, y, z);
}
