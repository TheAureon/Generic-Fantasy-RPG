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

export class Hazards {
  private list: Bomb[] = [];
  constructor(private g: Game) {}

  /** Throw a bomb from `from` to land on `to` after `dur` seconds. */
  lob(owner: Enemy, from: THREE.Vector3, to: THREE.Vector3, damage: number, radius = 2.6, dur = 1.0) {
    if (!bombGeo) {
      bombGeo = new THREE.IcosahedronGeometry(0.2, 1);
      fuseGeo = new THREE.SphereGeometry(0.07, 6, 4);
      ringGeo = new THREE.RingGeometry(0.9, 1, 40);
      discGeo = new THREE.CircleGeometry(1, 40);
    }
    const bomb = new THREE.Mesh(bombGeo, bombMat);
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
    for (const b of this.list) { for (const m of [b.bomb, b.ring, b.fill]) this.g.scene.remove(m); b.ringMat.dispose(); b.fillMat.dispose(); }
    this.list = [];
  }
}
