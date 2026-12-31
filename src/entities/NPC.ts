import { dungeonAt } from '../world/Dungeon';
import * as THREE from 'three';
import { Actor } from './Actor';
import type { Game } from '../game/Game';
import { makeHumanoid, GLBHumanoid, type Outfit } from '../render/Outfit';
import type { NPCDef } from '../data/npcs';
import { angleDiff, dampAngle } from '../core/math';
import type { Enemy } from './Enemy';

export class NPC extends Actor {
  human: Outfit;
  home = new THREE.Vector3();
  homeYaw = 0;
  target = new THREE.Vector3();
  idleT = Math.random() * 4;
  talking = false;
  barkCd = 5 + Math.random() * 10;
  inside = false;
  sleepSpot: THREE.Vector3 | null = null;
  fightTarget: Enemy | null = null;
  attackT = -1;
  attackCd = 0;
  stuckT = 0;

  constructor(game: Game, public def: NPCDef, spot: { x: number; z: number; rot: number }) {
    super(game);
    const look = { skin: 0xe0ac80, hair: 0x3a2a1a, hairStyle: 1, beard: false, cloth: 0x6b5a3a, pants: 0x4a3a2a, scale: 1, width: 1, ...def.look };
    this.human = makeHumanoid(def.rig, look);
    if (this.human instanceof GLBHumanoid && def.rig !== 'guard' && def.rig !== 'elder') {
      this.human.setLook({ cloth: look.cloth, pants: look.pants, hair: look.hair, skin: look.skin });
    }
    this.human.setWeapon(def.weapon ?? null);
    this.human.setShield(def.shield ?? null);
    this.human.setHelmet(def.helmet ?? null);
    if (def.body) this.human.setArmor(def.body);
    this.model = this.human;
    this.height = this.human.height;
    game.scene.add(this.human.root);
    const sy = (spot as { y?: number }).y;
    if (dungeonAt(spot.x)) this.indoor = true;
    this.home.set(spot.x, sy ?? game.terrain.heightAt(spot.x, spot.z), spot.z);
    this.homeYaw = spot.rot;
    this.pos.copy(this.home);
    this.target.copy(this.home);
    this.yaw = spot.rot;
    this.radius = 0.35;
    this.avoidWater = true;
  }

  get name() { return this.def.name; }

  isVillager() { return this.def.wander > 20; }

  update(dt: number) {
    const g = this.game;
    const pl = g.player;
    const hour = g.hours;
    const night = hour < 6 || hour > 21;
    const distP = this.distTo(pl);

    // villagers go indoors at night
    if (this.isVillager()) {
      if (night && !this.inside) {
        if (!this.sleepSpot) this.sleepSpot = g.structures.villagePoints[Math.floor(Math.random() * g.structures.villagePoints.length)].clone();
        this.target.copy(this.sleepSpot);
        if (this.distTo({ pos: this.sleepSpot }) < 1.5 && distP > 8) { this.inside = true; this.human.root.visible = false; }
      } else if (!night && this.inside) {
        this.inside = false;
        this.human.root.visible = true;
        this.sleepSpot = null;
      }
      if (this.inside) return;
    }

    let speed = 0, wx = 0, wz = 0;
    if (this.def.guard) this.guardLogic(dt);
    if (this.fightTarget) {
      const e = this.fightTarget;
      const d = this.distTo(e);
      const ty = Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z);
      this.yaw = dampAngle(this.yaw, ty, 8, dt);
      if (d > 2.2) { wx = Math.sin(ty); wz = Math.cos(ty); speed = 5; }
      this.attackCd -= dt;
      if (this.attackT < 0 && d < 2.6 && this.attackCd <= 0) { this.attackT = 0; this.anim.attackKind = Math.floor(Math.random() * 3); }
      if (this.attackT >= 0) {
        const prev = this.attackT;
        this.attackT += dt / 0.8;
        this.anim.attack = Math.min(1, this.attackT);
        if (prev < 0.5 && this.attackT >= 0.5 && d < 3) e.takeDamage(14, { type: 'melee', power: false, sneak: false, fire: 0, from: this.pos });
        if (this.attackT >= 1) { this.attackT = -1; this.anim.attack = -1; this.attackCd = 0.8 + Math.random(); }
      }
    } else if (this.talking) {
      const ty = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
      this.yaw = dampAngle(this.yaw, ty, 6, dt);
    } else {
      // wander between points
      const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z;
      const l = Math.hypot(dx, dz);
      if (l > 0.8) {
        wx = dx / l; wz = dz / l; speed = night && this.isVillager() ? 2.6 : 1.5;
        this.yaw = dampAngle(this.yaw, Math.atan2(wx, wz), 5, dt);
        if (this.speed < 0.2) { this.stuckT += dt; if (this.stuckT > 3) { this.target.copy(this.pos); this.stuckT = 0; } } else this.stuckT = 0;
      } else {
        this.idleT -= dt;
        if (distP < 5) {
          const ty = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
          if (Math.abs(angleDiff(this.yaw, ty)) < 2) this.yaw = dampAngle(this.yaw, ty, 3, dt);
        } else if (this.def.wander < 5) this.yaw = dampAngle(this.yaw, this.homeYaw, 2, dt);
        if (this.idleT <= 0) {
          this.idleT = 4 + Math.random() * 8;
          if (this.isVillager()) {
            const pts = g.structures.villagePoints;
            this.target.copy(pts[Math.floor(Math.random() * pts.length)]);
          } else {
            const a = Math.random() * Math.PI * 2, r = Math.random() * this.def.wander;
            this.target.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          }
        }
      }
    }
    this.steer(wx, wz, speed, 8, dt);
    // keep the player from walking through NPCs
    const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z;
    const rr = this.radius + pl.radius, dd = dx * dx + dz * dz;
    if (dd < rr * rr && dd > 1e-6 && !pl.indoor) {
      const l = Math.sqrt(dd);
      pl.pos.x -= (dx / l) * (rr - l); pl.pos.z -= (dz / l) * (rr - l);
    }
    this.physics(dt);
    this.anim.talk = this.talking;
    this.syncModel(dt);

    // barks
    this.barkCd -= dt;
    if (this.barkCd <= 0 && distP < 6 && !this.talking && !pl.dead && this.def.barks.length) {
      this.barkCd = 25 + Math.random() * 30;
      g.ui.hud.subtitle(this.def.name, this.def.barks[Math.floor(Math.random() * this.def.barks.length)]);
    }
  }

  private guardLogic(dt: number) {
    void dt;
    const g = this.game;
    if (this.fightTarget && (this.fightTarget.dead || this.distTo(this.fightTarget) > 35)) { this.fightTarget = null; this.attackT = -1; this.anim.attack = -1; }
    if (!this.fightTarget) {
      for (const e of g.enemies) {
        if (e.dead || e.indoor || !e.active || e.def.passive) continue;
        if (this.distTo(e) < 22 && this.distTo({ pos: this.home }) < 40) { this.fightTarget = e; break; }
      }
    }
    if (!this.fightTarget && this.distTo({ pos: this.home }) > 3 && this.def.wander < 5) this.target.copy(this.home);
  }
}
