import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AnimState, CharModel } from './Characters';
import { clamp } from '../core/math';

/**
 * Third-party CC0 models (Quaternius, Kenney) shipped in src/assets/models.
 * See src/assets/models/NOTICE-third-party.txt.
 */
export const MODEL_NAMES = [
  // characters & creatures
  'adventurer', 'hooded_adventurer', 'monarch', 'worker', 'skeleton', 'skeleton_grunt', 'orc_brute', 'yeti',
  'wolf', 'deer', 'stag', 'fox', 'ghost', 'zombie', 'wyvern', 'goblin', 'demon', 'imp', 'demon_blue', 'rogue', 'dragon',
  'horse', 'horse_white', 'rat', 'spider', 'snake',
  // nature
  'tree_oak', 'tree_pine', 'tree_pine_tall', 'tree_dark', 'tree_fat', 'tree_autumn', 'bush', 'bush_large',
  'rock_large', 'rock_small', 'rock_tall', 'stump', 'log', 'flower_red', 'mushroom_red', 'crystal', 'crystal_rock', 'pumpkin',
  // props & items
  'barrel', 'barrels', 'chest', 'crate', 'tent', 'campfire', 'column', 'column_broken', 'obelisk', 'sword', 'axe', 'greatsword',
  'apple', 'cheese', 'carrot', 'gem_pink', 'coin',
] as const;
export type ModelName = (typeof MODEL_NAMES)[number];

/** Model URLs resolved by Vite (hashed files, or inlined data URIs in the single-file build). */
const MODEL_URLS = import.meta.glob('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const urlFor = (n: string) => MODEL_URLS[`../assets/models/${n}.glb`];

const store = new Map<string, GLTF>();
let ready = false;

export function assetsReady() { return ready; }
export function hasModel(n: string) { return store.has(n); }

export async function loadAssets(onProgress?: (done: number, total: number) => void): Promise<boolean> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  const results = await Promise.allSettled(MODEL_NAMES.map(async (n) => {
    const url = urlFor(n);
    if (!url) throw new Error(`missing model ${n}`);
    const g = await loader.loadAsync(url);
    store.set(n, g);
    onProgress?.(++done, MODEL_NAMES.length);
  }));
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed) console.warn(`${failed} models failed to load; procedural fallbacks will be used.`);
  ready = store.size > 0;
  return ready;
}

// --------------------------------------------------------------- materials
/**
 * The Kenney nature/prop kits use a bright pastel palette; remap their named
 * materials to the Emberlands palette so they sit naturally in the world.
 */
const PALETTE: Record<string, number> = {
  leafsGreen: 0x587a40, leafsDark: 0x3a5a3a, leafsFall: 0xa87838, grass: 0x56703c,
  woodBark: 0x6a4428, woodBarkDark: 0x4a3020, woodBirch: 0xe6e2d6, woodInner: 0xc8a070, dirt: 0x86847e,
  colorRed: 0x8e3a30, rockTrack: 0x6e7076, rock: 0x8a8a88, crystal: 0x9ab8d8,
  metalRed: 0x8a3a2a, metal: 0x9a9aa0, metalDark: 0x5a5a62, wood: 0x8a6a48,
  stone: 0x9c9a94, stoneDark: 0x6c6a68,
};
/** Convert any glTF material to the game's lit, flat-shaded Lambert look. */
function toLambert(m: THREE.Material, tint?: number): THREE.MeshLambertMaterial {
  const src = m as THREE.MeshStandardMaterial;
  const out = new THREE.MeshLambertMaterial({
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: src.map ?? null,
    vertexColors: !!src.vertexColors,
    flatShading: true,
    transparent: src.transparent,
    opacity: src.opacity,
    side: src.side,
    alphaTest: src.alphaTest,
  });
  out.name = m.name;
  if (src.emissive && src.emissive.getHex() !== 0) { out.emissive = src.emissive.clone(); out.emissiveIntensity = src.emissiveIntensity ?? 1; }
  if (tint !== undefined) out.color.setHex(tint);
  else if (PALETTE[m.name] !== undefined && !src.map) out.color.setHex(PALETTE[m.name]);
  return out;
}

// ------------------------------------------------------------ static models
const geoCache = new Map<string, THREE.BufferGeometry>();

/**
 * Bake a static model into one non-indexed geometry with vertex colours
 * (material colour × texture average) so it can be merged or instanced.
 * Scaled so its height equals `height`, with its base at y = 0 and centred on x/z.
 */
