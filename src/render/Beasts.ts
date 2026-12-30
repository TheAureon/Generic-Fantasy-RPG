import * as THREE from 'three';
import type { AnimState, CharModel } from './Characters';
import { tube, blob, spike, reseed, sculptMat, type V3, type Paint } from './Sculpt';

const clamp = THREE.MathUtils.clamp;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** a hump: 0 at 0 and 1, 1 in the middle */
const hump = (t: number) => Math.sin(clamp(t, 0, 1) * Math.PI);

export type BeastKind = 'werewolf' | 'leshy' | 'hydra' | 'oni' | 'lantern' | 'fenghuang' | 'griffin' | 'jaguar' | 'ahuizotl' | 'plumed';

/**
 * Creatures sculpted and animated in code. Every body is a tree of joints carrying sculpted parts;
 * walking, attacking, staggering and dying are posed each frame from the game's animation state.
 * Faces +Z, feet at y = 0.
 */
export abstract class Beast implements CharModel {
  root = new THREE.Group();
  /** everything that falls over when it dies */
  body = new THREE.Group();
  height = 2;
  headSlot = new THREE.Group();
  rightHand = new THREE.Group();
  leftHand = new THREE.Group();
  protected mat = sculptMat();
  protected glowMats: THREE.MeshLambertMaterial[] = [];
  protected t = Math.random() * 10;
  protected phase = Math.random() * 10;
  /** how far one stride carries it, for matching legs to ground speed */
  protected stride = 1.6;
  protected scaleK = 1;

  constructor(seedN: number, scale = 1) {
    reseed(seedN);
    this.root.add(this.body);
    this.scaleK = scale;
  }

  protected finish(height: number) {
    this.root.scale.setScalar(this.scaleK);
    this.height = height * this.scaleK;
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  }

  protected J(parent: THREE.Object3D, x: number, y: number, z: number) {
    const j = new THREE.Group();
    j.position.set(x, y, z);
    parent.add(j);
    return j;
  }

  protected put(parent: THREE.Object3D, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, m: THREE.Material = this.mat) {
    const me = new THREE.Mesh(geo, m);
    me.position.set(x, y, z);
    parent.add(me);
    return me;
  }

  protected glow(color: number, intensity = 1.4) {
    const m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: intensity });
    this.glowMats.push(m);
    return m;
  }

  /** a jointed limb: each offset is one bone, each radius pair its thickness */
  protected limb(parent: THREE.Object3D, origin: V3, bones: V3[], radii: number[], p: Paint, lumps = 0.05, sides = 7) {
    const joints: THREE.Group[] = [];
    let j = this.J(parent, ...origin);
    joints.push(j);
    bones.forEach((b, i) => {
      this.put(j, tube([[0, 0, 0], [b[0] * 0.5, b[1] * 0.5, b[2] * 0.5], b], [radii[i], (radii[i] + radii[i + 1]) / 2, radii[i + 1]], p, { lumps, sides, segs: 4 }));
      this.put(j, blob([radii[i + 1] * 1.02, radii[i + 1] * 1.02, radii[i + 1] * 1.02], p, 0.04, 0), ...b);
      j = this.J(j, ...b);
      joints.push(j);
    });
    return joints;
  }

  /** a skin membrane stretched as a fan from the first point through the rest */
  protected membrane(parent: THREE.Object3D, pts: V3[], color: number, edge?: number) {
    const pos: number[] = [], col: number[] = [];
    const c0 = new THREE.Color(color), c1 = new THREE.Color(edge ?? color);
    for (let i = 1; i < pts.length - 1; i++) {
      for (const [k, q] of [[0, pts[0]], [i, pts[i]], [i + 1, pts[i + 1]]] as [number, V3][]) {
        pos.push(...q);
        const c = k === 0 ? c0 : c0.clone().lerp(c1, 0.7);
        col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    if (!this.skinMat) { this.skinMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }); this.glowMats.push(this.skinMat); }
    return this.put(parent, g, 0, 0, 0, this.skinMat);
  }
  protected skinMat: THREE.MeshLambertMaterial | null = null;

  /** a bat wing: arm, three long fingers, and skin between them and the body */
  protected batWing(parent: THREE.Object3D, side: number, span: number, bone: Paint, skin: number, edge: number) {
    const sh = this.J(parent, 0, 0, 0);
    const ax = side * span * 0.32;
    this.put(sh, tube([[0, 0, 0], [ax * 0.5, 0.06, 0.02], [ax, 0.08, 0]], [span * 0.04, span * 0.03, span * 0.022], bone, { sides: 6 }));
    const wr = this.J(sh, ax, 0.08, 0);
    this.put(wr, blob([span * 0.025, span * 0.025, span * 0.025], bone, 0, 0));
    const tips: V3[] = [];
    const fingers: [number, number][] = [[0.68, 0.25], [0.6, -0.35], [0.5, -0.95]];
    for (const [L, ang] of fingers) {
      const tip: V3 = [side * Math.cos(ang) * span * L, -0.02 - Math.abs(ang) * 0.04, -Math.sin(-ang) * span * L * 0.9 * -1];
      tip[2] = Math.sin(ang) * span * L * 0.9;
      this.put(wr, tube([[0, 0, 0], [tip[0] * 0.5, 0.02, tip[2] * 0.5], tip], [span * 0.016, span * 0.011, span * 0.004], bone, { sides: 4 }));
      tips.push(tip);
    }
    const thumb = this.put(wr, spike(span * 0.012, span * 0.07, { top: 0x1a1410 }, 4), 0, 0.02, 0.02); thumb.rotation.x = 0.8;
    // the outer skin rides on the hand, the inner on the arm
    this.membrane(wr, [[0, 0, 0], tips[0], [(tips[0][0] + tips[1][0]) * 0.45, -0.03, (tips[0][2] + tips[1][2]) * 0.45], tips[1], [(tips[1][0] + tips[2][0]) * 0.45, -0.04, (tips[1][2] + tips[2][2]) * 0.45], tips[2]], skin, edge);
    this.membrane(sh, [[ax, 0.08, 0], [ax + tips[2][0], -0.04, tips[2][2]], [ax * 0.55, -0.06, -span * 0.32], [0, -0.04, -span * 0.3], [0, 0, 0]], skin, edge);
    return { sh, el: wr };
  }

  /** a wing of fanned feathers, folded at the elbow */
  protected wing(parent: THREE.Object3D, side: number, span: number, p: Paint, tip: number) {
    const sh = this.J(parent, 0, 0, 0);
    const armP: Paint = { ...p };
    this.put(sh, tube([[0, 0, 0], [side * span * 0.25, 0.05, -0.05], [side * span * 0.45, 0, -0.1]], [0.12, 0.1, 0.07], armP, { squash: [1, 0.5] }));
    const el = this.J(sh, side * span * 0.45, 0, -0.1);
    this.put(el, tube([[0, 0, 0], [side * span * 0.3, 0.02, 0.05], [side * span * 0.5, 0, 0.08]], [0.07, 0.05, 0.03], armP, { squash: [1, 0.5] }));
    // primaries off the hand, secondaries off the forearm, coverts over them
    const feathers = (j: THREE.Group, n: number, from: number, to: number, len: number, back: number) => {
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const x = side * span * (from + (to - from) * f);
        const L = len * (0.75 + 0.35 * Math.sin(f * Math.PI * 0.9));
        const a = back + f * 0.9;
        this.put(j, tube([[x, 0, 0], [x + side * Math.sin(a) * L * 0.3, -0.01, -Math.cos(a) * L * 0.5], [x + side * Math.sin(a) * L * 0.55, -0.02, -Math.cos(a) * L]],
          [span * 0.035, span * 0.055, span * 0.02], { top: p.top, bottom: p.bottom, tip, tipFrom: 0.45, jitter: 0.08 }, { squash: [1, 0.14], sides: 6, segs: 4 }));
      }
    };
    feathers(sh, 8, 0.05, 0.45, span * 0.4, 0);
    feathers(el, 8, 0, 0.5, span * 0.55, 0.15);
    return { sh, el };
  }

  setFlash(v: number) {
    this.mat.emissive.setRGB(v * 0.8, 0, 0);
  }

  update(s: AnimState, dt: number) {
    this.t += dt;
    const spd = s.speed;
    this.phase += dt * (spd > 0.15 ? (spd / this.stride) * Math.PI : 0);
    this.pose(s, dt);
    if (s.dead >= 0) {
      const k = smooth(clamp(s.dead * 1.3, 0, 1));
      this.die(k);
    }
  }

  protected abstract pose(s: AnimState, dt: number): void;

  /** default death: topple onto its side */
  protected die(k: number) {
    this.body.rotation.z = k * Math.PI / 2;
    this.body.position.y = -k * this.height * 0.08 / this.scaleK;
  }

  /** optional: how many heads show (the hydra) */
  setHeads?(n: number): void;
}

