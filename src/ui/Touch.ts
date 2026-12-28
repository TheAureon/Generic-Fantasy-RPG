import type { Game } from '../game/Game';

/** Whether this device should get the on-screen controls. `?touch=1` / `?touch=0` force it. */
export function isTouchDevice(): boolean {
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  return window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches;
}

type Btn = {
  id: string;
  label: string;
  /** synthetic key to press, or mouse button to hold */
  key?: string;
  mouse?: number;
  /** toggle buttons stay down until tapped again */
  toggle?: boolean;
  cls?: string;
};

// Right-hand action cluster, and a row of small buttons along the top.
const ACTIONS: Btn[] = [
  { id: 'attack', label: '⚔', mouse: 0, cls: 'big' },
  { id: 'block', label: '⛉', mouse: 2 },
  { id: 'jump', label: '⤒', key: 'Space' },
  { id: 'dodge', label: '↻', key: 'KeyQ' },
  { id: 'cast', label: '✦', key: 'KeyF' },
  { id: 'use', label: 'Use', key: 'KeyE', cls: 'use' },
  { id: 'sprint', label: '»', key: 'ShiftLeft', toggle: true },
  { id: 'sneak', label: '◐', key: 'KeyC' },
  { id: 'target', label: '◎', key: 'KeyZ' },
  { id: 'view', label: '👁', key: 'KeyV' },
];
const TOP: Btn[] = [
  { id: 'pause', label: '❚❚', key: 'Escape' },
  { id: 'bag', label: 'Bag', key: 'KeyI' },
  { id: 'map', label: 'Map', key: 'KeyM' },
  { id: 'quests', label: 'Quests', key: 'KeyJ' },
];

const STICK_R = 56; // px of travel for a full push
const LOOK_SENS = 2.2; // touch pixels feel slower than mouse counts

/**
 * On-screen controls for phones and tablets: a floating move stick on the left half,
 * drag anywhere else to look, and buttons for every action. Buttons send the same key
 * and mouse events the keyboard does, so the game logic is shared.
 */
export class TouchControls {
  private root: HTMLElement;
  private stickBase: HTMLElement;
  private stickKnob: HTMLElement;
  private btns = new Map<string, HTMLElement>();
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private looks = new Map<number, { x: number; y: number }>();
  private held = new Map<number, Btn>();
  private toggled = new Set<string>();
  private shown = false;
  private rotate: HTMLElement;

  constructor(private g: Game) {
    document.body.classList.add('touch');
    g.input.touch = true;

    this.root = document.createElement('div');
    this.root.id = 'touch';
    // before #ui so menus and the hotbar sit on top
    document.body.insertBefore(this.root, document.getElementById('ui'));
    this.stickBase = div('tstick', this.root);
    this.stickKnob = div('tknob', this.stickBase);

    const act = div('tactions', this.root);
    for (const b of ACTIONS) this.btns.set(b.id, this.button(b, act));
    const top = div('ttop', this.root);
    for (const b of TOP) this.btns.set(b.id, this.button(b, top));

    this.rotate = div('trotate', document.body);
    this.rotate.innerHTML = '<div><div class="ico">⟳</div>Turn your device sideways to play<br><button class="btn small center">Play anyway</button></div>';
    this.rotate.querySelector('button')!.addEventListener('click', () => this.rotate.classList.add('dismissed'));

    const opt = { passive: false } as const;
    this.root.addEventListener('touchstart', this.onStart, opt);
    this.root.addEventListener('touchmove', this.onMove, opt);
    this.root.addEventListener('touchend', this.onEnd, opt);
    this.root.addEventListener('touchcancel', this.onEnd, opt);

    // hotbar slots on the HUD become tap targets for keys 1-5 and 6-0
    document.getElementById('ui')!.addEventListener('touchstart', (e) => {
      const slot = (e.target as HTMLElement).closest?.('.hslot');
      if (!slot || !this.shown) return;
      const all = Array.from(document.querySelectorAll('#hud .hslot'));
      const i = all.indexOf(slot);
      if (i < 0) return;
      e.preventDefault();
      tapKey(`Digit${(i + 1) % 10}`);
    }, opt);

    // stop pinch zoom and double-tap zoom in Safari
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());

