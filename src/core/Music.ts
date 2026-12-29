/**
 * Generative score. Each theme is a mode, a tempo, a chord progression and a band of
 * synthesized instruments (lute, harp, flute, strings, choir, brass, bells, drums). A
 * look-ahead scheduler places every note on the audio clock, so rhythm stays steady no
 * matter the frame rate. Melodies are built from short motifs that repeat and vary
 * (A A' B A), on chord tones at strong beats, so they read as tunes rather than noodling.
 * Exploration themes play a piece and then fall silent for a while, as in the games
 * this one is inspired by; combat and boss themes keep going until the fight ends.
 */

export type ThemeId = 'title' | 'day' | 'night' | 'north' | 'town' | 'dungeon' | 'combat' | 'boss';

type Layer = 'lute' | 'harp' | 'flute' | 'strings' | 'choir' | 'bass' | 'drums' | 'ostinato' | 'brass' | 'bells' | 'drone' | 'shaker';

interface Theme {
  bpm: number;
  root: number; // MIDI
  mode: number[];
  progressions: number[][]; // scale degrees (0-based) per bar
  layers: Layer[];
  lead: 'flute' | 'bells' | 'brass' | 'harp' | null;
  leadChance: number; // per phrase
  barsPerChord: number;
  /** bars to play before resting (exploration); 0 = loop forever */
  pieceBars: [number, number];
  rest: [number, number];
  level: number;
}

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const IONIAN = [0, 2, 4, 5, 7, 9, 11];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];

const THEMES: Record<ThemeId, Theme> = {
  title: { bpm: 72, root: 50, mode: DORIAN, progressions: [[0, 6, 5, 6], [0, 3, 6, 0], [5, 3, 0, 4]], layers: ['harp', 'strings', 'choir', 'bass'], lead: 'flute', leadChance: 0.9, barsPerChord: 1, pieceBars: [0, 0], rest: [0, 0], level: 1 },
  day: { bpm: 84, root: 50, mode: DORIAN, progressions: [[0, 6, 5, 6], [0, 3, 0, 6], [2, 5, 3, 4], [0, 4, 5, 6]], layers: ['lute', 'strings', 'bass'], lead: 'flute', leadChance: 0.65, barsPerChord: 1, pieceBars: [24, 40], rest: [25, 50], level: 0.85 },
  night: { bpm: 64, root: 45, mode: AEOLIAN, progressions: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 6, 0, 0]], layers: ['harp', 'strings', 'choir'], lead: 'bells', leadChance: 0.5, barsPerChord: 2, pieceBars: [16, 28], rest: [30, 60], level: 0.75 },
  north: { bpm: 70, root: 52, mode: AEOLIAN, progressions: [[0, 6, 5, 4], [0, 2, 6, 0], [3, 0, 6, 4]], layers: ['harp', 'strings', 'choir', 'drone', 'bass'], lead: 'flute', leadChance: 0.55, barsPerChord: 2, pieceBars: [16, 32], rest: [30, 55], level: 0.8 },
  town: { bpm: 104, root: 55, mode: MIXO, progressions: [[0, 6, 3, 0], [0, 3, 4, 0], [3, 0, 6, 4]], layers: ['lute', 'bass', 'shaker', 'strings'], lead: 'flute', leadChance: 0.8, barsPerChord: 1, pieceBars: [24, 40], rest: [15, 30], level: 0.75 },
  dungeon: { bpm: 54, root: 38, mode: PHRYGIAN, progressions: [[0, 1, 0, 6], [0, 5, 1, 0]], layers: ['drone', 'strings', 'bells'], lead: null, leadChance: 0, barsPerChord: 2, pieceBars: [0, 0], rest: [0, 0], level: 0.8 },
  combat: { bpm: 132, root: 52, mode: AEOLIAN, progressions: [[0, 5, 6, 4], [0, 0, 5, 6], [0, 3, 5, 4]], layers: ['ostinato', 'drums', 'brass', 'strings', 'bass'], lead: 'brass', leadChance: 0.5, barsPerChord: 1, pieceBars: [0, 0], rest: [0, 0], level: 0.9 },
  boss: { bpm: 144, root: 48, mode: HARMONIC, progressions: [[0, 5, 1, 4], [0, 0, 5, 4], [0, 3, 1, 4]], layers: ['ostinato', 'drums', 'brass', 'choir', 'strings', 'bass'], lead: 'brass', leadChance: 0.7, barsPerChord: 1, pieceBars: [0, 0], rest: [0, 0], level: 1 },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// rhythm cells for one bar of melody: [beat offset, length in beats]
