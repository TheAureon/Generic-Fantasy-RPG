// Dev tool: shows every model in src/assets/models in a grid with its measured size.
// Open http://localhost:5173/tools/viewer.html?models=a,b,c (files in src/assets/models)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const params = new URLSearchParams(location.search);
const names = (params.get('models') ?? '').split(',').filter(Boolean);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8899aa);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 2));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(3, 5, 4);
scene.add(sun);
const cols = Math.ceil(Math.sqrt(names.length));
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 500);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const sizes: Record<string, number[]> = {};
const labels: { el: HTMLDivElement; p: THREE.Vector3 }[] = [];
await Promise.all(names.map(async (n, i) => {
  const g = await loader.loadAsync(`/src/assets/models/${n}.glb`);
  const box = new THREE.Box3().setFromObject(g.scene);
  const s = box.getSize(new THREE.Vector3());
  sizes[n] = [s.x, s.y, s.z].map((v) => +v.toFixed(2));
  const k = 1.6 / Math.max(s.x, s.y, s.z);
  g.scene.scale.setScalar(k);
  const x = (i % cols) * 2.2, z = Math.floor(i / cols) * 2.4;
  g.scene.position.set(x - (box.min.x + s.x / 2) * k, -box.min.y * k, z - (box.min.z + s.z / 2) * k);
  scene.add(g.scene);
  const el = document.createElement('div');
  el.textContent = `${n} ${sizes[n].join('×')}${g.animations.length ? ' ⚑' + g.animations.length : ''}`;
  document.getElementById('l')!.appendChild(el);
  labels.push({ el, p: new THREE.Vector3(x, -0.1, z + 0.9) });
}));
const rows = Math.ceil(names.length / cols);
const cx = ((cols - 1) * 2.2) / 2, cz = ((rows - 1) * 2.4) / 2;
cam.position.set(cx, Math.max(cols, rows) * 2.1, cz + Math.max(cols, rows) * 2.1);
cam.lookAt(cx, 0, cz);
renderer.render(scene, cam);
for (const l of labels) {
  const v = l.p.clone().project(cam);
  l.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
  l.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
}
(window as unknown as { sizes: unknown }).sizes = sizes;
document.title = 'ready';