// ===================================================================== werewolf
export class WerewolfBeast extends Beast {
  private hips: THREE.Group; private spine: THREE.Group; private chest: THREE.Group; private neck: THREE.Group; private head: THREE.Group; private jaw: THREE.Group;
  private legs: THREE.Group[][] = []; private arms: THREE.Group[][] = []; private tail: THREE.Group; private air = 0;
  constructor(scale = 1, fur = 0x4e3e30, light = 0x8a735a) {
    super(4101, scale);
    const F: Paint = { top: fur, bottom: light, jitter: 0.1 };
    const dark: Paint = { top: 0x1a1410, jitter: 0.05 };
    const claw: Paint = { top: 0xd8ccb0, bottom: 0x8a7a60 };
    this.stride = 1.9;
    this.hips = this.J(this.body, 0, 1.28, 0);
    this.put(this.hips, blob([0.27, 0.2, 0.21], F, 0.1));
    for (const s of [-1, 1]) {
      const L = this.limb(this.hips, [s * 0.17, -0.02, 0], [[s * 0.03, -0.48, 0.16], [0, -0.44, -0.2], [0, -0.34, 0.07]], [0.14, 0.1, 0.075, 0.05], F, 0.08);
      const ft = L[3];
      this.put(ft, blob([0.08, 0.05, 0.15], F, 0.1, 0), 0, 0.0, 0.07);
      for (const x of [-0.05, 0, 0.05]) { const c = this.put(ft, spike(0.018, 0.09, claw, 4), x, 0.0, 0.2); c.rotation.x = 1.5; }
      this.legs.push(L);
    }
    this.spine = this.J(this.hips, 0, 0.1, 0);
    this.put(this.spine, tube([[0, 0, 0], [0, 0.3, 0.03], [0, 0.62, 0.02]], [0.2, 0.25, 0.36, 0.34], F, { squash: [1.2, 0.85], lumps: 0.06, sides: 9 }));
    this.chest = this.J(this.spine, 0, 0.6, 0.02);
    this.put(this.chest, blob([0.4, 0.26, 0.28], F, 0.1), 0, 0.02, 0.02);
    // the ruff: tufts of fur round the neck and down the back
    for (let i = 0; i < 14; i++) {
      const a = (i / 13 - 0.5) * 3.4;
      const tuft = this.put(this.chest, spike(0.07, 0.26 + Math.random() * 0.12, { top: fur, tip: 0x241c16 }, 4), Math.sin(a) * 0.3, 0.12 + Math.cos(a) * 0.06, -0.08 - Math.cos(a) * 0.12);
      tuft.rotation.set(-1.0 - Math.random() * 0.4, 0, -Math.sin(a) * 0.6);
    }
    for (let i = 0; i < 5; i++) { const tu = this.put(this.spine, spike(0.05, 0.2, { top: fur, tip: 0x241c16 }, 4), 0, 0.15 + i * 0.1, -0.22); tu.rotation.x = -1.6; }
    this.neck = this.J(this.chest, 0, 0.16, 0.12);
    this.put(this.neck, tube([[0, 0, 0], [0, 0.08, 0.08], [0, 0.12, 0.17]], [0.17, 0.15, 0.13], F));
    this.head = this.J(this.neck, 0, 0.12, 0.2);
    this.head.add(this.headSlot);
    this.put(this.head, blob([0.17, 0.15, 0.19], F, 0.08), 0, 0.04, 0);
    this.put(this.head, tube([[0, 0.02, 0.08], [0, 0.0, 0.25], [0, -0.03, 0.42]], [0.12, 0.09, 0.055], F, { squash: [0.95, 0.8] }));
    this.put(this.head, blob([0.045, 0.035, 0.035], dark, 0, 0), 0, -0.01, 0.44);
    this.put(this.head, blob([0.13, 0.04, 0.06], { top: fur }, 0.05, 0), 0, 0.1, 0.12); // brow
    for (const s of [-1, 1]) {
      const ear = this.put(this.head, spike(0.06, 0.2, { top: fur, tip: 0x1a1410 }, 4), s * 0.1, 0.15, -0.04);
      ear.rotation.set(-0.35, 0, -s * 0.3);
      this.put(this.head, blob([0.028, 0.022, 0.01], { top: 0xffc030 }, 0, 0), s * 0.075, 0.075, 0.17, this.glow(0xffb020, 2));
    }
    this.jaw = this.J(this.head, 0, -0.07, 0.08);
    this.put(this.jaw, tube([[0, 0, 0], [0, -0.02, 0.15], [0, -0.02, 0.3]], [0.08, 0.06, 0.035], { top: light }, { squash: [0.9, 0.6] }));
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const tth = this.put(this.jaw, spike(0.012, 0.05, { top: 0xf0ead8 }, 3), s * 0.035, 0.0, 0.1 + k * 0.07); tth.rotation.x = -0.1; }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const tth = this.put(this.head, spike(0.012, 0.05, { top: 0xf0ead8 }, 3), s * 0.04, -0.07, 0.2 + k * 0.07); tth.rotation.x = Math.PI; }
    for (const s of [-1, 1]) {
      const A = this.limb(this.chest, [s * 0.38, 0.06, 0], [[s * 0.06, -0.4, 0.04], [0, -0.38, 0.14], [0, -0.12, 0.05]], [0.12, 0.1, 0.07, 0.06], F, 0.08);
      const hand = A[3];
      this.put(hand, blob([0.07, 0.06, 0.08], F, 0.1, 0));
      for (const x of [-0.04, 0, 0.04]) { const c = this.put(hand, spike(0.018, 0.16, claw, 4), x, -0.04, 0.05); c.rotation.x = 2.4; }
      this.arms.push(A);
    }
    this.tail = this.J(this.hips, 0, 0.05, -0.2);
    this.put(this.tail, tube([[0, 0, 0], [0, -0.1, -0.3], [0, -0.38, -0.55]], [0.07, 0.12, 0.03], { top: fur, tip: 0x241c16 }, { lumps: 0.15 }));
    this.finish(2.3);
  }

  protected pose(s: AnimState) {
    const a = clamp(s.speed / 6, 0, 1), ph = this.phase;
    const run = clamp((s.speed - 3) / 4, 0, 1);
    this.hips.position.y = 1.28 + Math.abs(Math.sin(ph)) * 0.08 * a - run * 0.1;
    this.spine.rotation.x = 0.35 + run * 0.35 + Math.sin(this.t * 1.6) * 0.02;
    this.chest.rotation.x = 0.1;
    this.head.rotation.x = -0.45 - run * 0.3;
    this.neck.rotation.x = 0;
    this.legs.forEach((L, i) => {
      const p = ph + i * Math.PI;
      L[0].rotation.x = -Math.sin(p) * 0.75 * a - run * 0.2;
      L[1].rotation.x = Math.max(0, Math.sin(p + 1.4)) * 0.9 * a;
      L[2].rotation.x = -Math.max(0, Math.sin(p + 1.4)) * 0.4 * a;
    });
    this.arms.forEach((A, i) => {
      const p = ph + i * Math.PI + Math.PI;
      A[0].rotation.set(-Math.sin(p) * 0.7 * a - run * 0.6, 0, (i ? 1 : -1) * -0.15);
      A[1].rotation.x = -0.4 - run * 0.4;
      A[2].rotation.x = 0;
    });
    this.tail.rotation.set(0.2 + Math.sin(this.t * 2) * 0.1, Math.sin(this.t * 3) * 0.3, 0);
    this.jaw.rotation.x = 0.05 + Math.max(0, Math.sin(this.t * 0.7)) ** 8 * 0.4;
    // a leap: legs tucked, arms reaching (not for a stumble down a bank)
    this.air = s.airborne ? this.air + 1 / 60 : 0;
    if (this.air > 0.15) {
      this.legs.forEach((L) => { L[0].rotation.x = -1.1; L[1].rotation.x = 1.4; });
      this.arms.forEach((A) => { A[0].rotation.x = -2.2; A[1].rotation.x = -0.3; });
      this.jaw.rotation.x = 0.5;
    }
    if (s.attack >= 0) {
      const t = clamp(s.attack, 0, 1), l = hump(t);
      if (s.attackKind === 2) {
        // both claws overhead, then down
        const up = t < 0.5 ? smooth(t / 0.5) : 1 - smooth((t - 0.5) / 0.5);
        this.arms.forEach((A) => { A[0].rotation.x = -2.8 * up + (t > 0.5 ? 0.6 * l : 0); A[1].rotation.x = -0.6 * up; });
        this.spine.rotation.x += t > 0.5 ? 0.4 * l : -0.25 * up;
      } else {
        const A = this.arms[s.attackKind % 2];
        const sd = s.attackKind % 2 ? 1 : -1;
        const wind = t < 0.35 ? smooth(t / 0.35) : 1 - smooth((t - 0.35) / 0.65);
        A[0].rotation.set(-1.9 * wind - 0.5 * l, 0, sd * (-0.9 * wind + 0.8 * (t > 0.35 ? hump((t - 0.35) / 0.65) : 0)));
        A[1].rotation.x = -0.8 * wind;
        this.spine.rotation.y = sd * 0.35 * l;
      }
      this.jaw.rotation.x = 0.55 * l;
    } else this.spine.rotation.y = 0;
    if (s.stagger > 0) { this.spine.rotation.x -= s.stagger * 0.5; this.head.rotation.x -= s.stagger * 0.4; }
  }

  protected override die(k: number) {
    this.body.rotation.x = -k * 1.45;
    this.body.position.set(0, -k * 0.25, -k * 0.6);
    this.arms.forEach((A) => { A[0].rotation.x = -k * 2.6; });
  }
}

// ===================================================================== leshy
export class LeshyBeast extends Beast {
  private hips: THREE.Group; private trunk: THREE.Group; private chest: THREE.Group; private head: THREE.Group;
  private legs: THREE.Group[][] = []; private arms: THREE.Group[][] = []; private moss: THREE.Object3D[] = [];
  constructor(scale = 1) {
    super(5303, scale);
    const BARK: Paint = { top: 0x76603f, bottom: 0x44341f, jitter: 0.18 };
    const WOOD: Paint = { top: 0xd8c8a8, bottom: 0x9a8a6a, jitter: 0.1 };
    const MOSS: Paint = { top: 0x5a7a2a, bottom: 0x2e4a1a, jitter: 0.2 };
    const LEAF: Paint = { top: 0x7a8a2a, bottom: 0x3a5a1a, jitter: 0.25 };
    this.stride = 2.2;
    this.hips = this.J(this.body, 0, 1.38, 0);
    this.put(this.hips, blob([0.3, 0.22, 0.24], BARK, 0.2));
    for (const s of [-1, 1]) {
      const L = this.limb(this.hips, [s * 0.18, -0.04, 0], [[s * 0.12, -0.62, 0.06], [s * 0.04, -0.66, -0.06]], [0.17, 0.12, 0.1], BARK, 0.18, 6);
      // roots for feet
      for (let k = 0; k < 4; k++) {
        const a = (k / 3 - 0.5) * 1.8;
        this.put(L[2], tube([[0, 0, 0], [Math.sin(a) * 0.16, -0.06, Math.cos(a) * 0.14], [Math.sin(a) * 0.34, -0.1, Math.cos(a) * 0.3]], [0.07, 0.05, 0.015], BARK, { sides: 5, lumps: 0.2 }));
      }
      this.legs.push(L);
    }
    this.trunk = this.J(this.hips, 0, 0.12, 0);
    this.put(this.trunk, tube([[0, 0, 0], [0.04, 0.5, 0.02], [-0.02, 1.0, 0.06]], [0.26, 0.22, 0.28, 0.36], BARK, { lumps: 0.2, sides: 8, twist: 1.6, segs: 10 }));
    // bare ribs of wood showing through the bark
    for (let k = 0; k < 4; k++) this.put(this.trunk, tube([[-0.18, 0.55 + k * 0.1, 0.12], [0, 0.58 + k * 0.1, 0.22], [0.18, 0.55 + k * 0.1, 0.12]], [0.03, 0.035, 0.03], WOOD, { sides: 5 }));
    this.chest = this.J(this.trunk, -0.02, 1.0, 0.06);
    this.put(this.chest, blob([0.36, 0.2, 0.26], BARK, 0.22));
    for (const s of [-1, 1]) {
      const A = this.limb(this.chest, [s * 0.34, 0, 0], [[s * 0.16, -0.58, 0.05], [s * 0.05, -0.62, 0.16]], [0.1, 0.08, 0.055], BARK, 0.2, 6);
      // twig fingers
      for (let k = 0; k < 4; k++) {
        const a = (k / 3 - 0.5) * 1.2;
        this.put(A[2], tube([[0, 0, 0], [Math.sin(a) * 0.08, -0.18, 0.04], [Math.sin(a) * 0.15, -0.36, 0.12], [Math.sin(a) * 0.17, -0.46, 0.22]], [0.03, 0.022, 0.014, 0.004], BARK, { sides: 4 }));
      }
      // moss hanging from the arms
      for (let k = 0; k < 3; k++) {
        const m = this.put(A[1], tube([[0, 0, 0], [0.02, -0.25, 0.02], [0, -0.5 - k * 0.1, 0]], [0.05, 0.04, 0.01], MOSS, { sides: 4, lumps: 0.3 }), s * 0.04 * k, -0.15, -0.06);
        this.moss.push(m);
      }
      this.put(A[0], blob([0.16, 0.1, 0.16], MOSS, 0.3, 0), 0, 0.04, 0);
      this.arms.push(A);
    }
    this.head = this.J(this.chest, 0, 0.16, 0.06);
    this.head.add(this.headSlot);
    // a long pale mask of bleached wood
    this.put(this.head, tube([[0, 0, 0], [0, 0.2, 0.04], [0, 0.42, 0.02], [0, 0.56, -0.02]], [0.11, 0.17, 0.15, 0.09], WOOD, { squash: [1, 0.85], lumps: 0.08, sides: 8 }));
    const eye = this.glow(0x9aff60, 2.2);
    for (const s of [-1, 1]) {
      this.put(this.head, blob([0.05, 0.06, 0.03], { top: 0x0a0806 }, 0, 0), s * 0.06, 0.3, 0.17);
      this.put(this.head, blob([0.024, 0.03, 0.012], { top: 0xffffff }, 0, 0), s * 0.06, 0.3, 0.195, eye);
    }
    this.put(this.head, blob([0.07, 0.02, 0.02], { top: 0x0a0806 }, 0.1, 0), 0, 0.14, 0.18); // the mouth, a split in the wood
    // antlers of living branches, tipped with leaves
    const branch = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
      const to = from.clone().addScaledVector(dir, len);
      const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.03, (Math.random() - 0.5) * 0.06));
      this.put(this.head, tube([[from.x, from.y, from.z], [mid.x, mid.y, mid.z], [to.x, to.y, to.z]], [r, r * 0.8, r * 0.6], BARK, { sides: 4 }));
      if (depth === 0) { this.put(this.head, blob([0.12, 0.08, 0.12], LEAF, 0.35, 0), to.x, to.y, to.z); return; }
      for (const tw of [-0.5, 0.5]) {
        const nd = dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), tw * (0.6 + Math.random() * 0.3)).applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.8);
        nd.y = Math.abs(nd.y) + 0.2; nd.normalize();
        branch(to, nd, len * 0.7, r * 0.6, depth - 1);
      }
    };
    for (const s of [-1, 1]) branch(new THREE.Vector3(s * 0.1, 0.48, 0), new THREE.Vector3(s * 0.7, 0.75, -0.1).normalize(), 0.42, 0.04, 2);
    this.put(this.chest, blob([0.3, 0.12, 0.24], MOSS, 0.35, 0), 0, 0.14, -0.04);
    this.finish(3.1);
  }

  protected pose(s: AnimState) {
    const a = clamp(s.speed / 4, 0, 1), ph = this.phase, t = this.t;
    this.hips.position.y = 1.38 + Math.abs(Math.sin(ph)) * 0.05 * a;
    this.trunk.rotation.set(0.08 + Math.sin(t * 0.8) * 0.03, Math.sin(ph) * 0.1 * a, Math.sin(t * 0.6) * 0.03);
    this.chest.rotation.x = 0.1;
    this.head.rotation.set(-0.12 + Math.sin(t * 0.5) * 0.05, Math.sin(t * 0.35) * 0.2, Math.sin(t * 0.7) * 0.06);
    this.legs.forEach((L, i) => {
      const p = ph + i * Math.PI;
      L[0].rotation.x = -Math.sin(p) * 0.45 * a;
      L[1].rotation.x = Math.max(0, Math.sin(p + 1.4)) * 0.6 * a;
    });
    this.arms.forEach((A, i) => {
      const sd = i ? 1 : -1, p = ph + i * Math.PI + Math.PI;
      A[0].rotation.set(-Math.sin(p) * 0.4 * a - 0.15, 0, sd * (0.12 + Math.sin(t * 0.9 + i) * 0.04));
      A[1].rotation.x = -0.35;
    });
    this.moss.forEach((m, i) => { m.rotation.z = Math.sin(t * 1.4 + i) * 0.12; });
    if (s.attack >= 0) {
      const tt = clamp(s.attack, 0, 1), l = hump(tt);
      const i = s.attackKind === 2 ? 0 : s.attackKind % 2, sd = i ? 1 : -1;
      const A = this.arms[i];
      const wind = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
      A[0].rotation.set(-1.4 * wind - 0.6 * l, 0, sd * (1.4 * wind - 0.9 * (tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0)));
      A[1].rotation.x = -0.6 * wind;
      this.trunk.rotation.y = -sd * 0.4 * (tt > 0.4 ? hump((tt - 0.4) / 0.6) : -wind * 0.5);
      if (s.attackKind === 2) { const B = this.arms[1 - i][0]; B.rotation.copy(A[0].rotation); B.rotation.z *= -1; }
    }
    if (s.cast >= 0) this.arms.forEach((A) => { A[0].rotation.x = -1.6; A[1].rotation.x = -0.2; });
    if (s.stagger > 0) this.trunk.rotation.x -= s.stagger * 0.3;
  }
}

