import * as THREE from 'three';
import type { Game } from './Game';
import type { NPC } from '../entities/NPC';
import type { DOption, DTree } from '../data/npcs';
import { QUESTS } from '../data/quests';
import { interiorAt, dungeonAt } from '../world/Dungeon';

/**
 * Floating marks over people who matter to a quest:
 *   gold "!"  — they have a quest for you that you haven't taken yet;
 *   silver "?" — a quest you're on wants you to talk to them (to report back, hand something in…).
 * Which quests a person can give is read from their dialogue: any option you can see now that
 * starts a quest, at most a few steps into the conversation.
 */
type Mark = '!' | '?' | null;

const QUEST_START = /quests\.start\(\s*["'`]([A-Za-z0-9_]+)["'`]/g;

function questsStartedBy(o: DOption): string[] {
  if (!o.do) return [];
  const src = o.do.toString(), out: string[] = [];
  for (const m of src.matchAll(QUEST_START)) out.push(m[1]);
  return out;
}

function makeTexture(ch: string, fill: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 96;
  const x = c.getContext('2d')!;
  x.font = 'bold 84px Georgia, serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = 'rgba(30,18,6,0.95)';
  x.strokeText(ch, 32, 52);
  x.fillStyle = fill; x.fillText(ch, 32, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class QuestMarkers {
  private tex: Record<'!' | '?', THREE.CanvasTexture>;
  private sprites = new Map<NPC, THREE.Sprite>();
  private marks = new Map<NPC, Mark>();
  /** marks over building doors, for people inside them: door id → mark */
  private doorMarks = new Map<string, '!' | '?'>();
  private doorSprites = new Map<string, THREE.Sprite>();
  private t = 0;
  private scan = 0;

  constructor(private g: Game) {
    this.tex = { '!': makeTexture('!', '#ffd24a'), '?': makeTexture('?', '#e8e4d8') };
  }

  /** what a person should show right now */
  markFor(n: NPC): Mark {
    const g = this.g;
    // a quest you're on points at them
    for (const [qid, s] of Object.entries(g.quests.state)) {
      if (s.done) continue;
      const m = QUESTS[qid]?.stages[s.stage]?.marker?.(g);
      if (m && m === n.pos) return '?';
    }
    // they could give you one
    const tree = n.def.dialogue as DTree | undefined;
    if (!tree) return null;
    const seen = new Set<string>();
    const walk = (node: string, depth: number): boolean => {
      if (seen.has(node) || depth > 3) return false;
      seen.add(node);
      const nd = tree[node];
      if (!nd) return false;
      for (const o of nd.options) {
        try { if (o.if && !o.if(g)) continue; } catch { continue; }
        for (const q of questsStartedBy(o)) if (QUESTS[q] && !g.quests.state[q]) return true;
        if (o.next && walk(o.next, depth + 1)) return true;
      }
      return false;
    };
    return walk('start', 0) ? '!' : null;
  }

  update(dt: number) {
    this.t += dt;
    const g = this.g, p = g.player;
    this.scan -= dt;
    if (this.scan <= 0) {
      this.scan = 0.75;
      this.doorMarks.clear();
      for (const n of g.npcs) {
        const near = n.indoor === p.indoor && n.distTo(p) < 70;
        this.marks.set(n, near ? this.markFor(n) : null);
        // someone inside a nearby building: mark its door instead
        const inside = !p.indoor && n.indoor ? interiorAt(n.pos.x) : null;
        if (inside) {
          const door = g.structures.doors.find((d) => d.id === `${inside}_enter`);
          if (door && Math.hypot(door.x - p.pos.x, door.z - p.pos.z) < 70) {
            const m = this.markFor(n);
            if (m === '!' || (m === '?' && !this.doorMarks.has(door.id))) this.doorMarks.set(door.id, m);
          }
        }
      }
    }
    for (const [id, s] of this.doorSprites) s.visible = !p.indoor && this.doorMarks.has(id);
    for (const [id, mark] of this.doorMarks) {
      const door = g.structures.doors.find((d) => d.id === id)!;
      const s = this.sprite(this.doorSprites, id);
      this.setMap(s, mark);
      s.visible = !p.indoor;
      const dd = Math.hypot(door.x - p.pos.x, door.z - p.pos.z), kd = 1.2 + Math.min(1, dd / 35) * 1.2;
      s.scale.set(0.62 * kd, 0.93 * kd, 1);
      s.position.set(door.x, door.y + 3.4 + Math.sin(this.t * 2.4) * 0.08, door.z);
    }
    for (const n of g.npcs) {
      const mark = this.marks.get(n) ?? null;
      let s = this.sprites.get(n);
      const show = !!mark && n.model.root.visible && !n.talking;
      if (!show) { if (s) s.visible = false; continue; }
      s = this.sprite(this.sprites, n);
      this.setMap(s, mark);
      s.visible = true;
      // bob gently over their head; a little larger the further away, so it still reads
      const d = n.distTo(p), k = 1 + Math.min(1, d / 35) * 1.2;
      s.scale.set(0.62 * k, 0.93 * k, 1);
      s.position.set(n.pos.x, n.pos.y + (n.height ?? 1.8) + 0.65 + Math.sin(this.t * 2.4 + n.pos.x) * 0.08, n.pos.z);
    }
  }

  private sprite<K>(map: Map<K, THREE.Sprite>, key: K) {
    let s = map.get(key);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex['!'], depthWrite: false, depthTest: false, transparent: true, fog: false }));
      s.renderOrder = 50; // drawn over roofs and walls, so a giver under a porch still shows
      this.g.scene.add(s);
      map.set(key, s);
    }
    return s;
  }
  private setMap(s: THREE.Sprite, mark: '!' | '?') {
    const m = s.material as THREE.SpriteMaterial;
    if (m.map !== this.tex[mark]) { m.map = this.tex[mark]; m.needsUpdate = true; }
  }

  /** quest givers for the compass: where each "!" is */
  get givers(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    for (const [n, m] of this.marks) if (m === '!') out.push({ x: n.pos.x, z: n.pos.z });
    for (const [id, m] of this.doorMarks) if (m === '!') { const d = this.g.structures.doors.find((x) => x.id === id); if (d) out.push({ x: d.x, z: d.z }); }
    return out;
  }

  /**
   * Everyone in the world with a quest for you, for the world map: one entry per place, so
   * the people inside one building (or over the sea) share the door they are reached by.
   */
  allGivers(): { x: number; z: number; names: string[] }[] {
    const g = this.g, by = new Map<string, { x: number; z: number; names: string[] }>();
    for (const n of g.npcs) {
      if (this.markFor(n) !== '!') continue;
      let x = n.pos.x, z = n.pos.z, key = n.def.id;
      const dz = dungeonAt(n.pos.x);
      if (dz) {
        const door = g.structures.doors.find((d) => d.id === `${dz}_enter`);
        if (!door) continue;
        x = door.x; z = door.z; key = door.id;
      }
      const e = by.get(key) ?? { x, z, names: [] };
      e.names.push(n.def.name);
      by.set(key, e);
    }
    return [...by.values()];
  }

  /** for the HUD and the map: who shows what */
  get list(): [NPC, '!' | '?'][] {
    const out: [NPC, '!' | '?'][] = [];
    for (const [n, m] of this.marks) if (m) out.push([n, m]);
    return out;
  }
}
