import * as THREE from 'three';
import type { Game } from '../game/Game';
import { defaultAnim, type AnimState, type CharModel } from '../render/Characters';
import { WATER_LEVEL } from '../data/world';

export const GRAVITY = 22;
const SWIM_DEPTH = 1.25;

/** Shared physical body for player, enemies and NPCs. */
export class Actor {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  radius = 0.4;
  height = 1.8;
  onGround = false;
  swimming = false;
  wasSwimming = false;
  anim: AnimState = defaultAnim();
  model!: CharModel;
  flash = 0;
  /** hit squash, 1 → 0 */
  punch = 0;
  private squash = new THREE.Vector2(1, 1);
  indoor = false;
  /** world-space speed of last frame */
  speed = 0;
  airTime = 0;
  lastLandVel = 0;
  avoidWater = false;
  canClimb = 1;

  constructor(public game: Game) {}

  /** Integrate velocity with gravity, collision, ground & water handling. */
  physics(dt: number) {
    const g = this.game;
    const col = g.col;
    col.useTerrain = !this.indoor;
    const ox = this.pos.x, oz = this.pos.z;
    const nx = this.pos.x + this.vel.x * dt;
    const nz = this.pos.z + this.vel.z * dt;
    // steep slope check (terrain only)
    if (!this.indoor) {
      const curG = g.terrain.heightAt(ox, oz);
      const newG = g.terrain.heightAt(nx, nz);
      const hd = Math.hypot(nx - ox, nz - oz);
      const climbing = newG - curG;
      if (hd > 1e-4 && climbing / hd > 1.25 * this.canClimb && newG > this.pos.y + 0.3 && !this.swimming) {
        // slide sideways: project velocity on contour
        const n = g.terrain.normalAt(nx, nz, _n);
        const into = this.vel.x * n.x + this.vel.z * n.z;
        this.vel.x -= n.x * into * 1.1; this.vel.z -= n.z * into * 1.1;
        if (into < 0) {
          this.pos.x += this.vel.x * dt * 0.5; this.pos.z += this.vel.z * dt * 0.5;
        }
      } else if (this.avoidWater && newG < WATER_LEVEL - 0.6) {
        this.vel.x = 0; this.vel.z = 0;
      } else {
        this.pos.x = nx; this.pos.z = nz;
      }
    } else {
      this.pos.x = nx; this.pos.z = nz;
    }
    col.resolve(this.pos, this.radius, this.height);

    // vertical
    const ground = col.groundAt(this.pos.x, this.pos.z, this.pos.y);
    const waterDepth = this.indoor ? 0 : WATER_LEVEL - ground;
    this.wasSwimming = this.swimming;
    this.swimming = waterDepth > SWIM_DEPTH + 0.15 && this.pos.y < WATER_LEVEL - SWIM_DEPTH + 0.5;
    if (this.swimming) {
      const target = WATER_LEVEL - SWIM_DEPTH;
      this.vel.y = (target - this.pos.y) * 4;
      this.pos.y += this.vel.y * dt;
      this.onGround = false;
      this.airTime = 0;
      // climb out onto a nearby ledge
      if (ground > this.pos.y - 0.2 && ground < this.pos.y + 1.7) { this.pos.y = ground; this.onGround = true; this.swimming = false; }
    } else {
      this.vel.y -= GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y <= ground) {
        if (!this.onGround) this.lastLandVel = this.vel.y;
        this.pos.y = ground;
        this.vel.y = Math.max(0, this.vel.y);
        this.onGround = true;
        this.airTime = 0;
      } else if (this.onGround && this.pos.y - ground < 0.45 && this.vel.y <= 0) {
        // stick to ground when walking downhill
        this.pos.y = ground;
        this.vel.y = 0;
      } else {
        this.onGround = false;
        this.airTime += dt;
      }
    }
    if (this.indoor && this.pos.y < -30) this.pos.y = ground; // safety
    this.speed = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4);
  }

  /** Accelerate horizontal velocity toward a desired velocity. */
  steer(wx: number, wz: number, speed: number, accel: number, dt: number) {
    const tx = wx * speed, tz = wz * speed;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.z += (tz - this.vel.z) * k;
  }

  syncModel(dt: number) {
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    this.anim.speed = this.speed;
    this.anim.airborne = !this.onGround;
    this.anim.swim = this.swimming;
    this.model.update(this.anim, dt);
    // squash on hit: undo last frame's factor, then apply this frame's
    const sc = this.model.root.scale;
    if (this.squash.x !== 1 || this.squash.y !== 1) { sc.x /= this.squash.x; sc.y /= this.squash.y; sc.z /= this.squash.x; }
    if (this.punch > 0) {
      this.punch = Math.max(0, this.punch - dt * 5);
      const k = this.punch * this.punch;
      this.squash.set(1 + 0.12 * k, 1 - 0.16 * k);
      sc.x *= this.squash.x; sc.y *= this.squash.y; sc.z *= this.squash.x;
    } else this.squash.set(1, 1);
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 4);
      this.model.setFlash(this.flash);
    }
  }

  distTo(o: { pos: THREE.Vector3 }) {
    return Math.hypot(this.pos.x - o.pos.x, this.pos.z - o.pos.z);
  }

  /** angle from this actor's facing to another position (radians, abs) */
  angleTo(p: THREE.Vector3) {
    const a = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    let d = a - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }
}

const _n = new THREE.Vector3();