// ===================================================================== hydra
export class HydraBeast extends Beast {
  private torso: THREE.Group; private legs: THREE.Group[][] = []; private tail: THREE.Group[] = [];
  private necks: { j: THREE.Group[]; head: THREE.Group; jaw: THREE.Group; base: number }[] = [];
  private shown = 3;
  private lunge = 0;
  constructor(scale = 1) {
    super(6007, scale);
    const SC: Paint = { top: 0x3a5a2e, bottom: 0xa8a868, jitter: 0.12 };
    const DARK: Paint = { top: 0x24361c, bottom: 0x4a6a34, jitter: 0.1 };
    const HORN: Paint = { top: 0xd8c8a0, bottom: 0x6a5a40, tip: 0x2a2018, tipFrom: 0.5 };
    this.stride = 2.4;
    this.torso = this.J(this.body, 0, 1.15, 0);
    this.put(this.torso, tube([[0, -0.05, -1.3], [0, 0.08, -0.4], [0, 0.12, 0.4], [0, 0.18, 0.95]], [0.35, 0.82, 0.9, 0.7, 0.5], SC, { squash: [1.15, 0.85], lumps: 0.05, sides: 10, segs: 14 }));
    for (let i = 0; i < 9; i++) { const sp = this.put(this.torso, spike(0.09, 0.3 - Math.abs(i - 4) * 0.025, DARK, 4), 0, 0.88 - Math.abs(i - 4) * 0.02, -1.1 + i * 0.26); sp.rotation.x = -0.4; }
    const legAt: V3[] = [[-0.62, -0.18, 0.62], [0.62, -0.18, 0.62], [-0.6, -0.2, -0.75], [0.6, -0.2, -0.75]];
    legAt.forEach((o, i) => {
      const s = o[0] < 0 ? -1 : 1;
      const L = this.limb(this.torso, o, [[s * 0.22, -0.42, 0.08], [0, -0.5, i < 2 ? 0.08 : -0.05]], [0.3, 0.22, 0.17], SC, 0.06, 8);
      this.put(L[2], blob([0.2, 0.08, 0.24], SC, 0.1, 0), 0, -0.02, 0.08);
      for (const x of [-0.1, 0, 0.1]) { const c = this.put(L[2], spike(0.035, 0.14, HORN, 4), x, 0, 0.3); c.rotation.x = 1.4; }
      this.legs.push(L);
    });
    let tj = this.J(this.torso, 0, -0.02, -1.25);
    const tr = [0.4, 0.3, 0.2, 0.11, 0.04];
    for (let i = 0; i < 4; i++) {
      this.put(tj, tube([[0, 0, 0], [0, -0.06, -0.38], [0, -0.1, -0.75]], [tr[i], (tr[i] + tr[i + 1]) / 2, tr[i + 1]], SC, { squash: [1.1, 0.85], sides: 8 }));
      tj = this.J(tj, 0, -0.1, -0.75);
      this.tail.push(tj);
    }
    // up to seven necks, from the middle outward
    const order = [0, -1, 1, -2, 2, -3, 3];
    for (const k of order) {
      const base = this.J(this.torso, k * 0.2, 0.4, 0.95);
      base.rotation.set(0.5, k * 0.22, -k * 0.3);
      const j: THREE.Group[] = [base];
      let cur = base;
      const nr = [0.26, 0.2, 0.16, 0.13];
      for (let i = 0; i < 3; i++) {
        this.put(cur, tube([[0, 0, 0], [0, 0.32, 0.04], [0, 0.62, 0.02]], [nr[i], (nr[i] + nr[i + 1]) / 2, nr[i + 1]], SC, { sides: 8, squash: [1, 0.9] }));
        this.put(cur, blob([nr[i + 1], nr[i + 1], nr[i + 1]], SC, 0.02, 0), 0, 0.62, 0.02);
        cur = this.J(cur, 0, 0.62, 0.02);
        j.push(cur);
      }
      const head = this.J(cur, 0, 0.06, 0.02);
      head.rotation.x = 1.0;
      this.put(head, tube([[0, 0, -0.05], [0, 0.04, 0.22], [0, 0.0, 0.48]], [0.17, 0.15, 0.06], SC, { squash: [1.15, 0.7], sides: 8 }));
      this.put(head, blob([0.13, 0.04, 0.12], DARK, 0.1, 0), 0, 0.1, 0.12); // brow plates
      for (const s of [-1, 1]) {
        const h = this.put(head, tube([[0, 0, 0], [s * 0.04, 0.08, -0.12], [s * 0.1, 0.12, -0.3]], [0.035, 0.025, 0.004], HORN, { sides: 4 }), s * 0.08, 0.1, 0.02);
        h.rotation.x = 0.1;
        this.put(head, blob([0.03, 0.022, 0.015], { top: 0xffe040 }, 0, 0), s * 0.11, 0.08, 0.16, this.glow(0xffd020, 2));
      }
      const jaw = this.J(head, 0, -0.06, 0.0);
      this.put(jaw, tube([[0, 0, 0], [0, -0.03, 0.2], [0, -0.02, 0.42]], [0.12, 0.09, 0.04], { top: 0xa8a868 }, { squash: [1.05, 0.5], sides: 7 }));
      for (const s of [-1, 1]) for (let q = 0; q < 3; q++) { const tt = this.put(jaw, spike(0.012, 0.05, { top: 0xf0e8d0 }, 3), s * 0.06, 0.01, 0.12 + q * 0.09); tt.rotation.x = -0.1; }
      this.necks.push({ j, head, jaw, base: k });
    }
    this.setHeads(3);
    this.finish(3.4);
  }

  override setHeads(n: number) {
    this.shown = clamp(n, 1, this.necks.length);
    this.necks.forEach((nk, i) => { nk.j[0].visible = i < this.shown; });
  }

  protected pose(s: AnimState, dt: number) {
    const a = clamp(s.speed / 4, 0, 1), ph = this.phase, t = this.t;
    this.torso.position.y = 1.15 + Math.abs(Math.sin(ph * 2)) * 0.05 * a;
    this.torso.rotation.z = Math.sin(ph) * 0.04 * a;
    this.legs.forEach((L, i) => {
      const p = ph + (i === 0 || i === 3 ? 0 : Math.PI);
      L[0].rotation.x = -Math.sin(p) * 0.5 * a;
      L[1].rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.6 * a;
    });
    this.tail.forEach((j, i) => { j.rotation.y = Math.sin(t * 1.2 - i * 0.7) * 0.18; j.rotation.x = 0.05; });
    if (s.attack >= 0) this.lunge = Math.max(this.lunge, 0.001);
    const striker = Math.floor(t * 0.37) % this.shown;
    this.necks.forEach((nk, i) => {
      if (i >= this.shown) return;
      const w = t * 1.1 + i * 1.7;
      nk.j[0].rotation.x = 0.75 + Math.sin(w) * 0.12;
      nk.j[1].rotation.x = -0.45 + Math.sin(w + 0.8) * 0.15;
      nk.j[2].rotation.x = -0.4 + Math.sin(w + 1.6) * 0.12;
      nk.j[3].rotation.x = -0.1;
      for (let q = 1; q < 4; q++) nk.j[q].rotation.z = Math.sin(w * 0.8 + q) * 0.12;
      nk.head.rotation.x = 1.0 + Math.sin(w + 2.4) * 0.15;
      nk.jaw.rotation.x = Math.max(0, Math.sin(w * 0.7)) ** 6 * 0.5;
      if (s.attack >= 0 && i === striker % this.shown) {
        const tt = clamp(s.attack, 0, 1);
        const back = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
        const strike = tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0;
        nk.j[0].rotation.x += 0.9 * strike - 0.3 * back;
        nk.j[1].rotation.x += 0.6 * strike - 0.4 * back;
        nk.head.rotation.x += 0.4 * strike;
        nk.jaw.rotation.x = 0.7 * Math.max(back, strike);
      }
    });
    if (s.stagger > 0) this.torso.rotation.x = -s.stagger * 0.15; else this.torso.rotation.x = 0;
    void dt;
  }

