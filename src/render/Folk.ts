import * as THREE from 'three';
import type { AnimState } from './Characters';
import { Beast } from './Beasts';
import { tube, blob, spike, type V3, type Paint } from './Sculpt';

const clamp = THREE.MathUtils.clamp;
const smooth = (t: number) => t * t * (3 - 2 * t);
const hump = (t: number) => Math.sin(clamp(t, 0, 1) * Math.PI);
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

// ===================================================================== brutes: goblins, orcs, ogres, trolls, demons, the armoured dead
export type HeadKind = 'goblin' | 'orc' | 'ogre' | 'troll' | 'demon' | 'skull' | 'man';
export type WeaponKind = 'club' | 'greatclub' | 'axe' | 'cleaver' | 'sword' | 'greatsword' | 'dagger' | 'staff' | 'bomb' | 'mace' | 'macuahuitl' | 'spear' | 'none';

export interface BruteSpec {
  height: number;
  head: HeadKind;
  skin: number;
  cloth: number;
  /** body proportions, 1 = an ordinary man */
  shoulders?: number; belly?: number; legs?: number; arms?: number; limbs?: number; headSize?: number; hunch?: number;
  eyes?: number;
  hair?: number;
  armor?: number;
  helm?: 'helm' | 'horned' | 'crown' | 'spiked' | 'hood' | 'jaguar';
  /** a fan of long plumes behind the head */
  feathers?: number[];
  /** spotted pelt over the shoulders and back */
  spots?: boolean;
  crown?: number;
  pauldrons?: boolean;
  fur?: number;
  weapon?: WeaponKind;
  shield?: number;
  /** extra glow on the weapon (staves, frost blades) */
  glow?: number;
  /** a bony, starved body: ribs and thin limbs (the dead) */
  bones?: boolean;
  /** bat wings in this colour, and how high it hovers */
  wings?: number;
  hover?: number;
  seed?: number;
}

export class BruteBeast extends Beast {
  private hips: THREE.Group; private spine: THREE.Group; private chest: THREE.Group; private neck: THREE.Group; private head: THREE.Group; private jaw: THREE.Group;
  private legs: THREE.Group[][] = []; private arms: THREE.Group[][] = []; private strips: THREE.Object3D[] = [];
  private hunch: number; private hipY: number; private weapon: WeaponKind; private wings: { sh: THREE.Group; el: THREE.Group }[] = [];

  constructor(public spec: BruteSpec) {
    super(spec.seed ?? Math.round(spec.skin % 9973 + spec.height * 100), 1);
    const S = spec;
    const sh = S.shoulders ?? 1, bl = S.belly ?? 0.3, lg = S.legs ?? 1, am = S.arms ?? 1, lm = S.limbs ?? 1, hs = S.headSize ?? 1;
    this.hunch = S.hunch ?? 0.15;
    this.weapon = S.weapon ?? 'none';
    const SK: Paint = { top: S.skin, bottom: shade(S.skin, S.bones ? 0.75 : 0.72), jitter: 0.08 };
    const CL: Paint = { top: S.cloth, bottom: shade(S.cloth, 0.7), jitter: 0.12 };
    const AR: Paint | null = S.armor !== undefined ? { top: S.armor, bottom: shade(S.armor, 0.55), jitter: 0.05 } : null;
    const DARK: Paint = { top: 0x16120e };
    const thigh = 0.48 * lg, shin = 0.44 * lg;
    this.hipY = thigh + shin + 0.08;
    this.stride = 1.5 * lg;

    // ---- hips and legs
    this.hips = this.J(this.body, 0, this.hipY, 0);
    this.put(this.hips, blob([0.24 * sh + bl * 0.08, 0.17, 0.18 + bl * 0.06], CL, 0.08));
    for (const s of [-1, 1]) {
      const r = (S.bones ? 0.07 : 0.12) * lm;
      const L = this.limb(this.hips, [s * 0.14 * sh, -0.04, 0], [[s * 0.02, -thigh, 0.03], [0, -shin, -0.03]], [r * 1.15, r * 0.85, r * 0.7], S.bones ? SK : CL, 0.06, 7);
      this.put(L[2], blob([r * 0.9, r * 0.55, r * 1.5], AR ?? DARK, 0.08, 0), 0, -0.03, r * 0.6);
      if (AR) this.put(L[1], blob([r * 0.95, r * 0.8, r * 0.9], AR, 0.05, 0), 0, 0.02, 0.03); // knee plates
      if (S.bones) this.put(L[1], tube([[0, -shin * 0.85, 0], [0, -shin * 0.95, 0]], [r * 1.05, r * 1.05], AR ?? CL, { sides: 7 }));
      this.legs.push(L);
    }
    // a loincloth or tabard hanging front and back, in strips that sway
    for (const z of [1, -1]) for (let k = -1; k <= 1; k++) {
      const st = this.J(this.hips, k * 0.1 * sh, -0.06, z * (0.17 + bl * 0.05));
      this.put(st, tube([[0, 0, 0], [0, -0.16, z * 0.02], [0, -0.34 - Math.abs(k) * -0.04, z * 0.01]], [0.06, 0.055, 0.045], { ...CL, tip: shade(S.cloth, 0.5), tipFrom: 0.5 }, { squash: [1, 0.2], sides: 5, lumps: 0.15 }));
      this.strips.push(st);
    }

    // ---- torso
    this.spine = this.J(this.hips, 0, 0.08, 0);
    const chestW = 0.3 * sh, torsoH = 0.5;
    if (S.bones) {
      this.put(this.spine, tube([[0, 0, -0.04], [0, torsoH * 0.5, -0.06], [0, torsoH, -0.04]], [0.05, 0.05, 0.05], SK, { sides: 6 }));
      for (let k = 0; k < 5; k++) { // ribs
        const y = torsoH * 0.35 + k * 0.07, w = chestW * (0.75 + Math.sin((k / 4) * Math.PI) * 0.25);
        this.put(this.spine, tube([[-w, y, -0.02], [-w * 0.8, y - 0.02, 0.12], [0, y - 0.05, 0.17], [w * 0.8, y - 0.02, 0.12], [w, y, -0.02]], [0.025, 0.03, 0.025, 0.03, 0.025], SK, { sides: 4, cap: false }));
      }
      this.put(this.spine, blob([chestW * 0.6, 0.1, 0.14], SK, 0.1), 0, 0.02, 0); // pelvis
    } else {
      this.put(this.spine, tube([[0, 0, 0], [0, torsoH * 0.45, 0.04 + bl * 0.1], [0, torsoH, 0.0]], [0.2 * sh + bl * 0.06, 0.22 * sh + bl * 0.22, 0.27 * sh], SK, { squash: [1.25, 0.95], lumps: 0.05, sides: 9 }));
      if (bl > 0.25) this.put(this.spine, blob([0.2 * sh + bl * 0.06, 0.2 + bl * 0.05, 0.17 + bl * 0.1], SK, 0.05), 0, torsoH * 0.3, 0.05 + bl * 0.07);
    }
    this.chest = this.J(this.spine, 0, torsoH, 0);
    if (!S.bones) this.put(this.chest, blob([chestW * 1.05, 0.2, 0.22], SK, 0.07), 0, 0.02, 0.0);
    if (AR) {
      // breastplate and fauld
      const ar = S.bones ? 0.62 : 1;
      this.put(this.chest, blob([chestW * 1.08 * ar + 0.04, 0.2, 0.22 * ar + 0.03], AR, 0.03), 0, 0.0, 0.02);
      if (!S.bones) this.put(this.spine, tube([[0, torsoH * 0.25, 0], [0, torsoH * 0.75, 0]], [0.24 * sh + bl * 0.1, 0.26 * sh + bl * 0.12], AR, { squash: [1.2, 0.95], sides: 9 }));
      this.put(this.chest, blob([0.05, 0.12, 0.03], { top: shade(S.armor!, 1.3) }, 0, 0), 0, 0.0, S.bones ? 0.19 : 0.26); // ridge
      this.put(this.hips, tube([[0, 0.06, 0], [0, 0.12, 0]], [(S.bones ? 0.17 : 0.25) * sh + bl * 0.08, (S.bones ? 0.17 : 0.25) * sh + bl * 0.08], { top: 0x3a2a1a }, { squash: [1, 0.8], sides: 9 })); // belt
    } else {
      this.put(this.hips, tube([[0, 0.05, 0], [0, 0.11, 0]], [0.23 * sh + bl * 0.08, 0.23 * sh + bl * 0.08], { top: 0x3a2a1a }, { squash: [1, 0.85], sides: 9 }));
    }
    if (S.fur !== undefined) {
      const F: Paint = { top: S.fur, bottom: shade(S.fur, 0.6), jitter: 0.2 };
      this.put(this.chest, blob([chestW * 1.2, 0.12, 0.26], F, 0.25), 0, 0.16, -0.02);
      for (let k = 0; k < 12; k++) { const a = (k / 11 - 0.5) * 3; const t = this.put(this.chest, spike(0.06, 0.18, F, 4), Math.sin(a) * chestW * 1.1, 0.18, -Math.cos(a) * 0.18); t.rotation.set(-1.2, 0, -Math.sin(a) * 0.8); }
    }

    if (S.spots) {
      // a jaguar pelt over the shoulders and down the back
      const PEL: Paint = { top: 0xd8a040, bottom: 0xb07820, jitter: 0.1 };
      this.put(this.chest, blob([chestW * 1.15, 0.1, 0.24], PEL, 0.1), 0, 0.14, -0.02);
      this.put(this.chest, tube([[0, 0.12, -0.2], [0, -0.15, -0.26], [0, -0.45, -0.24]], [0.2, 0.22, 0.16], PEL, { squash: [1.3, 0.3], sides: 6 }));
      for (let k = 0; k < 16; k++) { const a = k * 2.2; this.put(this.chest, blob([0.03, 0.03, 0.012], { top: 0x2a1a10 }, 0, 0), Math.sin(a) * chestW * 0.9, 0.14 - (k % 5) * 0.12, -0.27 - (k % 2) * 0.02); }
    }

    // ---- arms
    const upper = 0.36 * am, fore = 0.34 * am;
    for (const s of [-1, 1]) {
      const r = (S.bones ? 0.055 : 0.1) * lm;
      const A = this.limb(this.chest, [s * (chestW + r * 0.6), 0.08, 0], [[s * 0.04, -upper, 0.02], [0, -fore, 0.08], [0, -0.1 * am, 0.02]], [r * 1.1, r * 0.85, r * 0.75, r * 0.7], S.bones ? SK : SK, 0.05, 7);
      this.put(A[3], blob([r * 0.95, r * 0.9, r * 1.0], SK, 0.08, 0), 0, -0.02, 0.01); // fist
      if (S.pauldrons && AR) {
        this.put(A[0], blob([r * 2.1, r * 1.5, r * 2.0], AR, 0.04, 0), s * 0.02, 0.04, 0);
        for (let k = 0; k < 2; k++) { const sp = this.put(A[0], spike(0.035, 0.16, AR, 4), s * (0.06 + k * 0.05), 0.12, -0.02 + k * 0.04); sp.rotation.z = -s * 0.5; }
      } else this.put(A[0], blob([r * 1.15, r * 1.1, r * 1.15], AR ?? SK, 0.05, 0), 0, 0.01, 0);
      if (AR) this.put(A[1], tube([[0, -fore * 0.55, 0.05], [0, -fore * 0.95, 0.08]], [r * 1.0, r * 0.95], AR, { sides: 7 })); // vambrace
      this.arms.push(A);
    }
    this.buildWeapon(S, AR);
    if (S.wings !== undefined) for (const s of [-1, 1]) {
      const w = this.batWing(this.chest, s, 1.6, SK, S.wings, shade(S.wings, 0.4));
      w.sh.position.set(s * 0.12, 0.06, -0.16);
      this.wings.push(w);
    }
    if (S.shield !== undefined) {
      const sg = this.J(this.arms[0][2], -0.08, -0.12, 0.04);
      sg.rotation.set(0, -Math.PI / 2, 0);
      this.put(sg, tube([[0, 0, -0.02], [0, 0, 0.04]], [0.36, 0.34], { top: S.shield, bottom: shade(S.shield, 0.7), jitter: 0.1 }, { sides: 10, segs: 1 }));
      this.put(sg, tube([[0, 0, 0.03], [0, 0, 0.05]], [0.37, 0.37], { top: 0x5a5a60 }, { sides: 10, segs: 1 }));
      this.put(sg, blob([0.08, 0.08, 0.05], { top: 0x8a8a90 }, 0, 0), 0, 0, 0.07);
    }

    // ---- neck and head
    this.neck = this.J(this.chest, 0, 0.17, 0.02);
    this.put(this.neck, tube([[0, 0, 0], [0, 0.07, 0.02], [0, 0.12, 0.04]], S.bones ? [0.04, 0.04, 0.04] : [0.11 * sh, 0.1, 0.09], SK, { sides: 7 }));
    this.head = this.J(this.neck, 0, 0.12, 0.05);
    this.head.add(this.headSlot);
    this.head.scale.setScalar(hs);
    this.jaw = this.J(this.head, 0, 0.0, 0.04);
    this.buildHead(S, SK, AR);

    // fit to the asked height
    const box = new THREE.Box3().setFromObject(this.root);
    const h = Math.max(0.5, box.max.y - Math.min(0, box.min.y));
    this.scaleK = S.height / h;
    this.finish(h);
  }

