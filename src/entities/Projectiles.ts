import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Enemy } from './Enemy';
import { boxGeo, coneGeo, mat, mesh, sphereGeo } from '../render/Materials';
import { angleDiff } from '../core/math';

type Kind = 'arrow' | 'firebolt' | 'frostspike' | 'web';

interface Proj {
  kind: Kind;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  damage: number;
  owner: 'player' | Enemy;
  life: number;
  stuck: boolean;
  sneak: boolean;
  indoor: boolean;
}

export class Projectiles {
  list: Proj[] = [];
  private bolts: { line: THREE.Line; life: number }[] = [];
  private arrowGeo = (() => {
    const g = new THREE.Group();
    g.add(mesh(boxGeo(0.03, 0.03, 0.8), mat(0x7a5232), 0, 0, 0, false));
    g.add(mesh(coneGeo(0.04, 0.12, 4), mat(0x9a9a9a), 0, 0, 0.44, false));
    (g.children[1] as THREE.Mesh).rotation.x = Math.PI / 2;
    g.add(mesh(boxGeo(0.08, 0.005, 0.15), mat(0xeeeeee), 0, 0, -0.35, false));
    return g;
  })();

  constructor(private game: Game) {}

  spawnArrow(origin: THREE.Vector3, vel: THREE.Vector3, damage: number, owner: 'player' | Enemy, sneak: boolean) {
    const m = this.arrowGeo.clone();
    m.position.copy(origin);
    this.game.scene.add(m);
    this.list.push({ kind: 'arrow', mesh: m, pos: origin.clone(), vel: vel.clone(), gravity: 4.9, damage, owner, life: 8, stuck: false, sneak, indoor: this.game.player.indoor });
  }

  spawnSpell(origin: THREE.Vector3, dir: THREE.Vector3, kind: 'firebolt' | 'frostspike' | 'web', damage: number, owner: 'player' | Enemy) {
    const color = kind === 'firebolt' ? 0xff6020 : kind === 'frostspike' ? 0x9ad8ff : 0xf0f0f0;
    let m: THREE.Object3D;
    if (kind === 'frostspike') {
      m = mesh(coneGeo(0.12, 0.7, 5), mat(color, { emissive: 0x4080c0 }), 0, 0, 0, false);
      (m as THREE.Mesh).geometry = coneGeo(0.12, 0.7, 5).clone().rotateX(Math.PI / 2);
    } else m = mesh(sphereGeo(kind === 'web' ? 0.3 : 0.22, 1), mat(color, { emissive: kind === 'web' ? 0x606060 : 0xff4000 }), 0, 0, 0, false);
    m.position.copy(origin);
    this.game.scene.add(m);
    const speed = kind === 'firebolt' ? 32 : kind === 'frostspike' ? 40 : 20;
    this.list.push({ kind, mesh: m, pos: origin.clone(), vel: dir.clone().normalize().multiplyScalar(speed), gravity: kind === 'web' ? 4 : 0, damage, owner, life: 4, stuck: false, sneak: false, indoor: this.game.player.indoor });
  }

