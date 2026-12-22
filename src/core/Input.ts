/** Keyboard + mouse input with pointer lock. Uses KeyboardEvent.code. */
export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private released = new Set<string>();
  private mDown = new Set<number>();
  private mPressed = new Set<number>();
  private mReleased = new Set<number>();
  dx = 0;
  dy = 0;
  wheel = 0;
  locked = false;
  /** Touch screen mode: there is no pointer lock, so "locked" just means "in play". */
  touch = false;
  /** Analog movement from the on-screen stick, -1..1 (x: right, y: forward). */
  stickX = 0;
  stickY = 0;
  /** when true, game controls are suppressed (menus) */
  enabled = true;
  onKey: ((code: string, e: KeyboardEvent) => void) | null = null;

  constructor(private el: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (['Tab', 'Space', 'AltLeft', 'F5', 'F9', 'ControlLeft'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
      this.onKey?.(e.code, e);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      this.released.add(e.code);
    });
    window.addEventListener('blur', () => { this.down.clear(); this.mDown.clear(); this.stickX = this.stickY = 0; });
    el.addEventListener('mousedown', (e) => {
      if (!this.mDown.has(e.button)) this.mPressed.add(e.button);
      this.mDown.add(e.button);
      if (e.button === 1) e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      this.mDown.delete(e.button);
      this.mReleased.add(e.button);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.dx += e.movementX;
      this.dy += e.movementY;
    });
    window.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
    });
  }

  lock() {
    if (this.touch) { this.locked = true; return; }
    if (!this.locked) {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }
  unlock() {
    if (this.touch) { this.locked = false; return; }
    if (document.pointerLockElement) document.exitPointerLock();
  }

  key(code: string) { return this.enabled && this.down.has(code); }
  keyPressed(code: string) { return this.enabled && this.pressed.has(code); }
  keyReleased(code: string) { return this.enabled && this.released.has(code); }
  mouse(b: number) { return this.enabled && this.mDown.has(b); }
  mousePressed(b: number) { return this.enabled && this.mPressed.has(b); }
  mouseReleased(b: number) { return this.mReleased.has(b); }
  /** analog stick, zero while menus are open */
  stick() { return this.enabled ? { x: this.stickX, y: this.stickY } : { x: 0, y: 0 }; }
  /** raw (ignores enabled) */
  rawPressed(code: string) { return this.pressed.has(code); }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.mPressed.clear();
    this.mReleased.clear();
    this.dx = this.dy = 0;
    this.wheel = 0;
  }

  /** Simulate keys for automated tests. */
  simulate(code: string, isDown: boolean) {
    if (isDown) { if (!this.down.has(code)) this.pressed.add(code); this.down.add(code); }
    else { this.down.delete(code); this.released.add(code); }
  }
  simulateMouse(b: number, isDown: boolean) {
    if (isDown) { if (!this.mDown.has(b)) this.mPressed.add(b); this.mDown.add(b); }
    else { this.mDown.delete(b); this.mReleased.add(b); }
  }
}