const RHYTHMS: [number, number][][] = [
  [[0, 1.5], [1.5, 0.5], [2, 2]],
  [[0, 1], [1, 1], [2, 1], [3, 1]],
  [[0, 2], [2, 1], [3, 1]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2, 2]],
  [[0, 3], [3, 1]],
  [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]],
  [[0, 4]],
];

export class Music {
  private bus: GainNode | null = null;
  private theme: ThemeId | null = null;
  private target: ThemeId | null = null;
  private nextBar = 0;
  private bar = 0;
  private prog: number[] = [0];
  private motif: { beat: number; len: number; step: number }[] = [];
  private motifB: { beat: number; len: number; step: number }[] = [];
  private phraseLead = false;
  private pieceLeft = 0;
  private restUntil = 0;
  private lastLeadNote = 0;

  private comp: DynamicsCompressorNode;
  private lanes: Partial<Record<Layer | 'lead', AudioNode>> = {};
  private pieceBar = 0;
  constructor(private c: AudioContext, out: GainNode, private verb: AudioNode) {
    // glue the band together and keep the loud themes from clipping
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -20; this.comp.knee.value = 12; this.comp.ratio.value = 3;
    this.comp.attack.value = 0.02; this.comp.release.value = 0.3;
    this.comp.connect(out);
    this.out = this.comp;
  }
  private out: AudioNode;

  /** Ask for a theme; it starts on the next bar, crossfading from the last. */
  want(id: ThemeId | null) { this.target = id; }
  get current() { return this.theme; }

  stinger(kind: 'boss' | 'victory' | 'death' | 'discover') {
    const t = this.c.currentTime + 0.05;
    const d = this.dest(0.9);
    if (kind === 'boss') {
      this.boom(t, 1.2, d); this.boom(t + 0.42, 0.9, d);
      [36, 43, 48].forEach((m) => this.brass(t, mtof(m), 2.2, 0.16, d));
      this.choir(t + 0.1, [mtof(60), mtof(63), mtof(67)], 2.6, 0.08, d);
    } else if (kind === 'victory') {
      [[60, 0], [64, 0.18], [67, 0.36], [72, 0.6]].forEach(([m, o]) => this.brass(t + o, mtof(m), o === 0.6 ? 1.8 : 0.4, 0.13, d));
      this.strings(t + 0.6, [mtof(48), mtof(55), mtof(64), mtof(72)], 2.5, 0.05, d);
      this.boom(t + 0.6, 0.8, d);
    } else if (kind === 'death') {
      [[62, 0], [61, 0.6], [57, 1.2]].forEach(([m, o]) => this.strings(t + o, [mtof(m), mtof(m - 12)], 1.4, 0.06, d));
      this.choir(t + 1.2, [mtof(45), mtof(52), mtof(57)], 3.5, 0.06, d);
      this.boom(t, 0.7, d);
    } else {
      [[62, 0], [69, 0.25], [74, 0.5]].forEach(([m, o]) => this.harp(t + o, mtof(m), 0.12, d));
      this.strings(t + 0.5, [mtof(50), mtof(57), mtof(62), mtof(66)], 3, 0.035, d);
    }
  }

  /** Called every frame with the audio clock. */
  update() {
    const c = this.c;
    const now = c.currentTime;
    // theme switches happen at the next bar line (or at once if nothing is playing)
    if (this.target !== this.theme) {
      const urgent = this.target === 'combat' || this.target === 'boss' || this.theme === null || this.restUntil > now;
      if (urgent || now + 0.1 >= this.nextBar) this.switchTo(this.target, now);
    }
    if (!this.theme || !this.bus) return;
    const th = THEMES[this.theme];
    const beat = 60 / th.bpm;
    if (this.restUntil > now) return;
    while (this.nextBar < now + 0.3) {
      if (th.pieceBars[1] > 0 && this.pieceLeft <= 0) {
        // the piece is over: rest a while, then begin again
        this.restUntil = this.nextBar + th.rest[0] + Math.random() * (th.rest[1] - th.rest[0]);
        this.pieceLeft = th.pieceBars[0] + Math.floor(Math.random() * (th.pieceBars[1] - th.pieceBars[0]));
        this.nextBar = this.restUntil;
        this.bar = 0;
        this.pieceBar = 0;
        return;
      }
      this.playBar(th, this.nextBar, beat);
      this.nextBar += beat * 4;
      this.bar++;
      this.pieceBar++;
      this.pieceLeft--;
    }
  }