  private eye(c: number, x: number, y: number, z: number, r = 0.025) {
    this.put(this.head, blob([r, r * 0.8, r * 0.5], { top: c }, 0, 0), x, y, z, this.glow(c, 1.8));
  }

  private buildHead(S: BruteSpec, SK: Paint, AR: Paint | null) {
    const H = this.head, J = this.jaw, eyes = S.eyes ?? 0xffc040;
    const tooth: Paint = { top: 0xf0e8d0, bottom: 0xb8ac90 };
    const brow = shade(S.skin, 0.78);
    switch (S.head) {
      case 'goblin': {
        this.put(H, blob([0.13, 0.12, 0.13], SK, 0.07), 0, 0.08, -0.01);
        this.put(H, blob([0.12, 0.035, 0.05], { top: brow }, 0.1, 0), 0, 0.12, 0.1);
        for (const s of [-1, 1]) {
          // great pointed ears swept back
          this.put(H, tube([[0, 0, 0], [s * 0.12, 0.04, -0.04], [s * 0.26, 0.09, -0.1]], [0.05, 0.035, 0.004], { ...SK, tip: shade(S.skin, 0.6), tipFrom: 0.6 }, { squash: [0.4, 1], sides: 5 }), s * 0.11, 0.08, 0);
          this.eye(eyes, s * 0.055, 0.1, 0.115, 0.022);
        }
        this.put(H, tube([[0, 0.08, 0.12], [0, 0.04, 0.2], [0, -0.01, 0.24]], [0.035, 0.03, 0.01], SK, { sides: 5 })); // the long nose
        this.put(J, blob([0.1, 0.04, 0.08], SK, 0.05, 0), 0, -0.02, 0.05);
        for (let k = -2; k <= 2; k++) { const t = this.put(J, spike(0.01, 0.035, tooth, 3), k * 0.03, 0.01, 0.12 - Math.abs(k) * 0.01); t.rotation.x = 0; }
        break;
      }
      case 'orc': {
        this.put(H, blob([0.16, 0.15, 0.16], SK, 0.06), 0, 0.1, 0);
        this.put(H, blob([0.16, 0.045, 0.07], { top: brow }, 0.1, 0), 0, 0.15, 0.11);
        this.put(H, blob([0.055, 0.04, 0.05], SK, 0.05, 0), 0, 0.08, 0.16); // flat nose
        for (const s of [-1, 1]) {
          this.eye(eyes, s * 0.065, 0.12, 0.145, 0.022);
          const ear = this.put(H, tube([[0, 0, 0], [s * 0.06, 0.02, -0.02], [s * 0.12, 0.06, -0.05]], [0.035, 0.025, 0.004], SK, { squash: [0.4, 1], sides: 4 }), s * 0.14, 0.1, -0.01);
          ear.rotation.z = 0;
        }
        this.put(J, blob([0.15, 0.07, 0.12], SK, 0.05, 0), 0, -0.02, 0.06);
        for (const s of [-1, 1]) { const t = this.put(J, spike(0.022, 0.1, tooth, 4), s * 0.08, 0.02, 0.14); t.rotation.z = -s * 0.15; }
        if (S.hair !== undefined && !S.helm) { // a top-knot
          this.put(H, blob([0.06, 0.05, 0.06], { top: S.hair }, 0.15, 0), 0, 0.26, -0.02);
          this.put(H, tube([[0, 0.28, -0.03], [0, 0.34, -0.1], [0, 0.22, -0.2]], [0.04, 0.035, 0.015], { top: S.hair }, { sides: 5 }));
        }
        break;
      }
      case 'ogre': {
        this.put(H, blob([0.15, 0.14, 0.15], SK, 0.08), 0, 0.1, -0.01);
        this.put(H, blob([0.15, 0.045, 0.07], { top: brow }, 0.12, 0), 0, 0.14, 0.09);
        this.put(H, blob([0.06, 0.06, 0.06], SK, 0.1, 0), 0, 0.07, 0.15);
        for (const s of [-1, 1]) { this.eye(eyes, s * 0.06, 0.11, 0.125, 0.018); this.put(H, blob([0.03, 0.05, 0.03], SK, 0.1, 0), s * 0.15, 0.09, 0); }
        this.put(J, blob([0.17, 0.08, 0.14], SK, 0.06, 0), 0, -0.03, 0.06); // the underbite
        for (const s of [-1, 1]) { const t = this.put(J, spike(0.02, 0.07, tooth, 4), s * 0.09, 0.03, 0.16); t.rotation.z = -s * 0.1; }
        for (let k = -2; k <= 2; k++) this.put(J, spike(0.012, 0.03, tooth, 3), k * 0.035, 0.04, 0.18);
        break;
      }
      case 'troll': {
        this.put(H, blob([0.15, 0.14, 0.15], SK, 0.1), 0, 0.1, -0.01);
        this.put(H, blob([0.15, 0.05, 0.07], { top: brow }, 0.15, 0), 0, 0.14, 0.09);
        this.put(H, tube([[0, 0.1, 0.12], [0, 0.04, 0.24], [0, -0.04, 0.28]], [0.06, 0.05, 0.025], SK, { sides: 6, lumps: 0.1 })); // drooping nose
        for (const s of [-1, 1]) { this.eye(eyes, s * 0.06, 0.12, 0.125, 0.018); }
        this.put(J, blob([0.14, 0.06, 0.12], SK, 0.08, 0), 0, -0.03, 0.05);
        for (const s of [-1, 1]) { const t = this.put(J, spike(0.025, 0.11, tooth, 4), s * 0.09, 0.02, 0.12); t.rotation.z = -s * 0.25; }
        if (S.hair !== undefined) {
          const HR: Paint = { top: S.hair, bottom: shade(S.hair, 0.6), jitter: 0.2 };
          this.put(H, blob([0.17, 0.12, 0.17], HR, 0.25), 0, 0.17, -0.04);
          for (let k = 0; k < 14; k++) { const a = (k / 13 - 0.5) * 3.2; const t = this.put(H, spike(0.05, 0.3, HR, 4), Math.sin(a) * 0.13, 0.15, -Math.cos(a) * 0.1 - 0.05); t.rotation.set(-2.2, 0, -Math.sin(a) * 0.5); }
        }
        break;
      }
      case 'demon': {
        this.put(H, blob([0.15, 0.15, 0.15], SK, 0.06), 0, 0.1, 0);
        this.put(H, blob([0.15, 0.04, 0.06], { top: brow }, 0.1, 0), 0, 0.15, 0.11);
        for (const s of [-1, 1]) {
          this.eye(eyes, s * 0.065, 0.12, 0.14, 0.028);
          this.put(H, tube([[0, 0, 0], [s * 0.1, 0.06, -0.02], [s * 0.16, 0.2, -0.06], [s * 0.12, 0.32, -0.14]], [0.055, 0.045, 0.03, 0.004], { top: 0x2a1a14, bottom: 0x4a3020, tip: 0x0a0806 }, { sides: 6 }), s * 0.1, 0.2, 0);
          this.put(H, tube([[0, 0, 0], [s * 0.06, 0.03, -0.03], [s * 0.12, 0.08, -0.06]], [0.03, 0.02, 0.003], SK, { squash: [0.4, 1], sides: 4 }), s * 0.14, 0.1, 0);
        }
        this.put(J, blob([0.13, 0.06, 0.12], SK, 0.05, 0), 0, -0.02, 0.06);
        for (const s of [-1, 1]) { const t = this.put(J, spike(0.015, 0.06, tooth, 3), s * 0.05, 0.03, 0.15); t.rotation.x = 0; }
        break;
      }
      case 'man': {
        this.put(H, blob([0.12, 0.14, 0.13], SK, 0.03), 0, 0.11, 0);
        this.put(H, blob([0.11, 0.03, 0.05], { top: brow }, 0.06, 0), 0, 0.15, 0.1);
        this.put(H, tube([[0, 0.13, 0.12], [0, 0.08, 0.15], [0, 0.06, 0.15]], [0.02, 0.026, 0.022], SK, { sides: 5 }));
        for (const s of [-1, 1]) {
          this.put(H, blob([0.02, 0.012, 0.01], { top: 0xf0ece0 }, 0, 0), s * 0.045, 0.12, 0.115);
          this.put(H, blob([0.01, 0.01, 0.008], { top: S.eyes ?? 0x1a120c }, 0, 0), s * 0.045, 0.12, 0.123, S.eyes !== undefined ? this.glow(S.eyes, 1.6) : this.mat);
          this.put(H, blob([0.015, 0.03, 0.02], SK, 0.05, 0), s * 0.12, 0.1, 0);
          // war paint: a bar across the eyes
          this.put(H, blob([0.05, 0.012, 0.01], { top: 0x1a1414 }, 0, 0), s * 0.05, 0.1, 0.118);
        }
        this.put(J, blob([0.09, 0.04, 0.08], SK, 0.04, 0), 0, 0.0, 0.05);
        if (S.hair !== undefined && !S.helm) this.put(H, blob([0.13, 0.1, 0.13], { top: S.hair }, 0.12), 0, 0.17, -0.03);
        break;
      }
      case 'skull': {
        const BN: Paint = { top: S.skin, bottom: shade(S.skin, 0.7), jitter: 0.06 };
        this.put(H, blob([0.12, 0.13, 0.135], BN, 0.04), 0, 0.12, 0);
        this.put(H, blob([0.09, 0.06, 0.06], BN, 0.04, 0), 0, 0.05, 0.08); // cheekbones and maxilla
        for (const s of [-1, 1]) {
          this.put(H, blob([0.035, 0.035, 0.02], { top: 0x0a0808 }, 0, 0), s * 0.045, 0.1, 0.12);
          this.eye(eyes, s * 0.045, 0.1, 0.13, 0.014);
        }
        this.put(H, blob([0.015, 0.025, 0.01], { top: 0x0a0808 }, 0, 0), 0, 0.06, 0.135);
        for (let k = -3; k <= 3; k++) this.put(H, blob([0.009, 0.014, 0.008], { top: 0xe8e0c8 }, 0, 0), k * 0.016, 0.025, 0.125 - Math.abs(k) * 0.004);
        this.put(J, tube([[-0.07, 0, -0.02], [0, -0.03, 0.08], [0.07, 0, -0.02]], [0.02, 0.03, 0.02], BN, { sides: 5 }), 0, 0.0, 0.02);
        for (let k = -3; k <= 3; k++) this.put(J, blob([0.009, 0.013, 0.008], { top: 0xe8e0c8 }, 0, 0), k * 0.016, 0.0, 0.1 - Math.abs(k) * 0.006);
        break;
      }
    }
    // helms and crowns
    if (S.helm === 'helm' || S.helm === 'horned' || S.helm === 'spiked') {
      const HM: Paint = AR ?? { top: 0x6a6a70, bottom: 0x3a3a40 };
      this.put(H, blob([0.165, 0.13, 0.17], HM, 0.03), 0, 0.17, -0.01);
      this.put(H, tube([[0, 0.14, 0.16], [0, 0.02, 0.18]], [0.02, 0.015], HM, { sides: 4 })); // nasal
      for (const s of [-1, 1]) this.put(H, blob([0.04, 0.08, 0.08], HM, 0.03, 0), s * 0.13, 0.06, 0.06); // cheek guards
      if (S.helm === 'horned') for (const s of [-1, 1]) this.put(H, tube([[0, 0, 0], [s * 0.12, 0.05, 0], [s * 0.18, 0.18, -0.02], [s * 0.15, 0.3, -0.05]], [0.045, 0.04, 0.025, 0.003], { top: 0xe8dcc0, bottom: 0xa89a7a, tip: 0x4a3a2a }, { sides: 6 }), s * 0.13, 0.2, 0);
      if (S.helm === 'spiked') { const sp = this.put(H, spike(0.04, 0.18, HM, 5), 0, 0.28, -0.01); sp.rotation.x = -0.1; }
    }
    if (S.helm === 'hood') {
      const HD: Paint = { top: S.cloth, bottom: shade(S.cloth, 0.6), jitter: 0.1 };
      this.put(H, blob([0.18, 0.17, 0.18], HD, 0.08), 0, 0.14, -0.04);
      this.put(H, tube([[0, 0.24, -0.08], [0, 0.32, -0.2], [0, 0.22, -0.32]], [0.07, 0.05, 0.01], HD, { sides: 5 }));
    }
    if (S.helm === 'jaguar') {
      // the jaguar's own head worn as a helm: the face looks out from between its jaws
      const PEL: Paint = { top: 0xd8a040, bottom: 0xb07820, jitter: 0.1 };
      this.put(H, blob([0.16, 0.12, 0.17], PEL, 0.05), 0, 0.2, -0.02);
      this.put(H, tube([[0, 0.24, 0.08], [0, 0.22, 0.2], [0, 0.18, 0.27]], [0.12, 0.1, 0.07], PEL, { squash: [1.1, 0.7], sides: 7 })); // the muzzle over the brow
      this.put(H, blob([0.03, 0.02, 0.02], { top: 0x2a1a14 }, 0, 0), 0, 0.2, 0.33);
      for (const s of [-1, 1]) {
        this.put(H, blob([0.04, 0.05, 0.02], PEL, 0.05, 0), s * 0.11, 0.31, -0.02);
        this.put(H, blob([0.02, 0.012, 0.01], { top: 0xe8c040 }, 0, 0), s * 0.07, 0.27, 0.2, this.glow(0xe8c040, 0.6));
        const f = this.put(H, spike(0.014, 0.07, { top: 0xf0e8d0 }, 3), s * 0.06, 0.13, 0.25); f.rotation.x = Math.PI;
        this.put(H, blob([0.06, 0.14, 0.04], PEL, 0.08, 0), s * 0.15, 0.04, -0.02); // pelt down the cheeks
      }
      for (let k = 0; k < 10; k++) { const a = k * 2.4; this.put(H, blob([0.022, 0.02, 0.012], { top: 0x2a1a10 }, 0, 0), Math.sin(a) * 0.12, 0.26 + (k % 3) * 0.02, Math.cos(a) * 0.1 - 0.04); }
    }
    if (S.feathers) {
      const n = S.feathers.length * 3;
      for (let k = 0; k < n; k++) {
        const a = (k / (n - 1) - 0.5) * 2.2, c = S.feathers[k % S.feathers.length], L = 0.4 + (1 - Math.abs(a) / 1.1) * 0.25;
        this.put(H, tube([[0, 0, 0], [Math.sin(a) * L * 0.5, Math.cos(a) * L * 0.55, -0.06], [Math.sin(a) * L, Math.cos(a) * L, -0.12]], [0.02, 0.04, 0.006], { top: c, bottom: shade(c, 0.6), tip: 0xf0e8d0, tipFrom: 0.85 }, { squash: [1, 0.2], sides: 5 }), 0, 0.22, -0.1);
      }
    }
    if (S.helm === 'crown') {
      const CR: Paint = { top: S.crown ?? 0xd8b040, bottom: shade(S.crown ?? 0xd8b040, 0.6) };
      this.put(H, tube([[0, 0.22, 0], [0, 0.26, 0]], [0.15, 0.155], CR, { sides: 10, segs: 1 }));
      for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const sp = this.put(H, spike(0.03, 0.12 + (k % 2) * 0.05, CR, 4), Math.sin(a) * 0.14, 0.25, Math.cos(a) * 0.14); sp.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2); }
      if (S.glow !== undefined) this.put(H, blob([0.025, 0.035, 0.02], { top: S.glow }, 0, 0), 0, 0.27, 0.15, this.glow(S.glow, 1.6));
    }
  }

  private buildWeapon(S: BruteSpec, AR: Paint | null) {
    const W = this.J(this.arms[1][3], 0, -0.03, 0.03);
    W.rotation.x = 1.35;
    W.add(this.rightHand);
    const WOOD: Paint = { top: 0x5a4028, bottom: 0x3a2818, jitter: 0.12 };
    const IRON: Paint = { top: 0x8a8a90, bottom: 0x4a4a50, jitter: 0.06 };
    const RUST: Paint = { top: 0x6a5040, bottom: 0x3a2a20, jitter: 0.15 };
    const grip = () => this.put(W, tube([[0, -0.1, 0], [0, 0.12, 0]], [0.03, 0.03], { top: 0x3a2a1a }, { sides: 5 }));
    const glowM = S.glow !== undefined ? this.glow(S.glow, 1.2) : null;
    switch (this.weapon) {
      case 'club':
        this.put(W, tube([[0, -0.12, 0], [0, 0.3, 0.01], [0, 0.7, 0]], [0.03, 0.06, 0.085], WOOD, { sides: 6, lumps: 0.15 }));
        break;
      case 'greatclub':
        this.put(W, tube([[0, -0.15, 0], [0, 0.4, 0.02], [0, 1.05, 0]], [0.04, 0.1, 0.16], WOOD, { sides: 7, lumps: 0.18 }));
        for (let k = 0; k < 9; k++) { const a = k * 2.3, y = 0.55 + (k % 3) * 0.17; const sp = this.put(W, spike(0.025, 0.09, IRON, 4), Math.sin(a) * 0.13, y, Math.cos(a) * 0.13); sp.rotation.set(Math.cos(a) * Math.PI / 2, 0, -Math.sin(a) * Math.PI / 2); }
        break;
      case 'mace':
        grip(); this.put(W, tube([[0, 0.1, 0], [0, 0.5, 0]], [0.025, 0.025], IRON, { sides: 5 }));
        this.put(W, blob([0.09, 0.1, 0.09], IRON, 0.02, 0), 0, 0.56, 0);
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const f = this.put(W, blob([0.02, 0.07, 0.05], IRON, 0, 0), Math.sin(a) * 0.08, 0.56, Math.cos(a) * 0.08); f.rotation.y = a; }
        break;
      case 'axe':
        this.put(W, tube([[0, -0.15, 0], [0, 0.65, 0]], [0.028, 0.03], WOOD, { sides: 5 }));
        this.put(W, tube([[0, 0.48, 0.02], [0, 0.55, 0.16], [0, 0.62, 0.22]], [0.09, 0.12, 0.14], AR ? IRON : RUST, { squash: [0.15, 1], sides: 6 }));
        break;
      case 'cleaver':
        grip();
        this.put(W, tube([[0, 0.12, 0.05], [0, 0.4, 0.07], [0, 0.6, 0.07]], [0.08, 0.1, 0.1], RUST, { squash: [0.12, 1], sides: 4 }));
        break;
      case 'sword': case 'greatsword': {
        const L = this.weapon === 'sword' ? 0.8 : 1.25, w = this.weapon === 'sword' ? 0.04 : 0.06;
        grip();
        this.put(W, tube([[-0.13, 0.12, 0], [0.13, 0.12, 0]], [0.025, 0.025], IRON, { sides: 5 }));
        this.put(W, tube([[0, 0.12, 0], [0, 0.12 + L * 0.6, 0], [0, 0.12 + L, 0]], [w, w * 0.9, 0.004], { top: 0xb8bcc4, bottom: 0x6a6e78, jitter: 0.04 }, { squash: [1, 0.2], sides: 4 }), 0, 0, 0, glowM ?? this.mat);
        this.put(W, blob([0.035, 0.035, 0.035], IRON, 0, 0), 0, -0.13, 0);
        break;
      }
      case 'dagger':
        grip();
        this.put(W, tube([[0, 0.12, 0], [0, 0.35, 0]], [0.03, 0.004], { top: 0xb8bcc4, bottom: 0x6a6e78 }, { squash: [1, 0.25], sides: 4 }));
        break;
      case 'staff':
        this.put(W, tube([[0, -0.7, 0], [0, 0.2, 0.01], [0, 0.95, 0]], [0.025, 0.03, 0.028], WOOD, { sides: 5, lumps: 0.15 }));
        for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; this.put(W, tube([[0, 0.9, 0], [Math.sin(a) * 0.06, 1.0, Math.cos(a) * 0.06], [Math.sin(a) * 0.03, 1.12, Math.cos(a) * 0.03]], [0.018, 0.014, 0.004], WOOD, { sides: 4 })); }
        this.put(W, blob([0.06, 0.06, 0.06], { top: S.glow ?? 0x9a60ff }, 0, 1), 0, 1.03, 0, this.glow(S.glow ?? 0x9a60ff, 2));
        break;
      case 'macuahuitl':
        // a flat wooden club edged with obsidian blades
        grip();
        this.put(W, tube([[0, 0.1, 0], [0, 0.5, 0], [0, 0.85, 0]], [0.06, 0.08, 0.07], WOOD, { squash: [0.25, 1], sides: 5 }));
        for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const b = this.put(W, spike(0.03, 0.07, { top: 0x1a1a22, bottom: 0x2a2a3a }, 3), 0, 0.22 + k * 0.11, s * 0.075); b.rotation.x = s * Math.PI / 2; }
        break;
      case 'spear':
        this.put(W, tube([[0, -0.9, 0], [0, 0.2, 0], [0, 1.0, 0]], [0.022, 0.024, 0.022], WOOD, { sides: 5 }));
        this.put(W, tube([[0, 1.0, 0], [0, 1.12, 0], [0, 1.28, 0]], [0.05, 0.045, 0.003], { top: 0x1a1a22, bottom: 0x3a3a4a }, { squash: [1, 0.25], sides: 4 }));
        for (let k = 0; k < 3; k++) this.put(W, tube([[0, 0.98, 0], [0.04 * (k - 1), 0.85, 0.02], [0.06 * (k - 1), 0.75, 0.03]], [0.012, 0.015, 0.004], { top: [0x2a8a4a, 0xc83a2a, 0x2a6ac8][k] }, { sides: 4 }));
        break;
      case 'bomb':
        W.rotation.x = 0.4;
        this.put(W, blob([0.1, 0.1, 0.1], { top: 0x2a2a2e, bottom: 0x141416 }, 0.02, 1), 0, 0.1, 0.06);
        this.put(W, tube([[0, 0.19, 0.06], [0.02, 0.25, 0.07], [0.05, 0.28, 0.06]], [0.012, 0.01, 0.008], { top: 0xa89060 }, { sides: 4 }));
        this.put(W, blob([0.025, 0.025, 0.025], { top: 0xffa030 }, 0, 0), 0.05, 0.29, 0.06, this.glow(0xff8020, 2.5));
        break;
    }
  }

  protected pose(s: AnimState) {
    const a = clamp(s.speed / 5, 0, 1), ph = this.phase, t = this.t;
    const run = clamp((s.speed - 3) / 3, 0, 1);
    this.hips.position.y = this.hipY + Math.abs(Math.sin(ph)) * 0.06 * a;
    this.hips.rotation.set(0, Math.sin(ph) * 0.1 * a, Math.sin(ph) * 0.04 * a);
    this.spine.rotation.set(this.hunch + run * 0.15 + Math.sin(t * 1.6) * 0.015, -Math.sin(ph) * 0.12 * a, 0);
    this.chest.rotation.set(0.04, 0, 0);
    this.neck.rotation.x = -this.hunch * 0.6;
    this.head.rotation.set(-this.hunch * 0.4 - 0.05, Math.sin(t * 0.37) * 0.15, 0);
    this.legs.forEach((L, i) => {
      const p = ph + i * Math.PI;
      L[0].rotation.x = -Math.sin(p) * (0.55 + run * 0.3) * a;
      L[1].rotation.x = Math.max(0, Math.sin(p + 1.3)) * (0.7 + run * 0.5) * a + 0.05;
      L[2].rotation.x = -L[1].rotation.x * 0.3;
    });
    this.arms.forEach((A, i) => {
      const sd = i ? 1 : -1, p = ph + i * Math.PI + Math.PI;
      const holds = i === 1 && this.weapon !== 'none';
      A[0].rotation.set(-Math.sin(p) * (0.45 + run * 0.4) * a - (holds ? 0.2 : 0) + Math.sin(t * 1.6 + i) * 0.02, 0, sd * 0.12);
      A[1].rotation.x = holds ? -0.7 : -0.3 - run * 0.5;
      A[2].rotation.x = 0;
    });
    if (this.spec.hover) {
      this.hips.position.y = this.hipY + this.spec.hover + Math.sin(t * 2.4) * 0.08;
      this.legs.forEach((L, i) => { L[0].rotation.x = 0.35 + Math.sin(t * 2.4 + i) * 0.1; L[1].rotation.x = 0.7; });
    }
    this.wings.forEach((w, i) => {
      const sd = i ? 1 : -1, f = Math.sin(t * 2.4 * Math.PI * 2 * (this.spec.hover ? 1 : 0.2));
      w.sh.rotation.set(0.3, sd * 0.5, sd * (f * 0.7 + 0.25));
      w.el.rotation.set(0, sd * 0.2, sd * Math.max(0, -f) * 0.5);
    });
    this.strips.forEach((st, i) => { st.rotation.x = Math.sin(t * 2.1 + i) * 0.08 - (i < 3 ? 1 : -1) * Math.sin(ph) * 0.15 * a; });
    this.jaw.rotation.x = Math.max(0, Math.sin(t * 0.8 + 1)) ** 8 * 0.25;
    if (s.attack >= 0) {
      const tt = clamp(s.attack, 0, 1), A = this.arms[1];
      if (s.attackKind === 2 || this.weapon === 'greatclub' || this.weapon === 'greatsword') {
        const up = tt < 0.45 ? smooth(tt / 0.45) : 1 - smooth((tt - 0.45) / 0.3);
        const after = tt > 0.45 ? hump((tt - 0.45) / 0.55) : 0;
        A[0].rotation.set(-2.8 * up + 0.4 * after, 0, 0.15);
        A[1].rotation.x = -0.9 * up - 0.2;
        if (this.spec.shield === undefined) this.arms[0][0].rotation.set(-2.4 * up + 0.3 * after, 0, -0.25);
        this.spine.rotation.x += tt < 0.45 ? -0.2 * up : 0.4 * after;
      } else if (this.weapon === 'dagger' || s.attackKind === 3) {
        const back = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
        const thrust = tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0;
        A[0].rotation.set(-0.4 * back - 1.4 * thrust, 0, 0.2);
        A[1].rotation.x = -1.6 * back + 0.2 * thrust;
        this.spine.rotation.y = -0.3 * back + 0.25 * thrust;
      } else {
        const sd = s.attackKind % 2 ? -1 : 1;
        const wind = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
        const swing = tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0;
        A[0].rotation.set(-1.6 * wind - 1.0 * swing, 0, 1.2 * wind * sd - 0.6 * swing * sd);
        A[1].rotation.x = -0.9 * wind - 0.2;
        this.spine.rotation.y = 0.45 * wind * sd - 0.5 * swing * sd;
      }
      this.jaw.rotation.x = 0.3 * hump(tt);
    }
    if (s.cast >= 0 || s.bow >= 0) {
      const l = s.cast >= 0 ? hump(clamp(s.cast, 0, 1)) * 0.6 + 0.4 : 1;
      this.arms.forEach((A, i) => { A[0].rotation.set(-1.4 * l, 0, (i ? 1 : -1) * 0.2); A[1].rotation.x = -0.3; });
    }
    if (s.block) { this.arms[0][0].rotation.set(-1.2, 0, 0.4); this.arms[0][1].rotation.x = -1.2; }
    if (s.stagger > 0) { this.spine.rotation.x -= s.stagger * 0.4; this.head.rotation.x -= s.stagger * 0.3; }
  }

  protected override die(k: number) {
    this.body.rotation.x = -k * 1.5;
    this.body.position.set(0, -k * 0.15, -k * this.hipY * 0.7);
    this.arms.forEach((A, i) => { A[0].rotation.set(-k * 2.4, 0, (i ? 1 : -1) * k * 0.6); });
  }
}

