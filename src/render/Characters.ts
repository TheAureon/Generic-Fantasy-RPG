import * as THREE from 'three';
import { boxGeo, coneGeo, mesh, sphereGeo, uniqueMat, mat } from './Materials';
import { buildHelmet, buildItemMesh } from './ItemMeshes';
import { item, type ItemDef, baseOf } from '../data/items';
import { clamp, lerp } from '../core/math';

export interface AnimState {
  speed: number; // horizontal speed m/s
  attack: number; // -1 = none, else progress 0..1
  attackKind: number; // 0 slash, 1 sweep, 2 power/overhead, 3 thrust
  block: boolean;
  cast: number; // -1 none else 0..1
  bow: number; // -1 none, else draw 0..1
  crouch: boolean;
  dead: number; // -1 alive else 0..1
  airborne: boolean;
  roll: number; // -1 none else 0..1
  swim: boolean;
  stagger: number; // 0..1
  talk: boolean;
  sit: boolean;
}

export function defaultAnim(): AnimState {
  return {
    speed: 0, attack: -1, attackKind: 0, block: false, cast: -1, bow: -1, crouch: false,
    dead: -1, airborne: false, roll: -1, swim: false, stagger: 0, talk: false, sit: false,
  };
}

export interface CharModel {
  root: THREE.Group;
  height: number;
  update(s: AnimState, dt: number): void;
  setFlash(v: number): void;
}

export interface HumanoidLook {
  skin: number;
  hair: number;
  hairStyle: number; // 0 bald 1 short 2 long 3 ponytail 4 mohawk
  beard: boolean;
  cloth: number;
  pants: number;
  boots?: number;
  scale: number;
  width: number;
  ears?: boolean;
  tusks?: boolean;
  /** limb thickness multiplier (skeletons) */
  thin?: number;
  /** arm length multiplier (trolls) */
  armLen?: number;
  hunch?: number;
  eyeGlow?: number;
  skeleton?: boolean;
}

interface Limb {
  joint: THREE.Group;
  mid: THREE.Group;
  end: THREE.Group;
}

/** Low-poly jointed humanoid with procedural animation. Faces +Z. */
export class Humanoid implements CharModel {
  root = new THREE.Group();
  body = new THREE.Group(); // pivot for roll / death
  hips = new THREE.Group();
  torso = new THREE.Group();
  head = new THREE.Group();
  armL!: Limb;
  armR!: Limb;
  legL!: Limb;
  legR!: Limb;
  rightHand = new THREE.Group();
  leftHand = new THREE.Group();
  shieldMount = new THREE.Group();
  headSlot = new THREE.Group();
  hairGroup = new THREE.Group();
  chestMesh!: THREE.Mesh;
  armorGroup = new THREE.Group();
  height: number;
  private mats: THREE.MeshLambertMaterial[] = [];
  private skinM: THREE.MeshLambertMaterial;
  private clothM: THREE.MeshLambertMaterial;
  private pantsM: THREE.MeshLambertMaterial;
  private bootM: THREE.MeshLambertMaterial;
  private hairM: THREE.MeshLambertMaterial;
  private phase = Math.random() * 10;
  private weaponDef: ItemDef | null = null;
  private bowString: THREE.Object3D | null = null;
  private castGlow: THREE.Mesh;
  private blend = { block: 0, cast: 0, bow: 0, crouch: 0, swim: 0, air: 0, sit: 0 };