  private switchTo(id: ThemeId | null, now: number) {
    if (this.bus) {
      const old = this.bus;
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(old.gain.value, now);
      old.gain.linearRampToValueAtTime(0, now + (id === 'combat' || id === 'boss' ? 1.2 : 3));
      setTimeout(() => old.disconnect(), 4000);
    }
    this.theme = id;
    this.bus = null;
    if (!id) return;
    const th = THEMES[id];
    this.bus = this.c.createGain();
    this.bus.gain.setValueAtTime(0, now);
    this.bus.gain.linearRampToValueAtTime(th.level, now + (id === 'combat' || id === 'boss' ? 0.6 : 2.5));
    this.bus.connect(this.out);
    // each instrument sits in its own place in the stereo field
    const PAN: Record<string, number> = { lute: -0.45, harp: -0.4, flute: 0.35, lead: 0.3, strings: 0, choir: 0.05, bass: 0, bells: 0.4, brass: 0.15, ostinato: -0.2, drums: 0, shaker: 0.3, drone: 0 };
    this.lanes = {};
    for (const [k, v] of Object.entries(PAN)) { const pn = this.c.createStereoPanner(); pn.pan.value = v; pn.connect(this.bus); this.lanes[k as Layer] = pn; }
    this.pieceBar = 0;
    const wet = this.c.createGain(); wet.gain.value = id === 'dungeon' ? 0.7 : 0.4;
    // keep the low end out of the reverb so it doesn't turn to mud
    const hp = this.c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 220;
    this.bus.connect(hp); hp.connect(wet); wet.connect(this.verb);
    this.nextBar = now + 0.12;
    this.bar = 0;
    this.restUntil = 0;
    this.pieceLeft = th.pieceBars[0] + Math.floor(Math.random() * (th.pieceBars[1] - th.pieceBars[0] + 1));
    this.newPhrase(th);
  }

  private newPhrase(th: Theme) {
    this.prog = th.progressions[Math.floor(Math.random() * th.progressions.length)];
    // a two-bar motif: mostly stepwise, the odd leap, and a longer note to breathe on
    const mk = (start: number) => {
      const out: { beat: number; len: number; step: number }[] = [];
      let step = start;
      for (let b = 0; b < 2; b++) {
        const r = RHYTHMS[b === 1 && Math.random() < 0.6 ? 2 + Math.floor(Math.random() * 3) : Math.floor(Math.random() * RHYTHMS.length)];
        for (const [o, l] of r) {
          out.push({ beat: b * 4 + o, len: l, step });
          const roll = Math.random();
          step += roll < 0.62 ? (Math.random() < 0.5 ? 1 : -1) : roll < 0.8 ? 0 : roll < 0.92 ? (Math.random() < 0.5 ? 2 : -2) : (Math.random() < 0.5 ? 4 : -3);
          step = Math.max(-2, Math.min(9, step));
        }
      }
      return out;
    };
    this.motif = mk([0, 2, 4][Math.floor(Math.random() * 3)]);
    this.motifB = mk([4, 5, 7][Math.floor(Math.random() * 3)]);
    this.phraseLead = !!th.lead && Math.random() < th.leadChance;
  }

  private degree(th: Theme, deg: number, oct = 0) {
    const n = th.mode.length;
    const o = Math.floor(deg / n);
    const i = ((deg % n) + n) % n;
    return th.root + th.mode[i] + 12 * (o + oct);
  }
  private chordNotes(th: Theme, d: number, oct = 0) { return [this.degree(th, d, oct), this.degree(th, d + 2, oct), this.degree(th, d + 4, oct)]; }

