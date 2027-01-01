// 2.1: the bar's pianist (world/life/guests.ts): a slow, late tune made up as it goes. The chords
// are a sixteen-bar round in F; the left hand lays them down, the right wanders over them in
// phrases with rests between. Every bar is worked out from its number alone (barOf), and the bars
// count on the shared clock, so everyone in the room hears the same one.
//
// The notes are synthesized: a struck string's partials, each a little sharp of true and dying away
// faster the higher it is, drawn once for a few keys and shifted for the ones between. They go
// into the room's bed (ambience.ts), so the room's level, mute and the ducking at a table all hold.

export const BEAT_S = 60 / 72;
export const BAR_S = BEAT_S * 4;

export interface Note {
  /** Beats into the bar, the key (MIDI), how hard (0-1) and how long it's held, in beats. */
  at: number;
  key: number;
  vel: number;
  len: number;
}

type Chord = readonly [root: number, ...tones: number[]];
// (semitones over the root: third, fifth, seventh, ninth)
const MAJ7 = [4, 7, 11, 14];
const MIN7 = [3, 7, 10, 14];
const DOM = [4, 7, 10, 14];
const MIN6 = [3, 7, 9, 14];
const F = 41;
const chord = (root: number, tones: number[]): Chord => [root, ...tones];
/** Sixteen bars, one or two chords in each. */
const ROUND: readonly (readonly Chord[])[] = [
  [chord(F, MAJ7)], [chord(F - 3, MIN7)], [chord(F + 2, MIN7)], [chord(F - 5, DOM)],
  [chord(F + 4, MIN7)], [chord(F - 3, DOM)], [chord(F + 2, MIN7)], [chord(F - 5, DOM)],
  [chord(F, MAJ7)], [chord(F, DOM)], [chord(F + 5, MAJ7)], [chord(F + 5, MIN6)],
  [chord(F + 4, MIN7), chord(F - 3, DOM)], [chord(F + 2, MIN7), chord(F - 5, DOM)], [chord(F, MAJ7)], [chord(F + 2, MIN7), chord(F - 5, DOM)],
];
/** The right hand's keys: F major's, two octaves of them from the C in the middle. */
const SCALE = [60, 62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 79, 81, 82, 84];
/** The right hand's rhythms, in beats (swung: an off-beat falls late), and the bars it leaves alone. */
const RHYTHMS: readonly (readonly number[])[] = [[0, 1.66, 2, 3], [0.66, 1, 1.66, 2.66], [0, 0.66, 1, 2], [1, 1.66, 2, 2.66, 3], [0, 2], [0.66, 2, 2.66], []];

