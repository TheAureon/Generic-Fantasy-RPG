import * as THREE from 'three';
import { Actor } from './Actor';
import type { Game } from '../game/Game';
import { makePlayerBody, type Outfit } from '../render/Outfit';
import { item, type ItemDef } from '../data/items';
import { RACES } from '../data/skills';
import { SPELLS, type SpellId } from '../data/spells';
import { clamp, damp, dampAngle, lerp, angleDiff } from '../core/math';
import { buildItemMesh } from '../render/ItemMeshes';
import { boxGeo, mat, mesh, sphereGeo } from '../render/Materials';
import type { Enemy } from './Enemy';
import { WATER_LEVEL } from '../data/world';
import { HOTBAR_SIZE } from '../game/Inventory';

interface Attack {
  t: number;
  dur: number;
  kind: number;
  power: boolean;
  hit: boolean;
  /** 0, 1, 2 within a light-attack chain; 2 is the heavier finisher */
  chain: number;
  /** metres to step forward during the swing, and the direction */
  lunge: number;
  lungeYaw: number;
  /** the foe soft aim picked; the swing keeps tracking it until the blow lands */
  target: Enemy | null;
}

export class Player extends Actor {
  human!: Outfit;
  camYaw = Math.PI;
  camPitch = -0.15;
  view: 'first' | 'third' = 'third';
  camDist = 4.2;
  private camDistSmooth = 4.2;
  attack: Attack | null = null;
  combo = 0;
  blocking = false;
  blockStart = 0;
  casting: { t: number; spell: SpellId } | null = null;
  bowDraw = -1;
  roll: { t: number; dx: number; dz: number } | null = null;
  crouch = false;
  sprinting = false;
  /** paraglider: open with Space in mid-air */
  gliding = false;
  private glider: THREE.Group | null = null;
  private glideBank = 0;
  private glideHintShown = false;
  stagger = 0;
  lock: Enemy | null = null;
  iframes = 0;
  /** after a parry or perfect dodge, the next blow is a guaranteed critical */
  riposteT = 0;
  private perfectUsed = false;
  private lastAttackEnd = -9;
  private lastChain = -1;
  lmbHeld = 0;
  lmbConsumed = false;
  spellCd = 0;
  private fovBase = 0;
  combatTimer = 0;
  fallStartY = 0;
  aiming = false;
  dead = false;
  stepTimer = 0;
  wisp: THREE.PointLight;
  wispTime = 0;
  slowed = 0;
  /** held in place by roots or stone */
  rooted = 0;
  /** a basilisk's stare, 0..1: at 1 you turn to stone */
  stoneGaze = 0;
  poisoned = 0;
  // first-person viewmodel
  viewScene = new THREE.Scene();
  vmRoot = new THREE.Group();
  vmRight = new THREE.Group();
  vmLeft = new THREE.Group();
  vmWeapon = new THREE.Group();
  vmShield = new THREE.Group();
  vmBow = new THREE.Group();
  vmGlow: THREE.Mesh;
  vmLight = new THREE.DirectionalLight(0xffffff, 1.5);
  vmAmb = new THREE.HemisphereLight(0xffffff, 0x404040, 1);
  private bob = 0;
  eye = new THREE.Vector3();
  aimPoint = new THREE.Vector3();

  constructor(game: Game) {
    super(game);
    this.radius = 0.35;
    this.wisp = new THREE.PointLight(0xc0e8ff, 0, 22, 1.5);
    game.scene.add(this.wisp);
    // viewmodel
    this.viewScene.add(this.vmRoot, this.vmLight, this.vmAmb);
    this.vmLight.position.set(1, 2, 1);
    this.vmRoot.add(this.vmRight, this.vmLeft);
    const skin = mat(0xe0ac80);
    this.vmRight.add(mesh(boxGeo(0.09, 0.09, 0.5), skin, 0, 0, 0.2, false));
    this.vmRight.add(this.vmWeapon);
    this.vmWeapon.position.set(0, 0, -0.05);
    this.vmLeft.add(mesh(boxGeo(0.09, 0.09, 0.5), skin, 0, 0, 0.2, false));
    this.vmLeft.add(this.vmShield, this.vmBow);
    this.vmGlow = mesh(sphereGeo(0.07, 1), mat(0xff8040, { emissive: 0xff6020, transparent: 0.85 }), 0, 0.02, -0.08, false);
    this.vmLeft.add(this.vmGlow);
  }

  get stats() { return this.game.stats; }

  heightAboveGround() {
    const g = this.game;
    const ground = Math.max(g.terrain.heightAt(this.pos.x, this.pos.z), g.col.groundAt(this.pos.x, this.pos.z, this.pos.y), WATER_LEVEL);
    return this.pos.y - ground;
  }

  private updateGlider(dt: number) {
    if (!this.gliding) { if (this.glider) this.glider.visible = false; return; }
    if (!this.glider) {
      const g = new THREE.Group();
      const cloth = mat(0xb0402a, { side: THREE.DoubleSide } as never);
      const trim = mat(0xe8d8a0);
      // two angled wing panels and a centre spar
      for (const sd of [-1, 1]) {
        const w = mesh(boxGeo(1.4, 0.04, 1.15), cloth, sd * 0.68, -0.12, 0);
        w.rotation.z = sd * -0.2;
        g.add(w);
        const edge = mesh(boxGeo(1.42, 0.06, 0.06), trim, sd * 0.68, -0.1, 0.58);
        edge.rotation.z = sd * -0.2;
        g.add(edge);
        const strut = mesh(boxGeo(0.035, 1.05, 0.035), mat(0x5a3a20), sd * 0.3, -0.62, 0.1);
        strut.rotation.z = sd * 0.25;
        g.add(strut);
      }
      g.add(mesh(boxGeo(0.08, 0.08, 1.3), mat(0x5a3a20), 0, -0.02, 0));
      this.game.scene.add(g);
      this.glider = g;
    }
    const o = this.glider;
    o.visible = this.view !== 'first';
    o.position.set(this.pos.x, this.pos.y + this.height + 0.55, this.pos.z);
    o.rotation.set(-0.12, this.yaw, this.glideBank);
    void dt;
  }
  get inv() { return this.game.inv; }

  buildModel() {
    if (this.human) this.game.scene.remove(this.human.root);
    const s = this.stats;
    const race = RACES[s.race];
    this.human = makePlayerBody(s.look, race);
    this.model = this.human;
    this.height = 1.8 * race.scale;
    this.game.scene.add(this.human.root);
    (this.vmRight.children[0] as THREE.Mesh).material = mat(s.look.skin);
    (this.vmLeft.children[0] as THREE.Mesh).material = mat(s.look.skin);
    this.refreshEquipment();
  }

