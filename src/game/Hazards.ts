/**
 * Lobbed bombs: a fizzing bomb arcs from the thrower to a spot on the ground that is
 * marked with a red warning circle the moment it is thrown, then bursts. Roll out of the
 * circle (or perfect-dodge it) to take no damage.
 */
import * as THREE from 'three';
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';

interface Bomb {
  from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; radius: number; damage: number;
  bomb: THREE.Mesh; fuse: THREE.Mesh; ring: THREE.Mesh; ringMat: THREE.MeshBasicMaterial; fill: THREE.Mesh; fillMat: THREE.MeshBasicMaterial;
  owner: Enemy; indoor: boolean;
}

let bombGeo: THREE.BufferGeometry | null = null, fuseGeo: THREE.BufferGeometry | null = null, ringGeo: THREE.BufferGeometry | null = null, discGeo: THREE.BufferGeometry | null = null;
const bombMat = new THREE.MeshLambertMaterial({ color: 0x2a2420 });
const fuseMat = new THREE.MeshBasicMaterial({ color: 0xffb040 });

export type StrikeKind = 'lightning' | 'fire' | 'frost' | 'holy' | 'bone' | 'rock' | 'poison' | 'shadow';
const KIND_COLOR: Record<StrikeKind, number> = { lightning: 0x9ac8ff, fire: 0xff5a18, frost: 0x9ad8ff, holy: 0xffe08a, bone: 0xe8dcc0, rock: 0xb08a60, poison: 0x8ad040, shadow: 0x9a60ff };
const KIND_DMG: Record<StrikeKind, 'fire' | 'frost' | 'shock' | 'poison' | 'melee'> = { lightning: 'shock', fire: 'fire', frost: 'frost', holy: 'fire', bone: 'melee', rock: 'melee', poison: 'poison', shadow: 'frost' };

/** a marked spot on the ground that erupts after a delay */
interface Strike { x: number; y: number; z: number; r: number; t: number; delay: number; damage: number; kind: StrikeKind; owner: Enemy; indoor: boolean;
  ring: THREE.Mesh; fill: THREE.Mesh; ringMat: THREE.MeshBasicMaterial; fillMat: THREE.MeshBasicMaterial }
/** an expanding ring along the ground: jump over it or roll through it */
interface Wave { x: number; y: number; z: number; r: number; speed: number; max: number; damage: number; owner: Enemy; indoor: boolean; hit: boolean; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; color: number }
/** a lingering patch that hurts while you stand in it */
interface Pool { x: number; y: number; z: number; r: number; t: number; life: number; dps: number; kind: StrikeKind; owner: Enemy; indoor: boolean; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; tick: number }
/** a pillar of light/flame left behind by a strike */
interface Pillar { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; life: number }

let pillarGeo: THREE.BufferGeometry | null = null, waveGeo: THREE.BufferGeometry | null = null;

export class Hazards {
  private list: Bomb[] = [];
  private strikes: Strike[] = [];
  private waves: Wave[] = [];
  private pools: Pool[] = [];
  private pillars: Pillar[] = [];

