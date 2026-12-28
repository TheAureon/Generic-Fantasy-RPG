import * as THREE from 'three';
import { roundTexture } from '../world/Sky';

class ParticlePool {
  points: THREE.Points;
  pos: Float32Array;
  col: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  grav: Float32Array;
  drag: Float32Array;
  private next = 0;
  constructor(public n: number, size: number, additive: boolean) {
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, map: roundTexture(), alphaTest: 0.02,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, c: THREE.Color, life: number, grav: number, drag: number) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt: number) {
    const p = this.pos, v = this.vel;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { p[i * 3 + 1] = -9999; continue; }
      const d = Math.exp(-this.drag[i] * dt);
      v[i * 3] *= d; v[i * 3 + 1] = v[i * 3 + 1] * d - this.grav[i] * dt; v[i * 3 + 2] *= d;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      // fade colour toward black for additive
      const f = Math.min(1, this.life[i] / this.maxLife[i] * 2);
      this.col[i * 3] *= 0.98 + 0.02 * f; this.col[i * 3 + 1] *= 0.98 + 0.02 * f; this.col[i * 3 + 2] *= 0.98 + 0.02 * f;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

export interface FloatText {
  pos: THREE.Vector3;
  text: string;
  color: string;
  life: number;
  big: boolean;
  /** extra CSS class: 'crit', 'xp', 'gold' */
  cls: string;
  age: number;
  vx: number;
  vy: number;
}

export class Effects {
  sparks = new ParticlePool(2500, 0.14, true);
  puffs = new ParticlePool(1200, 0.5, false);
  glows = new ParticlePool(1500, 0.35, true);
  texts: FloatText[] = [];
  private c = new THREE.Color();
  private arcs: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; life: number; s0: number }[] = [];
  private arcGeo: THREE.BufferGeometry | null = null;
  private flashes: { s: THREE.Sprite; mat: THREE.SpriteMaterial; t: number; life: number; size: number }[] = [];

  constructor(private scene: THREE.Scene) {
    scene.add(this.sparks.points, this.puffs.points, this.glows.points);
  }

  burst(p: THREE.Vector3, n: number, color: number, speed: number, life = 0.6, grav = 9, pool: 'sparks' | 'puffs' | 'glows' = 'sparks', spread = 1) {
    const P = this[pool];
    this.c.setHex(color);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const s = speed * (0.4 + Math.random() * 0.6);
      P.spawn(p.x + (Math.random() - 0.5) * 0.2 * spread, p.y + (Math.random() - 0.5) * 0.2 * spread, p.z + (Math.random() - 0.5) * 0.2 * spread,
        Math.cos(th) * r * s, Math.abs(u) * s * 0.8 + speed * 0.3, Math.sin(th) * r * s, this.c, life * (0.6 + Math.random() * 0.6), grav, 1.5);
    }
  }

  blood(p: THREE.Vector3, n = 10, color = 0xa01010) { this.burst(p, n, color, 3, 0.5, 12, 'puffs'); }
  hitSparks(p: THREE.Vector3) { this.burst(p, 14, 0xffd080, 6, 0.35, 10); }
  fire(p: THREE.Vector3, n = 30) { this.burst(p, n, 0xff6020, 5, 0.6, -2, 'glows', 2); this.burst(p, 10, 0x333333, 2, 1.2, -1.5, 'puffs'); }
  frost(p: THREE.Vector3, n = 24) { this.burst(p, n, 0x9ad8ff, 5, 0.6, 4, 'glows', 2); }
  shock(p: THREE.Vector3, n = 16) { this.burst(p, n, 0xc0a0ff, 7, 0.3, 0, 'glows'); }
  heal(p: THREE.Vector3) {
    this.c.setHex(0xfff080);
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 0.4;
      this.glows.spawn(p.x + Math.cos(a) * r, p.y + Math.random() * 1.6, p.z + Math.sin(a) * r, 0, 1.2 + Math.random(), 0, this.c, 1.2, 0, 0.5);
    }
  }
  ring(p: THREE.Vector3, color: number, n = 40, r = 1) {
    this.c.setHex(color);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.glows.spawn(p.x + Math.cos(a) * r * 0.3, p.y + 0.2, p.z + Math.sin(a) * r * 0.3, Math.cos(a) * 4 * r, 0.6, Math.sin(a) * 4 * r, this.c, 0.9, 0, 2);
    }
  }
  trail(p: THREE.Vector3, color: number) {
    this.c.setHex(color);
    this.glows.spawn(p.x + (Math.random() - 0.5) * 0.2, p.y + (Math.random() - 0.5) * 0.2, p.z + (Math.random() - 0.5) * 0.2, 0, 0.3, 0, this.c, 0.35, 0, 1);
  }
  /**
   * A crescent of light along a weapon's swing. `roll` tilts the arc: 0 is a flat sweep,
   * ±0.8 a diagonal slash, ±1.45 an overhead chop. `dir` is +1/-1 for the sweep direction.
   */
  slash(origin: THREE.Vector3, yaw: number, roll: number, reach: number, color: number, dir = 1, life = 0.2) {
    if (!this.arcGeo) this.arcGeo = makeArcGeo();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
    const m = new THREE.Mesh(this.arcGeo, mat);
    m.position.copy(origin);
    m.rotation.order = 'YZX';
    m.rotation.set(0, yaw, roll);
    m.scale.set(reach * dir, reach, reach);
    m.renderOrder = 5;
    this.scene.add(m);
    this.arcs.push({ m, mat, t: 0, life, s0: reach });
  }

  /** A bright four-point star that pops and fades: the glint of a blade about to strike. */
  flash(p: THREE.Vector3, color: number, size: number, life = 0.35) {
    if (!starTex) starTex = makeStarTexture();
    const mat = new THREE.SpriteMaterial({ map: starTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const s = new THREE.Sprite(mat);
    s.position.copy(p);
    s.scale.setScalar(0.01);
    s.renderOrder = 6;
    this.scene.add(s);
    this.flashes.push({ s, mat, t: 0, life, size });
  }

  dust(p: THREE.Vector3, color = 0xb0a080) { this.burst(p, 6, color, 1.2, 0.6, 0.5, 'puffs'); }
  splash(p: THREE.Vector3) { this.burst(p, 16, 0xc0e0ff, 4, 0.6, 12, 'puffs'); }

  text(pos: THREE.Vector3, text: string, color = '#ffffff', big = false, cls = '') {
    // numbers pop out with a little sideways arc so rapid hits don't stack on top of each other
    const side = cls === 'xp' || cls === 'gold' ? 0 : (Math.random() - 0.5) * 1.6;
    this.texts.push({ pos: pos.clone(), text, color, life: cls === 'xp' || cls === 'gold' ? 1.5 : big ? 1.25 : 1.0, big, cls, age: 0, vx: side, vy: cls === 'xp' || cls === 'gold' ? 0.9 : big ? 3.2 : 2.6 });
  }

  update(dt: number) {
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i];
      a.t += dt / a.life;
      if (a.t >= 1) { this.scene.remove(a.m); a.mat.dispose(); this.arcs.splice(i, 1); continue; }
      const k = 1 + a.t * 0.18;
      a.m.scale.set(Math.sign(a.m.scale.x) * a.s0 * k, a.s0 * k, a.s0 * k);
      a.mat.opacity = 0.85 * (1 - a.t) * (1 - a.t);
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t += dt / f.life;
      if (f.t >= 1) { this.scene.remove(f.s); f.mat.dispose(); this.flashes.splice(i, 1); continue; }
      const k = f.t < 0.25 ? f.t / 0.25 : 1 - (f.t - 0.25) / 0.75;
      f.s.scale.setScalar(f.size * (0.4 + 0.6 * k));
      f.mat.rotation = f.t * 1.2;
      f.mat.opacity = k;
    }
    this.sparks.update(dt);
    this.puffs.update(dt);
    this.glows.update(dt);
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.age += dt;
      t.pos.y += t.vy * dt;
      t.pos.x += t.vx * dt;
      t.vy = Math.max(0.3, t.vy - dt * 7);
      t.vx *= Math.exp(-dt * 3);
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }
}

