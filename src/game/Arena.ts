import * as THREE from 'three';
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { EnemyType } from '../data/enemies';
import { randomGear } from './Loot';

export interface Bout { name: string; foes: { type: EnemyType; elite?: string }[]; gold: number; xp: number; blurb: string }

/** The Highcrest Pit: six bouts, each harder than the last. Win one to unlock the next. */
export const BOUTS: Bout[] = [
  { name: 'The Rookie Bout', foes: [{ type: 'bandit' }, { type: 'bandit' }], gold: 60, xp: 80, blurb: 'Two cutthroats from the Highcrest gaol, offered a pardon if they win.' },
  { name: 'Teeth and Claws', foes: [{ type: 'wolf' }, { type: 'wolf' }, { type: 'wolf' }], gold: 100, xp: 120, blurb: 'A starving pack, caught in the hills last week.' },
  { name: 'The Shield Wall', foes: [{ type: 'bandit_shield' }, { type: 'bandit_archer' }, { type: 'hedge_priest' }], gold: 160, xp: 180, blurb: 'A shieldbearer, an archer and a priest to keep them standing. Kill the priest first.' },
  { name: 'Gorebrand Blood', foes: [{ type: 'orc_berserker' }, { type: 'orc' }, { type: 'orc' }], gold: 220, xp: 260, blurb: 'Orc prisoners from the warcamp. They would rather die here than in a cell.' },
  { name: 'The Pit Ogre', foes: [{ type: 'ogre', elite: 'Brakka the Pit Ogre' }], gold: 320, xp: 360, blurb: 'Brakka has never lost. She charges, so keep moving and hit her when she is dazed.' },
  { name: 'The Champion', foes: [{ type: 'pale_knight', elite: 'Ser Varn the Unbeaten' }, { type: 'skeleton' }, { type: 'skeleton' }], gold: 600, xp: 600, blurb: 'Ser Varn held the title for nine years and does not intend to let it go, even dead.' },
];

export class Arena {
  centre = new THREE.Vector3();
  radius = 15;
  private foes: Enemy[] = [];
  bout = -1;
  private settle = 0;

  constructor(private g: Game) {}

  get active() { return this.bout >= 0; }
  /** highest bout won so far */
  get wins() { return (this.g.flags.arenaWins as number) ?? 0; }

  start(i: number) {
    const g = this.g, p = g.player, c = this.centre;
    if (this.active) return;
    this.bout = i;
    this.settle = 1.5;
    const b = BOUTS[i];
    p.pos.set(c.x, g.terrain.heightAt(c.x, c.z + 8) + 0.1, c.z + 8);
    p.vel.set(0, 0, 0);
    p.yaw = Math.PI; p.camYaw = 0;
    g.stats.health = g.stats.maxHealth; g.stats.stamina = g.stats.maxStamina; g.stats.magicka = g.stats.maxMagicka;
    this.foes = b.foes.map((f, k) => {
      const a = (k - (b.foes.length - 1) / 2) * 0.5;
      const x = c.x + Math.sin(a) * 9, z = c.z - Math.cos(a) * 9;
      const e = g.spawnEnemy({ type: f.type, x, z, leash: 40 }, true);
      if (f.elite) e.makeElite(f.elite);
      return e;
    });
    g.ui.hud.bossIntro(b.name, false);
    g.notify(`Bout ${i + 1}: ${b.name}. Fight!`, 'warn');
    g.audio.play('cheer', 1);
    g.audio.play('bell', 0.8);
  }

  /** called by the player when a blow would kill them: in the Pit you yield instead */
  yieldInstead() {
    if (!this.active) return false;
    const g = this.g;
    g.stats.health = Math.max(1, g.stats.maxHealth * 0.3);
    this.end(false, 'You yield. The crowd jeers, then cheers anyway. Come back when you are ready.');
    return true;
  }

  private end(won: boolean, msg: string) {
    const g = this.g, i = this.bout;
    for (const e of this.foes) if (!e.dead) { e.dead = true; e.health = 0; e.deadTime = 999; e.model.root.visible = false; }
    this.foes = [];
    this.bout = -1;
    g.notify(msg, won ? 'quest' : 'warn');
    if (!won) return;
    g.audio.play('cheer', 1.2);
    g.stats.health = g.stats.maxHealth;
    const b = BOUTS[i];
    const first = i + 1 > this.wins;
    if (first) {
      g.flags.arenaWins = i + 1;
      g.inv.gold += b.gold;
      g.stats.addXP(b.xp);
      g.notify(`Purse: ${b.gold} gold`, 'info');
      g.audio.play('gold');
      if (i === BOUTS.length - 1) {
        g.giveItem(randomGear(g.stats.level + 3, 3, 'epic'), 1);
        g.notify('You are the Champion of the Pit!', 'level');
      }
    } else {
      const purse = Math.round(b.gold * 0.25);
      g.inv.gold += purse;
      g.notify(`Rematch purse: ${purse} gold`, 'info');
    }
    g.questEvent({ type: 'location', id: `arena_win_${i + 1}` });
  }

  update(dt: number) {
    if (!this.active) return;
    const g = this.g, p = g.player;
    this.settle -= dt;
    if (this.settle > 0) return;
    if (Math.hypot(p.pos.x - this.centre.x, p.pos.z - this.centre.z) > this.radius + 3) { this.end(false, 'You left the Pit. The bout is forfeit.'); return; }
    // keep the fighters in the ring
    for (const e of this.foes) if (!e.dead && Math.hypot(e.pos.x - this.centre.x, e.pos.z - this.centre.z) > this.radius) {
      const a = Math.atan2(e.pos.x - this.centre.x, e.pos.z - this.centre.z);
      e.pos.x = this.centre.x + Math.sin(a) * this.radius; e.pos.z = this.centre.z + Math.cos(a) * this.radius;
    }
    if (this.foes.every((e) => e.dead)) this.end(true, `Victory! ${BOUTS[this.bout].name} is yours.`);
  }
}