// ===================================================================== wraiths: ghosts, shades, the drowned and the burned
export interface WraithSpec {
  height: number;
  robe: number;
  glow: number;
  /** how see-through, 0 solid .. 1 gone */
  fade?: number;
  face?: 'hood' | 'veil' | 'hair' | 'crown' | 'halo';
  /** hair or veil colour */
  hair?: number;
  skin?: number;
  /** embers or motes drifting off it */
  embers?: boolean;
  seed?: number;
}

export class WraithBeast extends Beast {
  private float: THREE.Group; private chest: THREE.Group; private head: THREE.Group;
  private arms: THREE.Group[][] = []; private tatters: THREE.Group[] = []; private hairs: THREE.Group[] = [];
  private robeMat: THREE.MeshLambertMaterial; private base: number;
  constructor(public spec: WraithSpec) {
    super(spec.seed ?? Math.round(spec.robe % 9973), 1);
    const S = spec;
    this.robeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 1 - (S.fade ?? 0.18), emissive: S.glow, emissiveIntensity: 0.12, depthWrite: true });
    this.glowMats.push(this.robeMat);
    const R: Paint = { top: S.robe, bottom: shade(S.robe, 0.55), jitter: 0.12, tip: shade(S.robe, 0.35), tipFrom: 0.55 };
    const SK: Paint = { top: S.skin ?? 0xc8c4b8, bottom: shade(S.skin ?? 0xc8c4b8, 0.7) };
    this.base = 0.35;
    this.float = this.J(this.body, 0, this.base, 0);
    // the robe: wide at the hem, gathered at the shoulders
    this.put(this.float, tube([[0, 0.05, 0], [0, 0.5, 0.02], [0, 1.0, 0.02], [0, 1.32, 0]], [0.42, 0.34, 0.25, 0.22], R, { sides: 11, lumps: 0.08, cap: false, segs: 12 }), 0, 0, 0, this.robeMat);
    // tattered strips trailing from the hem
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * Math.PI * 2, L = 0.35 + (k * 37 % 10) / 30;
      const j = this.J(this.float, Math.sin(a) * 0.36, 0.08, Math.cos(a) * 0.36);
      j.rotation.y = a;
      this.put(j, tube([[0, 0, 0], [0, -L * 0.5, 0.04], [0, -L, 0.02]], [0.1, 0.07, 0.01], R, { squash: [1, 0.18], sides: 5 }), 0, 0, 0, this.robeMat);
      this.tatters.push(j);
    }
    this.chest = this.J(this.float, 0, 1.28, 0);
    this.put(this.chest, blob([0.27, 0.14, 0.18], R, 0.08), 0, 0, 0, this.robeMat);
    // long sleeves and bony hands
    for (const s of [-1, 1]) {
      const sh = this.J(this.chest, s * 0.25, 0.02, 0);
      this.put(sh, tube([[0, 0, 0], [s * 0.04, -0.28, 0.04], [s * 0.02, -0.56, 0.06]], [0.08, 0.1, 0.13], R, { sides: 7, cap: false }), 0, 0, 0, this.robeMat);
      const el = this.J(sh, s * 0.02, -0.54, 0.06);
      for (let f = 0; f < 4; f++) {
        const x = (f - 1.5) * 0.025;
        this.put(el, tube([[x, 0, 0], [x * 1.4, -0.09, 0.03], [x * 1.6, -0.17, 0.08]], [0.013, 0.01, 0.003], SK, { sides: 4 }));
      }
      this.put(el, blob([0.04, 0.035, 0.04], SK, 0.05, 0), 0, 0.01, 0);
      this.arms.push([sh, el]);
    }
    this.head = this.J(this.chest, 0, 0.18, 0.02);
    this.head.add(this.headSlot);
    const eyeM = this.glow(S.glow, 2.4);
    const face = S.face ?? 'hood';
    if (face === 'hood' || face === 'crown' || face === 'halo') {
      this.put(this.head, blob([0.19, 0.21, 0.2], R, 0.08), 0, 0.06, -0.03, this.robeMat);
      this.put(this.head, tube([[0, 0.2, -0.1], [0, 0.3, -0.2], [0, 0.22, -0.34]], [0.08, 0.05, 0.01], R, { sides: 5 }), 0, 0, 0, this.robeMat);
      this.put(this.head, blob([0.13, 0.15, 0.06], { top: 0x050406 }, 0, 0), 0, 0.04, 0.12); // the void under the hood
      for (const s of [-1, 1]) this.put(this.head, blob([0.03, 0.018, 0.01], { top: S.glow }, 0, 0), s * 0.05, 0.07, 0.17, eyeM);
      if (face === 'crown') {
        const CR: Paint = { top: S.hair ?? 0x3a2a1a, bottom: 0x1a1008 };
        this.put(this.head, tube([[0, 0.2, 0], [0, 0.23, 0]], [0.17, 0.17], CR, { sides: 9, segs: 1 }));
        for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; this.put(this.head, spike(0.03, 0.14, CR, 4), Math.sin(a) * 0.16, 0.22, Math.cos(a) * 0.16); this.put(this.head, blob([0.02, 0.03, 0.02], { top: S.glow }, 0, 0), Math.sin(a) * 0.16, 0.37, Math.cos(a) * 0.16, eyeM); }
      }
      if (face === 'halo') {
        const halo = this.put(this.head, tube([[0, 0, -0.01], [0, 0, 0.01]], [0.34, 0.34], { top: S.glow }, { sides: 16, segs: 1, cap: false }), 0, 0.12, -0.2, eyeM);
        void halo;
        for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; const r = this.put(this.head, spike(0.02, 0.14, { top: S.glow }, 3), Math.sin(a) * 0.36, 0.12 + Math.cos(a) * 0.36, -0.2, eyeM); r.rotation.z = -a; }
      }
    } else {
      // a pale dead face, with long hair or a bridal veil
      this.put(this.head, blob([0.1, 0.13, 0.11], SK, 0.04), 0, 0.06, 0.02);
      for (const s of [-1, 1]) {
        this.put(this.head, blob([0.026, 0.02, 0.01], { top: 0x0a0a0c }, 0, 0), s * 0.04, 0.08, 0.11);
        this.put(this.head, blob([0.014, 0.012, 0.006], { top: S.glow }, 0, 0), s * 0.04, 0.08, 0.118, eyeM);
        // tears of light down the cheeks
        if (face === 'veil') this.put(this.head, tube([[s * 0.04, 0.06, 0.112], [s * 0.042, 0.0, 0.11], [s * 0.04, -0.05, 0.1]], [0.006, 0.006, 0.003], { top: S.glow }, { sides: 3 }), 0, 0, 0, eyeM);
      }
      this.put(this.head, blob([0.025, 0.008, 0.006], { top: 0x2a1a1a }, 0, 0), 0, 0.0, 0.11);
      const HR: Paint = { top: S.hair ?? 0x2a3a30, bottom: shade(S.hair ?? 0x2a3a30, 0.6), jitter: 0.15 };
      this.put(this.head, blob([0.12, 0.1, 0.12], HR, 0.1), 0, 0.12, -0.02, face === 'veil' ? this.robeMat : this.mat);
      for (let k = 0; k < 9; k++) {
        const a = (k / 8 - 0.5) * 3.4;
        const j = this.J(this.head, Math.sin(a) * 0.1, 0.12, -Math.cos(a) * 0.08);
        const L = face === 'veil' ? 0.9 : 0.75;
        this.put(j, tube([[0, 0, 0], [Math.sin(a) * 0.04, -L * 0.4, -0.03], [Math.sin(a) * 0.05, -L, -0.06]], [0.04, 0.05, 0.02], HR, { squash: [1, 0.4], sides: 5 }), 0, 0, 0, face === 'veil' ? this.robeMat : this.mat);
        this.hairs.push(j);
      }
      if (face === 'veil') { // a crown of withered flowers
        for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 3; this.put(this.head, blob([0.03, 0.025, 0.03], { top: k % 2 ? 0xd8c8d0 : 0x9a8aa0 }, 0.2, 0), Math.sin(a) * 0.11, 0.17, Math.cos(a) * 0.07); }
      }
    }
    if (S.embers) {
      for (let k = 0; k < 8; k++) this.put(this.float, blob([0.025, 0.025, 0.025], { top: S.glow }, 0, 0), Math.sin(k * 2.4) * 0.3, 0.2 + k * 0.14, Math.cos(k * 2.4) * 0.3, eyeM);
    }
    const box = new THREE.Box3().setFromObject(this.root);
    const h = Math.max(0.5, box.max.y - Math.min(0, box.min.y));
    this.scaleK = S.height / h;
    this.finish(h);
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = (o as THREE.Mesh).material !== this.robeMat || (S.fade ?? 0.18) < 0.4; });
  }

  protected pose(s: AnimState) {
    const t = this.t, a = clamp(s.speed / 5, 0, 1);
    this.float.position.y = this.base + Math.sin(t * 1.7) * 0.07;
    this.float.rotation.set(a * 0.25 + Math.sin(t * 1.1) * 0.03, 0, Math.sin(t * 0.9) * 0.04);
    this.tatters.forEach((j, i) => { j.rotation.x = 0.15 + a * 0.5 + Math.sin(t * 3 + i * 1.3) * 0.18; j.rotation.z = Math.sin(t * 2.3 + i) * 0.1; });
    this.hairs.forEach((j, i) => { j.rotation.x = 0.1 + a * 0.4 + Math.sin(t * 1.6 + i * 0.7) * 0.1; j.rotation.z = Math.sin(t * 1.3 + i) * 0.06; });
    this.head.rotation.set(0.05 + Math.sin(t * 0.8) * 0.06, Math.sin(t * 0.5) * 0.25, Math.sin(t * 0.7) * 0.08);
    this.arms.forEach((A, i) => {
      const sd = i ? 1 : -1;
      A[0].rotation.set(-0.25 - a * 0.3 + Math.sin(t * 1.4 + i * 2) * 0.1, 0, sd * (0.15 + Math.sin(t * 1.1 + i) * 0.05));
      A[1].rotation.set(-0.3, 0, 0);
    });
    this.robeMat.emissiveIntensity = 0.12 + Math.sin(t * 2.5) * 0.04;
    if (s.attack >= 0) {
      const tt = clamp(s.attack, 0, 1);
      const back = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
      const lunge = tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0;
      this.arms.forEach((A, i) => { A[0].rotation.set(-1.0 * back - 1.6 * lunge, 0, (i ? 1 : -1) * (0.6 * back - 0.2 * lunge)); A[1].rotation.x = -0.6 * back; });
      this.float.rotation.x += 0.35 * lunge - 0.2 * back;
      this.float.position.z = 0.3 * lunge;
      this.robeMat.emissiveIntensity += lunge * 0.5;
    } else this.float.position.z = 0;
    if (s.cast >= 0) {
      const l = hump(clamp(s.cast, 0, 1)) * 0.5 + 0.5;
      this.arms.forEach((A, i) => { A[0].rotation.set(-1.5 * l, 0, (i ? 1 : -1) * 0.5 * l); });
      this.robeMat.emissiveIntensity += l * 0.4;
    }
    if (s.stagger > 0) this.float.rotation.x -= s.stagger * 0.4;
  }

  protected override die(k: number) {
    this.float.position.y = this.base * (1 - k) - k * 0.2;
    this.float.rotation.x = -k * 0.9;
    this.robeMat.opacity = (1 - (this.spec.fade ?? 0.18)) * (1 - k * 0.85);
    this.glowMats.forEach((m) => { if (m !== this.robeMat) m.emissiveIntensity = 2.4 * (1 - k); });
  }
}

