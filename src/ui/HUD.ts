import * as THREE from 'three';
import type { Game } from '../game/Game';
import { POIS } from '../data/world';
import { QUESTS, TOTAL_CRYSTALS } from '../data/quests';
import { dungeonAt } from '../world/Dungeon';
import { SPELLS } from '../data/spells';
import { item } from '../data/items';

const el = (cls: string, parent: HTMLElement, tag = 'div') => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
};

const POI_ICON: Record<string, string> = {
  village: '⌂', camp: '⛺', dungeon: '☗', ruin: '♜', shrine: '✧', stone: '◈', lair: '☠', farm: '❀', tower: '♖', mine: '⚒', rift: '♨',
};

export class HUD {
  root: HTMLElement;
  private compass: HTMLElement;
  private compassMarks: HTMLElement;
  private enemyBar: HTMLElement;
  private enemyName: HTMLElement;
  private enemyFill: HTMLElement;
  private enemyLag: HTMLElement;
  private vitals: Record<'health' | 'magicka' | 'stamina', { root: HTMLElement; fill: HTMLElement; lag: HTMLElement }>;
  private crosshair: HTMLElement;
  private sneak: HTMLElement;
  private prompt: HTMLElement;
  private notes: HTMLElement;
  private banner: HTMLElement;
  private subtitleEl: HTMLElement;
  private equip: HTMLElement;
  private clock: HTMLElement;
  private buffs: HTMLElement;
  private tracker: HTMLElement;
  private ftexts: HTMLElement;
  private vignette: HTMLElement;
  private lowhp: HTMLElement;
  fade: HTMLElement;
  private hotbar: HTMLElement;
  private hotSlots: HTMLElement[] = [];
  private hotKey = '';
  private wheel: HTMLElement;
  private bannerTimer = 0;
  private subTimer = 0;
  private visTimers = { health: 0, magicka: 0, stamina: 0 };
  private enemyTimer = 0;
  private bannerQueue: [string, string][] = [];
  private textPool: HTMLElement[] = [];
  private lastEquipKey = '';

  constructor(private g: Game, parent: HTMLElement) {
    this.root = el('', parent);
    this.root.id = 'hud';
    this.compass = el('compass', this.root);
    this.compassMarks = el('', this.compass);
    el('center', this.compass);
    this.enemyBar = el('enemybar', this.root);
    this.enemyName = el('name', this.enemyBar);
    const eb = el('bar', this.enemyBar);
    this.enemyLag = el('lag', eb);
    this.enemyFill = el('fill', eb);
    const vit = el('vitals', this.root);
    const mk = (cls: 'health' | 'magicka' | 'stamina') => {
      const r = el(`vital ${cls}`, vit);
      const b = el('bar', r);
      const lag = el('lag', b);
      const fill = el('fill', b);
      return { root: r, fill, lag };
    };
    this.vitals = { magicka: mk('magicka'), health: mk('health'), stamina: mk('stamina') };
    this.crosshair = el('crosshair', this.root);
    this.sneak = el('sneak', this.root);
    this.sneak.textContent = '◉';
    this.prompt = el('prompt', this.root);
    this.notes = el('notes', this.root);
    this.banner = el('banner', this.root);
    this.subtitleEl = el('subtitle', this.root);
    this.equip = el('equipbox', this.root);
    this.clock = el('clock', this.root);
    this.buffs = el('buffs', this.root);
    this.tracker = el('tracker', this.root);
    this.ftexts = el('', this.root);
    this.vignette = el('vignette', this.root);
    this.lowhp = el('lowhp', this.root);
    this.fade = el('fade', parent);
    this.hotbar = el('hotbar', this.root);
    for (let i = 0; i < 8; i++) {
      const s = el(`hslot${i < 3 ? ' weapon' : ''}`, this.hotbar);
      s.innerHTML = `<span class="hk">${i + 1}</span><span class="hn"></span><span class="hq"></span><span class="hc"></span>`;
      this.hotSlots.push(s);
    }
    this.wheel = el('spellwheel', this.root);
  }

  show(v: boolean) { this.root.classList.toggle('hidden', !v); }

  notify(text: string, kind = 'info') {
    if (kind === 'discover' || (kind === 'quest' && (text.startsWith('Quest started') || text.startsWith('Quest completed')))) {
      const [a, b] = kind === 'discover' ? ['Discovered', text] : text.split(': ');
      this.bannerQueue.push([a, b ?? '']);
    }
    const n = el(`note ${kind}`, this.notes);
    n.textContent = text;
    while (this.notes.children.length > 7) this.notes.firstChild?.remove();
    setTimeout(() => { n.style.opacity = '0'; }, 5000);
    setTimeout(() => n.remove(), 5700);
  }