  private dest(gain = 1) {
    const g = this.c.createGain(); g.gain.value = gain;
    g.connect(this.bus ?? this.out);
    return g;
  }

  private playBar(th: Theme, t: number, beat: number) {
    // every phrase is 8 bars: the progression runs twice (or once, at two bars a chord)
    const phraseBars = 8;
    const inPhrase = this.bar % phraseBars;
    if (this.bar > 0 && inPhrase === 0) this.newPhrase(th);
    const chordIdx = Math.floor(inPhrase / th.barsPerChord) % this.prog.length;
    const combat = this.theme === 'combat' || this.theme === 'boss';
    // the last bar of a phrase resolves home; in the bar before, the fifth chord pulls toward it
    const deg = inPhrase === 7 ? 0 : inPhrase === 6 && !combat && this.prog[chordIdx] !== 0 ? 4 : this.prog[chordIdx];
    const chord = this.voice(this.chordNotes(th, deg), th.root);
    const firstOfChord = inPhrase % th.barsPerChord === 0 || inPhrase >= 6;
    const chordBars = inPhrase >= 6 ? 1 : th.barsPerChord;
    const lane = (k: Layer | 'lead') => this.lanes[k] ?? this.bus!;
    const d = this.bus!;
    // a piece builds: pads and picking first, then the bass, then the tune
    const pb = this.pieceBar;
    const L = new Set(th.layers.filter((l) => combat || th.pieceBars[1] === 0 || pb >= 4 || (l !== 'bass' && l !== 'shaker')));
    const leadOn = combat || th.pieceBars[1] === 0 ? pb >= 4 || this.theme === 'title' : pb >= 8;
    const hum = () => (Math.random() - 0.5) * 0.016; // a little human looseness
    const swing = this.theme === 'town' ? beat / 6 : 0;
    const vel = () => 0.85 + Math.random() * 0.3;

    if (L.has('bass')) {
      const f = mtof(this.degree(th, deg, -1));
      if (combat) for (let i = 0; i < 4; i++) this.bass(t + i * beat, f, beat * 0.9, 0.09 * (i === 0 ? 1.2 : 1), lane('bass'));
      else { this.bass(t, f, beat * 2.6, 0.065, lane('bass')); this.bass(t + beat * 2.5 + swing, mtof(this.degree(th, deg + 4, -1)), beat * 1.4, 0.045, lane('bass')); }
    }
    if (L.has('drone') && firstOfChord) this.drone(t, mtof(th.root - 12), beat * 4 * chordBars, 0.035, lane('drone'));
    if (L.has('strings') && firstOfChord) this.strings(t, chord.map((m) => mtof(m)), beat * 4 * chordBars, combat ? 0.026 : 0.022, lane('strings'));
    if (L.has('choir') && firstOfChord && (combat || this.bar % 2 === 0 || inPhrase >= 6)) this.choir(t, chord.map((m) => mtof(m + 12)), beat * 4 * chordBars, 0.024, lane('choir'));
    if (L.has('lute')) {
      // broken chord picking pattern in eighths
      const pat = [0, 2, 1, 2, 0, 2, 1, 3];
      const tones = [...chord, chord[0] + 12];
      pat.forEach((p, i) => { if (i === 0 || Math.random() < 0.85) this.lute(t + i * beat / 2 + (i % 2 ? swing : 0) + hum(), mtof(tones[p] + 12), 0.065 * vel() * (i % 4 === 0 ? 1.15 : 1), lane('lute')); });
    }
    if (L.has('harp')) {
      const tones = [...chord, chord[0] + 12, chord[1] + 12, chord[2] + 12];
      const up = this.bar % 2 === 0;
      for (let i = 0; i < 6; i++) this.harp(t + i * beat * 0.66 + hum(), mtof(tones[up ? i : 5 - i] + 12), 0.055 * vel(), lane('harp'));
    }
    if (L.has('ostinato')) {
      const lo = this.degree(th, deg, 0);
      const pats = [[0, 0, 7, 0, 0, 7, 12, 7], [0, 12, 0, 7, 0, 12, 7, 3], [0, 0, 3, 0, 7, 0, 3, 5]];
      const pat = pats[Math.floor(this.bar / 8) % pats.length];
      for (let i = 0; i < 8; i++) this.pluckSaw(t + i * beat / 2, mtof(lo + pat[i] - 12), beat * 0.45, 0.065 * (i % 2 ? 0.8 : 1.1), lane('ostinato'));
    }
    if (L.has('drums')) {
      const boss = this.theme === 'boss';
      for (let i = 0; i < 8; i++) {
        const tt = t + i * beat / 2;
        if (i === 0 || i === 3 || (boss && i === 6)) this.tom(tt, 70, 0.55, lane('drums'));
        if (i === 4) this.tom(tt, 110, 0.4, lane('drums'));
        if (i % 2 === 1) this.hat(tt, 0.04 * vel(), lane('drums'));
      }
      if (inPhrase === phraseBars - 1) for (let i = 0; i < 4; i++) this.tom(t + beat * 2 + i * beat / 2, 140 - i * 15, 0.35, lane('drums'));
      if (inPhrase === 0) this.boom(t, boss ? 0.8 : 0.5, lane('drums'));
    }
    if (L.has('shaker')) for (let i = 0; i < 8; i++) this.hat(t + i * beat / 2 + (i % 2 ? swing : 0) + hum(), (i % 2 ? 0.02 : 0.035) * vel(), lane('shaker'));
    if (L.has('bells') && !this.phraseLead && Math.random() < 0.5) {
      const m = chord[Math.floor(Math.random() * 3)] + 24;
      this.bell(t + beat * Math.floor(Math.random() * 4), mtof(m), 0.04, lane('bells'));
    }
    if (L.has('brass') && firstOfChord && combat && this.bar % 2 === 0) chord.forEach((m) => this.brass(t, mtof(m - 12), beat * 1.8, 0.04, lane('brass')));

    // the lead: call (A), call again (A'), answer (B), then A that comes home to the tonic
    if (this.phraseLead && th.lead && leadOn) {
      const half = Math.floor(inPhrase / 2);
      const motif = half === 2 ? this.motifB : this.motif;
      const sub = inPhrase % 2;
      const chordSet = new Set(chord.map((m) => ((m - th.root) % 12 + 12) % 12));
      const notes = motif.filter((n) => Math.floor(n.beat / 4) === sub);
      notes.forEach((n, k) => {
        let step = n.step + (half === 1 && k === notes.length - 1 ? 1 : 0);
        let m = this.degree(th, step, 1);
        // strong beats sit on a note of the chord
        if (n.beat % 2 === 0) m = this.nearestChordTone(m, chordSet, th.root);
        const last = half === 3 && sub === 1 && k === notes.length - 1;
        if (last) m = this.degree(th, 0, 1); // home
        const at = t + (n.beat % 4) * beat + (n.beat % 1 ? swing : 0) + hum();
        this.leadNote(th, at, m, n.len * beat * (last ? 1.8 : 0.95), lane('lead'), vel());
      });
    }
  }