  constructor(public look: HumanoidLook) {
    const t = look.thin ?? 1;
    const al = look.armLen ?? 1;
    this.skinM = this.m(look.skin);
    this.clothM = this.m(look.cloth);
    this.pantsM = this.m(look.pants);
    this.bootM = this.m(look.boots ?? 0x3a2818);
    this.hairM = this.m(look.hair);

    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = 0.92;
    this.hips.add(this.part(boxGeo(0.36 * look.width, 0.18, 0.22), look.skeleton ? this.skinM : this.pantsM, 0, 0, 0));

    this.hips.add(this.torso);
    this.torso.position.y = 0.08;
    const chestGeo = look.skeleton ? boxGeo(0.3 * look.width, 0.5, 0.16) : boxGeo(0.42 * look.width, 0.5, 0.24);
    this.chestMesh = this.part(chestGeo, look.skeleton ? this.skinM : this.clothM, 0, 0.28, 0);
    this.torso.add(this.chestMesh);
    if (look.skeleton) {
      for (let i = 0; i < 3; i++) this.torso.add(this.part(boxGeo(0.36 * look.width, 0.04, 0.2), this.skinM, 0, 0.18 + i * 0.12, 0));
    } else {
      this.torso.add(this.part(boxGeo(0.44 * look.width, 0.06, 0.26), this.m(0x3a2410), 0, 0.05, 0));
    }
    this.torso.add(this.armorGroup);

    // head
    this.torso.add(this.head);
    this.head.position.y = 0.58;
    this.head.add(this.part(boxGeo(0.08 * t + 0.04, 0.08, 0.08), this.skinM, 0, 0.0, 0));
    this.head.add(this.part(boxGeo(0.24, 0.26, 0.24), this.skinM, 0, 0.15, 0));
    const eyeM = look.eyeGlow !== undefined ? mat(look.eyeGlow, { emissive: look.eyeGlow }) : mat(look.skeleton ? 0x101010 : 0x202020);
    const eyeSize = look.skeleton ? 0.06 : 0.035;
    this.head.add(mesh(boxGeo(eyeSize, eyeSize, 0.02), eyeM, -0.055, 0.17, 0.12, false));
    this.head.add(mesh(boxGeo(eyeSize, eyeSize, 0.02), eyeM, 0.055, 0.17, 0.12, false));
    if (!look.skeleton) this.head.add(this.part(boxGeo(0.04, 0.06, 0.04), this.skinM, 0, 0.12, 0.13));
    else this.head.add(this.part(boxGeo(0.16, 0.04, 0.04), this.m(0x302820), 0, 0.06, 0.11));
    if (look.ears) {
      for (const s of [-1, 1]) {
        const ear = this.part(coneGeo(0.03, 0.14, 4), this.skinM, s * 0.13, 0.2, -0.01);
        ear.rotation.z = -s * 1.1;
        this.head.add(ear);
      }
    }
    if (look.tusks) {
      for (const s of [-1, 1]) this.head.add(mesh(coneGeo(0.015, 0.06, 4), mat(0xf0f0e0), s * 0.06, 0.07, 0.12, false));
    }
    this.head.add(this.hairGroup);
    this.buildHair();
    this.head.add(this.headSlot);

    // arms
    const armY = 0.48;
    this.armL = this.limb(0.27 * look.width, armY, 0.3 * al, 0.28 * al, 0.12 * t, this.clothM, this.skinM, true);
    this.armR = this.limb(-0.27 * look.width, armY, 0.3 * al, 0.28 * al, 0.12 * t, this.clothM, this.skinM, true);
    this.torso.add(this.armL.joint, this.armR.joint);
    this.armR.end.add(this.rightHand);
    this.armL.end.add(this.leftHand);
    this.rightHand.rotation.x = Math.PI / 2;
    this.leftHand.rotation.x = Math.PI / 2;
    this.armL.mid.add(this.shieldMount);
    this.shieldMount.position.set(0.09, -0.14, 0);

    // legs
    this.legL = this.limb(0.11 * look.width, 0, 0.45, 0.43, 0.16 * t, this.pantsM, this.pantsM, false);
    this.legR = this.limb(-0.11 * look.width, 0, 0.45, 0.43, 0.16 * t, this.pantsM, this.pantsM, false);
    this.hips.add(this.legL.joint, this.legR.joint);
    for (const leg of [this.legL, this.legR]) {
      leg.end.add(this.part(boxGeo(0.15 * t + 0.02, 0.09, 0.27), look.skeleton ? this.skinM : this.bootM, 0, -0.01, 0.05));
    }

    // cast glow
    const glowMat = new THREE.MeshLambertMaterial({ color: 0xff8040, emissive: 0xff6020, transparent: true, opacity: 0.8, depthWrite: false });
    this.castGlow = mesh(sphereGeo(0.1, 1), glowMat, 0, 0, 0, false);
    this.castGlow.visible = false;
    this.armL.end.add(this.castGlow);

    if (look.hunch) this.torso.rotation.x = look.hunch;
    this.root.scale.setScalar(look.scale);
    this.height = 1.85 * look.scale;
  }

  private m(color: number) {
    const m = uniqueMat(color);
    this.mats.push(m);
    return m;
  }