// ===================================================================== who wears which body
const G_SKIN = 0x6a8a3e, ORC = 0x5e7a40, OGRE = 0xa89078, BONE = 0xd8ccb0;
export const BRUTES: Record<string, BruteSpec> = {
  goblin: { height: 1.35, head: 'goblin', skin: G_SKIN, cloth: 0x5a4a32, shoulders: 0.85, belly: 0.2, legs: 0.85, arms: 1.15, limbs: 0.75, headSize: 1.45, hunch: 0.35, weapon: 'cleaver' },
  goblin_shaman: { height: 1.35, head: 'goblin', skin: 0x7a8a52, cloth: 0x4a3a5a, shoulders: 0.8, belly: 0.1, legs: 0.85, arms: 1.1, limbs: 0.7, headSize: 1.45, hunch: 0.4, weapon: 'staff', glow: 0x60e080, helm: 'hood', eyes: 0x80ff80, fur: 0x6a5a40 },
  goblin_bomber: { height: 1.3, head: 'goblin', skin: 0x7a7a3e, cloth: 0x6a3a22, shoulders: 0.85, belly: 0.25, legs: 0.85, arms: 1.15, limbs: 0.75, headSize: 1.45, hunch: 0.3, weapon: 'bomb', helm: 'helm', armor: 0x5a4a3a },
  snagtooth: { height: 2.0, head: 'goblin', skin: 0x7a8a44, cloth: 0x4a3a2a, shoulders: 1.0, belly: 0.4, legs: 0.9, arms: 1.15, limbs: 0.95, headSize: 1.35, hunch: 0.3, weapon: 'axe', fur: 0x5a4a38, helm: 'horned', armor: 0x5a5048, eyes: 0xff9020 },
  orc: { height: 2.0, head: 'orc', skin: ORC, cloth: 0x4a3a2a, shoulders: 1.25, belly: 0.3, limbs: 1.25, headSize: 1.1, hunch: 0.2, weapon: 'axe', hair: 0x1a1410, eyes: 0xff6020 },
  orc_berserker: { height: 2.1, head: 'orc', skin: 0x6a7a40, cloth: 0x6a1a14, shoulders: 1.3, belly: 0.2, limbs: 1.3, headSize: 1.1, hunch: 0.25, weapon: 'greatclub', hair: 0x8a2a1a, eyes: 0xff3010, fur: 0x4a3a2a },
  orc_warlord: { height: 2.6, head: 'orc', skin: 0x56703a, cloth: 0x5a1a1a, shoulders: 1.35, belly: 0.35, limbs: 1.35, headSize: 1.05, hunch: 0.15, weapon: 'greatsword', armor: 0x4a4048, pauldrons: true, helm: 'horned', eyes: 0xff4010, fur: 0x2a221a },
  bandit_chief: { height: 2.25, head: 'orc', skin: 0x7a6a50, cloth: 0x3a2a20, shoulders: 1.25, belly: 0.35, limbs: 1.2, headSize: 1.05, hunch: 0.15, weapon: 'axe', armor: 0x5a4a3a, pauldrons: true, eyes: 0xffa030, hair: 0x2a1a10, fur: 0x5a4a30 },
  ogre: { height: 2.9, head: 'ogre', skin: OGRE, cloth: 0x4a3a28, shoulders: 1.35, belly: 0.65, legs: 0.8, arms: 1.1, limbs: 1.5, headSize: 0.85, hunch: 0.25, weapon: 'club', eyes: 0xd8a040 },
  ogre_chief: { height: 3.6, head: 'ogre', skin: 0x9a8268, cloth: 0x5a2a14, shoulders: 1.4, belly: 0.7, legs: 0.8, arms: 1.1, limbs: 1.55, headSize: 0.85, hunch: 0.2, weapon: 'greatclub', armor: 0x6a5a4a, pauldrons: true, eyes: 0xff9030 },
  giant: { height: 4.2, head: 'ogre', skin: 0xb8a088, cloth: 0x5a4a32, shoulders: 1.3, belly: 0.6, legs: 1.0, arms: 1.1, limbs: 1.4, headSize: 0.9, hunch: 0.15, weapon: 'greatclub', fur: 0x6a5a40, hair: 0x5a4030, eyes: 0x8ab0ff },
  frost_troll: { height: 2.7, head: 'troll', skin: 0x8a9aa8, cloth: 0x5a6878, shoulders: 1.3, belly: 0.4, legs: 0.85, arms: 1.35, limbs: 1.35, headSize: 0.95, hunch: 0.5, hair: 0xd8e4ee, eyes: 0x60c8ff },
  frostjaw: { height: 3.5, head: 'troll', skin: 0x9ab0c4, cloth: 0x4a5a6a, shoulders: 1.4, belly: 0.5, legs: 0.85, arms: 1.4, limbs: 1.45, headSize: 0.95, hunch: 0.5, hair: 0xf0f6ff, eyes: 0x40b0ff, weapon: 'greatclub' },
  deep_maw: { height: 3.6, head: 'troll', skin: 0x7a6a58, cloth: 0x3a3028, shoulders: 1.45, belly: 0.6, legs: 0.8, arms: 1.45, limbs: 1.5, headSize: 0.95, hunch: 0.55, hair: 0x3a3028, eyes: 0xffb030 },
  bog_lurker: { height: 2.6, head: 'troll', skin: 0x5a6a3a, cloth: 0x3a4a2a, shoulders: 1.2, belly: 0.5, legs: 0.85, arms: 1.35, limbs: 1.3, headSize: 0.95, hunch: 0.55, hair: 0x4a5a2a, eyes: 0xc8ff40 },
  cinder_demon: { height: 2.3, head: 'demon', skin: 0x8a2a1a, cloth: 0x2a1410, shoulders: 1.2, belly: 0.1, limbs: 1.15, headSize: 1.0, hunch: 0.2, weapon: 'cleaver', eyes: 0xffa020 },
  malgrath: { height: 3.4, head: 'demon', skin: 0x7e2a22, cloth: 0x1a0a08, shoulders: 1.35, belly: 0.2, limbs: 1.3, headSize: 0.95, hunch: 0.15, weapon: 'greatsword', glow: 0xff5020, armor: 0x2a1a18, pauldrons: true, eyes: 0xff6020 },
  // the armoured dead
  wight: { height: 1.9, head: 'skull', skin: 0xb8b4a8, cloth: 0x3a3a4a, bones: true, weapon: 'sword', armor: 0x5a6070, helm: 'helm', shield: 0x4a4a5a, eyes: 0x80b0ff, hunch: 0.2 },
  barrow_lord: { height: 2.5, head: 'skull', skin: 0xa8a498, cloth: 0x2a2a3a, bones: true, weapon: 'greatsword', armor: 0x4a5064, pauldrons: true, helm: 'crown', crown: 0x8a8a90, glow: 0x80b0ff, eyes: 0x80b0ff, hunch: 0.1 },
  pale_knight: { height: 2.0, head: 'skull', skin: BONE, cloth: 0xd8c890, bones: true, weapon: 'sword', armor: 0xc8b878, helm: 'spiked', shield: 0xe8dcb0, eyes: 0xffe080, hunch: 0.1 },
  death_knight: { height: 2.3, head: 'skull', skin: 0xc8c0a8, cloth: 0x1a1a22, bones: true, weapon: 'greatsword', armor: 0x2e2e38, pauldrons: true, helm: 'horned', glow: 0x80ff9a, eyes: 0x80ff9a, shoulders: 1.12, hunch: 0.05 },
  necro_acolyte: { height: 1.85, head: 'man', skin: 0x56664a, cloth: 0x34402c, weapon: 'staff', glow: 0x80ff9a, helm: 'hood', eyes: 0x80ff9a, limbs: 0.85, hunch: 0.2, fur: 0x46543a, belly: 0.25 },
  oathwarden: { height: 2.75, head: 'skull', skin: 0xd8d0b8, cloth: 0x2a1a2a, bones: true, weapon: 'greatsword', armor: 0x3a3442, pauldrons: true, helm: 'crown', crown: 0x3a3a44, glow: 0x80ff9a, eyes: 0x80ff9a, shoulders: 1.25 },
  malthas: { height: 2.7, head: 'skull', skin: 0xe0d8c0, cloth: 0x2a1a3a, bones: true, weapon: 'staff', helm: 'crown', crown: 0x80ff9a, glow: 0x80ff9a, eyes: 0x80ff9a, limbs: 0.8, hunch: 0.15, hover: 0.35, fur: 0x1a1426 },
  pale_king: { height: 2.8, head: 'skull', skin: BONE, cloth: 0xe8d890, bones: true, weapon: 'greatsword', armor: 0xd8c070, pauldrons: true, helm: 'crown', crown: 0xf0c840, glow: 0xffe080, eyes: 0xffe080, hunch: 0.05 },
  frost_wight: { height: 2.0, head: 'skull', skin: 0xc8d8e4, cloth: 0x4a6a8a, bones: true, weapon: 'sword', glow: 0x80d0ff, armor: 0x7a90a8, helm: 'horned', eyes: 0x60d0ff, hunch: 0.2 },
  rime_king: { height: 2.9, head: 'skull', skin: 0xd0e0ec, cloth: 0x2a4a6a, bones: true, weapon: 'greatsword', glow: 0x80d0ff, armor: 0x6a88a8, pauldrons: true, helm: 'crown', crown: 0xb8e0ff, eyes: 0x60d0ff, fur: 0xe0eaf0, hunch: 0.05 },
  jaguar_warrior: { height: 1.9, head: 'man', skin: 0xa8704a, cloth: 0xe8e0c8, shoulders: 1.05, belly: 0.1, limbs: 1.0, headSize: 1.0, weapon: 'macuahuitl', helm: 'jaguar', spots: true, shield: 0xd8c090, feathers: [0x2a9a5a, 0xc83a2a], hunch: 0.05 },
  eagle_warrior: { height: 1.85, head: 'man', skin: 0xa06a48, cloth: 0xe8e0c8, shoulders: 1.0, belly: 0.05, limbs: 0.95, headSize: 1.0, weapon: 'spear', fur: 0x6a4a2a, feathers: [0x6a4a2a, 0xf0ece0, 0x2a2a2a], hair: 0x1a1410, hunch: 0.05 },
  balam: { height: 2.5, head: 'man', skin: 0x9a6440, cloth: 0x1a1a1a, shoulders: 1.25, belly: 0.1, limbs: 1.2, headSize: 0.95, weapon: 'macuahuitl', helm: 'jaguar', spots: true, armor: 0xc89a30, pauldrons: true, feathers: [0x2a9a5a, 0x2a6ac8, 0xe8c030, 0xc83a2a], eyes: 0xffd040, hunch: 0.05 },
  star_demon: { height: 2.0, head: 'skull', skin: 0xd8dcf0, cloth: 0x1a1a3a, bones: true, weapon: 'dagger', glow: 0x9ab8ff, helm: 'crown', crown: 0x3a3a6a, feathers: [0x1a1a3a, 0x9ab8ff], eyes: 0xb0c8ff, hunch: 0.25 },
  imp: { height: 1.3, head: 'demon', skin: 0xb03a22, cloth: 0x2a1410, shoulders: 0.8, belly: 0.15, legs: 0.8, arms: 1.0, limbs: 0.75, headSize: 1.35, hunch: 0.2, eyes: 0xffd040, wings: 0x6a1a12, hover: 0.55 },
  zombie: { height: 1.8, head: 'skull', skin: 0x8a9a74, cloth: 0x4a4436, shoulders: 0.95, belly: 0.15, limbs: 0.85, arms: 1.1, hunch: 0.45, eyes: 0xd0ff60 },
  bone_colossus: { height: 5.0, head: 'skull', skin: 0xe8dcc0, cloth: 0x4a3a2a, bones: true, shoulders: 1.4, limbs: 1.6, arms: 1.2, headSize: 1.2, weapon: 'greatclub', eyes: 0xff5020, hunch: 0.25 },
};

export const WRAITHS: Record<string, WraithSpec> = {
  ghost: { height: 1.9, robe: 0x9ab0c8, glow: 0xa8d8ff, fade: 0.35 },
  shade: { height: 1.95, robe: 0x2a2236, glow: 0xb080ff, fade: 0.15 },
  ash_wraith: { height: 1.9, robe: 0x4a3a32, glow: 0xff8030, fade: 0.15, embers: true },
  ashen_reeve: { height: 2.8, robe: 0x3a2a22, glow: 0xff6020, fade: 0.1, face: 'crown', hair: 0x2a1a10, embers: true },
  sun_warden: { height: 2.6, robe: 0xe8d8a0, glow: 0xffd060, fade: 0.2, face: 'halo' },
  rusalka: { height: 2.0, robe: 0x7ab8a8, glow: 0x80fff0, fade: 0.3, face: 'hair', hair: 0x2a4a3a, skin: 0xb8d8d0 },
  weeping_bride: { height: 2.5, robe: 0xe8ecf8, glow: 0x9ab8ff, fade: 0.25, face: 'veil', hair: 0xf0f0f8, skin: 0xd8dce8 },
};
