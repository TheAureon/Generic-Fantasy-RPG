import * as THREE from 'three';
import { Actor } from './Actor';
import type { Game } from '../game/Game';
import { BOSS_LEVELS, ENEMIES, type EnemyDef, type EnemyType } from '../data/enemies';
import { Humanoid, Spider, Wolf } from '../render/Characters';
import { Beast, sculptedFor } from '../render/Bestiary';
import { GLBCharacter, assetsReady, hasModel, propObject, staticMesh } from '../render/Assets';
import { defaultAnim } from '../render/Characters';
import { LAKE } from '../data/world';
import { GLBHumanoid } from '../render/Outfit';
import { RIGS } from '../data/rigs';
import { angleDiff, clamp, dampAngle } from '../core/math';
import type { SpawnSpec } from '../world/Structures';
import type { StrikeKind } from '../game/Hazards';
import type { ItemStack, Interactable } from '../game/types';
import { chance, pick, randomGear, rollRarity, makeItem, randomBase } from '../game/Loot';

export type ChampKind = 'Savage' | 'Hulking' | 'Swift' | 'Vampiric' | 'Ironhide' | 'Blazing';
const CHAMPS: ChampKind[] = ['Savage', 'Hulking', 'Swift', 'Vampiric', 'Ironhide', 'Blazing'];
const CHAMP_COLOR: Record<ChampKind, number> = { Savage: 0xff4030, Hulking: 0xffc040, Swift: 0x60e0ff, Vampiric: 0xc02060, Ironhide: 0xc0c8d0, Blazing: 0xff8020 };

export interface HitInfo {
  type: 'melee' | 'arrow' | 'fire' | 'frost' | 'shock';
  power: boolean;
  sneak: boolean;
  fire: number;
  from: THREE.Vector3;
  crit?: boolean;
}

type State = 'idle' | 'wander' | 'search' | 'chase' | 'flee' | 'return' | 'dead';

let NEXT_ID = 1;

export class Enemy extends Actor {
  id = NEXT_ID++;
  def: EnemyDef;
  health: number;
  maxHealth: number;
  damage: number;
  dead = false;
  deadTime = 0;
  state: State = 'idle';
  alerted = false;
  awareness = 0;
  home = new THREE.Vector3();
  leash: number;
  stateTimer = 0;
  attackT = -1;
  attackHit = false;
  cooldown = 0;
  staggerT = 0;
  slowT = 0;
  burnT = 0;
  burnDps = 0;
  losTimer = Math.random() * 0.3;
  canSee = false;
  wanderTarget = new THREE.Vector3();
  strafeDir = Math.random() < 0.5 ? -1 : 1;
  specialCd = 6;
  summoned = false;
  summoned2 = false;
  /** bosses: second wind used, leap in progress, phase marks */
  reformed = false;
  private leap = { t: -1, dur: 1, from: new THREE.Vector3(), to: new THREE.Vector3() };
  private phase2 = false;
  loot: ItemStack[] = [];
  gold = 0;
  looted = false;
  active = true;
  spec: SpawnSpec;
  rangedDraw = -1;
  lastHitBy = 0;
  // fighting-style state (see EnemyDef.trait)
  private chargePhase = 0; // 0 none, 1 winding up, 2 charging
  private chargeT = 0;
  private chargeYaw = 0;
  enraged = false;
  private guardBrokenT = 0;
  private healCd = 3;
  /** grave acolytes: how many skeletons this one has raised */
  private raised = 0;

  level = 1;
  /** random champion variant (stronger, glowing, better loot) */
  champ: ChampKind | null = null;
  private champScale = 1;
  private armorBonus = 0;
  private speedMul = 1;

  constructor(game: Game, spec: SpawnSpec, level: number) {
    super(game);
    this.spec = spec;
    this.def = ENEMIES[spec.type];
    const d = this.def;
    level = Enemy.levelFor(d, level);
    this.level = level;
    const scale = 1 + (level - 1) * 0.07;
    this.maxHealth = Math.round(d.health * scale);
    this.health = this.maxHealth;
    this.damage = d.damage * (1 + (level - 1) * 0.045);
    this.radius = d.radius;
    this.leash = spec.leash ?? 55;
    this.indoor = !!spec.indoor;
    this.avoidWater = true;
    this.canClimb = d.model === 'wolf' || d.model === 'spider' ? 1.3 : 1;
    this.model = this.buildModel(d);
    this.height = this.model.height;
    game.scene.add(this.model.root);
    this.place(spec);
    this.maybeChampion();
  }

  /** ~7% of ordinary hostile spawns roll as a champion */
  maybeChampion() {
    const d = this.def;
    if (this.spec.unique || d.boss || d.passive || this.eliteName || !chance(0.07)) return;
    this.makeChampion(pick(CHAMPS));
  }

  makeChampion(kind: ChampKind) {
    this.champ = kind;
    this.maxHealth = Math.round(this.maxHealth * 1.8);
    this.damage *= 1.25;
    let sc = 1.12;
    if (kind === 'Savage') this.damage *= 1.35;
    if (kind === 'Hulking') { this.maxHealth = Math.round(this.maxHealth * 1.6); sc = 1.32; }
    if (kind === 'Swift') this.speedMul = 1.35;
    if (kind === 'Ironhide') this.armorBonus = 40;
    this.health = this.maxHealth;
    this.champScale = sc;
    this.model.root.scale.multiplyScalar(sc);
    this.radius *= sc;
  }

  private clearChampion() {
    if (!this.champ) return;
    this.model.root.scale.multiplyScalar(1 / this.champScale);
    this.radius = this.def.radius;
    this.champ = null; this.champScale = 1; this.armorBonus = 0; this.speedMul = 1;
  }

  place(spec: SpawnSpec) {
    const y = spec.y ?? (spec.indoor ? 0 : this.gy(spec.x, spec.z));
    this.pos.set(spec.x, y, spec.z);
    this.home.copy(this.pos);
    this.wanderTarget.copy(this.pos);
    this.yaw = Math.random() * Math.PI * 2;
  }

  private buildModel(d: EnemyDef) {
    const sculpted = sculptedFor(d.id, d.beast, d.beastScale ?? 1, d.beastTint);
    if (sculpted) return sculpted;
    const rig = d.rig ? RIGS[d.rig] : undefined;
    if (rig && assetsReady() && hasModel(rig.model)) {
      if (rig.rightHand !== undefined || ['adventurer', 'hooded_adventurer', 'monarch', 'worker'].includes(rig.model)) {
        const h = new GLBHumanoid(rig);
        h.setWeapon(d.weapon ?? null);
        h.setShield(d.shield ?? null);
        if (d.helmet && d.helmet !== 'leather_hood') h.setHelmet(d.helmet);
        if (d.body) h.setArmor(d.body);
        return h;
      }
      return new GLBCharacter(rig);
    }
    if (d.model === 'wolf') return new Wolf(d.color, d.scale ?? 1, d.id === 'ice_wolf' ? 0xf0f4f8 : 0xa8a098);
    if (d.model === 'spider') return new Spider(d.color, d.scale ?? 1);
    const look = {
      skin: 0xe0ac80, hair: 0x2a1a10, hairStyle: 1, beard: false, cloth: 0x5a2a20, pants: 0x3a3028, scale: 1, width: 1,
      ...d.look,
    };
    const h = new Humanoid(look);
    h.setWeapon(d.weapon ?? null);
    h.setShield(d.shield ?? null);
    h.setHelmet(d.helmet ?? null);
    if (d.body) h.setArmor(d.body);
    return h;
  }

  eliteName: string | null = null;
  /** a name of its own (the lich's wardens), without the elite's extra strength */
  ownName: string | null = null;
  get name() { if (this.def.creature === 'kelpie' && this.cr.dormant) return 'Black Horse'; return this.eliteName ?? this.ownName ?? (this.champ ? `${this.champ} ${this.def.name}` : this.def.name); }

  /** Turn this enemy into a named elite (bounty target). */
  makeElite(name: string) {
    this.eliteName = name;
    this.maxHealth = Math.round(this.maxHealth * 3);
    this.health = this.maxHealth;
    this.damage *= 1.5;
    this.model.root.scale.multiplyScalar(1.25);
    this.radius *= 1.2;
  }

  get xpValue() { return this.def.xp * (this.eliteName ? 4 : this.champ ? 2.5 : 1); }

  // ------------------------------------------------------------- flying
  private fly = { mode: 'circle' as 'circle' | 'swoop' | 'climb' | 'land' | 'ground', t: 0, angle: Math.random() * 6, swoops: 0, breath: 3, hpMark: 1 };

