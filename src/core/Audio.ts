/** Fully procedural WebAudio sound effects, ambience and music. */
import { Music, type ThemeId } from './Music';
export type Sfx =
  | 'swing' | 'swingHeavy' | 'hit' | 'hitFlesh' | 'block' | 'parry' | 'hurt' | 'step' | 'stepSnow' | 'jump' | 'land'
  | 'pickup' | 'coin' | 'levelup' | 'quest' | 'fire' | 'frost' | 'shock' | 'heal' | 'bowDraw' | 'bowRelease'
  | 'arrowHit' | 'growl' | 'death' | 'open' | 'door' | 'click' | 'roar' | 'splash' | 'skill' | 'discover' | 'explode' | 'equip' | 'eat'
  | 'crit' | 'kill' | 'combo' | 'loot' | 'glint' | 'dodge'
  | 'stepStone' | 'stepWood' | 'uiOpen' | 'uiClose' | 'uiTab' | 'page' | 'cast' | 'howl' | 'thunder' | 'quake' | 'bell' | 'unsheathe' | 'drink' | 'gold' | 'cheer';

export interface AudioOpts {
  height: number; weather: number; snow: boolean; storm?: boolean; wind?: number; combat: boolean; boss: boolean; menu: boolean; title: boolean;
  hours: number; north: boolean; town: number; water: number; fire: number; dungeon: boolean; tavern?: boolean; isles?: boolean; jungle?: boolean; swimming: boolean;
}

