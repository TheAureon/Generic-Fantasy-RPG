/**
 * Inventory icons: each item's own 3D model, rendered once into a small transparent
 * picture and cached as a data URL so menus can show it in an <img>.
 */
import * as THREE from 'three';
import { item, type ItemDef } from '../data/items';
import { buildItemMesh, buildHelmet } from './ItemMeshes';

const SIZE = 96;
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
const cache = new Map<string, string>();

function setup() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3028, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 3, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd8a0, 1.2);
  rim.position.set(-3, 1, -2);
  scene.add(rim);
  camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
}

/** A data URL of the item's icon, or '' if WebGL is unavailable. */
export function itemIcon(id: string): string {
  const d = item(id);
  const key = iconKey(d);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  try {
    if (!renderer) setup();
    url = render(d);
  } catch { url = ''; }
  cache.set(key, url);
  return url;
}

function iconKey(d: ItemDef) {
  return `${d.base ?? d.id}|${d.color}|${d.accent ?? ''}|${d.weapon?.fire ? 1 : 0}`;
}

function render(d: ItemDef): string {
  const obj = d.armor?.slot === 'head' ? buildHelmet(d) : d.armor ? bodyArmor(d) : buildItemMesh(d);
  const pivot = new THREE.Group();
  pivot.add(obj);
  // long items lie on the diagonal, like a classic inventory icon
  const pre = new THREE.Box3().setFromObject(obj);
  const sz = pre.getSize(new THREE.Vector3());
  if (sz.y > Math.max(sz.x, sz.z) * 1.6) pivot.rotation.set(0.25, 0.5, -Math.PI / 4);
  else pivot.rotation.set(0.45, -0.6, 0);
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(pivot);
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getBoundingSphere(new THREE.Sphere()).radius || 0.2;
  pivot.position.sub(c);
  scene.add(pivot);
  const dist = r / Math.sin((camera.fov * Math.PI) / 360) * 0.92;
  camera.position.set(0, 0, dist);
  camera.near = dist / 20; camera.far = dist * 4;
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  renderer!.setClearColor(0x000000, 0);
  renderer!.clear();
  renderer!.render(scene, camera);
  scene.remove(pivot);
  return renderer!.domElement.toDataURL('image/png');
}

/** A small cuirass or tunic: chest, flared skirt, belt and shoulder guards. */
function bodyArmor(d: ItemDef) {
  const g = new THREE.Group();
  const heavy = !!d.armor?.heavy;
  const m = new THREE.MeshLambertMaterial({ color: d.color, flatShading: true });
  const a = new THREE.MeshLambertMaterial({ color: d.accent ?? 0x5a3a20, flatShading: true });
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.22, 0.42, 8), m);
  chest.scale.z = 0.62; chest.position.y = 0.3; g.add(chest);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.26, 8, 1, true), heavy ? m : a);
  skirt.scale.z = 0.66; skirt.position.y = -0.03; (skirt.material as THREE.Material).side = THREE.DoubleSide; g.add(skirt);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.05, 8), a);
  belt.scale.z = 0.64; belt.position.y = 0.1; g.add(belt);
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(heavy ? 0.13 : 0.1, 7, 5, 0, Math.PI * 2, 0, Math.PI / 2), heavy ? a : m);
    sh.position.set(sx * 0.27, 0.46, 0); sh.scale.set(1, 0.75, 0.9); g.add(sh);
  }
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 5, 10), a);
  neck.rotation.x = Math.PI / 2; neck.position.y = 0.52; g.add(neck);
  return g;
}