    // first tap anywhere: go fullscreen and landscape where the browser allows it
    const goFull = () => {
      g.audio.init();
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' }).then(() => {
          (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
        }).catch(() => {});
      }
    };
    window.addEventListener('touchend', goFull, { once: true });

    const tick = () => { requestAnimationFrame(tick); this.update(); };
    tick();
  }

  private button(b: Btn, parent: HTMLElement) {
    const e = div(`tbtn ${b.cls ?? ''}`, parent);
    e.dataset.b = b.id;
    e.textContent = b.label;
    return e;
  }

  /** show only during play, light up Use when there is something to use */
  private update() {
    const g = this.g;
    const show = g.started && !!g.player && !g.player.dead && g.ui.mode === 'none';
    if (show !== this.shown) {
      this.shown = show;
      this.root.classList.toggle('on', show);
      if (!show) this.releaseAll();
    }
    if (!show) return;
    const use = this.btns.get('use')!;
    const f = g.focus;
    use.classList.toggle('ready', !!f);
    const verb = f ? f.verb : 'Use';
    if (use.textContent !== verb) use.textContent = verb;
    const p = g.player;
    this.btns.get('sneak')!.classList.toggle('on', !!p.crouch);
    this.btns.get('target')!.classList.toggle('on', !!p.lock);
    // sprint switches off when the stick is let go
    if (this.toggled.has('sprint') && this.stickId === null) this.setToggle(ACTIONS.find((b) => b.id === 'sprint')!, false);
  }

  private onStart = (e: TouchEvent) => {
    e.preventDefault();
    this.g.audio.init();
    for (const t of Array.from(e.changedTouches)) {
      const bEl = (t.target as HTMLElement).closest?.('.tbtn') as HTMLElement | null;
      if (bEl) {
        const b = [...ACTIONS, ...TOP].find((x) => x.id === bEl.dataset.b)!;
        bEl.classList.add('down');
        if (b.toggle) { this.setToggle(b, !this.toggled.has(b.id)); continue; }
        this.held.set(t.identifier, b);
        if (b.mouse !== undefined) this.g.input.simulateMouse(b.mouse, true);
        else if (b.key) keyDown(b.key);
        continue;
      }
      if (t.clientX < window.innerWidth * 0.42 && this.stickId === null) {
        this.stickId = t.identifier;
        this.stickOrigin = { x: t.clientX, y: t.clientY };
        this.stickBase.style.transform = `translate(${t.clientX}px, ${t.clientY}px)`;
        this.stickBase.classList.add('on');
        this.moveKnob(0, 0);
      } else {
        this.looks.set(t.identifier, { x: t.clientX, y: t.clientY });
      }
    }
  };

  private onMove = (e: TouchEvent) => {
    e.preventDefault();
    const inp = this.g.input;
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.stickId) {
        let dx = t.clientX - this.stickOrigin.x, dy = t.clientY - this.stickOrigin.y;
        const l = Math.hypot(dx, dy);
        if (l > STICK_R) { dx *= STICK_R / l; dy *= STICK_R / l; }
        this.moveKnob(dx, dy);
        // small dead zone, then a ramp so a half push walks and a full push runs
        const m = Math.min(1, l / STICK_R);
        const eff = m < 0.15 ? 0 : Math.min(1, (m - 0.15) / 0.7);
        inp.stickX = l > 0 ? (dx / Math.min(l, STICK_R)) * eff : 0;
        inp.stickY = l > 0 ? -(dy / Math.min(l, STICK_R)) * eff : 0;
        continue;
      }
      const last = this.looks.get(t.identifier);
      if (last) {
        inp.dx += (t.clientX - last.x) * LOOK_SENS;
        inp.dy += (t.clientY - last.y) * LOOK_SENS;
        last.x = t.clientX; last.y = t.clientY;
      }
    }
  };

  private onEnd = (e: TouchEvent) => {
    e.preventDefault();
    for (const t of Array.from(e.changedTouches)) {
      if (t.identifier === this.stickId) {
        this.stickId = null;
        this.stickBase.classList.remove('on');
        this.g.input.stickX = this.g.input.stickY = 0;
      }
      this.looks.delete(t.identifier);
      const b = this.held.get(t.identifier);
      if (b) { this.held.delete(t.identifier); this.release(b); }
      const bEl = (t.target as HTMLElement).closest?.('.tbtn') as HTMLElement | null;
      if (bEl && !this.toggled.has(bEl.dataset.b!)) bEl.classList.remove('down');
    }
  };

  private moveKnob(dx: number, dy: number) {
    this.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  private setToggle(b: Btn, on: boolean) {
    const el = this.btns.get(b.id)!;
    el.classList.toggle('down', on);
    if (on) { this.toggled.add(b.id); keyDown(b.key!); } else { this.toggled.delete(b.id); keyUp(b.key!); }
  }

  private release(b: Btn) {
    if (b.mouse !== undefined) this.g.input.simulateMouse(b.mouse, false);
    else if (b.key) keyUp(b.key);
    this.btns.get(b.id)?.classList.remove('down');
  }

  private releaseAll() {
    for (const b of this.held.values()) this.release(b);
    this.held.clear();
    for (const id of [...this.toggled]) this.setToggle(ACTIONS.find((b) => b.id === id)!, false);
    this.stickId = null;
    this.looks.clear();
    this.stickBase.classList.remove('on');
    this.g.input.stickX = this.g.input.stickY = 0;
    this.btns.forEach((el) => el.classList.remove('down'));
  }
}

function div(cls: string, parent: HTMLElement) {
  const d = document.createElement('div');
  d.className = cls;
  parent.appendChild(d);
  return d;
}
function keyDown(code: string) { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code })); }
function keyUp(code: string) { window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code })); }
function tapKey(code: string) { keyDown(code); keyUp(code); }