/** A half-ring in the XZ plane in front of the origin (+z), thick in the middle and tapering at both ends. */
function makeArcGeo() {
  const seg = 24, pos: number[] = [], col: number[] = [], idx: number[] = [];
  const a0 = -1.25, a1 = 1.25;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, a = a0 + (a1 - a0) * u;
    const taper = Math.sin(u * Math.PI);
    const w = 0.05 + 0.3 * taper * (0.4 + 0.6 * u); // the leading edge is fattest
    const ri = 1 - w, ro = 1.02;
    const s = Math.sin(a), c = Math.cos(a);
    pos.push(s * ri, 0, c * ri, s * ro, 0, c * ro);
    const b = taper * (0.35 + 0.65 * u);
    col.push(b * 0.5, b * 0.5, b * 0.5, b, b, b);
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  // a second, upright band along the outer edge so the swing still reads when seen edge-on
  const base = pos.length / 3;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, a = a0 + (a1 - a0) * u;
    const taper = Math.sin(u * Math.PI);
    const h = (0.03 + 0.12 * taper * (0.4 + 0.6 * u));
    const s = Math.sin(a) * 0.99, c = Math.cos(a) * 0.99;
    pos.push(s, -h, c, s, h, c);
    const b = taper * (0.35 + 0.65 * u) * 0.8;
    col.push(b, b, b, b, b, b);
    if (i < seg) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

let starTex: THREE.Texture | null = null;
function makeStarTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,255,255,0.6)'); g.addColorStop(0.4, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  // four thin rays
  x.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[128, 5], [5, 128]]) {
    const r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = r; x.fillRect(64 - w / 2, 64 - h / 2, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