  protected override die(k: number) {
    super.die(k * 0.6);
    this.necks.forEach((nk) => { nk.j[0].rotation.x = 0.5 + k * 1.1; nk.j[1].rotation.x = k * 0.5; });
  }
}

// ===================================================================== oni
export class OniBeast extends Beast {
  private hips: THREE.Group; private torso: THREE.Group; private head: THREE.Group; private jaw: THREE.Group;
  private legs: THREE.Group[][] = []; private arms: THREE.Group[][] = []; private club: THREE.Group;
  constructor(scale = 1, skin = 0xb8402e, hair = 0x1a1414, horn = 0xe8dcc0) {
    super(7001 + skin % 97, scale);
    const SK: Paint = { top: skin, bottom: new THREE.Color(skin).multiplyScalar(0.7).getHex(), jitter: 0.07 };
    const HAIR: Paint = { top: hair, bottom: new THREE.Color(hair).multiplyScalar(0.6).getHex(), jitter: 0.15 };
    const HORN: Paint = { top: horn, bottom: new THREE.Color(horn).multiplyScalar(0.7).getHex(), tip: new THREE.Color(horn).multiplyScalar(0.5).getHex() };
    const TIGER: Paint = { top: 0xd8a030, bottom: 0xa87020, jitter: 0.05 };
    const IRON: Paint = { top: 0x4a4a4e, bottom: 0x2a2a2c, jitter: 0.08 };
    this.stride = 1.7;
    this.hips = this.J(this.body, 0, 1.02, 0);
    this.put(this.hips, blob([0.36, 0.24, 0.28], TIGER, 0.05));
    // stripes on the tiger-skin loincloth
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const st = this.put(this.hips, blob([0.03, 0.17, 0.05], { top: 0x1a1410 }, 0.1, 0), Math.sin(a) * 0.33, -0.02, Math.cos(a) * 0.26); st.rotation.y = a; }
    for (const s of [-1, 1]) {
      const L = this.limb(this.hips, [s * 0.2, -0.06, 0], [[s * 0.05, -0.46, 0.06], [0, -0.44, -0.04]], [0.2, 0.17, 0.14], SK, 0.05, 8);
      this.put(L[2], blob([0.13, 0.07, 0.19], SK, 0.06, 0), 0, -0.02, 0.06);
      // iron anklet
      this.put(L[1], tube([[0, -0.36, 0], [0, -0.4, 0]], [0.16, 0.16], IRON, { sides: 8 }));
      this.legs.push(L);
    }
    this.torso = this.J(this.hips, 0, 0.12, 0);
    this.put(this.torso, blob([0.44, 0.42, 0.4], SK, 0.05), 0, 0.22, 0.1); // the belly
    this.put(this.torso, blob([0.52, 0.32, 0.36], SK, 0.06), 0, 0.62, 0.0); // chest and shoulders
    for (let k = 0; k < 3; k++) this.put(this.torso, blob([0.18, 0.04, 0.03], { top: new THREE.Color(skin).multiplyScalar(0.8).getHex() }, 0.1, 0), 0, 0.05 + k * 0.14, 0.48);
    for (const s of [-1, 1]) {
      const A = this.limb(this.torso, [s * 0.56, 0.72, 0], [[s * 0.14, -0.5, 0.02], [0, -0.48, 0.12]], [0.19, 0.16, 0.13], SK, 0.05, 8);
      this.put(A[0], blob([0.22, 0.2, 0.22], SK, 0.05, 0));
      this.put(A[2], blob([0.14, 0.12, 0.15], SK, 0.06, 0), 0, -0.06, 0.02);
      this.put(A[1], tube([[0, -0.34, 0.08], [0, -0.42, 0.1]], [0.15, 0.15], IRON, { sides: 8 }));
      this.arms.push(A);
    }
    // the kanabo: an iron-studded club
    this.club = this.J(this.arms[1][2], 0, -0.08, 0.04);
    this.club.rotation.x = 1.2;
    this.put(this.club, tube([[0, -0.15, 0], [0, 0.15, 0]], [0.05, 0.05], { top: 0x3a2a1a }, { sides: 6 }));
    this.put(this.club, tube([[0, 0.12, 0], [0, 0.6, 0], [0, 1.1, 0]], [0.07, 0.12, 0.14], IRON, { sides: 8 }));
    for (let k = 0; k < 18; k++) {
      const a = (k % 6) / 6 * Math.PI * 2 + Math.floor(k / 6) * 0.5, y = 0.45 + Math.floor(k / 6) * 0.25;
      const st = this.put(this.club, spike(0.03, 0.09, { top: 0xc8b070 }, 4), Math.sin(a) * 0.12, y, Math.cos(a) * 0.12);
      st.rotation.set(Math.cos(a) * Math.PI / 2, 0, -Math.sin(a) * Math.PI / 2);
    }
    this.club.add(this.rightHand);
    this.head = this.J(this.torso, 0, 0.92, 0.12);
    this.head.add(this.headSlot);
    this.put(this.head, blob([0.25, 0.27, 0.25], SK, 0.05), 0, 0.12, 0);
    this.put(this.head, blob([0.24, 0.06, 0.1], { top: new THREE.Color(skin).multiplyScalar(0.75).getHex() }, 0.1, 0), 0, 0.24, 0.17); // brow ridge
    this.put(this.head, blob([0.08, 0.07, 0.08], SK, 0.05, 0), 0, 0.12, 0.25); // nose
    const eyeM = this.glow(0xffd040, 1.6);
    for (const s of [-1, 1]) {
      this.put(this.head, blob([0.055, 0.045, 0.03], { top: 0xffffff }, 0, 0), s * 0.1, 0.19, 0.21, eyeM);
      this.put(this.head, blob([0.022, 0.022, 0.01], { top: 0x0a0a0a }, 0, 0), s * 0.1, 0.19, 0.245);
      // horns that curve up and out
      this.put(this.head, tube([[0, 0, 0], [s * 0.06, 0.16, 0.02], [s * 0.04, 0.32, -0.04], [s * -0.02, 0.42, -0.06]], [0.07, 0.055, 0.035, 0.005], HORN, { sides: 6 }), s * 0.12, 0.3, 0.06);
    }
    // a wild mane
    for (let k = 0; k < 30; k++) {
      const a = (k / 29 - 0.5) * 2.8, up = Math.random();
      const m = this.put(this.head, spike(0.08, 0.3 + Math.random() * 0.18, HAIR, 4), Math.sin(a) * 0.2, 0.16 + up * 0.2, -Math.cos(a) * 0.16 - 0.04);
      m.rotation.set(-1.9 - up * 0.6, 0, -Math.sin(a) * 0.45);
    }
    this.put(this.head, blob([0.26, 0.2, 0.24], HAIR, 0.15), 0, 0.22, -0.06);
    this.jaw = this.J(this.head, 0, 0.0, 0.08);
    this.put(this.jaw, blob([0.2, 0.08, 0.15], SK, 0.05, 0), 0, -0.02, 0.06);
    for (const s of [-1, 1]) { const tk = this.put(this.jaw, spike(0.025, 0.12, { top: 0xf0e8d0 }, 4), s * 0.11, 0.02, 0.16); tk.rotation.z = -s * 0.15; }
    this.finish(2.4);
  }

  protected pose(s: AnimState) {
    const a = clamp(s.speed / 5, 0, 1), ph = this.phase, t = this.t;
    this.hips.position.y = 1.02 + Math.abs(Math.sin(ph)) * 0.07 * a;
    this.hips.rotation.z = Math.sin(ph) * 0.06 * a;
    this.torso.rotation.set(0.12 + Math.sin(t * 1.5) * 0.02, Math.sin(ph) * 0.12 * a, -Math.sin(ph) * 0.05 * a);
    this.head.rotation.set(-0.1, Math.sin(t * 0.4) * 0.15, 0);
    this.legs.forEach((L, i) => {
      const p = ph + i * Math.PI;
      L[0].rotation.x = -Math.sin(p) * 0.6 * a;
      L[1].rotation.x = Math.max(0, Math.sin(p + 1.4)) * 0.8 * a;
    });
    this.arms.forEach((A, i) => {
      const sd = i ? 1 : -1, p = ph + i * Math.PI + Math.PI;
      A[0].rotation.set(-Math.sin(p) * 0.4 * a - (i ? 0.25 : 0), 0, sd * 0.2);
      A[1].rotation.x = i ? -0.6 : -0.25;
    });
    this.jaw.rotation.x = Math.max(0, Math.sin(t * 0.9)) ** 6 * 0.25;
    if (s.attack >= 0) {
      const tt = clamp(s.attack, 0, 1);
      const A = this.arms[1];
      const up = tt < 0.45 ? smooth(tt / 0.45) : 1 - smooth((tt - 0.45) / 0.3);
      const after = tt > 0.45 ? hump((tt - 0.45) / 0.55) : 0;
      A[0].rotation.set(-2.9 * up + 0.5 * after, 0, 0.2);
      A[1].rotation.x = -0.9 * up - 0.2;
      if (s.attackKind === 2) { this.arms[0][0].rotation.x = A[0].rotation.x; this.arms[0][0].rotation.z = -0.3; }
      this.torso.rotation.x += tt < 0.45 ? -0.25 * up : 0.45 * after;
      this.jaw.rotation.x = 0.4 * Math.max(up, after);
    }
    if (s.stagger > 0) this.torso.rotation.x -= s.stagger * 0.4;
  }

  protected override die(k: number) {
    this.body.rotation.x = -k * 1.5;
    this.body.position.set(0, -k * 0.2, -k * 0.7);
  }
}

