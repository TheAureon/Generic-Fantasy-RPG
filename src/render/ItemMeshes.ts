import * as THREE from 'three';
import type { ItemDef } from '../data/items';
import { baseOf } from '../data/items';
import { box, boxGeo, coneGeo, cylGeo, mat, mesh, sphereGeo } from './Materials';
import { propObject, type ModelName } from './Assets';
import { buildHelmetModel } from './Armor';

const LIBRARY_ITEMS: Record<string, [ModelName, number]> = {
  apple: ['apple', 0.16], cheese: ['cheese', 0.16], amethyst: ['gem_pink', 0.2], ruby: ['gem_pink', 0.2],
  redbloom: ['flower_red', 0.4], capcrown: ['mushroom_red', 0.3], dragon_scale: ['gem_pink', 0.15],
};

/**
 * Builds a held/display model for an item. Weapons are built with the grip
 * at the origin and the blade/head pointing along +Y.
 */
export function buildItemMesh(def: ItemDef): THREE.Group {
  const g = new THREE.Group();
  const c = def.color;
  const a = def.accent ?? 0x5a3a20;
  if (def.weapon) {
    const w = def.weapon;
    const glow = w.fire ? mat(c, { emissive: 0x401000 }) : mat(c);
    switch (w.kind) {
      case 'dagger':
        g.add(box(0.05, 0.16, 0.05, a, 0, 0, 0));
        g.add(box(0.18, 0.04, 0.06, 0x707070, 0, 0.09, 0));
        g.add(mesh(boxGeo(0.06, 0.34, 0.02), glow, 0, 0.28, 0));
        break;
      case 'sword': {
        g.add(box(0.05, 0.2, 0.05, a, 0, 0, 0));
        g.add(box(0.06, 0.06, 0.06, 0x707070, 0, -0.12, 0));
        g.add(box(0.28, 0.05, 0.07, w.fire ? a : 0x8a8a8a, 0, 0.12, 0));
        const blade = mesh(boxGeo(0.08, 0.82, 0.025), glow, 0, 0.56, 0);
        g.add(blade);
        g.add(mesh(coneGeo(0.057, 0.12, 4), glow, 0, 1.03, 0));
        if (w.fire) g.add(mesh(boxGeo(0.03, 0.78, 0.03), mat(0xff6a20, { emissive: 0xff4010 }), 0, 0.56, 0));
        break;
      }
      case 'axe':
        g.add(box(0.05, 0.75, 0.05, a, 0, 0.3, 0));
        g.add(box(0.04, 0.22, 0.26, c, 0, 0.6, 0.13));
        g.add(box(0.03, 0.3, 0.06, c, 0, 0.6, 0.26));
        break;
      case 'mace':
        g.add(box(0.05, 0.7, 0.05, a, 0, 0.28, 0));
        g.add(mesh(sphereGeo(0.12, 0), mat(c), 0, 0.68, 0));
        break;
      case 'greatsword':
        g.add(box(0.06, 0.38, 0.06, a, 0, 0, 0));
        g.add(box(0.4, 0.06, 0.08, 0x8a8a8a, 0, 0.2, 0));
        g.add(mesh(boxGeo(0.12, 1.25, 0.03), glow, 0, 0.85, 0));
        g.add(mesh(coneGeo(0.085, 0.16, 4), glow, 0, 1.55, 0));
        break;
      case 'warhammer':
        g.add(box(0.06, 1.2, 0.06, a, 0, 0.4, 0));
        g.add(box(0.22, 0.22, 0.42, c, 0, 1.0, 0));
        break;
      case 'bow': {
        // limbs along +Y/-Y around the grip
        const limbM = mat(c);
        const up = mesh(boxGeo(0.04, 0.55, 0.05), limbM, 0, 0.3, -0.05);
        up.rotation.x = 0.25;
        const dn = mesh(boxGeo(0.04, 0.55, 0.05), limbM, 0, -0.3, -0.05);
        dn.rotation.x = -0.25;
        g.add(up, dn, box(0.06, 0.16, 0.06, a, 0, 0, 0));
        const str = mesh(boxGeo(0.01, 1.1, 0.01), mat(0xeeeeee), 0, 0, -0.16, false);
        str.name = 'string';
        g.add(str);
        break;
      }
      case 'staff':
        g.add(box(0.05, 1.5, 0.05, a, 0, 0.3, 0));
        g.add(mesh(sphereGeo(0.09, 0), mat(c, { emissive: c }), 0, 1.1, 0));
        break;
    }
    return g;
  }
  if (def.shield) {
    // face normal along +X, centred on origin
    const s = mesh(cylGeo(0.36, 0.36, 0.06, 8), mat(c), 0, 0, 0);
    s.rotation.z = Math.PI / 2;
    g.add(s);
    const boss = mesh(sphereGeo(0.08, 0), mat(a), 0.05, 0, 0);
    g.add(boss);
    const rim = mesh(cylGeo(0.38, 0.38, 0.04, 8), mat(a), -0.01, 0, 0);
    rim.rotation.z = Math.PI / 2;
    g.add(rim);
    return g;
  }
  // library models for a few ground items
  const lib = LIBRARY_ITEMS[baseOf(def)!];
  if (lib) {
    const o = propObject(lib[0], lib[1]);
    if (o) { g.add(o); return g; }
  }
  // generic ground models
  switch (def.type) {
    case 'potion': {
      g.add(mesh(sphereGeo(0.1, 1), mat(c, { emissive: new THREE.Color(c).multiplyScalar(0.3).getHex() }), 0, 0.1, 0));
      g.add(box(0.05, 0.08, 0.05, 0xd0d0d0, 0, 0.22, 0));
      g.add(box(0.06, 0.03, 0.06, 0x6a4a2a, 0, 0.27, 0));
      break;
    }
    case 'food':
      if (def.id === 'apple') g.add(mesh(sphereGeo(0.08, 0), mat(c), 0, 0.08, 0));
      else if (def.id === 'mead') { g.add(mesh(cylGeo(0.07, 0.08, 0.26, 6), mat(c), 0, 0.13, 0)); }
      else g.add(box(0.22, 0.1, 0.14, c, 0, 0.05, 0));
      break;
    case 'book':
      g.add(box(0.22, 0.06, 0.3, c, 0, 0.03, 0));
      g.add(box(0.2, 0.065, 0.02, a, 0, 0.03, 0.12));
      break;
    case 'armor':
      if (def.armor?.slot === 'head') g.add(box(0.3, 0.26, 0.3, c, 0, 0.13, 0));
      else { g.add(box(0.5, 0.12, 0.4, c, 0, 0.06, 0)); g.add(box(0.2, 0.1, 0.2, def.accent ?? c, 0.2, 0.12, 0)); }
      break;
    case 'jewelry':
    case 'quest':
      if (def.id === 'heart_crystal') {
        const cr = mesh(new THREE.OctahedronGeometry(0.25, 0), mat(c, { emissive: 0x801030 }), 0, 0.45, 0);
        cr.name = 'spin';
        g.add(cr);
      } else if (def.id === 'bandit_letter') {
        g.add(box(0.25, 0.02, 0.18, c, 0, 0.01, 0));
        g.add(box(0.05, 0.03, 0.05, 0xa02020, 0, 0.02, 0));
      } else {
        const t = mesh(new THREE.TorusGeometry(0.07, 0.025, 4, 8), mat(c), 0, 0.08, 0);
        g.add(t);
        if (def.accent) g.add(mesh(sphereGeo(0.035, 0), mat(def.accent, { emissive: def.accent }), 0, 0.16, 0));
      }
      break;
    case 'ammo':
      for (let i = 0; i < 3; i++) {
        const ar = box(0.02, 0.6, 0.02, 0x7a5230, i * 0.05 - 0.05, 0.02, 0);
        ar.rotation.x = Math.PI / 2;
        g.add(ar);
      }
      break;
    default:
      g.add(mesh(sphereGeo(0.12, 0), mat(c), 0, 0.1, 0));
  }
  return g;
}