  /** keep chords near the middle so they don't jump around the keyboard */
  private voice(ns: number[], root: number) {
    return ns.map((m) => { while (m > root + 14) m -= 12; while (m < root - 2) m += 12; return m; }).sort((a, b) => a - b);
  }
  private nearestChordTone(m: number, set: Set<number>, root: number) {
    for (let d = 0; d < 3; d++) for (const s of [m - d, m + d]) if (set.has(((s - root) % 12 + 12) % 12)) return s;
    return m;
  }

  private leadNote(th: Theme, t: number, m: number, dur: number, d: AudioNode, v = 1) {
    while (m - this.lastLeadNote > 9 && this.lastLeadNote) m -= 12;
    while (this.lastLeadNote - m > 9 && this.lastLeadNote) m += 12;
    m = Math.max(th.root + 7, Math.min(th.root + 31, m));
    this.lastLeadNote = m;
    const f = mtof(m);
    if (th.lead === 'flute') this.flute(t, f, dur, 0.065 * v, d);
    else if (th.lead === 'bells') this.bell(t, f * 2, 0.055 * v, d);
    else if (th.lead === 'brass') this.brass(t, f, dur, 0.07 * v, d);
    else this.harp(t, f, 0.08 * v, d);
  }

  // ------------------------------------------------------------------ instruments
  private osc(type: OscillatorType, f: number, t: number, stop: number) {
    const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o;
  }
  private amp(t: number, a: number, peak: number, hold: number, rel: number) {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    if (hold > 0) g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
    return g;
  }
  private lp(f: number, q = 0.7) { const b = this.c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; return b; }