function hash(n: number): number {
  let x = (n | 0) * 374761393 + 668265263;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** What's played in bar `n`. */
export function barOf(n: number): Note[] {
  const out: Note[] = [];
  const bar = ((n % 16) + 16) % 16;
  const chords = ROUND[bar]!;
  const beats = 4 / chords.length;
  chords.forEach(([root, ...tones], i) => {
    const t = i * beats;
    out.push({ at: t, key: root - (root > 43 ? 12 : 0), vel: 0.5, len: beats });
    // the chord itself, off the bass: a rolled handful round middle C
    const late = beats === 4 ? (hash(n * 5 + 1) < 0.5 ? 1 : 1.66) : 1;
    tones.forEach((s, k) => {
      let key = root + s;
      while (key < 52) key += 12;
      while (key > 64) key -= 12;
      out.push({ at: t + late + k * 0.035, key, vel: 0.3 + 0.05 * hash(n * 11 + k), len: beats - late - 0.2 });
    });
  });
  // the melody: a phrase of two bars, then room to breathe
  const phrase = Math.floor(n / 2);
  const rest = hash(phrase * 7 + 3) < 0.2;
  const rhythm = rest ? [] : RHYTHMS[Math.floor(hash(n * 13 + 5) * (n % 2 ? RHYTHMS.length : RHYTHMS.length - 2))]!;
  let place = 4 + Math.floor(hash(phrase * 17 + 2) * 7);
  rhythm.forEach((at, i) => {
    place += Math.round((hash(n * 31 + i) - 0.5) * 4.4);
    place = Math.max(0, Math.min(SCALE.length - 1, place));
    let key = SCALE[place]!;
    // on the beat it belongs to the chord
    if (Number.isInteger(at)) {
      const c = chords[Math.min(chords.length - 1, Math.floor(at / beats))]!;
      const own = c.slice(1).map((s) => (c[0] + s) % 12);
      for (let d = 0; d < 5; d++) {
        const near = [key - d, key + d].find((k) => own.includes(k % 12));
        if (near !== undefined) {
          key = near;
          break;
        }
      }
    }
    out.push({ at, key, vel: 0.46 + 0.22 * hash(n * 41 + i), len: (rhythm[i + 1] ?? 4) - at + 0.3 });
  });
  return out;
}

/** The keys a string is drawn for; the rest are the nearest of these, shifted. */
const DRAWN = [34, 44, 54, 64, 74, 84];

/** One string's sound, a partial at a time (a frame draws one and goes on: half a second in all, and no hitch). */
function* string(ctx: BaseAudioContext, key: number): Generator<undefined, AudioBuffer> {
  const f = 440 * 2 ** ((key - 69) / 12);
  const rate = 24000;
  const ring = key < 50 ? 4 : key < 70 ? 3 : 2.2;
  const n = Math.round(rate * ring);
  const b = ctx.createBuffer(1, n, rate);
  const d = b.getChannelData(0);
  const stiff = 0.00035 * 2 ** ((key - 60) / 14);
  for (let p = 1; p <= 14; p++) {
    const fp = f * p * Math.sqrt(1 + stiff * p * p);
    if (fp > rate * 0.42) break;
    // (the hammer strikes an eighth of the way along: every eighth partial is missing)
    const a = (Math.abs(Math.sin((Math.PI * p) / 8)) + 0.05) * Math.exp(-0.34 * p) * (p === 1 ? 1.1 : 1);
    const fall = (key < 50 ? 0.9 : 1.5) + 0.42 * p + (key - 40) * 0.035;
    const w = (2 * Math.PI * fp) / rate;
    // two strings a hair apart: the beating that makes it a piano's
    const w2 = w * 1.0007;
    // (each sine and each fall from the one before it: a turn and a multiplication)
    const [c1, s1, c2, s2] = [Math.cos(w), Math.sin(w), Math.cos(w2), Math.sin(w2)];
    const [k1, k2] = [Math.exp(-fall / rate), Math.exp((-fall * 0.3) / rate)];
    let [x1, y1, x2, y2] = [1, 0, 0.7 * Math.cos(p), 0.7 * Math.sin(p)];
    let [e1, e2] = [0.62 * a, 0.18 * a];
    for (let i = 0; i < n; i++) {
      d[i] = d[i]! + (e1 + e2) * (y1 + y2);
      const x = x1 * c1 - y1 * s1;
      y1 = x1 * s1 + y1 * c1;
      x1 = x;
      const z = x2 * c2 - y2 * s2;
      y2 = x2 * s2 + y2 * c2;
      x2 = z;
      e1 *= k1;
      e2 *= k2;
    }
    yield;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    // the felt's thump, the attack, and the tail let go
    const thump = t < 0.2 ? Math.sin(2 * Math.PI * 90 * t) * Math.exp(-70 * t) * 0.25 : 0;
    const v = (d[i]! + thump) * Math.min(1, t / 0.004) * Math.min(1, (ring - t) / 0.25);
    d[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < n; i++) d[i] = d[i]! / peak;
  return b;
}

export class Piano {
  private strings: Map<number, AudioBuffer> | null = null;
  private drawing: Generator<undefined, AudioBuffer> | null = null;
  private readonly out: GainNode;
  private bar = -Infinity;
  private readonly live = new Set<AudioBufferSourceNode>();

  /** `to` is where it's heard: the piano's place in the room's bed. */
  constructor(
    private readonly ctx: AudioContext,
    to: AudioNode,
    private readonly now: () => number,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0.5;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3400;
    this.out.connect(tone).connect(to);
  }

  /** Draw the strings, a little a frame; true once they all are. */
  warm(): boolean {
    this.strings ??= new Map();
    const missing = DRAWN.find((k) => !this.strings!.has(k));
    if (missing !== undefined) {
      this.drawing ??= string(this.ctx, missing);
      const step = this.drawing.next();
      if (step.done) {
        this.strings.set(missing, step.value);
        this.drawing = null;
      }
      return false;
    }
    return true;
  }

  /** 2.2: a key struck now, or `wait` seconds from now (somebody playing it: home/things.ts). */
  strike(key: number, wait = 0, vel = 0.62): void {
    if (this.strings?.size === DRAWN.length) this.play({ at: 0, key, vel, len: 1.1 }, this.ctx.currentTime + Math.max(0, wait));
  }

  /** Every frame it's in earshot: the next bar is put down shortly before it's due. */
  update(): void {
    if (!this.warm()) return;
    const t = this.now() + 0.35;
    const bar = Math.floor(t / BAR_S);
    if (bar === this.bar) return;
    const from = bar * BAR_S - t + 0.35;
    // (come into earshot in the middle of a bar: the next one's the first)
    const joined = bar !== this.bar + 1;
    this.bar = bar;
    if (joined && from < 0) return;
    for (const n of barOf(bar)) this.play(n, this.ctx.currentTime + Math.max(0, from + n.at * BEAT_S));
  }

  private play(n: Note, at: number): void {
    const near = DRAWN.reduce((a, b) => (Math.abs(b - n.key) < Math.abs(a - n.key) ? b : a));
    const src = this.ctx.createBufferSource();
    src.buffer = this.strings!.get(near)!;
    src.playbackRate.value = 2 ** ((n.key - near) / 12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(n.vel * n.vel * 1.6, at);
    const off = at + Math.max(0.3, n.len * BEAT_S);
    g.gain.setTargetAtTime(0, off, 0.12);
    src.connect(g).connect(this.out);
    src.start(at);
    src.stop(off + 0.7);
    this.live.add(src);
    src.onended = () => {
      this.live.delete(src);
      src.disconnect();
      g.disconnect();
    };
  }

  dispose(): void {
    for (const s of this.live) s.stop();
    this.out.disconnect();
  }
}