  private updateFlying(dt: number, distP: number) {
    const g = this.game;
    const pl = g.player;
    const F = this.fly;
    F.t -= dt;
    F.breath -= dt;
    const ground = this.gy(this.pos.x, this.pos.z);
    if (!this.alerted && this.canSee !== undefined && distP < 70 && !pl.dead && !pl.indoor) this.alert();
    if (this.alerted && (pl.dead || distP > 160)) { this.alerted = false; F.mode = 'circle'; }
    // land when badly hurt in the air
    if (F.mode !== 'ground' && F.mode !== 'land' && this.health < this.maxHealth * (F.hpMark - 0.22)) { F.hpMark = this.health / this.maxHealth; F.mode = 'land'; }
    let target = new THREE.Vector3();
    let speed = 14;
    switch (F.mode) {
      case 'circle': {
        F.angle += dt * 0.35;
        const c = this.alerted ? pl.pos : this.home;
        target.set(c.x + Math.cos(F.angle) * 34, Math.max(ground, this.gy(c.x, c.z)) + 24, c.z + Math.sin(F.angle) * 34);
        if (this.alerted && F.t <= 0) { F.mode = 'swoop'; F.t = 6; }
        if (this.alerted && F.breath <= 0 && distP < 55 && this.def.id !== 'griffin') { F.breath = 4.5; if (this.def.id === 'storm_drake' || this.def.id === 'plumed_serpent') this.callLightning(); else this.breathFire(); }
        break;
      }
      case 'swoop':
        target.set(pl.pos.x, pl.pos.y + 2.2, pl.pos.z);
        speed = 19;
        if (this.distTo(pl) < 4 && Math.abs(this.pos.y - pl.pos.y) < 4.5) {
          if (this.def.id === 'griffin') {
            // talons close, wings beat, and you are carried up and let go
            pl.takeHit(this.damage * 0.5, this, 'melee');
            if (!pl.dead) {
              pl.vel.set(Math.sin(this.yaw) * 7, 17, Math.cos(this.yaw) * 7);
              pl.onGround = false;
              g.audio.play('roar', 0.8);
              if (!g.flags.griffinTip) { g.flags.griffinTip = true; g.notify('The griffin snatches you up! Press Space in mid-air to open your glider.', 'warn'); }
            }
          } else if (pl.takeHit(this.damage, this, 'melee') > 0) pl.stagger = 0.5;
          this.anim.attack = 0; this.attackT = 0; this.attackHit = true;
          F.mode = 'climb'; F.t = 3; F.swoops++;
        }
        if (F.t <= 0) { F.mode = 'climb'; F.t = 3; }
        break;
      case 'climb':
        target.copy(this.pos).add(new THREE.Vector3(Math.sin(this.yaw) * 20, 0, Math.cos(this.yaw) * 20));
        target.y = ground + 26;
        if (F.t <= 0) { F.mode = F.swoops >= 3 ? 'land' : 'circle'; F.t = 4 + Math.random() * 3; if (F.mode === 'land') F.swoops = 0; }
        break;
      case 'land':
        target.set(pl.pos.x + 6, this.gy(pl.pos.x + 6, pl.pos.z), pl.pos.z);
        speed = 12;
        if (this.pos.y - target.y < 0.8 && this.distTo({ pos: target }) < 3) { F.mode = 'ground'; F.t = 11; this.game.audio.play('land', this.volume()); }
        break;
      case 'ground':
        break;
    }
    if (F.mode === 'ground') {
      if (F.t <= 0) { F.mode = 'climb'; F.t = 3; this.game.audio.play('roar', this.volume()); }
      return false; // use normal ground AI
    }
    // steer directly in 3D
    const to = target.sub(this.pos);
    const l = to.length();
    if (l > 0.1) {
      const k = 1 - Math.exp(-2.2 * dt);
      this.vel.lerp(to.multiplyScalar(Math.min(speed, l * 2) / l), k);
    }
    this.pos.addScaledVector(this.vel, dt);
    this.pos.y = Math.max(this.pos.y, ground + 0.5);
    if (this.vel.lengthSq() > 1) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 4, dt);
    if (this.attackT >= 0) { this.attackT += dt / 0.8; this.anim.attack = Math.min(1, this.attackT); if (this.attackT >= 1) { this.attackT = -1; this.anim.attack = -1; } }
    this.speed = 0;
    this.onGround = true;
    this.syncModel(dt);
    return true;
  }

  private breathFire() {
    const g = this.game;
    const head = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 2.5, 1, Math.cos(this.yaw) * 2.5));
    const aim = g.player.pos.clone().add(new THREE.Vector3(0, 1, 0));
    g.audio.play('fire', this.volume());
    for (let i = 0; i < 3; i++) {
      const dir = aim.clone().add(new THREE.Vector3((i - 1) * 2.5, 0, (i - 1) * 1.5)).sub(head).normalize();
      g.projectiles.spawnSpell(head, dir, 'firebolt', this.damage * 0.55, this);
    }
  }

  /** the ground under (x, z): terrain outside, the highest floor inside */
  gy(x: number, z: number) {
    const g = this.game;
    if (!this.indoor) return g.terrain.heightAt(x, z);
    const ut = g.col.useTerrain; g.col.useTerrain = false;
    const h = g.col.groundAt(x, z, 60);
    g.col.useTerrain = ut;
    return h < -1e8 ? 0 : h;
  }

  remove() {
    this.game.scene.remove(this.model.root);
    if (this.cr.prop) this.game.scene.remove(this.cr.prop);
    if (this.cr.it) this.cr.it.enabled = false;
  }

  /** bosses fight at your level, held inside their own range */
  static levelFor(d: EnemyDef, level: number) {
    const band = BOSS_LEVELS[d.id];
    return band ? clamp(level, band[0], band[1]) : level;
  }

  respawn(level: number) {
    const d = this.def;
    this.clearChampion();
    level = Enemy.levelFor(d, level);
    this.level = level;
    const scale = 1 + (level - 1) * 0.07;
    this.maxHealth = Math.round(d.health * scale);
    this.health = this.maxHealth;
    this.damage = d.damage * (1 + (level - 1) * 0.045);
    this.dead = false;
    this.state = 'idle';
    this.alerted = false;
    this.awareness = 0;
    this.anim.dead = -1;
    this.looted = false;
    this.summoned = false;
    this.summoned2 = false;
    this.reformed = false;
    this.raised = 0;
    this.phase2 = false;
    this.leap.t = -1;
    if (this.enraged) { this.enraged = false; this.speedMul /= 1.3; }
    this.chargePhase = 0;
    this.place(this.spec);
    this.model.root.visible = true;
    this.model.root.rotation.set(0, this.yaw, 0);
    this.maybeChampion();
    if (this.def.creature) this.resetCreature();
  }

  staggerFor(t: number) {
    if (this.dead) return;
    this.staggerT = Math.max(this.staggerT, t * (1 - (this.def.poise ?? 0) * 0.6));
    this.attackT = -1;
    this.anim.attack = -1;
    this.rangedDraw = -1;
    this.chargePhase = 0;
  }

  takeDamage(amount: number, hit: HitInfo) {
    if (this.dead) return 0;
    const g = this.game;
    const d = this.def;
    let dmg = amount;
    if (d.trait === 'shield' && this.alerted && !hit.sneak && (hit.type === 'melee' || hit.type === 'arrow') && this.attackT < 0 && this.staggerT <= 0 && this.guardBrokenT <= 0) {
      const fromYaw = Math.atan2(hit.from.x - this.pos.x, hit.from.z - this.pos.z);
      if (Math.abs(angleDiff(this.yaw, fromYaw)) < 1.1) {
        const at = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 0.5, this.height * 0.55, Math.cos(this.yaw) * 0.5));
        g.effects.hitSparks(at);
        if (hit.power) {
          // a power attack smashes the guard open
          this.guardBrokenT = 2.2;
          this.staggerFor(1.6);
          g.audio.play('parry', 0.8);
          g.effects.text(at.clone().setY(at.y + 0.8), 'Guard broken!', '#ffd860', true, 'crit');
          g.juice.hitStop(0.09); g.juice.shake(0.35);
          dmg *= 0.5;
        } else {
          g.audio.play('block', 0.9);
          g.effects.text(at.clone().setY(at.y + 0.8), 'Blocked', '#c8c0b0');
          this.health -= Math.max(1, dmg * 0.1);
          this.lastHitBy = g.time;
          if (!this.alerted) this.alert();
          if (this.health <= 0) this.die();
          return Math.max(1, dmg * 0.1);
        }
      }
    }
    if (d.creature) dmg = this.creatureHit(dmg, hit);
    if (hit.fire) dmg += hit.fire;
    if ((hit.type === 'fire' || hit.fire) && d.fireWeak) dmg *= 1.5;
    if (hit.type === 'frost' && d.frost) dmg *= 0.5;
    if (hit.type === 'fire' && d.undead) dmg *= 1.2;
    dmg *= g.goals.baneMul(d.id as EnemyType);
    if (hit.crit) g.goals.event('crit');
    dmg *= 1 - Math.min(0.6, (d.armor + this.armorBonus) / (d.armor + this.armorBonus + 120));
    dmg = Math.max(1, dmg);
    this.health -= dmg;
    this.flash = 1;
    this.punch = hit.power || hit.crit || hit.sneak ? 1 : 0.65;
    this.lastHitBy = g.time;
    const p = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.6, 0));
    const color = hit.sneak ? '#ff4040' : hit.type === 'fire' || hit.fire ? '#ff9040' : hit.type === 'frost' ? '#a0e0ff' : hit.type === 'shock' ? '#d0b0ff' : '#ffffff';
    g.effects.text(p, (hit.sneak ? 'Sneak attack! ' : hit.crit ? 'Critical! ' : '') + Math.round(dmg), hit.crit ? '#ffd040' : color, hit.power || hit.sneak || hit.crit, hit.crit || hit.sneak ? 'crit' : '');
    if (hit.crit || hit.sneak) g.juice.crit(p);
    if (d.undead) g.effects.burst(p, 10, 0xe0d8c0, 3, 0.4, 10, 'puffs');
    else g.effects.blood(p, hit.power ? 16 : 9, d.model === 'spider' ? 0x80a020 : 0xa01010);
    if (hit.type === 'melee') g.audio.play(d.undead ? 'hit' : 'hitFlesh', 0.9);
    if (hit.fire || hit.type === 'fire') { this.burnT = 3; this.burnDps = d.fireWeak ? 4 : 2.5; }
    if (hit.type === 'frost') this.slowT = 3;
    // knockback
    const dx = this.pos.x - hit.from.x, dz = this.pos.z - hit.from.z;
    const l = Math.hypot(dx, dz) || 1;
    const kb = (hit.power ? 6 : 2.5) * (1 - (d.poise ?? 0));
    this.vel.x += (dx / l) * kb; this.vel.z += (dz / l) * kb;
    if (hit.power || hit.type === 'shock') this.staggerFor(hit.power ? 0.9 : 0.4);
    else if (Math.random() > (d.poise ?? 0) + 0.4) this.staggerFor(0.25);
    // become alerted
    if (!this.alerted) this.alert();
    this.game.player.combatTimer = 5;
    if (this.health <= 0) this.die();
    return dmg;
  }

  alert() {
    if (this.alerted || this.dead) return;
    if (this.def.passive) { this.state = 'flee'; this.stateTimer = 6; return; }
    this.alerted = true;
    this.awareness = 1;
    this.state = 'chase';
    if (this.def.model === 'wolf') this.game.audio.play('growl', this.volume());
    if (this.def.boss) { this.game.audio.play('roar', 1); this.game.notify(`${this.def.name} attacks!`, 'warn'); this.game.ui.hud.bossIntro(this.def.name, LEGEND_IDS.has(this.def.id)); }
    // alert the group
    for (const e of this.game.enemies) {
      if (e !== this && !e.dead && e.spec.group === this.spec.group && e.distTo(this) < 40) {
        e.alerted = true; e.awareness = 1; e.state = 'chase';
      }
    }
  }

  volume() {
    const d = this.distTo(this.game.player);
    return clamp(1 - d / 40, 0, 1);
  }

  die() {
    const g = this.game;
    if (this.def.id === 'malthas' && !this.reformed) {
      // his heart is kept elsewhere: the first death does not hold
      this.reformed = true;
      this.health = this.maxHealth * 0.6;
      this.burnT = 0;
      this.staggerFor(2.6);
      const p = this.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
      g.effects.burst(p, 70, 0x80ff9a, 8, 1.1, 10, 'glows', 2.5);
      g.effects.burst(p, 24, 0x2a1a3a, 3, 1.5, -1, 'puffs', 2);
      g.audio.play('explode', this.volume());
      g.notify('Malthas\' phylactery flares far away... and the lich rises again!', 'warn');
      g.juice.addShake(0.45);
      this.summon(['death_knight', 'necro_acolyte'], 6);
      return;
    }
    if (this.def.id === 'bone_colossus' && !this.reformed) {
      // the first fall is not the last: the bones drag themselves back together
      this.reformed = true;
      this.health = this.maxHealth * 0.5;
      this.burnT = 0;
      this.staggerFor(3.2);
      const p = this.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
      g.effects.burst(p, 60, 0xe8dcc0, 7, 1.0, 12, 'sparks', 2.5);
      g.effects.burst(p, 20, 0x9a8a70, 3, 1.5, -1, 'puffs', 2);
      g.audio.play('explode', this.volume());
      g.notify('The Colossus crumbles... and drags itself back together!', 'warn');
      g.juice.addShake(0.5);
      return;
    }
    this.dead = true;
    this.health = 0;
    this.state = 'dead';
    this.deadTime = 0;
    this.anim.dead = 0;
    this.anim.attack = -1;
    this.attackT = -1;
    g.audio.play('death', this.volume());
    this.rollLoot();
    g.onEnemyKilled(this);
  }

  private rollLoot() {
    this.loot = [];
    for (const l of this.def.loot) {
      if (Math.random() < l.chance) {
        const q = l.min !== undefined ? Math.floor(l.min + Math.random() * ((l.max ?? l.min) - l.min + 1)) : 1;
        this.loot.push({ id: l.id, qty: q });
      }
    }
    if (this.def.weapon && Math.random() < 0.35 && !this.def.undead) this.loot.push({ id: this.def.weapon, qty: 1 });
    if (this.def.body && Math.random() < 0.15 && !this.def.boss) this.loot.push({ id: this.def.body, qty: 1 });
    this.gold = Math.floor(this.def.gold[0] + Math.random() * (this.def.gold[1] - this.def.gold[0] + 1));
    if (this.eliteName) { this.gold = this.gold * 3 + 60; this.loot.push({ id: Math.random() < 0.5 ? 'amethyst' : 'potion_health', qty: 1 }); }
    // random gear: armed foes sometimes carry something rolled; champions, elites and bosses always do
    const lvl = Math.max(1, this.game.stats.level);
    if (this.def.boss) this.loot.push({ id: randomGear(lvl + 2, 2, 'rare'), qty: 1 });
    else if (this.eliteName) this.loot.push({ id: randomGear(lvl + 1, 1.5, 'rare'), qty: 1 });
    else if (this.champ) { this.loot.push({ id: randomGear(lvl, 1, 'uncommon'), qty: 1 }); this.gold += 15 + Math.floor(Math.random() * 40); }
    if (this.def.model === 'humanoid' && !this.def.undead && chance(this.def.boss ? 0.5 : this.champ ? 0.2 : 0.04)) this.loot.push({ id: 'treasure_map', qty: 1 });
    else if (this.def.model === 'humanoid' && chance(0.09)) this.loot.push({ id: makeItem(randomBase(lvl), rollRarity(0, 'uncommon')), qty: 1 });
  }

  // -------------------------------------------------------------------- AI
  update(dt: number) {
    const g = this.game;
    const pl = g.player;
    if (this.dead) {
      this.deadTime += dt;
      this.anim.dead = Math.min(1, this.deadTime * 0.9);
      this.vel.x *= 0.9; this.vel.z *= 0.9;
      if (this.deadTime < 3) this.physics(dt);
      this.syncModel(dt);
      return;
    }
    const d = this.def;
    const distP = Math.max(0.05, this.distTo(pl));
    if (this.champ && distP < 45 && Math.random() < dt * 7) {
      const a = Math.random() * 6.28, r = this.radius * 0.9;
      g.effects.burst(new THREE.Vector3(this.pos.x + Math.cos(a) * r, this.pos.y + Math.random() * this.height, this.pos.z + Math.sin(a) * r), 1, CHAMP_COLOR[this.champ], 0.4, 0.9, -1.5, 'glows', 0.3);
    }
    const sameSpace = pl.indoor === this.indoor;
    this.staggerT = Math.max(0, this.staggerT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    this.cooldown -= dt;
    this.specialCd -= dt;
    this.guardBrokenT -= dt;
    this.healCd -= dt;
    if (d.trait === 'berserk' && !this.enraged && this.health < this.maxHealth * 0.45) this.enrage();
    if (this.enraged && distP < 45 && Math.random() < dt * 10) {
      const a = Math.random() * 6.28, r = this.radius;
      g.effects.burst(new THREE.Vector3(this.pos.x + Math.cos(a) * r, this.pos.y + Math.random() * this.height, this.pos.z + Math.sin(a) * r), 1, 0xff2010, 0.5, 0.7, -2, 'glows', 0.3);
    }
    if (d.trait === 'healer' && this.alerted && this.healCd <= 0) this.tryHeal();
    if (d.trait === 'raiser' && this.alerted && this.healCd <= 0 && distP < 24) {
      // a grave acolyte drags a skeleton up out of the ground, twice at most
      this.healCd = 9;
      if (this.raised < 2) {
        this.raised++;
        g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, this.height * 0.9, 0)), 16, 0x80ff9a, 2, 0.7, -2, 'glows');
        this.summon(['skeleton'], 2.6);
      }
    }
    if (this.burnT > 0) {
      this.burnT -= dt;
      this.health -= this.burnDps * dt;
      if (Math.random() < dt * 12) g.effects.trail(this.pos.clone().add(new THREE.Vector3(0, this.height * 0.5, 0)), 0xff6020);
      if (this.health <= 0) { this.die(); return; }
    }
    if (d.regen && this.burnT <= 0 && this.health < this.maxHealth) this.health = Math.min(this.maxHealth, this.health + d.regen * dt);

    if (this.leap.t >= 0) { this.updateLeap(dt); return; }
    if (d.creature && this.updateCreature(dt, distP)) return;
    if (d.boss && !this.phase2 && this.alerted && this.health < this.maxHealth * 0.5) { this.phase2 = true; this.onPhase2(); }
    if (d.passive) { this.updateWildlife(dt, distP); return; }
    if (d.flying && sameSpace && this.updateFlying(dt, distP)) return;

    // ---- perception
    this.losTimer -= dt;
    if (this.losTimer <= 0) {
      this.losTimer = 0.25 + Math.random() * 0.1;
      this.canSee = false;
      if (sameSpace && !pl.dead && distP < d.sight * 1.5) {
        const ex = this.pos.x, ey = this.pos.y + this.height * 0.85, ez = this.pos.z;
        g.col.useTerrain = !this.indoor;
        const f = g.col.raycast(ex, ey, ez, pl.pos.x, pl.pos.y + 1.4, pl.pos.z, 0.8);
        this.canSee = f > 0.97;
      }
    }
    if (!this.alerted) {
      if (this.canSee && sameSpace) {
        const st = g.stats;
        let range = d.sight;
        if (pl.crouch) range *= 0.4 * (1 - (st.skill('sneak') - 15) * 0.004) * (st.has('shadow_step') ? 0.65 : 1) * (st.blessing === 'thief' ? 0.8 : 1);
        if (pl.sprinting) range *= 1.4;
        range *= st.stealthMul;
        if (!this.indoor && g.sky.daylight < 0.3 && pl.wispTime <= 0) range *= 0.7;
        if (!this.indoor) range *= 1 - g.weather.fog * 0.3 - g.weather.intensity * 0.15; // rain and fog cover your approach
        const front = this.angleTo(pl.pos) < 1.3;
        if (!front) range *= 0.55;
        if (distP < range) {
          const rate = (1 - distP / range) * 2.2 + 0.25;
          this.awareness += rate * dt;
        } else this.awareness -= dt * 0.3;
        if (pl.combatTimer > 4 && distP < 15) this.awareness += dt * 2; // noise
      } else this.awareness -= dt * 0.25;
      this.awareness = clamp(this.awareness, 0, 1);
      if (this.awareness >= 1) this.alert();
      else if (this.awareness > 0.4 && this.state !== 'search') { this.state = 'search'; this.stateTimer = 6; }
    }

    // ---- behaviour
    let wx = 0, wz = 0, speed = 0;
    const toP = new THREE.Vector3(pl.pos.x - this.pos.x, 0, pl.pos.z - this.pos.z);
    const yawToP = Math.atan2(toP.x, toP.z);
    if (this.alerted && (!sameSpace || pl.dead)) { this.alerted = false; this.awareness = 0; this.state = 'return'; }
    const homeDist = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    if (this.alerted && homeDist > this.leash + 25 && distP > 12) { this.alerted = false; this.awareness = 0; this.state = 'return'; }
    if (this.alerted && d.model === 'wolf' && !d.boss && this.health < this.maxHealth * 0.2 && this.state !== 'flee') { this.state = 'flee'; this.stateTimer = 4; }

    if (this.staggerT > 0) {
      this.anim.stagger = Math.min(1, this.staggerT * 2);
      speed = 0;
    } else {
      this.anim.stagger = 0;
      switch (this.state) {
        case 'idle':
          this.stateTimer -= dt;
          if (this.stateTimer <= 0) {
            this.state = 'wander';
            const a = Math.random() * Math.PI * 2, r = Math.random() * Math.min(12, this.leash * 0.4);
            this.wanderTarget.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
            this.stateTimer = 8;
          }
          break;
        case 'wander': {
          this.stateTimer -= dt;
          const dx = this.wanderTarget.x - this.pos.x, dz = this.wanderTarget.z - this.pos.z;
          const l = Math.hypot(dx, dz);
          if (l < 1 || this.stateTimer <= 0) { this.state = 'idle'; this.stateTimer = 2 + Math.random() * 5; }
          else { wx = dx / l; wz = dz / l; speed = d.model === 'humanoid' ? 1.4 : 1.8; }
          break;
        }
        case 'search': {
          this.stateTimer -= dt;
          this.yaw = dampAngle(this.yaw, yawToP, 2, dt);
          if (distP > 4) { wx = toP.x / distP; wz = toP.z / distP; speed = 1.2; }
          if (this.stateTimer <= 0 || this.awareness < 0.1) { this.state = 'idle'; this.stateTimer = 2; }
          break;
        }
        case 'return': {
          const dx = this.home.x - this.pos.x, dz = this.home.z - this.pos.z;
          const l = Math.hypot(dx, dz);
          this.health = Math.min(this.maxHealth, this.health + this.maxHealth * 0.1 * dt);
          if (l < 2) { this.state = 'idle'; this.stateTimer = 3; }
          else { wx = dx / l; wz = dz / l; speed = d.speed * 0.7; }
          break;
        }
        case 'flee': {
          this.stateTimer -= dt;
          wx = -toP.x / distP; wz = -toP.z / distP; speed = d.speed;
          if (this.stateTimer <= 0) this.state = 'chase';
          break;
        }
        case 'chase': {
          const r = this.chase(dt, distP, toP, yawToP);
          wx = r.wx; wz = r.wz; speed = r.speed;
          break;
        }
      }
    }
    if (this.slowT > 0) speed *= 0.5;
    speed *= this.speedMul;
    const accel = this.onGround ? 8 : 1;
    this.steer(wx, wz, speed, accel, dt);
    if (speed > 0.2 && this.state !== 'chase' && this.state !== 'search') this.yaw = dampAngle(this.yaw, Math.atan2(wx, wz), 6, dt);

    // separate from other enemies and the player
    for (const o of g.enemies) {
      if (o === this || o.dead || !o.active || o.indoor !== this.indoor) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z;
      const rr = this.radius + o.radius;
      const dd = dx * dx + dz * dz;
      if (dd < rr * rr && dd > 1e-6) { const l = Math.sqrt(dd); this.pos.x += (dx / l) * (rr - l) * 0.5; this.pos.z += (dz / l) * (rr - l) * 0.5; }
    }
    if (sameSpace && !pl.dead) {
      const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z;
      const rr = this.radius + pl.radius;
      const dd = dx * dx + dz * dz;
      if (dd < rr * rr && dd > 1e-6 && Math.abs(this.pos.y - pl.pos.y) < 1.5) {
        const l = Math.sqrt(dd);
        this.pos.x += (dx / l) * (rr - l) * 0.7; this.pos.z += (dz / l) * (rr - l) * 0.7;
        pl.pos.x -= (dx / l) * (rr - l) * 0.3; pl.pos.z -= (dz / l) * (rr - l) * 0.3;
      }
    }
    this.physics(dt);
    if (this.attackT >= 0) this.updateAttack(dt, distP, yawToP);
    if (d.trait === 'shield') this.anim.block = this.alerted && this.attackT < 0 && this.staggerT <= 0 && this.guardBrokenT <= 0;
    this.syncModel(dt);
  }

  // -------------------------------------------------------------- fighting styles
  private enrage() {
    const g = this.game;
    this.enraged = true;
    this.speedMul *= 1.3;
    this.damage *= 1.3;
    const p = this.pos.clone().add(new THREE.Vector3(0, this.height + 0.3, 0));
    g.effects.text(p, 'Enraged!', '#ff5030', true, 'crit');
    g.effects.burst(p, 24, 0xff3010, 5, 0.6, 4, 'sparks', 1.2);
    g.audio.play('roar', this.volume());
  }

  /** Mend the most wounded ally nearby with a beam of light. */
  private tryHeal() {
    const g = this.game;
    let best: Enemy | null = null, worst = 0.7;
    for (const e of g.enemies) {
      if (e.dead || e.indoor !== this.indoor || e.def.passive || e.distTo(this) > 16) continue;
      const f = e.health / e.maxHealth;
      if (f < worst) { worst = f; best = e; }
    }
    if (!best) { this.healCd = 1; return; }
    this.healCd = 5.5;
    const amt = Math.round(best.maxHealth * 0.3);
    best.health = Math.min(best.maxHealth, best.health + amt);
    const a = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.8, 0));
    const b = best.pos.clone().add(new THREE.Vector3(0, best.height * 0.6, 0));
    for (let i = 0; i <= 14; i++) g.effects.burst(a.clone().lerp(b, i / 14), 1, 0x80ff90, 0.3, 0.6, -1, 'glows', 0.2);
    g.effects.burst(b, 14, 0x90ffa0, 2, 0.7, -2, 'glows');
    g.effects.text(b.clone().setY(b.y + best.height * 0.5), `+${amt}`, '#80ff90');
    g.audio.play('heal', this.volume());
  }

  /** Reappear behind the player in a puff of shadow. */
  private blink() {
    const g = this.game, pl = g.player;
    const facing = pl.view === 'first' ? pl.camYaw + Math.PI : pl.yaw;
    g.col.useTerrain = !this.indoor;
    for (const off of [Math.PI, Math.PI - 0.9, Math.PI + 0.9]) {
      const a = facing + off, r = 2.4;
      const x = pl.pos.x + Math.sin(a) * r, z = pl.pos.z + Math.cos(a) * r;
      const y = this.indoor ? pl.pos.y : this.gy(x, z);
      if (Math.abs(y - pl.pos.y) > 1.5) continue;
      if (g.col.raycast(pl.pos.x, pl.pos.y + 1, pl.pos.z, x, y + 1, z, 0.5) < 0.97) continue;
      const from = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.5, 0));
      g.effects.burst(from, 20, 0x30204a, 3, 0.7, -1, 'puffs', 1);
      g.effects.burst(from, 10, 0xb080ff, 2, 0.4, 0, 'glows');
      this.pos.set(x, y, z);
      this.vel.set(0, 0, 0);
      this.yaw = Math.atan2(pl.pos.x - x, pl.pos.z - z);
      const to = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.5, 0));
      g.effects.burst(to, 20, 0x30204a, 3, 0.7, -1, 'puffs', 1);
      g.effects.burst(to, 10, 0xb080ff, 2, 0.4, 0, 'glows');
      g.audio.play('frost', this.volume() * 0.8, 0.6);
      this.cooldown = 0.35;
      this.specialCd = 6 + Math.random() * 3;
      return;
    }
    this.specialCd = 1.5;
  }

  /** Charging: a readable windup, then a straight rush that leaves it dazed if it misses. */
  private updateCharge(dt: number, distP: number, yawToP: number) {
    const g = this.game, pl = g.player, d = this.def;
    this.chargeT += dt;
    if (this.chargePhase === 1) {
      this.yaw = dampAngle(this.yaw, yawToP, 6, dt);
      if (Math.random() < dt * 8) g.effects.dust(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)));
      if (this.chargeT >= 0.8) { this.chargePhase = 2; this.chargeT = 0; this.chargeYaw = this.yaw; }
      return { wx: 0, wz: 0, speed: 0 };
    }
    // phase 2: rush
    this.yaw = this.chargeYaw;
    const wx = Math.sin(this.chargeYaw), wz = Math.cos(this.chargeYaw);
    if (Math.random() < dt * 14) g.effects.dust(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)));
    if (pl.indoor === this.indoor && distP < this.radius + pl.radius + 0.7 && Math.abs(pl.pos.y - this.pos.y) < 2) {
      const dealt = pl.takeHit(this.damage * 1.6, this, 'melee');
      if (dealt > 0) {
        pl.vel.x += wx * 9; pl.vel.z += wz * 9; pl.vel.y = Math.max(pl.vel.y, 3);
        pl.stagger = Math.max(pl.stagger, 0.7);
        g.juice.shake(0.6);
        g.audio.play('hitFlesh', 1);
      }
      this.chargePhase = 0;
      this.cooldown = 1.4;
      this.specialCd = 7 + Math.random() * 3;
      return { wx: 0, wz: 0, speed: 0 };
    }
    const blocked = this.chargeT > 0.35 && Math.hypot(this.vel.x, this.vel.z) < d.speed * 0.8;
    if (this.chargeT > 1.4 || blocked) {
      // missed, or ran into something: dazed for a moment
      this.chargePhase = 0;
      this.specialCd = 7 + Math.random() * 3;
      this.staggerFor(blocked ? 2.2 : 1.4);
      g.effects.text(this.pos.clone().add(new THREE.Vector3(0, this.height + 0.3, 0)), 'Dazed', '#e8d8a0');
      if (blocked) { g.audio.play('hit', this.volume()); g.juice.addShake(0.2 * this.volume()); }
      return { wx: 0, wz: 0, speed: 0 };
    }
    return { wx, wz, speed: d.speed * 2.8 };
  }

  /** Lob a fire bomb where the player is heading. */
  private throwBomb() {
    const g = this.game, pl = g.player;
    const lead = 0.6;
    const tx = pl.pos.x + pl.vel.x * lead + (Math.random() - 0.5) * 1.6;
    const tz = pl.pos.z + pl.vel.z * lead + (Math.random() - 0.5) * 1.6;
    const ty = this.indoor ? pl.pos.y : this.gy(tx, tz);
    const from = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 0.4, this.height * 0.95, Math.cos(this.yaw) * 0.4));
    g.hazards.lob(this, from, new THREE.Vector3(tx, ty, tz), this.damage, 2.6, 0.85 + this.distTo(pl) * 0.03);
  }

  /** Wildlife: graze and wander, bolt away from the player. */
  private updateWildlife(dt: number, distP: number) {
    const pl = this.game.player;
    const scare = pl.crouch ? 6 : pl.sprinting ? 22 : 13;
    if (this.state !== 'flee' && (distP < scare || this.game.time - this.lastHitBy < 0.5) && !pl.dead && pl.indoor === this.indoor) {
      this.state = 'flee'; this.stateTimer = 5 + Math.random() * 3;
    }
    let wx = 0, wz = 0, speed = 0;
    if (this.state === 'flee') {
      this.stateTimer -= dt;
      const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, l = Math.hypot(dx, dz) || 1;
      wx = dx / l; wz = dz / l; speed = this.def.speed * (this.slowT > 0 ? 0.5 : 1);
      if (this.stateTimer <= 0 && distP > scare * 1.5) { this.state = 'idle'; this.stateTimer = 3; }
    } else if (this.state === 'wander') {
      this.stateTimer -= dt;
      const dx = this.wanderTarget.x - this.pos.x, dz = this.wanderTarget.z - this.pos.z, l = Math.hypot(dx, dz);
      if (l < 1 || this.stateTimer <= 0) { this.state = 'idle'; this.stateTimer = 4 + Math.random() * 8; }
      else { wx = dx / l; wz = dz / l; speed = 1.4; }
    } else {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'wander';
        const a = Math.random() * Math.PI * 2, r = 5 + Math.random() * 25;
        this.wanderTarget.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        this.stateTimer = 12;
      }
    }
    this.anim.stagger = this.staggerT > 0 ? Math.min(1, this.staggerT * 2) : 0;
    this.steer(wx, wz, speed, this.onGround ? 6 : 1, dt);
    if (speed > 0.2) this.yaw = dampAngle(this.yaw, Math.atan2(wx, wz), 6, dt);
    this.physics(dt);
    this.syncModel(dt);
  }

  private chase(dt: number, distP: number, toP: THREE.Vector3, yawToP: number) {
    const d = this.def;
    let wx = 0, wz = 0, speed = 0;
    const pl = this.game.player;
    if (this.chargePhase > 0) return this.updateCharge(dt, distP, yawToP);
    if (this.attackT >= 0) {
      this.yaw = dampAngle(this.yaw, yawToP, this.attackT < 0.4 ? 8 : 1.5, dt);
      return { wx, wz, speed: 0 };
    }
    if (d.trait === 'charger' && this.specialCd <= 0 && this.canSee && distP > 6 && distP < 20 && Math.abs(pl.pos.y - this.pos.y) < 2) {
      this.chargePhase = 1; this.chargeT = 0;
      const p = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.95, 0));
      this.game.effects.flash(p, 0xff7020, 2.2, 0.7);
      this.game.audio.play('roar', this.volume());
      return { wx: 0, wz: 0, speed: 0 };
    }
    if (d.trait === 'blink' && this.specialCd <= 0 && this.canSee && distP > 3 && distP < 16) this.blink();
    this.yaw = dampAngle(this.yaw, yawToP, 8, dt);
    if (d.ranged || d.trait === 'bomber') {
      const ideal = 14;
      if (distP < 6) { wx = -toP.x / distP; wz = -toP.z / distP; speed = d.speed * 0.8; }
      else if (distP > d.attackRange * 0.85 || !this.canSee) { wx = toP.x / distP; wz = toP.z / distP; speed = d.speed; }
      else {
        // strafe
        wx = (-toP.z / distP) * this.strafeDir; wz = (toP.x / distP) * this.strafeDir; speed = 1.5;
        if (Math.random() < dt * 0.3) this.strafeDir *= -1;
        if (distP < ideal) { wx -= toP.x / distP * 0.5; wz -= toP.z / distP * 0.5; }
      }
      if (d.boss && this.specialCd <= 0) this.special();
      if (this.cooldown <= 0 && this.canSee && distP < d.attackRange) this.startAttack();
      return { wx, wz, speed };
    }
    // boss specials: some are thrown from range, the rest need the player close
    if (d.boss && this.specialCd <= 0 && (distP < 9 || (RANGED_SPECIALS.has(d.id) && distP < 26 && this.canSee))) { this.special(); return { wx, wz, speed: 0 }; }
    const reach = d.attackRange + pl.radius;
    if (distP > reach * 0.85) {
      wx = toP.x / distP; wz = toP.z / distP;
      speed = d.speed;
      if (d.boss && distP > 10 && this.specialCd <= 0 && this.def.id === 'bandit_chief') { this.specialCd = 6; this.vel.x = wx * 16; this.vel.z = wz * 16; this.game.audio.play('roar', 0.7); }
    } else if (this.cooldown > 0) {
      // circle around the player while waiting
      wx = (-toP.z / distP) * this.strafeDir; wz = (toP.x / distP) * this.strafeDir;
      speed = d.model === 'wolf' ? 3 : 1.4;
      if (distP < reach * 0.5) { wx -= toP.x / distP; wz -= toP.z / distP; }
    } else {
      this.startAttack();
    }
    return { wx, wz, speed };
  }

  private startAttack() {
    this.attackT = 0;
    this.attackHit = false;
    this.anim.attackKind = Math.random() < 0.3 ? 2 : Math.floor(Math.random() * 2);
    if (this.def.ranged) this.game.audio.play('bowDraw', this.volume() * 0.6);
    else if (this.def.trait === 'bomber') this.anim.attackKind = 2;
    else {
      // telegraph: a glint of steel (orange for a heavy blow) as the windup begins
      const g = this.game, heavy = this.anim.attackKind === 2;
      const p = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 0.45, this.height * (heavy ? 1.0 : 0.85), Math.cos(this.yaw) * 0.45));
      g.effects.flash(p, heavy ? 0xff8a30 : 0xfff2d0, heavy ? 1.5 : 0.9, heavy ? 0.5 : 0.35);
      if (heavy) g.effects.burst(p, 8, 0xff9040, 1.2, 0.4, 0, 'glows', 0.4);
      if (this.distTo(g.player) < 18) g.audio.play('glint', this.volume() * (heavy ? 0.9 : 0.4), heavy ? 0.8 : 1);
    }
  }

  private updateAttack(dt: number, distP: number, yawToP: number) {
    const d = this.def;
    const g = this.game;
    // heavy blows wind up a little slower so they can be read and dodged
    this.attackT += dt / (d.attackTime * (!d.ranged && d.trait !== 'bomber' && this.anim.attackKind === 2 ? 1.2 : 1) * (this.enraged ? 0.75 : 1));
    if (d.trait === 'bomber') {
      this.anim.attack = Math.min(1, this.attackT);
      if (!this.attackHit && this.attackT >= 0.55) { this.attackHit = true; this.throwBomb(); }
    } else if (d.ranged) {
      this.anim.bow = Math.min(1, this.attackT / 0.7);
      this.anim.attack = -1;
      if (!this.attackHit && this.attackT >= 0.75) {
        this.attackHit = true;
        this.fireAt(g.player);
      }
    } else {
      this.anim.attack = Math.min(1, this.attackT);
      if (!this.attackHit && this.attackT >= 0.5) {
        this.attackHit = true;
        const pl = g.player;
        const reach = d.attackRange + pl.radius + 0.5;
        const ang = Math.abs(angleDiff(this.yaw, yawToP));
        if (distP < reach && ang < 1.0 && Math.abs(pl.pos.y - this.pos.y) < 2.5 && pl.indoor === this.indoor) {
          const dealt = pl.takeHit(this.damage * (this.anim.attackKind === 2 ? 1.3 : 1) * (0.85 + Math.random() * 0.3), this, this.champ === 'Blazing' ? 'fire' : d.frost && Math.random() < 0.3 ? 'frost' : 'melee');
          if (dealt > 0 && this.champ === 'Vampiric') { this.health = Math.min(this.maxHealth, this.health + dealt * 0.6); g.effects.burst(this.pos.clone().setY(this.pos.y + this.height * 0.6), 8, 0xc02060, 2, 0.5, 0, 'glows'); }
          if (dealt > 0 && d.poison) pl.poisoned = Math.max(pl.poisoned, d.poison);
          if (dealt > 0) g.audio.play(d.model === 'humanoid' ? 'hit' : 'hitFlesh', 0.7);
        } else {
          g.audio.play('swing', this.volume() * 0.6);
        }
      }
    }
    if (this.attackT >= 1) {
      this.attackT = -1;
      this.anim.attack = -1;
      this.anim.bow = -1;
      this.cooldown = d.cooldown * (0.7 + Math.random() * 0.6) * (this.enraged ? 0.5 : 1);
    }
  }

  private fireAt(target: { pos: THREE.Vector3; vel: THREE.Vector3 }) {
    const g = this.game;
    const origin = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 0.6, this.height * 0.75, Math.cos(this.yaw) * 0.6));
    const aim = target.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
    const dist = origin.distanceTo(aim);
    const speed = 38;
    const t = dist / speed;
    aim.addScaledVector(target.vel, t * 0.6);
    aim.y += 0.5 * 9.8 * 0.5 * t * t; // compensate gravity (projectiles use half gravity)
    // inaccuracy
    aim.x += (Math.random() - 0.5) * dist * 0.06;
    aim.y += (Math.random() - 0.5) * dist * 0.04;
    const dir = aim.sub(origin).normalize().multiplyScalar(speed);
    if (this.def.caster) {
      g.projectiles.spawnSpell(origin, dir.clone().normalize(), this.def.caster, this.damage, this);
      g.audio.play(this.def.caster === 'firebolt' ? 'fire' : 'frost', this.volume());
      return;
    }
    g.projectiles.spawnArrow(origin, dir, this.damage, this, false);
    g.audio.play('bowRelease', this.volume());
  }

  private special() {
    const g = this.game;
    const d = this.def;
    const pl = g.player;
    this.specialCd = 7 + Math.random() * 4;
    if (d.id === 'barrow_lord') {
      // frost nova
      g.effects.frost(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 80);
      g.effects.ring(this.pos, 0x9ad8ff, 60, 2);
      g.audio.play('frost', 1);
      if (this.distTo(pl) < 8) pl.takeHit(this.damage * 0.8, this, 'frost');
      if (!this.summoned && this.health < this.maxHealth * 0.55) {
        this.summoned = true;
        g.notify('The Hollowpeak Lord summons his servants!', 'warn');
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.spawnEnemy({ type: i === 2 ? 'skeleton_archer' : 'skeleton', x: this.pos.x + Math.cos(a) * 4, z: this.pos.z + Math.sin(a) * 4, y: this.pos.y, indoor: this.indoor, group: this.spec.group }, true);
        }
      }
    } else if (d.id === 'frostjaw' || d.id === 'frost_troll') {
      // ground slam
      this.attackT = 0; this.attackHit = true; this.anim.attackKind = 2;
      g.effects.dust(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xffffff);
      g.effects.ring(this.pos, 0xffffff, 40, 1.6);
      g.audio.play('explode', 0.8);
      if (this.distTo(pl) < 6 && pl.onGround) { pl.takeHit(this.damage * 0.9, this, 'melee'); pl.stagger = 0.6; }
    } else if (d.id === 'vessa') {
      // blink away from melee range and raise thralls
      if (this.distTo(pl) < 6) {
        g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 40, 0x9a50ff, 5, 0.6, 0, 'glows', 2);
        const a = Math.random() * Math.PI * 2;
        this.pos.set(this.home.x + Math.cos(a) * 7, this.pos.y, this.home.z + Math.sin(a) * 7);
        g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 40, 0x9a50ff, 5, 0.6, 0, 'glows', 2);
        g.audio.play('shock', 0.7);
      }
      const hpFrac = this.health / this.maxHealth;
      if ((!this.summoned && hpFrac < 0.7) || (this.summoned && hpFrac < 0.35 && !this.summoned2)) {
        if (this.summoned) this.summoned2 = true;
        this.summoned = true;
        g.notify('Vessa raises the drowned dead!', 'warn');
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.spawnEnemy({ type: i === 2 ? 'ghost' : 'zombie', x: this.pos.x + Math.cos(a) * 3.5, z: this.pos.z + Math.sin(a) * 3.5, y: this.pos.y, indoor: this.indoor, group: this.spec.group }, true);
        }
      }
      this.specialCd = 5;
    } else if (d.id === 'snagtooth') {
      if (!this.summoned && this.health < this.maxHealth * 0.6) {
        this.summoned = true;
        g.notify('Snagtooth calls his warband!', 'warn');
        g.audio.play('roar', 0.8);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.spawnEnemy({ type: i === 2 ? 'goblin_shaman' : 'goblin', x: this.pos.x + Math.cos(a) * 5, z: this.pos.z + Math.sin(a) * 5, group: this.spec.group }, true);
        }
      }
      this.specialCd = 6;
    } else if (d.id === 'malgrath') {
      // fire nova + imps
      g.effects.fire(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 80);
      g.effects.ring(this.pos, 0xff5010, 70, 2.4);
      g.audio.play('explode', 1);
      if (this.distTo(pl) < 8) pl.takeHit(this.damage * 0.7, this, 'fire');
      if (!this.summoned && this.health < this.maxHealth * 0.5) {
        this.summoned = true;
        g.notify('Malgrath tears open the Rift!', 'warn');
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.spawnEnemy({ type: 'imp', x: this.pos.x + Math.cos(a) * 5, z: this.pos.z + Math.sin(a) * 5, group: this.spec.group }, true);
        }
      }
    } else if (d.id === 'broodmother') {
      // web spit
      const origin = this.pos.clone().add(new THREE.Vector3(0, 1.2, 0));
      const dir = pl.pos.clone().add(new THREE.Vector3(0, 1, 0)).sub(origin).normalize().multiplyScalar(22);
      g.projectiles.spawnSpell(origin, dir.normalize(), 'web', this.damage * 0.5, this);
    } else if (!this.bossSpecial()) {
      this.specialCd = 99;
    }
  }

  // ------------------------------------------------------------- boss toolkit
  private get hz() { return this.game.hazards; }
  /** a few marked strikes on and around the player, leading their movement a little */
  private strikesAround(n: number, r: number, delay: number, dmgMul: number, kind: StrikeKind, spread = 5) {
    const pl = this.game.player;
    const lead = 0.6;
    const px = pl.pos.x + pl.vel.x * lead, pz = pl.pos.z + pl.vel.z * lead;
    this.hz.strike(this, px, pz, r, delay, this.damage * dmgMul, kind);
    for (let i = 1; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = spread * (0.5 + Math.random() * 0.6);
      this.hz.strike(this, px + Math.cos(a) * d, pz + Math.sin(a) * d, r, delay + i * 0.12, this.damage * dmgMul, kind);
    }
  }
  /** a line of strikes rippling out toward the player */
  private strikeLine(n: number, step: number, r: number, dmgMul: number, kind: StrikeKind, spreadAngle = 0) {
    const pl = this.game.player;
    const base = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z) + spreadAngle;
    for (let i = 1; i <= n; i++) {
      this.hz.strike(this, this.pos.x + Math.sin(base) * step * i, this.pos.z + Math.cos(base) * step * i, r, 0.55 + i * 0.12, this.damage * dmgMul, kind);
    }
  }
  /** rings of strikes centred on the boss */
  private strikeRing(n: number, radius: number, r: number, delay: number, dmgMul: number, kind: StrikeKind) {
    const off = Math.random() * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      this.hz.strike(this, this.pos.x + Math.cos(a) * radius, this.pos.z + Math.sin(a) * radius, r, delay, this.damage * dmgMul, kind);
    }
  }
  private stomp(dmgMul: number, color = 0xffc080, speed = 10, max = 16) {
    const g = this.game;
    this.attackT = 0; this.attackHit = true; this.anim.attackKind = 2;
    g.effects.dust(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xb0a080);
    g.effects.ring(this.pos, color, 40, 2);
    g.audio.play('quake', this.volume());
    g.juice.addShake(0.35 * this.volume());
    this.hz.shockwave(this, this.damage * dmgMul, speed, max, color);
  }
  private summon(types: EnemyType[], dist: number, msg?: string) {
    const g = this.game;
    if (msg) g.notify(msg, 'warn');
    types.forEach((type, i) => {
      const a = (i / types.length) * Math.PI * 2 + Math.random();
      const x = this.pos.x + Math.cos(a) * dist, z = this.pos.z + Math.sin(a) * dist;
      g.effects.burst(new THREE.Vector3(x, this.pos.y + 1, z), 20, 0x9a8a70, 3, 0.8, -1, 'puffs', 1.2);
      g.spawnEnemy({ type, x, z, y: this.pos.y, indoor: this.indoor, group: this.spec.group }, true);
    });
    for (const e of g.enemies) if (e.spec.group === this.spec.group && !e.dead && !e.alerted) e.alert();
  }
  private beginLeap(to: THREE.Vector3, dur: number) {
    this.leap.t = 0; this.leap.dur = dur;
    this.leap.from.copy(this.pos); this.leap.to.copy(to);
    // land just short of the mark so we don't end up inside the player
    const dx = to.x - this.pos.x, dz = to.z - this.pos.z, l = Math.hypot(dx, dz);
    if (l > 0.01) { const back = Math.min(l, this.radius + 0.6); this.leap.to.x -= (dx / l) * back; this.leap.to.z -= (dz / l) * back; }
    this.game.audio.play('roar', this.volume());
  }
  private updateLeap(dt: number) {
    const L = this.leap;
    L.t += dt / L.dur;
    const k = Math.min(1, L.t);
    this.pos.lerpVectors(L.from, L.to, k);
    this.pos.y += Math.sin(k * Math.PI) * (3 + L.from.distanceTo(L.to) * 0.25);
    this.yaw = Math.atan2(L.to.x - L.from.x, L.to.z - L.from.z);
    this.vel.set(0, 0, 0);
    this.anim.attackKind = 2; this.anim.attack = Math.min(0.5, k * 0.5);
    if (k >= 1) {
      L.t = -1;
      this.pos.copy(L.to);
      this.anim.attack = -1;
      this.game.effects.dust(this.pos.clone(), 0x6a6a70);
      this.cooldown = 0.8;
    }
    this.syncModel(dt);
  }
  /** lightning from the drake in flight (replaces fire breath) */
  callLightning() {
    this.strikesAround(this.phase2 ? 5 : 3, 2.4, 1.15, 0.7, 'lightning', 6);
    this.game.audio.play('shock', this.volume() * 0.5);
  }

  private onPhase2() {
    const g = this.game;
    const id = this.def.id;
    const P2: Record<string, string> = {
      storm_drake: 'The sky darkens. Vharzul calls down the storm!',
      bone_colossus: 'Bones split from the Colossus and burrow into the earth!',
      ogre_chief: 'Gorm bellows for his thralls!',
      moonhound: 'The Moonhound howls, and the pack answers!',
      weeping_bride: 'Ysmeine\'s wail splits the air!',
      oathwarden: 'The Warden\'s oath burns green. The dead answer!',
      malthas: 'Malthas raises his staff, and the tower\'s dead rise with him!',
      pale_king: 'Aurelian raises his blade to the sun!',
      rime_king: 'Hrodmar calls his oath-sworn from the ice!',
      orc_warlord: 'Ugrak roars a war cry!',
      greymaw: 'Greymaw howls for his pack!',
      giant: 'Grumbold tears a boulder from the earth!',
      mire_hag: 'Morwen curdles the bog around you!',
      smuggler_captain: 'Black Tam throws a smoke bomb!',
      ashen_reeve: 'The Reeve calls down burning ash!',
      kumiho: 'The Kumiho splits into fox-fire!',
      akaoni: 'Akaoni bellows, and the camp answers!',
      fenghuang: 'The Fenghuang\'s feathers blaze white-hot!',
      deep_maw: 'The Maw roars, and the tunnels answer!',
      balam: 'Balam roars, and the jungle answers!',
      old_ahuizotl: 'The Old Ahuizotl calls its brood from the water!',
      plumed_serpent: 'Ixcoatl spreads its wings and the sky darkens!',
    };
    if (P2[id]) g.notify(P2[id], 'warn');
    if (id === 'moonhound' || id === 'greymaw') g.audio.play('howl', this.volume() + 0.3);
    if (id === 'moonhound') { this.summon(['wolf', 'wolf', 'wolf'], 5); this.speedMul *= 1.2; }
    if (id === 'ogre_chief') this.summon(['goblin', 'goblin_bomber'], 6);
    if (id === 'deep_maw') this.summon(['giant_rat', 'giant_rat', 'giant_rat', 'goblin'], 5);
    if (id === 'greymaw') this.summon(['ice_wolf', 'ice_wolf'], 6);
    if (id === 'rime_king') this.summon(['frost_wight', 'rime_archer'], 5);
    if (id === 'orc_warlord') { this.summon(['orc_berserker', 'orc'], 5); this.enrage(); }
    if (id === 'weeping_bride') this.summon(['shade', 'shade'], 4);
    if (id === 'oathwarden') this.summon(['skeleton', 'skeleton'], 4);
    if (id === 'malthas') this.summon(['skeleton', 'skeleton_archer', 'necro_acolyte'], 6);
    if (id === 'smuggler_captain') this.smokeVanish();
    if (id === 'kumiho') this.summon(['kitsune', 'kitsune', 'kitsune'], 4);
    if (id === 'akaoni') { this.summon(['oni'], 5); this.enrage(); }
    if (id === 'balam') { this.summon(['jaguar', 'jaguar'], 6); this.enrage(); }
    if (id === 'old_ahuizotl') this.summon(['ahuizotl', 'ahuizotl', 'ahuizotl'], 5);
    if (id === 'plumed_serpent') this.summon(['eagle_warrior', 'eagle_warrior'], 7);
    this.specialCd = Math.min(this.specialCd, 1.2);
  }

  private smokeVanish() {
    const g = this.game, pl = g.player;
    g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 40, 0x4a4a4a, 4, 1.4, -0.5, 'puffs', 2.5);
    g.audio.play('shock', this.volume() * 0.5);
    const a = pl.yaw + Math.PI + (Math.random() - 0.5);
    const x = pl.pos.x + Math.sin(a) * 2.6, z = pl.pos.z + Math.cos(a) * 2.6;
    g.col.useTerrain = !this.indoor;
    if (g.col.raycast(pl.pos.x, pl.pos.y + 1, pl.pos.z, x, pl.pos.y + 1, z, 0.4) > 0.97) {
      this.pos.x = x; this.pos.z = z;
      g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 30, 0x4a4a4a, 3, 1.2, -0.5, 'puffs', 2);
      this.cooldown = 0; this.yaw = Math.atan2(pl.pos.x - x, pl.pos.z - z);
    }
  }

  /** specials for the bosses that don't have a hand-written one above; false if none */
  // ---------------------------------------------------- creatures of legend
  private cr = {
    init: false, t: 3, dormant: false, near: 0, grab: -1, hits: 0, heads: 3, cutT: -1, cutMark: 1, baseDmg: 0, pounce: false, sang: false, songT: 0,
    prop: null as THREE.Object3D | null, it: null as Interactable | null, extra: [] as THREE.Object3D[], rider: null as GLBCharacter | null,
  };

  private initCreature() {
    const C = this.cr, g = this.game, d = this.def;
    C.init = true;
    C.baseDmg = this.damage;
    if (d.creature === 'leshy') {
      C.dormant = true;
      C.prop = propObject('tree_dark', 7.5) ?? null;
      if (C.prop) { C.prop.position.copy(this.pos); C.prop.rotation.y = Math.random() * 6; g.scene.add(C.prop); }
    }
    if (d.creature === 'kelpie') {
      C.dormant = true;
      C.it = g.addInteractable({ id: `kelpie_${Math.round(this.home.x)}_${Math.round(this.home.z)}`, kind: 'npc', pos: this.pos, radius: 3.2, verb: 'Ride', name: 'Black Horse', indoor: false, enabled: true, action: () => this.kelpieGrab() });
    }
    // a few touches that make borrowed bodies read as something else
    const sculpted = this.model instanceof Beast;
    const head = sculpted ? null : (this.model as GLBCharacter).headSlot;
    if (head && d.creature === 'leshy') {
      const bark = new THREE.MeshLambertMaterial({ color: 0x4a3420 });
      for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.55 - k * 0.12, 5), bark);
        br.position.set(sd * (0.18 + k * 0.1), 0.35 + k * 0.16, -0.02);
        br.rotation.z = -sd * (0.5 + k * 0.25);
        head.add(br);
      }
      const moss = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshLambertMaterial({ color: 0x3a5a24, flatShading: true }));
      moss.position.set(0, 0.28, -0.05); moss.scale.set(1.4, 0.6, 1.2);
      head.add(moss);
    }
    if (head && d.creature === 'oni') {
      const horn = new THREE.MeshLambertMaterial({ color: d.id === 'akaoni' ? 0xd8b040 : 0xe8dcc0 });
      for (const sd of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 5), horn);
        h.position.set(sd * 0.14, 0.36, 0.05); h.rotation.z = -sd * 0.3;
        head.add(h);
      }
    }
    if (d.creature === 'kumiho') {
      // nine tails fanned out behind
      const fur = new THREE.MeshLambertMaterial({ color: 0xf4f0ff, emissive: 0x302060 });
      for (let k = 0; k < 9; k++) {
        const a = (k - 4) * 0.28;
        const t = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.5, 6), fur);
        t.position.set(Math.sin(a) * 0.4, 1.1 + Math.cos(a) * 0.3, -1.0);
        t.rotation.set(-0.9, 0, -a * 1.4);
        this.model.root.add(t);
        C.extra.push(t);
      }
    }
    if (d.creature === 'qilin') {
      C.it = g.addInteractable({ id: `qilin_${Math.round(this.home.x)}`, kind: 'npc', pos: this.pos, radius: 3.4, verb: 'Bow to', name: 'Qilin', indoor: this.indoor, enabled: true, action: () => this.qilinBlessing() });
    }
    if (head && d.creature === 'werewolf') {
      const fur = new THREE.MeshLambertMaterial({ color: 0x3a2e24, flatShading: true });
      for (const sd of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 4), fur);
        ear.position.set(sd * 0.16, 0.34, 0); ear.rotation.z = -sd * 0.25;
        head.add(ear);
      }
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 5), fur);
      snout.rotation.x = Math.PI / 2; snout.position.set(0, 0.08, 0.26);
      head.add(snout);
    }
    if (d.creature === 'hydra' && !sculpted) {
      // the extra heads, on their own long necks
      for (let i = 0; i < 6; i++) {
        const h = staticMesh('dragon', 1.9, { Dragon_Main: 0x4a6a3a, Dragon_Secondary: 0x8a9a5a, Dragon_Horn: 0x3a3020 });
        if (!h) break;
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 2.4, 6), new THREE.MeshLambertMaterial({ color: 0x4a6a3a }));
        neck.position.y = -1.1;
        h.add(neck);
        this.model.root.add(h);
        C.extra.push(h);
      }
    }
    if (d.creature === 'qilin') {
      // a single gilded horn and a mane of light
      const hd = (this.model as GLBCharacter).bone?.('Head');
      if (hd) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.45, 6), new THREE.MeshLambertMaterial({ color: 0xe8c050, emissive: 0x604010 }));
        const slot = new THREE.Group(); hd.add(slot);
        const ws = new THREE.Vector3(); hd.getWorldScale(ws); slot.scale.setScalar(1 / ws.x);
        horn.position.set(0, 0.32, 0.18); horn.rotation.x = 0.5; slot.add(horn);
      }
    }
    if (d.creature === 'dullahan' && assetsReady() && hasModel('skeleton_grunt')) {
      const rider = new GLBCharacter(RIGS.dullahan_rider);
      rider.root.position.set(0, (this.model as GLBCharacter).height * 0.5, -0.25);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
      rider.leftHand.add(lamp);
      this.model.root.add(rider.root);
      C.rider = rider;
    }
    this.setHeads(C.heads);
  }

  private resetCreature() {
    const C = this.cr;
    if (C.prop) this.game.scene.remove(C.prop);
    C.prop = null;
    if (C.it) C.it.enabled = false;
    C.it = null;
    for (const h of C.extra) this.model.root.remove(h);
    C.extra = [];
    if (C.rider) this.model.root.remove(C.rider.root);
    C.rider = null;
    Object.assign(C, { init: false, t: 3, dormant: false, near: 0, grab: -1, hits: 0, heads: 3, cutT: -1, cutMark: 1, pounce: false, sang: false });
  }

  /** the hydra hits harder with every head it has */
  private setHeads(n: number) {
    const C = this.cr;
    C.heads = n;
    if (this.def.creature !== 'hydra') return;
    this.damage = C.baseDmg * (0.7 + n * 0.12);
    (this.model as Beast).setHeads?.(n);
    C.extra.forEach((h, i) => { h.visible = i < n - 1; });
  }

  /** adjust incoming damage for creature weaknesses; returns the new amount */
  private creatureHit(dmg: number, hit: HitInfo) {
    const g = this.game, C = this.cr, d = this.def;
    const at = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.9, 0));
    const fire = hit.type === 'fire' || hit.fire > 0;
    switch (d.creature) {
      case 'werewolf': {
        const used = hit.type === 'arrow' ? g.player.inv.equipped.ammo : hit.type === 'melee' ? g.player.weapon?.id : null;
        if (used && used.includes('silver')) { dmg *= 1.8; g.effects.text(at, 'Silver!', '#d8e8ff', true, 'crit'); }
        else if (hit.type === 'melee' || hit.type === 'arrow') dmg *= 0.7;
        break;
      }
      case 'hydra':
        if (fire && C.cutT >= 0) {
          C.cutT = -1;
          g.effects.text(at, 'Cauterised!', '#ff9a40', true, 'crit');
          g.effects.burst(at, 24, 0xff8030, 4, 0.6, 8, 'sparks');
          g.audio.play('explode', 0.5);
        }
        break;
      case 'kelpie':
        if (C.grab >= 0) {
          C.hits++;
          g.effects.text(at, `${C.hits}/3`, '#ffffff');
          if (C.hits >= 3) this.kelpieRelease(true);
        }
        break;
      case 'leshy':
        if (C.dormant) this.leshyWake();
        break;
    }
    return dmg;
  }

  /** per-frame creature behaviour; true means it handled the frame on its own */
  private updateCreature(dt: number, distP: number): boolean {
    const g = this.game, pl = g.player, d = this.def, C = this.cr;
    if (!C.init) this.initCreature();
    C.t -= dt;
    const near = !pl.dead && pl.indoor === this.indoor;
    switch (d.creature) {
      case 'werewolf':
        if (C.pounce && this.leap.t < 0) {
          C.pounce = false;
          if (this.distTo(pl) < 3.2) { if (pl.takeHit(this.damage * 1.3, this, 'melee') > 0) pl.stagger = 0.6; g.juice.addShake(0.25); }
        }
        if (this.alerted && near && C.t <= 0 && distP > 5 && distP < 15 && this.attackT < 0 && this.staggerT <= 0) {
          C.t = 5.5 + Math.random() * 2;
          C.pounce = true;
          g.audio.play('howl', this.volume() * 0.7);
          this.beginLeap(pl.pos.clone(), 0.7);
          return true;
        }
        return false;

      case 'jaguar':
        // stalk, then pounce
        if (C.pounce && this.leap.t < 0) {
          C.pounce = false;
          if (this.distTo(pl) < 2.8) { if (pl.takeHit(this.damage * 1.25, this, 'melee') > 0) pl.stagger = 0.45; g.juice.addShake(0.18); }
        }
        if (this.alerted && near && C.t <= 0 && distP > 4.5 && distP < 13 && this.attackT < 0 && this.staggerT <= 0) {
          C.t = 4.5 + Math.random() * 2.5;
          C.pounce = true;
          g.audio.play('swing', this.volume() * 0.8);
          this.beginLeap(pl.pos.clone(), 0.6);
          return true;
        }
        return false;

      case 'hydra': {
        const frac = this.health / this.maxHealth;
        if (C.cutT < 0 && frac < C.cutMark - 0.13 && C.heads > 1 && !this.dead) {
          C.cutMark = frac;
          this.setHeads(C.heads - 1);
          C.cutT = 4;
          const at = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.8, 0));
          g.effects.blood(at, 30, 0x406020);
          g.effects.text(at, 'A head falls!', '#c8ff80', true);
          g.audio.play('hitFlesh', 1);
          if (!g.flags.hydraTip) { g.flags.hydraTip = true; g.notify('A head falls... burn the stump with fire before it grows back!', 'warn'); }
        }
        if (C.cutT >= 0) {
          C.cutT -= dt;
          if (C.cutT < 0 && !this.dead) {
            this.setHeads(Math.min(7, C.heads + 2));
            this.health = Math.min(this.maxHealth, this.health + this.maxHealth * 0.06);
            C.cutMark = this.health / this.maxHealth;
            g.effects.text(this.pos.clone().add(new THREE.Vector3(0, this.height, 0)), 'Two heads grow back!', '#80ff60', true);
            g.audio.play('roar', this.volume());
          }
        }
        // the heads weave on their necks
        C.extra.forEach((h, i) => {
          const a = (i - 2.5) * 0.55, rr = 1.5 + (i % 2) * 0.4;
          h.position.set(Math.sin(a) * rr, 3.2 + Math.sin(g.time * 2 + i) * 0.35 + (i % 3) * 0.3, Math.cos(a) * rr * 0.5 + 0.3);
          h.rotation.set(Math.sin(g.time * 1.6 + i) * 0.2, a * 0.6, 0);
        });
        // every head spits
        if (this.alerted && near && C.t <= 0 && distP < 24) {
          C.t = 5.5;
          this.strikesAround(C.heads, 2.2, 1.0, 0.55, 'poison', 6);
        }
        return false;
      }

      case 'basilisk':
        if (this.alerted && near && this.canSee && distP < 24) {
          const toB = Math.atan2(this.pos.x - pl.pos.x, this.pos.z - pl.pos.z);
          const looking = Math.cos(toB - (pl.camYaw + Math.PI)) > 0.8;
          if (looking && !pl.blocking) pl.stoneGaze = Math.min(1.05, pl.stoneGaze + dt * 0.75);
        }
        return false;

      case 'kelpie':
        if (C.dormant) {
          // a horse grazing alone by the water
          this.speed = 0;
          this.vel.set(0, 0, 0);
          if (near && distP < 2.6) { C.near += dt; if (C.near > 1.5) this.kelpieGrab(); } else C.near = 0;
          this.syncModel(dt);
          return true;
        }
        if (C.grab >= 0) { this.kelpieDrag(dt); return true; }
        return false;

      case 'rusalka':
        if (near && distP < 32 && distP > 2.6 && !pl.blocking && g.time - this.lastHitBy > 3 && !this.dead) {
          if (!C.sang) { C.sang = true; g.notify('A haunting song pulls you toward the water... raise your guard to cover your ears, or strike her.', 'warn'); }
          if (!this.alerted && distP < 22) this.alert();
          const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, l = Math.hypot(dx, dz) || 1;
          const k = 1.5 * dt, nx = pl.pos.x + (dx / l) * k, nz = pl.pos.z + (dz / l) * k;
          if (!g.col.pointBlocked(nx, pl.pos.y + 0.8, nz)) { pl.pos.x = nx; pl.pos.z = nz; }
          C.songT -= dt;
          if (C.songT <= 0) { C.songT = 2.6; g.audio.play('bell', 0.25 * this.volume() + 0.1); }
          if (Math.random() < dt * 4) g.effects.trail(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5), this.height * 0.9, (Math.random() - 0.5))), 0xa0f0e0);
        }
        if (near && pl.swimming && distP < 6) { g.stats.health -= 5 * dt; if (g.stats.health <= 0) pl.die(); }
        return false;

      case 'leshy':
        if (C.dormant) {
          this.model.root.visible = false;
          if (C.prop) C.prop.visible = !pl.indoor;
          if (near && distP < 6.5) this.leshyWake();
          return true;
        }
        if (this.alerted && near && C.t <= 0 && distP < 16 && this.attackT < 0) {
          C.t = 7;
          // roots burst up around your feet
          g.effects.burst(pl.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 26, 0x5a4020, 4, 0.8, 10, 'puffs');
          g.effects.text(pl.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'Rooted!', '#a0d060', true);
          g.audio.play('quake', 0.5);
          if (pl.roll) return false;
          pl.rooted = 1.8;
          pl.takeHit(this.damage * 0.35, this, 'poison');
        }
        return false;

      case 'kumiho':
        C.extra.forEach((t, k) => { t.rotation.z = -(k - 4) * 0.28 * 1.4 + Math.sin(g.time * 3 + k) * 0.12; });
        return false;

      case 'qilin': {
        // it shines, it watches, and it does not let you close unless you come gently
        if (Math.random() < dt * 6) g.effects.burst(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 2, (Math.random() - 0.5) * 1.5)), 1, 0xd8ffe0, 0.3, 1.2, -0.6, 'glows', 0.25);
        if (C.it) C.it.enabled = g.flags.qilinDay !== g.day;
        if (near && distP < 9 && pl.sprinting) { this.state = 'flee'; this.stateTimer = 3; }
        return false;
      }

      case 'dullahan':
        if (C.rider) {
          const a = defaultAnim();
          a.attack = this.anim.attack;
          C.rider.update(a, dt);
          C.rider.bone('Head')?.scale.setScalar(0.001);
        }
        return false;
    }
    return false;
  }

  private qilinBlessing() {
    const g = this.game;
    if (g.flags.qilinDay === g.day) return;
    g.flags.qilinDay = g.day;
    g.stats.addBuff({ id: 'qilin', name: 'Qilin\'s Blessing', time: 600, health: 1, magicka: 1, stamina: 1, damage: 0.1, crit: 0.05 });
    g.notify('The Qilin bows its head in return. (Qilin\'s Blessing: +10% damage, +5% critical chance, slow healing for 10 minutes)', 'level');
    g.effects.ring(this.pos, 0xc8ffd8, 50, 2);
    g.audio.play('bell', 0.9);
    g.questEvent({ type: 'location', id: 'qilin_bow' });
  }

  private leshyWake() {
    const C = this.cr, g = this.game;
    if (!C.dormant) return;
    C.dormant = false;
    if (C.prop) { g.scene.remove(C.prop); C.prop = null; }
    this.model.root.visible = true;
    g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 3, 0)), 40, 0x4a7a2a, 6, 1.2, 6, 'puffs', 2);
    g.audio.play('roar', this.volume());
    g.audio.play('quake', 0.6);
    g.juice.addShake(0.3);
    if (!g.flags.leshyTip) { g.flags.leshyTip = true; g.notify('That tree is moving! A Leshy!', 'warn'); }
    this.alert();
  }

  private kelpieGrab() {
    const C = this.cr, g = this.game;
    if (!C.dormant || this.dead) return;
    C.dormant = false;
    C.grab = 5.5;
    C.hits = 0;
    if (C.it) C.it.enabled = false;
    this.alert();
    g.audio.play('roar', 0.9);
    g.audio.play('splash', 0.7);
    g.notify('It\'s a Kelpie! It is dragging you into the lake: strike it three times to break free!', 'warn');
  }

  private kelpieDrag(dt: number) {
    const C = this.cr, g = this.game, pl = g.player;
    C.grab -= dt;
    // toward the deep water, with you tangled in its mane
    const dx = LAKE.x - this.pos.x, dz = LAKE.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
    if (l > LAKE.r * 0.55) { this.pos.x += (dx / l) * 3.2 * dt; this.pos.z += (dz / l) * 3.2 * dt; }
    this.pos.y = Math.max(this.gy(this.pos.x, this.pos.z), -0.6);
    this.yaw = Math.atan2(dx, dz);
    this.speed = 3.2;
    pl.pos.x = this.pos.x - Math.sin(this.yaw) * 1.4 + Math.cos(this.yaw) * 0.6;
    pl.pos.z = this.pos.z - Math.cos(this.yaw) * 1.4 - Math.sin(this.yaw) * 0.6;
    pl.vel.set(0, pl.vel.y, 0);
    if (this.gy(pl.pos.x, pl.pos.z) < 0) { g.stats.health -= 7 * dt; if (Math.random() < dt * 6) g.effects.splash(pl.pos.clone()); if (g.stats.health <= 0) pl.die(); }
    if (C.grab <= 0 || pl.dead) this.kelpieRelease(false);
    this.syncModel(dt);
  }

  private kelpieRelease(beaten: boolean) {
    const C = this.cr, g = this.game;
    C.grab = -1;
    if (beaten) { this.staggerFor(1.6); g.notify('You tear free of the Kelpie!', 'info'); }
    g.player.stagger = 0.3;
  }

  private bossSpecial(): boolean {
    const g = this.game, pl = g.player;
    const id = this.def.id;
    const close = this.distTo(pl) < 7;
    const p2 = this.phase2;
    switch (id) {
      case 'storm_drake':
        // on the ground: lightning rings, then a stomp
        if (close) { this.stomp(0.6, 0x9ac8ff, 11, 14); this.strikeRing(p2 ? 8 : 6, 7, 2, 1.1, 0.6, 'lightning'); }
        else this.callLightning();
        this.specialCd = p2 ? 4.5 : 6;
        return true;
      case 'bone_colossus':
        if (close && Math.random() < 0.6) this.stomp(0.75, 0xe8dcc0);
        else {
          this.strikeLine(7, 2.4, 1.6, 0.7, 'bone');
          if (p2) { this.strikeLine(6, 2.4, 1.4, 0.6, 'bone', 0.45); this.strikeLine(6, 2.4, 1.4, 0.6, 'bone', -0.45); }
        }
        this.specialCd = p2 ? 4.5 : 6.5;
        return true;
      case 'ogre_chief': case 'giant': {
        if (close) this.stomp(0.7, 0xc0a070, 9, id === 'giant' ? 18 : 15);
        else {
          const to = pl.pos.clone().add(new THREE.Vector3(pl.vel.x * 0.9, 0, pl.vel.z * 0.9));
          to.y = this.gy(to.x, to.z);
          const from = this.pos.clone().add(new THREE.Vector3(0, this.height * 0.9, 0));
          this.attackT = 0; this.attackHit = true; this.anim.attackKind = 1;
          g.hazards.lob(this, from, to, this.damage * 0.8, 3.2, 1.25);
          if (p2) for (const s of [-1, 1]) { const t2 = to.clone(); t2.x += s * 4; t2.z += s * 2; t2.y = this.gy(t2.x, t2.z); g.hazards.lob(this, from, t2, this.damage * 0.6, 2.6, 1.4); }
        }
        this.specialCd = 6 + Math.random() * 2;
        return true;
      }
      case 'moonhound': {
        // pounce: mark where you stand, leap there
        const to = pl.pos.clone();
        to.y = pl.indoor ? pl.pos.y : this.gy(to.x, to.z);
        g.hazards.strike(this, to.x, to.z, 3, 1.0, this.damage * 1.1, 'shadow');
        this.beginLeap(to, 1.0);
        if (p2) { g.hazards.pool(this, to.x, to.z, 3, 4, this.damage * 0.4, 'shadow'); }
        this.specialCd = p2 ? 3.5 : 5;
        return true;
      }
      case 'oathwarden':
        // a sweep of grave-fire down the line it faces, or a ring around it when you are close
        if (close && Math.random() < 0.5) { this.strikeRing(8, 3.5, 1.7, 1.0, 0.65, 'shadow'); this.stomp(0.45, 0x80ff9a, 9, 11); }
        else { this.strikeLine(7, 2.3, 1.5, 0.7, 'shadow'); if (p2) { this.strikeLine(6, 2.3, 1.4, 0.6, 'shadow', 0.5); this.strikeLine(6, 2.3, 1.4, 0.6, 'shadow', -0.5); } }
        this.specialCd = p2 ? 5 : 7;
        return true;
      case 'malthas': {
        const r = Math.random();
        if (r < 0.4) { this.strikeRing(10, 4.5, 1.8, 1.1, 0.6, 'shadow'); this.strikeRing(14, 9, 1.8, 1.6, 0.6, 'shadow'); if (p2) this.strikeRing(18, 13, 1.8, 2.1, 0.6, 'shadow'); }
        else if (r < 0.75) { this.strikesAround(p2 ? 5 : 3, 2.4, 1.15, 0.7, 'frost', 5); if (close) this.blink(); }
        else { this.strikeLine(8, 2.4, 1.6, 0.7, 'bone'); this.blink(); }
        this.specialCd = p2 ? 4 : 5.5;
        return true;
      }
      case 'weeping_bride':
        if (Math.random() < 0.5) { this.strikeRing(8, 4, 1.8, 1.0, 0.6, 'shadow'); this.strikeRing(12, 8, 1.8, 1.5, 0.6, 'shadow'); if (p2) this.strikeRing(16, 12, 1.8, 2.0, 0.6, 'shadow'); }
        else { this.strikesAround(p2 ? 4 : 3, 2.2, 1.1, 0.6, 'frost', 4); this.blink(); }
        this.specialCd = p2 ? 4 : 5.5;
        return true;
      case 'deep_maw':
        // it beats the cave walls and the roof comes down around you
        g.audio.play('quake', this.volume()); g.juice.addShake(0.3 * this.volume());
        this.strikesAround(p2 ? 6 : 4, 2.2, 1.3, 0.7, 'rock', 6);
        if (close) this.stomp(0.55, 0xa08a6a, 9, 12);
        this.specialCd = p2 ? 5.5 : 7.5;
        return true;
      case 'pale_king':
        this.strikesAround(p2 ? 5 : 3, 2.6, 1.2, 0.75, 'holy', 5);
        if (close) this.stomp(0.5, 0xffe08a, 10, 12);
        this.specialCd = p2 ? 5 : 7;
        return true;
      case 'rime_king':
        this.strikeLine(8, 2.2, 1.5, 0.7, 'frost');
        if (close) { g.effects.frost(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 60); this.stomp(0.5, 0x9ad8ff, 10, 12); }
        this.specialCd = p2 ? 5 : 7;
        return true;
      case 'orc_warlord':
        this.stomp(0.6, 0xd09060, 10, 14);
        this.specialCd = 7;
        return true;
      case 'greymaw': {
        const to = pl.pos.clone(); to.y = this.gy(to.x, to.z);
        g.hazards.strike(this, to.x, to.z, 2.6, 0.9, this.damage, 'frost');
        this.beginLeap(to, 0.9);
        this.specialCd = 6;
        return true;
      }
      case 'mire_hag':
        for (let i = 0; i < (p2 ? 4 : 2); i++) {
          const a = Math.random() * 6.28, d = i === 0 ? 0 : 3 + Math.random() * 4;
          g.hazards.strike(this, pl.pos.x + Math.cos(a) * d, pl.pos.z + Math.sin(a) * d, 2.6, 1.1 + i * 0.15, this.damage * 0.5, 'poison');
        }
        if (close) this.blink();
        this.specialCd = 6;
        return true;
      case 'smuggler_captain': {
        if (Math.random() < 0.5) this.smokeVanish();
        else {
          const to = pl.pos.clone(); to.y = this.gy(to.x, to.z);
          g.hazards.lob(this, this.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), to, this.damage * 0.9, 2.6, 0.9);
        }
        this.specialCd = 6;
        return true;
      }
      case 'ashen_reeve': case 'sun_warden':
        this.strikesAround(p2 ? 6 : 4, 2.2, 1.2, 0.6, id === 'sun_warden' ? 'holy' : 'fire', 6);
        this.specialCd = 6.5;
        return true;
      case 'bandit_chief':
        if (close) { this.stomp(0.45, 0xd0b090, 9, 10); this.specialCd = 7; return true; }
        return false;
      case 'balam': {
        // leap onto where you stand, then slam
        const to = pl.pos.clone(); to.y = this.gy(to.x, to.z);
        g.hazards.strike(this, to.x, to.z, 2.8, 0.9, this.damage, 'shadow');
        this.beginLeap(to, 0.85);
        this.specialCd = p2 ? 4 : 5.5;
        return true;
      }
      case 'old_ahuizotl':
        // the water bursts up in rings round you, and it surfaces behind
        this.strikesAround(p2 ? 5 : 3, 2.4, 1.1, 0.65, 'frost', 5);
        if (close || Math.random() < 0.4) this.blink();
        this.specialCd = p2 ? 4.5 : 6;
        return true;
      case 'plumed_serpent':
        if (close) this.stomp(0.6, 0x6ae0a0, 11, 14);
        this.strikesAround(p2 ? 6 : 4, 2.6, 1.2, 0.65, 'holy', 7);
        if (p2) this.callLightning();
        this.specialCd = p2 ? 4.5 : 6;
        return true;
      case 'wyvern':
        return false;
    }
    return false;
  }
}

const LEGEND_IDS = new Set(['storm_drake', 'bone_colossus', 'ogre_chief', 'moonhound', 'weeping_bride']);
const RANGED_SPECIALS = new Set(['malthas', 'oathwarden', 'balam', 'old_ahuizotl', 'plumed_serpent', 'storm_drake', 'bone_colossus', 'ogre_chief', 'giant', 'moonhound', 'weeping_bride', 'pale_king', 'rime_king', 'greymaw', 'mire_hag', 'smuggler_captain', 'ashen_reeve', 'sun_warden', 'broodmother']);

export function enemyType(id: string): id is EnemyType {
  return id in ENEMIES;
}