  get weapon(): ItemDef | null {
    const w = this.inv.equipped.weapon;
    return w ? item(w) : null;
  }
  get hasBow() { return this.weapon?.weapon?.kind === 'bow'; }

  refreshEquipment() {
    const e = this.inv.equipped;
    this.human.setWeapon(e.weapon);
    this.human.setShield(e.shield);
    this.human.setHelmet(e.head);
    this.human.setArmor(e.body);
    // viewmodel
    this.vmWeapon.clear(); this.vmShield.clear(); this.vmBow.clear();
    const w = this.weapon;
    if (w && w.weapon?.kind !== 'bow') {
      const m = buildItemMesh(w);
      m.rotation.x = -Math.PI / 2 + 0.35; // blade forward/up
      this.vmWeapon.add(m);
    }
    if (w && w.weapon?.kind === 'bow') {
      const m = buildItemMesh(w);
      m.rotation.set(0, Math.PI / 2, 0.15);
      this.vmBow.add(m);
    }
    if (e.shield) {
      const m = buildItemMesh(item(e.shield));
      m.rotation.y = -Math.PI / 2;
      m.position.set(0.05, 0, 0.1);
      this.vmShield.add(m);
    }
    // stats bonus
    const st = this.stats;
    let armor = 0, health = 0, magicka = 0, stamina = 0, magickaRegen = 0, heavy = false;
    for (const id of Object.values(e)) {
      if (!id) continue;
      const d = item(id);
      if (d.armor) { armor += d.armor.rating; magickaRegen += d.armor.magickaRegen ?? 0; if (d.armor.heavy) heavy = true; }
      if (d.shield) armor += d.shield.rating;
      if (d.bonus) { health += d.bonus.health ?? 0; magicka += d.bonus.magicka ?? 0; stamina += d.bonus.stamina ?? 0; }
      if (d.jewelry) { health += d.jewelry.health ?? 0; magicka += d.jewelry.magicka ?? 0; stamina += d.jewelry.stamina ?? 0; armor += d.jewelry.armor ?? 0; }
    }
    st.equip = { armor, health, magicka, stamina, magickaRegen, heavy };
    st.health = Math.min(st.health, st.maxHealth);
    st.magicka = Math.min(st.magicka, st.maxMagicka);
    st.stamina = Math.min(st.stamina, st.maxStamina);
  }

  get busy() { return !!this.attack || !!this.roll || !!this.casting || this.stagger > 0; }

  get carryMax() { return 250 + this.stats.maxStamina * 0.5; }
  get overEncumbered() { return this.inv.weight > this.carryMax; }

  update(dt: number) {
    const g = this.game;
    const inp = g.input;
    const st = this.stats;
    if (this.dead) {
      this.anim.dead = Math.min(1, (this.anim.dead < 0 ? 0 : this.anim.dead) + dt * 0.8);
      this.vel.set(0, this.vel.y, 0);
      this.physics(dt);
      this.syncModel(dt);
      this.updateCamera(dt);
      return;
    }
    this.combatTimer -= dt;
    this.iframes -= dt;
    if (this.riposteT > 0) this.riposteT -= dt;
    this.spellCd -= dt;
    this.stagger = Math.max(0, this.stagger - dt);
    this.slowed = Math.max(0, this.slowed - dt);
    this.rooted = Math.max(0, this.rooted - dt);
    if (this.stoneGaze >= 1) {
      this.stoneGaze = 0;
      this.rooted = 2.4; this.stagger = 2.4;
      g.notify('You are turned to stone! Look away from the basilisk.', 'warn');
      g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 30, 0x9a9a92, 3, 0.8, 8, 'puffs');
      g.audio.play('block', 1);
    }
    this.stoneGaze = Math.max(0, this.stoneGaze - dt * 0.4);

    // ---- look
    const sens = g.settings.sensitivity * 0.0022;
    if (inp.enabled && inp.locked) {
      this.camYaw -= inp.dx * sens;
      this.camPitch -= inp.dy * sens * (g.settings.invertY ? -1 : 1);
    }
    this.camPitch = clamp(this.camPitch, -1.45, 1.35);
    if (inp.enabled && inp.wheel) {
      this.camDist = clamp(this.camDist + inp.wheel * 0.6, 0, 9);
      if (this.camDist < 1) { this.view = 'first'; this.camDist = 1; }
      else if (this.view === 'first' && inp.wheel > 0) this.view = 'third';
    }
    if (inp.keyPressed('KeyV')) this.toggleView();

    // lock-on
    if (inp.keyPressed('KeyZ') || inp.mousePressed(1)) this.toggleLock();
    if (this.lock && (this.lock.dead || this.lock.distTo(this) > 30 || this.lock.indoor !== this.indoor)) this.lock = null;
    if (this.lock) {
      const ty = Math.atan2(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z) + Math.PI;
      this.camYaw = dampAngle(this.camYaw, ty, 8, dt);
      const dy = this.lock.pos.y + this.lock.model.height * 0.6 - (this.pos.y + 1.6);
      const target = Math.atan2(dy, this.lock.distTo(this)) - 0.18;
      this.camPitch = damp(this.camPitch, target, 6, dt);
    }

    // ---- actions
    const fwdYaw = this.camYaw + Math.PI; // direction the camera looks
    if (inp.keyPressed('KeyC') || inp.keyPressed('ControlLeft')) this.crouch = !this.crouch;
    if (this.swimming) this.crouch = false;

    // block / aim
    const bow = this.hasBow;
    const wantBlock = inp.mouse(2) && !bow && !this.swimming && !this.roll && !this.casting && this.stagger <= 0;
    if (wantBlock && !this.blocking) this.blockStart = g.time;
    this.blocking = wantBlock && !this.attack;
    this.aiming = inp.mouse(2) && bow;

    // attacks
    if (!this.swimming && this.stagger <= 0 && !this.roll && !this.casting) {
      if (bow) this.handleBow(dt);
      else this.handleMelee(dt);
    } else {
      if (this.bowDraw >= 0 && (this.swimming || this.roll)) this.bowDraw = -1;
    }
    if (this.attack) this.updateAttack(dt);

