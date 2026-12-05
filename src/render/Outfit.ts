import * as THREE from 'three';
import { GLBCharacter, assetsReady, hasModel, type RigSpec } from './Assets';
import { Humanoid, type CharModel, type HumanoidLook } from './Characters';
import { buildItemMesh } from './ItemMeshes';
import { item, baseOf } from '../data/items';
import { RIGS } from '../data/rigs';
import { mesh, sphereGeo } from './Materials';
import { buildArmor, buildHelmetModel, type Joints } from './Armor';

/** Equipment + appearance API shared by procedural and model-based humanoids. */
export interface Outfit extends CharModel {
  setWeapon(id: string | null): void;
  setShield(id: string | null): void;
  setHelmet(id: string | null): void;
  setArmor(id: string | null): void;
  castGlowColor(c: number): void;
}

/** Material-name groups used to recolour each model. */
const PALETTE: Record<string, { skin: string[]; hair: string[]; cloth: string[]; pants: string[] }> = {
  adventurer: { skin: ['Skin'], hair: ['Hair', 'Eyebrows'], cloth: ['Green', 'LightGreen'], pants: ['Brown', 'Brown2'] },
  hooded_adventurer: { skin: ['Skin'], hair: ['White'], cloth: ['LightBrown', 'Brown'], pants: ['DarkBrown', 'Brown2'] },
  monarch: { skin: ['Skin'], hair: ['Hair_White'], cloth: ['Blue'], pants: ['DarkBrown'] },
  worker: { skin: ['Skin'], hair: ['Hair'], cloth: ['Shirt'], pants: ['Pants'] },
};

export class GLBHumanoid extends GLBCharacter implements Outfit {
  private glow: THREE.Mesh;
  private glowMat: THREE.MeshLambertMaterial;
  private baseCloth = new Map<string, number>();
  private model: string;
  private bind = new Map<THREE.Object3D, THREE.Matrix4>();
  private armorParts: THREE.Object3D[] = [];
  private joints: Joints;

  constructor(spec: RigSpec, scale = 1) {
    super(spec, scale);
    this.model = spec.model;
    this.glowMat = new THREE.MeshLambertMaterial({ color: 0xff8040, emissive: 0xff6020, transparent: true, opacity: 0.85, depthWrite: false });
    this.glow = mesh(sphereGeo(0.09, 1), this.glowMat, 0, 0.08, 0, false);
    this.glow.visible = false;
    this.leftHand.add(this.glow);
    const pal = PALETTE[this.model];
    if (pal) for (const n of [...pal.cloth]) this.baseCloth.set(n, this.colorOf(n));
    // snapshot the idle pose so armour can be laid out in character space
    this.inner.updateMatrixWorld(true);
    this.inner.traverse((o) => { if ((o as THREE.Bone).isBone) this.bind.set(o, o.matrixWorld.clone()); });
    const zero = new THREE.Vector3();
    this.joints = {
      pos: (n) => { const b = this.bone(n); return b ? new THREE.Vector3().setFromMatrixPosition(this.bind.get(b)!) : zero.clone(); },
      attach: (n, obj, pos, quat) => {
        const b = this.bone(n);
        if (!b) return;
        const want = new THREE.Matrix4().compose(pos, quat ?? new THREE.Quaternion(), obj.scale.clone());
        const local = this.bind.get(b)!.clone().invert().multiply(want);
        local.decompose(obj.position, obj.quaternion, obj.scale);
        b.add(obj);
      },
    };
  }

