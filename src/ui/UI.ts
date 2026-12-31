import type { Game } from '../game/Game';
import { HUD } from './HUD';
import { ITEMS, item, RARITY_COLOR, type ItemDef, type ItemType } from '../data/items';

/** item name, tinted by rarity */
const nm = (d: ItemDef) => (d.rarity ? `<span style="color:${RARITY_COLOR[d.rarity]}">${d.name}</span>` : d.name);
const TRAIT_TIP: Record<string, string> = {
  shield: 'Blocks blows from the front. Break its guard with a power attack, or circle behind it.',
  charger: 'Glows and roars before it charges. Roll aside, then strike while it is dazed.',
  berserk: 'Enrages when badly hurt. Finish it quickly or keep your distance.',
  bomber: 'Throws fire bombs at a marked circle. Keep moving and roll out of the red.',
  blink: 'Vanishes and reappears behind you. Turn and dodge when it disappears.',
  healer: 'Heals its wounded allies. Kill it first.',
};
const TYPE_LABEL: Record<string, string> = { weapon: 'Weapon', armor: 'Armour', shield: 'Shield', jewelry: 'Jewellery', potion: 'Potion', food: 'Food', book: 'Book', misc: 'Miscellaneous', quest: 'Quest item', ammo: 'Ammunition' };
/** small framed icon of the item's own model, tinted by rarity */
const ico = (d: ItemDef, big = false) => {
  const src = itemIcon(d.id);
  const rc = d.rarity ? RARITY_COLOR[d.rarity] : d.type === 'quest' ? '#d6b66a' : 'rgba(214,182,106,0.25)';
  return `<span class="ico${big ? ' big' : ''}${d.rarity && d.rarity !== 'common' ? ' rare' : ''}" style="--rc:${rc}">${src ? `<img src="${src}" alt="">` : ''}</span>`;
};
import { SPELLS, type SpellId } from '../data/spells';
import { PERKS, RACES, SKILL_DESC, SKILL_IDS, SKILL_NAMES, HAIR_COLORS, CLOTH_COLORS, HAIR_STYLES, type RaceId } from '../data/skills';
import { QUESTS, TOTAL_CRYSTALS } from '../data/quests';
import { POIS, WORLD_HALF } from '../data/world';
import type { DTree, DNode } from '../data/npcs';
import type { Container } from '../game/types';
import * as THREE from 'three';
import { itemIcon } from '../render/ItemIcons';
import { assetsReady } from '../render/Assets';
import { dungeonAt } from '../world/Dungeon';
import { RECIPES, STATION_NAMES, type Station } from '../data/recipes';
import { ENEMIES, type EnemyType } from '../data/enemies';
import { BANE_TIERS, PITY_KILLS, untilMidnight, type Deed } from '../game/Goals';