  subtitle(who: string, text: string) {
    this.subtitleEl.innerHTML = `<b>${who}:</b> ${text}`;
    this.subtitleEl.style.opacity = '1';
    this.subTimer = 4 + text.length * 0.03;
  }

  flashBar(which: 'health' | 'magicka' | 'stamina') {
    const r = this.vitals[which].root;
    r.classList.remove('flash');
    void r.offsetWidth;
    r.classList.add('flash');
    this.visTimers[which] = 3;
  }

  damageFlash(frac: number) {
    this.vignette.style.transition = 'none';
    this.vignette.style.opacity = String(Math.min(0.9, 0.25 + frac * 3));
    requestAnimationFrame(() => { this.vignette.style.transition = 'opacity 0.6s'; this.vignette.style.opacity = '0'; });
  }

  showEnemy() { this.enemyTimer = 6; }

  pulseHotbar(i: number) {
    const s = this.hotSlots[i];
    s.classList.remove('pulse');
    void s.offsetWidth;
    s.classList.add('pulse');
  }

  showWheel(spells: string[] | null, sel: number) {
    if (!spells) { this.wheel.style.display = 'none'; return; }
    this.wheel.style.display = 'block';
    const n = spells.length;
    const key = spells.join(',') + sel;
    if (this.wheel.dataset.k === key) return;
    this.wheel.dataset.k = key;
    this.wheel.innerHTML = `<div class="wcenter">${SPELLS[spells[sel] as keyof typeof SPELLS]?.name ?? ''}<small>${SPELLS[spells[sel] as keyof typeof SPELLS]?.cost ?? ''} magicka</small></div>` +
      spells.map((id, i) => {
        const a = (i / n) * Math.PI * 2;
        const x = Math.sin(a) * 120, y = -Math.cos(a) * 120;
        const sp = SPELLS[id as keyof typeof SPELLS];
        return `<div class="wopt ${i === sel ? 'sel' : ''}" style="left:calc(50% + ${x}px);top:calc(50% + ${y}px);border-color:#${sp.color.toString(16).padStart(6, '0')}">${sp.name}</div>`;
      }).join('');
  }

  private updateHotbar() {
    const inv = this.g.inv;
    const key = inv.hotbar.map((h) => `${h}:${h ? inv.count(h) : 0}`).join('|') + inv.equipped.weapon + inv.equipped.shield;
    if (key === this.hotKey) return;
    this.hotKey = key;
    inv.hotbar.forEach((id, i) => {
      const s = this.hotSlots[i];
      const n = s.querySelector('.hn')!, q = s.querySelector('.hq')!, c = s.querySelector('.hc') as HTMLElement;
      if (!id) { n.textContent = i === 0 ? 'Melee' : i === 1 ? 'Staff' : i === 2 ? 'Bow' : ''; q.textContent = ''; c.style.background = 'transparent'; s.classList.add('empty'); s.classList.remove('on', 'none'); return; }
      const d = item(id);
      const cnt = inv.count(id);
      s.classList.remove('empty');
      s.classList.toggle('on', inv.equipped.weapon === id || inv.equipped.shield === id || Object.values(inv.equipped).includes(id) && !d.weapon);
      s.classList.toggle('none', cnt <= 0);
      n.textContent = d.name.replace(/^(Minor |Spell Tome: )/, '').replace(/ Potion$/, '');
      q.textContent = d.weapon || cnt <= 1 ? (cnt <= 0 ? '0' : '') : `${cnt}`;
      c.style.background = '#' + d.color.toString(16).padStart(6, '0');
    });
  }

