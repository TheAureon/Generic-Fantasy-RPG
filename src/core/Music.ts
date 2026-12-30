/**
 * The score. A small orchestra of recorded instrument notes (strings, horn, flute, cello,
 * harp, nylon guitar, choir, double bass, brass, pizzicato, timpani, taiko and tubular bells)
 * is played by a look-ahead scheduler on the audio clock, so the rhythm holds steady at any
 * frame rate. Each theme is written as its own small arrangement: modal harmony, slow
 * sustained strings, a solo voice carrying a tune built from motifs that repeat and answer
 * (A A' B A, ending home), and percussion only where the moment calls for it.
 * Exploration pieces play, then fall silent for a while; fights keep going until they end.
 */
import { INSTRUMENT_SAMPLES } from '../data/instrumentSamples';

export type ThemeId = 'title' | 'day' | 'night' | 'north' | 'town' | 'dungeon' | 'combat' | 'boss' | 'isles' | 'jungle';
type Inst = 'strings' | 'horn' | 'flute' | 'cello' | 'harp' | 'guitar' | 'choir' | 'timpani' | 'taiko' | 'pizz' | 'bells' | 'contrabass' | 'brass';

interface Theme {
  bpm: number;
  root: number; // MIDI note of the tonic
  mode: number[];
  progressions: number[][]; // scale degrees, one chord per entry
  barsPerChord: number;
  lead: Inst | null;
  leadChance: number;
  pieceBars: [number, number]; // 0 = loop forever
  rest: [number, number];
  level: number;
}

const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const MIXO = [0, 2, 4, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
const HARMONIC = [0, 2, 3, 5, 7, 8, 11];
/** five notes, stretched over seven degrees so the chord maths still works */
const PENTA = [0, 2, 4, 7, 9, 12, 14];

const THEMES: Record<ThemeId, Theme> = {
  title: { bpm: 64, root: 50, mode: AEOLIAN, progressions: [[0, 5, 2, 6], [0, 3, 5, 4], [5, 3, 0, 6]], barsPerChord: 1, lead: 'horn', leadChance: 1, pieceBars: [0, 0], rest: [0, 0], level: 1 },
  day: { bpm: 72, root: 50, mode: DORIAN, progressions: [[0, 6, 3, 0], [0, 3, 6, 4], [5, 6, 0, 0], [0, 2, 3, 6]], barsPerChord: 1, lead: 'flute', leadChance: 0.75, pieceBars: [24, 40], rest: [25, 50], level: 1.25 },
  night: { bpm: 56, root: 45, mode: AEOLIAN, progressions: [[0, 5, 3, 4], [0, 6, 5, 6], [3, 0, 5, 4]], barsPerChord: 1, lead: 'cello', leadChance: 0.6, pieceBars: [16, 28], rest: [30, 60], level: 1.4 },
  north: { bpm: 60, root: 52, mode: AEOLIAN, progressions: [[0, 6, 5, 6], [0, 3, 6, 0], [0, 5, 6, 4]], barsPerChord: 1, lead: 'horn', leadChance: 0.7, pieceBars: [16, 32], rest: [30, 55], level: 1.1 },
  town: { bpm: 96, root: 55, mode: MIXO, progressions: [[0, 6, 3, 0], [0, 3, 4, 0], [3, 0, 6, 4]], barsPerChord: 1, lead: 'flute', leadChance: 0.85, pieceBars: [24, 40], rest: [15, 30], level: 1.15 },
  dungeon: { bpm: 50, root: 38, mode: PHRYGIAN, progressions: [[0, 1, 0, 6], [0, 5, 1, 0]], barsPerChord: 2, lead: null, leadChance: 0, pieceBars: [0, 0], rest: [0, 0], level: 1.3 },
  combat: { bpm: 120, root: 52, mode: AEOLIAN, progressions: [[0, 5, 6, 4], [0, 0, 5, 6], [0, 3, 5, 4]], barsPerChord: 1, lead: 'horn', leadChance: 0.6, pieceBars: [0, 0], rest: [0, 0], level: 0.9 },
  isles: { bpm: 66, root: 50, mode: PENTA, progressions: [[0, 3, 4, 0], [0, 2, 3, 1], [4, 3, 0, 0]], barsPerChord: 2, lead: 'flute', leadChance: 0.8, pieceBars: [20, 32], rest: [25, 45], level: 1.3 },
  jungle: { bpm: 88, root: 45, mode: DORIAN, progressions: [[0, 6, 0, 3], [0, 3, 6, 0], [5, 6, 0, 0]], barsPerChord: 2, lead: 'flute', leadChance: 0.8, pieceBars: [20, 32], rest: [20, 40], level: 1.25 },
  boss: { bpm: 128, root: 48, mode: HARMONIC, progressions: [[0, 5, 1, 4], [0, 0, 5, 4], [0, 3, 1, 4]], barsPerChord: 1, lead: 'brass', leadChance: 0.75, pieceBars: [0, 0], rest: [0, 0], level: 1 },
};

/** per-instrument level, so the band sits together */
const LEVEL: Record<Inst, number> = {
  strings: 0.55, horn: 0.55, flute: 0.5, cello: 0.6, harp: 0.5, guitar: 0.45, choir: 0.42, timpani: 0.8, taiko: 0.75,
  pizz: 0.5, bells: 0.3, contrabass: 0.55, brass: 0.45,
};
const PAN: Record<Inst, number> = {
  strings: 0, horn: 0.25, flute: 0.3, cello: -0.25, harp: -0.4, guitar: -0.35, choir: 0.05, timpani: 0.1, taiko: -0.05,
  pizz: 0.35, bells: 0.4, contrabass: -0.1, brass: 0.2,
};

// rhythm cells for one bar of tune: [beat, length in beats]; slow and singing
const RHYTHMS: [number, number][][] = [
  [[0, 3], [3, 1]],
  [[0, 2], [2, 2]],
  [[0, 1.5], [1.5, 0.5], [2, 2]],
  [[0, 1], [1, 1], [2, 2]],
  [[0, 2], [2, 1], [3, 1]],
  [[0, 4]],
];
const QUICK: [number, number][][] = [
  [[0, 1], [1, 1], [2, 1], [3, 1]],
  [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2, 2]],
  [[0, 2], [2, 1], [3, 1]],
];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Sample { midi: number; buf: AudioBuffer; loop: [number, number] | null }