  lute(t: number, f: number, v: number, d: AudioNode) {
    const end = t + 1.4;
    const g = this.amp(t, 0.004, v, 0, 1.2);
    const fl = this.lp(f * 6, 2);
    fl.frequency.setValueAtTime(Math.min(9000, f * 6), t); fl.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.35);
    const a = this.osc('triangle', f, t, end), b = this.osc('sawtooth', f * 1.003, t, end);
    const bg = this.c.createGain(); bg.gain.value = 0.25;
    a.connect(fl); b.connect(bg); bg.connect(fl); fl.connect(g); g.connect(d);
  }
  harp(t: number, f: number, v: number, d: AudioNode) {
    const end = t + 2.6;
    const g = this.amp(t, 0.006, v, 0, 2.4);
    const a = this.osc('sine', f, t, end), b = this.osc('triangle', f * 2, t, end);
    const bg = this.c.createGain(); bg.gain.value = 0.18;
    a.connect(g); b.connect(bg); bg.connect(g); g.connect(d);
  }
  flute(t: number, f: number, dur: number, v: number, d: AudioNode) {
    const end = t + dur + 0.4;
    const g = this.amp(t, 0.07, v, Math.max(0, dur - 0.12), 0.3);
    const o = this.osc('sine', f, t, end);
    const o2 = this.osc('triangle', f * 2, t, end); const g2 = this.c.createGain(); g2.gain.value = 0.08;
    // vibrato that blooms on longer notes
    const lfo = this.osc('sine', 5.2, t, end); const lg = this.c.createGain();
    lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.5, dur));
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    // breath
    const n = this.noiseSrc(t, end); const bp = this.c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 3;
    const ng = this.c.createGain(); ng.gain.value = 0.12;
    o.connect(g); o2.connect(g2); g2.connect(g); n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(d);
  }
  strings(t: number, fs: number[], dur: number, v: number, d: AudioNode) {
    const end = t + dur + 1.6;
    const att = Math.min(1.2, dur * 0.3);
    const g = this.amp(t, att, v, Math.max(0, dur - 1.0), 1.4);
    // a bowed swell: the filter opens as the note grows, then settles
    const fl = this.lp(500, 0.4);
    fl.frequency.setValueAtTime(500, t); fl.frequency.linearRampToValueAtTime(1600, t + att); fl.frequency.linearRampToValueAtTime(1100, t + dur);
    const vib = this.osc('sine', 4.8 + Math.random() * 0.8, t, end); const vg = this.c.createGain(); vg.gain.value = 3; vib.connect(vg);
    for (const f of fs) {
      const a = this.osc('sawtooth', f * 0.997, t, end), b = this.osc('triangle', f * 1.003, t, end);
      vg.connect(a.detune); vg.connect(b.detune);
      const ag = this.c.createGain(); ag.gain.value = 0.6; a.connect(ag); ag.connect(fl); b.connect(fl);
    }
    fl.connect(g); g.connect(d);
  }
  choir(t: number, fs: number[], dur: number, v: number, d: AudioNode) {
    const end = t + dur + 1.8;
    const g = this.amp(t, Math.min(1.4, dur * 0.35), v, Math.max(0, dur - 1.2), 1.6);
    const mix = this.c.createGain(); mix.gain.value = 1;
    const vib = this.osc('sine', 5.3, t, end); const vg = this.c.createGain(); vg.gain.value = 6; vib.connect(vg);
    for (const f of fs) for (const det of [0.995, 1.0, 1.006]) { const o = this.osc('sawtooth', f * det, t, end); vg.connect(o.detune); o.connect(mix); }
    // "aah": vowel formants, kept soft so it breathes rather than buzzes
    for (const [ff, q, gg] of [[730, 4, 1], [1100, 5, 0.5], [2450, 6, 0.15]] as const) {
      const bp = this.c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q;
      const bg = this.c.createGain(); bg.gain.value = gg;
      mix.connect(bp); bp.connect(bg); bg.connect(g);
    }
    g.connect(d);
  }
  brass(t: number, f: number, dur: number, v: number, d: AudioNode) {
    const end = t + dur + 0.5;
    const g = this.amp(t, 0.07, v, Math.max(0, dur - 0.1), 0.4);
    const fl = this.lp(f * 1.5, 0.9);
    fl.frequency.setValueAtTime(f * 1.1, t); fl.frequency.exponentialRampToValueAtTime(f * 3.6, t + 0.14); fl.frequency.exponentialRampToValueAtTime(f * 2.2, t + Math.max(0.2, dur));
    for (const det of [0.997, 1.003]) this.osc('sawtooth', f * det, t, end).connect(fl);
    fl.connect(g); g.connect(d);
  }
  bass(t: number, f: number, dur: number, v: number, d: AudioNode) {
    const end = t + dur + 0.3;
    const g = this.amp(t, 0.01, v, Math.max(0, dur - 0.15), 0.25);
    const fl = this.lp(f * 4);
    this.osc('triangle', f, t, end).connect(fl);
    const sub = this.c.createGain(); sub.gain.value = 0.35; this.osc('sine', f, t, end).connect(sub); sub.connect(g);
    fl.connect(g); g.connect(d);
  }
  pluckSaw(t: number, f: number, dur: number, v: number, d: AudioNode) {
    const end = t + dur + 0.2;
    const g = this.amp(t, 0.005, v, 0, dur);
    const fl = this.lp(f * 6, 3); fl.frequency.setValueAtTime(f * 8, t); fl.frequency.exponentialRampToValueAtTime(f * 1.4, t + dur);
    this.osc('sawtooth', f, t, end).connect(fl); fl.connect(g); g.connect(d);
  }
  bell(t: number, f: number, v: number, d: AudioNode) {
    const end = t + 3.2;
    for (const [m, a, dc] of [[1, 1, 3], [2.76, 0.4, 1.6], [5.4, 0.18, 0.8]] as const) {
      const g = this.amp(t, 0.003, v * a, 0, dc);
      this.osc('sine', f * m, t, end).connect(g); g.connect(d);
    }
  }
  drone(t: number, f: number, dur: number, v: number, d: AudioNode) {
    const end = t + dur + 2;
    const g = this.amp(t, 1.5, v, Math.max(0, dur - 1.5), 2);
    const fl = this.lp(320, 2);
    const lfo = this.osc('sine', 0.15, t, end); const lg = this.c.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(fl.frequency);
    for (const [m, det] of [[1, 1], [1.5, 1.002], [2, 0.998]]) this.osc('sawtooth', f * m * det, t, end).connect(fl);
    fl.connect(g); g.connect(d);
  }
  tom(t: number, f: number, v: number, d: AudioNode) {
    const g = this.amp(t, 0.002, v, 0, 0.35);
    const o = this.osc('sine', f, t, t + 0.45);
    o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.3);
    o.connect(g); g.connect(d);
    const n = this.noiseSrc(t, t + 0.1); const ng = this.amp(t, 0.001, v * 0.25, 0, 0.06); const fl = this.lp(1800);
    n.connect(fl); fl.connect(ng); ng.connect(d);
  }
  boom(t: number, v: number, d: AudioNode) {
    const g = this.amp(t, 0.004, v, 0, 1.4);
    const o = this.osc('sine', 62, t, t + 1.6); o.frequency.exponentialRampToValueAtTime(34, t + 1.2);
    o.connect(g); g.connect(d);
    const n = this.noiseSrc(t, t + 0.6); const fl = this.lp(400); const ng = this.amp(t, 0.003, v * 0.4, 0, 0.5);
    n.connect(fl); fl.connect(ng); ng.connect(d);
  }
  hat(t: number, v: number, d: AudioNode) {
    const n = this.noiseSrc(t, t + 0.08);
    const hp = this.c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const g = this.amp(t, 0.001, v, 0, 0.05);
    n.connect(hp); hp.connect(g); g.connect(d);
  }

  private noiseBuf: AudioBuffer | null = null;
  private noiseSrc(t: number, stop: number) {
    if (!this.noiseBuf) {
      const len = this.c.sampleRate;
      this.noiseBuf = this.c.createBuffer(1, len, this.c.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    const s = this.c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    s.start(t, Math.random() * 0.9); s.stop(stop);
    return s;
  }
}