  private part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
    return mesh(geo, m, x, y, z);
  }

  private limb(x: number, y: number, l1: number, l2: number, th: number, m1: THREE.Material, m2: THREE.Material, arm: boolean): Limb {
    const joint = new THREE.Group();
    joint.position.set(x, y, 0);
    joint.add(this.part(boxGeo(th, l1, th), m1, 0, -l1 / 2, 0));
    const mid = new THREE.Group();
    mid.position.y = -l1;
    joint.add(mid);
    mid.add(this.part(boxGeo(th * 0.9, l2, th * 0.9), arm ? m2 : m1, 0, -l2 / 2, 0));
    const end = new THREE.Group();
    end.position.y = -l2;
    mid.add(end);
    if (arm) end.add(this.part(boxGeo(0.09, 0.1, 0.1), this.skinM, 0, -0.02, 0));
    return { joint, mid, end };
  }

  buildHair() {
    this.hairGroup.clear();
    const s = this.look.hairStyle;
    const hm = this.hairM;
    if (this.look.skeleton) return;
    if (s >= 1) this.hairGroup.add(this.part(boxGeo(0.26, 0.07, 0.26), hm, 0, 0.3, -0.005));
    if (s === 1) this.hairGroup.add(this.part(boxGeo(0.26, 0.14, 0.05), hm, 0, 0.22, -0.12));
    if (s === 2) {
      this.hairGroup.add(this.part(boxGeo(0.27, 0.34, 0.07), hm, 0, 0.12, -0.13));
      for (const x of [-1, 1]) this.hairGroup.add(this.part(boxGeo(0.04, 0.2, 0.18), hm, x * 0.13, 0.18, -0.04));
    }
    if (s === 3) {
      this.hairGroup.add(this.part(boxGeo(0.26, 0.14, 0.05), hm, 0, 0.22, -0.12));
      const tail = this.part(boxGeo(0.07, 0.24, 0.07), hm, 0, 0.1, -0.17);
      tail.rotation.x = 0.3;
      this.hairGroup.add(tail);
    }
    if (s === 4) {
      this.hairGroup.clear();
      this.hairGroup.add(this.part(boxGeo(0.06, 0.12, 0.26), hm, 0, 0.33, 0));
    }
    if (this.look.beard) {
      this.hairGroup.add(this.part(boxGeo(0.22, 0.1, 0.06), hm, 0, 0.05, 0.11));
      this.hairGroup.add(this.part(boxGeo(0.14, 0.08, 0.05), hm, 0, -0.02, 0.1));
    }
  }

  setLook(look: Partial<HumanoidLook>) {
    Object.assign(this.look, look);
    this.skinM.color.setHex(this.look.skin);
    this.hairM.color.setHex(this.look.hair);
    this.clothM.color.setHex(this.look.cloth);
    this.pantsM.color.setHex(this.look.pants);
    this.buildHair();
  }

  setWeapon(id: string | null) {
    this.rightHand.clear();
    this.leftHand.children.filter((c) => c !== this.castGlow).forEach((c) => this.leftHand.remove(c));
    this.weaponDef = id ? item(id) : null;
    this.bowString = null;
    if (!this.weaponDef) return;
    const m = buildItemMesh(this.weaponDef);
    if (this.weaponDef.weapon?.kind === 'bow') {
      this.leftHand.add(m);
      this.bowString = m.getObjectByName('string') ?? null;
    } else {
      this.rightHand.add(m);
    }
  }

  setShield(id: string | null) {
    this.shieldMount.clear();
    if (id) this.shieldMount.add(buildItemMesh(item(id)));
  }

  setHelmet(id: string | null) {
    this.headSlot.clear();
    this.hairGroup.visible = true;
    if (id) {
      const h = buildHelmet(item(id));
      this.headSlot.add(h);
      if (id !== 'silverleaf_helm') {
        // keep beard but hide top hair
        this.hairGroup.children.forEach((c, i) => { c.visible = this.look.beard && i >= this.hairGroup.children.length - 2; });
      }
    } else {
      this.hairGroup.children.forEach((c) => (c.visible = true));
    }
  }

  setArmor(id: string | null) {
    this.armorGroup.clear();
    const def = id ? item(id) : null;
    const col = def ? def.color : this.look.cloth;
    this.clothM.color.setHex(col);
    if (def && def.armor && def.armor.rating >= 10) {
      const acc = def.accent ?? col;
      const am = mat(col);
      for (const s of [-1, 1]) {
        const p = mesh(boxGeo(0.18, 0.1, 0.2), am, s * 0.27 * this.look.width, 0.5, 0);
        this.armorGroup.add(p);
      }
      this.armorGroup.add(mesh(boxGeo(0.44 * this.look.width, 0.18, 0.26), mat(acc), 0, 0.15, 0));
      if (def.armor.heavy) this.armorGroup.add(mesh(boxGeo(0.3, 0.2, 0.05), am, 0, 0.32, 0.13));
    }
    if (def && baseOf(def) === 'mage_robe') {
      this.armorGroup.add(mesh(boxGeo(0.46 * this.look.width, 0.5, 0.28), mat(col), 0, -0.2, 0));
      this.armorGroup.add(mesh(boxGeo(0.05, 0.5, 0.01), mat(def.accent ?? 0xd0b050), 0, 0.28, 0.125));
    }
  }

  setFlash(v: number) {
    for (const m of this.mats) m.emissive.setRGB(v * 0.8, 0, 0);
  }

  castGlowColor(c: number) {
    const m = this.castGlow.material as THREE.MeshLambertMaterial;
    m.color.setHex(c);
    m.emissive.setHex(c);
  }

  update(s: AnimState, dt: number) {
    const b = this.blend;
    const k = 1 - Math.exp(-12 * dt);
    b.block += ((s.block ? 1 : 0) - b.block) * k;
    b.cast += ((s.cast >= 0 ? 1 : 0) - b.cast) * k;
    b.bow += ((s.bow >= 0 ? 1 : 0) - b.bow) * k;
    b.crouch += ((s.crouch ? 1 : 0) - b.crouch) * k;
    b.swim += ((s.swim ? 1 : 0) - b.swim) * k;
    b.air += ((s.airborne && !s.swim ? 1 : 0) - b.air) * k;
    b.sit += ((s.sit ? 1 : 0) - b.sit) * k;

    const spd = s.speed;
    this.phase += dt * (spd > 0.1 ? 2.2 + spd * 1.05 : 0);
    const ph = this.phase;
    const amp = clamp(spd / 4, 0, 1) * 0.75 + (spd > 6 ? 0.15 : 0);
    const sw = Math.sin(ph) * amp;
    const idle = Math.sin(performance.now() * 0.002) * 0.02;

    // reset body
    this.body.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    this.hips.position.y = 0.92 + Math.abs(Math.cos(ph)) * amp * 0.06;
    this.hips.rotation.set(0, Math.sin(ph) * amp * 0.12, 0);
    this.torso.rotation.set((this.look.hunch ?? 0) + idle + amp * 0.08, -Math.sin(ph) * amp * 0.15, 0);
    this.head.rotation.set(-idle, 0, 0);

    // legs
    this.legL.joint.rotation.set(sw, 0, 0);
    this.legR.joint.rotation.set(-sw, 0, 0);
    this.legL.mid.rotation.set(Math.max(0, -Math.cos(ph)) * amp * 1.3, 0, 0);
    this.legR.mid.rotation.set(Math.max(0, Math.cos(ph)) * amp * 1.3, 0, 0);

    // arms default swing
    const aSw = sw * 0.8;
    this.armL.joint.rotation.set(-aSw, 0, 0.06);
    this.armR.joint.rotation.set(aSw, 0, -0.06);
    this.armL.mid.rotation.set(-0.25 - amp * 0.3, 0, 0);
    this.armR.mid.rotation.set(-0.25 - amp * 0.3, 0, 0);
    // holding weapon slightly raised
    if (this.weaponDef && this.weaponDef.weapon?.kind !== 'bow') {
      this.armR.joint.rotation.x = aSw * 0.5 - 0.15;
      this.armR.mid.rotation.x = -0.6;
      if (this.weaponDef.weapon?.twoHanded) {
        this.armR.joint.rotation.set(-0.5, 0, -0.4);
        this.armL.joint.rotation.set(-0.6, 0, 0.5);
        this.armR.mid.rotation.set(-0.9, 0, 0);
        this.armL.mid.rotation.set(-0.9, 0, 0);
        this.rightHand.rotation.set(Math.PI / 2 - 0.9, 0, 0);
      } else this.rightHand.rotation.set(Math.PI / 2, 0, 0);
    }

    // crouch
    if (b.crouch > 0.01) {
      const c = b.crouch;
      this.hips.position.y -= 0.32 * c;
      this.legL.joint.rotation.x += -0.9 * c;
      this.legR.joint.rotation.x += -0.9 * c;
      this.legL.mid.rotation.x += 1.5 * c;
      this.legR.mid.rotation.x += 1.5 * c;
      this.torso.rotation.x += 0.45 * c;
      this.head.rotation.x -= 0.35 * c;
    }

    // sitting
    if (b.sit > 0.01) {
      const c = b.sit;
      this.hips.position.y = lerp(this.hips.position.y, 0.5, c);
      this.legL.joint.rotation.x = lerp(this.legL.joint.rotation.x, -1.5, c);
      this.legR.joint.rotation.x = lerp(this.legR.joint.rotation.x, -1.5, c);
      this.legL.mid.rotation.x = lerp(this.legL.mid.rotation.x, 1.5, c);
      this.legR.mid.rotation.x = lerp(this.legR.mid.rotation.x, 1.5, c);
    }

    // airborne tuck
    if (b.air > 0.01) {
      this.legL.joint.rotation.x = lerp(this.legL.joint.rotation.x, -0.6, b.air);
      this.legR.joint.rotation.x = lerp(this.legR.joint.rotation.x, 0.2, b.air);
      this.legL.mid.rotation.x = lerp(this.legL.mid.rotation.x, 0.9, b.air);
      this.legR.mid.rotation.x = lerp(this.legR.mid.rotation.x, 0.5, b.air);
      this.armL.joint.rotation.z = lerp(this.armL.joint.rotation.z, 0.6, b.air);
      this.armR.joint.rotation.z = lerp(this.armR.joint.rotation.z, -0.6, b.air);
    }

    // swimming
    if (b.swim > 0.01) {
      const c = b.swim;
      const st = Math.sin(performance.now() * 0.004);
      this.body.rotation.x = 1.1 * c;
      this.body.position.y = -0.6 * c;
      this.armL.joint.rotation.x = lerp(this.armL.joint.rotation.x, -2.5 + st, c);
      this.armR.joint.rotation.x = lerp(this.armR.joint.rotation.x, -2.5 - st, c);
      this.legL.joint.rotation.x = lerp(this.legL.joint.rotation.x, st * 0.4, c);
      this.legR.joint.rotation.x = lerp(this.legR.joint.rotation.x, -st * 0.4, c);
    }

    // talking gesture
    if (s.talk) {
      const t = performance.now() * 0.003;
      this.armR.joint.rotation.x = -0.5 + Math.sin(t) * 0.2;
      this.armR.mid.rotation.x = -0.9;
      this.head.rotation.y = Math.sin(t * 0.7) * 0.1;
    }

    // block
    if (b.block > 0.01) {
      const c = b.block;
      if (this.shieldMount.children.length) {
        this.armL.joint.rotation.x = lerp(this.armL.joint.rotation.x, -1.45, c);
        this.armL.joint.rotation.z = lerp(this.armL.joint.rotation.z, 0, c);
        this.armL.mid.rotation.x = lerp(this.armL.mid.rotation.x, 0, c);
        this.armL.mid.rotation.z = -1.35 * c;
      } else {
        this.armR.joint.rotation.x = lerp(this.armR.joint.rotation.x, -1.3, c);
        this.armR.mid.rotation.x = lerp(this.armR.mid.rotation.x, 0, c);
        this.armR.mid.rotation.z = 1.2 * c;
        this.armL.joint.rotation.x = lerp(this.armL.joint.rotation.x, -1.1, c);
        this.armL.mid.rotation.z = -1.0 * c;
      }
    } else {
      this.armL.mid.rotation.z = 0;
      this.armR.mid.rotation.z = 0;
    }

    // casting (left hand forward)
    this.castGlow.visible = s.cast >= 0;
    if (b.cast > 0.01) {
      const c = b.cast;
      const push = s.cast >= 0 ? Math.sin(s.cast * Math.PI) * 0.3 : 0;
      this.armL.joint.rotation.x = lerp(this.armL.joint.rotation.x, -1.5 - push, c);
      this.armL.joint.rotation.z = lerp(this.armL.joint.rotation.z, -0.15, c);
      this.armL.mid.rotation.x = lerp(this.armL.mid.rotation.x, -0.1, c);
      this.castGlow.scale.setScalar(0.6 + Math.sin(performance.now() * 0.02) * 0.2 + (s.cast ?? 0));
    }

    // bow
    if (b.bow > 0.01 && this.weaponDef?.weapon?.kind === 'bow') {
      const c = b.bow;
      const d = Math.max(0, s.bow);
      this.armL.joint.rotation.set(lerp(this.armL.joint.rotation.x, -1.55, c), 0, lerp(0, -0.05, c));
      this.armL.mid.rotation.set(0, 0, 0);
      this.armR.joint.rotation.set(lerp(this.armR.joint.rotation.x, -1.5, c), lerp(0, 0.3 * d, c), 0);
      this.armR.mid.rotation.set(lerp(0, -0.6 - 2.0 * d, c), 0, 0);
      this.torso.rotation.y += 0.25 * c;
      if (this.bowString) this.bowString.position.z = -0.16 - 0.3 * d * c;
    } else if (this.bowString) this.bowString.position.z = -0.16;

    // attack
    if (s.attack >= 0) this.applyAttack(s.attack, s.attackKind);

    // stagger
    if (s.stagger > 0) {
      this.torso.rotation.x -= s.stagger * 0.5;
      this.head.rotation.x -= s.stagger * 0.3;
      this.armL.joint.rotation.z += s.stagger * 0.6;
      this.armR.joint.rotation.z -= s.stagger * 0.6;
    }

    // dodge roll
    if (s.roll >= 0) {
      // rotate the body about its centre (y = 0.45) instead of the feet
      const th = s.roll * Math.PI * 2;
      const cy = 0.45;
      this.body.rotation.x = th;
      this.body.position.set(0, cy - cy * Math.cos(th) - 0.3 * Math.sin(s.roll * Math.PI), -cy * Math.sin(th));
      this.legL.joint.rotation.x = -1.6; this.legR.joint.rotation.x = -1.6;
      this.legL.mid.rotation.x = 2.0; this.legR.mid.rotation.x = 2.0;
      this.torso.rotation.x = 0.8;
    }

    // death
    if (s.dead >= 0) {
      const t = clamp(s.dead * 1.4, 0, 1);
      const e = t * t;
      this.body.rotation.x = -Math.PI / 2 * e;
      this.body.position.y = 0.15 * e;
      this.body.position.z = -0.6 * e;
      this.armL.joint.rotation.set(-2.5 * e, 0, 0.6 * e);
      this.armR.joint.rotation.set(-2.2 * e, 0, -0.8 * e);
      this.legL.joint.rotation.set(0.1, 0, 0.15 * e);
      this.legR.joint.rotation.set(-0.1, 0, -0.1 * e);
      this.legL.mid.rotation.set(0.3 * e, 0, 0);
      this.legR.mid.rotation.set(0.1, 0, 0);
      this.castGlow.visible = false;
    }
  }

  private applyAttack(p: number, kind: number) {
    const two = this.weaponDef?.weapon?.twoHanded;
    const wind = p < 0.35 ? p / 0.35 : 1;
    const strike = p < 0.35 ? 0 : p < 0.6 ? (p - 0.35) / 0.25 : 1;
    const rec = p > 0.6 ? (p - 0.6) / 0.4 : 0;
    const ease = (x: number) => x * x * (3 - 2 * x);
    const w = ease(wind) * (1 - ease(rec));
    const st = ease(strike);
    const R = this.armR, L = this.armL;
    if (!this.weaponDef) {
      // punch
      const fwd = Math.sin(clamp(p, 0, 1) * Math.PI);
      R.joint.rotation.set(-1.5 * fwd - 0.2, 0, 0);
      R.mid.rotation.set(-0.3 * (1 - fwd), 0, 0);
      this.torso.rotation.y = -0.4 * fwd;
      return;
    }
    if (kind === 2 || two) {
      // overhead / two-handed chop
      const up = -2.8 * w + 1.6 * st * (1 - ease(rec));
      R.joint.rotation.set(up, 0, -0.2);
      L.joint.rotation.set(up, 0, 0.35);
      R.mid.rotation.set(-0.3, 0, 0);
      L.mid.rotation.set(-0.3, 0, 0);
      this.rightHand.rotation.set(Math.PI / 2 - 0.3, 0, 0);
      this.torso.rotation.x += 0.35 * st * (1 - rec);
      return;
    }
    if (kind === 1) {
      // horizontal sweep right -> left
      const sweep = lerp(0.9, -0.9, st);
      R.joint.rotation.set(-1.45 * Math.max(w, st * (1 - ease(rec))), 0, 0);
      R.mid.rotation.set(-0.15, 0, 0);
      this.torso.rotation.y = sweep * Math.max(w, 1 - ease(rec));
      this.rightHand.rotation.set(Math.PI / 2, 0, -1.2 * Math.max(w, 1 - ease(rec)));
      return;
    }
    if (kind === 3) {
      const fwd = Math.sin(clamp((p - 0.2) / 0.5, 0, 1) * Math.PI);
      R.joint.rotation.set(-1.4, 0, 0);
      R.mid.rotation.set(-1.4 * (1 - fwd), 0, 0);
      this.torso.rotation.y = -0.3 * fwd;
      this.rightHand.rotation.set(Math.PI / 2 - 1.3, 0, 0);
      return;
    }
    // diagonal slash
    const a = lerp(-2.6, -0.4, st);
    R.joint.rotation.set(lerp(-0.2, a, Math.max(w, 1 - ease(rec))), 0, lerp(0, -0.5 + st * 0.9, Math.max(w, 1 - ease(rec))));
    R.mid.rotation.set(-0.3, 0, 0);
    this.torso.rotation.y = lerp(0.4, -0.5, st) * Math.max(w, 1 - ease(rec));
  }
}