export class Music {
  private comp: DynamicsCompressorNode;
  private out: AudioNode;
  private bus: GainNode | null = null;
  private lanes: Partial<Record<Inst, AudioNode>> = {};
  private theme: ThemeId | null = null;
  private target: ThemeId | null = null;
  private nextBar = 0;
  private bar = 0;
  private pieceBar = 0;
  private prog: number[] = [0];
  private motif: { beat: number; len: number; step: number }[] = [];
  private motifB: { beat: number; len: number; step: number }[] = [];
  private phraseLead = false;
  private pieceLeft = 0;
  private restUntil = 0;
  private lastLead = 0;
  private samples = new Map<Inst, Sample[]>();
  /** resolves once every instrument is decoded */
  readonly ready: Promise<void>;
  private loaded = false;

  constructor(private c: BaseAudioContext, out: AudioNode, private verb: AudioNode) {
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -18; this.comp.knee.value = 10; this.comp.ratio.value = 3;
    this.comp.attack.value = 0.02; this.comp.release.value = 0.35;
    const makeup = c.createGain(); makeup.gain.value = 1.8;
    this.comp.connect(makeup); makeup.connect(out);
    this.out = this.comp;
    this.ready = this.load();
  }

  private async load() {
    const jobs: Promise<void>[] = [];
    for (const [id, inst] of Object.entries(INSTRUMENT_SAMPLES)) {
      const list: Sample[] = [];
      this.samples.set(id as Inst, list);
      for (const [n, b64] of Object.entries(inst.notes)) {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        jobs.push(this.c.decodeAudioData(bytes.buffer).then((buf) => { list.push({ midi: Number(n), buf, loop: inst.loop ? Music.seam(buf, inst.loop) : null }); }).catch(() => {}));
      }
    }
    await Promise.all(jobs);
    for (const l of this.samples.values()) l.sort((a, b) => a.midi - b.midi);
    this.loaded = true;
  }