export function staticGeometry(name: ModelName, height: number, colorOverride?: Record<string, number>): THREE.BufferGeometry | null {
  const key = `${name}|${height}|${JSON.stringify(colorOverride ?? {})}`;
  const cached = geoCache.get(key);
  if (cached) return cached;
  const g = store.get(name);
  if (!g) return null;
  g.scene.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  g.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    let geo = mesh.geometry.clone();
    // dequantize + bake transform
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && k !== 'uv') geo.deleteAttribute(k);
    if (geo.index) geo = geo.toNonIndexed();
    const pos = geo.getAttribute('position');
    const fpos = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { fpos[i * 3] = pos.getX(i); fpos[i * 3 + 1] = pos.getY(i); fpos[i * 3 + 2] = pos.getZ(i); }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    ng.applyMatrix4(mesh.matrixWorld);
    // per-vertex colour from groups/materials
    const col = new Float32Array(pos.count * 3);
    const colorOf = (mi: number) => {
      const m = mats[mi] as THREE.MeshStandardMaterial;
      const c = new THREE.Color(colorOverride?.[m.name] ?? PALETTE[m.name] ?? (m.color ? m.color.getHex() : 0xffffff));
      if (colorOverride?.[m.name] === undefined && PALETTE[m.name] === undefined && m.map?.image) c.multiply(averageTextureColor(m.map));
      return c;
    };
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
    for (const gr of groups) {
      const c = colorOf(gr.materialIndex ?? 0);
      for (let i = gr.start; i < Math.min(pos.count, gr.start + gr.count); i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    }
    // vertex colours already on the model multiply in
    const vc = geo.getAttribute('color');
    if (vc) for (let i = 0; i < pos.count; i++) { col[i * 3] *= vc.getX(i); col[i * 3 + 1] *= vc.getY(i); col[i * 3 + 2] *= vc.getZ(i); }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(ng);
  });
  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false)!;
  merged.computeBoundingBox();
  const bb = merged.boundingBox!;
  const s = height / Math.max(1e-6, bb.max.y - bb.min.y);
  merged.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  merged.scale(s, s, s);
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  geoCache.set(key, merged);
  return merged;
}

const texAvg = new Map<THREE.Texture, THREE.Color>();
function averageTextureColor(t: THREE.Texture): THREE.Color {
  const c = texAvg.get(t);
  if (c) return c;
  const out = new THREE.Color(1, 1, 1);
  try {
    const img = t.image as CanvasImageSource & { width: number; height: number };
    const cv = document.createElement('canvas');
    cv.width = cv.height = 8;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0, 8, 8);
    const d = ctx.getImageData(0, 0, 8, 8).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    out.setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
  } catch { /* keep white */ }
  texAvg.set(t, out);
  return out;
}