// ======================================================================= Wolf
export class Wolf implements CharModel {
  root = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  legs: THREE.Group[] = [];
  tail = new THREE.Group();
  height = 1.0;
  private mats: THREE.MeshLambertMaterial[] = [];
  private phase = Math.random() * 10;

  constructor(color = 0x6a6a6a, scale = 1, belly = 0xaaaaaa) {
    const fur = uniqueMat(color);
    const light = uniqueMat(belly);
    this.mats.push(fur, light);
    this.root.add(this.body);
    this.body.position.y = 0.72;
    this.body.add(mesh(boxGeo(0.42, 0.4, 1.0), fur, 0, 0, 0));
    this.body.add(mesh(boxGeo(0.46, 0.46, 0.4), fur, 0, 0.04, 0.32));
    this.body.add(mesh(boxGeo(0.34, 0.12, 0.8), light, 0, -0.2, 0));
    this.body.add(this.head);
    this.head.position.set(0, 0.2, 0.6);
    this.head.add(mesh(boxGeo(0.32, 0.3, 0.32), fur, 0, 0, 0.05));
    this.head.add(mesh(boxGeo(0.18, 0.15, 0.26), fur, 0, -0.06, 0.3));
    this.head.add(mesh(boxGeo(0.06, 0.05, 0.04), mat(0x101010), 0, -0.02, 0.44, false));
    const eye = mat(0xe0c040, { emissive: 0x605010 });
    this.head.add(mesh(boxGeo(0.04, 0.04, 0.02), eye, -0.08, 0.05, 0.21, false));
    this.head.add(mesh(boxGeo(0.04, 0.04, 0.02), eye, 0.08, 0.05, 0.21, false));
    for (const s of [-1, 1]) this.head.add(mesh(coneGeo(0.06, 0.16, 4), fur, s * 0.1, 0.2, -0.02));
    const pos: [number, number][] = [[-0.15, 0.38], [0.15, 0.38], [-0.15, -0.38], [0.15, -0.38]];
    for (const [x, z] of pos) {
      const leg = new THREE.Group();
      leg.position.set(x, -0.15, z);
      leg.add(mesh(boxGeo(0.12, 0.6, 0.14), fur, 0, -0.28, 0));
      this.body.add(leg);
      this.legs.push(leg);
    }
    this.tail.position.set(0, 0.1, -0.5);
    const t = mesh(boxGeo(0.1, 0.1, 0.5), fur, 0, 0, -0.22);
    this.tail.add(t);
    this.tail.rotation.x = 0.5;
    this.body.add(this.tail);
    this.root.scale.setScalar(scale);
    this.height = 1.0 * scale;
  }

