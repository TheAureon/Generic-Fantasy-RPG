/**
 * Game feel ("juice"): global hit-stop and slow motion, trauma-based camera shake,
 * FOV punches, kill feedback, kill combos and loot beams on rare drops.
 */
import * as THREE from 'three';
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { item, RARITY_COLOR, type Rarity } from '../data/items';

const RANK: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
const RARITY_NAMES: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
/** seconds between kills that still count toward a combo */
const COMBO_WINDOW = 4.5;

interface Beam { enemy: Enemy; group: THREE.Group; mat: THREE.MeshBasicMaterial; core: THREE.MeshBasicMaterial; color: number; rank: number; t: number; check: number }

let beamGeo: THREE.CylinderGeometry | null = null;
let coreGeo: THREE.CylinderGeometry | null = null;

export class Juice {
  /** 0..1; shake strength is trauma^1.5 */
  trauma = 0;
  /** added to the camera's field of view, decays to 0 (negative = zoom in) */
  fovKick = 0;
  combo = 0;
  comboT = 0;
  private freezeT = 0;
  private freezeScale = 0;
  private slowT = 0;
  private slowDur = 1;
  private slowScale = 1;
  private beams: Beam[] = [];

  constructor(private g: Game) {}

  // ------------------------------------------------------------ time
  /** Real dt in, world dt out. Hit-stop freezes the world, slow motion eases back to full speed. */
  step(dt: number) {
    if (this.freezeT > 0) { this.freezeT -= dt; return dt * this.freezeScale; }
    if (this.slowT > 0) {
      this.slowT -= dt;
      const k = Math.max(0, this.slowT / this.slowDur); // 1 → 0
      const ease = k * k * (3 - 2 * k);
      return dt * (1 + (this.slowScale - 1) * ease);
    }
    return dt;
  }

  hitStop(t: number, scale = 0.03) {
    if (t <= this.freezeT) return;
    this.freezeT = t;
    this.freezeScale = scale;
  }

  slowMo(t: number, scale: number) {
    this.slowT = this.slowDur = t;
    this.slowScale = scale;
  }

  // ------------------------------------------------------------ camera
  shake(amount: number) { this.trauma = Math.min(1, Math.max(this.trauma, amount)); }
  addShake(amount: number) { this.trauma = Math.min(1, this.trauma + amount); }
  punchFov(deg: number) { this.fovKick = Math.abs(deg) > Math.abs(this.fovKick) ? deg : this.fovKick; }

  /** Current shake strength after the player's setting. */
  shakeAmount() { return Math.pow(this.trauma, 1.5) * (this.g.settings.screenShake ?? 1); }

  /** Called every real frame while playing. */
  update(dt: number) {
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.fovKick *= Math.exp(-dt * 9);
    if (Math.abs(this.fovKick) < 0.01) this.fovKick = 0;
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    this.updateBeams(dt);
  }

  // ------------------------------------------------------------ events
  /** A melee blow landed. */
  meleeHit(power: boolean, crit: boolean) {
    this.hitStop(crit ? 0.11 : power ? 0.085 : 0.045);
    this.shake(crit ? 0.42 : power ? 0.38 : 0.2);
    if (power || crit) this.punchFov(crit ? -3.5 : -2.5);
  }

  /** An arrow or spell from the player hit an enemy. */
  rangedHit(crit: boolean) {
    this.hitStop(crit ? 0.07 : 0.03);
    this.shake(crit ? 0.25 : 0.1);
    this.g.ui.hud.hitMarker(crit);
    if (crit) this.punchFov(-2);
  }

  crit(at: THREE.Vector3) {
    const g = this.g;
    g.effects.burst(at, 22, 0xffd040, 8, 0.4, 8, 'sparks', 1.5);
    g.effects.burst(at, 8, 0xfff0b0, 3, 0.3, 0, 'glows');
    g.audio.play('crit', 0.8);
  }

  parry(at: THREE.Vector3) {
    this.hitStop(0.13);
    this.shake(0.35);
    this.punchFov(-3);
    this.g.effects.burst(at, 26, 0xfff0c0, 9, 0.35, 6, 'sparks', 1.2);
    this.g.effects.ring(at, 0xffe8a0, 24, 0.6);
  }

  playerHurt(frac: number) {
    this.addShake(Math.min(0.6, 0.15 + frac * 1.5));
    if (frac > 0.15) this.hitStop(0.06, 0.1);
  }