  /** move loop points onto rising zero crossings whose surroundings match, so held notes loop without a click */
  private static seam(buf: AudioBuffer, [a, b]: [number, number]): [number, number] {
    const d = buf.getChannelData(0), sr = buf.sampleRate;
    const rising = (i: number) => d[i - 1] < 0 && d[i] >= 0;
    const near = (t: number) => { const c = Math.floor(t * sr); for (let o = 0; o < sr * 0.02; o++) { if (c + o < d.length && rising(c + o)) return c + o; if (c - o > 1 && rising(c - o)) return c - o; } return c; };
    const s = near(a);
    // pick the end crossing whose next few milliseconds look most like the start
    const c = Math.floor(b * sr);
    let best = near(b), bestErr = Infinity;
    const win = Math.floor(sr * 0.004);
    for (let i = c - Math.floor(sr * 0.05); i < c + Math.floor(sr * 0.05) && i + win < d.length; i++) {
      if (!rising(i)) continue;
      let e = 0; for (let k = 0; k < win; k++) { const x = d[i + k] - d[s + k]; e += x * x; }
      if (e < bestErr) { bestErr = e; best = i; }
    }
    return [s / sr, best / sr];
  }

  want(id: ThemeId | null) { this.target = id; }
  get current() { return this.theme; }

  // ------------------------------------------------------------------ playing a note
  /** play one recorded note, re-pitched from the nearest sample, held for `dur` seconds */
  private note(inst: Inst, midi: number, t: number, dur: number, vel: number, dest?: AudioNode, attack = 0.01, release = 0.6) {
    const list = this.samples.get(inst);
    if (!list || !list.length) return;
    let s = list[0];
    for (const x of list) if (Math.abs(x.midi - midi) < Math.abs(s.midi - midi)) s = x;
    const c = this.c;
    const src = c.createBufferSource();
    src.buffer = s.buf;
    src.playbackRate.value = Math.pow(2, (midi - s.midi) / 12);
    const loop = s.loop;
    const rate = src.playbackRate.value;
    if (loop && dur * rate > loop[0] + 0.2) { src.loop = true; src.loopStart = loop[0]; src.loopEnd = loop[1]; }
    const g = c.createGain();
    const peak = Math.max(0.0002, vel * LEVEL[inst]);
    g.gain.setValueAtTime(0.0001, t);
    if (attack > 0.05) g.gain.linearRampToValueAtTime(peak, t + attack);
    else g.gain.exponentialRampToValueAtTime(peak, t + Math.max(0.005, attack));
    const holdEnd = t + Math.max(attack + 0.01, dur);
    g.gain.setValueAtTime(peak, holdEnd);
    g.gain.setTargetAtTime(0, holdEnd, release / 3);
    src.connect(g); g.connect(dest ?? this.lanes[inst] ?? this.bus ?? this.out);
    src.start(t);
    src.stop(holdEnd + release + 0.05);
  }
  private chordOn(inst: Inst, ms: number[], t: number, dur: number, vel: number, attack: number, release: number) {
    ms.forEach((m, i) => this.note(inst, m, t + i * 0.012, dur, vel * (i === 0 ? 1 : 0.85), undefined, attack, release));
  }

  // ------------------------------------------------------------------ stingers
  stinger(kind: 'boss' | 'victory' | 'death' | 'discover') {
    if (!this.loaded) return;
    const t = this.c.currentTime + 0.05;
    const d = this.c.createGain(); d.gain.value = 0.9; d.connect(this.out);
    const hp = this.c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 200; const w = this.c.createGain(); w.gain.value = 0.5;
    d.connect(hp); hp.connect(w); w.connect(this.verb);
    if (kind === 'boss') {
      this.note('taiko', 36, t, 1.2, 1, d); this.note('timpani', 38, t, 1.6, 0.9, d); this.note('taiko', 36, t + 0.45, 1, 0.8, d);
      for (const m of [36, 43, 48, 51]) this.note('brass', m + 12, t + 0.05, 1.8, 0.8, d, 0.03, 0.9);
      for (const m of [60, 63, 67]) this.note('choir', m, t + 0.1, 2.2, 0.6, d, 0.25, 1.2);
    } else if (kind === 'victory') {
      [[62, 0, 0.35], [66, 0.3, 0.35], [69, 0.6, 0.35], [74, 0.9, 1.8]].forEach(([m, o, l]) => this.note('horn', m, t + o, l, 0.9, d, 0.03, 0.8));
      for (const m of [50, 57, 62, 66]) this.note('strings', m, t + 0.9, 2.4, 0.7, d, 0.3, 1.5);
      this.note('timpani', 38, t + 0.9, 1.2, 0.8, d);
    } else if (kind === 'death') {
      [[62, 0], [61, 0.9], [57, 1.8]].forEach(([m, o]) => this.note('cello', m - 12, t + o, 1.1, 0.8, d, 0.15, 0.8));
      for (const m of [57, 60, 64]) this.note('choir', m, t + 1.8, 3.2, 0.55, d, 0.6, 2);
      this.note('timpani', 38, t, 1.6, 0.6, d);
    } else {
      [[62, 0], [66, 0.22], [69, 0.44], [74, 0.66]].forEach(([m, o]) => this.note('harp', m, t + o, 1.5, 0.8, d));
      for (const m of [50, 57, 62, 66]) this.note('strings', m, t + 0.66, 2.6, 0.45, d, 0.8, 1.6);
      this.note('bells', 74, t + 0.66, 2.5, 0.5, d);
    }
  }