  setFlash(v: number) {
    for (const m of this.mats) m.emissive.setRGB(v * 0.8, 0, 0);
  }

  update(s: AnimState, dt: number) {
    const spd = s.speed;
    this.phase += dt * (spd > 0.1 ? 3 + spd * 1.1 : 0);
    const a = clamp(spd / 5, 0, 1) * 0.7;
    const ph = this.phase;
    this.legs[0].rotation.x = Math.sin(ph) * a;
    this.legs[3].rotation.x = Math.sin(ph) * a;
    this.legs[1].rotation.x = Math.sin(ph + Math.PI) * a;
    this.legs[2].rotation.x = Math.sin(ph + Math.PI) * a;
    this.body.rotation.set(Math.sin(ph * 2) * a * 0.05, 0, 0);
    this.body.position.y = 0.72 + Math.abs(Math.sin(ph)) * a * 0.06;
    this.tail.rotation.y = Math.sin(performance.now() * 0.006) * 0.3;
    this.head.rotation.set(0, 0, 0);
    this.head.position.z = 0.6;
    if (s.attack >= 0) {
      const l = Math.sin(clamp(s.attack, 0, 1) * Math.PI);
      this.head.position.z = 0.6 + l * 0.25;
      this.head.rotation.x = -0.3 * l;
      this.body.rotation.x = -0.25 * l;
      this.body.position.y += l * 0.15;
    }
    if (s.stagger > 0) this.body.rotation.x += s.stagger * 0.3;
    if (s.dead >= 0) {
      const t = clamp(s.dead * 1.5, 0, 1);
      this.body.rotation.z = (Math.PI / 2) * t * t;
      this.body.position.y = lerp(0.72, 0.3, t);
      this.legs.forEach((l) => (l.rotation.x = 0.2));
    }
  }
}