// ===================================================================== lantern spirit
export class LanternBeast extends Beast {
  private float: THREE.Group; private tongue: THREE.Group[] = []; private lid: THREE.Mesh; private paper: THREE.MeshLambertMaterial;
  constructor(scale = 1) {
    super(8111, scale);
    this.float = this.J(this.body, 0, 0.85, 0);
    this.paper = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0xff7a20, emissiveIntensity: 0.55 });
    this.glowMats.push(this.paper);
    const PAPER: Paint = { top: 0xf4dcb0, bottom: 0xe8b880, jitter: 0.08 };
    const RIM: Paint = { top: 0x2a1a14 };
    // ribbed paper body
    this.put(this.float, tube([[0, -0.42, 0], [0, -0.3, 0], [0, 0, 0], [0, 0.3, 0], [0, 0.42, 0]], [0.2, 0.34, 0.4, 0.34, 0.2], PAPER, { sides: 12, segs: 12, lumps: 0.03 }), 0, 0, 0, this.paper);
    for (let k = -3; k <= 3; k++) {
      const y = k * 0.11, r = 0.4 * Math.cos((k / 3.6) * Math.PI / 2) + 0.012;
      this.put(this.float, tube([[0, y, 0], [0, y + 0.012, 0]], [r, r], RIM, { sides: 12, segs: 1 }));
    }
    this.put(this.float, tube([[0, 0.42, 0], [0, 0.5, 0]], [0.21, 0.19], RIM, { sides: 10 }));
    this.put(this.float, tube([[0, -0.5, 0], [0, -0.42, 0]], [0.19, 0.21], RIM, { sides: 10 }));
    this.put(this.float, tube([[0, 0.5, 0], [0, 0.62, 0]], [0.02, 0.02], RIM, { sides: 4 }));
    // a torn flap of paper
    const flap = this.put(this.float, tube([[0, 0, 0], [0.06, -0.08, 0.02], [0.1, -0.2, 0.01]], [0.07, 0.05, 0.01], PAPER, { squash: [1, 0.15], sides: 4 }), 0.25, 0.15, 0.28, this.paper);
    flap.rotation.y = 0.6;
    // one great eye
    this.put(this.float, blob([0.14, 0.12, 0.05], { top: 0xffffff }, 0, 1), 0, 0.1, 0.36);
    this.lid = this.put(this.float, blob([0.15, 0.04, 0.06], PAPER, 0, 0), 0, 0.22, 0.37, this.paper);
    this.put(this.float, blob([0.06, 0.065, 0.02], { top: 0x1a0a04 }, 0, 0), 0, 0.09, 0.405);
    this.put(this.float, blob([0.018, 0.018, 0.01], { top: 0xffffff }, 0, 0), 0.02, 0.12, 0.42);
    // a gaping mouth and a long tongue
    this.put(this.float, blob([0.17, 0.06, 0.04], { top: 0x3a0a06 }, 0.05, 0), 0, -0.16, 0.35);
    let j = this.J(this.float, 0, -0.18, 0.37);
    const tr = [0.06, 0.05, 0.04, 0.02];
    for (let i = 0; i < 3; i++) {
      this.put(j, tube([[0, 0, 0], [0, -0.06, 0.06], [0, -0.14, 0.08]], [tr[i], (tr[i] + tr[i + 1]) / 2, tr[i + 1]], { top: 0xd84050, bottom: 0x8a2030 }, { squash: [1.4, 0.5], sides: 6 }));
      j = this.J(j, 0, -0.14, 0.08);
      this.tongue.push(j);
    }
    this.finish(1.7);
  }

  protected pose(s: AnimState) {
    const t = this.t;
    this.float.position.y = 0.85 + Math.sin(t * 2.2) * 0.08;
    this.float.rotation.set(clamp(s.speed / 6, 0, 1) * 0.3 + Math.sin(t * 1.3) * 0.06, 0, Math.sin(t * 1.7) * 0.1);
    this.tongue.forEach((j, i) => { j.rotation.set(0.2 + Math.sin(t * 3 - i) * 0.25, 0, Math.sin(t * 2.3 - i * 0.8) * 0.3); });
    const blink = (t % 4.2) < 0.12 ? 1 : 0;
    this.lid.position.y = 0.22 - blink * 0.1;
    this.paper.emissiveIntensity = 0.5 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.04;
    if (s.attack >= 0 || s.cast >= 0) {
      const l = hump(clamp(s.attack >= 0 ? s.attack : s.cast, 0, 1));
      this.float.rotation.x += 0.4 * l;
      this.float.position.z = 0.3 * l;
      this.tongue.forEach((j) => { j.rotation.x -= 0.5 * l; });
      this.paper.emissiveIntensity += l * 0.8;
    } else this.float.position.z = 0;
  }

  protected override die(k: number) {
    this.float.position.y = 0.85 - k * 0.6;
    this.float.rotation.z = k * 1.4;
    this.paper.emissiveIntensity = 0.55 * (1 - k);
  }
}

// ===================================================================== birds of legend
abstract class Winged extends Beast {
  protected torso!: THREE.Group; protected neck!: THREE.Group; protected head!: THREE.Group;
  protected wings: { sh: THREE.Group; el: THREE.Group }[] = [];
  protected flapRate = 2.6;
  protected flap(t: number, s: AnimState) {
    const atk = s.attack >= 0 ? hump(clamp(s.attack, 0, 1)) : 0;
    const f = Math.sin(t * this.flapRate * Math.PI * 2);
    this.wings.forEach((w, i) => {
      const sd = i ? 1 : -1;
      w.sh.rotation.set(0.1, sd * (0.15 - atk * 0.3), sd * (f * 0.75 - 0.1 - atk * 0.5));
      w.el.rotation.set(0, 0, sd * (Math.max(0, -f) * 0.6 + 0.05));
    });
    this.torso.position.y += -f * 0.06;
  }
}

export class FenghuangBeast extends Winged {
  private plumes: THREE.Group[][] = [];
  constructor(scale = 1) {
    super(9001, scale);
    const RED: Paint = { top: 0xc8302a, bottom: 0xe8a040, jitter: 0.1 };
    const GOLD: Paint = { top: 0xf0c040, bottom: 0xc88020, jitter: 0.08 };
    this.mat.emissive.setHex(0x2a0800);
    this.torso = this.J(this.body, 0, 1.2, 0);
    this.put(this.torso, tube([[0, 0, -0.7], [0, 0.08, -0.1], [0, 0.12, 0.45]], [0.18, 0.4, 0.34, 0.24], RED, { squash: [1, 1.05], sides: 9 }));
    this.neck = this.J(this.torso, 0, 0.12, 0.45);
    this.put(this.neck, tube([[0, 0, 0], [0, 0.3, 0.15], [0, 0.55, 0.12]], [0.2, 0.13, 0.11], RED, { sides: 8 }));
    this.head = this.J(this.neck, 0, 0.56, 0.12);
    this.head.add(this.headSlot);
    this.put(this.head, blob([0.13, 0.12, 0.16], RED, 0.05), 0, 0.02, 0);
    this.put(this.head, tube([[0, 0, 0.12], [0, -0.03, 0.26], [0, -0.08, 0.34]], [0.06, 0.035, 0.004], GOLD, { sides: 5 }));
    for (const s of [-1, 1]) this.put(this.head, blob([0.025, 0.025, 0.012], { top: 0xffffff }, 0, 0), s * 0.09, 0.05, 0.1, this.glow(0x60e0ff, 2));
    // the crest: three long feathers sweeping back
    for (let k = 0; k < 3; k++) this.put(this.head, tube([[0, 0.1, 0], [0, 0.3, -0.12 - k * 0.04], [0, 0.4 - k * 0.06, -0.38 - k * 0.08]], [0.03, 0.02, 0.004], { top: 0xf0c040, tip: 0x30a0c0, tipFrom: 0.6 }, { squash: [0.4, 1], sides: 4 }), (k - 1) * 0.04, 0, 0);
    // trailing tail plumes, each with an eye at the tip
    for (let k = 0; k < 5; k++) {
      let j = this.J(this.torso, (k - 2) * 0.08, 0.02, -0.68);
      j.rotation.y = (k - 2) * 0.16;
      const chain: THREE.Group[] = [];
      const L = 0.55 + (2 - Math.abs(k - 2)) * 0.12;
      for (let i = 0; i < 4; i++) {
        const tipC = i === 3 ? 0x30a0c0 : 0xe86030;
        this.put(j, tube([[0, 0, 0], [0, -0.02, -L * 0.5], [0, -0.04, -L]], [0.06 - i * 0.01, 0.07 - i * 0.012, 0.05 - i * 0.01], { top: i < 2 ? 0xc8302a : 0xe8a040, bottom: 0xc87020, tip: tipC, tipFrom: 0.7 }, { squash: [1, 0.2], sides: 5 }));
        j = this.J(j, 0, -0.04, -L);
        chain.push(j);
      }
      this.put(j, blob([0.09, 0.02, 0.11], { top: 0x30a0c0 }, 0, 0), 0, 0, 0, this.glow(0x40c0e0, 0.8));
      this.plumes.push(chain);
    }
    for (const s of [-1, 1]) {
      const w = this.wing(this.torso, s, 2.4, RED, 0xf0c040);
      w.sh.position.set(s * 0.22, 0.25, 0.15);
      this.wings.push(w);
    }
    for (const s of [-1, 1]) {
      const L = this.limb(this.torso, [s * 0.12, -0.25, 0.05], [[0, -0.3, 0.05], [0, -0.3, -0.05]], [0.06, 0.04, 0.03], GOLD, 0.02, 5);
      L[0].rotation.x = 0.9;
    }
    this.finish(2.6);
  }

  protected pose(s: AnimState) {
    const t = this.t;
    this.torso.position.y = 1.2;
    this.torso.rotation.x = -0.05 + clamp(s.speed / 10, 0, 1) * 0.15;
    this.flap(t, s);
    this.neck.rotation.x = Math.sin(t * 1.3) * 0.08;
    this.head.rotation.x = 0.2 + Math.sin(t * 1.1) * 0.08;
    this.plumes.forEach((c, k) => c.forEach((j, i) => { j.rotation.x = 0.12 + Math.sin(t * 2.4 - i * 0.6 + k) * 0.1; j.rotation.y = Math.sin(t * 1.6 - i * 0.5 + k * 0.7) * 0.1; }));
    if (s.attack >= 0) { const l = hump(clamp(s.attack, 0, 1)); this.neck.rotation.x += 0.6 * l; this.head.rotation.x += 0.3 * l; }
    if (s.stagger > 0) this.torso.rotation.x -= s.stagger * 0.4;
  }
}

export class GriffinBeast extends Winged {
  private legs: THREE.Group[][] = []; private tail: THREE.Group;
  constructor(scale = 1) {
    super(9301, scale);
    const LION: Paint = { top: 0xb08850, bottom: 0xd8b880, jitter: 0.08 };
    const FEATH: Paint = { top: 0x6a4a2a, bottom: 0x9a7a52, jitter: 0.12 };
    const WHITE: Paint = { top: 0xf0ece0, bottom: 0xc8c0a8, jitter: 0.06 };
    const GOLD: Paint = { top: 0xe8b830, bottom: 0xa87818 };
    this.stride = 2.4;
    this.torso = this.J(this.body, 0, 1.15, 0);
    this.put(this.torso, tube([[0, 0, -0.75], [0, 0.04, -0.1], [0, 0.12, 0.5]], [0.3, 0.42, 0.44, 0.34], { top: 0xb08850, bottom: 0xd8b880, tip: 0xe8e0d0, tipFrom: 0.55, jitter: 0.08 }, { sides: 9, squash: [1, 1.05] }));
    // feathered chest
    for (let k = 0; k < 7; k++) { const f = this.put(this.torso, blob([0.16, 0.08, 0.06], WHITE, 0.15, 0), Math.sin(k) * 0.18, 0.1 - k * 0.04, 0.6 - k * 0.02); f.rotation.x = 0.4; }
    this.neck = this.J(this.torso, 0, 0.18, 0.55);
    this.put(this.neck, tube([[0, 0, 0], [0, 0.22, 0.1], [0, 0.4, 0.12]], [0.22, 0.17, 0.14], WHITE, { sides: 8 }));
    this.head = this.J(this.neck, 0, 0.42, 0.12);
    this.head.add(this.headSlot);
    this.put(this.head, blob([0.15, 0.14, 0.18], WHITE, 0.06), 0, 0.02, 0);
    this.put(this.head, tube([[0, 0.04, 0.12], [0, 0.04, 0.26], [0, -0.04, 0.34], [0, -0.12, 0.33]], [0.07, 0.055, 0.03, 0.004], GOLD, { sides: 6, squash: [0.7, 1] }));
    for (const s of [-1, 1]) {
      this.put(this.head, blob([0.03, 0.028, 0.012], { top: 0xffb020 }, 0, 0), s * 0.1, 0.06, 0.11, this.glow(0xffa010, 1.2));
      this.put(this.head, blob([0.07, 0.02, 0.04], { top: 0xd8d0c0 }, 0.05, 0), s * 0.07, 0.12, 0.08);
    }
    for (let k = 0; k < 4; k++) { const tu = this.put(this.head, spike(0.04, 0.18, WHITE, 4), (k - 1.5) * 0.05, 0.12, -0.1); tu.rotation.x = -1.9; }
    // eagle forelegs with talons, lion hind legs with paws
    for (const s of [-1, 1]) {
      const F = this.limb(this.torso, [s * 0.24, -0.15, 0.4], [[0, -0.4, 0.06], [0, -0.42, 0.0]], [0.12, 0.07, 0.05], GOLD, 0.04, 6);
      this.put(F[0], blob([0.16, 0.2, 0.16], WHITE, 0.12, 0), 0, -0.05, 0);
      for (const x of [-0.05, 0, 0.05]) { const c = this.put(F[2], tube([[0, 0, 0], [x, -0.03, 0.1], [x * 1.2, -0.08, 0.15]], [0.02, 0.015, 0.003], { top: 0x2a2018 }, { sides: 4 }), 0, 0, 0); c.rotation.x = 0.1; }
      const B = this.limb(this.torso, [s * 0.26, -0.1, -0.55], [[0, -0.42, 0.12], [0, -0.45, -0.12]], [0.18, 0.12, 0.08], LION, 0.05, 7);
      this.put(B[2], blob([0.1, 0.06, 0.13], LION, 0.05, 0), 0, 0, 0.05);
      this.legs.push(F, B);
    }
    this.tail = this.J(this.torso, 0, 0.05, -0.72);
    this.put(this.tail, tube([[0, 0, 0], [0, -0.2, -0.35], [0, -0.35, -0.75]], [0.06, 0.05, 0.035], LION, { sides: 5 }));
    this.put(this.tail, blob([0.08, 0.1, 0.12], FEATH, 0.2, 0), 0, -0.36, -0.8);
    for (const s of [-1, 1]) {
      const w = this.wing(this.torso, s, 2.6, FEATH, 0x2e2014);
      w.sh.position.set(s * 0.26, 0.32, 0.25);
      this.wings.push(w);
    }
    this.finish(2.5);
  }