/** A lit mesh of a static model (shared geometry, vertex-coloured). */
export function staticMesh(name: ModelName, height: number, colorOverride?: Record<string, number>): THREE.Mesh | null {
  const geo = staticGeometry(name, height, colorOverride);
  if (!geo) return null;
  const m = new THREE.Mesh(geo, vcMaterial());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

let _vc: THREE.MeshLambertMaterial | null = null;
export function vcMaterial() {
  return _vc ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}

// ---------------------------------------------------------- animated models
export interface RigSpec {
  model: ModelName;
  height: number;
  idle: string;
  walk?: string;
  run?: string;
  attack: string[];
  power?: string;
  death: string;
  hit?: string;
  roll?: string;
  cast?: string;
  aim?: string;
  block?: string;
  jump?: string;
  talk?: string;
  /** natural movement speed of walk/run clips (m/s) */
  walkRef?: number;
  runRef?: number;
  rightHand?: string;
  leftHand?: string;
  head?: string;
  tints?: Record<string, number>;
  /** multiply every material colour (e.g. icy wolves) */
  tintAll?: number;
  emissive?: Record<string, number>;
  /** bones to shrink away (e.g. wings off a dragon body), matched by name prefix */
  hideBones?: string[];
  /** raise or lower the model from the ground, as a fraction of its height */
  lift?: number;
  /** resize bones (e.g. smaller heads), by exact bone name */
  boneScale?: Record<string, number | [number, number, number]>;
  /** borrow animation clips from another model with the same bone names */
  clipsFrom?: ModelName;
  /** hide the model's own hand-held props (the game attaches its own weapons) */
  hideProps?: boolean;
  /** how a weapon sits in this rig's hand: [rx, ry, rz] */
  weaponRot?: [number, number, number];
}

/** Animated glTF character driven by the game's AnimState. Faces +Z. */
export class GLBCharacter implements CharModel {
  root = new THREE.Group();
  inner: THREE.Object3D;
  height: number;
  mixer: THREE.AnimationMixer;
  rightHand = new THREE.Group();
  leftHand = new THREE.Group();
  headSlot = new THREE.Group();
  private clips = new Map<string, THREE.AnimationClip>();
  private actions = new Map<string, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private mats: THREE.MeshLambertMaterial[] = [];
  private baseEmissive: THREE.Color[] = [];
  protected bones = new Map<string, THREE.Bone>();
  private hidden: THREE.Bone[] = [];
  private scaled: [THREE.Bone, THREE.Vector3][] = [];
  private applyBoneScale() { for (const [b, v] of this.scaled) b.scale.copy(v); }
  bone(name: string) { return this.bones.get(name) ?? this.bones.get(name.replace(/[[\].:/]/g, "")); }

  constructor(public spec: RigSpec, scale = 1) {
    const g = store.get(spec.model)!;
    this.inner = SkeletonUtils.clone(g.scene);
    for (const c of [...g.animations, ...(spec.clipsFrom ? store.get(spec.clipsFrom)?.animations ?? [] : [])]) {
      const short = c.name.split('|').filter(Boolean).pop()!;
      if (!this.clips.has(short)) this.clips.set(short, c);
    }
    if (spec.hideProps) {
      const drop: THREE.Object3D[] = [];
      this.inner.traverse((o) => { if ((o as THREE.Mesh).isMesh && /^handslot/.test(o.parent?.name ?? '')) drop.push(o); });
      drop.forEach((o) => o.removeFromParent());
    }
    // materials: per-instance lambert copies with tints
    const matMap = new Map<THREE.Material, THREE.MeshLambertMaterial>();
    this.inner.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone);
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const conv = (m: THREE.Material) => {
        let lm = matMap.get(m);
        if (!lm) {
          lm = toLambert(m, spec.tints?.[m.name]);
          if (spec.tintAll !== undefined) lm.color.multiply(new THREE.Color(spec.tintAll));
          const em = spec.emissive?.[m.name];
          if (em !== undefined) { lm.emissive = new THREE.Color(em); lm.emissiveIntensity = 1.5; }
          matMap.set(m, lm);
          this.mats.push(lm);
          this.baseEmissive.push(lm.emissive.clone());
        }
        return lm;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(conv) : conv(mesh.material);
    });
    this.mixer = new THREE.AnimationMixer(this.inner);
    // pose with idle and measure to normalise height
    this.play(spec.idle, 0);
    this.mixer.update(0);
    if (spec.boneScale) for (const [n, v] of Object.entries(spec.boneScale)) { const b = this.bones.get(n); if (b) this.scaled.push([b, Array.isArray(v) ? new THREE.Vector3(...v) : new THREE.Vector3(v, v, v)]); }
    this.applyBoneScale();
    this.inner.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.inner, true);
    const h = Math.max(1e-4, box.max.y - box.min.y);
    const k = (spec.height / h) * scale;
    this.inner.scale.multiplyScalar(k);
    this.inner.position.y = -box.min.y * k + (spec.lift ?? 0) * spec.height * scale;
    this.root.add(this.inner);
    if (spec.hideBones) for (const [n, b] of this.bones) if (spec.hideBones.some((p) => n.startsWith(p))) this.hidden.push(b);
    this.height = spec.height * scale;
    this.inner.updateMatrixWorld(true);
    // Animated meshes used to skip view culling (their real shape moves with the
    // animation), so every character within 180-200 m was drawn every frame, even
    // behind the camera, and again into the sun's shadow map. Give each one a
    // generous sphere instead: centred on the body and as wide as the character is
    // tall, so swings, dodges and lying dead always stay inside it.
    const sphere = new THREE.Sphere(new THREE.Vector3(0, this.height / 2, 0), this.height * 1.1);
    const inv = new THREE.Matrix4();
    this.inner.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if ((o as THREE.Mesh).isMesh) o.frustumCulled = true; // rigid parts: their own bounds are exact
      if (!sk.isSkinnedMesh) return;
      inv.copy(sk.matrixWorld).invert();
      sk.boundingSphere = sphere.clone().applyMatrix4(inv);
      sk.frustumCulled = true;
    });
    this.attach(this.rightHand, spec.rightHand ?? 'Wrist.R');
    this.attach(this.leftHand, spec.leftHand ?? 'Wrist.L');
    this.attach(this.headSlot, spec.head ?? 'Head');
  }

  private attach(slot: THREE.Group, bone: string) {
    const b = this.bones.get(bone) ?? this.bones.get(bone.replace(/[[\].:/]/g, ''));
    if (!b) return;
    b.add(slot);
    // cancel the bone's world scale so attachments are in metres
    const ws = new THREE.Vector3();
    b.getWorldScale(ws);
    const rs = this.root.scale.x || 1;
    slot.scale.setScalar(rs / ws.x);
  }

  hasClip(n?: string) { return !!n && this.clips.has(n); }

  private action(name: string) {
    let a = this.actions.get(name);
    if (!a) {
      const clip = this.clips.get(name);
      if (!clip) return null;
      a = this.mixer.clipAction(clip);
      this.actions.set(name, a);
    }
    return a;
  }

  /** Cross-fade to a looping clip. */
  private play(name: string | undefined, fade = 0.18, timeScale = 1, once = false) {
    if (!name) return null;
    const a = this.action(name);
    if (!a) return null;
    a.timeScale = timeScale;
    if (this.current === a) return a;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.play();
    if (this.current && fade > 0) this.current.crossFadeTo(a, fade, false);
    else if (this.current) this.current.stop();
    this.current = a;
    return a;
  }

  /** Play a clip driven by an external progress 0..1. */
  private scrub(name: string | undefined, p: number, fade = 0.1) {
    const a = this.play(name, fade, 0, true);
    if (!a) return;
    a.time = clamp(p, 0, 0.999) * a.getClip().duration;
  }

  setFlash(v: number) {
    this.mats.forEach((m, i) => { m.emissive.copy(this.baseEmissive[i]).add(_red.setRGB(v * 0.8, 0, 0)); });
  }

  setTint(matName: string, color: number) {
    for (const m of this.mats) if (m.name === matName) m.color.setHex(color);
  }

  matNames() { return [...new Set(this.mats.map((m) => m.name))]; }

  update(s: AnimState, dt: number) {
    const sp = this.spec;
    if (s.dead >= 0 && sp.death === sp.idle) {
      // no death clip: freeze and roll onto its side
      this.inner.rotation.z = -Math.min(1, s.dead * 1.5) * Math.PI / 2;
      this.mixer.timeScale = 0;
    } else if (s.dead < 0 && this.inner.rotation.z !== 0) { this.inner.rotation.z = 0; this.mixer.timeScale = 1; }
    if (s.dead >= 0 && sp.death === sp.idle) { /* handled above */ }
    else if (s.dead >= 0) this.scrub(sp.death, Math.min(1, s.dead * 1.15), 0.12);
    else if (s.roll >= 0 && sp.roll) this.scrub(sp.roll, s.roll, 0.06);
    else if (s.attack >= 0) {
      const clip = s.attackKind === 2 && sp.power ? sp.power : sp.attack[s.attackKind % sp.attack.length];
      this.scrub(clip, s.attack, 0.08);
    } else if (s.stagger > 0.05 && sp.hit) this.play(sp.hit, 0.08, 1.4, true);
    else if (s.cast >= 0 && sp.cast) this.scrub(sp.cast, Math.min(1, s.cast * 0.8 + 0.1), 0.08);
    else if (s.bow >= 0 && sp.aim) this.play(sp.aim, 0.12);
    else if (s.block && sp.block) this.play(sp.block, 0.12);
    else if (s.swim && sp.walk) this.play(sp.walk, 0.2, 0.7);
    else if (s.airborne && sp.jump && s.speed > 0.5) this.play(sp.jump, 0.15, 1, true);
    else if (s.speed > (sp.run ? 3.2 : 99) && sp.run) this.play(sp.run, 0.2, clamp(s.speed / (sp.runRef ?? 5.5), 0.7, 1.6));
    else if (s.speed > 0.35 && sp.walk) this.play(sp.walk, 0.2, clamp(s.speed / (sp.walkRef ?? 1.6), 0.6, 1.8));
    else if (s.talk && sp.talk) this.play(sp.talk, 0.25);
    else this.play(sp.idle, 0.25);
    // crouching: simple squash of the whole body
    this.inner.scale.y = this.inner.scale.x * (s.crouch ? 0.82 : 1);
    this.mixer.update(dt);
    this.applyBoneScale();
    for (const b of this.hidden) b.scale.setScalar(0.001);
  }
}

const _red = new THREE.Color();

/** Static model clone (shared materials converted to lambert). */
export function propObject(name: ModelName, height: number): THREE.Object3D | null {
  const g = store.get(name);
  if (!g) return null;
  const o = g.scene.clone(true);
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    m.material = Array.isArray(m.material) ? m.material.map((x) => toLambert(x)) : toLambert(m.material);
  });
  const box = new THREE.Box3().setFromObject(o);
  const k = height / Math.max(1e-4, box.max.y - box.min.y);
  const wrap = new THREE.Group();
  o.scale.multiplyScalar(k);
  o.position.set(-(box.min.x + box.max.x) / 2 * k, -box.min.y * k, -(box.min.z + box.max.z) / 2 * k);
  wrap.add(o);
  return wrap;
}