  update(dt: number) {
    const g = this.g;
    const p = g.player;
    const st = g.stats;
    // vitals
    const setV = (k: 'health' | 'magicka' | 'stamina', cur: number, max: number) => {
      const v = this.vitals[k];
      const pct = Math.max(0, Math.min(100, (cur / max) * 100));
      v.fill.style.width = pct + '%';
      v.lag.style.width = pct + '%';
      if (pct < 99.5) this.visTimers[k] = 2.5;
      this.visTimers[k] -= dt;
      v.root.style.opacity = this.visTimers[k] > 0 || p.combatTimer > 0 ? '1' : '0';
    };
    setV('health', st.health, st.maxHealth);
    setV('magicka', st.magicka, st.maxMagicka);
    setV('stamina', st.stamina, st.maxStamina);
    this.lowhp.style.opacity = st.health / st.maxHealth < 0.3 ? String(0.6 + Math.sin(g.time * 5) * 0.3) : '0';

    // compass
    this.updateCompass();
    this.updateHotbar();

    // enemy bar
    let target = p.lock;
    if (!target) {
      let best = 1e9;
      for (const e of g.enemies) {
        if (e.dead || !e.alerted || e.indoor !== p.indoor) continue;
        const d = e.distTo(p);
        if (g.time - e.lastHitBy < 6 && d < best) { best = d; target = e; }
      }
    }
    const boss = g.enemies.find((e) => e.def.boss && e.alerted && !e.dead && e.distTo(p) < 40 && e.indoor === p.indoor);
    if (boss) target = boss;
    if (target) {
      this.enemyBar.classList.add('show');
      this.enemyBar.classList.toggle('boss', !!target.def.boss);
      this.enemyName.className = `name${target.def.boss ? ' boss' : ''}`;
      this.enemyName.textContent = target.name;
      const pct = (target.health / target.maxHealth) * 100;
      this.enemyFill.style.width = pct + '%';
      this.enemyLag.style.width = pct + '%';
    } else this.enemyBar.classList.remove('show');

    // crosshair
    this.crosshair.className = 'crosshair' + (p.hasBow && (p.bowDraw >= 0 || p.aiming) ? ' bow' : '');
    this.crosshair.style.display = p.view === 'first' || p.aiming || p.bowDraw >= 0 || p.casting ? 'block' : 'none';
    // sneak eye
    if (p.crouch) {
      let aw = 0;
      for (const e of g.enemies) if (!e.dead && e.indoor === p.indoor && e.distTo(p) < 40) aw = Math.max(aw, e.alerted ? 1 : e.awareness);
      this.sneak.style.opacity = '1';
      this.sneak.style.color = aw >= 1 ? '#ff4040' : aw > 0.3 ? '#ffd040' : '#ffffff';
      this.sneak.textContent = aw >= 1 ? '◉' : aw > 0.3 ? '◎' : '◌';
    } else this.sneak.style.opacity = '0';

    // interaction prompt
    const it = g.focus;
    if (it && !p.dead) {
      this.prompt.style.display = 'block';
      this.prompt.innerHTML = `<span class="key">E</span><span class="verb">${it.verb}</span><span class="what">${it.name}</span>`;
    } else this.prompt.style.display = 'none';

    // banner
    this.bannerTimer -= dt;
    if (this.bannerTimer <= 0) {
      this.banner.classList.remove('show');
      if (this.bannerTimer < -0.9 && this.bannerQueue.length) {
        const [a, b] = this.bannerQueue.shift()!;
        this.banner.innerHTML = `<div class="t1">${a}</div><div class="t2">${b}</div>`;
        this.banner.classList.add('show');
        this.bannerTimer = 3.2;
      }
    }
    this.subTimer -= dt;
    if (this.subTimer <= 0) this.subtitleEl.style.opacity = '0';

    // equipment box
    const w = g.inv.equipped.weapon ? item(g.inv.equipped.weapon) : null;
    const ammo = g.inv.equipped.ammo;
    const key = `${w?.id}|${ammo}|${ammo ? g.inv.count(ammo) : 0}|${st.activeSpell}|${g.inv.equipped.shield}`;
    if (key !== this.lastEquipKey) {
      this.lastEquipKey = key;
      let h = `<div><span class="lbl">Right </span>${w ? w.name : 'Fists'}</div>`;
      if (w?.weapon?.kind === 'bow') h += `<div><span class="lbl">Ammo </span>${ammo ? `${item(ammo).name} (${g.inv.count(ammo)})` : 'None'}</div>`;
      if (g.inv.equipped.shield) h += `<div><span class="lbl">Left </span>${item(g.inv.equipped.shield).name}</div>`;
      if (st.activeSpell) h += `<div><span class="lbl">Spell [F] </span>${SPELLS[st.activeSpell].name}</div>`;
      this.equip.innerHTML = h;
    }
    // clock
    const hr = Math.floor(g.hours), mn = Math.floor((g.hours % 1) * 60);
    this.clock.textContent = `Day ${g.day} · ${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')}${g.indoor ? '' : ' · ' + g.regionName}`;
    // buffs
    let bh = '';
    for (const b of st.buffs) if (b.time > 1) bh += `<div>${b.name} ${Math.ceil(b.time)}s</div>`;
    if (p.wispTime > 0) bh += `<div>Wisplight ${Math.ceil(p.wispTime)}s</div>`;
    if (p.poisoned > 0) bh += `<div style="color:#a0e060">Poisoned</div>`;
    if (st.blessing) bh += `<div style="color:#c8b8f0">Blessing of the ${st.blessing[0].toUpperCase() + st.blessing.slice(1)}</div>`;
    if (p.overEncumbered) bh += `<div style="color:#ff9a80">Overencumbered</div>`;
    if (st.attrPoints > 0) bh += `<div style="color:#ffe080">Level up available (Tab → Skills)</div>`;
    this.buffs.innerHTML = bh;
    // quest tracker
    const tq = g.quests.tracked;
    if (tq && !g.quests.done(tq)) {
      const q = QUESTS[tq];
      const s = q.stages[g.quests.stage(tq)];
      let txt = s?.text ?? '';
      if (tq === 'wolves' && g.quests.stage('wolves') === 10) txt += ` (${g.quests.state.wolves.count}/5)`;
      if (tq === 'crystals') txt += ` (${st.crystals}/${TOTAL_CRYSTALS})`;
      this.tracker.innerHTML = `<div class="qn">${q.name}</div><div class="qo">${txt}</div>`;
    } else this.tracker.innerHTML = '';

    // floating texts
    const cam = g.camera;
    const W = window.innerWidth, H = window.innerHeight;
    let i = 0;
    for (const t of g.effects.texts) {
      const v = _v.copy(t.pos).project(cam);
      if (v.z > 1) continue;
      let e = this.textPool[i];
      if (!e) { e = el('ftext', this.ftexts); this.textPool.push(e); }
      e.style.display = 'block';
      e.className = 'ftext' + (t.big ? ' big' : '');
      e.style.left = `${(v.x * 0.5 + 0.5) * W}px`;
      e.style.top = `${(-v.y * 0.5 + 0.5) * H}px`;
      e.style.color = t.color;
      e.style.opacity = String(Math.min(1, t.life * 2));
      e.textContent = t.text;
      i++;
    }
    for (; i < this.textPool.length; i++) this.textPool[i].style.display = 'none';
  }