  /** Returns the bonus XP the combo gives for this kill. */
  kill(e: Enemy, xp: number) {
    const g = this.g;
    const p = e.pos.clone().add(new THREE.Vector3(0, e.height * 0.6, 0));
    // soul pop: a bright flash, a ring and wisps that drift up
    g.effects.burst(p, 18, 0xfff0c0, 4, 0.5, -3, 'glows', 1.5);
    g.effects.burst(p, 12, e.def.undead ? 0xe0d8c0 : 0x6a1010, 5, 0.6, 12, 'puffs');
    g.effects.ring(e.pos, e.def.boss ? 0xffc040 : 0xfff0d0, e.def.boss ? 60 : 26, e.def.boss ? 1.6 : 0.7);

    const near = e.distTo(g.player) < 30;
    let bonus = 0;
    if (!e.def.passive) {
      this.combo = this.comboT > 0 ? this.combo + 1 : 1;
      this.comboT = COMBO_WINDOW;
      if (this.combo >= 2) {
        bonus = Math.round(xp * Math.min(0.5, 0.1 * (this.combo - 1)));
        g.ui.hud.showCombo(this.combo, bonus);
        g.audio.play('combo', 0.8, Math.pow(2, Math.min(this.combo - 2, 10) * 2 / 12));
      }
    }
    if (near) {
      g.audio.play('kill', 0.9);
      this.hitStop(e.def.boss ? 0.2 : 0.075);
      this.shake(e.def.boss ? 0.9 : 0.4);
      this.punchFov(e.def.boss ? -6 : -3);
    }
    const total = Math.round(xp) + bonus;
    if (total > 0) g.effects.text(p.clone().setY(p.y + 0.6), `+${total} XP`, '#c8b0ff', false, 'xp');
    if (e.def.boss || e.eliteName) {
      this.slowMo(e.def.boss ? 1.8 : 1.1, e.def.boss ? 0.2 : 0.35);
      g.ui.hud.showBanner(e.def.boss ? 'Victory' : 'Champion slain', e.name);
      g.audio.play('levelup', 0.5);
    }
    this.lootBeam(e);
    return bonus;
  }

  levelUp(level: number) {
    const g = this.g;
    g.ui?.hud.goldFlash();
    g.ui?.hud.showBanner('Level up', `Level ${level}`);
    this.shake(0.35);
    this.punchFov(4);
    if (g.player && g.effects) { g.effects.heal(g.player.pos); g.effects.burst(g.player.pos.clone().setY(g.player.pos.y + 1), 28, 0xffe080, 7, 0.8, 3, 'glows', 2); }
  }

  goldGained(n: number) {
    const g = this.g;
    if (!g.player || !g.effects) return;
    g.effects.text(g.player.pos.clone().setY(g.player.pos.y + 2.1), `+${n} gold`, '#ffd860', n >= 100, 'gold');
  }

  // ------------------------------------------------------------ loot beams
  private bestRarity(e: Enemy) {
    let best = 0;
    for (const l of e.loot) {
      const d = item(l.id);
      if (d?.rarity) best = Math.max(best, RANK[d.rarity]);
    }
    return best;
  }

  private lootBeam(e: Enemy) {
    const rank = this.bestRarity(e);
    if (rank < 2) return;
    const color = parseInt(RARITY_COLOR[RARITY_NAMES[rank]].slice(1), 16);
    beamGeo ??= new THREE.CylinderGeometry(0.22, 0.5, 16, 12, 1, true).translate(0, 8, 0);
    coreGeo ??= new THREE.CylinderGeometry(0.05, 0.12, 16, 8, 1, true).translate(0, 8, 0);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const core = mat.clone();
    core.color.set(0xffffff).lerp(new THREE.Color(color), 0.35);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(beamGeo, mat), new THREE.Mesh(coreGeo, core));
    group.position.copy(e.pos);
    group.renderOrder = 5;
    this.g.scene.add(group);
    this.beams.push({ enemy: e, group, mat, core, color, rank, t: 0, check: 0.5 });
    this.g.audio.play('loot', 0.8, rank);
    this.g.effects.burst(e.pos.clone().setY(e.pos.y + 0.5), 30 + rank * 10, color, 6, 0.8, 4, 'glows', 1.5);
  }

  private updateBeams(dt: number) {
    const g = this.g;
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      const e = b.enemy;
      b.t += dt;
      b.check -= dt;
      let gone = !e.dead || e.looted || !g.corpses.get(e)?.enabled;
      if (!gone && b.check <= 0) { b.check = 0.5; gone = this.bestRarity(e) < 2; }
      if (gone) {
        g.scene.remove(b.group);
        b.mat.dispose(); b.core.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      b.group.visible = e.model.root.visible;
      if (!b.group.visible) continue;
      b.group.position.copy(e.pos);
      // rise in, then breathe
      const rise = Math.min(1, b.t / 0.6);
      b.group.scale.set(1, rise * rise * (3 - 2 * rise), 1);
      const pulse = 0.75 + Math.sin(b.t * 3) * 0.25;
      b.mat.opacity = 0.22 * pulse * rise;
      b.core.opacity = 0.6 * pulse * rise;
      b.group.rotation.y += dt * 0.6;
      if (Math.random() < dt * (4 + b.rank * 3)) {
        const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.4;
        g.effects.burst(new THREE.Vector3(e.pos.x + Math.cos(a) * r, e.pos.y + 0.2, e.pos.z + Math.sin(a) * r), 1, b.color, 0.5, 1.4, -2.5, 'glows', 0.2);
      }
    }
  }

  /** Drop every beam (loading a save, changing worlds). */
  clear() {
    for (const b of this.beams) { this.g.scene.remove(b.group); b.mat.dispose(); b.core.dispose(); }
    this.beams.length = 0;
    this.g.ui?.hud.hideCombo();
    this.combo = 0; this.comboT = 0; this.trauma = 0; this.fovKick = 0; this.freezeT = 0; this.slowT = 0;
  }
}