// ===================================================================== Spider
export class Spider implements CharModel {
  root = new THREE.Group();
  body = new THREE.Group();
  legs: { g: THREE.Group; knee: THREE.Group; side: number; idx: number }[] = [];
  height = 0.9;
  private mats: THREE.MeshLambertMaterial[] = [];
  private phase = Math.random() * 10;

  constructor(color = 0x3a3028, scale = 1) {
    const c = uniqueMat(color);
    const c2 = uniqueMat(new THREE.Color(color).multiplyScalar(1.5).getHex());
    this.mats.push(c, c2);
    this.root.add(this.body);
    this.body.position.y = 0.55;
    const ab = mesh(sphereGeo(0.5, 0), c, 0, 0.15, -0.55);
    ab.scale.set(1, 0.8, 1.2);
    this.body.add(ab);
    this.body.add(mesh(sphereGeo(0.3, 0), c2, 0, 0, 0.1));
    const eye = mat(0xff2020, { emissive: 0xa00000 });
    for (const x of [-0.08, 0.08, -0.15, 0.15]) this.body.add(mesh(boxGeo(0.05, 0.05, 0.03), eye, x, 0.08 + Math.abs(x) * 0.3, 0.36, false));
    for (const x of [-1, 1]) {
      const f = mesh(boxGeo(0.05, 0.16, 0.05), c2, x * 0.07, -0.12, 0.38);
      f.rotation.x = 0.4;
      this.body.add(f);
    }
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(side * 0.2, 0, 0.25 - i * 0.18);
        g.rotation.y = side * (Math.PI / 2) + side * (i - 1.5) * -0.35;
        const seg1 = mesh(boxGeo(0.06, 0.06, 0.6), c, 0, 0.15, 0.27);
        seg1.rotation.x = -0.5;
        g.add(seg1);
        const knee = new THREE.Group();
        knee.position.set(0, 0.3, 0.52);
        const seg2 = mesh(boxGeo(0.05, 0.75, 0.05), c, 0, -0.38, 0.12);
        seg2.rotation.x = 0.3;
        knee.add(seg2);
        g.add(knee);
        // spider legs are oriented along local +Z (outward)
        this.body.add(g);
        this.legs.push({ g, knee, side, idx: i });
      }
    }
    this.root.scale.setScalar(scale);
    this.height = 0.9 * scale;
  }

  setFlash(v: number) {
    for (const m of this.mats) m.emissive.setRGB(v * 0.8, 0, 0);
  }

  update(s: AnimState, dt: number) {
    const spd = s.speed;
    this.phase += dt * (spd > 0.1 ? 6 + spd * 2 : 0);
    const a = clamp(spd / 4, 0, 1);
    for (const l of this.legs) {
      const off = (l.idx % 2 === 0 ? 0 : Math.PI) + (l.side > 0 ? Math.PI : 0);
      l.g.rotation.x = Math.max(0, Math.sin(this.phase + off)) * -0.4 * a;
      l.g.rotation.z = Math.sin(this.phase + off) * 0.15 * a;
    }
    this.body.position.y = 0.55 + Math.sin(this.phase * 2) * 0.03 * a;
    this.body.rotation.set(0, 0, 0);
    if (s.attack >= 0) {
      const l = Math.sin(clamp(s.attack, 0, 1) * Math.PI);
      this.body.rotation.x = -0.4 * l;
      this.body.position.y += 0.2 * l;
    }
    if (s.dead >= 0) {
      const t = clamp(s.dead * 1.5, 0, 1);
      this.body.rotation.z = Math.PI * t;
      this.body.position.y = lerp(0.55, 0.4, t);
      for (const l of this.legs) l.knee.rotation.x = -1.2 * t;
    }
  }
}
