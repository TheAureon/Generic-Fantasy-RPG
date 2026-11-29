// Dev tool: shows a rig with attachments at several candidate rotations.
// http://localhost:5173/tools/rig.html?rig=adventurer&anim=Idle_Sword&rots=0,0,0;1.57,0,0
import * as THREE from 'three';
import { loadAssets, GLBCharacter } from '../src/render/Assets';
import { GLBHumanoid } from '../src/render/Outfit';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RIGS } from '../src/data/rigs';
import { buildItemMesh, buildHelmet } from '../src/render/ItemMeshes';
import { item } from '../src/data/items';
import { defaultAnim } from '../src/render/Characters';

const q = new URLSearchParams(location.search);
await loadAssets();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88aa99);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 2));
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(2, 5, 6);
scene.add(sun);
const rots = (q.get('rots') ?? '0,0,0').split(';').map((s) => s.split(',').map(Number));
const rigList = (q.get('rig') ?? 'player_m').split(',');
const anim = defaultAnim();
const mode = q.get('mode') ?? 'idle';
const models: GLBCharacter[] = [];
rots.forEach((r, i) => {
  const armors = (q.get('armor') ?? '').split(',').filter(Boolean);
  const helms = (q.get('helms') ?? '').split(',');
  const c = armors.length ? new GLBHumanoid(RIGS[rigList[i % rigList.length]]) : new GLBCharacter(RIGS[rigList[i % rigList.length]]);
  if (c instanceof GLBHumanoid) { c.setArmor(armors[i % armors.length] === 'none' ? null : armors[i % armors.length]); if (helms[i]) c.setHelmet(helms[i]); }
  const w = buildItemMesh(item(q.get('item') ?? 'iron_sword'));
  w.rotation.set(r[0], r[1], r[2]);
  c.rightHand.add(w);
  if (q.get('shield')) { const s = buildItemMesh(item(q.get('shield')!)); const sr = (q.get('srot') ?? '0,0,0').split(',').map(Number); s.rotation.set(sr[0], sr[1], sr[2]); c.leftHand.add(s); }
  if (q.get('helm')) c.headSlot.add(buildHelmet(item(q.get('helm')!)));
  c.root.position.x = (i - (rots.length - 1) / 2) * 1.25;
  c.root.rotation.y = Number(q.get('yaw') ?? 0.5);
  scene.add(c.root);
  models.push(c);
});
const cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100);
cam.position.set(0, 1.3, Math.max(4, rots.length * 1.4));
cam.lookAt(0, 0.95, 0);
const p = Number(q.get('p') ?? 0.5);
if (mode === 'attack') { anim.attack = p; anim.attackKind = Number(q.get('kind') ?? 0); }
if (mode === 'block') anim.block = true;
if (mode === 'bow') anim.bow = p;
if (mode === 'walk') anim.speed = 1.6;
if (mode === 'run') anim.speed = 6;
if (mode === 'cast') anim.cast = p;
for (let f = 0; f < 30; f++) for (const m of models) m.update(anim, 1 / 30);
renderer.render(scene, cam);
if (q.get('debug')) document.getElementById('l')!.textContent = rots.map((r, i) => `${i}: ${r.join(', ')}`).join('\n') + `\nmats: ${models[0].matNames().join(', ')}`;
const dbg: string[] = [];
const ws = new THREE.Vector3();
models[0].rightHand.getWorldScale(ws); dbg.push('slot world scale ' + ws.toArray().map((v) => v.toFixed(4)).join(','));
const wp = new THREE.Vector3(); models[0].rightHand.getWorldPosition(wp); dbg.push('slot world pos ' + wp.toArray().map((v) => v.toFixed(2)).join(','));
dbg.push('parent ' + models[0].rightHand.parent?.name + ' scale ' + models[0].rightHand.scale.x.toFixed(4) + ' inner ' + models[0].inner.scale.x.toFixed(4));
const m0 = models[1];
m0.inner.updateMatrixWorld(true);
for (const n of ['Chest', 'Neck', 'Shoulder.L', 'Hips', 'UpperLeg.L', 'Head']) {
  const b = (m0 as unknown as { bone(n: string): THREE.Bone }).bone(n);
  if (!b) { dbg.push(n + ' missing'); continue; }
  const s = new THREE.Vector3(), p = new THREE.Vector3(); b.getWorldScale(s); b.getWorldPosition(p);
  dbg.push(`${n}: pos ${p.toArray().map((v) => v.toFixed(2))} scale ${s.toArray().map((v) => v.toFixed(3))} kids ${b.children.length}`);
  for (const k of b.children) { if ((k as THREE.Bone).isBone) continue; const wp = new THREE.Vector3(), ws = new THREE.Vector3(); k.getWorldPosition(wp); k.getWorldScale(ws); dbg.push(`   piece pos ${wp.toArray().map((v) => v.toFixed(2))} scale ${ws.toArray().map((v) => v.toFixed(2))}`); }
}
if (q.get('debug')) document.getElementById('l')!.textContent += '\n' + dbg.join('\n');
document.title = 'ready';
