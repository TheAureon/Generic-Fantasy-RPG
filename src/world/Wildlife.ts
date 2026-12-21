import * as THREE from 'three';
import type { Game } from '../game/Game';
import { POIS, WATER_LEVEL } from '../data/world';
import { dampAngle } from '../core/math';

/**
 * Ambient life that is only there to make the world feel inhabited: flocks of
 * birds wheeling overhead, butterflies over the meadows, fireflies at night and
 * rabbits that bolt when you come close. None of it can be fought; it all lives
 * in a bubble around the player and is quietly moved when it drifts too far.
 */

const rand = (a: number, b: number) => a + Math.random() * (b - a);

const flat = (color: number, side: THREE.Side = THREE.DoubleSide) => new THREE.MeshLambertMaterial({ color, side, flatShading: true });

// ------------------------------------------------------------------ birds
interface Bird { root: THREE.Group; wl: THREE.Object3D; wr: THREE.Object3D; off: THREE.Vector3; phase: number; speed: number }
interface Flock { birds: Bird[]; centre: THREE.Vector3; r: number; ang: number; spd: number; alt: number; dir: number }

function makeBird(color: number): Bird {
  const root = new THREE.Group();
  const m = flat(color);
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 4), m);
  body.rotation.x = Math.PI / 2;
  root.add(body);
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 0.55, 0, -0.05], 3));
  wingGeo.computeVertexNormals();
  const wl = new THREE.Mesh(wingGeo, m), wr = new THREE.Mesh(wingGeo, m);
  wr.scale.x = -1;
  root.add(wl, wr);
  return { root, wl, wr, off: new THREE.Vector3(), phase: Math.random() * 6, speed: rand(9, 12) };
}

// ------------------------------------------------------------- butterflies
interface Fly { root: THREE.Group; wl: THREE.Object3D; wr: THREE.Object3D; target: THREE.Vector3; vel: THREE.Vector3; phase: number }

function makeButterfly(color: number): Fly {
  const root = new THREE.Group();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.06, 0, 0, -0.06, 0.13, 0, 0.09, 0, 0, -0.06, 0.11, 0, -0.08, 0.13, 0, 0.09], 3));
  geo.computeVertexNormals();
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const wl = new THREE.Mesh(geo, m), wr = new THREE.Mesh(geo, m);
  wr.scale.x = -1;
  root.add(wl, wr);
  return { root, wl, wr, target: new THREE.Vector3(), vel: new THREE.Vector3(), phase: Math.random() * 6 };
}

// ------------------------------------------------------------------ rabbits
interface Rabbit { root: THREE.Group; pos: THREE.Vector3; yaw: number; target: THREE.Vector3 | null; hop: number; idle: number; flee: number }

