import * as THREE from 'three';
import type { ItemDef } from '../data/items';
import { baseOf } from '../data/items';

/**
 * Bone-attached armour for model characters.
 *
 * Pieces are designed in character space (facing +Z, left = +X, metres) using
 * the bind-pose positions of the skeleton's joints, then converted into each
 * bone's local space so they follow the animation without knowing bone axes.
 */

export interface Joints {
  /** bind-pose world positions by bone name */
  pos(name: string): THREE.Vector3;
  /** attach `obj`, given its desired character-space transform, to a bone */
  attach(bone: string, obj: THREE.Object3D, pos: THREE.Vector3, quat?: THREE.Quaternion): void;
}

type Style = 'leather' | 'plate' | 'fine' | 'elven' | 'robe' | 'dragon' | 'none';

const STYLE: Record<string, Style> = {
  cloth_tunic: 'none', leather_armor: 'leather', orcish_armor: 'plate', highcrest_armor: 'fine', iron_armor: 'plate', steel_armor: 'fine', silverleaf_armor: 'elven', mage_robe: 'robe', dragonscale_armor: 'dragon',
};

// ------------------------------------------------------------- materials
const matCache = new Map<string, THREE.Material>();
export function metal(color: number, rough = 0.38): THREE.MeshStandardMaterial {
  const k = `m${color}_${rough}`;
  let m = matCache.get(k) as THREE.MeshStandardMaterial | undefined;
  if (!m) { m = new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: rough, flatShading: true, envMapIntensity: 1.1 }); matCache.set(k, m); }
  return m;
}
export function cloth(color: number): THREE.MeshStandardMaterial {
  const k = `c${color}`;
  let m = matCache.get(k) as THREE.MeshStandardMaterial | undefined;
  if (!m) { m = new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.92, flatShading: true, envMapIntensity: 0.4, side: THREE.DoubleSide }); matCache.set(k, m); }
  return m;
}
export function leather(color: number): THREE.MeshStandardMaterial {
  const k = `l${color}`;
  let m = matCache.get(k) as THREE.MeshStandardMaterial | undefined;
  if (!m) { m = new THREE.MeshStandardMaterial({ color, metalness: 0.05, roughness: 0.7, flatShading: true, envMapIntensity: 0.6 }); matCache.set(k, m); }
  return m;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const G = <T extends THREE.BufferGeometry>(k: string, f: () => T): T => {
  let g = geoCache.get(k) as T | undefined;
  if (!g) { g = f(); geoCache.set(k, g); }
  return g;
};
/** rounded plate: a squashed cylinder segment, good for cuirasses */
const plateGeo = (w: number, h: number, d: number) => G(`plate${w}${h}${d}`, () => {
  const g = new THREE.CylinderGeometry(0.5, 0.46, 1, 8, 1);
  g.scale(w, h, d);
  return g;
});
const domeGeo = (r: number) => G(`dome${r}`, () => new THREE.SphereGeometry(r, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2));
const boxG = (w: number, h: number, d: number) => G(`box${w}${h}${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylG = (rt: number, rb: number, h: number, s = 8, open = false) => G(`cyl${rt}${rb}${h}${s}${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open));
const coneG = (r: number, h: number, s = 6) => G(`cone${r}${h}${s}`, () => new THREE.ConeGeometry(r, h, s));

const mk = (geo: THREE.BufferGeometry, m: THREE.Material) => {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
};

const Y = new THREE.Vector3(0, 1, 0);
const qAlong = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(Y, b.clone().sub(a).normalize());
const qY = (yaw: number) => new THREE.Quaternion().setFromAxisAngle(Y, yaw);

/** Build and attach the armour for `def`. Returns the root objects created. */
export function buildArmor(def: ItemDef | null, J: Joints): THREE.Object3D[] {
  const style = def ? STYLE[baseOf(def)!] ?? 'plate' : 'none';
  if (style === 'none' || !def) return [];
  const out: THREE.Object3D[] = [];
  const put = (bone: string, obj: THREE.Object3D, pos: THREE.Vector3, quat?: THREE.Quaternion) => { J.attach(bone, obj, pos, quat); out.push(obj); };

  const P = (n: string) => J.pos(n);
  const chest = P('Chest'), neck = P('Neck'), abd = P('Abdomen'), hips = P('Hips');
  // the rig's shoulder joints sit close to the spine, so size from height instead
  const f = Math.max(0.6, P('Head').y / 1.48);
  const W = 0.44 * f;
  const torsoH = neck.y - abd.y;
  const col = def.color, acc = def.accent ?? 0x3a2a1a;

  const main = style === 'leather' ? leather(col) : style === 'robe' ? cloth(col) : metal(col, style === 'elven' ? 0.3 : style === 'fine' ? 0.28 : 0.45);
  const dark = style === 'leather' ? leather(new THREE.Color(col).multiplyScalar(0.6).getHex()) : metal(new THREE.Color(col).multiplyScalar(0.6).getHex(), 0.5);
  const strap = leather(0x3a2414);
  const trim = style === 'fine' || style === 'elven' || style === 'dragon' ? metal(style === 'elven' || style === 'dragon' ? 0xd8b860 : 0xc8a040, 0.25) : dark;
  const fabric = cloth(acc);

  // ------------------------------------------------------------ torso
  if (style !== 'robe') {
    const w = W * (style === 'leather' ? 0.9 : 0.98);
    const d = W * (style === 'leather' ? 0.62 : 0.68);
    const cuirass = mk(plateGeo(w, torsoH * 0.62, d), main);
    put('Chest', cuirass, new THREE.Vector3(0, abd.y + torsoH * 0.58, chest.z + 0.01));
    if (style !== 'leather') {
      // central ridge and collar trim
      const ridge = mk(boxG(0.03, torsoH * 0.55, 0.05), trim);
      put('Chest', ridge, new THREE.Vector3(0, abd.y + torsoH * 0.56, chest.z + d / 2 + 0.005));
      const gorget = mk(cylG(W * 0.2, W * 0.26, 0.07, 10), dark);
      put('Neck', gorget, new THREE.Vector3(0, neck.y - 0.01, neck.z));
    } else {
      // diagonal strap across the chest
      const s = mk(boxG(0.045, torsoH * 0.9, d + 0.02), strap);
      put('Chest', s, new THREE.Vector3(0, abd.y + torsoH * 0.6, chest.z + 0.005), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.55));
    }
    // belly lames
    for (let i = 0; i < (style === 'leather' ? 1 : 2); i++) {
      const lame = mk(plateGeo(w * (0.92 - i * 0.04), torsoH * 0.14, d * 0.96), i ? dark : main);
      put('Abdomen', lame, new THREE.Vector3(0, abd.y + torsoH * (0.2 - i * 0.12), abd.z + 0.01));
    }
  }

  // ------------------------------------------------------------- belt
  const belt = mk(cylG(W * 0.36, W * 0.38, 0.07, 10), strap);
  put('Hips', belt, new THREE.Vector3(0, hips.y + 0.05, hips.z));
  const buckle = mk(boxG(0.07, 0.06, 0.02), metal(0xc8a040, 0.3));
  put('Hips', buckle, new THREE.Vector3(0, hips.y + 0.05, hips.z + W * 0.37));

  // ---------------------------------------------------------- shoulders
  if (style !== 'robe') {
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const sh = P(`UpperArm.${side}`);
      const r = W * (style === 'leather' ? 0.24 : style === 'fine' ? 0.32 : 0.29);
      const pad = mk(domeGeo(r), main);
      pad.scale.set(1, 0.7, 1.05);
      const pos = new THREE.Vector3(chest.x + s * W * 0.5, sh.y + 0.02, chest.z);
      put(`Shoulder.${side}`, pad, pos, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * 0.35));
      if (style === 'fine' || style === 'plate') {
        const lower = mk(domeGeo(r * 0.85), dark);
        lower.scale.set(1, 0.6, 1.05);
        put(`Shoulder.${side}`, lower, pos.clone().add(new THREE.Vector3(s * r * 0.25, -r * 0.45, 0)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * 0.7));
      }
      if (style === 'dragon') {
        for (let k = 0; k < 3; k++) {
          const spike = mk(coneG(r * 0.18, r * 0.9, 4), trim);
          put(`Shoulder.${side}`, spike, pos.clone().add(new THREE.Vector3(s * r * 0.3, r * 0.4, (k - 1) * r * 0.45)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * 0.5));
        }
      }
      if (style === 'elven') {
        const leaf = mk(coneG(r * 0.5, r * 1.6, 4), trim);
        put(`Shoulder.${side}`, leaf, pos.clone().add(new THREE.Vector3(s * r * 0.5, r * 0.5, 0)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * 0.9));
      }
    }
  } else {
    // mage mantle
    const mantle = mk(cylG(W * 0.3, W * 0.62, torsoH * 0.32, 10), cloth(new THREE.Color(col).multiplyScalar(0.7).getHex()));
    const hem = mk(cylG(W * 0.63, W * 0.63, 0.025, 10), metal(def.accent ?? 0xd0b050, 0.3));
    put('Chest', hem, new THREE.Vector3(0, neck.y - torsoH * 0.32, chest.z));
    put('Chest', mantle, new THREE.Vector3(0, neck.y - torsoH * 0.16, chest.z));
  }

  // --------------------------------------------------------- forearms
  for (const side of ['L', 'R'] as const) {
    const a = P(`LowerArm.${side}`), b = P(`Wrist.${side}`);
    const len = a.distanceTo(b);
    const v = mk(cylG(0.06, 0.05, len * 0.62, 7), style === 'robe' ? fabric : style === 'leather' ? strap : main);
    put(`LowerArm.${side}`, v, a.clone().lerp(b, 0.58), qAlong(a, b));
    if (style === 'fine' || style === 'elven') {
      const ring = mk(cylG(0.064, 0.064, 0.025, 8), trim);
      put(`LowerArm.${side}`, ring, a.clone().lerp(b, 0.88), qAlong(a, b));
    }
  }

  // ------------------------------------------------------------- legs
  if (style === 'robe') {
    const knee = P('LowerLeg.L');
    const skirtH = hips.y - knee.y + 0.25;
    const skirt = mk(cylG(W * 0.4, W * 0.62, skirtH, 10, true), main);
    put('Hips', skirt, new THREE.Vector3(0, hips.y - skirtH / 2 + 0.02, hips.z));
    const sash = mk(boxG(0.1, skirtH * 0.9, 0.02), fabric);
    put('Hips', sash, new THREE.Vector3(0, hips.y - skirtH * 0.45, hips.z + W * 0.45));
  } else {
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const up = P(`UpperLeg.${side}`), kn = P(`LowerLeg.${side}`), ft = P(`Foot.${side}`);
      // tasset over the front of the thigh
      const t = mk(boxG(0.12 * f, (up.y - kn.y) * 0.38, 0.025), style === 'leather' ? leather(new THREE.Color(col).multiplyScalar(0.85).getHex()) : main);
      put(`UpperLeg.${side}`, t, up.clone().lerp(kn, 0.2).add(new THREE.Vector3(s * 0.035 * f, 0, 0.085 * f)), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.15, 0, s * 0.12)));
      if (style !== 'leather') {
        const knee = mk(domeGeo(0.05), dark);
        put(`LowerLeg.${side}`, knee, kn.clone().add(new THREE.Vector3(0, 0, 0.05)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
        const greave = mk(cylG(0.062, 0.055, kn.distanceTo(ft) * 0.62, 7), main);
        put(`LowerLeg.${side}`, greave, kn.clone().lerp(ft, 0.45), qAlong(kn, ft));
      }
    }
  }

  // -------------------------------------------------------------- cape
  if (style === 'fine' || style === 'elven' || style === 'dragon') {
    const knee = P('LowerLeg.L');
    const capeH = neck.y - knee.y;
    const cape = mk(boxG(W * 0.78, capeH, 0.025), fabric);
    const back = chest.z - W * 0.36;
    put('Chest', cape, new THREE.Vector3(0, neck.y - capeH / 2 - 0.02, back), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.12));
    for (const s of [1, -1]) {
      const clasp = mk(G('clasp', () => new THREE.IcosahedronGeometry(0.03, 0)), trim);
      put('Chest', clasp, new THREE.Vector3(s * W * 0.3, neck.y - 0.05, chest.z + W * 0.1));
    }
  }
  void qY;
  return out;
}