  private colorOf(name: string) {
    let c = 0xffffff;
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshLambertMaterial | THREE.MeshLambertMaterial[] | undefined;
      const list = Array.isArray(m) ? m : m ? [m] : [];
      for (const x of list) if (x.name === name) c = x.color.getHex();
    });
    return c;
  }

  setLook(look: { skin?: number; hair?: number; cloth?: number; pants?: number }) {
    const pal = PALETTE[this.model];
    if (!pal) return;
    if (look.skin !== undefined) pal.skin.forEach((n) => this.setTint(n, look.skin!));
    if (look.hair !== undefined) pal.hair.forEach((n) => this.setTint(n, look.hair!));
    if (look.cloth !== undefined) {
      const c = new THREE.Color(look.cloth);
      pal.cloth.forEach((n, i) => { const v = c.clone().multiplyScalar(i ? 1.25 : 1).getHex(); this.setTint(n, v); this.baseCloth.set(n, v); });
    }
    if (look.pants !== undefined) pal.pants.forEach((n) => this.setTint(n, look.pants!));
  }

  setWeapon(id: string | null) {
    this.rightHand.clear();
    if (!id) return;
    const def = item(id);
    const m = buildItemMesh(def);
    if (def.weapon?.kind === 'bow') { m.rotation.set(1.57, 0, 1.57); m.position.set(0, 0.05, 0); }
    else { m.rotation.set(0, 0, 1.4); m.position.set(0, 0.07, 0); }
    this.rightHand.add(m);
  }

  setShield(id: string | null) {
    this.leftHand.children.filter((c) => c !== this.glow).forEach((c) => this.leftHand.remove(c));
    if (!id) return;
    const m = buildItemMesh(item(id));
    m.position.set(0, -0.05, 0);
    m.scale.setScalar(0.9);
    this.leftHand.add(m);
  }

  private helmet: THREE.Object3D | null = null;
  setHelmet(id: string | null) {
    this.helmet?.removeFromParent();
    this.helmet = null;
    if (!id) return;
    const h = buildHelmetModel(item(id));
    if (id !== 'silverleaf_helm' && id !== 'leather_hood') h.scale.setScalar(1.12);
    const head = this.joints.pos('Head');
    this.joints.attach('Head', h, head.add(new THREE.Vector3(0, -0.02, 0.0)));
    this.helmet = h;
  }

  setArmor(id: string | null) {
    const pal = PALETTE[this.model];
    for (const p of this.armorParts) p.removeFromParent();
    const def = id ? item(id) : null;
    this.armorParts = buildArmor(def, this.joints);
    if (!pal) return;
    // undercloth: plate wearers get a padded gambeson colour, others keep their own
    const plate = !!def?.armor?.heavy || baseOf(def) === 'steel_armor' || baseOf(def) === 'silverleaf_armor';
    for (const n of pal.cloth) {
      const base = this.baseCloth.get(n) ?? 0xffffff;
      this.setTint(n, plate ? (n === pal.cloth[0] ? 0x4a3a2c : 0x5a4836) : baseOf(def) === 'mage_robe' ? def!.color : baseOf(def) === 'leather_armor' ? new THREE.Color(base).multiplyScalar(0.8).getHex() : base);
    }
  }

  castGlowColor(c: number) {
    this.glowMat.color.setHex(c);
    this.glowMat.emissive.setHex(c);
  }

  override update(s: Parameters<GLBCharacter['update']>[0], dt: number) {
    this.glow.visible = s.cast >= 0;
    if (this.glow.visible) this.glow.scale.setScalar(1 + Math.sin(performance.now() * 0.02) * 0.2 + s.cast);
    super.update(s, dt);
  }
}

/** Build the player's body from creator choices. */
export function makePlayerBody(look: { skin: number; hair: number; hairStyle: number; beard: boolean; cloth: number; body?: 'm' | 'f' },
  race: { scale: number; width: number; ears?: boolean; tusks?: boolean }): Outfit {
  const o = makeHumanoid(look.body === 'f' ? 'player_f' : 'player_m', {
    skin: look.skin, hair: look.hair, hairStyle: look.hairStyle, beard: look.beard, cloth: look.cloth,
    pants: 0x4a3a2a, scale: race.scale, width: race.width, ears: race.ears, tusks: race.tusks,
  });
  if (o instanceof GLBHumanoid) {
    o.setLook({ skin: look.skin, hair: look.hair, cloth: look.cloth });
    if (race.width !== 1) o.root.scale.x = o.root.scale.z = 0.85 + race.width * 0.15;
  }
  return o;
}

/** Build a humanoid from a rig name if models are loaded, else procedurally. */
export function makeHumanoid(rig: string | undefined, look: HumanoidLook, scale = 1): Outfit {
  const spec = rig ? RIGS[rig] : undefined;
  if (spec && assetsReady() && hasModel(spec.model)) {
    const g = new GLBHumanoid(spec, scale * (look.scale ?? 1));
    return g;
  }
  return new Humanoid(look);
}