  protected pose(s: AnimState) {
    const t = this.t, a = clamp(s.speed / 6, 0, 1), ph = this.phase;
    this.torso.position.y = 1.15;
    this.flap(t, s);
    this.legs.forEach((L, i) => {
      const p = ph + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0);
      L[0].rotation.x = -Math.sin(p) * 0.5 * a + 0.2;
      L[1].rotation.x = Math.max(0, Math.sin(p + 1.3)) * 0.6 * a;
    });
    this.neck.rotation.x = -0.1 + Math.sin(t * 1.2) * 0.05;
    this.head.rotation.set(0.15, Math.sin(t * 0.7) * 0.3, 0);
    this.tail.rotation.set(Math.sin(t * 1.5) * 0.15, Math.sin(t * 2) * 0.3, 0);
    if (s.attack >= 0) { const l = hump(clamp(s.attack, 0, 1)); this.neck.rotation.x += 0.7 * l; this.legs[0][0].rotation.x = -1.4 * l; this.legs[2][0].rotation.x = -1.4 * l; }
    if (s.stagger > 0) this.torso.rotation.x = -s.stagger * 0.3; else this.torso.rotation.x = 0;
  }
}


// ===================================================================== wyverns and drakes
export interface DrakeSpec {
  height: number;
  scales: number; belly: number; skin: number; edge: number; horn: number; eyes: number;
  /** four legs and wings (a drake) instead of wings for arms (a wyvern) */
  four?: boolean;
  /** glowing seams along the back */
  runes?: number;
}

export class DrakeBeast extends Beast {
  private torso: THREE.Group; private neck: THREE.Group[] = []; private head: THREE.Group; private jaw: THREE.Group;
  private tail: THREE.Group[] = []; private legs: THREE.Group[][] = []; private arms: THREE.Group[][] = [];
  private wings: { sh: THREE.Group; el: THREE.Group }[] = [];
  constructor(public spec: DrakeSpec) {
    super(Math.round(spec.scales % 9973), 1);
    const S = spec;
    const SC: Paint = { top: S.scales, bottom: S.belly, jitter: 0.1 };
    const DK: Paint = { top: new THREE.Color(S.scales).multiplyScalar(0.6).getHex(), bottom: S.scales, jitter: 0.08 };
    const HORN: Paint = { top: S.horn, bottom: new THREE.Color(S.horn).multiplyScalar(0.6).getHex(), tip: 0x1a1410, tipFrom: 0.6 };
    const CLAW: Paint = { top: 0x2a2420, bottom: 0x14100c };
    this.stride = 2.6;
    this.torso = this.J(this.body, 0, 1.0, 0);
    this.put(this.torso, tube([[0, -0.1, -0.85], [0, 0.04, -0.2], [0, 0.12, 0.4], [0, 0.2, 0.8]], [0.32, 0.55, 0.58, 0.48, 0.34], SC, { squash: [1.05, 0.95], sides: 10, segs: 14, lumps: 0.04 }));
    // a ridge of plates down the back
    for (let i = 0; i < 9; i++) {
      const z = 0.7 - i * 0.2, h = 0.22 - Math.abs(i - 3) * 0.02;
      const sp = this.put(this.torso, spike(0.08, h, DK, 4), 0, 0.5 + Math.sin(i * 0.4) * 0.04 - i * 0.02, z); sp.rotation.x = -0.35;
      if (S.runes !== undefined && i % 2 === 0) this.put(this.torso, blob([0.025, 0.06, 0.08], { top: S.runes }, 0, 0), 0, 0.48 - i * 0.02, z - 0.05, this.glow(S.runes, 1.8));
    }
    // neck, head and jaw
    let j = this.J(this.torso, 0, 0.25, 0.8);
    const nr = [0.3, 0.24, 0.19, 0.16];
    for (let i = 0; i < 3; i++) {
      this.put(j, tube([[0, 0, 0], [0, 0.12, 0.15], [0, 0.22, 0.3]], [nr[i], (nr[i] + nr[i + 1]) / 2, nr[i + 1]], SC, { sides: 8 }));
      this.put(j, spike(0.05, 0.14, DK, 4), 0, 0.12 + nr[i] * 0.85, 0.12).rotation.x = -0.7;
      j = this.J(j, 0, 0.22, 0.3);
      this.neck.push(j);
    }
    this.head = this.J(j, 0, 0.06, 0.06);
    this.head.add(this.headSlot);
    this.put(this.head, blob([0.2, 0.17, 0.24], SC, 0.05), 0, 0.04, 0);
    this.put(this.head, tube([[0, 0.04, 0.12], [0, 0.02, 0.4], [0, -0.02, 0.62]], [0.16, 0.12, 0.07], SC, { squash: [1.1, 0.75], sides: 8 }));
    this.put(this.head, blob([0.17, 0.05, 0.1], DK, 0.08, 0), 0, 0.15, 0.16); // brow
    for (const s of [-1, 1]) {
      this.put(this.head, tube([[0, 0, 0], [s * 0.06, 0.06, -0.2], [s * 0.1, 0.12, -0.42], [s * 0.06, 0.24, -0.56]], [0.05, 0.045, 0.03, 0.004], HORN, { sides: 6 }), s * 0.11, 0.16, -0.02);
      this.put(this.head, tube([[0, 0, 0], [s * 0.08, -0.02, -0.12], [s * 0.14, -0.03, -0.22]], [0.03, 0.02, 0.003], HORN, { sides: 4 }), s * 0.15, 0.0, 0.0);
      this.put(this.head, blob([0.035, 0.025, 0.015], { top: S.eyes }, 0, 0), s * 0.13, 0.11, 0.2, this.glow(S.eyes, 2.2));
      this.put(this.head, blob([0.018, 0.012, 0.01], { top: 0x0a0806 }, 0, 0), s * 0.045, 0.05, 0.62); // nostrils
    }
    this.jaw = this.J(this.head, 0, -0.06, 0.1);
    this.put(this.jaw, tube([[0, 0, 0], [0, -0.04, 0.24], [0, -0.04, 0.48]], [0.13, 0.1, 0.05], { top: S.belly, bottom: S.scales }, { squash: [1.05, 0.5], sides: 7 }));
    for (const s of [-1, 1]) for (let q = 0; q < 5; q++) {
      this.put(this.jaw, spike(0.014, 0.06, { top: 0xf0e8d0 }, 3), s * 0.08 * (1 - q * 0.12), 0.0, 0.08 + q * 0.08).rotation.x = -0.05;
      this.put(this.head, spike(0.014, 0.06, { top: 0xf0e8d0 }, 3), s * 0.09 * (1 - q * 0.12), -0.07, 0.16 + q * 0.09).rotation.x = Math.PI;
    }
    // tail with a barbed spade
    j = this.J(this.torso, 0, -0.05, -0.85);
    const tr = [0.3, 0.22, 0.15, 0.1, 0.06, 0.03];
    for (let i = 0; i < 5; i++) {
      this.put(j, tube([[0, 0, 0], [0, -0.03, -0.3], [0, -0.06, -0.6]], [tr[i], (tr[i] + tr[i + 1]) / 2, tr[i + 1]], SC, { sides: 8 }));
      if (i < 4) this.put(j, spike(0.05, 0.13 - i * 0.02, DK, 4), 0, tr[i] * 0.9, -0.3).rotation.x = -0.5;
      j = this.J(j, 0, -0.06, -0.6);
      this.tail.push(j);
    }
    this.membrane(j, [[0, 0, 0.05], [0.22, 0, -0.08], [0, 0, -0.42], [-0.22, 0, -0.08]], S.skin, S.edge);
    // legs: powerful hind legs; front legs only on a drake
    const leg = (o: V3, front: boolean) => {
      const s = Math.sign(o[0]);
      const L = this.limb(this.torso, o, front ? [[s * 0.1, -0.32, 0.1], [0, -0.36, -0.04]] : [[s * 0.12, -0.34, 0.25], [0, -0.38, -0.26], [0, -0.16, 0.08]], front ? [0.2, 0.15, 0.11] : [0.3, 0.22, 0.15, 0.11], SC, 0.05, 8);
      const foot = L[L.length - 1];
      this.put(foot, blob([0.12, 0.06, 0.16], SC, 0.06, 0), 0, -0.01, 0.06);
      for (const x of [-0.07, 0, 0.07]) this.put(foot, spike(0.025, 0.12, CLAW, 4), x, 0, 0.2).rotation.x = 1.45;
      return L;
    };
    for (const s of [-1, 1]) this.legs.push(leg([s * 0.36, -0.15, -0.45], false));
    if (S.four) for (const s of [-1, 1]) this.arms.push(leg([s * 0.34, -0.2, 0.55], true));
    for (const s of [-1, 1]) {
      const w = this.batWing(this.torso, s, S.four ? 3.0 : 3.4, SC, S.skin, S.edge);
      w.sh.position.set(s * 0.3, 0.4, S.four ? 0.3 : 0.55);
      this.wings.push(w);
    }
    const box = new THREE.Box3().setFromObject(this.root);
    const h = Math.max(0.5, box.max.y - Math.min(0, box.min.y));
    this.scaleK = S.height / h;
    this.finish(h);
  }