function makeRabbit(): THREE.Group {
  const g = new THREE.Group();
  const fur = flat(Math.random() < 0.5 ? 0x8a7058 : 0x9a9088, THREE.FrontSide);
  const belly = flat(0xd8d0c0, THREE.FrontSide);
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), fur);
  body.scale.set(0.85, 0.8, 1.25); body.position.set(0, 0.16, 0);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), fur);
  head.position.set(0, 0.27, 0.17);
  const ear = new THREE.BoxGeometry(0.035, 0.16, 0.06);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(ear, fur); e.position.set(s * 0.04, 0.4, 0.14); e.rotation.set(-0.3, 0, s * 0.15); g.add(e); }
  const tail = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), belly);
  tail.position.set(0, 0.18, -0.2);
  g.add(body, head, tail);
  g.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
  return g;
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export class Wildlife {
  group = new THREE.Group();
  private flocks: Flock[] = [];
  private flies: Fly[] = [];
  private rabbits: Rabbit[] = [];
  private fireflies: THREE.Points;
  private ffBase: Float32Array;
  private ffPhase: Float32Array;
  private ffMat: THREE.PointsMaterial;
  private t = 0;

  constructor(private g: Game) {
    // birds: a few flocks, dark against the sky
    for (let f = 0; f < 6; f++) {
      const n = 4 + Math.floor(Math.random() * 6);
      const color = f % 3 === 0 ? 0x1e1c1c : 0x3a3430;
      const birds: Bird[] = [];
      for (let i = 0; i < n; i++) {
        const b = makeBird(color);
        b.off.set(rand(-5, 5), rand(-1.5, 1.5), rand(-5, 5));
        this.group.add(b.root);
        birds.push(b);
      }
      this.flocks.push({ birds, centre: new THREE.Vector3(), r: rand(25, 60), ang: rand(0, 6.28), spd: rand(0.12, 0.25), alt: rand(22, 45), dir: Math.random() < 0.5 ? 1 : -1 });
    }
    // butterflies
    const cols = [0xf8f0e0, 0xf4d040, 0xe88030, 0x80a8f0, 0xd070c0, 0xf8f8f8];
    for (let i = 0; i < 26; i++) {
      const b = makeButterfly(cols[i % cols.length]);
      b.root.visible = false;
      this.group.add(b.root);
      this.flies.push(b);
    }
    // rabbits
    for (let i = 0; i < 9; i++) {
      const root = makeRabbit();
      root.visible = false;
      this.group.add(root);
      this.rabbits.push({ root, pos: new THREE.Vector3(1e6, 0, 1e6), yaw: 0, target: null, hop: 0, idle: 0, flee: 0 });
    }
    // fireflies
    const N = 140;
    this.ffBase = new Float32Array(N * 3);
    this.ffPhase = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3));
    for (let i = 0; i < N; i++) { this.ffBase[i * 3] = 1e6; this.ffPhase[i] = Math.random() * 20; }
    this.ffMat = new THREE.PointsMaterial({ size: 0.32, map: dotTexture(), color: 0xd8ff80, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    this.fireflies = new THREE.Points(geo, this.ffMat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
  }

  /** somewhere natural near the player for a critter, or null */
  private spot(cx: number, cz: number, r0: number, r1: number, meadowOnly = false): THREE.Vector3 | null {
    const T = this.g.terrain;
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2, r = rand(r0, r1);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const h = T.heightAt(x, z);
      if (h < WATER_LEVEL + 0.5 || T.slopeAt(x, z) > 0.25) continue;
      const b = T.biomeAt(x, z);
      if (b.snow > 0.4 || (meadowOnly && b.meadow < 0.4)) continue;
      if (POIS.some((p) => p.kind === 'village' && Math.hypot(p.x - x, p.z - z) < p.flatten * 0.9)) continue;
      if (this.g.structures.blocked(x, z)) continue;
      return new THREE.Vector3(x, h, z);
    }
    return null;
  }

  update(dt: number, p: THREE.Vector3, indoor: boolean) {
    const g = this.g;
    this.group.visible = !indoor;
    if (indoor) return;
    this.t += dt;
    const h = g.hours;
    const night = h < 5.5 || h > 20.5;
    const dusk = h > 19 && h < 21;
    const rain = g.weather.intensity > 0.4;
    const T = g.terrain;

    // ---- birds: wheel overhead by day, gone at night
    for (const f of this.flocks) {
      const vis = !night && !rain;
      for (const b of f.birds) b.root.visible = vis;
      if (!vis) continue;
      if (f.centre.distanceTo(p) > 220 || f.centre.lengthSq() === 0) {
        f.centre.set(p.x + rand(-120, 120), 0, p.z + rand(-120, 120));
      }
      // drift the centre slowly so flocks travel across the land
      f.centre.x += Math.cos(f.ang * 0.13) * dt * 1.5;
      f.centre.z += Math.sin(f.ang * 0.11) * dt * 1.5;
      f.ang += f.spd * dt * f.dir;
      const ground = Math.max(T.heightAt(f.centre.x, f.centre.z), WATER_LEVEL);
      const cx = f.centre.x + Math.cos(f.ang) * f.r, cz = f.centre.z + Math.sin(f.ang) * f.r;
      const heading = Math.atan2(-Math.sin(f.ang) * f.dir, Math.cos(f.ang) * f.dir);
      for (const b of f.birds) {
        b.phase += dt * (b.speed + Math.sin(this.t * 0.7 + b.off.x) * 2);
        const glide = Math.sin(this.t * 0.4 + b.off.z) > 0.3;
        const flap = glide ? 0.12 : Math.sin(b.phase) * 0.75;
        b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
        b.root.position.set(cx + b.off.x + Math.sin(this.t * 0.9 + b.off.z) * 1.5, ground + f.alt + b.off.y + Math.sin(this.t * 0.6 + b.off.x) * 0.8, cz + b.off.z);
        b.root.rotation.set(0, heading, f.dir * 0.25);
      }
    }

    // ---- butterflies: daytime meadows
    const flyVis = !night && !dusk && !rain && h > 7;
    for (const b of this.flies) {
      if (!flyVis) { b.root.visible = false; continue; }
      const far = !b.root.visible || b.root.position.distanceTo(p) > 45;
      if (far) {
        const s = this.spot(p.x, p.z, 8, 35, true);
        if (!s) { b.root.visible = false; continue; }
        b.root.position.set(s.x, s.y + rand(0.4, 1.2), s.z);
        b.target.copy(b.root.position);
        b.root.visible = true;
      }
      const pos = b.root.position;
      if (pos.distanceTo(b.target) < 0.5 || Math.random() < dt * 0.3) {
        const gh = T.heightAt(pos.x, pos.z);
        b.target.set(pos.x + rand(-4, 4), gh + rand(0.3, 1.4), pos.z + rand(-4, 4));
      }
      const to = b.target.clone().sub(pos);
      b.vel.lerp(to.normalize().multiplyScalar(1.6), Math.min(1, dt * 2));
      b.vel.y += Math.sin(this.t * 9 + b.phase) * dt * 3;
      pos.addScaledVector(b.vel, dt);
      const gh = T.heightAt(pos.x, pos.z);
      if (pos.y < gh + 0.2) pos.y = gh + 0.2;
      b.phase += dt * 22;
      const flap = Math.sin(b.phase) * 1.1;
      b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
      b.root.rotation.y = Math.atan2(b.vel.x, b.vel.z);
    }

    // ---- rabbits: nibble, hop about, bolt from the player
    for (const r of this.rabbits) {
      if (r.pos.distanceTo(p) > 75 || r.pos.x > 1e5) {
        const s = this.spot(p.x, p.z, 30, 65);
        if (!s) { r.root.visible = false; continue; }
        r.pos.copy(s); r.target = null; r.idle = rand(1, 4); r.flee = 0;
        r.root.visible = true;
      }
      const dp = Math.hypot(r.pos.x - p.x, r.pos.z - p.z);
      const scare = g.player.crouch ? 4 : g.player.sprinting ? 14 : 9;
      if (dp < scare && r.flee <= 0) {
        r.flee = 3;
        const a = Math.atan2(r.pos.x - p.x, r.pos.z - p.z) + rand(-0.5, 0.5);
        r.target = new THREE.Vector3(r.pos.x + Math.sin(a) * 18, 0, r.pos.z + Math.cos(a) * 18);
      }
      r.flee -= dt;
      let moving = false;
      if (r.target) {
        const dx = r.target.x - r.pos.x, dz = r.target.z - r.pos.z;
        const l = Math.hypot(dx, dz);
        if (l < 0.4) { r.target = null; r.idle = rand(2, 6); }
        else {
          const sp = r.flee > 0 ? 6.5 : 1.6;
          const nx = r.pos.x + (dx / l) * sp * dt, nz = r.pos.z + (dz / l) * sp * dt;
          if (T.heightAt(nx, nz) < WATER_LEVEL + 0.3 || g.col.pointBlocked(nx, T.heightAt(nx, nz) + 0.3, nz)) r.target = null;
          else { r.pos.x = nx; r.pos.z = nz; moving = true; r.yaw = dampAngle(r.yaw, Math.atan2(dx, dz), 10, dt); }
        }
      } else {
        r.idle -= dt;
        if (r.idle <= 0) {
          const a = Math.random() * 6.28, d = rand(1.5, 5);
          r.target = new THREE.Vector3(r.pos.x + Math.cos(a) * d, 0, r.pos.z + Math.sin(a) * d);
        }
      }
      r.pos.y = T.heightAt(r.pos.x, r.pos.z);
      r.hop = moving ? r.hop + dt * (r.flee > 0 ? 14 : 9) : 0;
      const lift = moving ? Math.abs(Math.sin(r.hop)) * (r.flee > 0 ? 0.35 : 0.18) : 0;
      r.root.position.set(r.pos.x, r.pos.y + lift, r.pos.z);
      r.root.rotation.set(moving ? -Math.cos(r.hop) * 0.25 : Math.sin(this.t * 3 + r.pos.x) * 0.04, r.yaw, 0);
    }

    // ---- fireflies: warm summer nights near the ground
    const ffOn = (night || dusk) && !rain;
    const op = this.ffMat.opacity;
    this.ffMat.opacity = Math.max(0, Math.min(1, op + (ffOn ? dt : -dt) * 0.5));
    this.fireflies.visible = this.ffMat.opacity > 0.01;
    if (this.fireflies.visible) {
      const pos = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute;
      const n = this.ffPhase.length;
      for (let i = 0; i < n; i++) {
        let bx = this.ffBase[i * 3], bz = this.ffBase[i * 3 + 2];
        if (Math.hypot(bx - p.x, bz - p.z) > 38) {
          const a = Math.random() * 6.28, r = rand(3, 36);
          bx = p.x + Math.cos(a) * r; bz = p.z + Math.sin(a) * r;
          const gh = T.heightAt(bx, bz);
          const bio = T.biomeAt(bx, bz);
          this.ffBase[i * 3] = bx; this.ffBase[i * 3 + 1] = gh < WATER_LEVEL + 0.3 || bio.snow > 0.4 ? -1000 : gh + rand(0.4, 2.2); this.ffBase[i * 3 + 2] = bz;
        }
        const ph = this.ffPhase[i] + this.t;
        pos.setXYZ(i, bx + Math.sin(ph * 0.5) * 0.8, this.ffBase[i * 3 + 1] + Math.sin(ph * 0.7) * 0.4, bz + Math.cos(ph * 0.43) * 0.8);
      }
      pos.needsUpdate = true;
      // a slow shared pulse
      this.ffMat.size = 0.26 + Math.sin(this.t * 2.3) * 0.08;
    }
  }
}
