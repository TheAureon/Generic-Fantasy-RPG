/** Fully procedural WebAudio sound effects, ambience and music. */
export type Sfx =
  | 'swing' | 'swingHeavy' | 'hit' | 'hitFlesh' | 'block' | 'parry' | 'hurt' | 'step' | 'stepSnow' | 'jump' | 'land'
  | 'pickup' | 'coin' | 'levelup' | 'quest' | 'fire' | 'frost' | 'shock' | 'heal' | 'bowDraw' | 'bowRelease'
  | 'arrowHit' | 'growl' | 'death' | 'open' | 'door' | 'click' | 'roar' | 'splash' | 'skill' | 'discover' | 'explode' | 'equip' | 'eat'
  | 'crit' | 'kill' | 'combo' | 'loot' | 'glint' | 'dodge';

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
  private musicTimer = 0;
  private combat = 0;
  private scaleNotes = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  private chord = 0;
  private drumTimer = 0;
  indoor = false;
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
  }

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

  /** Called each frame: ambience + generative music. */
  update(dt: number, opts: { height: number; weather: number; snow: boolean; combat: boolean; menu: boolean }) {
    if (!this.ctx) return;
    const c = this.ctx;
    const windTarget = this.indoor ? 0.05 : 0.06 + Math.min(0.3, Math.max(0, opts.height - 40) / 300) + opts.weather * 0.15;
    this.wind.gain.gain.setTargetAtTime(windTarget, c.currentTime, 0.5);
    this.wind.filter.frequency.setTargetAtTime(300 + Math.sin(c.currentTime * 0.3) * 120, c.currentTime, 0.5);
    this.rain.gain.gain.setTargetAtTime(!this.indoor && !opts.snow ? opts.weather * 0.25 : 0, c.currentTime, 0.5);

    this.combat += ((opts.combat ? 1 : 0) - this.combat) * Math.min(1, dt * 0.8);
    this.musicTimer -= dt;
    if (this.musicTimer <= 0) {
      const combat = this.combat > 0.5;
      this.musicTimer = combat ? 0.3 : 0.55 + Math.random() * 0.6;
      const root = this.indoor ? 146.8 : this.night ? 164.8 : 196;
      if (Math.random() < 0.08) this.chord = (this.chord + (Math.random() < 0.5 ? 3 : 5)) % 7;
      const n = this.scaleNotes[Math.floor(Math.random() * this.scaleNotes.length)] + (this.chord === 3 ? 5 : this.chord === 5 ? -3 : 0);
      const f = root * Math.pow(2, n / 12) * (Math.random() < 0.3 ? 2 : 1);
      if (Math.random() < (combat ? 0.8 : 0.6)) this.pluck(f, combat ? 0.06 : 0.07);
      if (Math.random() < 0.12) this.pad(root * Math.pow(2, (this.chord === 3 ? 5 : 0) / 12) / 2);
    }
    if (this.combat > 0.3) {
      this.drumTimer -= dt;
      if (this.drumTimer <= 0) {
        this.drumTimer = 0.6;
        this.tone(55, 0.3, 'sine', 0.35 * this.combat, 0.5, 0, this.musicG);
        this.tone(55, 0.2, 'sine', 0.2 * this.combat, 0.5, 0.3, this.musicG);
      }
    }
  }

  private pluck(freq: number, vol: number) {
    const c = this.ctx!;
    const t = c.currentTime;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const g = c.createGain();
    this.env(g, t, 0.01, vol, 1.4);
    o.connect(g); g.connect(this.musicG); g.connect(this.delay);
    o.start(t); o.stop(t + 1.6);
  }

  private pad(freq: number) {
    const c = this.ctx!;
    const t = c.currentTime;
    for (const mul of [1, 1.5, 2.0]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq * mul;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.03, t + 1.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
      o.connect(g); g.connect(this.musicG);
      o.start(t); o.stop(t + 5.2);
    }
  }
}