  protected pose(s: AnimState) {
    const t = this.t, a = clamp(s.speed / 6, 0, 1), ph = this.phase;
    const fly = s.airborne ? 1 : 0;
    this.torso.position.y = 1.0 + Math.abs(Math.sin(ph)) * 0.05 * a * (1 - fly);
    this.torso.rotation.set(fly * (0.15 - a * 0.25) + Math.sin(t * 1.4) * 0.02, 0, Math.sin(ph) * 0.03 * a);
    const f = Math.sin(t * (fly ? 1.6 : 0.5) * Math.PI * 2);
    this.wings.forEach((w, i) => {
      const sd = i ? 1 : -1;
      if (fly) { w.sh.rotation.set(0.05, 0, sd * (f * 0.8 + 0.1)); w.el.rotation.set(0, sd * 0.1, sd * Math.max(0, -f) * 0.6); }
      else { w.sh.rotation.set(0.2, sd * 1.0, sd * (-0.35 + f * 0.03)); w.el.rotation.set(0, sd * 1.9, sd * 0.3); } // folded along the flanks
    });
    if (fly) this.torso.position.y += -f * 0.1;
    this.legs.forEach((L, i) => {
      const p = ph + i * Math.PI;
      L[0].rotation.x = fly ? 0.8 : -Math.sin(p) * 0.5 * a;
      L[1].rotation.x = fly ? 0.5 : Math.max(0, Math.sin(p + 1.3)) * 0.6 * a;
    });
    this.arms.forEach((L, i) => {
      const p = ph + i * Math.PI + Math.PI;
      L[0].rotation.x = fly ? -0.9 : -Math.sin(p) * 0.5 * a;
      L[1].rotation.x = fly ? 1.0 : Math.max(0, Math.sin(p + 1.3)) * 0.6 * a;
    });
    this.neck.forEach((n, i) => { n.rotation.x = -0.12 + Math.sin(t * 1.1 + i * 0.6) * 0.05; n.rotation.y = Math.sin(t * 0.6 + i * 0.4) * 0.08; });
    this.head.rotation.set(0.3 + Math.sin(t * 0.9) * 0.05, 0, 0);
    this.jaw.rotation.x = Math.max(0, Math.sin(t * 0.7)) ** 8 * 0.3;
    this.tail.forEach((j, i) => { j.rotation.set(0.05 + fly * 0.05, Math.sin(t * 1.3 - i * 0.7) * (0.12 + i * 0.03), 0); });
    if (s.attack >= 0) {
      const tt = clamp(s.attack, 0, 1);
      const back = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
      const bite = tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0;
      if (s.attackKind === 2 && !fly) {
        // rear up and slam
        this.torso.rotation.x -= 0.5 * back - 0.25 * bite;
        this.wings.forEach((w, i) => { const sd = i ? 1 : -1; w.sh.rotation.set(0, 0, sd * (0.6 * back - 0.3 * bite)); w.el.rotation.set(0, 0, 0); });
      }
      this.neck.forEach((n) => { n.rotation.x += -0.25 * back + 0.35 * bite; });
      this.head.rotation.x += 0.3 * bite;
      this.jaw.rotation.x = 0.6 * Math.max(back, bite);
    }
    if (s.cast >= 0) { const l = hump(clamp(s.cast, 0, 1)); this.neck.forEach((n) => { n.rotation.x -= 0.2 * l; }); this.jaw.rotation.x = 0.7 * l; }
    if (s.stagger > 0) this.torso.rotation.x -= s.stagger * 0.25;
  }

  protected override die(k: number) {
    super.die(k);
    this.neck.forEach((n) => { n.rotation.x = 0.3 * k; });
    this.wings.forEach((w, i) => { const sd = i ? 1 : -1; w.sh.rotation.set(0, sd * 0.4 * k, sd * -0.4 * k); w.el.rotation.set(0, sd * 0.3, 0); });
  }
}

// ===================================================================== serpents
export class SerpentBeast extends Beast {
  protected segs: THREE.Group[] = []; protected head: THREE.Group; protected jaw: THREE.Group; protected frill: THREE.Group;
  constructor(scale = 1, scales = 0x4a6a2e, belly = 0xc8c080, crest = 0xb83a2a, eyes = 0xffe020, noFinish = false) {
    super(1717, scale);
    const SC: Paint = { top: scales, bottom: belly, jitter: 0.12 };
    const DK: Paint = { top: new THREE.Color(scales).multiplyScalar(0.55).getHex(), bottom: scales };
    this.stride = 1.8;
    // a chain of body segments from the raised neck back to the tail tip
    const n = 12, R = (i: number) => 0.24 * Math.sin(((i + 2) / (n + 2)) * Math.PI) ** 0.6 + 0.03;
    let j: THREE.Object3D = this.body;
    for (let i = 0; i < n; i++) {
      const g = this.J(j, 0, i === 0 ? 0.9 : 0, i === 0 ? 0.3 : -0.42);
      const r0 = R(i), r1 = R(i + 1);
      this.put(g, tube([[0, 0, 0], [0, 0, -0.21], [0, 0, -0.42]], [r0, (r0 + r1) / 2, r1], SC, { squash: [1.15, 0.9], sides: 8 }));
      // banded markings
      if (i % 2 === 1) this.put(g, tube([[0, 0, -0.18], [0, 0, -0.26]], [(r0 + r1) / 2 * 1.02, (r0 + r1) / 2 * 1.02], DK, { squash: [1.15, 0.9], sides: 8, segs: 1 }));
      if (i < n - 2) this.put(g, spike(0.03, 0.08 + r0 * 0.2, DK, 4), 0, r0 * 0.85, -0.2).rotation.x = -0.5;
      this.segs.push(g);
      j = g;
    }
    this.head = this.J(this.body, 0, 0.9, 0.3);
    this.head.add(this.headSlot);
    this.put(this.head, blob([0.2, 0.14, 0.26], SC, 0.05), 0, 0.02, 0.12);
    this.put(this.head, tube([[0, 0.02, 0.2], [0, 0.0, 0.4], [0, -0.03, 0.52]], [0.15, 0.11, 0.06], SC, { squash: [1.2, 0.7], sides: 8 }));
    this.put(this.head, blob([0.17, 0.05, 0.1], DK, 0.08, 0), 0, 0.12, 0.22);
    const eye = this.glow(eyes, 2.6);
    for (const s of [-1, 1]) {
      this.put(this.head, blob([0.05, 0.04, 0.03], { top: eyes }, 0, 0), s * 0.13, 0.09, 0.28, eye);
      this.put(this.head, blob([0.012, 0.035, 0.01], { top: 0x0a0806 }, 0, 0), s * 0.15, 0.09, 0.3);
    }
    this.jaw = this.J(this.head, 0, -0.06, 0.14);
    this.put(this.jaw, tube([[0, 0, 0], [0, -0.03, 0.2], [0, -0.03, 0.36]], [0.14, 0.1, 0.05], { top: belly }, { squash: [1.15, 0.45], sides: 7 }));
    for (const s of [-1, 1]) this.put(this.jaw, spike(0.02, 0.1, { top: 0xf0e8d0 }, 4), s * 0.07, 0.0, 0.3).rotation.x = -0.15;
    // the crest: a crown-like frill of spines with skin between
    this.frill = this.J(this.head, 0, 0.12, 0.05);
    const tips: V3[] = [];
    for (let k = 0; k < 7; k++) {
      const a = (k / 6 - 0.5) * 2.6, L = 0.42 - Math.abs(k - 3) * 0.04;
      const tip: V3 = [Math.sin(a) * L, Math.cos(a) * L * 0.9, -0.12 - Math.cos(a) * 0.12];
      this.put(this.frill, tube([[0, 0, 0], [tip[0] * 0.5, tip[1] * 0.5, tip[2] * 0.5], tip], [0.025, 0.018, 0.004], { top: crest, tip: 0xf0d060, tipFrom: 0.7 }, { sides: 4 }));
      tips.push(tip);
    }
    this.membrane(this.frill, [[0, 0, 0], ...tips], crest, 0xf0a040);
    if (!noFinish) this.finish(1.6);
  }

  protected pose(s: AnimState) {
    const t = this.t, a = clamp(s.speed / 4, 0, 1);
    const w = this.phase * 1.2 + t * 0.6;
    // the first segments lift the neck; the rest lie along the ground in a travelling S
    this.segs.forEach((g, i) => {
      const lift = i === 0 ? -0.95 : i === 1 ? 0.55 : i === 2 ? 0.3 : 0;
      g.rotation.set(i === 0 ? -1.15 + Math.sin(t * 1.2) * 0.05 : lift, Math.sin(w - i * 0.8) * (0.32 + a * 0.12) * (i > 1 ? 1 : 0.3), 0);
    });
    this.segs[0].position.y = 0.9 + Math.sin(t * 1.2) * 0.04;
    this.head.position.y = 0.95 + Math.sin(t * 1.2) * 0.05;
    this.head.rotation.set(0.1 + Math.sin(t * 0.9) * 0.05, Math.sin(t * 0.7) * 0.25, 0);
    this.jaw.rotation.x = Math.max(0, Math.sin(t * 0.8)) ** 10 * 0.4;
    this.frill.rotation.x = -0.4 + Math.sin(t * 2) * 0.05;
    this.frill.scale.setScalar(0.85);
    this.head.position.z = 0.3;
    if (s.attack >= 0 || s.cast >= 0) {
      const tt = clamp(s.attack >= 0 ? s.attack : s.cast, 0, 1);
      const back = tt < 0.4 ? smooth(tt / 0.4) : 1 - smooth((tt - 0.4) / 0.6);
      const strike = tt > 0.4 ? hump((tt - 0.4) / 0.6) : 0;
      this.head.position.z = 0.3 - 0.25 * back + 0.7 * strike;
      this.head.position.y -= 0.25 * strike - 0.15 * back;
      this.jaw.rotation.x = 0.8 * Math.max(back, strike);
      this.frill.scale.setScalar(0.85 + 0.35 * Math.max(back, strike));
      this.frill.rotation.x = -0.1;
    }
    if (s.stagger > 0) this.head.rotation.x -= s.stagger * 0.5;
  }

  protected override die(k: number) {
    this.segs[0].rotation.x = -1.15 * (1 - k);
    this.segs[0].position.y = 0.9 - k * 0.7;
    this.head.position.y = 0.95 - k * 0.8;
    this.body.rotation.z = k * 1.3;
  }
}

// ===================================================================== great cats
export interface CatSpec {
  fur: number; belly: number; spots?: number; eyes: number;
  /** the ahuizotl: sleek, wet-dark, with a little hand at the tip of its tail */
  tailHand?: boolean;
  length?: number;
  seed?: number;
}