export class AudioSys {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private musicG!: GainNode;
  private ambG!: GainNode;
  private noise!: AudioBuffer;
  private wind!: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };
  private rain!: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };
  private delay!: DelayNode;
  volume = 0.7;
  musicVolume = 0.45;
  private music!: Music;
  private verb!: ConvolverNode;
  private verbSend!: GainNode;
  private combatHold = 0;
  private bossHold = 0;
  private amb = { bird: 2, cricket: 1, owl: 15, howl: 40, thunder: 12, drip: 1, smith: 4, crackle: 0, lap: 0, rumble: 6, chatter: 3 };
  private water!: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };
  private murmur!: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };
  indoor = false;
  private lastHour = -1;
  private lastNow = 0;
  night = false;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.musicG = c.createGain(); this.musicG.gain.value = this.musicVolume; this.musicG.connect(this.master);
    this.ambG = c.createGain(); this.ambG.gain.value = 0.6; this.ambG.connect(this.master);
    // echo for music
    this.delay = c.createDelay(1);
    this.delay.delayTime.value = 0.38;
    const fb = c.createGain(); fb.gain.value = 0.35;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    this.delay.connect(lp); lp.connect(fb); fb.connect(this.delay); lp.connect(this.musicG);

    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.wind = this.loopNoise(400, 'bandpass');
    this.rain = this.loopNoise(3000, 'highpass');
    this.water = this.loopNoise(500, 'lowpass');
    this.murmur = this.loopNoise(700, 'bandpass');
    this.murmur.filter.Q.value = 3;
    // a hall-like reverb from a decaying noise impulse
    this.verb = c.createConvolver();
    const il = Math.floor(c.sampleRate * 3.2);
    const ir = c.createBuffer(2, il, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const dd = ir.getChannelData(ch);
      for (let i = 0; i < il; i++) dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / il, 2.6) * (i < c.sampleRate * 0.02 ? i / (c.sampleRate * 0.02) : 1);
    }
    this.verb.buffer = ir;
    const verbOut = c.createGain(); verbOut.gain.value = 0.5;
    this.verb.connect(verbOut); verbOut.connect(this.master);
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.12;
    this.sfx.connect(this.verbSend); this.verbSend.connect(this.verb);
    this.music = new Music(c, this.musicG, this.verb);
  }

  /** a short musical cue over whatever is playing */
  stinger(kind: 'boss' | 'victory' | 'death' | 'discover') { if (this.ctx) this.music.stinger(kind); }
  get theme(): ThemeId | null { return this.music?.current ?? null; }

  private loopNoise(freq: number, type: BiquadFilterType) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = c.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = 0.7;
    const gain = c.createGain(); gain.gain.value = 0;
    src.connect(filter); filter.connect(gain); gain.connect(this.ambG);
    src.start();
    return { src, filter, gain };
  }

  setVolume(v: number) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setMusic(v: number) { this.musicVolume = v; if (this.musicG) this.musicG.gain.value = v; }

  private env(g: GainNode, t: number, a: number, peak: number, dcy: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0, dest?: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = c.createGain();
    this.env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(dest ?? this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  /** a sound placed somewhere around the listener */
  private panned(pan: number) {
    const c = this.ctx!;
    const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.ambG);
    return p;
  }

  private chirp(t: number, f0: number, f1: number, dur: number, vol: number, dest: AudioNode) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }

  private noiseHit(t: number, dur: number, freq: number, type: BiquadFilterType, vol: number, dest: AudioNode, slideTo = 0, q = 1) {
    const c = this.ctx!;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain(); this.env(g, t, Math.min(0.02, dur * 0.1), vol, dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, type: BiquadFilterType, vol: number, slideTo = 0, delay = 0, q = 1) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(this.sfx);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /** `pitch` scales the pitch of the sound; for 'loot' it is the rarity tier (2 rare, 3 epic, 4 legendary). */
  play(name: Sfx, vol = 1, pitch = 1) {
    if (!this.ctx || vol <= 0.01) return;
    const v = vol;
    const r = (0.9 + Math.random() * 0.2) * (name === 'loot' ? 1 : pitch);
    switch (name) {
      case 'swing': this.burst(0.18, 600 * r, 'bandpass', 0.5 * v, 2500, 0, 2); break;
      case 'swingHeavy': this.burst(0.32, 300 * r, 'bandpass', 0.6 * v, 1400, 0, 2); break;
      case 'hit': this.burst(0.12, 900, 'lowpass', 0.8 * v, 200); this.tone(90 * r, 0.15, 'sine', 0.6 * v, 0.5); break;
      case 'hitFlesh': this.burst(0.15, 500, 'lowpass', 0.9 * v, 150); this.tone(70 * r, 0.2, 'triangle', 0.5 * v, 0.6); break;
      case 'block': this.tone(800 * r, 0.25, 'square', 0.12 * v, 0.7); this.burst(0.1, 3000, 'highpass', 0.4 * v); break;
      case 'parry': this.tone(1400, 0.4, 'triangle', 0.3 * v, 0.9); this.tone(2100, 0.3, 'sine', 0.2 * v, 1, 0.02); this.burst(0.1, 4000, 'highpass', 0.5 * v); break;
      case 'hurt': this.tone(220 * r, 0.2, 'sawtooth', 0.15 * v, 0.6); this.burst(0.12, 600, 'lowpass', 0.5 * v); break;
      case 'step': this.burst(0.06, 250 * r, 'lowpass', 0.25 * v); break;
      case 'stepSnow': this.burst(0.09, 1400 * r, 'bandpass', 0.18 * v, 700, 0, 1.5); break;
      case 'jump': this.burst(0.1, 500, 'lowpass', 0.25 * v); break;
      case 'land': this.burst(0.12, 200, 'lowpass', 0.5 * v); break;
      case 'splash': this.burst(0.4, 1200, 'bandpass', 0.5 * v, 300, 0, 0.8); break;
      case 'pickup': this.tone(660, 0.08, 'triangle', 0.2 * v); this.tone(990, 0.12, 'triangle', 0.2 * v, 1, 0.06); break;
      case 'coin': for (let i = 0; i < 3; i++) this.tone(1800 + i * 300, 0.12, 'square', 0.05 * v, 1, i * 0.05); break;
      case 'equip': this.burst(0.08, 2000, 'bandpass', 0.3 * v, 800, 0, 3); this.tone(300, 0.08, 'square', 0.05 * v); break;
      case 'eat': this.burst(0.08, 800, 'bandpass', 0.3 * v, 0, 0, 2); this.burst(0.08, 700, 'bandpass', 0.3 * v, 0, 0.12, 2); break;
      case 'levelup': [0, 4, 7, 12, 16].forEach((n, i) => this.tone(330 * Math.pow(2, n / 12), 0.6, 'triangle', 0.18 * v, 1, i * 0.09)); break;
      case 'skill': this.tone(880, 0.3, 'sine', 0.12 * v); this.tone(1320, 0.4, 'sine', 0.1 * v, 1, 0.08); break;
      case 'quest': [0, 7, 12].forEach((n, i) => this.tone(262 * Math.pow(2, n / 12), 0.9, 'triangle', 0.16 * v, 1, i * 0.14)); break;
      case 'discover': [0, 5, 9, 12].forEach((n, i) => this.tone(196 * Math.pow(2, n / 12), 1.2, 'sine', 0.14 * v, 1, i * 0.18)); break;
      case 'fire': this.burst(0.5, 800, 'lowpass', 0.6 * v, 200); this.tone(120, 0.4, 'sawtooth', 0.12 * v, 0.5); break;
      case 'explode': this.burst(0.7, 1200, 'lowpass', 0.9 * v, 80); this.tone(60, 0.6, 'sine', 0.6 * v, 0.4); break;
      case 'frost': this.burst(0.4, 5000, 'highpass', 0.4 * v, 2000); this.tone(1600, 0.3, 'sine', 0.1 * v, 0.6); break;
      case 'shock': for (let i = 0; i < 5; i++) this.burst(0.05, 3000 + Math.random() * 3000, 'bandpass', 0.5 * v, 0, i * 0.04, 3); this.tone(80, 0.3, 'sawtooth', 0.2 * v, 1.5); break;
      case 'heal': [0, 4, 7, 11].forEach((n, i) => this.tone(523 * Math.pow(2, n / 12), 0.5, 'sine', 0.1 * v, 1, i * 0.06)); break;
      case 'bowDraw': this.burst(0.5, 400, 'bandpass', 0.15 * v, 900, 0, 4); break;
      case 'bowRelease': this.tone(180, 0.15, 'triangle', 0.35 * v, 0.5); this.burst(0.15, 1500, 'bandpass', 0.3 * v, 3000, 0, 2); break;
      case 'arrowHit': this.burst(0.08, 1200, 'bandpass', 0.5 * v, 300, 0, 2); break;
      case 'growl': this.tone(80 * r, 0.6, 'sawtooth', 0.15 * v, 0.7); this.burst(0.5, 300, 'lowpass', 0.3 * v); break;
      case 'roar': this.tone(60, 1.2, 'sawtooth', 0.3 * v, 0.6); this.burst(1.0, 500, 'lowpass', 0.5 * v, 100); break;
      case 'death': this.tone(200 * r, 0.6, 'sawtooth', 0.15 * v, 0.4); break;
      case 'open': this.tone(140, 0.3, 'square', 0.06 * v, 1.6); this.burst(0.3, 600, 'bandpass', 0.3 * v, 300, 0, 3); break;
      case 'door': this.tone(70, 0.8, 'sawtooth', 0.12 * v, 0.6); this.burst(0.8, 300, 'lowpass', 0.4 * v); break;
      case 'click': this.tone(1200, 0.03, 'square', 0.04 * v); break;
      case 'crit':
        this.tone(55, 0.3, 'sine', 0.55 * v, 0.5); this.burst(0.16, 700, 'lowpass', 0.8 * v, 120);
        this.tone(1760 * r, 0.3, 'triangle', 0.16 * v, 1.04, 0.02); this.tone(2640 * r, 0.25, 'sine', 0.1 * v, 1, 0.05);
        break;
      case 'kill':
        this.tone(95, 0.45, 'sine', 0.55 * v, 0.35); this.burst(0.3, 900, 'lowpass', 0.6 * v, 90);
        this.tone(660 * r, 0.22, 'triangle', 0.1 * v, 1, 0.06); this.tone(990 * r, 0.3, 'sine', 0.08 * v, 1, 0.1);
        break;
      case 'glint': this.tone(2400 * r, 0.35, 'sine', 0.14 * v, 1.02); this.tone(3600 * r, 0.25, 'sine', 0.07 * v, 1, 0.03); this.burst(0.05, 7000, 'highpass', 0.2 * v); break;
      case 'dodge': this.burst(0.35, 1800, 'bandpass', 0.35 * v, 500, 0, 1.2); this.tone(440, 0.5, 'sine', 0.12 * v, 0.5); this.tone(880, 0.4, 'triangle', 0.06 * v, 0.5, 0.05); break;
      case 'combo': this.tone(784 * r, 0.12, 'square', 0.04 * v); this.tone(1175 * r, 0.22, 'triangle', 0.13 * v, 1, 0.05); break;
      case 'stepStone': this.burst(0.05, 1600 * r, 'bandpass', 0.22 * v, 600, 0, 2); this.burst(0.04, 200, 'lowpass', 0.2 * v); break;
      case 'stepWood': this.burst(0.07, 500 * r, 'bandpass', 0.3 * v, 250, 0, 3); this.tone(140 * r, 0.06, 'triangle', 0.08 * v, 0.8); break;
      case 'uiOpen': this.burst(0.25, 900, 'bandpass', 0.18 * v, 2400, 0, 1.5); this.tone(392, 0.25, 'sine', 0.05 * v, 1); this.tone(587, 0.3, 'sine', 0.04 * v, 1, 0.05); break;
      case 'uiClose': this.burst(0.2, 2000, 'bandpass', 0.14 * v, 700, 0, 1.5); this.tone(587, 0.18, 'sine', 0.04 * v, 0.8); break;
      case 'uiTab': this.burst(0.06, 2500, 'bandpass', 0.12 * v, 1500, 0, 2); this.tone(880, 0.06, 'triangle', 0.03 * v); break;
      case 'page': this.burst(0.3, 3000, 'bandpass', 0.16 * v, 1200, 0, 0.8); this.burst(0.15, 5000, 'highpass', 0.06 * v, 0, 0.12); break;
      case 'cast': this.burst(0.45, 400, 'bandpass', 0.25 * v, 3000, 0, 4); this.tone(660 * r, 0.4, 'sine', 0.06 * v, 1.5); break;
      case 'howl': this.tone(320 * r, 2.2, 'sine', 0.09 * v, 1.6, 0); this.tone(325 * r, 2.0, 'triangle', 0.03 * v, 1.55, 0.05); break;
      case 'thunder': this.burst(2.8, 300, 'lowpass', 0.8 * v, 40); this.burst(0.2, 2500, 'lowpass', 0.5 * v, 300); this.tone(45, 2.4, 'sine', 0.4 * v, 0.6); break;
      case 'quake': this.burst(1.0, 180, 'lowpass', 0.8 * v, 40); this.tone(40, 0.9, 'sine', 0.6 * v, 0.6); break;
      case 'bell': [1, 2.76, 5.4].forEach((m, i) => this.tone(330 * m * r, 2.5 / (i + 1), 'sine', 0.12 * v / (i + 1), 1)); break;
      case 'unsheathe': this.burst(0.35, 3000, 'bandpass', 0.25 * v, 6000, 0, 6); this.tone(2600 * r, 0.4, 'sine', 0.03 * v, 1.05, 0.05); break;
      case 'drink': for (let i = 0; i < 3; i++) this.burst(0.08, 500 + i * 80, 'bandpass', 0.3 * v, 300, i * 0.14, 5); break;
      case 'cheer':
        // a crowd: many overlapping voices swelling and falling, a few whoops on top
        for (let i = 0; i < 14; i++) this.burst(0.6 + Math.random() * 1.2, 500 + Math.random() * 900, 'bandpass', 0.09 * v, 400 + Math.random() * 600, Math.random() * 0.6, 3);
        for (let i = 0; i < 4; i++) this.tone(500 + Math.random() * 300, 0.35, 'sawtooth', 0.012 * v, 1.6, 0.2 + Math.random() * 0.8);
        break;
      case 'gold': for (let i = 0; i < 6; i++) this.tone(2200 + Math.random() * 1400, 0.09, 'square', 0.035 * v, 1, i * 0.035); break;
      case 'loot': {
        const tier = Math.max(2, Math.min(4, Math.round(pitch)));
        const notes = [0, 4, 7, 12, 16, 19, 24].slice(0, 2 + tier);
        notes.forEach((n, i) => this.tone(523 * Math.pow(2, n / 12), 0.7, 'sine', 0.11 * v, 1, i * 0.07));
        this.burst(0.9, 6000, 'highpass', 0.12 * v * tier / 2, 9000, 0.05);
        if (tier >= 4) this.tone(131, 1.2, 'triangle', 0.2 * v, 1, 0);
        break;
      }
    }
  }

  /** Called each frame, paused or not: ambience and music. */
  update(dt: number, o: AudioOpts) {
    if (!this.ctx) return;
    const c = this.ctx;
    const now = c.currentTime;
    // timers run on the audio clock, so slow frames don't stretch them
    dt = this.lastNow ? Math.min(1, Math.max(0, now - this.lastNow)) : 0;
    this.lastNow = now;
    const outdoor = !this.indoor && !o.title;
    // ---- beds
    const windTarget = this.indoor ? 0.03 : 0.06 + Math.min(0.3, Math.max(0, o.height - 40) / 300) + o.weather * 0.1 + (o.wind ?? 0) * 0.22 + (o.north ? 0.05 : 0);
    this.wind.gain.gain.setTargetAtTime(o.title ? 0.04 : windTarget, now, 0.5);
    this.wind.filter.frequency.setTargetAtTime(300 + Math.sin(now * 0.3) * 120 + Math.sin(now * 0.07) * 80, now, 0.5);
    this.rain.gain.gain.setTargetAtTime(outdoor && !o.snow ? o.weather * 0.25 : 0, now, 0.5);
    this.water.gain.gain.setTargetAtTime(outdoor ? o.water * (0.07 + Math.sin(now * 0.8) * 0.03) : 0, now, 0.3);
    this.water.filter.frequency.setTargetAtTime(380 + Math.sin(now * 1.3) * 160, now, 0.2);
    this.murmur.gain.gain.setTargetAtTime(o.tavern ? 0.045 : outdoor && o.hours > 7 && o.hours < 21 ? o.town * 0.035 : 0, now, 0.8);
    this.murmur.filter.frequency.setTargetAtTime(600 + Math.sin(now * 2.3) * 140 + Math.sin(now * 3.7) * 90, now, 0.1);
    this.verbSend.gain.setTargetAtTime(o.dungeon ? 0.45 : this.indoor ? 0.3 : 0.1, now, 0.4);

    // ---- creatures and weather, scheduled at random
    const A = this.amb;
    for (const k of Object.keys(A) as (keyof typeof A)[]) A[k] -= dt;
    const day = o.hours > 5.5 && o.hours < 20;
    const dusk = o.hours > 19 || o.hours < 6;
    const calm = o.weather < 0.4;
    if (outdoor && day && calm && !o.snow && !o.swimming && A.bird <= 0) {
      A.bird = 1.5 + Math.random() * 5;
      const dest = this.panned(Math.random() * 2 - 1);
      const base = 2200 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 5), kind = Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const t = now + i * (kind === 2 ? 0.09 : 0.16);
        if (kind === 0) this.chirp(t, base, base * 1.5, 0.08, 0.03, dest);
        else if (kind === 1) this.chirp(t, base * 1.4, base * 0.8, 0.12, 0.025, dest);
        else this.chirp(t, base, base * (i % 2 ? 1.25 : 0.9), 0.06, 0.02, dest);
      }
    }
    if (outdoor && dusk && !o.snow && A.cricket <= 0) {
      A.cricket = 0.4 + Math.random() * 1.2;
      const dest = this.panned(Math.random() * 2 - 1);
      const f = 4200 + Math.random() * 600;
      for (let i = 0; i < 6; i++) this.chirp(now + i * 0.035, f, f * 1.01, 0.03, 0.012, dest);
    }
    if (outdoor && dusk && A.owl <= 0) {
      A.owl = 18 + Math.random() * 30;
      const dest = this.panned(Math.random() * 1.6 - 0.8);
      this.chirp(now, 400, 360, 0.35, 0.05, dest); this.chirp(now + 0.5, 380, 340, 0.6, 0.05, dest);
    }
    if (outdoor && (o.north || dusk) && A.howl <= 0) {
      A.howl = 50 + Math.random() * 70;
      if (Math.random() < 0.6) {
        const dest = this.panned(Math.random() * 2 - 1);
        const f = 300 + Math.random() * 80;
        const g = c.createGain(); g.gain.value = 0.5; g.connect(dest);
        this.chirp(now, f, f * 1.6, 0.8, 0.04, g); this.chirp(now + 0.75, f * 1.6, f * 1.2, 1.6, 0.04, g);
      }
    }
    if (outdoor && o.storm && !o.snow && A.thunder <= 0) {
      A.thunder = 7 + Math.random() * 16;
      const dist = Math.random();
      this.noiseHit(now + dist * 1.5, 3 + dist * 2, 400 - dist * 200, 'lowpass', 0.5 * (1 - dist * 0.6), this.ambG, 40);
      if (dist < 0.4) this.noiseHit(now, 0.25, 3000, 'lowpass', 0.4, this.ambG, 400);
      this.onThunder?.(dist);
    }
    if (o.dungeon && A.drip <= 0) {
      A.drip = 0.8 + Math.random() * 3.5;
      const dest = this.panned(Math.random() * 2 - 1);
      const f = 900 + Math.random() * 1200;
      this.chirp(now, f * 1.6, f, 0.07, 0.05, dest);
      const send = c.createGain(); send.gain.value = 0.4; dest.connect(send); send.connect(this.verb);
    }
    if (o.dungeon && A.rumble <= 0) { A.rumble = 10 + Math.random() * 20; this.noiseHit(now, 3, 120, 'lowpass', 0.12, this.ambG, 60); }
    if (outdoor && o.town > 0.3 && day && A.smith <= 0) {
      A.smith = 2.5 + Math.random() * 6;
      const dest = this.panned(Math.random() * 1.4 - 0.7);
      const n = 2 + Math.floor(Math.random() * 3), g = c.createGain(); g.gain.value = o.town; g.connect(dest);
      for (let i = 0; i < n; i++) { const t = now + i * 0.55; this.chirp(t, 1850, 1820, 0.5, 0.025, g); this.chirp(t, 4300, 4250, 0.25, 0.01, g); }
    }
    if (outdoor && o.town > 0.3 && day && A.chatter <= 0) {
      A.chatter = 4 + Math.random() * 8;
      // a distant laugh or a call across the square
      const dest = this.panned(Math.random() * 2 - 1); const g = c.createGain(); g.gain.value = o.town * 0.5; g.connect(dest);
      const f = 180 + Math.random() * 140;
      for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) this.chirp(now + i * 0.13, f * (1 + Math.random() * 0.4), f, 0.1, 0.02, g);
    }
    if (o.fire > 0.05 && A.crackle <= 0) {
      A.crackle = 0.05 + Math.random() * 0.25;
      this.noiseHit(now, 0.02 + Math.random() * 0.03, 2000 + Math.random() * 3000, 'bandpass', 0.08 * o.fire, this.ambG, 0, 2);
      if (Math.random() < 0.08) this.noiseHit(now, 0.6, 500, 'lowpass', 0.05 * o.fire, this.ambG);
    }

    // the temple bell rings at noon and at dusk in town
    const hr = Math.floor(o.hours);
    if (this.lastHour >= 0 && hr !== this.lastHour && (hr === 12 || hr === 18) && outdoor && o.town > 0.2) {
      const g = c.createGain(); g.gain.value = 0.6 * o.town; g.connect(this.panned(0.3));
      const send = c.createGain(); send.gain.value = 0.5; g.connect(send); send.connect(this.verb);
      for (let i = 0; i < 3; i++) for (const [m, a, dcy] of [[1, 0.12, 3.5], [2.76, 0.05, 1.8], [5.4, 0.025, 0.9]]) this.chirp(now + i * 1.4, 262 * m, 262 * m * 0.999, dcy, a, g);
    }
    this.lastHour = hr;

    // ---- music: pick a theme from where you are and what you're doing
    this.combatHold = o.combat ? 6 : this.combatHold - dt;
    this.bossHold = o.boss ? 6 : this.bossHold - dt;
    let theme: ThemeId | null;
    if (o.title) theme = 'title';
    else if (this.bossHold > 0) theme = 'boss';
    else if (this.combatHold > 0) theme = 'combat';
    else if (o.dungeon) theme = 'dungeon';
    else if (o.jungle) theme = dusk ? 'night' : 'jungle';
    else if (o.isles) theme = dusk ? 'night' : 'isles';
    else if (o.town > 0.5 && o.hours > 6 && o.hours < 21) theme = 'town';
    else if (dusk) theme = 'night';
    else if (o.north) theme = 'north';
    else theme = 'day';
    this.music.want(theme);
    this.music.update();
  }

  /** set by the game to flash the sky with distant lightning */
  onThunder?: (dist: number) => void;
}
