import * as THREE from 'three';
import type { Game } from '../game/Game';
import { POIS } from '../data/world';
import { QUESTS, TOTAL_CRYSTALS, TOTAL_PAGES, LEGENDS, legendCount } from '../data/quests';
import { dungeonAt } from '../world/Dungeon';
import { SPELLS } from '../data/spells';
import { item, RARITY_COLOR, type ItemDef } from '../data/items';
import { HOTBAR_SIZE } from '../game/Inventory';
import { itemIcon } from '../render/ItemIcons';

const el = (cls: string, parent: HTMLElement, tag = 'div') => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
};

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const TXT = '\uFE0E';
const SPELL_GLYPH: Record<string, string> = {
  firebolt: '✹', frostspike: '❄' + TXT, lightning: 'ϟ', heal: '✚', stoneskin: '⛨', wisplight: '✧', holylight: '☀' + TXT,
};
function itemGlyph(d: ItemDef): string {
  if (d.weapon) return d.weapon.kind === 'bow' ? '➶' : d.weapon.kind === 'staff' ? '✶' : d.weapon.twoHanded ? '⚒' + TXT : '⚔' + TXT;
  switch (d.type) {
    case 'potion': return '⚗' + TXT;
    case 'food': return '❦';
    case 'book': return '❡';
    case 'shield': return '⛉';
    case 'ammo': return '➹';
    case 'jewelry': return '◈';
    case 'armor': return '⛊';
    default: return '◆';
  }
}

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
  private goldfx: HTMLElement;
  private hitmark: HTMLElement;
  private comboEl: HTMLElement;
  private comboTimer = 0;
  private goalEl: HTMLElement;
  private goalTimer = 0;
  fade: HTMLElement;
  private keyhints: HTMLElement;
  private stone: HTMLElement;
  private hintT = 0;
  private hotbar: HTMLElement;
  private hotSlots: HTMLElement[] = [];
  private hotKey = '';
  private spellSlots: HTMLElement[] = [];
  private spellKey = '';
  private bannerTimer = 0;
  private subTimer = 0;
  private visTimers = { health: 0, magicka: 0, stamina: 0 };
  private enemyTimer = 0;
  private bannerQueue: [string, string][] = [];
  private textPool: HTMLElement[] = [];
  private lastEquipKey = '';
  private compassTicks!: HTMLElement;
  private enemyTags!: HTMLElement;
  private xpFill!: HTMLElement;
  private xpLv!: HTMLElement;
  private xpWrap!: HTMLElement;
  private lastXp = -1;
  private vitalVals: Record<'health' | 'magicka' | 'stamina', HTMLElement> = {} as never;
  private buffMax = new Map<string, number>();

  constructor(private g: Game, parent: HTMLElement) {
    this.root = el('', parent);
    this.root.id = 'hud';
    this.compass = el('compass', this.root);
    this.compassTicks = el('ticks', this.compass);
    this.compassMarks = el('', this.compass);
    el('center', this.compass);
    this.enemyBar = el('enemybar', this.root);
    this.enemyName = el('name', this.enemyBar);
    const ebw = el('ebw', this.enemyBar);
    const eb = el('bar', ebw);
    this.enemyLag = el('lag', eb);
    this.enemyFill = el('fill', eb);
    this.enemyTags = el('etags', this.enemyBar);
    const vit = el('vitals', this.root);
    const mk = (cls: 'health' | 'magicka' | 'stamina') => {
      const r = el(`vital ${cls}`, vit);
      this.vitalVals[cls] = el('val', r);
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
    this.keyhints = el('keyhints', this.root);
    this.stone = el('stonefx', this.root);
    this.stone.innerHTML = '<span>Look away!</span>';
    this.ftexts = el('', this.root);
    this.vignette = el('vignette', this.root);
    this.lowhp = el('lowhp', this.root);
    this.goldfx = el('goldflash', this.root);
    this.hitmark = el('hitmark', this.root);
    this.comboEl = el('combo', this.root);
    this.goalEl = el('goalcard', this.root);
    this.fade = el('fade', parent);
    this.hotbar = el('hotbar', this.root);
    const gear = el('hgroup', this.hotbar);
    el('hlabel', gear).textContent = 'Gear';
    const gearRow = el('hrow', gear);
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const s = el(`hslot${i < 3 ? ' weapon' : ''}`, gearRow);
      s.innerHTML = `<span class="hi"></span><span class="hk">${i + 1}</span><span class="hq"></span><span class="hn"></span>`;
      this.hotSlots.push(s);
    }
    el('hsep', this.hotbar);
    const spells = el('hgroup spells', this.hotbar);
    el('hlabel', spells).textContent = 'Spells';
    const spellRow = el('hrow', spells);
    for (let i = 0; i < 5; i++) {
      const s = el('hslot spell', spellRow);
      s.innerHTML = `<span class="hcd"></span><span class="hi"></span><span class="hk">${(i + 6) % 10}</span><span class="hq"></span><span class="hn"></span>`;
      this.spellSlots.push(s);
    }
    this.xpWrap = el('xpbar', this.hotbar);
    this.xpLv = el('lv', this.xpWrap);
    this.xpFill = el('fill', el('track', this.xpWrap));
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

  private bossSeen = new Map<string, number>();
  /** a title card when a boss joins the fight (once a minute at most) */
  bossIntro(name: string, legend: boolean) {
    const t = this.g.time;
    if ((this.bossSeen.get(name) ?? -1e9) > t - 60) return;
    this.bossSeen.set(name, t);
    this.g.audio.stinger('boss');
    this.bannerQueue.unshift([legend ? 'A Legend Awakens' : 'Boss', name]);
    this.banner.classList.add('bossb');
    this.bannerTimer = Math.min(this.bannerTimer, 0) - 1;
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

  /** Queue a big centred title, like a discovery. */
  showBanner(top: string, title: string) { this.bannerQueue.push([top, title]); }

  /** A small card of next goals, shown for a few seconds. */
  goalCard(title: string, lines: string[]) {
    if (!lines.length) return;
    this.goalEl.innerHTML = `<div class="gt">${title}</div>${lines.map((l) => `<div class="gl">◇ ${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</div>`).join('')}`;
    this.goalEl.classList.add('show');
    this.goalTimer = 9;
  }

  goldFlash() { this.retrigger(this.goldfx, 'on'); }

  /** A red wedge at the screen edge pointing toward whoever hit the player. `ang` is clockwise from straight ahead. */
  hurtDir(ang: number) {
    const e = el('hurtdir', this.root);
    e.style.transform = `rotate(${ang}rad)`;
    setTimeout(() => e.remove(), 900);
  }

  hitMarker(crit: boolean) {
    this.hitmark.classList.toggle('crit', crit);
    this.retrigger(this.hitmark, 'on');
  }

  showCombo(n: number, bonus: number) {
    this.comboEl.innerHTML = `<span class="cx">×${n}</span><span class="cl">${n >= 6 ? 'Rampage' : n >= 4 ? 'Slaughter' : 'Combo'}</span>${bonus ? `<span class="cb">+${bonus} XP</span>` : ''}`;
    this.comboEl.classList.toggle('hot', n >= 4);
    this.retrigger(this.comboEl, 'pop');
    this.comboEl.style.opacity = '1';
    this.comboTimer = 4;
  }

  hideCombo() { this.comboTimer = 0; this.comboEl.style.opacity = '0'; }

  private retrigger(e: HTMLElement, cls: string) {
    e.classList.remove(cls);
    void e.offsetWidth;
    e.classList.add(cls);
  }

  pulseHotbar(i: number) {
    const s = this.hotSlots[i];
    s.classList.remove('pulse');
    void s.offsetWidth;
    s.classList.add('pulse');
  }

  pulseSpell(i: number) {
    const s = this.spellSlots[i];
    s.classList.remove('pulse');
    void s.offsetWidth;
    s.classList.add('pulse');
  }

  private updateHotbar() {
    const g = this.g;
    const inv = g.inv;
    const key = inv.hotbar.map((h) => `${h}:${h ? inv.count(h) : 0}`).join('|') + inv.equipped.weapon + inv.equipped.shield + inv.equipped.ammo + (inv.equipped.ammo ? inv.count(inv.equipped.ammo) : 0);
    if (key !== this.hotKey) {
      this.hotKey = key;
      inv.hotbar.forEach((id, i) => {
        const s = this.hotSlots[i];
        const ic = s.querySelector('.hi') as HTMLElement, n = s.querySelector('.hn')!, q = s.querySelector('.hq')!;
        if (!id) {
          ic.classList.remove('img');
          ic.textContent = i === 0 ? '⚔' : i === 1 ? '✶' : i === 2 ? '➶' : '';
          ic.style.color = '';
          n.textContent = i === 0 ? 'Melee' : i === 1 ? 'Staff' : i === 2 ? 'Bow' : 'Empty';
          q.textContent = '';
          s.classList.add('empty'); s.classList.remove('on', 'none');
          return;
        }
        const d = item(id);
        const cnt = inv.count(id);
        s.classList.remove('empty');
        s.classList.toggle('on', Object.values(inv.equipped).includes(id));
        s.classList.toggle('none', cnt <= 0);
        const src = itemIcon(id);
        if (src) { ic.innerHTML = `<img src="${src}" alt="">`; ic.classList.add('img'); ic.style.color = ''; }
        else { ic.textContent = itemGlyph(d); ic.style.color = hex(d.color); ic.classList.remove('img'); }
        n.textContent = d.name.replace(/^(Minor |Spell Tome: )/, '').replace(/ Potion$/, '');
        const ammo = inv.equipped.ammo;
        q.textContent = d.weapon ? (d.weapon.kind === 'bow' && ammo ? `${inv.count(ammo)}` : '') : `${cnt}`;
        s.classList.toggle('rare', !!d.rarity && d.rarity !== 'common');
        if (d.rarity) s.style.setProperty('--rc', RARITY_COLOR[d.rarity]); else s.style.removeProperty('--rc');
      });
    }
    // spell bar: readied spell, cooldown sweep, not enough magicka
    const st = g.stats;
    const cdMax = st.activeSpell ? SPELLS[st.activeSpell].cooldown : 1;
    const cd = Math.max(0, g.player.spellCd) / cdMax;
    const skey = st.spellbar.join('|') + st.activeSpell + Math.round(cd * 30) + '|' + Math.floor(st.magicka);
    if (skey === this.spellKey) return;
    this.spellKey = skey;
    st.spellbar.forEach((id, i) => {
      const s = this.spellSlots[i];
      const ic = s.querySelector('.hi') as HTMLElement, n = s.querySelector('.hn')!, q = s.querySelector('.hq')!, c = s.querySelector('.hcd') as HTMLElement;
      if (!id) { ic.textContent = ''; n.textContent = 'Empty'; q.textContent = ''; c.style.height = '0'; s.classList.add('empty'); s.classList.remove('on', 'none'); s.style.removeProperty('--sc'); return; }
      const sp = SPELLS[id];
      s.classList.remove('empty');
      s.style.setProperty('--sc', hex(sp.color));
      ic.textContent = SPELL_GLYPH[id] ?? '✦';
      n.textContent = sp.name;
      q.textContent = `${sp.cost}`;
      s.classList.toggle('on', st.activeSpell === id);
      s.classList.toggle('none', st.magicka < sp.cost);
      c.style.height = `${cd * 100}%`;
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
      v.root.style.opacity = g.settings.alwaysShowBars || this.visTimers[k] > 0 || p.combatTimer > 0 ? '1' : '0';
      v.root.classList.toggle('low', pct < 25);
      const txt = `${Math.ceil(Math.max(0, cur))} / ${Math.round(max)}`;
      if (this.vitalVals[k].textContent !== txt) this.vitalVals[k].textContent = txt;
    };
    this.root.classList.toggle('combat', p.combatTimer > 0);
    setV('health', st.health, st.maxHealth);
    setV('magicka', st.magicka, st.maxMagicka);
    setV('stamina', st.stamina, st.maxStamina);
    this.lowhp.style.opacity = st.health / st.maxHealth < 0.3 ? String(0.6 + Math.sin(g.time * 5) * 0.3) : '0';

    // compass
    this.updateCompass();
    this.updateHotbar();
    const xpPct = Math.min(100, (st.xp / st.xpToNext) * 100);
    if (Math.abs(xpPct - this.lastXp) > 0.05) {
      if (this.lastXp >= 0 && xpPct > this.lastXp) { this.xpWrap.classList.remove('gain'); void this.xpWrap.offsetWidth; this.xpWrap.classList.add('gain'); }
      this.lastXp = xpPct;
      this.xpFill.style.width = xpPct + '%';
      this.xpLv.textContent = `${st.level}`;
      this.xpWrap.title = `Level ${st.level}: ${Math.floor(st.xp)} / ${st.xpToNext} XP`;
    }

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
      this.enemyName.style.color = target.champ || target.eliteName ? '#ffc860' : '';
      const pct = (target.health / target.maxHealth) * 100;
      const tags: string[] = [];
      if (target.eliteName) tags.push(`<span class="elite">${g.arena.active ? 'Pit Fighter' : target.spec.unique && target.spec.unique !== '__temp' ? 'Named' : 'Bounty'}</span>`);
      else if (target.champ) tags.push('<span class="elite">Champion</span>');
      if (target.def.boss) {
        const gap = target.level - g.stats.level;
        if (gap >= 4) tags.push(`<span class="deadly">☠ Deadly · Lv ${target.level}</span>`);
        else if (gap >= 2) tags.push(`<span class="tough">Dangerous · Lv ${target.level}</span>`);
        else tags.push(`<span>Lv ${target.level}</span>`);
      }
      if (target.def.undead) tags.push('<span>Undead</span>');
      if (target.enraged) tags.push('<span class="rage">Enraged</span>');
      if (target.staggerT > 0.3) tags.push('<span class="stun">Staggered</span>');
      if (target.burnT > 0) tags.push('<span class="burn">Burning</span>');
      const th = tags.join('');
      if (this.enemyTags.innerHTML !== th) this.enemyTags.innerHTML = th;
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

    // a basilisk's stare greys the edges of the screen
    const sg = p.stoneGaze;
    this.stone.style.opacity = sg > 0.02 ? String(Math.min(1, sg * 1.1)) : '0';
    this.stone.classList.toggle('warn', sg > 0.35);

    // key hints: what you can press right now, for players who never open the controls screen
    this.hintT -= dt;
    if (this.hintT <= 0) {
      this.hintT = 0.3;
      const show = g.settings.keyHints && !g.touch;
      let h = '';
      if (show) {
        const rows: [string, string][] = [];
        const fight = p.combatTimer > 0;
        if (g.fishing.active) rows.push(['E', 'Strike when it bites'], ['Move', 'Reel in']);
        else {
          rows.push(['W A S D', 'Move'], ['Shift', 'Sprint'], ['Space', p.onGround ? 'Jump' : 'Glide']);
          rows.push(['LMB', p.hasBow ? 'Draw bow' : 'Attack (hold: power)'], ['RMB', p.hasBow ? 'Aim' : 'Block / parry'], ['Q', 'Dodge roll']);
          if (fight) rows.push(['Z', 'Lock on'], ['F', 'Cast spell'], ['1-5', 'Swap weapon / use item']);
          else rows.push(['C', 'Sneak'], ['Tab', 'Inventory'], ['J', 'Quests'], ['M', 'Map'], ['Esc', 'Menu & controls']);
        }
        rows.push(['H', 'Hide these hints']);
        h = rows.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('');
      }
      if (this.keyhints.innerHTML !== h) this.keyhints.innerHTML = h;
    }

    // interaction prompt
    const it = g.focus;
    if (it && !p.dead && !g.fishing.active) {
      this.prompt.style.display = 'block';
      this.prompt.innerHTML = `<span class="key">E</span><span class="verb">${it.verb}</span><span class="what">${it.name}</span>`;
    } else this.prompt.style.display = 'none';

    // banner
    this.bannerTimer -= dt;
    if (this.bannerTimer <= 0) {
      this.banner.classList.remove('show');
      if (this.bannerTimer < -0.9 && this.bannerQueue.length) {
        const [a, b] = this.bannerQueue.shift()!;
        this.banner.classList.toggle('bossb', a === 'Boss' || a === 'A Legend Awakens');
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
    const key = `${w?.id}|${ammo}|${ammo ? g.inv.count(ammo) : 0}|${g.inv.equipped.shield}`;
    if (key !== this.lastEquipKey && !this.equip.classList.contains('off')) {
      this.lastEquipKey = key;
      let h = `<div><span class="lbl">Right</span>${w ? w.name : 'Fists'}</div>`;
      if (w?.weapon?.kind === 'bow') h += `<div><span class="lbl">Ammo</span>${ammo ? `${item(ammo).name} (${g.inv.count(ammo)})` : 'None'}</div>`;
      if (g.inv.equipped.shield) h += `<div><span class="lbl">Left</span>${item(g.inv.equipped.shield).name}</div>`;
      this.equip.innerHTML = h;
    }
    // clock
    const hr = Math.floor(g.hours), mn = Math.floor((g.hours % 1) * 60);
    this.clock.textContent = `Day ${g.day} · ${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')}${g.indoor ? '' : ' · ' + g.regionName + ' · ' + g.weather.label}`;
    // buffs
    let bh = '';
    for (const b of st.buffs) {
      if (b.time <= 1) { this.buffMax.delete(b.name); continue; }
      const mx = Math.max(this.buffMax.get(b.name) ?? 0, b.time);
      this.buffMax.set(b.name, mx);
      bh += `<div class="chip">${b.name}<span class="t">${Math.ceil(b.time)}s</span><i style="width:${(b.time / mx) * 100}%"></i></div>`;
    }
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
      if (tq === 'paleknights' && g.quests.stage('paleknights') === 10) txt += ` (${g.quests.state.paleknights.count}/5)`;
      if (tq === 'legends' && g.quests.stage('legends') === 10) txt += ` (${legendCount(g)}/${LEGENDS.length})`;
      if (tq === 'pages' && g.quests.stage('pages') === 10) txt += ` (${g.inv.count('legend_page') + g.quests.state.pages.count}/${TOTAL_PAGES})`;
      let dist = '';
      const m = s?.marker?.(g);
      if (m) {
        const dz = dungeonAt(m.x), here = p.indoor ? dungeonAt(p.pos.x) : null;
        let tx = m.x, tz = m.z;
        if (dz !== here && dz && !p.indoor) { const d = g.structures.doors.find((x) => x.id === `${dz}_enter`); if (d) { tx = d.x; tz = d.z; } }
        if (dz === here || (dz && !p.indoor)) dist = `<span class="qd">${Math.round(Math.hypot(tx - p.pos.x, tz - p.pos.z))} m</span>`;
      }
      const th = `<div class="qn">${q.name}${dist}</div><div class="qo">${txt}</div>`;
      if (this.tracker.innerHTML !== th) this.tracker.innerHTML = th;
    } else this.tracker.innerHTML = '';

    if (this.goalTimer > 0) {
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) this.goalEl.classList.remove('show');
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboEl.style.opacity = '0';
    }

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
      e.className = 'ftext' + (t.big ? ' big' : '') + (t.cls ? ' ' + t.cls : '');
      e.style.left = `${(v.x * 0.5 + 0.5) * W}px`;
      e.style.top = `${(-v.y * 0.5 + 0.5) * H}px`;
      e.style.color = t.color;
      e.style.opacity = String(Math.min(1, t.life * 2.5));
      // pop: start oversized and snap down to normal size
      const pop = Math.max(0, 1 - t.age / 0.14);
      const sc = 1 + pop * pop * (t.big || t.cls === 'crit' ? 1.1 : 0.6);
      e.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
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
    // tick marks every 15°, scrolling with the view
    const spacing = width * (Math.PI / 12) / fov;
    this.compassTicks.style.backgroundSize = `${spacing}px 100%`;
    this.compassTicks.style.backgroundPositionX = `${(width / 2 + (yaw / fov) * width) % spacing}px`;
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
    // people with a quest for you, close by
    for (const q of g.questMarks?.givers ?? []) {
      const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
      if (d > 3 && d < 70) place(Math.atan2(q.x - p.pos.x, q.z - p.pos.z), '!', 'giver');
    }
    // buried treasure
    const tr = g.treasureSite;
    if (tr && !p.indoor && Math.hypot(tr.x - p.pos.x, tr.z - p.pos.z) > 3) place(Math.atan2(tr.x - p.pos.x, tr.z - p.pos.z), '✕', 'quest treasure');
    // alerted enemies
    for (const e of g.enemies) {
      if (e.dead || !e.alerted || e.indoor !== p.indoor || e.distTo(p) > 40) continue;
      place(Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z), '●', 'enemy');
    }
    for (let i = idx; i < this.compassPool.length; i++) this.compassPool[i].style.display = 'none';
  }
}

const _v = new THREE.Vector3();