  // ------------------------------------------------------------------ scheduling
  update() {
    if (!this.loaded) return;
    const now = this.c.currentTime;
    if (this.target !== this.theme) {
      const urgent = this.target === 'combat' || this.target === 'boss' || this.theme === null || this.restUntil > now;
      if (urgent || now + 0.1 >= this.nextBar) this.switchTo(this.target, now);
    }
    if (!this.theme || !this.bus) return;
    const th = THEMES[this.theme];
    const beat = 60 / th.bpm;
    if (this.restUntil > now) return;
    while (this.nextBar < now + 0.4) {
      if (th.pieceBars[1] > 0 && this.pieceLeft <= 0) {
        this.restUntil = this.nextBar + th.rest[0] + Math.random() * (th.rest[1] - th.rest[0]);
        this.pieceLeft = th.pieceBars[0] + Math.floor(Math.random() * (th.pieceBars[1] - th.pieceBars[0]));
        this.nextBar = this.restUntil;
        this.bar = 0; this.pieceBar = 0;
        return;
      }
      this.playBar(th, this.nextBar, beat);
      this.nextBar += beat * 4;
      this.bar++; this.pieceBar++; this.pieceLeft--;
    }
  }

  private switchTo(id: ThemeId | null, now: number) {
    const fight = id === 'combat' || id === 'boss';
    if (this.bus) {
      const old = this.bus;
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(old.gain.value, now);
      old.gain.linearRampToValueAtTime(0, now + (fight ? 1.2 : 3.5));
      setTimeout(() => old.disconnect(), 5000);
    }
    this.theme = id;
    this.bus = null;
    if (!id) return;
    const th = THEMES[id];
    this.bus = this.c.createGain();
    this.bus.gain.setValueAtTime(0, now);
    this.bus.gain.linearRampToValueAtTime(th.level, now + (fight ? 0.5 : 3));
    this.bus.connect(this.out);
    this.lanes = {};
    for (const [k, v] of Object.entries(PAN)) { const p = this.c.createStereoPanner(); p.pan.value = v; p.connect(this.bus); this.lanes[k as Inst] = p; }
    const hp = this.c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 200;
    const wet = this.c.createGain(); wet.gain.value = id === 'dungeon' ? 0.9 : fight ? 0.35 : 0.6;
    this.bus.connect(hp); hp.connect(wet); wet.connect(this.verb);
    this.nextBar = now + 0.15;
    this.bar = 0; this.pieceBar = 0;
    this.restUntil = 0;
    this.pieceLeft = th.pieceBars[0] + Math.floor(Math.random() * (th.pieceBars[1] - th.pieceBars[0] + 1));
    this.newPhrase(th);
  }