export type Mode = 'none' | 'main' | 'create' | 'journal' | 'pause' | 'dialogue' | 'trade' | 'container' | 'death' | 'wait' | 'loading' | 'craft' | 'board';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export class UI {
  root: HTMLElement;
  hud: HUD;
  mode: Mode = 'none';
  private layer: HTMLElement;
  private tab = 'items';
  private cat = 'all';
  private selItem: string | null = null;
  private selSpell: SpellId | null = null;
  private selQuest: string | null = null;
  private dialogue: { name: string; title?: string; tree: DTree; node: string; npcId?: string } | null = null;
  private tradeId: string | null = null;
  private container: { c: Container; onTake: () => void } | null = null;
  private mapCanvas: HTMLCanvasElement | null = null;
  private mapBase: ImageData | null = null;
  private creatorState: { race: RaceId; skin: number; hair: number; hairStyle: number; beard: boolean; cloth: number; name: string; body: 'm' | 'f' } | null = null;

  constructor(private g: Game) {
    this.root = document.getElementById('ui')!;
    this.hud = new HUD(g, this.root);
    this.layer = document.createElement('div');
    this.root.appendChild(this.layer);
    window.addEventListener('keydown', (e) => this.key(e));
  }

  /** whether game simulation should pause */
  get paused() { return this.mode !== 'none' && this.mode !== 'dialogue'; }
  get captures() { return this.mode !== 'none'; }

  close() {
    if (this.mode !== 'none' && this.mode !== 'dialogue') this.g.audio.play('uiClose', 0.7);
    this.layer.innerHTML = '';
    if (this.mode === 'dialogue' && this.dialogue?.npcId) this.g.endTalk();
    this.mode = 'none';
    this.dialogue = null;
    this.container = null;
    this.tradeId = null;
    this.hud.show(true);
    this.g.input.enabled = true;
    this.g.input.lock();
  }

  private open(mode: Mode, html: string) {
    const prev = this.mode;
    this.mode = mode;
    this.layer.innerHTML = html;
    this.g.input.enabled = false;
    this.g.input.unlock();
    this.g.audio.play(prev === mode ? 'uiTab' : mode === 'dialogue' ? 'click' : 'uiOpen', 0.7);
  }

  private key(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const g = this.g;
    if (this.mode === 'none') {
      if (!g.started || g.player.dead) return;
      if (e.code === 'Escape') { this.openPause(); e.preventDefault(); }
      else if (e.code === 'Tab' || e.code === 'KeyI') this.openJournal('items');
      else if (e.code === 'KeyJ') this.openJournal('quests');
      else if (e.code === 'KeyM') this.openJournal('map');
      else if (e.code === 'KeyK') this.openJournal('skills');
      else if (e.code === 'KeyP') this.openJournal('magic');
      else if (e.code === 'KeyO') this.openJournal('deeds');
      else if (e.code === 'KeyT') this.openWait();
      return;
    }
    if (this.mode === 'journal' && ['Escape', 'Tab', 'KeyI'].includes(e.code)) { this.close(); return; }
    if (this.mode === 'journal' && this.tab === 'items' && /^Digit[1-5]$/.test(e.code) && this.selItem && g.inv.count(this.selItem) > 0) {
      this.toHotbar(this.selItem, parseInt(e.code.slice(5), 10) - 1);
      return;
    }
    if (this.mode === 'journal' && this.tab === 'magic' && /^Digit[06-9]$/.test(e.code) && this.selSpell) {
      this.toSpellbar(this.selSpell, (parseInt(e.code.slice(5), 10) + 4) % 10);
      return;
    }
    if (this.mode === 'journal' && (e.code === 'KeyJ' || e.code === 'KeyM' || e.code === 'KeyK' || e.code === 'KeyP' || e.code === 'KeyO')) {
      const t = { KeyJ: 'quests', KeyM: 'map', KeyK: 'skills', KeyP: 'magic', KeyO: 'deeds' }[e.code]!;
      if (this.tab === t) this.close(); else this.openJournal(t);
      return;
    }
    if (this.mode === 'pause' && e.code === 'Escape') { this.close(); return; }
    if ((this.mode === 'trade' || this.mode === 'wait' || this.mode === 'craft' || this.mode === 'board') && (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyE')) { this.close(); return; }
    if (this.mode === 'container') {
      if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyE') this.close();
      if (e.code === 'KeyR') this.takeAll();
      return;
    }
    if (this.mode === 'dialogue') {
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= 9) this.chooseOption(n - 1);
      if (e.code === 'Escape') this.close();
    }
  }

  // ---------------------------------------------------------------- loading
  loading(text: string) {
    this.mode = 'loading';
    this.layer.innerHTML = `<div class="loading"><h1 class="cinzel">Golden Legend</h1><p>${text}</p></div>`;
  }

  // ------------------------------------------------------------- main menu
  openMain() {
    this.hud.show(false);
    const has = this.g.saveExists();
    this.open('main', `
      <div class="mainmenu">
        <div class="title"><small>A Tale of the Emberlands</small>Golden Legend</div>
        <div class="menu">
          ${has ? '<button class="btn" data-a="continue">Continue</button>' : ''}
          <button class="btn" data-a="new">New Game</button>
          <button class="btn" data-a="controls">Controls</button>
          <button class="btn" data-a="settings">Settings</button>
          <button class="btn" data-a="credits">Credits</button>
        </div>
        <div class="foot">${this.g.touch ? 'Tap to begin' : 'Click to begin'} · Best with headphones</div>
      </div>`);
    this.bind({
      continue: () => { this.g.audio.init(); this.g.loadGame(); },
      new: () => { this.g.audio.init(); this.openCreator(); },
      controls: () => this.openControls(() => this.openMain()),
      settings: () => this.openSettings(() => this.openMain()),
      credits: () => this.openCredits(),
    });
  }

  openCredits() {
    this.open('main', `
      <div class="overlay"><div class="panel" style="width:min(640px,92vw)">
        <h2>Credits</h2>
        <p>Game code, world, procedural models, score and sound: built for this project.</p>
        <p>3D models released under <b>CC0 1.0</b> (public domain). Crediting is not required, but we credit them gladly:</p>
        <ul>
          <li><b>Quaternius</b> (quaternius.com): characters, creatures, animals</li>
          <li><b>Kenney</b> (kenney.nl): Nature Kit, props and items</li>
        </ul>
        <p class="hint">Models sourced via the @netforge/asset-library-files package. See src/assets/models/NOTICE-third-party.txt.</p>
        <p>Orchestral instrument recordings from the <b>FluidR3 GM</b> soundfont by Frank Wen, rendered by gleitz/midi-js-soundfonts, used under <b>CC BY 3.0</b>.</p>
        <button class="btn small" data-a="back">Back</button>
      </div></div>`);
    this.bind({ back: () => this.openMain() });
  }

  private bind(actions: Record<string, (el: HTMLElement) => void>) {
    this.layer.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => {
      b.addEventListener('click', (ev) => { ev.stopPropagation(); const f = actions[b.dataset.a!]; if (f) { this.g.audio.play('click'); f(b); } });
    });
  }

  // --------------------------------------------------------------- creator
  openCreator() {
    this.hud.show(false);
    if (!this.creatorState) {
      this.creatorState = { race: 'human', skin: RACES.human.skinTones[1], hair: HAIR_COLORS[1], hairStyle: 1, beard: false, cloth: CLOTH_COLORS[0], name: 'Wanderer', body: 'm' };
    }
    this.g.beginCreator();
    this.renderCreator();
  }

  private renderCreator() {
    const s = this.creatorState!;
    const race = RACES[s.race];
    const bon = Object.entries(race.skills).map(([k, v]) => `${SKILL_NAMES[k as keyof typeof SKILL_NAMES]} +${v}`).join(', ');
    const attrs = [race.health ? `Health +${race.health}` : '', race.magicka ? `Magicka +${race.magicka}` : '', race.stamina ? `Stamina +${race.stamina}` : ''].filter(Boolean).join(', ');
    this.open('create', `
      <div class="creator panel">
        <h2>Who are you, traveller?</h2>
        <div class="row"><label>Name</label><input type="text" id="cname" maxlength="20" value="${esc(s.name)}"></div>
        <div class="row"><label>Race</label><div class="opts">${Object.values(RACES).map((r) => `<div class="opt ${r.id === s.race ? 'sel' : ''}" data-a="race" data-v="${r.id}">${r.name}</div>`).join('')}</div>
          <div class="desc">${race.desc}</div><div class="bonus">${bon}${attrs ? ' · ' + attrs : ''}</div></div>
        <div class="row"><label>Skin</label><div class="opts">${race.skinTones.map((c) => `<div class="swatch ${c === s.skin ? 'sel' : ''}" style="background:${hex(c)}" data-a="skin" data-v="${c}"></div>`).join('')}</div></div>
        ${assetsReady() ? `<div class="row"><label>Body</label><div class="opts">
          <div class="opt ${s.body === 'm' ? 'sel' : ''}" data-a="body" data-v="m">Masculine</div><div class="opt ${s.body === 'f' ? 'sel' : ''}" data-a="body" data-v="f">Feminine</div></div></div>` : `<div class="row"><label>Hair Style</label><div class="opts">${HAIR_STYLES.map((h, i) => `<div class="opt ${i === s.hairStyle ? 'sel' : ''}" data-a="hs" data-v="${i}">${h}</div>`).join('')}
          <div class="opt ${s.beard ? 'sel' : ''}" data-a="beard">Beard</div></div></div>`}
        <div class="row"><label>Hair Colour</label><div class="opts">${HAIR_COLORS.map((c) => `<div class="swatch ${c === s.hair ? 'sel' : ''}" style="background:${hex(c)}" data-a="hair" data-v="${c}"></div>`).join('')}</div></div>
        <div class="row"><label>Clothing</label><div class="opts">${CLOTH_COLORS.map((c) => `<div class="swatch ${c === s.cloth ? 'sel' : ''}" style="background:${hex(c)}" data-a="cloth" data-v="${c}"></div>`).join('')}</div></div>
        <div class="row" style="display:flex;gap:10px;margin-top:20px">
          <button class="btn small" data-a="back">Back</button>
          <button class="btn small" data-a="rand">Randomise</button>
          <button class="btn small" data-a="go" style="margin-left:auto;color:var(--gold)">Begin Your Journey ›</button>
        </div>
        <div class="hint">${this.g.touch ? 'Drag on the character to rotate.' : 'Drag with the mouse to rotate.'}</div>
      </div>`);
    const nameIn = this.layer.querySelector<HTMLInputElement>('#cname')!;
    nameIn.addEventListener('input', () => { s.name = nameIn.value; });
    const upd = () => { this.g.updateCreatorPreview(s); this.renderCreator(); };
    this.bind({
      race: (b) => { s.race = b.dataset.v as RaceId; s.skin = RACES[s.race].skinTones[1]; upd(); },
      skin: (b) => { s.skin = +b.dataset.v!; upd(); },
      hs: (b) => { s.hairStyle = +b.dataset.v!; upd(); },
      beard: () => { s.beard = !s.beard; upd(); },
      body: (b) => { s.body = b.dataset.v as 'm' | 'f'; upd(); },
      hair: (b) => { s.hair = +b.dataset.v!; upd(); },
      cloth: (b) => { s.cloth = +b.dataset.v!; upd(); },
      back: () => this.openMain(),
      rand: () => {
        const ids = Object.keys(RACES) as RaceId[];
        s.race = ids[Math.floor(Math.random() * ids.length)];
        const r = RACES[s.race];
        s.skin = r.skinTones[Math.floor(Math.random() * r.skinTones.length)];
        s.hair = HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)];
        s.hairStyle = Math.floor(Math.random() * HAIR_STYLES.length);
        s.beard = Math.random() < 0.4;
        s.body = Math.random() < 0.5 ? 'm' : 'f';
        s.cloth = CLOTH_COLORS[Math.floor(Math.random() * CLOTH_COLORS.length)];
        upd();
      },
      go: () => { s.name = (s.name || 'Wanderer').trim().slice(0, 20) || 'Wanderer'; this.g.newGame(s); },
    });
    this.g.updateCreatorPreview(s);
  }

  // ---------------------------------------------------------------- pause
  openPause() {
    this.hud.show(false);
    this.open('pause', `
      <div class="overlay"><div class="panel" style="width:340px">
        <h2>Paused</h2>
        <div class="pausegoals">${this.g.goals.nextGoals().map((l) => `<div>◇ ${esc(l)}</div>`).join('')}</div>
        <button class="btn" data-a="resume">Resume</button>
        <button class="btn" data-a="save">Save Game</button>
        <button class="btn" data-a="load" ${this.g.saveExists() ? '' : 'disabled'}>Load Game</button>
        <button class="btn" data-a="journal">Journal</button>
        <button class="btn" data-a="settings">Settings</button>
        <button class="btn" data-a="controls">Controls</button>
        <button class="btn" data-a="quit">Main Menu</button>
      </div></div>`);
    this.bind({
      resume: () => this.close(),
      save: () => { this.g.saveGame(); this.close(); },
      load: () => { this.close(); this.g.loadGame(); },
      journal: () => this.openJournal('items'),
      settings: () => this.openSettings(() => this.openPause()),
      controls: () => this.openControls(() => this.openPause()),
      quit: () => { this.g.saveGame(true); this.g.toMainMenu(); },
    });
  }

  openControls(back: () => void) {
    const rows = this.g.touch ? [
      ['Left side', 'Drag to move (push further to run)'], ['Right side', 'Drag to look'], ['⚔', 'Attack (hold: power attack) / draw bow'],
      ['⛉', 'Block (tap just before a hit to parry) / aim'], ['⤒', 'Jump / glide (in mid-air)'], ['↻', 'Dodge roll (just as a blow lands: slow-mo counter)'], ['✦', 'Cast selected spell'],
      ['»', 'Sprint (until you let go of the stick)'], ['◐', 'Sneak'], ['Use', 'Interact / talk / loot (lights up when near)'],
      ['Hotbar', 'Tap a slot to equip, use or cast it'], ['◎', 'Lock on to target'], ['👁', 'First / third person'],
      ['Bag · Map · Quests', 'Open the journal (tap the map to fast travel)'], ['❚❚', 'Pause, save and settings'],
    ] : [
      ['W A S D', 'Move'], ['Mouse', 'Look'], ['Shift', 'Sprint'], ['Space', 'Jump / glide (in mid-air)'], ['C / Ctrl', 'Sneak'], ['Q / Alt', 'Dodge roll (just as a blow lands: slow-mo counter)'],
      ['LMB', 'Attack: click in rhythm for a 3-hit combo (hold: power attack) / draw bow'], ['RMB', 'Block (tap just before a hit to parry) / aim'], ['F', 'Cast selected spell'],
      ['1–5', 'Hotbar: 1 melee, 2 staff, 3 bow, 4–5 items'], ['6–0', 'Cast the spell on that key'], ['E', 'Interact / talk / loot'], ['Z / MMB', 'Lock on to target'], ['V / Wheel', 'Toggle first / third person, zoom'],
      ['Tab / I', 'Inventory'], ['P', 'Magic'], ['K', 'Skills & perks'], ['J', 'Quest journal'], ['O', 'Daily deeds & streak'], ['M', 'Map (click to fast travel)'],
      ['T', 'Wait'], ['H', 'Show / hide key hints'], ['F5 / F9', 'Quick save / quick load'], ['R', 'Take all (when looting)'], ['Esc', 'Pause'],
    ];
    this.open(this.mode === 'main' ? 'main' : 'pause', `
      <div class="overlay"><div class="panel" style="width:min(760px,94vw)">
        <h2>Controls</h2>
        <div class="controls">${rows.map(([k, v]) => `<div><kbd>${k}</kbd>${v}</div>`).join('')}</div>
        <p class="hint">Tip: sneak attacks deal triple damage. Trolls fear fire. Undead are weak to fire too.</p>
        <button class="btn small" data-a="back">Back</button>
      </div></div>`);
    this.bind({ back });
  }

  openSettings(back: () => void) {
    const s = this.g.settings;
    this.open(this.mode === 'main' ? 'main' : 'pause', `
      <div class="overlay"><div class="panel" style="width:min(560px,92vw)">
        <h2>Settings</h2>
        <div class="setting">${this.g.touch ? 'Look sensitivity' : 'Mouse sensitivity'} <input type="range" min="0.2" max="3" step="0.05" value="${s.sensitivity}" data-s="sensitivity"></div>
        <div class="setting">Field of view <input type="range" min="55" max="100" step="1" value="${s.fov}" data-s="fov"></div>
        <div class="setting">Master volume <input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-s="volume"></div>
        <div class="setting">Music volume <input type="range" min="0" max="1" step="0.05" value="${s.music}" data-s="music"></div>
        <div class="setting">Screen shake <input type="range" min="0" max="1" step="0.05" value="${s.screenShake ?? 1}" data-s="screenShake"></div>
        <div class="setting">View distance <input type="range" min="250" max="1000" step="10" value="${s.viewDistance}" data-s="viewDistance"></div>
        <div class="setting">Graphics quality <select data-q="1" class="interactive">${(['low', 'medium', 'high'] as const).map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></div>
        <div class="setting">Shadows <input type="checkbox" ${s.shadows ? 'checked' : ''} data-c="shadows"></div>
        <div class="setting">Invert mouse Y <input type="checkbox" ${s.invertY ? 'checked' : ''} data-c="invertY"></div>
        <div class="setting">Always show health bars <input type="checkbox" ${s.alwaysShowBars ? 'checked' : ''} data-c="alwaysShowBars"></div>
        ${this.g.touch ? '' : `<div class="setting">Show key hints (H) <input type="checkbox" ${s.keyHints ? 'checked' : ''} data-c="keyHints"></div>`}
        <button class="btn small" data-a="back">Back</button>
      </div></div>`);
    this.layer.querySelectorAll<HTMLInputElement>('input[data-s]').forEach((inp) => {
      inp.addEventListener('input', () => { (s as unknown as Record<string, number>)[inp.dataset.s!] = parseFloat(inp.value); this.g.applySettings(); });
    });
    this.layer.querySelector<HTMLSelectElement>('select[data-q]')?.addEventListener('change', (e) => {
      s.quality = (e.target as HTMLSelectElement).value as typeof s.quality; this.g.applySettings();
    });
    this.layer.querySelectorAll<HTMLInputElement>('input[data-c]').forEach((inp) => {
      inp.addEventListener('change', () => { (s as unknown as Record<string, boolean>)[inp.dataset.c!] = inp.checked; this.g.applySettings(); });
    });
    this.bind({ back });
  }

  // --------------------------------------------------------------- journal
  openJournal(tab: string) {
    this.tab = tab;
    this.hud.show(false);
    const tabs: [string, string][] = [['items', 'Inventory'], ['magic', 'Magic'], ['skills', 'Skills'], ['quests', 'Quests'], ['deeds', 'Deeds'], ['codex', 'Codex'], ['map', 'Map'], ['char', 'Character']];
    this.open('journal', `
      <div class="overlay"><div class="panel journal">
        <div class="tabs">${tabs.map(([id, n]) => `<div class="tab ${id === tab ? 'sel' : ''}" data-a="tab" data-v="${id}">${n}</div>`).join('')}
          <div style="margin-left:auto;padding:12px 20px" class="gold cinzel">${this.g.inv.gold} gold</div><div class="tab jclose" data-a="close" title="Close">✕</div></div>
        <div class="tabbody" id="tb"></div>
        <div class="foothelp" id="fh"></div>
      </div></div>`);
    this.bind({ tab: (b) => this.openJournal(b.dataset.v!), close: () => this.close() });
    this.renderTab();
  }

  refresh() {
    if (this.mode === 'journal') this.openJournal(this.tab);
    else if (this.mode === 'trade' && this.tradeId) this.openTrade(this.tradeId);
    else if (this.mode === 'container' && this.container) this.renderContainer();
  }

  private renderTab() {
    const tb = this.layer.querySelector<HTMLElement>('#tb')!;
    const fh = this.layer.querySelector<HTMLElement>('#fh')!;
    switch (this.tab) {
      case 'items': this.renderItems(tb, fh); break;
      case 'magic': this.renderMagic(tb, fh); break;
      case 'skills': this.renderSkills(tb, fh); break;
      case 'quests': this.renderQuests(tb, fh); break;
      case 'deeds': this.renderDeeds(tb, fh); break;
      case 'codex': this.renderCodex(tb, fh); break;
      case 'map': this.renderMap(tb, fh); break;
      case 'char': this.renderChar(tb, fh); break;
    }
  }

  private itemCat(d: ItemDef): string {
    if (d.type === 'weapon') return 'weapons';
    if (d.type === 'armor' || d.type === 'shield' || d.type === 'jewelry') return 'apparel';
    if (d.type === 'potion' || d.type === 'food') return 'consumables';
    if (d.type === 'book') return 'books';
    return 'misc';
  }

  private itemStats(d: ItemDef): string {
    const st = this.g.stats;
    let h = '';
    if (d.weapon) {
      const w = d.weapon;
      h += `<div class="stat">Damage <b>${w.damage}${w.fire ? ` (+${w.fire} fire)` : ''}</b></div>`;
      h += `<div class="stat">Speed <b>${w.speed.toFixed(2)}</b></div>`;
      if (w.kind !== 'bow') h += `<div class="stat">Reach <b>${w.reach.toFixed(1)} m</b></div>`;
      h += `<div class="stat">Type <b>${w.twoHanded ? 'Two-handed' : 'One-handed'} ${w.kind}</b></div>`;
      h += `<div class="stat">Skill <b>${SKILL_NAMES[w.skill]} (${st.skill(w.skill)})</b></div>`;
      if (w.holy) h += `<div class="stat">Holy <b>+${w.holy} vs undead</b></div>`;
      if (w.crit) h += `<div class="stat">Critical chance <b>+${Math.round(w.crit * 100)}%</b></div>`;
      if (w.leech) h += `<div class="stat">Life steal <b>${Math.round(w.leech * 100)}%</b></div>`;
      const cur = this.g.inv.equipped.weapon ? item(this.g.inv.equipped.weapon).weapon : null;
      if (cur && this.g.inv.equipped.weapon !== d.id) {
        const diff = w.damage - cur.damage;
        h += `<div class="stat">vs equipped <b style="color:${diff >= 0 ? '#8f8' : '#f88'}">${diff >= 0 ? '+' : ''}${diff} damage</b></div>`;
      }
    }
    if (d.armor) {
      const slot = d.armor.slot === 'head' ? 'head' : 'body';
      const curId = this.g.inv.equipped[slot];
      if (curId && curId !== d.id && item(curId).armor) {
        const diff = d.armor.rating - item(curId).armor!.rating;
        h += `<div class="stat">vs equipped <b style="color:${diff >= 0 ? '#8f8' : '#f88'}">${diff >= 0 ? '+' : ''}${diff} armour</b></div>`;
      }
    }
    if (d.armor) h += `<div class="stat">Armour <b>${d.armor.rating}</b></div><div class="stat">Slot <b>${d.armor.slot === 'head' ? 'Head' : 'Body'}</b></div><div class="stat">Weight class <b>${d.armor.heavy ? 'Heavy' : 'Light'}</b></div>`;
    if (d.shield) h += `<div class="stat">Armour <b>${d.shield.rating}</b></div><div class="stat">Blocks <b>${Math.round(d.shield.block * 100)}%</b></div>`;
    if (d.armor?.magickaRegen) h += `<div class="stat">Magicka regen <b>+${Math.round(d.armor.magickaRegen * 100)}%</b></div>`;
    if (d.bonus) {
      if (d.bonus.health) h += `<div class="stat">Health <b>+${d.bonus.health}</b></div>`;
      if (d.bonus.magicka) h += `<div class="stat">Magicka <b>+${d.bonus.magicka}</b></div>`;
      if (d.bonus.stamina) h += `<div class="stat">Stamina <b>+${d.bonus.stamina}</b></div>`;
    }
    if (d.jewelry) {
      const j = d.jewelry;
      if (j.health) h += `<div class="stat">Health <b>+${j.health}</b></div>`;
      if (j.magicka) h += `<div class="stat">Magicka <b>+${j.magicka}</b></div>`;
      if (j.stamina) h += `<div class="stat">Stamina <b>+${j.stamina}</b></div>`;
      if (j.armor) h += `<div class="stat">Armour <b>+${j.armor}</b></div>`;
    }
    if (d.effect) {
      const e = d.effect;
      if (e.health) h += `<div class="stat">Restores health <b>${e.health}${e.duration ? ` over ${e.duration}s` : ''}</b></div>`;
      if (e.magicka) h += `<div class="stat">Restores magicka <b>${e.magicka}${e.duration ? ` over ${e.duration}s` : ''}</b></div>`;
      if (e.stamina) h += `<div class="stat">Restores stamina <b>${e.stamina}${e.duration ? ` over ${e.duration}s` : ''}</b></div>`;
    }
    if (d.tome) h += `<div class="stat">Teaches <b>${SPELLS[d.tome].name}</b></div><div class="d">${SPELLS[d.tome].desc}</div>`;
    if (d.ammoDamage) h += `<div class="stat">Bonus damage <b>+${d.ammoDamage}</b></div>`;
    h += `<div class="stat">Weight <b>${d.weight}</b></div><div class="stat">Value <b>${d.value}</b></div>`;
    if (d.desc) h += `<div class="d">${d.desc}</div>`;
    return h;
  }

  private itemHeader(d: ItemDef) {
    const kind = d.weapon ? `${d.weapon.twoHanded ? 'Two-handed' : 'One-handed'} ${d.weapon.kind}` : d.armor ? `${d.armor.heavy ? 'Heavy' : 'Light'} ${d.armor.slot === 'head' ? 'helmet' : 'armour'}` : TYPE_LABEL[d.type] ?? '';
    const rar = d.rarity ? `<span style="color:${RARITY_COLOR[d.rarity]}">${d.rarity}</span> · ` : '';
    return `<div class="dhead">${ico(d, true)}<div><h3>${nm(d)}</h3><div class="dkind">${rar}${kind}${this.g.inv.isEquipped(d.id) ? ' · <span style="color:var(--gold-hi)">equipped</span>' : ''}</div></div></div>`;
  }

  /** Assign an item to the hotbar from the inventory screen. */
  private toHotbar(id: string, slot?: number) {
    const g = this.g;
    const d = item(id);
    if (!d.weapon && slot !== undefined && slot < 3) { g.notify('Slots 1-3 hold your melee weapon, staff and bow.', 'warn'); return; }
    const at = g.inv.assignHotbar(id, slot);
    if (at < 0) { g.notify(`${d.name} can't go on the hotbar.`, 'warn'); return; }
    g.notify(`${d.name} set to hotbar key ${at + 1}`, 'info');
    g.audio.play('click');
    this.openJournal('items');
  }

  private hotbarButtons(d: ItemDef) {
    return this.touchItemButtons(d) + this.hotbarSlots(d);
  }

  /** touch screens have no hover or right-click: tap selects, these buttons act */
  private touchItemButtons(d: ItemDef) {
    if (!this.g.touch) return '';
    const gear = d.weapon || d.armor || d.shield || d.jewelry || d.type === 'ammo';
    const verb = gear ? (this.g.inv.isEquipped(d.id) && d.type !== 'ammo' ? 'Unequip' : 'Equip') : d.effect ? 'Use' : d.tome ? 'Read' : '';
    return `<div style="margin-top:12px;display:flex;gap:8px">${verb ? `<button class="btn small" data-iuse="${d.id}">${verb}</button>` : ''}${d.type === 'quest' ? '' : `<button class="btn small" data-idrop="${d.id}">Drop</button>`}</div>`;
  }

  private hotbarSlots(d: ItemDef) {
    const inv = this.g.inv;
    if (d.type === 'quest' || d.type === 'misc') return '';
    if (d.weapon) {
      const slot = d.weapon.kind === 'bow' ? 2 : d.weapon.kind === 'staff' ? 1 : 0;
      return `<div style="margin-top:12px"><button class="btn small" data-hot="${d.id}">${inv.hotbar[slot] === d.id ? `On hotbar (${slot + 1})` : `Put on hotbar (${slot + 1})`}</button></div>`;
    }
    const at = inv.hotbar.indexOf(d.id);
    return `<div style="margin-top:12px" class="hint">Hotbar: ${[4, 5].map((k) => `<button class="btn small" data-hot="${d.id}" data-slot="${k - 1}" style="${at === k - 1 ? 'color:var(--gold);border-color:var(--gold)' : ''}">${k}</button>`).join(' ')}</div>`;
  }

  private renderItems(tb: HTMLElement, fh: HTMLElement) {
    const inv = this.g.inv;
    const cats = [['all', 'All'], ['weapons', 'Weapons'], ['apparel', 'Apparel'], ['consumables', 'Potions & Food'], ['books', 'Books'], ['misc', 'Misc']];
    const list = inv.items.filter((s) => this.cat === 'all' || this.itemCat(item(s.id)) === this.cat)
      .sort((a, b) => item(a.id).type.localeCompare(item(b.id).type) || item(a.id).name.localeCompare(item(b.id).name));
    const sel = this.selItem && inv.count(this.selItem) ? item(this.selItem) : list[0] ? item(list[0].id) : null;
    tb.innerHTML = `
      <div class="col list">
        <div class="cats">${cats.map(([id, n]) => `<div class="cat ${id === this.cat ? 'sel' : ''}" data-a="cat" data-v="${id}">${n}</div>`).join('')}</div>
        ${list.length ? list.map((s) => {
          const d = item(s.id);
          return `<div class="irow ${inv.isEquipped(s.id) ? 'eq' : ''} ${sel && sel.id === s.id ? 'sel' : ''}" data-a="use" data-v="${s.id}" data-r="${s.id}"><span class="iname">${ico(d)}${nm(d)}</span><span class="q">${s.qty > 1 ? '×' + s.qty : ''}</span></div>`;
        }).join('') : '<div class="hint">Nothing here.</div>'}
      </div>
      <div class="col detail">${sel ? `${this.itemHeader(sel)}${this.itemStats(sel)}${this.hotbarButtons(sel)}` : ''}
        <div style="margin-top:18px" class="stat">Carry weight <b style="color:${this.g.player.overEncumbered ? '#f88' : ''}">${Math.round(inv.weight)} / ${Math.round(this.g.player.carryMax)}</b></div>
        <div class="stat">Armour rating <b>${this.g.stats.armorRating}</b></div>
      </div>`;
    fh.innerHTML = this.g.touch ? '<span>Tap an item, then use, drop or put it on the hotbar</span>'
      : '<span>Click: use / equip</span><span>Hover + 4-5: put on hotbar</span><span>Right-click: drop</span><span>Tab: close</span>';
    tb.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const b = t.closest<HTMLElement>('[data-hot]');
      if (b) this.toHotbar(b.dataset.hot!, b.dataset.slot ? +b.dataset.slot : undefined);
      const u = t.closest<HTMLElement>('[data-iuse]');
      if (u) { this.g.useItem(u.dataset.iuse!); this.selItem = u.dataset.iuse!; this.openJournal('items'); }
      const dr = t.closest<HTMLElement>('[data-idrop]');
      if (dr) { this.g.dropItem(dr.dataset.idrop!); this.openJournal('items'); }
    });
    tb.querySelectorAll<HTMLElement>('[data-a=cat]').forEach((b) => b.addEventListener('click', () => { this.cat = b.dataset.v!; this.renderTab(); }));
    tb.querySelectorAll<HTMLElement>('[data-a=use]').forEach((b) => {
      b.addEventListener('mouseenter', () => {
        this.selItem = b.dataset.v!;
        const d = item(this.selItem);
        const det = tb.querySelector<HTMLElement>('.detail')!;
        tb.querySelectorAll('.irow.sel').forEach((x) => x.classList.remove('sel')); b.classList.add('sel');
        det.innerHTML = `${this.itemHeader(d)}${this.itemStats(d)}${this.hotbarButtons(d)}<div style="margin-top:18px" class="stat">Carry weight <b>${Math.round(inv.weight)} / ${Math.round(this.g.player.carryMax)}</b></div><div class="stat">Armour rating <b>${this.g.stats.armorRating}</b></div>`;
      });
      b.addEventListener('click', () => {
        if (!this.g.touch) this.g.useItem(b.dataset.v!);
        this.selItem = b.dataset.v!;
        this.openJournal('items');
      });
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); this.g.dropItem(b.dataset.v!); this.openJournal('items'); });
    });
  }

  private toSpellbar(id: SpellId, slot?: number) {
    const st = this.g.stats;
    const at = st.addToSpellbar(id, slot);
    if (at < 0) { this.g.notify('Spell bar is full. Pick a key for it.', 'warn'); return; }
    this.g.notify(`${SPELLS[id].name} set to key ${(at + 6) % 10}`, 'info');
    this.g.audio.play('click');
    this.openJournal('magic');
  }

  private renderMagic(tb: HTMLElement, fh: HTMLElement) {
    const st = this.g.stats;
    if (!this.selSpell || !st.spells.includes(this.selSpell)) this.selSpell = st.activeSpell ?? st.spells[0] ?? null;
    const sel = this.selSpell;
    const keyOf = (id: SpellId) => { const i = st.spellbar.indexOf(id); return i >= 0 ? `<span class="keycap">${(i + 6) % 10}</span>` : ''; };
    tb.innerHTML = `
      <div class="col list">
        <div class="spellbar-edit">${st.spellbar.map((id, i) => `<div class="sbslot ${id ? '' : 'empty'}" ${id ? `style="--sc:#${SPELLS[id].color.toString(16).padStart(6, '0')}"` : ''}><span class="keycap">${(i + 6) % 10}</span>${id ? SPELLS[id].name : '—'}</div>`).join('')}</div>
        ${st.spells.length ? st.spells.map((id) => {
          const s = SPELLS[id];
          return `<div class="irow ${id === sel ? 'sel' : ''} ${id === st.activeSpell ? 'eq' : ''}" data-v="${id}"><span>${keyOf(id)}${s.name}</span><span class="q">${s.cost} magicka</span></div>`;
        }).join('') : '<div class="hint">You know no spells. Read spell tomes to learn them.</div>'}
      </div>
      <div class="col detail">${sel ? `<h3>${SPELLS[sel].name}</h3>
        <div class="stat">School <b>${SPELLS[sel].school === 'destruction' ? 'Destruction' : 'Restoration'}</b></div>
        <div class="stat">Cost <b>${SPELLS[sel].cost}</b></div>
        ${SPELLS[sel].damage ? `<div class="stat">Damage <b>${SPELLS[sel].damage}</b></div>` : ''}
        <div class="d">${SPELLS[sel].desc}</div>
        <div style="margin-top:12px" class="hint">Spell key: ${[6, 7, 8, 9, 0].map((k, i) => `<button class="btn small" data-sk="${i}" style="${st.spellbar[i] === sel ? 'color:var(--gold);border-color:var(--gold)' : ''}">${k}</button>`).join(' ')}</div>` : ''}
        <div class="stat" style="margin-top:16px">Magicka <b>${Math.round(st.magicka)} / ${st.maxMagicka}</b></div>
      </div>`;
    fh.innerHTML = this.g.touch ? '<span>Tap: select / ready spell</span><span>Pick a spell, then a key below to put it on the spell bar</span>'
      : '<span>Click: select / ready spell</span><span>Hover + 6-0: assign key</span><span>6-0: cast in game · F: recast readied</span>';
    tb.querySelectorAll<HTMLElement>('.irow').forEach((b) => {
      b.addEventListener('mouseenter', () => { this.selSpell = b.dataset.v as SpellId; });
      b.addEventListener('click', () => { st.activeSpell = b.dataset.v as SpellId; this.selSpell = st.activeSpell; this.openJournal('magic'); });
    });
    tb.querySelectorAll<HTMLElement>('[data-sk]').forEach((b) => b.addEventListener('click', () => { if (sel) this.toSpellbar(sel, parseInt(b.dataset.sk!, 10)); }));
  }

  private renderSkills(tb: HTMLElement, fh: HTMLElement) {
    const st = this.g.stats;
    const lvl = st.attrPoints > 0 ? `<div class="levelup"><span class="cinzel" style="color:var(--gold)">Level up!</span> Choose an attribute (${st.attrPoints}):
      <button class="btn small" data-at="health">Health +10</button><button class="btn small" data-at="magicka">Magicka +10</button><button class="btn small" data-at="stamina">Stamina +10</button></div>` : '';
    tb.innerHTML = `<div class="col" style="flex:1">
      ${lvl}
      <div style="display:flex;justify-content:space-between;margin-bottom:8px" class="cinzel"><span>Level ${st.level}</span><span>Perk points: <b style="color:var(--gold)">${st.perkPoints}</b></span></div>
      <div class="bar" style="height:6px;margin-bottom:12px"><div class="fill" style="width:${(st.xp / st.xpToNext) * 100}%;background:linear-gradient(#e8d080,#8a7440)"></div></div>
      <div class="skillgrid">${SKILL_IDS.map((s) => `
        <div class="skill" title="${SKILL_DESC[s]}"><div class="sn"><span>${SKILL_NAMES[s]}</span><b>${st.skill(s)}</b></div>
          <div class="bar"><div class="fill" style="width:${st.skillProgress(s) * 100}%"></div></div>
          ${PERKS.filter((p) => p.skill === s).map((p) => {
            const c = st.has(p.id) ? 'have' : st.canTakePerk(p.id) ? 'can' : 'lock';
            return `<div class="perk ${c}" data-p="${p.id}" title="${p.desc}">${st.has(p.id) ? '◆' : '◇'} ${p.name} <span style="float:right;opacity:.7">${p.req}</span><div style="font-size:12px;opacity:.75">${p.desc}</div></div>`;
          }).join('')}
        </div>`).join('')}</div></div>`;
    fh.innerHTML = '<span>Skills improve as you use them. Every skill increase grants character XP.</span><span>Click a green perk to unlock it.</span>';
    tb.querySelectorAll<HTMLElement>('[data-at]').forEach((b) => b.addEventListener('click', () => {
      st.chooseAttribute(b.dataset.at as 'health' | 'magicka' | 'stamina');
      this.g.audio.play('skill');
      this.openJournal('skills');
    }));
    tb.querySelectorAll<HTMLElement>('.perk.can').forEach((b) => b.addEventListener('click', () => {
      if (st.takePerk(b.dataset.p as never)) { this.g.audio.play('levelup', 0.6); this.g.notify(`Perk unlocked: ${PERKS.find((p) => p.id === b.dataset.p)!.name}`, 'level'); }
      this.openJournal('skills');
    }));
  }

  private renderQuests(tb: HTMLElement, fh: HTMLElement) {
    const q = this.g.quests;
    const list = q.list();
    const sel = this.selQuest && q.state[this.selQuest] ? this.selQuest : list.find(([, s]) => !s.done)?.[0] ?? list[0]?.[0];
    const kindLbl = { main: 'MAIN', side: 'SIDE', misc: 'MISC' };
    let detail = '';
    if (sel) {
      const def = QUESTS[sel];
      const s = q.state[sel];
      const stages = Object.keys(def.stages).map(Number).filter((n) => n <= s.stage && n !== 100).sort((a, b) => a - b);
      detail = `<h3>${def.name}</h3><div class="d">${def.summary}</div>
        ${stages.map((n) => `<div class="obj ${n < s.stage || s.done ? 'past' : ''}">◇ ${def.stages[n].text}${sel === 'wolves' && n === 10 ? ` (${Math.min(5, s.count)}/5)` : ''}${sel === 'crystals' ? ` (${this.g.stats.crystals}/${TOTAL_CRYSTALS})` : ''}</div>`).join('')}
        ${s.done ? `<div class="obj" style="color:var(--gold)">✓ ${def.stages[100]?.text ?? 'Completed'}</div>` : `<button class="btn small" style="margin-top:12px" data-track="${sel}">${q.tracked === sel ? 'Tracking' : 'Track quest'}</button>`}`;
    }
    tb.innerHTML = `<div class="col list">${list.length ? list.map(([id, s]) => `<div class="quest ${s.done ? 'done' : ''} ${id === sel ? 'sel' : ''}" data-q="${id}"><span class="kind">${kindLbl[QUESTS[id].kind]}</span>${QUESTS[id].name}</div>`).join('') : '<div class="hint">No quests yet. Talk to the people of Oakvale.</div>'}</div>
      <div class="col detail">${detail || '<div class="empty-pane"><div class="orn">❦</div>Your journal is empty.<br>Every village has someone in need of a hand.</div>'}</div>`;
    fh.innerHTML = '<span>The tracked quest is shown on your compass with a gold marker.</span>';
    tb.querySelectorAll<HTMLElement>('[data-q]').forEach((b) => b.addEventListener('click', () => { this.selQuest = b.dataset.q!; this.openJournal('quests'); }));
    tb.querySelectorAll<HTMLElement>('[data-track]').forEach((b) => b.addEventListener('click', () => { q.tracked = b.dataset.track!; this.openJournal('quests'); }));
  }

  private deedRow(d: Deed) {
    const pct = Math.min(100, (d.count / d.need) * 100);
    const reward = [d.xp ? `${d.xp} XP` : '', d.gold ? `${d.gold} gold` : '', d.id.startsWith('w') ? 'an epic item' : ''].filter(Boolean).join(' · ');
    return `<div class="deed ${d.done ? 'done' : ''}"><div class="dt"><span>${esc(d.text)}</span><span>${Math.min(d.count, d.need)}/${d.need}</span></div>
      <div class="bar"><div class="fill" style="width:${pct}%"></div></div><div class="dr">Reward: ${reward}</div></div>`;
  }

  private renderDeeds(tb: HTMLElement, fh: HTMLElement) {
    const G = this.g.goals;
    G.rollover(false);
    const s = G.s;
    const n = s.streak;
    // the next seven days of the streak, with the gift days marked
    const pips = Array.from({ length: 7 }, (_, i) => {
      const day = Math.max(0, n - (n % 7)) + i + 1;
      const gift = G.streakReward(day);
      return `<span class="${day <= n ? 'on' : ''} ${gift ? 'gift' : ''} ${gift === 'epic' ? 'epic' : ''}" title="Day ${day}${gift ? `: ${gift} item` : ''}">${day}</span>`;
    }).join('');
    const doneToday = s.daily.length > 0 && s.daily.every((d) => d.done);
    tb.innerHTML = `<div class="col list">
        <h3><span>Daily deeds</span><span class="dim" style="font-size:14px">new deeds in ${untilMidnight()}</span></h3>
        ${s.daily.map((d) => this.deedRow(d)).join('')}
        <h3 style="margin-top:18px"><span>Weekly hunt</span></h3>
        ${s.weekly.map((d) => this.deedRow(d)).join('')}
      </div>
      <div class="col detail">
        <div class="streak"><div class="sn">${n}</div><div class="sl">day streak</div>
          <div class="pips">${pips}</div>
          <div class="hint">${doneToday ? 'Today\'s deeds are done. Come back tomorrow to grow your streak.' : 'Finish all three daily deeds today to grow your streak.'}<br>Each streak day pays gold. Every 3rd day adds a rare item, every 7th an epic one.</div>
          <div class="stat" style="margin-top:10px">Best streak <b>${s.bestStreak} day${s.bestStreak === 1 ? '' : 's'}</b></div>
        </div>
        <h3>Next goals</h3>
        ${G.nextGoals().map((l) => `<div class="obj">◇ ${esc(l)}</div>`).join('')}
      </div>`;
    fh.innerHTML = `<span>Deeds follow your real calendar and reset at midnight. ${this.g.touch ? '' : 'Press O to open this page.'}</span>`;
  }

  private renderCodex(tb: HTMLElement, fh: HTMLElement) {
    const G = this.g.goals;
    const g = this.g;
    const types = (Object.keys(ENEMIES) as EnemyType[]).filter((t) => !ENEMIES[t].passive);
    const wild = (Object.keys(ENEMIES) as EnemyType[]).filter((t) => ENEMIES[t].passive);
    const row = (t: EnemyType) => {
      const d = ENEMIES[t];
      const k = G.s.codex[t] ?? 0;
      if (!k) return `<div class="beast unknown"><div class="bn">???<small>Not yet slain</small></div></div>`;
      const tip = d.tip ? `<em class="tip">${d.tip}</em>` : d.trait ? `<em class="tip">${TRAIT_TIP[d.trait]}</em>` : '';
      if (d.boss) return `<div class="beast"><div class="bn">${d.name}<small>Slain ×${k}</small>${tip}</div><div class="stars">♛</div></div>`;
      const tier = G.baneTier(t);
      const next = BANE_TIERS[tier];
      const prev = tier ? BANE_TIERS[tier - 1] : 0;
      const pct = next ? ((k - prev) / (next - prev)) * 100 : 100;
      return `<div class="beast"><div class="bn">${d.name}<small>${k} slain${next ? ` · Bane ${'I'.repeat(tier + 1)} at ${next}` : ' · Bane III'}</small>${tip}</div>
        <div class="bar"><div class="fill" style="width:${pct}%"></div></div><div class="stars">${'★'.repeat(tier)}${'☆'.repeat(3 - tier)}</div></div>`;
    };
    const found = types.filter((t) => (G.s.codex[t] ?? 0) > 0).length;
    tb.innerHTML = `<div class="col list"><h3><span>Bestiary</span><span class="dim" style="font-size:14px">${found}/${types.length}</span></h3>${types.map(row).join('')}
        <h3 style="margin-top:14px"><span>Wildlife</span></h3>${wild.map((t) => `<div class="beast ${G.s.codex[t] ? '' : 'unknown'}"><div class="bn">${G.s.codex[t] ? ENEMIES[t].name : '???'}<small>${G.s.codex[t] ?? 0} hunted</small></div></div>`).join('')}</div>
      <div class="col detail">
        <h3>Collections</h3>
        <div class="stat">Places discovered <b>${g.discovered.size}/${POIS.length}</b></div>
        <div class="stat">Vitality Crystals <b>${g.stats.crystals}/${TOTAL_CRYSTALS}</b></div>
        <div class="stat">Bestiary entries <b>${found}/${types.length}</b></div>
        <div class="stat">Banes earned <b>${types.reduce((a, t) => a + (ENEMIES[t].boss ? 0 : G.baneTier(t)), 0)}/${types.filter((t) => !ENEMIES[t].boss).length * 3}</b></div>
        <div class="stat">Foes defeated <b>${g.stats.kills}</b></div>
        <h3 style="margin-top:16px">Fortune</h3>
        <div class="d">If ${PITY_KILLS} foes in a row drop nothing epic, the next one always does.</div>
        <div class="bar" style="height:8px;margin:8px 0"><div class="fill" style="width:${(G.s.pity / PITY_KILLS) * 100}%;background:linear-gradient(#e0b0ff,#7a3ab0)"></div></div>
        <div class="stat">Kills since your last epic drop <b>${G.s.pity}/${PITY_KILLS}</b></div>
      </div>`;
    fh.innerHTML = '<span>Each Bane tier (5, 25 and 100 kills) grants XP and permanently raises your damage against that foe by 3%, 6% or 10%.</span>';
  }

  private buildMapBase(size: number) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const T = this.g.terrain;
    const col = new THREE.Color();
    // heights first, so contour lines can compare neighbours
    const H = new Float32Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      H[j * size + i] = T.heightAt(-WORLD_HALF + ((i + 0.5) / size) * WORLD_HALF * 2, -WORLD_HALF + ((j + 0.5) / size) * WORLD_HALF * 2);
    }
    const paper = [0.93, 0.86, 0.7];
    const hash = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = -WORLD_HALF + ((i + 0.5) / size) * WORLD_HALF * 2;
        const z = -WORLD_HALF + ((j + 0.5) / size) * WORLD_HALF * 2;
        const h = H[j * size + i];
        let r: number, gg: number, b: number;
        if (h < 0) {
          // inked water: blue-grey wash, darker toward the shore line
          const shore = Math.max(H[j * size + Math.min(size - 1, i + 1)], H[Math.min(size - 1, j + 1) * size + i], H[j * size + Math.max(0, i - 1)], H[Math.max(0, j - 1) * size + i]) >= 0;
          const deep = Math.min(1, -h / 25);
          r = 0.55 - deep * 0.14; gg = 0.64 - deep * 0.12; b = 0.66 - deep * 0.06;
          if (shore) { r *= 0.55; gg *= 0.6; b *= 0.68; }
          else if ((j % 6 === 0) && hash(i >> 3, j) > 0.55) { r *= 0.9; gg *= 0.92; b *= 0.95; } // hatched ripples
        } else {
          const n = T.normalAt(x, z);
          T.surfaceColor(x, z, h, n.y, col);
          // watercolour: keep a little of the land's hue over warm paper
          const l = col.r * 0.3 + col.g * 0.55 + col.b * 0.15;
          r = paper[0] * (0.62 + 0.38 * (col.r / Math.max(0.05, l)) * 0.55 + 0.2);
          gg = paper[1] * (0.62 + 0.38 * (col.g / Math.max(0.05, l)) * 0.55 + 0.2);
          b = paper[2] * (0.62 + 0.38 * (col.b / Math.max(0.05, l)) * 0.55 + 0.2);
          const shade = Math.max(0.55, Math.min(1.2, 0.86 + (n.x - n.z) * 0.55));
          r *= shade; gg *= shade; b *= shade;
          // contour lines every 25 m, bolder every 100 m
          const c0 = Math.floor(h / 25), cR = Math.floor(H[j * size + Math.min(size - 1, i + 1)] / 25), cD = Math.floor(H[Math.min(size - 1, j + 1) * size + i] / 25);
          if (c0 !== cR || c0 !== cD) { const k = Math.max(c0, cR, cD) % 4 === 0 ? 0.62 : 0.8; r *= k; gg *= k * 0.98; b *= k * 0.95; }
          // roads in brown ink
          const rd = T.roadDistanceAt(x, z);
          if (rd < 4.2) { const k = rd < 2.6 ? 0.42 : 0.7; r = r * k + 0.16 * (1 - k); gg = gg * k + 0.1 * (1 - k); b = b * k + 0.05 * (1 - k); }
          // a green wash on the lowlands, fading out up the slopes
          const lush = Math.max(0, 1 - h / 45) * (n.y > 0.9 ? 1 : 0.5);
          r *= 1 - lush * 0.1; b *= 1 - lush * 0.16;
        }
        // paper grain
        const grain = 0.94 + hash(i, j) * 0.08;
        const k = (j * size + i) * 4;
        img.data[k] = Math.min(255, r * grain * 255); img.data[k + 1] = Math.min(255, gg * grain * 255); img.data[k + 2] = Math.min(255, b * grain * 255); img.data[k + 3] = 255;
      }
    }
    this.mapBase = img;
  }

  private renderMap(tb: HTMLElement, fh: HTMLElement) {
    const size = 512;
    if (!this.mapBase) this.buildMapBase(size);
    tb.innerHTML = `<div class="mapwrap"><canvas width="${size}" height="${size}" style="width:min(64vh,100%);height:auto"></canvas>
      <div class="maplegend"><span style="color:#ff6050">▲</span> you <span style="color:#ffd860">▼</span> quest <b style="color:#ffd24a;font-family:Georgia,serif">!</b> quest to take <span style="color:#c8a050">●</span> discovered place · click one to fast travel</div></div>`;
    const cv = tb.querySelector('canvas')!;
    this.mapCanvas = cv;
    const ctx = cv.getContext('2d')!;
    ctx.putImageData(this.mapBase!, 0, 0);
    // burnt edges and a compass rose
    const vg = ctx.createRadialGradient(size / 2, size / 2, size * 0.36, size / 2, size / 2, size * 0.74);
    vg.addColorStop(0, 'rgba(60,40,20,0)'); vg.addColorStop(1, 'rgba(60,36,16,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, size, size);
    drawCompassRose(ctx, size - 58, 58, 38);
    const toMap = (x: number, z: number) => [((x + WORLD_HALF) / (WORLD_HALF * 2)) * size, ((z + WORLD_HALF) / (WORLD_HALF * 2)) * size];
    const g = this.g;
    ctx.font = '13px Cinzel, serif';
    ctx.textAlign = 'center';
    for (const p of POIS) {
      if (!g.discovered.has(p.id)) continue;
      const [mx, my] = toMap(p.x, p.z);
      ctx.fillStyle = '#2a1c10'; ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#c8a050'; ctx.beginPath(); ctx.arc(mx, my, 2.6, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(240,226,196,0.9)'; ctx.lineWidth = 3; ctx.strokeText(p.name, mx, my - 9);
      ctx.fillStyle = '#2a1c10'; ctx.fillText(p.name, mx, my - 9);
    }
    for (const [id, s] of Object.entries(g.quests.state)) {
      if (s.done) continue;
      let m = QUESTS[id].stages[s.stage]?.marker?.(g);
      if (!m) continue;
      const dz = dungeonAt(m.x);
      if (dz) { const d = g.structures.doors.find((x) => x.id === `${dz}_enter`)!; m = new THREE.Vector3(d.x, 0, d.z); }
      const [mx, my] = toMap(m.x, m.z);
      ctx.fillStyle = id === g.quests.tracked ? '#ffd860' : '#b09040';
      ctx.beginPath(); ctx.moveTo(mx - 7, my - 12); ctx.lineTo(mx + 7, my - 12); ctx.lineTo(mx, my); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // people with a quest for you; hover one to see who
    // a town's worth of people share one mark, with a count
    const givers: { mx: number; my: number; names: string[]; n: number }[] = [];
    for (const q of g.questMarks.allGivers()) {
      const [mx, my] = toMap(q.x, q.z);
      const c = givers.find((o) => Math.hypot(o.mx / o.n - mx, o.my / o.n - my) < 22);
      if (c) { c.mx += mx; c.my += my; c.n++; c.names.push(...q.names); } else givers.push({ mx, my, n: 1, names: [...q.names] });
    }
    for (const q of givers) { q.mx = q.mx / q.n + 10; q.my = q.my / q.n + 4; } // below and right of the place's dot, clear of its name
    ctx.textAlign = 'center';
    for (const q of givers) {
      ctx.font = 'bold 22px Georgia, serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(30,18,6,0.95)'; ctx.strokeText('!', q.mx, q.my + 8);
      ctx.fillStyle = '#ffd24a'; ctx.fillText('!', q.mx, q.my + 8);
      if (q.names.length > 1) {
        ctx.font = 'bold 11px Georgia, serif';
        ctx.lineWidth = 3; ctx.strokeText(`${q.names.length}`, q.mx + 9, q.my + 10);
        ctx.fillStyle = '#fff2c0'; ctx.fillText(`${q.names.length}`, q.mx + 9, q.my + 10);
      }
    }
    ctx.font = '13px Cinzel, serif';
    cv.addEventListener('mousemove', (e) => {
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * (cv.width / r.width), y = (e.clientY - r.top) * (cv.height / r.height);
      const near = givers.filter((q) => Math.hypot(q.mx - x, q.my - y) < 14);
      cv.title = near.length ? `Quest to take: ${near.flatMap((q) => q.names).join(', ')}` : '';
    });
    if (g.treasureSite) {
      const [tx, ty] = toMap(g.treasureSite.x, g.treasureSite.z);
      ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(tx - 7, ty - 7); ctx.lineTo(tx + 7, ty + 7); ctx.moveTo(tx + 7, ty - 7); ctx.lineTo(tx - 7, ty + 7); ctx.stroke();
      ctx.strokeStyle = '#e03020'; ctx.lineWidth = 3; ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('Treasure', tx, ty - 12);
      ctx.fillStyle = '#ffb090'; ctx.fillText('Treasure', tx, ty - 12);
    }
    const pp = g.player.indoor ? (() => { const d = g.structures.doors.find((x) => x.id === `${dungeonAt(g.player.pos.x)}_enter`)!; return new THREE.Vector3(d.x, 0, d.z); })() : g.player.pos;
    const [px, py] = toMap(pp.x, pp.z);
    const yaw = g.player.camYaw + Math.PI;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#ff4040'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    fh.innerHTML = this.g.touch ? '<span>Tap a discovered location to fast travel.</span>' : '<span>Click a discovered location to fast travel.</span><span>M: close</span>';
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect();
      const mx = ((e.clientX - r.left) / r.width) * size, my = ((e.clientY - r.top) / r.height) * size;
      let best: typeof POIS[number] | null = null, bd = 14;
      for (const p of POIS) {
        if (!g.discovered.has(p.id)) continue;
        const [x, y] = toMap(p.x, p.z);
        const d = Math.hypot(x - mx, y - my);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) g.fastTravel(best.id);
    });
  }

  private renderChar(tb: HTMLElement, fh: HTMLElement) {
    const g = this.g;
    const st = g.stats;
    const w = g.inv.equipped.weapon ? item(g.inv.equipped.weapon) : null;
    const dmg = w?.weapon ? Math.round(w.weapon.damage * (1 + (st.skill(w.weapon.skill) - 15) * 0.012)) : 4;
    tb.innerHTML = `<div class="col" style="flex:1">
        <h3 class="cinzel" style="font-size:26px;margin:0">${esc(st.name)}</h3>
        <div class="d">${RACES[st.race].name} · Level ${st.level}</div>
        <div class="stat">Health <b>${Math.round(st.health)} / ${st.maxHealth}</b></div>
        <div class="stat">Magicka <b>${Math.round(st.magicka)} / ${st.maxMagicka}</b></div>
        <div class="stat">Stamina <b>${Math.round(st.stamina)} / ${st.maxStamina}</b></div>
        <div class="stat">Armour rating <b>${st.armorRating}</b></div>
        <div class="stat">Weapon damage <b>${dmg}</b></div>
        <div class="stat">Experience <b>${st.xp} / ${st.xpToNext}</b></div>
        <div class="stat">Vitality Crystals <b>${st.crystals} / ${TOTAL_CRYSTALS}</b></div>
        <div class="stat">Blessing <b>${st.blessing ? st.blessing[0].toUpperCase() + st.blessing.slice(1) : 'None'}</b></div>
      </div>
      <div class="col detail">
        <div class="stat">Gold <b>${g.inv.gold}</b></div>
        <div class="stat">Enemies slain <b>${st.kills}</b></div>
        <div class="stat">Places discovered <b>${g.discovered.size} / ${POIS.length}</b></div>
        <div class="stat">Quests completed <b>${Object.values(g.quests.state).filter((s) => s.done).length}</b></div>
        <div class="stat">Days passed <b>${g.day}</b></div>
        <div class="stat">Perks <b>${st.perks.size}</b></div>
        <div class="d" style="margin-top:16px">${RACES[st.race].desc}</div>
      </div>`;
    fh.innerHTML = '';
  }

  // -------------------------------------------------------------- dialogue
  openDialogue(name: string, title: string | undefined, tree: DTree, npcId?: string) {
    this.hud.show(false);
    this.dialogue = { name, title, tree, node: 'start', npcId };
    this.renderDialogue();
  }

  private currentOptions() {
    const d = this.dialogue!;
    const node: DNode = d.tree[d.node];
    return node.options.filter((o) => !o.if || o.if(this.g));
  }

  private renderDialogue() {
    const d = this.dialogue!;
    const node = d.tree[d.node];
    const text = typeof node.text === 'function' ? node.text(this.g) : node.text;
    const opts = this.currentOptions();
    this.open('dialogue', `
      <div class="dialogue panel">
        <div class="who">${d.name}${d.title ? `<small>${d.title}</small>` : ''}</div>
        <div class="text">${text}</div>
        ${opts.map((o, i) => `<div class="opt" data-i="${i}"><span class="n">${i + 1}</span>${typeof o.text === 'function' ? o.text(this.g) : o.text}</div>`).join('')}
      </div>`);
    this.layer.querySelectorAll<HTMLElement>('.opt').forEach((b) => b.addEventListener('click', () => this.chooseOption(+b.dataset.i!)));
  }

  private chooseOption(i: number) {
    if (!this.dialogue) return;
    const o = this.currentOptions()[i];
    if (!o) return;
    this.g.audio.play('click');
    const wasMode = this.mode;
    const d = this.dialogue;
    if (o.end) { this.close(); o.do?.(this.g); return; }
    o.do?.(this.g);
    if (this.mode !== wasMode || this.dialogue !== d) return;
    if (o.next) { d.node = o.next; this.renderDialogue(); }
  }

  // ----------------------------------------------------------------- trade
  openTrade(id: string) {
    this.tradeId = id;
    const g = this.g;
    const m = g.merchants[id];
    const npc = g.npcs.find((n) => n.def.id === id)!;
    const buys = npc.def.merchant!.buys;
    const sell = g.inv.items.filter((s) => buys.includes(item(s.id).type) && item(s.id).type !== 'quest' && item(s.id).value > 0);
    this.hud.show(false);
    this.open('trade', `
      <div class="overlay"><div class="panel trade">
        <h2>Trading with ${npc.def.name}</h2>
        <div class="cols">
          <div><h3><span>${npc.def.name}'s wares</span><span class="gold">${m.gold} gold</span></h3>
            ${m.stock.filter((s) => s.qty > 0).map((s) => {
              const p = g.buyPrice(s.id);
              return `<div class="irow ${p > g.inv.gold ? 'cant' : ''}" data-buy="${s.id}"><span class="iname">${ico(item(s.id))}${nm(item(s.id))} <span class="q">${s.qty > 1 ? '×' + s.qty : ''}</span></span><span class="price">${p}</span></div>`;
            }).join('') || '<div class="hint">Sold out.</div>'}
          </div>
          <div><h3><span>Your goods</span><span class="gold">${g.inv.gold} gold</span></h3>
            ${sell.map((s) => {
              const p = g.sellPrice(s.id);
              return `<div class="irow ${g.inv.isEquipped(s.id) ? 'eq' : ''} ${p > m.gold ? 'cant' : ''}" data-sell="${s.id}"><span class="iname">${ico(item(s.id))}${nm(item(s.id))} <span class="q">${s.qty > 1 ? '×' + s.qty : ''}</span></span><span class="price">${p}</span></div>`;
            }).join('') || '<div class="hint">Nothing this merchant wants.</div>'}
          </div>
        </div>
        <div id="tdet" class="detail" style="border:none;padding:10px 0 0;min-height:60px"></div>
        <button class="btn small" data-a="close">Done</button>
      </div></div>`);
    const det = this.layer.querySelector<HTMLElement>('#tdet')!;
    this.layer.querySelectorAll<HTMLElement>('[data-buy],[data-sell]').forEach((b) => {
      const id2 = b.dataset.buy ?? b.dataset.sell!;
      b.addEventListener('mouseenter', () => { const d = item(id2); det.innerHTML = `<b>${nm(d)}</b> — ${this.itemStats(d).replace(/<div class="stat">/g, '<span style="margin-right:14px">').replace(/<\/div>/g, '</span>')}`; });
    });
    this.layer.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) => b.addEventListener('click', () => { g.buy(id, b.dataset.buy!); this.openTrade(id); }));
    this.layer.querySelectorAll<HTMLElement>('[data-sell]').forEach((b) => b.addEventListener('click', () => { g.sell(id, b.dataset.sell!); this.openTrade(id); }));
    this.bind({ close: () => this.close() });
  }

  // -------------------------------------------------------------- crafting
  openCrafting(station: Station, sel?: string) {
    const g = this.g;
    const list = RECIPES.filter((r) => r.station === station);
    const can = (r: typeof list[number]) => r.inputs.every(([id, n]) => g.inv.count(id) >= n);
    const pick = list.find((r) => r.id === sel) ?? list.find(can) ?? list[0];
    this.hud.show(false);
    const verb = station === 'forge' ? 'Forge' : station === 'alchemy' ? 'Brew' : 'Cook';
    this.open('craft', `
      <div class="overlay"><div class="panel trade">
        <h2>${STATION_NAMES[station]}</h2>
        <div class="cols">
          <div>${list.map((r) => `<div class="irow ${can(r) ? '' : 'cant'} ${r === pick ? 'eq' : ''}" data-r="${r.id}"><span>${item(r.output).name}${r.qty > 1 ? ` ×${r.qty}` : ''}</span><span class="q">${can(r) ? 'ready' : ''}</span></div>`).join('')}</div>
          <div class="detail">${pick ? `<h3>${item(pick.output).name}${pick.qty > 1 ? ` ×${pick.qty}` : ''}</h3>
            <div class="d">Requires:</div>
            ${pick.inputs.map(([id, n]) => { const have = g.inv.count(id); return `<div class="stat">${item(id).name} <b style="color:${have >= n ? '#8f8' : '#f88'}">${have} / ${n}</b></div>`; }).join('')}
            <div style="margin-top:12px">${this.itemStats(item(pick.output))}</div>
            <button class="btn small" style="margin-top:12px" data-a="craft" ${can(pick) ? '' : 'disabled'}>${verb}</button>` : ''}
          </div>
        </div>
        <p class="hint">${station === 'forge' ? 'Iron and steel ingots are sold by Greta. Hides come from deer and wolves; wyvern scales from Skyrend.' : station === 'alchemy' ? 'Redbloom grows in meadows, capcrown mushrooms in forests. Spirits leave ectoplasm; the dead leave grave dust.' : 'Hunt deer for raw meat.'}</p>
        <button class="btn small" data-a="close">Done</button>
      </div></div>`);
    this.layer.querySelectorAll<HTMLElement>('[data-r]').forEach((b) => b.addEventListener('click', () => this.openCrafting(station, b.dataset.r)));
    this.bind({
      close: () => this.close(),
      craft: () => { if (pick) { g.craft(pick.id); this.openCrafting(station, pick.id); } },
    });
  }

  // ---------------------------------------------------------- notice board
  openBoard() {
    const g = this.g;
    const B = g.bounties;
    this.hud.show(false);
    this.open('board', `
      <div class="overlay"><div class="panel" style="width:min(680px,94vw)">
        <h2>Oakvale Notice Board</h2>
        ${B.list.map((b) => {
          const stage = g.quests.stage(b.id);
          const status = !b.accepted ? `<button class="btn small" data-acc="${b.id}">Accept</button>`
            : stage === 20 ? `<button class="btn small" style="color:var(--gold)" data-turn="${b.id}">Collect ${b.gold} gold</button>`
              : `<span class="hint">In progress ${b.kind === 'cull' ? `(${B.progress(b)}/${b.need})` : ''}</span>`;
          return `<div class="skill" style="margin-bottom:10px"><div class="sn"><span>${b.title}</span><b>${b.gold} gold</b></div>
            <div class="d" style="margin:6px 0">${b.desc}</div>${status}</div>`;
        }).join('') || '<div class="hint">No notices right now. Check back in a few days.</div>'}
        <p class="hint">New notices are posted every few days.</p>
        <button class="btn small" data-a="close">Done</button>
      </div></div>`);
    this.layer.querySelectorAll<HTMLElement>('[data-acc]').forEach((b) => b.addEventListener('click', () => { B.accept(b.dataset.acc!); this.openBoard(); }));
    this.layer.querySelectorAll<HTMLElement>('[data-turn]').forEach((b) => b.addEventListener('click', () => { B.turnIn(b.dataset.turn!); this.openBoard(); }));
    this.bind({ close: () => this.close() });
  }

  // ------------------------------------------------------------- container
  openContainer(c: Container, onTake: () => void) {
    this.container = { c, onTake };
    this.hud.show(false);
    this.renderContainer();
  }

  private renderContainer() {
    const { c } = this.container!;
    this.open('container', `
      <div class="overlay clear"><div class="panel" style="width:min(460px,92vw);margin-left:40vw">
        <h2>${c.name}</h2>
        ${c.gold > 0 ? `<div class="irow" data-take="__gold"><span class="gold">Gold</span><span class="q">${c.gold}</span></div>` : ''}
        ${c.items.map((s, i) => `<div class="irow" data-take="${i}"><span class="iname">${ico(item(s.id))}${nm(item(s.id))}</span><span class="q">${s.qty > 1 ? '×' + s.qty : ''}</span></div>`).join('')}
        ${!c.items.length && c.gold <= 0 ? '<div class="hint">Empty.</div>' : ''}
        <div style="display:flex;gap:10px;margin-top:14px"><button class="btn small" data-a="all">Take All [R]</button><button class="btn small" data-a="close">Close [E]</button></div>
      </div></div>`);
    this.layer.querySelectorAll<HTMLElement>('[data-take]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.take!;
      if (k === '__gold') { this.g.giveGold(c.gold); c.gold = 0; }
      else { const s = c.items[+k]; this.g.giveItem(s.id, s.qty); c.items.splice(+k, 1); }
      this.container!.onTake();
      this.renderContainer();
    }));
    this.bind({ all: () => this.takeAll(), close: () => this.close() });
  }

  private takeAll() {
    if (!this.container) return;
    const { c, onTake } = this.container;
    if (c.gold > 0) { this.g.giveGold(c.gold); c.gold = 0; }
    for (const s of c.items) this.g.giveItem(s.id, s.qty);
    c.items = [];
    onTake();
    this.close();
  }

  // ------------------------------------------------------------ death/wait
  openDeath() {
    this.hud.show(false);
    this.open('death', `<div class="death"><h1 class="cinzel">You Have Fallen</h1>
      <button class="btn" data-a="load" ${this.g.saveExists() ? '' : 'disabled'}>Load Last Save</button>
      <button class="btn" data-a="respawn">Awaken in Oakvale (lose 10% gold)</button>
      <button class="btn" data-a="menu">Main Menu</button></div>`);
    this.bind({
      load: () => { this.close(); this.g.loadGame(); },
      respawn: () => { this.close(); this.g.respawnPlayer(); },
      menu: () => this.g.toMainMenu(),
    });
  }

  openWait() {
    if (this.g.player.combatTimer > 0) { this.g.notify('You cannot wait with enemies nearby.', 'warn'); return; }
    this.hud.show(false);
    let hours = 1;
    this.open('wait', `<div class="overlay"><div class="panel" style="width:360px;text-align:center">
      <h2>Wait</h2><div class="cinzel" style="font-size:30px" id="wh">1 hour</div>
      <input type="range" min="1" max="24" value="1" id="wr" style="width:100%;accent-color:var(--gold);margin:14px 0">
      <div style="display:flex;gap:10px;justify-content:center"><button class="btn small" data-a="wait">Wait</button><button class="btn small" data-a="close">Cancel</button></div>
      <p class="hint">Waiting does not restore health unless you sleep in a bed.</p></div></div>`);
    const r = this.layer.querySelector<HTMLInputElement>('#wr')!;
    r.addEventListener('input', () => { hours = +r.value; this.layer.querySelector('#wh')!.textContent = `${hours} hour${hours > 1 ? 's' : ''}`; });
    this.bind({ wait: () => { this.close(); this.g.passTime(hours, false); }, close: () => this.close() });
  }
}

export const ITEM_TYPES = Object.keys(ITEMS) as unknown as ItemType[];

/** An eight-point compass rose in brown ink. */
function drawCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(50,30,14,0.8)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, len = i % 2 ? r * 0.55 : r, w = i % 2 ? r * 0.1 : r * 0.16;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a + side * 0.5) * w, Math.sin(a + side * 0.5) * w);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ctx.closePath();
      ctx.fillStyle = side > 0 ? 'rgba(50,30,14,0.85)' : 'rgba(236,222,190,0.9)'; ctx.fill(); ctx.stroke();
    }
  }
  ctx.fillStyle = '#2a1c10'; ctx.font = '600 13px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - 9);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}