  private compassPool: HTMLElement[] = [];
  private updateCompass() {
    const g = this.g;
    const p = g.player;
    const yaw = p.camYaw + Math.PI; // facing direction angle (atan2(x,z))
    const width = this.compass.clientWidth;
    const fov = Math.PI * 0.75;
    let idx = 0;
    const place = (angle: number, text: string, cls: string) => {
      let d = angle - yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      // facing angle increases counter-clockwise (toward -x); screen right is clockwise
      const x = 0.5 - d / fov;
      if (x < -0.05 || x > 1.05) return;
      let e = this.compassPool[idx];
      if (!e) { e = el('mark', this.compassMarks); this.compassPool.push(e); }
      e.style.display = 'block';
      e.className = `mark ${cls}`;
      e.style.left = `${x * width}px`;
      e.style.opacity = String(1 - Math.max(0, Math.abs(x - 0.5) * 2 - 0.6) * 2.5);
      e.textContent = text;
      idx++;
    };
    // north is -z: atan2(0,-1) = PI
    const dirs: [number, string, string][] = [[Math.PI, 'N', ''], [Math.PI / 2, 'E', ''], [0, 'S', ''], [-Math.PI / 2, 'W', ''],
      [Math.PI * 0.75, 'NE', 'minor'], [Math.PI * 0.25, 'SE', 'minor'], [-Math.PI * 0.25, 'SW', 'minor'], [-Math.PI * 0.75, 'NW', 'minor']];
    for (const [a, t, c] of dirs) place(a, t, c);
    if (!p.indoor) {
      for (const poi of POIS) {
        const d = Math.hypot(poi.x - p.pos.x, poi.z - p.pos.z);
        const disc = g.discovered.has(poi.id);
        if (!disc && d > 120) continue;
        if (d < 8) continue;
        place(Math.atan2(poi.x - p.pos.x, poi.z - p.pos.z), POI_ICON[poi.kind] ?? '•', `poi${disc ? '' : ' undiscovered'}`);
      }
    }
    // quest markers
    for (const [id, s] of Object.entries(g.quests.state)) {
      if (s.done) continue;
      const m = QUESTS[id].stages[s.stage]?.marker?.(g);
      if (!m) continue;
      const dz = dungeonAt(m.x);
      const here = p.indoor ? dungeonAt(p.pos.x) : null;
      if (dz !== here) {
        // point toward the dungeon entrance when outside
        if (dz && !p.indoor) {
          const d = g.structures.doors.find((x) => x.id === `${dz}_enter`)!;
          place(Math.atan2(d.x - p.pos.x, d.z - p.pos.z), '▼', 'quest');
        }
        continue;
      }
      if (Math.hypot(m.x - p.pos.x, m.z - p.pos.z) < 3) continue;
      place(Math.atan2(m.x - p.pos.x, m.z - p.pos.z), '▼', id === g.quests.tracked ? 'quest' : 'quest minor');
    }
    // alerted enemies
    for (const e of g.enemies) {
      if (e.dead || !e.alerted || e.indoor !== p.indoor || e.distTo(p) > 40) continue;
      place(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z), '●', 'enemy');
    }
    for (let i = idx; i < this.compassPool.length; i++) this.compassPool[i].style.display = 'none';
  }
}

const _v = new THREE.Vector3();