/** Redesigned helmets (origin = top of the neck, facing +Z). */
export function buildHelmetModel(def: ItemDef): THREE.Group {
  const g = new THREE.Group();
  const c = def.color;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const o = mk(geo, m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz);
    g.add(o);
    return o;
  };
  switch (baseOf(def)) {
    case 'leather_hood': {
      const m = leather(c);
      add(domeGeo(0.16), m, 0, 0.13, -0.01, 0, 0, 0, 1, 1.15, 1.1);
      add(cylG(0.16, 0.15, 0.14, 9, true), m, 0, 0.07, -0.01);
      add(boxG(0.26, 0.2, 0.05), m, 0, 0.02, -0.14, 0.25);
      break;
    }
    case 'silverleaf_helm': {
      const ring = add(G('circlet', () => new THREE.TorusGeometry(0.135, 0.016, 5, 14)), metal(c, 0.25), 0, 0.2, 0, Math.PI / 2);
      void ring;
      add(G('leafgem', () => new THREE.OctahedronGeometry(0.035, 0)), new THREE.MeshStandardMaterial({ color: def.accent ?? 0x30c040, emissive: 0x104010, metalness: 0.2, roughness: 0.2, flatShading: true }), 0, 0.23, 0.135, 0, 0, 0, 0.7, 1.4, 0.4);
      for (const s of [1, -1]) add(coneG(0.03, 0.12, 4), metal(c, 0.25), s * 0.1, 0.24, 0.07, 0, 0, s * 0.7);
      break;
    }
    case 'horned_helm': {
      const m = metal(c, 0.5);
      add(domeGeo(0.165), m, 0, 0.14, 0, 0, 0, 0, 1, 1.05, 1.05);
      add(cylG(0.168, 0.168, 0.1, 10), m, 0, 0.09, 0);
      add(boxG(0.035, 0.13, 0.04), m, 0, 0.07, 0.165);
      for (const s of [1, -1]) {
        add(coneG(0.045, 0.22, 6), leather(def.accent ?? 0xd8d0b0), s * 0.2, 0.25, 0, 0, 0, -s * 1.0);
        add(coneG(0.03, 0.14, 6), leather(def.accent ?? 0xd8d0b0), s * 0.3, 0.36, 0, 0, 0, -s * 0.2);
      }
      break;
    }
    case 'crown_pale': {
      const m = metal(c, 0.2);
      add(cylG(0.17, 0.165, 0.07, 12, true), m, 0, 0.13, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        add(coneG(0.025, 0.1 + (i % 2) * 0.05, 4), m, Math.sin(a) * 0.165, 0.2 + (i % 2) * 0.025, Math.cos(a) * 0.165);
      }
      add(G('crowngem', () => new THREE.OctahedronGeometry(0.03, 0)), new THREE.MeshStandardMaterial({ color: def.accent ?? 0x80d0ff, emissive: 0x204060, metalness: 0.2, roughness: 0.2, flatShading: true }), 0, 0.14, 0.17);
      break;
    }
    case 'steel_helmet': {
      const m = metal(c, 0.25);
      add(domeGeo(0.162), m, 0, 0.15, 0, 0, 0, 0, 1, 1.1, 1.05);
      add(cylG(0.165, 0.158, 0.17, 10), m, 0, 0.07, 0);
      add(boxG(0.22, 0.025, 0.02), metal(0x101010, 0.6), 0, 0.12, 0.165);
      add(boxG(0.025, 0.1, 0.03), m, 0, 0.06, 0.168);
      add(boxG(0.035, 0.12, 0.26), cloth(def.accent ?? 0x7a1e1e), 0, 0.31, -0.02);
      break;
    }
    default: {
      // iron: rounded skull cap with rim and nasal guard
      const m = metal(c, 0.45);
      add(domeGeo(0.16), m, 0, 0.14, 0, 0, 0, 0, 1, 1.12, 1.05);
      add(cylG(0.166, 0.166, 0.05, 10), metal(new THREE.Color(c).multiplyScalar(0.7).getHex(), 0.5), 0, 0.14, 0);
      add(boxG(0.035, 0.13, 0.03), m, 0, 0.08, 0.16);
      for (const s of [1, -1]) add(boxG(0.025, 0.11, 0.09), m, s * 0.15, 0.08, 0.06);
    }
  }
  return g;
}