  chainLightning(origin: THREE.Vector3, yaw: number, pitch: number, damage: number) {
    const g = this.game;
    const hit: Enemy[] = [];
    let from = origin.clone();
    // first target: in a cone in front
    let best: Enemy | null = null, bestD = 22;
    for (const e of g.enemies) {
      if (e.dead || e.indoor !== g.player.indoor) continue;
      const d = e.pos.distanceTo(origin);
      if (d > 22) continue;
      const a = Math.abs(angleDiff(yaw, Math.atan2(e.pos.x - origin.x, e.pos.z - origin.z)));
      if (a > 0.45) continue;
      if (d < bestD) { bestD = d; best = e; }
    }
    void pitch;
    if (!best) {
      const end = origin.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch) * 18, Math.sin(pitch) * 18, Math.cos(yaw) * Math.cos(pitch) * 18));
      this.bolt(origin, end);
      return;
    }
    let cur: Enemy | null = best;
    let dmg = damage;
    while (cur && hit.length < 3) {
      hit.push(cur);
      const to = cur.pos.clone().add(new THREE.Vector3(0, cur.height * 0.6, 0));
      this.bolt(from, to);
      g.effects.shock(to);
      cur.takeDamage(dmg, { type: 'shock', power: false, sneak: false, fire: 0, from: g.player.pos });
      g.stats.useSkill('destruction', 2.5);
      dmg *= 0.75;
      from = to;
      let next: Enemy | null = null, nd = 9;
      for (const e of g.enemies) {
        if (e.dead || hit.includes(e) || e.indoor !== g.player.indoor) continue;
        const d = e.pos.distanceTo(cur.pos);
        if (d < nd) { nd = d; next = e; }
      }
      cur = next;
    }
  }

  private bolt(a: THREE.Vector3, b: THREE.Vector3) {
    const pts: THREE.Vector3[] = [];
    const n = 10;
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      if (i > 0 && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
      pts.push(p);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xd8c8ff, transparent: true }));
    this.game.scene.add(line);
    this.bolts.push({ line, life: 0.18 });
  }

  update(dt: number) {
    const g = this.game;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      (b.line.material as THREE.LineBasicMaterial).opacity = b.life / 0.18;
      if (b.life <= 0) { g.scene.remove(b.line); b.line.geometry.dispose(); this.bolts.splice(i, 1); }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) { this.kill(i); continue; }
      if (p.stuck) continue;
      const steps = Math.ceil((p.vel.length() * dt) / 0.5);
      const sdt = dt / steps;
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        p.vel.y -= p.gravity * sdt;
        p.pos.addScaledVector(p.vel, sdt);
        // hit actors
        if (p.owner === 'player') {
          for (const e of g.enemies) {
            if (e.dead || e.indoor !== p.indoor) continue;
            const dy = p.pos.y - e.pos.y;
            if (dy < -0.2 || dy > e.height + 0.2) continue;
            const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
            if (dx * dx + dz * dz < (e.radius + 0.25) * (e.radius + 0.25)) {
              this.impactEnemy(p, e);
              done = true;
              break;
            }
          }
        } else {
          const pl = g.player;
          const dy = p.pos.y - pl.pos.y;
          if (dy > -0.2 && dy < pl.height + 0.1 && !pl.dead) {
            const dx = p.pos.x - pl.pos.x, dz = p.pos.z - pl.pos.z;
            if (dx * dx + dz * dz < 0.5 * 0.5) {
              if (p.kind === 'web') { pl.slowed = 3; g.notify('You are caught in webbing!', 'warn'); }
              pl.takeHit(p.damage, p.owner, p.kind === 'arrow' ? 'arrow' : p.kind === 'frostspike' ? 'frost' : p.kind === 'firebolt' ? 'fire' : 'melee');
              if (p.kind === 'arrow') g.audio.play('arrowHit', 0.8);
              this.kill(i);
              done = true;
              break;
            }
          }
        }
        if (done) break;
        // smash pots and crates
        if (p.owner === 'player' && p.kind !== 'web' && g.breakables.hitPoint(p.pos, p.indoor)) {
          if (p.kind !== 'arrow') this.explode(p);
          this.kill(i);
          done = true;
          break;
        }
        // hit world
        g.col.useTerrain = !p.indoor;
        if (g.col.pointBlocked(p.pos.x, p.pos.y, p.pos.z)) {
          if (p.kind === 'arrow') {
            p.stuck = true;
            p.life = 6;
            g.audio.play('arrowHit', Math.max(0, 1 - p.pos.distanceTo(g.player.pos) / 30));
          } else {
            this.explode(p);
            this.kill(i);
          }
          done = true;
        }
      }
      if (i >= this.list.length || this.list[i] !== p) continue;
      p.mesh.position.copy(p.pos);
      if (p.vel.lengthSq() > 0.01 && !p.stuck) p.mesh.lookAt(p.pos.clone().add(p.vel));
      if (p.kind !== 'arrow') g.effects.trail(p.pos, p.kind === 'firebolt' ? 0xff6020 : p.kind === 'frostspike' ? 0x9ad8ff : 0xdddddd);
    }
  }

  private impactEnemy(p: Proj, e: Enemy) {
    const g = this.game;
    const idx = this.list.indexOf(p);
    if (p.kind === 'arrow') {
      let dmg = p.damage;
      const sneak = !e.alerted && p.sneak;
      if (sneak) dmg *= g.stats.has('assassin') ? 4 : 2.5;
      dmg *= 0.88 + Math.random() * 0.24;
      const crit = !sneak && Math.random() < g.player.critChance(g.player.weapon?.weapon?.crit);
      if (crit) dmg *= 1.75;
      e.takeDamage(dmg, { type: 'arrow', power: false, sneak, fire: 0, from: g.player.pos, crit });
      g.juice.rangedHit(crit || sneak);
      g.stats.useSkill('archery', 2 * (e.def.boss ? 1.5 : 1));
      if (sneak) g.stats.useSkill('sneak', 3);
      g.audio.play('arrowHit', 0.8);
      this.kill(idx);
    } else {
      this.explode(p, e);
      if (p.owner === 'player') g.juice.rangedHit(false);
      this.kill(idx);
    }
  }

  private explode(p: Proj, direct?: Enemy) {
    const g = this.game;
    if (p.kind === 'firebolt') {
      g.effects.fire(p.pos, 40);
      g.audio.play('explode', Math.max(0.2, 1 - p.pos.distanceTo(g.player.pos) / 40));
      g.juice.addShake(Math.max(0, 0.45 - p.pos.distanceTo(g.player.pos) / 40));
      if (p.owner === 'player') {
        g.breakables.smashRadius(p.pos, 2.5, p.indoor);
        for (const e of g.enemies) {
          if (e.dead || e.indoor !== p.indoor) continue;
          const d = e.pos.distanceTo(p.pos);
          if (e === direct || d < 3.2) {
            e.takeDamage(e === direct ? p.damage : p.damage * 0.5, { type: 'fire', power: false, sneak: false, fire: 0, from: p.pos });
            g.stats.useSkill('destruction', e === direct ? 2.5 : 1);
          }
        }
      }
    } else if (p.kind === 'frostspike') {
      g.effects.frost(p.pos, 30);
      g.audio.play('frost', 0.7);
      if (direct && p.owner === 'player') {
        direct.takeDamage(p.damage, { type: 'frost', power: false, sneak: false, fire: 0, from: p.pos });
        g.stats.useSkill('destruction', 2.5);
      }
    } else if (p.kind === 'web') {
      g.effects.burst(p.pos, 20, 0xffffff, 3, 0.8, 6, 'puffs');
    }
  }

  private kill(i: number) {
    const p = this.list[i];
    if (!p) return;
    this.game.scene.remove(p.mesh);
    this.list.splice(i, 1);
  }

  clear() {
    for (const p of this.list) this.game.scene.remove(p.mesh);
    this.list = [];
  }
}