  private newPhrase(th: Theme) {
    this.prog = th.progressions[Math.floor(Math.random() * th.progressions.length)];
    const fast = th.bpm >= 90 && this.theme !== 'combat' && this.theme !== 'boss';
    const cells = fast ? QUICK : RHYTHMS;
    const mk = (start: number) => {
      const out: { beat: number; len: number; step: number }[] = [];
      let step = start;
      for (let b = 0; b < 2; b++) {
        const r = b === 1 ? cells[cells.length - 1 - Math.floor(Math.random() * 2)] : cells[Math.floor(Math.random() * cells.length)];
        for (const [o, l] of r) {
          out.push({ beat: b * 4 + o, len: l, step });
          const roll = Math.random();
          step += roll < 0.65 ? (Math.random() < 0.5 ? 1 : -1) : roll < 0.8 ? 0 : roll < 0.93 ? (Math.random() < 0.5 ? 2 : -2) : (Math.random() < 0.5 ? 4 : -3);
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
  /** a close-voiced triad around the middle of the strings */
  private voiced(th: Theme, d: number, centre: number) {
    return [0, 2, 4].map((k) => { let m = this.degree(th, d + k); while (m < centre - 6) m += 12; while (m > centre + 6) m -= 12; return m; }).sort((a, b) => a - b);
  }

  // ------------------------------------------------------------------ the arrangements
  private playBar(th: Theme, t: number, beat: number) {
    const id = this.theme!;
    const inPhrase = this.bar % 8;
    if (this.bar > 0 && inPhrase === 0) this.newPhrase(th);
    const fight = id === 'combat' || id === 'boss';
    const raw = this.prog[Math.floor(inPhrase / th.barsPerChord) % this.prog.length];
    // the phrase leans on the fifth, then comes home
    const deg = inPhrase === 7 ? 0 : inPhrase === 6 && !fight && raw !== 0 ? 4 : raw;
    const bass = this.degree(th, deg, -1);
    const chord = this.voiced(th, deg, th.root + 12);
    const bar = beat * 4;
    const firstOfChord = th.barsPerChord === 1 || inPhrase % th.barsPerChord === 0;
    const len = bar * (th.barsPerChord === 1 || inPhrase >= 6 ? 1 : th.barsPerChord);
    const pb = this.pieceBar;
    const h = () => (Math.random() - 0.5) * 0.02;
    const v = () => 0.85 + Math.random() * 0.25;

    switch (id) {
      case 'title': {
        if (firstOfChord) this.chordOn('strings', chord, t, len, 0.75, 0.9, 1.4);
        this.note('contrabass', bass, t, bar, 0.8, undefined, 0.4, 1);
        for (let i = 0; i < 8; i++) { const m = [chord[0], chord[1], chord[2], chord[0] + 12][[0, 1, 2, 3, 2, 1, 2, 3][i]] + 12; this.note('harp', m, t + i * beat / 2 + h(), beat, 0.6 * v()); }
        if (pb >= 8 && inPhrase % 2 === 0) this.chordOn('choir', chord.map((m) => m + 12), t, bar * 2, 0.6, 1.2, 1.8);
        if (inPhrase === 0) this.note('timpani', this.degree(th, 0, -1) < 40 ? this.degree(th, 0, -1) : this.degree(th, 0, -2), t, 1.5, 0.5);
        break;
      }
      case 'day': {
        if (firstOfChord) this.chordOn('strings', chord, t, len, 0.55, 1.2, 1.6);
        if (pb >= 4) this.note('cello', bass + 12, t, bar * 0.95, 0.55, undefined, 0.3, 0.8);
        // a light guitar figure that comes and goes
        if (pb >= 2 && Math.random() < 0.8) { const pat = [0, 2, 1, 2, 0, 2, 1, 2]; pat.forEach((p, i) => { if (i % 2 === 0 || Math.random() < 0.6) this.note('guitar', chord[p] + 12, t + i * beat / 2 + h(), beat * 1.5, 0.55 * v() * (i % 4 === 0 ? 1.1 : 0.9)); }); }
        break;
      }
      case 'isles': {
        // plucked harp like a zither over a soft drone, bells now and then, the odd low drum
        if (firstOfChord) this.chordOn('strings', [chord[0] - 12, chord[0]], t, len, 0.35, 1.6, 2);
        const pat = [0, 1, 2, 1, 3, 2, 1, 2];
        const tones = [chord[0], chord[1], chord[2], chord[0] + 12];
        pat.forEach((k, i) => { if (i % 2 === 0 || Math.random() < 0.5) this.note('harp', tones[k] + 12, t + i * beat / 2 + h(), beat * 1.5, 0.5 * v() * (i === 0 ? 1.15 : 0.9)); });
        if (pb >= 4 && Math.random() < 0.3) this.note('bells', tones[Math.floor(Math.random() * 3)] + 24, t + beat * (Math.random() < 0.5 ? 1 : 3), 3, 0.3);
        if (pb >= 6 && inPhrase % 4 === 0) this.note('taiko', 45, t, 0.6, 0.25);
        break;
      }
      case 'jungle': {
        // a plucked ostinato like a marimba, hand drums in a lilting three-against-two, a reedy flute over warm strings
        if (firstOfChord) this.chordOn('strings', [chord[0] - 12, chord[2] - 12], t, len, 0.3, 1.2, 1.8);
        const pat = [0, 2, 1, 2, 0, 2, 1, 3];
        const tones = [chord[0], chord[1], chord[2], chord[0] + 12];
        pat.forEach((k, i) => { if (i % 2 === 0 || Math.random() < 0.7) this.note('pizz', tones[k] + 24, t + i * beat / 2 + h(), beat * 0.6, 0.5 * v() * (i % 3 === 0 ? 1.15 : 0.85)); });
        if (pb >= 2) for (const [b, a] of [[0, 0.32], [1.5, 0.18], [2, 0.24], [3, 0.16], [3.5, 0.2]] as [number, number][]) this.note('taiko', b === 0 ? 43 : 50, t + b * beat + h(), 0.4, a * v());
        if (pb >= 4) this.note('pizz', this.degree(th, deg, -1) + 12, t, beat, 0.7);
        if (pb >= 6 && Math.random() < 0.2) this.note('bells', tones[Math.floor(Math.random() * 3)] + 24, t + beat * 3, 2, 0.25);
        break;
      }
      case 'night': {
        if (firstOfChord) this.chordOn('strings', chord.map((m) => m - 12), t, len, 0.4, 1.6, 2);
        const up = this.bar % 2 === 0;
        const tones = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12];
        for (let i = 0; i < 6; i++) this.note('harp', tones[up ? i : 5 - i] + 12, t + i * beat * 0.66 + h(), beat * 2, 0.45 * v());
        if (Math.random() < 0.25) this.note('bells', chord[Math.floor(Math.random() * 3)] + 24, t + beat * 2, 2.5, 0.35);
        break;
      }
      case 'north': {
        if (firstOfChord) this.chordOn('strings', chord.map((m) => m - 12), t, len, 0.6, 1.2, 1.8);
        this.note('contrabass', this.degree(th, 0, -1), t, bar, 0.7, undefined, 0.8, 1.2);
        if (pb >= 4 && inPhrase % 2 === 0) this.chordOn('choir', chord, t, bar * 2, 0.55, 1.4, 2);
        if (inPhrase % 2 === 0) this.note('taiko', 36, t, 1.6, 0.45);
        if (inPhrase === 7) { this.note('taiko', 36, t + beat * 2, 1.2, 0.35); this.note('taiko', 36, t + beat * 3, 1.2, 0.5); }
        break;
      }
      case 'town': {
        // a strummed guitar, pizzicato bass and a dancing flute
        const strum = [[0, 1.0], [1, 0.6], [1.5, 0.5], [2, 0.9], [3, 0.6], [3.5, 0.5]];
        for (const [b, a] of strum) chord.forEach((m, k) => this.note('guitar', m + 12, t + b * beat + k * 0.018 + h(), beat * 0.9, 0.42 * a * v()));
        this.note('pizz', bass + 12, t, beat, 0.8); this.note('pizz', this.degree(th, deg + 4, -1) + 12, t + beat * 2, beat, 0.7);
        if (pb >= 8 && firstOfChord) this.chordOn('strings', chord, t, bar, 0.3, 0.6, 1);
        if (pb >= 4) { this.note('taiko', 48, t, 0.4, 0.18); this.note('taiko', 48, t + beat * 2, 0.4, 0.14); }
        break;
      }
      case 'dungeon': {
        if (firstOfChord) {
          this.note('contrabass', this.degree(th, 0, -1) + 12, t, len, 0.6, undefined, 1.5, 2);
          this.chordOn('strings', chord.map((m) => m - 12), t, len, 0.35, 2, 2.5);
        }
        if (inPhrase % 4 === 2) this.chordOn('choir', [chord[0], chord[2]], t, bar * 2, 0.3, 2.5, 3);
        if (Math.random() < 0.4) this.note('bells', chord[Math.floor(Math.random() * 3)] + 24, t + beat * Math.floor(Math.random() * 4), 2.5, 0.3);
        if (inPhrase % 4 === 0) { for (let i = 0; i < 6; i++) this.note('timpani', 38, t + i * 0.09, 0.2, 0.12 + i * 0.03); }
        break;
      }
      case 'combat':
      case 'boss': {
        const boss = id === 'boss';
        // driving low strings
        const lo = this.degree(th, deg, -1);
        const pats = [[0, 0, 0, 0, 0, 0, 7, 0], [0, 0, 7, 0, 0, 0, 12, 7], [0, 0, 3, 0, 0, 5, 3, 0]];
        const pat = pats[Math.floor(this.bar / 8) % pats.length];
        for (let i = 0; i < 8; i++) this.note('cello', lo + pat[i] + 12, t + i * beat / 2, beat * 0.32, (i % 2 ? 0.6 : 0.85) * v(), undefined, 0.005, 0.12);
        this.note('contrabass', lo, t, beat * 1.8, 0.75, undefined, 0.01, 0.3);
        this.note('contrabass', lo, t + beat * 2, beat * 1.8, 0.65, undefined, 0.01, 0.3);
        if (firstOfChord) this.chordOn('strings', chord, t, bar, 0.45, 0.25, 0.6);
        // drums
        const hits = boss ? [0, 1.5, 2, 3, 3.5] : [0, 2, 2.5];
        for (const b of hits) this.note('taiko', 36, t + b * beat, 0.8, b === 0 ? 0.9 : 0.6);
        if (boss) for (let i = 0; i < 4; i++) this.note('taiko', 48, t + (i + 0.5) * beat, 0.3, 0.3);
        if (inPhrase === 0) this.note('timpani', 40, t, 1.2, 0.9);
        if (inPhrase === 7) for (let i = 0; i < 8; i++) this.note('timpani', 40, t + beat * 2 + i * beat / 4, 0.25, 0.3 + i * 0.06);
        // brass hits on the downbeat of every other bar
        if (inPhrase % 2 === 0) this.chordOn('brass', chord.map((m) => m - 12), t, beat * 1.2, boss ? 0.7 : 0.5, 0.02, 0.4);
        if (boss && inPhrase % 2 === 0) this.chordOn('choir', chord.map((m) => m + 12), t, bar * 2, 0.6, 0.4, 1);
        break;
      }
    }

    // the tune: call (A), call again (A'), answer (B), then A that comes home
    const leadOn = fight ? pb >= 2 : pb >= 4;
    if (this.phraseLead && th.lead && leadOn) {
      const half = Math.floor(inPhrase / 2);
      const motif = half === 2 ? this.motifB : this.motif;
      const sub = inPhrase % 2;
      const tones = new Set(chord.map((m) => ((m - th.root) % 12 + 12) % 12));
      const notes = motif.filter((n) => Math.floor(n.beat / 4) === sub);
      notes.forEach((n, k) => {
        const step = n.step + (half === 1 && k === notes.length - 1 ? 1 : 0);
        let m = this.degree(th, step, th.lead === 'cello' ? 0 : 1);
        if (n.beat % 2 === 0) m = this.nearest(m, tones, th.root);
        const last = half === 3 && sub === 1 && k === notes.length - 1;
        if (last) m = this.degree(th, 0, th.lead === 'cello' ? 0 : 1);
        this.lead(th, t + (n.beat % 4) * beat + h(), m, n.len * beat * (last ? 1.8 : 0.97), v());
      });
    }
  }

  private nearest(m: number, set: Set<number>, root: number) {
    for (let d = 0; d < 3; d++) for (const s of [m - d, m + d]) if (set.has(((s - root) % 12 + 12) % 12)) return s;
    return m;
  }

  private lead(th: Theme, t: number, m: number, dur: number, vel: number) {
    const lo = th.lead === 'cello' ? th.root - 2 : th.lead === 'flute' ? th.root + 10 : th.root + 2;
    while (this.lastLead && m - this.lastLead > 9) m -= 12;
    while (this.lastLead && this.lastLead - m > 9) m += 12;
    while (m < lo) m += 12;
    while (m > lo + 22) m -= 12;
    this.lastLead = m;
    const inst = th.lead!;
    const att = inst === 'flute' ? 0.06 : inst === 'horn' || inst === 'cello' ? 0.09 : 0.03;
    this.note(inst, m, t, dur, 0.85 * vel, undefined, att, inst === 'brass' ? 0.4 : 0.7);
  }
}

export { mtof };
