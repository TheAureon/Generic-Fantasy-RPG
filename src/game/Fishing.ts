import * as THREE from 'three';
import type { Game } from './Game';
import { LAKE, POIS, WATER_LEVEL } from '../data/world';
import { mat, mesh } from '../render/Materials';

/** A place on the shore where the fish gather: the player stands at `stand`, the line lands at `water`. */
interface Spot { id: string; name: string; stand: THREE.Vector3; water: THREE.Vector3; pier: boolean; ripples: THREE.Mesh[] }

/** what can bite, and how often: weights are adjusted by time of day and the spot */
interface Catch { item: string; w: number; night?: boolean; day?: boolean; pier?: number; gold?: [number, number] }
const CATCHES: Catch[] = [
  { item: 'raw_fish', w: 34 },
  { item: 'lake_trout', w: 22, day: true },
  { item: 'pike', w: 14 },
  { item: 'salmon', w: 10, pier: 1.6 },
  { item: 'eel', w: 14, night: true },
  { item: 'golden_carp', w: 2.2 },
  { item: 'old_boot', w: 5 },
  { item: 'coin_purse', w: 2, gold: [15, 60] },
  { item: 'treasure_map', w: 0.8 },
];

/**
 * Fishing. Walk up to a fishing spot with a rod and press E to cast. Wait for the float to
 * dip, then press E again quickly to strike. Too early and you spook the fish; too late and
 * it slips the hook. Moving or fighting reels the line in.
 */
export class Fishing {
  spots: Spot[] = [];
  private group = new THREE.Group();
  private bobber: THREE.Mesh;
  private line: THREE.Line;
  private state: 'idle' | 'waiting' | 'bite' = 'idle';
  private t = 0;
  private spot: Spot | null = null;
  private castFrom = new THREE.Vector3();
  private time = 0;
  /** seconds you get to react, shorter for rare fish */
  private window = 0.9;
  private el: HTMLElement;