export class CatBeast extends Beast {
  private torso: THREE.Group; private neck: THREE.Group; private head: THREE.Group; private jaw: THREE.Group;
  private legs: THREE.Group[][] = []; private tail: THREE.Group[] = []; private hand: THREE.Group | null = null;
  constructor(public spec: CatSpec, scale = 1) {
    super(spec.seed ?? 5151, scale);
    const S = spec, L = S.length ?? 1;
    const F: Paint = { top: S.fur, bottom: S.belly, jitter: 0.08 };
    const claw: Paint = { top: 0xe8e0d0, bottom: 0x8a8070 };
    this.stride = 2.2;
    this.torso = this.J(this.body, 0, 0.62, 0);
    this.put(this.torso, tube([[0, 0.02, -0.62 * L], [0, 0.07, -0.12], [0, 0.06, 0.38 * L], [0, 0.0, 0.56 * L]], [0.2, 0.29, 0.31, 0.28, 0.2], F, { squash: [0.85, 1.0], sides: 10, lumps: 0.03 }));
    if (S.spots !== undefined) {
      // rosettes along the flanks and back
      for (let k = 0; k < 70; k++) {
        const z = -0.58 * L + (k % 14) / 13 * 1.1 * L, a = (Math.floor(k / 14) - 2) * 0.55 + Math.sin(k * 3.1) * 0.2;
        const r = 0.27 * Math.sin(((z / L + 0.62) / 1.24) * Math.PI) + 0.06;
        const sp = this.put(this.torso, blob([0.05, 0.042, 0.014], { top: S.spots }, 0, 0), Math.sin(a) * r * 0.86, 0.06 + Math.cos(a) * r * 1.0, z);
        sp.lookAt(sp.position.x * 3, sp.position.y * 3 - 0.1, z);
      }
    }
    // legs: long and loose, big soft paws
    const leg = (o: V3, front: boolean) => {
      const Lg = this.limb(this.torso, o, front ? [[0, -0.26, 0.04], [0, -0.26, -0.02]] : [[0, -0.22, -0.1], [0, -0.22, 0.09], [0, -0.1, -0.02]], front ? [0.14, 0.1, 0.075] : [0.16, 0.11, 0.08, 0.065], F, 0.04, 7);
      const ft = Lg[Lg.length - 1];
      this.put(ft, blob([0.075, 0.045, 0.1], F, 0.05, 0), 0, -0.02, 0.04);
      if (front) for (const x of [-0.04, 0, 0.04]) this.put(ft, spike(0.012, 0.05, claw, 3), x, -0.02, 0.13).rotation.x = 1.5;
      return Lg;
    };
    for (const sd of [-1, 1]) { this.legs.push(leg([sd * 0.17, -0.1, 0.38 * L], true)); this.legs.push(leg([sd * 0.17, -0.06, -0.5 * L], false)); }
    // neck and head
    this.neck = this.J(this.torso, 0, 0.06, 0.56 * L);
    this.put(this.neck, tube([[0, 0, 0], [0, 0.06, 0.1], [0, 0.1, 0.18]], [0.17, 0.14, 0.12], F, { sides: 8 }));
    this.head = this.J(this.neck, 0, 0.1, 0.22);
    this.head.add(this.headSlot);
    if (S.tailHand) {
      // a dog-like, sleek otter head with small round ears
      this.put(this.head, blob([0.12, 0.1, 0.14], F, 0.04), 0, 0.02, 0);
      this.put(this.head, tube([[0, 0.0, 0.08], [0, -0.02, 0.2], [0, -0.04, 0.27]], [0.08, 0.06, 0.035], F, { squash: [1, 0.8], sides: 7 }));
      for (const sd of [-1, 1]) this.put(this.head, blob([0.03, 0.035, 0.015], F, 0.05, 0), sd * 0.09, 0.1, -0.04);
    } else {
      this.put(this.head, blob([0.15, 0.13, 0.15], F, 0.04), 0, 0.03, 0);
      this.put(this.head, blob([0.1, 0.07, 0.08], { top: S.belly, bottom: S.fur }, 0.03, 0), 0, -0.03, 0.12); // muzzle
      for (const sd of [-1, 1]) { const e = this.put(this.head, spike(0.05, 0.08, { top: S.fur, tip: 0x1a1410 }, 4), sd * 0.1, 0.13, -0.03); e.rotation.set(-0.2, 0, -sd * 0.35); }
      if (S.spots !== undefined) for (let k = 0; k < 8; k++) this.put(this.head, blob([0.018, 0.016, 0.008], { top: S.spots }, 0, 0), Math.sin(k * 2.3) * 0.1, 0.1 + (k % 3) * 0.02, 0.06 - (k % 4) * 0.04);
    }
    this.put(this.head, blob([0.025, 0.018, 0.015], { top: 0x2a1a14 }, 0, 0), 0, 0.0, S.tailHand ? 0.29 : 0.2); // nose
    for (const sd of [-1, 1]) this.put(this.head, blob([0.03, 0.022, 0.012], { top: S.eyes }, 0, 0), sd * 0.07, 0.06, S.tailHand ? 0.1 : 0.125, this.glow(S.eyes, 1.6));
    this.jaw = this.J(this.head, 0, -0.06, 0.06);
    this.put(this.jaw, tube([[0, 0, 0], [0, -0.015, 0.08], [0, -0.02, S.tailHand ? 0.18 : 0.12]], [0.07, 0.055, 0.03], { top: S.belly }, { squash: [1, 0.5], sides: 6 }));
    for (const sd of [-1, 1]) { const f = this.put(this.head, spike(0.012, 0.06, { top: 0xf4eee0 }, 3), sd * 0.04, -0.05, S.tailHand ? 0.22 : 0.16); f.rotation.x = Math.PI; }
    // the tail: a long chain that curls and flicks
    let j = this.J(this.torso, 0, 0.06, -0.66 * L);
    const n = S.tailHand ? 7 : 6;
    for (let i = 0; i < n; i++) {
      const r0 = 0.06 - i * 0.006, r1 = 0.06 - (i + 1) * 0.006;
      this.put(j, tube([[0, 0, 0], [0, -0.02, -0.08], [0, -0.03, -0.16]], [r0, (r0 + r1) / 2, r1], { top: i === n - 1 && !S.tailHand ? 0x1a1410 : S.fur, bottom: S.belly }, { sides: 6 }));
      j = this.J(j, 0, -0.03, -0.16);
      this.tail.push(j);
    }
    if (S.tailHand) {
      // the hand: a small grasping human hand at the end of the tail
      const H = this.hand = this.J(j, 0, 0, -0.03);
      const SKN: Paint = { top: 0x8a6a5a, bottom: 0x5a4038 };
      this.put(H, blob([0.05, 0.02, 0.05], SKN, 0.05, 0), 0, 0, -0.03);
      for (let k = 0; k < 4; k++) this.put(H, tube([[0, 0, 0], [0, -0.01, -0.05], [0, -0.03, -0.09]], [0.012, 0.01, 0.006], SKN, { sides: 4 }), (k - 1.5) * 0.024, 0, -0.06);
      this.put(H, tube([[0, 0, 0], [0.04, -0.01, -0.02], [0.07, -0.02, -0.03]], [0.012, 0.01, 0.006], SKN, { sides: 4 }), 0.04, 0, -0.03);
    }
    this.finish(S.tailHand ? 0.95 : 1.15);
  }

  protected pose(s: AnimState) {
    const t = this.t, a = clamp(s.speed / 7, 0, 1), ph = this.phase;
    const run = clamp((s.speed - 3) / 4, 0, 1);
    this.torso.position.y = 0.62 + Math.abs(Math.sin(ph)) * 0.04 * a - run * 0.04;
    this.torso.rotation.set(Math.sin(ph * 2) * 0.05 * run, 0, Math.sin(ph) * 0.03 * a);
    this.legs.forEach((L, i) => {
      // a gallop pairs the fronts and the hinds; a walk alternates diagonals
      const front = i % 2 === 0, side = i < 2 ? 0 : 1;
      const p = ph + (run > 0.5 ? (front ? 0 : Math.PI * 0.8) + side * 0.4 : side * Math.PI + (front ? 0 : Math.PI / 2));
      L[0].rotation.x = -Math.sin(p) * (0.45 + run * 0.35) * a;
      L[1].rotation.x = (front ? -1 : 1) * Math.max(0, Math.sin(p + 1.2)) * 0.7 * a;
    });
    this.neck.rotation.x = 0.1 + Math.sin(t * 1.1) * 0.03 + run * 0.15;
    this.head.rotation.set(-0.1 - run * 0.1, Math.sin(t * 0.5) * 0.3 * (1 - a), 0);
    this.jaw.rotation.x = Math.max(0, Math.sin(t * 0.6)) ** 12 * 0.4;
    this.tail.forEach((j, i) => j.rotation.set((i === 0 ? -0.5 : 0.25) + Math.sin(t * 1.4 - i * 0.5) * 0.08, Math.sin(t * 1.8 - i * 0.6) * (0.2 + i * 0.03), 0));
    if (this.hand) { this.hand.rotation.x = Math.sin(t * 3) * 0.3; this.hand.children.forEach((c, k) => { if (k > 0) c.rotation.x = Math.max(0, Math.sin(t * 2.5 + k)) * 0.6; }); }
    if (s.attack >= 0) {
      const tt = clamp(s.attack, 0, 1);
      const crouch = tt < 0.35 ? smooth(tt / 0.35) : 1 - smooth((tt - 0.35) / 0.65);
      const lunge = tt > 0.35 ? hump((tt - 0.35) / 0.65) : 0;
      this.torso.rotation.x += -0.2 * lunge + 0.15 * crouch;
      this.torso.position.y -= 0.08 * crouch;
      this.legs[0][0].rotation.x = -1.3 * lunge; this.legs[2][0].rotation.x = -1.3 * lunge;
      this.jaw.rotation.x = 0.8 * Math.max(crouch, lunge);
      this.head.rotation.x -= 0.2 * lunge;
    }
    if (s.airborne) { this.legs.forEach((L, i) => { L[0].rotation.x = i % 2 === 0 ? -1.2 : 1.0; L[1].rotation.x = 0; }); }
    if (s.stagger > 0) this.torso.rotation.x -= s.stagger * 0.3;
  }
}

/** a great serpent with feathered wings, a plumed ruff and a crest of long quills */
export class PlumedSerpentBeast extends SerpentBeast {
  private wings: { sh: THREE.Group; el: THREE.Group }[] = [];
  private ruff: THREE.Group;
  constructor(scale = 1) {
    super(scale, 0x2a8a6a, 0xe8d080, 0x2ab0a0, 0xffd040, true);
    const GREEN: Paint = { top: 0x2a9a5a, bottom: 0x1a6a8a, tip: 0xe8c030, tipFrom: 0.75, jitter: 0.1 };
    const RED: Paint = { top: 0xc83a2a, bottom: 0xe88a30, tip: 0x30c0a0, tipFrom: 0.7 };
    // a ruff of long feathers fanned behind the head
    this.ruff = this.J(this.head, 0, 0.05, -0.05);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, L = 0.4 + (k % 2) * 0.12;
      this.put(this.ruff, tube([[0, 0, 0], [Math.sin(a) * L * 0.5, Math.cos(a) * L * 0.5, -0.12], [Math.sin(a) * L, Math.cos(a) * L, -0.3]], [0.03, 0.045, 0.006], k % 3 === 0 ? RED : GREEN, { squash: [1, 0.2], sides: 5 }));
    }
    // feather tufts down the length of the body
    this.segs.forEach((g, i) => {
      if (i < 2 || i > 10) return;
      for (const sd of [-1, 1]) { const t = this.put(g, tube([[0, 0, 0], [sd * 0.12, 0.08, -0.1], [sd * 0.2, 0.04, -0.28]], [0.025, 0.035, 0.005], GREEN, { squash: [1, 0.2], sides: 4 }), sd * 0.12, 0.1, -0.2); t.rotation.z = sd * 0.2; }
    });
    // two great feathered wings behind the neck
    for (const sd of [-1, 1]) {
      const w = this.wing(this.segs[1], sd, 2.4, GREEN, 0xe8c030);
      w.sh.position.set(sd * 0.18, 0.12, -0.2);
      this.wings.push(w);
    }
    this.finish(1.8);
  }

  protected override pose(s: AnimState) {
    super.pose(s);
    const t = this.t, fly = s.airborne ? 1 : 0;
    const f = Math.sin(t * (fly ? 1.5 : 0.4) * Math.PI * 2);
    this.wings.forEach((w, i) => {
      const sd = i ? 1 : -1;
      if (fly) { w.sh.rotation.set(0.1, 0, sd * (f * 0.8 + 0.1)); w.el.rotation.set(0, 0, sd * Math.max(0, -f) * 0.5); }
      else { w.sh.rotation.set(0.3, sd * 0.7, sd * (0.5 + f * 0.05)); w.el.rotation.set(0, sd * 1.4, sd * 0.2); }
    });
    if (fly) this.segs.forEach((g, i) => { if (i > 0) g.rotation.x = 0.04 * Math.sin(t * 2 - i * 0.5); });
    this.ruff.rotation.z = Math.sin(t * 0.8) * 0.1;
    this.ruff.scale.setScalar(s.attack >= 0 || s.cast >= 0 ? 1.25 : 1);
  }
}