    // hotbar (1-5): swap weapons / use items
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      if (inp.keyPressed(`Digit${i + 1}`) && !this.attack) { this.bowDraw = -1; g.useHotbar(i); }
    }
    // spell bar (6-0): ready and cast that spell; F recasts the readied spell
    for (let i = 0; i < 5; i++) {
      if (!inp.keyPressed(`Digit${(i + 6) % 10}`)) continue;
      const id = st.spellbar[i];
      if (!id) { g.notify('No spell on that key. Assign one in the Magic tab (P).', 'warn'); continue; }
      st.activeSpell = id;
      g.ui.hud.pulseSpell(i);
      if (!this.busy && !this.swimming) this.beginCast();
    }
    if (inp.keyPressed('KeyF') && !this.busy && !this.swimming) this.beginCast();
    if (this.casting) {
      this.casting.t += dt / 0.35;
      this.anim.cast = Math.min(1, this.casting.t);
      if (this.casting.t >= 1) { this.releaseSpell(this.casting.spell); this.casting = null; this.anim.cast = -1; }
    } else this.anim.cast = -1;

    // dodge
    const wish = this.wishDir();
    const canCancel = !!this.attack && this.attack.hit && this.attack.t > 0.55 && !this.roll && !this.casting && this.stagger <= 0;
    if ((inp.keyPressed('KeyQ') || inp.keyPressed('AltLeft')) && (!this.busy || canCancel) && this.onGround && !this.swimming && st.stamina >= 15) {
      if (this.attack) { this.attack = null; this.anim.attack = -1; this.lastAttackEnd = -9; }
      this.perfectUsed = false;
      let dx = wish.x, dz = wish.z;
      if (Math.hypot(dx, dz) < 0.1) { dx = -Math.sin(fwdYaw); dz = -Math.cos(fwdYaw); }
      this.roll = { t: 0, dx, dz };
      this.iframes = 0.4;
      st.stamina -= 15;
      this.bowDraw = -1;
      this.yaw = Math.atan2(dx, dz);
      g.audio.play('jump', 0.7);
    }

    // movement
    let speed = this.crouch ? 2.3 : 4.4;
    const wantSprint = inp.key('ShiftLeft') && !this.crouch && !this.blocking && !this.aiming && this.bowDraw < 0 && st.stamina > 1 && !this.overEncumbered;
    this.sprinting = wantSprint && Math.hypot(wish.x, wish.z) > 0.1;
    if (this.sprinting) { speed = 7.4; st.stamina -= 12 * dt; }
    if (this.blocking || this.bowDraw >= 0) speed = Math.min(speed, 2.4);
    if (this.attack) speed *= 0.35;
    if (this.casting) speed *= 0.6;
    if (st.equip.heavy) speed *= 0.93;
    if (this.overEncumbered) speed = Math.min(speed, 1.8);
    if (this.slowed > 0) speed *= 0.55;
    if (this.swimming) speed = this.sprinting ? 4.5 : 3.0;
    if (this.stagger > 0) speed *= 0.2;
    if (this.rooted > 0) speed = 0;

    if (this.roll) {
      this.roll.t += dt / 0.55;
      this.anim.roll = this.roll.t;
      const rs = 9 * (1 - this.roll.t * 0.5);
      this.vel.x = this.roll.dx * rs; this.vel.z = this.roll.dz * rs;
      if (this.roll.t >= 1) { this.roll = null; this.anim.roll = -1; }
    } else if (this.attack && this.attack.lunge > 0 && this.attack.t > 0.12 && this.attack.t < 0.5 && this.onGround) {
      const a = this.attack, ls = a.lunge / (a.dur * 0.38);
      this.vel.x = Math.sin(a.lungeYaw) * ls; this.vel.z = Math.cos(a.lungeYaw) * ls;
    } else {
      this.steer(wish.x, wish.z, speed, this.onGround || this.swimming ? 12 : 2.5, dt);
    }

    if (inp.keyPressed('Space') && !this.busy) {
      if (this.onGround) { this.vel.y = 7.2; this.onGround = false; g.audio.play('jump', 0.5); st.stamina -= 4; this.crouch = false; }
      else if (this.gliding) this.gliding = false;
      else if (!this.swimming && !this.indoor && this.vel.y < 3 && this.heightAboveGround() > 2.2) {
        if (st.stamina > 4) { this.gliding = true; this.vel.y = Math.max(this.vel.y, -1.5); g.audio.play('swingHeavy', 0.6); this.bowDraw = -1; }
        else g.notify('Too tired to glide.', 'warn');
      }
    }
    if (this.gliding) {
      if (this.onGround || this.swimming || this.indoor || st.stamina <= 0 || this.dead) {
        this.gliding = false;
        if (st.stamina <= 0 && !this.onGround) g.notify('Your glider folds - out of stamina!', 'warn');
      } else {
        // float down slowly and carry forward
        let gx = wish.x, gz = wish.z;
        if (Math.hypot(gx, gz) < 0.1) { gx = -Math.sin(this.yaw + Math.PI); gz = -Math.cos(this.yaw + Math.PI); }
        const turn = angleDiff(Math.atan2(this.vel.x, this.vel.z), Math.atan2(gx, gz));
        this.glideBank = damp(this.glideBank, clamp(turn * 0.8, -0.5, 0.5), 4, dt);
        this.steer(gx, gz, 9.5, 2.2, dt);
        this.vel.y = Math.max(this.vel.y, -2.3);
        st.stamina -= 3 * dt;
        this.fallStartY = this.pos.y;
      }
    } else if (!this.onGround && !this.swimming && !this.indoor && !this.glideHintShown && this.vel.y < -6 && this.heightAboveGround() > 6) {
      this.glideHintShown = true;
      g.notify(g.touch ? 'Tap jump in mid-air to open your glider.' : 'Press Space in mid-air to open your glider.', 'info');
    }

    if (!this.onGround && !this.swimming) this.fallStartY = Math.max(this.fallStartY, this.pos.y);
    const wasAir = !this.onGround;
    this.physics(dt);
    if (wasAir && this.onGround) {
      const fall = this.fallStartY - this.pos.y;
      if (fall > 7) {
        const dmg = (fall - 7) * 7;
        this.takeDamage(dmg, null, 'fall');
        g.audio.play('land', 1);
        g.juice.shake(0.6);
      } else if (fall > 1.2) g.audio.play('land', 0.5);
      this.fallStartY = this.pos.y;
    }
    if (this.onGround || this.swimming) this.fallStartY = this.pos.y;
    if (this.swimming && !this.wasSwimming) { g.audio.play('splash', 0.8); g.effects.splash(this.pos.clone().setY(WATER_LEVEL)); }

    // facing
    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.3;
    if (this.view === 'first' || this.lock || this.attack || this.blocking || this.bowDraw >= 0 || this.aiming || this.casting) {
      this.yaw = dampAngle(this.yaw, fwdYaw, this.view === 'first' ? 40 : 14, dt);
    } else if (moving && !this.roll) {
      this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 10, dt);
    }

    // footsteps
    if (this.onGround && this.speed > 1) {
      this.stepTimer -= dt * this.speed;
      if (this.stepTimer <= 0) {
        this.stepTimer = 1.6;
        const snow = !this.indoor && g.terrain.biomeAt(this.pos.x, this.pos.z).snow > 0.5;
        const onBoards = !this.indoor && this.pos.y > g.terrain.heightAt(this.pos.x, this.pos.z) + 0.25;
        g.audio.play(this.indoor ? 'stepStone' : onBoards ? 'stepWood' : snow ? 'stepSnow' : 'step', this.crouch ? 0.25 : 0.55);
        if (this.sprinting && !this.indoor) g.effects.dust(this.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), snow ? 0xffffff : 0xb0a080);
      }
    }

    // sneaking skill
    if (this.crouch && this.speed > 0.5) {
      const near = g.enemies.some((e) => !e.dead && !e.alerted && e.distTo(this) < 18);
      if (near) st.useSkill('sneak', dt * 0.35);
    }

    // poison
    if (this.poisoned > 0) {
      this.poisoned -= dt;
      st.health -= 2.5 * dt;
      if (st.health <= 0) this.die();
    }

    // stats regen
    st.tick(dt, this.combatTimer > 0, this.sprinting || this.gliding, this.blocking);
    this.updateGlider(dt);

    // wisplight
    if (this.wispTime > 0) {
      this.wispTime -= dt;
      this.wisp.intensity = Math.min(1, this.wispTime) * 30;
      this.wisp.position.set(this.pos.x + Math.sin(g.time * 1.3) * 0.8, this.pos.y + 2.6 + Math.sin(g.time * 2) * 0.2, this.pos.z + Math.cos(g.time * 1.3) * 0.8);
    } else if (this.indoor) {
      // carried lantern glow in dark places
      this.wisp.intensity = 4;
      this.wisp.color.setHex(0xffb070);
      this.wisp.position.set(this.pos.x - Math.sin(this.yaw) * 0.6, this.pos.y + 2.6, this.pos.z - Math.cos(this.yaw) * 0.6);
    } else this.wisp.intensity = 0;
    if (this.wispTime > 0) this.wisp.color.setHex(0xc0e8ff);

    this.anim.block = this.blocking;
    this.anim.crouch = this.crouch;
    this.anim.bow = this.bowDraw >= 0 ? this.bowDraw : this.aiming ? 0 : -1;
    this.anim.stagger = this.stagger > 0 ? Math.min(1, this.stagger * 2) : 0;
    this.syncModel(dt);
    this.human.root.visible = this.view === 'third';
    this.updateCamera(dt);
    this.updateViewmodel(dt);
  }

  wishDir() {
    const inp = this.game.input;
    let f = 0, s = 0;
    if (inp.key('KeyW') || inp.key('ArrowUp')) f += 1;
    if (inp.key('KeyS') || inp.key('ArrowDown')) f -= 1;
    if (inp.key('KeyA') || inp.key('ArrowLeft')) s -= 1;
    if (inp.key('KeyD') || inp.key('ArrowRight')) s += 1;
    const st = inp.stick();
    f += st.y; s += st.x;
    const yaw = this.camYaw + Math.PI;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // right vector (camera looks along f; right = f x up)
    const rx = -fz, rz = fx;
    let x = fx * f + rx * s, z = fz * f + rz * s;
    // keys give full length; the touch stick can be part-way for walking
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    return { x, z };
  }

  toggleView() {
    this.view = this.view === 'first' ? 'third' : 'first';
    if (this.view === 'third' && this.camDist < 2) this.camDist = 4.2;
  }

  toggleLock() {
    if (this.lock) { this.lock = null; return; }
    let best: Enemy | null = null, bestScore = 1e9;
    const fwd = this.camYaw + Math.PI;
    for (const e of this.game.enemies) {
      if (e.dead || e.indoor !== this.indoor) continue;
      const d = e.distTo(this);
      if (d > 25) continue;
      const a = Math.abs(angleDiff(fwd, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z)));
      if (a > 1.2) continue;
      const score = d + a * 10;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    this.lock = best;
  }

  // ------------------------------------------------------------------ melee
  private handleMelee(dt: number) {
    const inp = this.game.input;
    if (inp.mousePressed(0)) { this.lmbHeld = 0; this.lmbConsumed = false; }
    if (inp.mouse(0) && !this.lmbConsumed) {
      this.lmbHeld += dt;
      if (this.lmbHeld > 0.28 && !this.attack && !this.blocking) {
        this.lmbConsumed = true;
        this.startAttack(true);
      }
    }
    if (inp.mouseReleased(0) && !this.lmbConsumed) {
      this.lmbConsumed = true;
      if (!this.attack && !this.blocking) this.startAttack(false);
      else if (this.attack && this.attack.t > 0.3 && !this.attack.power) this.queued = true;
    }
    if (this.queued && !this.attack) { this.queued = false; this.startAttack(false); }
  }
  private queued = false;

  private startAttack(power: boolean) {
    const st = this.stats;
    const w = this.weapon?.weapon;
    const cost = power ? (w?.twoHanded ? 30 : 22) : 0;
    if (power && st.stamina < 5) power = false;
    st.stamina = Math.max(0, st.stamina - cost);
    let speed = w ? w.speed : 1.4;
    if (w && !w.twoHanded && st.has('swift_strikes')) speed *= 1.2;
    // light attacks chain into a three-hit string if pressed soon after the last one
    const chain = power ? 0 : this.game.time - this.lastAttackEnd < 0.5 ? (this.lastChain + 1) % 3 : 0;
    const finisher = chain === 2;
    const dur = (power ? 0.95 : finisher ? 0.72 : 0.6) / speed;
    this.combo = chain === 1 ? 1 : 0;
    const kind = power || finisher ? 2 : w?.kind === 'dagger' ? 3 : this.combo;
    // soft aim: turn toward the nearest foe roughly in front, and step into the blow
    let aimYaw = this.view === 'first' ? this.camYaw + Math.PI : this.yaw;
    let lunge = power || finisher ? 0.9 : 0.45;
    let target: Enemy | null = null;
    if (this.view === 'third' && !w?.bolt) {
      const wd = this.wishDir();
      const look = !this.lock && Math.hypot(wd.x, wd.z) > 0.1 ? Math.atan2(wd.x, wd.z) : this.yaw;
      let best: Enemy | null = this.lock, bestScore = Infinity;
      if (!best) for (const e of this.game.enemies) {
        if (e.dead || e.indoor !== this.indoor || e.def.passive) continue;
        const d = e.distTo(this);
        if (d > 5.5) continue;
        const ang = Math.abs(angleDiff(look, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z)));
        if (ang > 1.4) continue;
        const score = d + ang * 2.5;
        if (score < bestScore) { bestScore = score; best = e; }
      }
      if (best && best.distTo(this) < 6) {
        aimYaw = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
        this.yaw = aimYaw;
        target = best;
        lunge = clamp(best.distTo(this) - best.radius - this.radius - (w ? w.reach * 0.55 : 0.8), 0, power || finisher ? 2.2 : 1.6);
      }
    }
    this.attack = { t: 0, dur, kind, power, hit: false, chain, lunge, lungeYaw: aimYaw, target };
    this.lastChain = chain;
    this.anim.attackKind = kind;
    this.combatTimer = 4;
    this.game.audio.play(power || w?.twoHanded ? 'swingHeavy' : 'swing', 0.8);
  }

  private updateAttack(dt: number) {
    const a = this.attack!;
    a.t += dt / a.dur;
    this.anim.attack = Math.min(1, a.t);
    if (a.target && !a.hit && !a.target.dead && this.view === 'third') {
      const ty = Math.atan2(a.target.pos.x - this.pos.x, a.target.pos.z - this.pos.z);
      this.yaw = dampAngle(this.yaw, ty, 18, dt);
      a.lungeYaw = this.yaw;
    }
    if (!a.hit && a.t >= 0.45) {
      a.hit = true;
      this.meleeHit(a);
    }
    if (a.t >= 1) { this.attack = null; this.anim.attack = -1; this.lastAttackEnd = this.game.time; }
  }

  /** chance to land a critical hit: 5% base, more from gear, skills and luck blessings */
  critChance(weaponCrit = 0) {
    const st = this.stats;
    return 0.05 + weaponCrit + (st.blessing === 'thief' ? 0.05 : 0) + st.buffSum('crit');
  }

  private meleeHit(a: Attack) {
    const g = this.game;
    const st = this.stats;
    const wDef = this.weapon;
    const w = wDef?.weapon;
    if (w?.bolt) {
      // staves fire a spell bolt instead of striking
      const origin = this.handPos();
      const dir = this.aimPoint.clone().sub(origin).normalize();
      let dmg = w.damage * (1 + (st.skill('destruction') - 15) * 0.012) * (a.power ? 1.8 : 1) * (st.has('pyromancer') ? 1.3 : 1);
      if (st.blessing === 'mage') dmg *= 1.15;
      g.projectiles.spawnSpell(origin, dir, w.bolt, dmg + (w.frost ?? 0) + (w.fire ?? 0), 'player');
      g.audio.play(w.bolt === 'firebolt' ? 'fire' : 'frost', 0.7);
      this.combatTimer = 4;
      return;
    }
    const reach = (w ? w.reach : 1.6) + 0.3;
    const facing = this.view === 'first' ? this.camYaw + Math.PI : this.yaw;
    const finisher = a.chain === 2 && !a.power;
    const riposte = this.riposteT > 0;
    // the swing's arc of light
    const arcColor = w?.fire ? 0xff9a50 : w?.holy ? 0xffe08a : w?.frost ? 0x9ae0ff : riposte ? 0xffd860 : 0xdfe6f0;
    const arcAt = this.pos.clone().add(new THREE.Vector3(0, a.kind === 2 ? 1.0 : 1.15, 0));
    if (a.kind === 3) this.game.effects.slash(arcAt, facing, 0, reach * 0.9, arcColor, 1, 0.12);
    else this.game.effects.slash(arcAt, facing, a.kind === 2 ? 1.45 : a.kind === 1 ? -0.25 : 0.75, reach * 0.95, arcColor, a.kind === 1 ? -1 : 1, a.power || finisher ? 0.26 : 0.18);
    let any = false, anyCrit = false;
    for (const e of g.enemies) {
      if (e.dead || e.indoor !== this.indoor) continue;
      const d = e.distTo(this) - e.radius;
      if (d > reach) continue;
      if (Math.abs(e.pos.y - this.pos.y) > 2.5 + e.model.height * 0.5) continue;
      const ang = Math.abs(angleDiff(facing, Math.atan2(e.pos.x - this.pos.x, e.pos.z - this.pos.z)));
      if (ang > (d < 0.8 ? 1.6 : 1.05)) continue;
      const skillId = w ? w.skill : 'oneHanded';
      let dmg = (w ? w.damage : 4) * (1 + (st.skill(skillId) - 15) * 0.012);
      if (w && !w.twoHanded && st.has('blade_adept')) dmg *= 1.25;
      if (w?.twoHanded && st.has('heavy_hitter')) dmg *= 1.25;
      if (a.power) dmg *= 2 * (st.has('devastating_blow') ? 1.5 : 1);
      else if (finisher) dmg *= 1.45;
      if (st.blessing === 'warrior') dmg *= 1.15;
      dmg *= 1 + st.buffSum('damage');
      const sneak = !e.alerted && this.crouch;
      if (sneak) dmg *= st.has('assassin') ? 5 : 3;
      const fire = (w?.fire ?? 0) + (e.def.undead ? w?.holy ?? 0 : 0);
      // RNG: a little damage spread, and critical hits
      dmg *= 0.88 + Math.random() * 0.24;
      const crit = !sneak && (riposte || Math.random() < this.critChance(w?.crit));
      if (crit) dmg *= 1.75;
      const dealt = e.takeDamage(dmg, { type: 'melee', power: a.power || finisher, sneak, fire, from: this.pos, crit });
      if (crit) anyCrit = true;
      if (w?.leech && dealt > 0) { st.health = Math.min(st.maxHealth, st.health + dealt * w.leech); g.effects.heal(this.pos); }
      st.useSkill(skillId, (a.power ? 2.2 : 1.4) * (e.def.boss ? 1.5 : 1));
      if (sneak) st.useSkill('sneak', 4);
      any = true;
    }
    if (g.breakables.hitArc(this.pos, facing, reach, this.indoor) > 0) any = true;
    if (any && riposte) { this.riposteT = 0; g.effects.text(this.pos.clone().add(new THREE.Vector3(0, 2.4, 0)), 'Riposte!', '#ffd860', true, 'crit'); }
    if (any) g.juice.meleeHit(a.power || finisher, anyCrit);
  }

  // ------------------------------------------------------------------- bow
  private handleBow(dt: number) {
    const g = this.game;
    const inp = g.input;
    const st = this.stats;
    if (inp.mousePressed(0) && this.bowDraw < 0) {
      if (!this.inv.equipped.ammo || this.inv.count(this.inv.equipped.ammo) <= 0) {
        this.inv.autoAmmo();
        if (!this.inv.equipped.ammo) { g.notify('You have no arrows.', 'warn'); return; }
      }
      this.bowDraw = 0;
      g.audio.play('bowDraw', 0.6);
    }
    if (this.bowDraw >= 0) {
      const drawTime = 0.9 / (this.weapon?.weapon?.speed ?? 1) * (st.has('quick_draw') ? 0.65 : 1);
      this.bowDraw = Math.min(1, this.bowDraw + dt / drawTime);
      if (!inp.mouse(0)) {
        if (this.bowDraw > 0.2) this.fireArrow(this.bowDraw);
        this.bowDraw = -1;
      }
    }
  }

  private fireArrow(power: number) {
    const g = this.game;
    const st = this.stats;
    const ammo = this.inv.equipped.ammo!;
    this.inv.remove(ammo, 1);
    const w = this.weapon!.weapon!;
    let dmg = (w.damage + (item(ammo).ammoDamage ?? 0)) * (0.3 + 0.7 * power) * (1 + (st.skill('archery') - 15) * 0.012);
    if (st.has('steady_aim')) dmg *= 1.25;
    if (st.blessing === 'thief') dmg *= 1.1;
    const origin = this.handPos();
    const dir = this.aimPoint.clone().sub(origin).normalize();
    g.projectiles.spawnArrow(origin, dir.multiplyScalar(25 + 45 * power), dmg, 'player', this.crouch);
    g.audio.play('bowRelease', 0.8);
    this.combatTimer = 4;
  }

  // ----------------------------------------------------------------- spells
  private beginCast() {
    const g = this.game;
    const st = this.stats;
    const id = st.activeSpell;
    if (!id) { g.notify('You have not learned any spells.', 'warn'); return; }
    const def = SPELLS[id];
    let cost = def.cost;
    if (def.school === 'destruction' && st.has('efficient_casting')) cost *= 0.7;
    if (this.spellCd > 0) return;
    if (st.magicka < cost) { g.notify('Not enough magicka.', 'warn'); g.ui.hud.flashBar('magicka'); return; }
    st.magicka -= cost;
    this.casting = { t: 0, spell: id };
    this.spellCd = def.cooldown;
    g.audio.play('cast', 0.6);
    this.human.castGlowColor(def.color);
    (this.vmGlow.material as THREE.MeshLambertMaterial).emissive.setHex(def.color);
  }

  handPos() {
    if (this.view === 'first') {
      return this.eye.clone().add(new THREE.Vector3(0.25, -0.25, -0.5).applyQuaternion(this.game.camera.quaternion));
    }
    const fwd = this.yaw;
    return new THREE.Vector3(this.pos.x + Math.sin(fwd) * 0.6 - Math.cos(fwd) * 0.25, this.pos.y + 1.4 * (this.height / 1.8), this.pos.z + Math.cos(fwd) * 0.6 + Math.sin(fwd) * 0.25);
  }

  private releaseSpell(id: SpellId) {
    const g = this.game;
    const st = this.stats;
    const def = SPELLS[id];
    const mult = (1 + (st.skill(def.school) - 15) * 0.012) * (st.blessing === 'mage' ? 1.15 : 1);
    this.combatTimer = def.school === 'destruction' ? 4 : this.combatTimer;
    switch (id) {
      case 'firebolt':
      case 'frostspike': {
        const origin = this.handPos();
        const dir = this.aimPoint.clone().sub(origin).normalize();
        const dmg = def.damage! * mult * (st.has('pyromancer') ? 1.3 : 1);
        g.projectiles.spawnSpell(origin, dir, id, dmg, 'player');
        g.audio.play(id === 'firebolt' ? 'fire' : 'frost', 0.8);
        break;
      }
      case 'lightning': {
        const dmg = def.damage! * mult * (st.has('pyromancer') ? 1.3 : 1);
        g.projectiles.chainLightning(this.handPos(), this.camYaw + Math.PI, this.camPitch, dmg);
        g.audio.play('shock', 0.9);
        break;
      }
      case 'heal': {
        const amt = def.heal! * mult * (st.has('mender') ? 1.5 : 1);
        st.health = Math.min(st.maxHealth, st.health + amt);
        g.effects.heal(this.pos);
        g.audio.play('heal', 0.8);
        st.useSkill('restoration', 3);
        break;
      }
      case 'stoneskin':
        st.addBuff({ id: 'stoneskin', name: 'Stoneskin', time: 60, armor: 40 });
        g.effects.ring(this.pos, 0xb0a080, 40, 1);
        g.audio.play('heal', 0.6);
        st.useSkill('restoration', 4);
        break;
      case 'holylight': {
        const heal = def.heal! * (st.has('mender') ? 1.5 : 1);
        st.health = Math.min(st.maxHealth, st.health + heal);
        g.effects.ring(this.pos, 0xfff0a0, 70, 2.2);
        g.effects.heal(this.pos);
        g.audio.play('heal', 0.9);
        let hits = 0;
        for (const e of g.enemies) {
          if (e.dead || !e.def.undead || e.indoor !== this.indoor || e.distTo(this) > 9) continue;
          e.takeDamage(def.damage! * mult, { type: 'fire', power: false, sneak: false, fire: 0, from: this.pos });
          hits++;
        }
        st.useSkill('restoration', 3 + hits);
        break;
      }
      case 'wisplight':
        this.wispTime = 120;
        g.audio.play('heal', 0.5);
        st.useSkill('restoration', 2);
        break;
    }
  }

  // -------------------------------------------------------------- damage in
  /** Returns damage actually taken. */
  takeHit(amount: number, attacker: Enemy | null, type: 'melee' | 'arrow' | 'fire' | 'frost' | 'shock' | 'poison' = 'melee'): number {
    const g = this.game;
    const st = this.stats;
    if (this.dead) return 0;
    if (this.iframes > 0 && type !== 'poison') {
      if (this.roll && attacker && !this.perfectUsed && (type === 'melee' || type === 'arrow')) {
        // a last-moment dodge: time slows and the next blow is a guaranteed critical
        this.perfectUsed = true;
        this.riposteT = 1.8;
        st.stamina = Math.min(st.maxStamina, st.stamina + 12);
        g.juice.slowMo(0.9, 0.22);
        g.juice.punchFov(4);
        g.audio.play('dodge', 0.9);
        g.effects.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 14, 0xbfe0ff, 3, 0.5, 0, 'glows');
        g.effects.text(this.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'Perfect dodge!', '#bfe0ff', true, 'crit');
      } else g.effects.text(this.pos.clone().add(new THREE.Vector3(0, 2, 0)), 'Dodged', '#9ad');
      return 0;
    }
    this.combatTimer = 5;
    // blocking
    const src = attacker ? attacker.pos : null;
    const fromFront = src ? this.angleTo(src) < 1.3 : true;
    if (this.blocking && fromFront && (type === 'melee' || type === 'arrow')) {
      const parryWin = st.has('perfect_parry') ? 0.4 : 0.22;
      if (type === 'melee' && g.time - this.blockStart < parryWin) {
        g.audio.play('parry', 1);
        g.effects.hitSparks(this.handPos());
        g.effects.text(this.pos.clone().add(new THREE.Vector3(0, 2.2, 0)), 'Parry!', '#ffd860', true);
        if (attacker) {
          attacker.staggerFor(1.4);
          if (st.has('perfect_parry')) attacker.takeDamage(amount * 0.75, { type: 'melee', power: false, sneak: false, fire: 0, from: this.pos });
        }
        st.useSkill('block', 4);
        this.riposteT = 1.8;
        g.juice.parry(this.handPos());
        return 0;
      }
      const shield = this.inv.equipped.shield ? item(this.inv.equipped.shield).shield! : null;
      let factor = shield ? shield.block : 0.45;
      factor *= 1 + (st.skill('block') - 15) * 0.005;
      if (st.has('shield_wall')) factor *= 1.2;
      factor = Math.min(0.95, factor);
      const blocked = amount * factor;
      amount -= blocked;
      st.stamina -= blocked * 0.9;
      st.useSkill('block', 1.6);
      g.audio.play('block', 0.9);
      g.effects.hitSparks(this.handPos());
      if (st.stamina <= 0) { st.stamina = 0; this.blocking = false; this.stagger = 0.8; g.notify('Guard broken!', 'warn'); }
    }
    // armour
    if (type !== 'poison') {
      const ar = st.armorRating;
      amount *= 1 - Math.min(0.8, ar / (ar + 90));
      if (st.has('unyielding')) amount *= 0.85;
      if (ar > 5) st.useSkill('armor', 0.8);
    }
    if (this.game.inv.equipped.amulet === 'amulet_ember' && type === 'fire') amount *= 0.5;
    if (type === 'frost') { st.stamina = Math.max(0, st.stamina - amount * 0.8); this.slowed = 2; }
    // a boss near your level can hurt badly, but never takes more than 40% of your health in one blow
    if (attacker?.def.boss && attacker.level - st.level < 4) amount = Math.min(amount, st.maxHealth * 0.4);
    amount = Math.max(0.5, amount);
    st.health -= amount;
    this.gliding = false;
    this.flash = 1;
    g.juice.playerHurt(amount / st.maxHealth);
    g.audio.play('hurt', 0.7);
    g.effects.blood(this.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), 6);
    g.ui.hud.damageFlash(amount / st.maxHealth);
    if (src) g.ui.hud.hurtDir(-angleDiff(this.camYaw + Math.PI, Math.atan2(src.x - this.pos.x, src.z - this.pos.z)));
    if (attacker && attacker.def.boss && type === 'melee' && amount > st.maxHealth * 0.15 && !st.has('unyielding')) this.stagger = 0.4;
    if (st.health <= 0) this.die();
    return amount;
  }

  takeDamage(amount: number, _src: null, type: 'fall') {
    void type;
    const st = this.stats;
    st.health -= amount;
    this.flash = 1;
    this.game.ui.hud.damageFlash(amount / st.maxHealth);
    if (st.health <= 0) this.die();
  }

  die() {
    if (this.dead) return;
    // in the Pit, a killing blow means you yield instead
    if (this.game.arena?.yieldInstead()) return;
    this.dead = true;
    this.stats.health = 0;
    this.anim.dead = 0;
    this.attack = null; this.casting = null; this.bowDraw = -1;
    this.view = 'third';
    this.camDist = 5;
    this.game.audio.play('death', 1);
    this.game.onPlayerDeath();
  }

  revive() {
    this.dead = false;
    this.anim.dead = -1;
    this.stats.fullRestore();
    this.poisoned = 0;
    this.slowed = 0;
  }

  // ----------------------------------------------------------------- camera
  updateCamera(dt: number) {
    const g = this.game;
    const cam = g.camera;
    const headY = this.pos.y + 1.62 * (this.height / 1.8) - (this.crouch ? 0.45 : 0) - (this.swimming ? 0.6 : 0);
    const fwdX = Math.sin(this.camYaw + Math.PI) * Math.cos(this.camPitch);
    const fwdZ = Math.cos(this.camYaw + Math.PI) * Math.cos(this.camPitch);
    const fwdY = Math.sin(this.camPitch);
    if (this.view === 'first') {
      this.bob += this.speed * dt * 1.8 * (this.onGround ? 1 : 0);
      const by = Math.sin(this.bob * 2) * 0.04 * Math.min(1, this.speed / 4);
      let ry = 0;
      if (this.roll) ry = -Math.sin(this.roll.t * Math.PI) * 0.5;
      this.eye.set(this.pos.x, headY + by + ry, this.pos.z);
      cam.position.copy(this.eye);
    } else {
      this.camDistSmooth = damp(this.camDistSmooth, this.camDist * (this.aiming || this.bowDraw >= 0 ? 0.55 : 1), 6, dt);
      const pivot = _p.set(this.pos.x, headY + 0.15, this.pos.z);
      // over the shoulder offset to the right
      const rx = Math.cos(this.camYaw + Math.PI), rz = -Math.sin(this.camYaw + Math.PI);
      const shoulder = this.aiming || this.bowDraw >= 0 ? 0.75 : 0.45;
      pivot.x -= rx * shoulder; pivot.z -= rz * shoulder;
      const d = this.camDistSmooth;
      let tx = pivot.x - fwdX * d, ty = pivot.y - fwdY * d, tz = pivot.z - fwdZ * d;
      g.col.useTerrain = !this.indoor;
      const f = g.col.raycast(pivot.x, pivot.y, pivot.z, tx, ty, tz, 0.3);
      const fd = Math.max(0.6, d * f - 0.25);
      tx = pivot.x - fwdX * fd; ty = pivot.y - fwdY * fd; tz = pivot.z - fwdZ * fd;
      if (!this.indoor) ty = Math.max(ty, g.terrain.heightAt(tx, tz) + 0.35);
      cam.position.set(tx, ty, tz);
      this.eye.copy(pivot);
    }
    const look = _l.set(cam.position.x + fwdX, cam.position.y + fwdY, cam.position.z + fwdZ);
    if (this.dead) {
      cam.position.set(this.pos.x + 3, this.pos.y + 3.5, this.pos.z + 3);
      look.copy(this.pos);
    }
    cam.lookAt(look);
    // trauma shake: smooth layered sines instead of per-frame jitter, so it reads as a jolt, not noise
    const sh = g.juice.shakeAmount();
    if (sh > 0) {
      const t = g.time * 31;
      const n = (o: number) => Math.sin(t + o) * 0.6 + Math.sin(t * 2.17 + o * 1.7) * 0.3 + Math.sin(t * 4.3 + o * 3.1) * 0.1;
      cam.rotateX(n(0) * sh * 0.035);
      cam.rotateY(n(11) * sh * 0.035);
      cam.rotateZ(n(23) * sh * 0.06);
      cam.position.x += n(37) * sh * 0.1;
      cam.position.y += n(51) * sh * 0.1;
    }
    const targetFov = g.settings.fov * (this.aiming && (this.bowDraw >= 0 || this.view === 'first') ? 0.6 : this.sprinting ? 1.06 : 1);
    if (!this.fovBase) this.fovBase = cam.fov;
    this.fovBase = damp(this.fovBase, targetFov, 8, dt);
    cam.fov = this.fovBase + g.juice.fovKick;
    cam.updateProjectionMatrix();
    // aim point (crosshair ray)
    const ox = cam.position.x, oy = cam.position.y, oz = cam.position.z;
    const dir = _d.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const maxD = 80;
    const t = g.col.raycast(ox, oy, oz, ox + dir.x * maxD, oy + dir.y * maxD, oz + dir.z * maxD, 1.0);
    let hitD = t * maxD;
    for (const e of g.enemies) {
      if (e.dead || e.indoor !== this.indoor) continue;
      const c = _c.copy(e.pos); c.y += e.model.height * 0.55;
      const oc = c.sub(cam.position);
      const proj = oc.dot(dir);
      if (proj < 0 || proj > hitD) continue;
      const perp = oc.addScaledVector(dir, -proj).length();
      if (perp < e.radius + 0.4) hitD = proj;
    }
    this.aimPoint.copy(cam.position).addScaledVector(dir, Math.max(3, hitD));
  }

  private updateViewmodel(dt: number) {
    const fp = this.view === 'first' && !this.dead;
    this.vmRoot.visible = fp;
    if (!fp) return;
    const cam = this.game.camera;
    this.vmRoot.position.copy(cam.position);
    this.vmRoot.quaternion.copy(cam.quaternion);
    const t = this.game.time;
    const mv = Math.min(1, this.speed / 5);
    const bx = Math.sin(this.bob) * 0.015 * mv, by = Math.abs(Math.cos(this.bob)) * 0.02 * mv + Math.sin(t * 1.5) * 0.004;
    const R = this.vmRight, L = this.vmLeft;
    // defaults
    R.position.set(0.32 + bx, -0.32 + by, -0.55);
    R.rotation.set(0.15, 0, 0);
    L.position.set(-0.32 + bx, -0.36 + by, -0.55);
    L.rotation.set(0.15, 0, 0);
    this.vmShield.visible = !!this.inv.equipped.shield;
    this.vmGlow.visible = !!this.casting || (this.stats.activeSpell !== null && !this.inv.equipped.shield && !this.hasBow);
    this.vmGlow.scale.setScalar(this.casting ? 1.2 + this.casting.t : 0.45 + Math.sin(t * 6) * 0.06);
    L.visible = !!this.inv.equipped.shield || this.vmGlow.visible || this.hasBow;
    if (this.attack) {
      const p = this.attack.t;
      const wind = p < 0.35 ? p / 0.35 : 1;
      const strike = p < 0.35 ? 0 : p < 0.6 ? (p - 0.35) / 0.25 : 1;
      const rec = p > 0.6 ? (p - 0.6) / 0.4 : 0;
      const k = this.attack.kind;
      if (k === 3) {
        const f = Math.sin(Math.min(1, p / 0.7) * Math.PI);
        R.position.z -= f * 0.35; R.rotation.x = 0.1 - f * 0.3;
      } else if (k === 2) {
        R.rotation.x = lerp(lerp(0.15, 1.3, wind), -1.2, strike) * (1 - rec) + 0.15 * rec;
        R.position.y += 0.15 * wind * (1 - strike);
        R.position.x -= 0.15 * strike * (1 - rec);
      } else {
        const dirS = k === 0 ? 1 : -1;
        R.rotation.z = lerp(lerp(0, 0.9 * dirS, wind), -1.0 * dirS, strike) * (1 - rec);
        R.rotation.y = lerp(lerp(0, -0.6 * dirS, wind), 0.9 * dirS, strike) * (1 - rec);
        R.position.x -= 0.25 * strike * (1 - rec) * dirS;
      }
    }
    if (this.blocking) {
      if (this.inv.equipped.shield) { L.position.set(-0.12, -0.25, -0.5); L.rotation.set(0, 0.3, 0); }
      else { R.position.set(0.05, -0.2, -0.5); R.rotation.set(0.2, 0, 1.3); }
    }
    if (this.hasBow) {
      L.position.set(-0.12, -0.12, -0.6);
      L.rotation.set(0, 0, 0);
      const d = Math.max(0, this.bowDraw);
      R.position.set(-0.05, -0.12, -0.55 + d * 0.3);
      R.rotation.set(0, 0, 0);
      R.visible = this.bowDraw >= 0;
    } else R.visible = true;
    if (this.casting) {
      L.position.z -= Math.sin(this.casting.t * Math.PI) * 0.2;
      L.position.x += 0.1;
    }
    if (this.stagger > 0) { R.rotation.x -= 0.4; L.rotation.x -= 0.4; }
    const day = this.indoor ? 0.35 : 0.4 + this.game.sky.daylight * 0.8;
    this.vmLight.intensity = 1.2 * day;
    this.vmAmb.intensity = 0.8 * day;
    void dt;
  }
}

const _p = new THREE.Vector3();
const _l = new THREE.Vector3();
const _d = new THREE.Vector3();
const _c = new THREE.Vector3();