  constructor(private g: Game) {
    this.bobber = mesh(new THREE.SphereGeometry(0.12, 8, 6), mat(0xd03020), 0, 0, 0, false);
    const cap = mesh(new THREE.SphereGeometry(0.08, 8, 4), mat(0xf0f0f0), 0, 0.08, 0, false);
    this.bobber.add(cap);
    this.bobber.visible = false;
    this.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xe8e8e0, transparent: true, opacity: 0.6 }));
    this.line.visible = false;
    this.line.frustumCulled = false;
    this.group.add(this.bobber, this.line);
    g.scene.add(this.group);
    this.el = document.createElement('div');
    this.el.className = 'fishcue';
    document.getElementById('hud')?.appendChild(this.el);
  }

  get active() { return this.state !== 'idle'; }

  /** find the shoreline all round the lake and put spots where it is open */
  build() {
    const T = this.g.terrain;
    const N = 11;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + 0.2;
      const dx = Math.cos(a), dz = Math.sin(a);
      let shore = -1;
      for (let r = LAKE.r * 0.6; r < LAKE.r * 1.4; r += 0.5) {
        if (T.heightAt(LAKE.x + dx * r, LAKE.z + dz * r) > WATER_LEVEL + 0.25) { shore = r; break; }
      }
      if (shore < 0) continue;
      const sx = LAKE.x + dx * (shore + 1.2), sz = LAKE.z + dz * (shore + 1.2);
      if (this.g.col.pointBlocked(sx, T.heightAt(sx, sz) + 0.5, sz)) continue;
      if (POIS.some((p) => p.kind === 'village' && Math.hypot(p.x - sx, p.z - sz) < p.flatten * 0.55)) continue;
      const stand = new THREE.Vector3(sx, T.heightAt(sx, sz), sz);
      const water = new THREE.Vector3(LAKE.x + dx * (shore - 6), WATER_LEVEL + 0.02, LAKE.z + dz * (shore - 6));
      this.addSpot(`fish_${k}`, 'Fishing Spot', stand, water, false);
    }
    // the end of Saltmere's south pier: deeper water, bigger fish
    const sm = POIS.find((p) => p.id === 'saltmere')!;
    const px = sm.x - 34 - 18, pz = sm.z - 8;
    this.addSpot('fish_pier', 'Saltmere Pier', new THREE.Vector3(px, Math.max(T.heightAt(px, pz) + 0.3, 0.7), pz), new THREE.Vector3(px - 6, WATER_LEVEL + 0.02, pz), true);
  }

  private addSpot(id: string, name: string, stand: THREE.Vector3, water: THREE.Vector3, pier: boolean) {
    const ripples: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const r = mesh(new THREE.RingGeometry(0.5, 0.62, 20), new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.5, depthWrite: false }), water.x + (i - 1) * 0.6, water.y + 0.01 * i, water.z + ((i * 7) % 3 - 1) * 0.5, false);
      r.rotation.x = -Math.PI / 2;
      this.group.add(r);
      ripples.push(r);
    }
    const spot: Spot = { id, name, stand, water, pier, ripples };
    this.spots.push(spot);
    this.g.addInteractable({
      id, kind: 'lever', pos: stand.clone().add(new THREE.Vector3(0, 0.8, 0)), radius: 3.4, verb: 'Fish', name, indoor: false, enabled: true,
      action: () => this.cast(spot),
    });
  }

  private cast(spot: Spot) {
    const g = this.g;
    if (this.active) return;
    if (g.inv.count('fishing_rod') <= 0) { g.notify('You need a fishing rod. Fenna in Saltmere sells them.', 'warn'); return; }
    if (g.player.combatTimer > 0) { g.notify('Not with enemies about.', 'warn'); return; }
    this.spot = spot;
    this.state = 'waiting';
    this.t = 2.5 + Math.random() * 4.5;
    this.castFrom.copy(g.player.pos);
    g.player.yaw = Math.atan2(spot.water.x - g.player.pos.x, spot.water.z - g.player.pos.z);
    this.bobber.position.copy(spot.water);
    this.bobber.visible = this.line.visible = true;
    g.audio.play('swing', 0.5);
    g.effects.splash(spot.water.clone());
    this.cue('Waiting for a bite...', '');
  }

  /** E while fishing: strike, or reel in */
  press() {
    const g = this.g;
    if (this.state === 'bite') { this.land(); return; }
    if (this.state === 'waiting') { this.stop(); g.notify('Too soon. You spooked the fish.', 'info'); }
  }

  stop() {
    this.state = 'idle';
    this.spot = null;
    this.bobber.visible = this.line.visible = false;
    this.cue('', '');
  }

  private cue(text: string, cls: string) {
    this.el.textContent = text;
    this.el.className = `fishcue ${cls}${text ? ' show' : ''}`;
  }

  private land() {
    const g = this.g, spot = this.spot!;
    this.stop();
    const night = g.hours < 5.5 || g.hours > 20;
    // a quest fish first: Old Whiskers lives under Saltmere's pier and only feeds at night
    if (spot.pier && night && g.quests.stage('whiskers') === 10 && g.inv.count('old_whiskers') === 0 && Math.random() < 0.3) {
      g.giveItem('old_whiskers', 1);
      g.notify('The rod bends double... OLD WHISKERS!', 'quest');
      g.juice.addShake(0.3);
      g.questEvent({ type: 'pickup', item: 'old_whiskers' });
      g.effects.splash(spot.water.clone());
      return;
    }
    const pool = CATCHES.map((c) => {
      let w = c.w;
      if (c.night && !night) w *= 0.1;
      if (c.day && night) w *= 0.3;
      if (spot.pier && c.pier) w *= c.pier;
      if (g.weather.intensity > 0.5 && c.item !== 'old_boot') w *= 1.2;
      return w;
    });
    let r = Math.random() * pool.reduce((a, b) => a + b, 0);
    let pick = CATCHES[0];
    for (let i = 0; i < CATCHES.length; i++) { r -= pool[i]; if (r <= 0) { pick = CATCHES[i]; break; } }
    g.effects.splash(spot.water.clone());
    g.audio.play('pickup', 0.8);
    if (pick.gold) {
      const n = pick.gold[0] + Math.floor(Math.random() * (pick.gold[1] - pick.gold[0]));
      g.inv.gold += n;
      g.notify(`You hook a waterlogged purse: ${n} gold!`, 'info');
      g.audio.play('gold');
      return;
    }
    g.giveItem(pick.item, 1);
    g.questEvent({ type: 'pickup', item: pick.item });
    if (pick.item === 'golden_carp') g.notify('A Golden Carp! Fishers tell stories about these.', 'quest');
    if (pick.item === 'old_boot') g.notify('An old boot. Someone, somewhere, is missing it.', 'info');
    g.stats.addXP(pick.item === 'golden_carp' ? 30 : 3);
    const n = ((g.flags.fishCaught as number) ?? 0) + 1;
    g.flags.fishCaught = n;
  }

  update(dt: number) {
    this.time += dt;
    // ripples breathe on every spot so you can find them from the shore
    for (const s of this.spots) s.ripples.forEach((r, i) => {
      const ph = (this.time * 0.5 + i / 3) % 1;
      r.scale.setScalar(0.6 + ph * 1.6);
      (r.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - ph);
      r.visible = !this.g.indoor;
    });
    if (!this.active || !this.spot) return;
    const g = this.g, p = g.player;
    if (p.dead || p.combatTimer > 0 || p.pos.distanceTo(this.castFrom) > 1.5 || g.ui.mode !== 'none') { this.stop(); return; }
    const w = this.spot.water;
    const hand = p.pos.clone().add(new THREE.Vector3(Math.sin(p.yaw) * 0.6, 1.5, Math.cos(p.yaw) * 0.6));
    this.t -= dt;
    if (this.state === 'waiting') {
      this.bobber.position.set(w.x, w.y + Math.sin(this.time * 2.4) * 0.03, w.z);
      // a nibble or two before the real bite, to keep you honest
      if (this.t < 1.2 && this.t > 1.0) this.bobber.position.y -= 0.05;
      if (this.t <= 0) {
        this.state = 'bite';
        this.window = 0.75 + Math.random() * 0.4;
        this.t = this.window;
        g.audio.play('splash', 0.6);
        g.effects.burst(w.clone().add(new THREE.Vector3(0, 0.1, 0)), 10, 0xd8ecff, 2.5, 0.4, 10, 'puffs');
        this.cue('BITE! Press E', 'bite');
      }
    } else if (this.state === 'bite') {
      this.bobber.position.set(w.x + Math.sin(this.time * 30) * 0.05, w.y - 0.18, w.z);
      if (this.t <= 0) { this.stop(); g.notify('It slipped the hook.', 'info'); }
    }
    const pos = this.line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, hand.x, hand.y, hand.z);
    pos.setXYZ(1, this.bobber.position.x, this.bobber.position.y + 0.1, this.bobber.position.z);
    pos.needsUpdate = true;
  }
}