/** Helmet model to put on a head slot (origin = top of neck). */
export function buildHelmet(def: ItemDef): THREE.Group {
  return buildHelmetModel(def);
}

/** Old box helmets (kept for reference). */
export function buildBoxHelmet(def: ItemDef): THREE.Group {
  const g = new THREE.Group();
  const c = def.color;
  switch (baseOf(def)) {
    case 'leather_hood':
      g.add(box(0.3, 0.3, 0.3, c, 0, 0.15, -0.01));
      g.add(box(0.26, 0.12, 0.08, c, 0, 0.04, -0.14));
      break;
    case 'silverleaf_helm': {
      const t = mesh(new THREE.TorusGeometry(0.135, 0.02, 4, 10), mat(c), 0, 0.22, 0);
      t.rotation.x = Math.PI / 2;
      g.add(t);
      g.add(mesh(sphereGeo(0.03, 0), mat(def.accent ?? 0x30c040, { emissive: 0x104010 }), 0, 0.22, 0.14));
      break;
    }
    case 'horned_helm':
      g.add(box(0.3, 0.28, 0.3, c, 0, 0.16, 0));
      g.add(box(0.04, 0.12, 0.04, c, 0, 0.12, 0.15));
      for (const s of [-1, 1]) {
        const h = mesh(coneGeo(0.05, 0.32, 5), mat(def.accent ?? 0xd8d0b0), s * 0.2, 0.32, 0);
        h.rotation.z = -s * 0.8;
        g.add(h);
      }
      break;
    default:
      g.add(box(0.29, 0.25, 0.29, c, 0, 0.16, 0));
      g.add(box(0.31, 0.04, 0.31, def.accent ?? c, 0, 0.06, 0));
      g.add(box(0.04, 0.12, 0.03, c, 0, 0.09, 0.15));
      if (baseOf(def) === 'steel_helmet') g.add(box(0.04, 0.08, 0.22, def.accent ?? 0x7a1e1e, 0, 0.32, 0));
  }
  return g;
}