  private geos() {
    if (!bombGeo) {
      bombGeo = new THREE.IcosahedronGeometry(0.2, 1);
      fuseGeo = new THREE.SphereGeometry(0.07, 6, 4);
      ringGeo = new THREE.RingGeometry(0.9, 1, 40);
      discGeo = new THREE.CircleGeometry(1, 40);
    }
    if (!pillarGeo) {
      pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); pillarGeo.translate(0, 0.5, 0);
      waveGeo = new THREE.RingGeometry(0.86, 1, 64);
    }
  }

  private marker(x: number, y: number, z: number, r: number, color: number) {
    this.geos();
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const fillMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo!, ringMat), fill = new THREE.Mesh(discGeo!, fillMat);
    for (const m of [ring, fill]) { m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.09, z); m.scale.setScalar(r); m.renderOrder = 4; this.g.scene.add(m); }
    return { ring, fill, ringMat, fillMat };
  }

  private groundY(x: number, z: number, near: number, indoor: boolean) {
    if (indoor) return near;
    const h = this.g.terrain.heightAt(x, z);
    return Math.abs(h - near) < 6 ? h : near;
  }

  /** Mark a spot that erupts after `delay` seconds. */
  strike(owner: Enemy, x: number, z: number, r: number, delay: number, damage: number, kind: StrikeKind) {
    const y = this.groundY(x, z, owner.pos.y, owner.indoor);
    const m = this.marker(x, y, z, r, KIND_COLOR[kind]);
    this.strikes.push({ x, y, z, r, t: 0, delay, damage, kind, owner, indoor: owner.indoor, ...m });
  }

  /** A ring along the ground expanding from (x, z). Jump over it. */
  shockwave(owner: Enemy, damage: number, speed = 9, max = 16, color = 0xffc080) {
    this.geos();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(waveGeo!, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(owner.pos.x, owner.pos.y + 0.15, owner.pos.z);
    mesh.scale.setScalar(0.5);
    this.g.scene.add(mesh);
    this.waves.push({ x: owner.pos.x, y: owner.pos.y, z: owner.pos.z, r: 0.5, speed, max, damage, owner, indoor: owner.indoor, hit: false, mesh, mat, color });
  }

  /** A lingering patch that hurts every half second. */
  pool(owner: Enemy, x: number, z: number, r: number, life: number, dps: number, kind: StrikeKind) {
    this.geos();
    const y = this.groundY(x, z, owner.pos.y, owner.indoor);
    const mat = new THREE.MeshBasicMaterial({ color: KIND_COLOR[kind], transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(discGeo!, mat);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y + 0.07, z); mesh.scale.setScalar(r); mesh.renderOrder = 3;
    this.g.scene.add(mesh);
    this.pools.push({ x, y, z, r, t: 0, life, dps, kind, owner, indoor: owner.indoor, mesh, mat, tick: 0.3 });
  }

  private pillar(x: number, y: number, z: number, r: number, h: number, color: number, life = 0.5) {
    this.geos();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(pillarGeo!, mat);
    mesh.position.set(x, y, z); mesh.scale.set(r, h, r);
    this.g.scene.add(mesh);
    this.pillars.push({ mesh, mat, t: 0, life });
  }

  private erupt(s: Strike) {
    const g = this.g;
    const c = KIND_COLOR[s.kind];
    const p = new THREE.Vector3(s.x, s.y + 0.3, s.z);
    const pl = g.player;
    const d = Math.hypot(pl.pos.x - s.x, pl.pos.z - s.z);
    const vol = Math.max(0, 1 - d / 45);
    switch (s.kind) {
      case 'lightning':
        this.pillar(s.x, s.y, s.z, 0.35, 40, 0xdce8ff, 0.25);
        g.effects.burst(p, 26, c, 8, 0.45, 4, 'sparks', 1.2);
        g.effects.flash(p.clone().setY(s.y + 1.5), 0xdce8ff, 6, 0.25);
        g.audio.play('shock', vol); g.audio.play('explode', vol * 0.5);
        break;
      case 'fire':
        this.pillar(s.x, s.y, s.z, s.r * 0.8, 7, c, 0.6);
        g.effects.fire(p, 40); g.audio.play('fire', vol);
        break;
      case 'holy':
        this.pillar(s.x, s.y, s.z, s.r * 0.75, 30, c, 0.7);
        g.effects.burst(p, 30, c, 4, 0.8, -3, 'glows', s.r);
        g.audio.play('shock', vol * 0.6);
        break;
      case 'frost':
        this.pillar(s.x, s.y, s.z, s.r * 0.5, 3.5, c, 0.9);
        g.effects.frost(p, 34); g.audio.play('frost', vol);
        break;
      case 'bone': case 'rock':
        this.pillar(s.x, s.y, s.z, s.r * 0.45, 2.4, c, 0.6);
        g.effects.burst(p, 24, c, 6, 0.7, 10, 'sparks', 1);
        g.effects.dust(p, c); g.effects.dust(p, c);
        g.audio.play('explode', vol * 0.7);
        break;
      case 'poison':
        g.effects.burst(p, 26, c, 4, 0.8, -1, 'puffs', s.r);
        g.audio.play('splash', vol * 0.8);
        this.pool(s.owner, s.x, s.z, s.r, 6, s.damage * 0.25, 'poison');
        break;
      case 'shadow':
        this.pillar(s.x, s.y, s.z, s.r * 0.6, 5, c, 0.6);
        g.effects.burst(p, 30, c, 5, 0.7, -2, 'glows', 2);
        g.audio.play('shock', vol * 0.7);
        break;
    }
    g.effects.ring(new THREE.Vector3(s.x, s.y, s.z), c, 30, s.r);
    if (d < 16) g.juice.addShake(0.25 * (1 - d / 16));
    if (pl.indoor === s.indoor && !pl.dead && d < s.r + pl.radius && Math.abs(pl.pos.y - s.y) < 3) {
      pl.takeHit(s.damage, s.owner, KIND_DMG[s.kind] === 'melee' ? 'melee' : KIND_DMG[s.kind]);
    }
  }
  constructor(private g: Game) {}

  /** Throw a bomb from `from` to land on `to` after `dur` seconds. */
  lob(owner: Enemy, from: THREE.Vector3, to: THREE.Vector3, damage: number, radius = 2.6, dur = 1.0) {
    this.geos();
    const bomb = new THREE.Mesh(bombGeo!, bombMat);
    const fuse = new THREE.Mesh(fuseGeo!, fuseMat);
    fuse.position.y = 0.2;
    bomb.add(fuse);
    bomb.position.copy(from);
    bomb.castShadow = true;
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4020, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xff3010, transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo!, ringMat), fill = new THREE.Mesh(discGeo!, fillMat);
    for (const m of [ring, fill]) {
      m.rotation.x = -Math.PI / 2;
      m.position.set(to.x, to.y + 0.08, to.z);
      m.scale.setScalar(radius);
      m.renderOrder = 4;
      this.g.scene.add(m);
    }
    this.g.scene.add(bomb);
    this.list.push({ from: from.clone(), to: to.clone(), t: 0, dur, radius, damage, bomb, fuse, ring, ringMat, fill, fillMat, owner, indoor: owner.indoor });
    this.g.audio.play('bowRelease', Math.max(0.15, 1 - owner.distTo(this.g.player) / 30) * 0.6, 0.6);
  }

  update(dt: number) {
    const g = this.g;
    const pl = g.player;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t += dt;
      const k = Math.min(1, s.t / s.delay);
      s.fill.scale.setScalar(s.r * Math.max(0.05, k));
      s.fillMat.opacity = 0.1 + 0.22 * k;
      s.ringMat.opacity = 0.5 + 0.45 * Math.abs(Math.sin(s.t * (8 + k * 14)));
      if (s.t >= s.delay) {
        for (const m of [s.ring, s.fill]) g.scene.remove(m);
        s.ringMat.dispose(); s.fillMat.dispose();
        this.strikes.splice(i, 1);
        if (!s.owner.dead || s.kind === 'lightning') this.erupt(s);
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      const prev = w.r;
      w.r += w.speed * dt;
      w.mesh.scale.setScalar(w.r);
      w.mat.opacity = 0.85 * (1 - w.r / w.max);
      if (Math.random() < dt * 40) {
        const a = Math.random() * Math.PI * 2;
        g.effects.dust(new THREE.Vector3(w.x + Math.cos(a) * w.r, w.y + 0.2, w.z + Math.sin(a) * w.r), 0xb0a080);
      }
      const d = Math.hypot(pl.pos.x - w.x, pl.pos.z - w.z);
      // the band is ~0.8 m thick; you're clear if you're airborne (jumped) as it passes
      if (!w.hit && pl.indoor === w.indoor && !pl.dead && d >= prev - 0.6 && d <= w.r + 0.4 && pl.pos.y - w.y < 1.2) {
        if (pl.onGround) { w.hit = true; pl.takeHit(w.damage, w.owner, 'melee'); pl.stagger = Math.max(pl.stagger, 0.5); }
      }
      if (w.r >= w.max) { g.scene.remove(w.mesh); w.mat.dispose(); this.waves.splice(i, 1); }
    }
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const o = this.pools[i];
      o.t += dt;
      const fadeIn = Math.min(1, o.t * 3), fadeOut = Math.min(1, (o.life - o.t) * 1.5);
      o.mat.opacity = 0.3 * fadeIn * fadeOut * (0.85 + 0.15 * Math.sin(o.t * 4));
      if (Math.random() < dt * 8) g.effects.burst(new THREE.Vector3(o.x + (Math.random() - 0.5) * o.r * 1.4, o.y + 0.2, o.z + (Math.random() - 0.5) * o.r * 1.4), 1, KIND_COLOR[o.kind], 0.6, 1, -1.5, o.kind === 'fire' ? 'glows' : 'puffs', 0.3);
      o.tick -= dt;
      if (o.tick <= 0) {
        o.tick = 0.5;
        if (pl.indoor === o.indoor && !pl.dead && Math.hypot(pl.pos.x - o.x, pl.pos.z - o.z) < o.r && Math.abs(pl.pos.y - o.y) < 2) {
          pl.takeHit(o.dps * 0.5, o.owner, KIND_DMG[o.kind] === 'melee' ? 'melee' : KIND_DMG[o.kind]);
          if (o.kind === 'poison') pl.poisoned = Math.max(pl.poisoned, 3);
        }
      }
      if (o.t >= o.life) { g.scene.remove(o.mesh); o.mat.dispose(); this.pools.splice(i, 1); }
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const q = this.pillars[i];
      q.t += dt;
      const k = q.t / q.life;
      q.mat.opacity = 0.8 * (1 - k);
      q.mesh.scale.x = q.mesh.scale.z = q.mesh.scale.x * (1 + dt * 1.5);
      if (k >= 1) { g.scene.remove(q.mesh); q.mat.dispose(); this.pillars.splice(i, 1); }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t += dt / b.dur;
      const t = Math.min(1, b.t);
      // parabola from thrower to target
      b.bomb.position.lerpVectors(b.from, b.to, t);
      b.bomb.position.y += Math.sin(t * Math.PI) * (2.2 + b.from.distanceTo(b.to) * 0.18);
      b.bomb.rotation.x += dt * 9; b.bomb.rotation.z += dt * 6;
      if (Math.random() < dt * 30) g.effects.trail(b.bomb.position.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xffa030);
      // the warning circle fills in as the bomb comes down
      b.fill.scale.setScalar(b.radius * Math.max(0.05, t));
      b.fillMat.opacity = 0.12 + 0.18 * t;
      b.ringMat.opacity = 0.5 + 0.45 * Math.abs(Math.sin(b.t * 14));
      if (b.t >= 1) {
        this.explode(b);
        this.list.splice(i, 1);
      }
    }
  }

  private explode(b: Bomb) {
    const g = this.g;
    for (const m of [b.bomb, b.ring, b.fill]) g.scene.remove(m);
    b.ringMat.dispose(); b.fillMat.dispose();
    const p = b.to.clone().add(new THREE.Vector3(0, 0.4, 0));
    g.effects.burst(p, 30, 0xff8020, 7, 0.6, 6, 'sparks', 1.5);
    g.effects.burst(p, 14, 0x403020, 3, 1.2, -1, 'puffs', 1.2);
    g.effects.ring(b.to, 0xff7020, 36, b.radius * 0.6);
    const pl = g.player;
    const d = Math.hypot(pl.pos.x - b.to.x, pl.pos.z - b.to.z);
    const vol = Math.max(0, 1 - d / 40);
    g.audio.play('explode', vol * 0.9);
    if (d < 14) g.juice.addShake(0.35 * (1 - d / 14));
    if (pl.indoor === b.indoor && d < b.radius + pl.radius && Math.abs(pl.pos.y - b.to.y) < 2.5 && !pl.dead) {
      pl.takeHit(b.damage * (1 - 0.4 * (d / (b.radius + pl.radius))), b.owner, 'fire');
    }
    // bombs don't care whose side you're on
    for (const e of g.enemies) {
      if (e.dead || e === b.owner || e.indoor !== b.indoor) continue;
      if (Math.hypot(e.pos.x - b.to.x, e.pos.z - b.to.z) < b.radius) e.takeDamage(b.damage * 0.5, { type: 'fire', power: false, sneak: false, fire: 0, from: b.to });
    }
  }

  clear() {
    for (const s of this.strikes) { for (const m of [s.ring, s.fill]) this.g.scene.remove(m); s.ringMat.dispose(); s.fillMat.dispose(); }
    for (const w of this.waves) { this.g.scene.remove(w.mesh); w.mat.dispose(); }
    for (const o of this.pools) { this.g.scene.remove(o.mesh); o.mat.dispose(); }
    for (const q of this.pillars) { this.g.scene.remove(q.mesh); q.mat.dispose(); }
    this.strikes = []; this.waves = []; this.pools = []; this.pillars = [];
    for (const b of this.list) { for (const m of [b.bomb, b.ring, b.fill]) this.g.scene.remove(m); b.ringMat.dispose(); b.fillMat.dispose(); }
    this.list = [];
  }
}
