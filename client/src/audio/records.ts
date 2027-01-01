// 2.2: the records in an apartment's jukebox, made up bar by bar like the bar's piano (piano.ts):
// every bar is worked out from its number, and the bars count from when the needle went down on the
// shared clock, so everybody in the apartment hears the same one. Drums from the dances' (beat.ts),
// a bass, chords and a tune over them.

import { Piano } from './piano.ts';
import type { Sfx } from './sfx.ts';
import { clap, hat, kick, setPosition, snare, tone, whiteNoise, type Hit } from './beat.ts';

/** Sixteenths: 'x' plays, '.' rests. */
interface Style {
  bpm: number;
  kick: string;
  snare?: string;
  clap?: string;
  hat: string;
  /** The bass: a digit is a note of the chord (1 its root, 5 its fifth, 8 the octave). */
  bass: string;
  /** Four bars of chords: a root (MIDI) and the steps over it. */
  chords: readonly (readonly [number, ...number[]])[];
  /** When the chord is struck, and the colour of it. */
  stab: string;
  pad: OscillatorType;
  lead: OscillatorType;
  /** The tune's notes, and how busy it is (0-1). */
  scale: readonly number[];
  busy: number;
  /** How late an off-beat falls (of a sixteenth). */
  swing?: number;
}

const STYLES: Record<number, Style> = {
  // Neon Groove: a disco four on the floor in A minor
  2: {
    bpm: 116, kick: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...xx', bass: '1.8.1.8.1.8.5.8.',
    chords: [[45, 3, 7, 10], [41, 4, 7, 11], [48, 4, 7, 11], [43, 4, 7, 10]], stab: '..x..x....x..x..', pad: 'sawtooth', lead: 'square', scale: [69, 72, 74, 76, 79, 81], busy: 0.42,
  },
  // High Roller: a swaggering funk in E
  3: {
    bpm: 98, kick: 'x..x....x.x.....', snare: '....x..x....x..x', hat: 'x.x.x.x.x.x.x.x.', bass: '1..1..5.1.8.5.1.',
    chords: [[40, 3, 7, 10, 14], [40, 3, 7, 10, 14], [45, 4, 7, 10], [47, 4, 7, 10]], stab: '...x......x.....', pad: 'square', lead: 'triangle', scale: [64, 67, 69, 70, 71, 74, 76], busy: 0.5, swing: 0.28,
  },
  // Poolside: slow and sunny in D
  4: {
    bpm: 84, kick: 'x.......x..x....', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', bass: '1.....5...8...5.',
    chords: [[50, 4, 7, 11, 14], [47, 3, 7, 10, 14], [43, 4, 7, 11, 14], [45, 4, 7, 10, 14]], stab: 'x.....x...x.....', pad: 'triangle', lead: 'sine', scale: [74, 76, 78, 81, 83, 86], busy: 0.34, swing: 0.16,
  },
};

const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);
function hash(n: number): number {
  let x = (n | 0) * 374761393 + 668265263;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/** A sixteenth's time into its bar (s). */
const when = (s: Style, i: number) => (i + (i % 2 ? (s.swing ?? 0) : 0)) * (60 / s.bpm / 4);
export const barSecs = (record: number): number => (STYLES[record] ? (60 / STYLES[record]!.bpm) * 4 : 0);

/** The tune of bar `n` of a record: when (s), which key, how long. */
export function tuneOf(record: number, n: number): { at: number; key: number; len: number }[] {
  const s = STYLES[record];
  // (two bars of it, two of room: the first eight are the band alone)
  if (!s || n < 4 || n % 4 > 1) return [];
  const out: { at: number; key: number; len: number }[] = [];
  const phrase = (n >> 2) % 4;
  let k = Math.floor(hash(phrase * 7 + record) * s.scale.length);
  for (let i = 0; i < 16; i += 2) {
    if (hash(phrase * 97 + (n % 4) * 31 + i * 5 + record * 1009) > s.busy) continue;
    k = Math.max(0, Math.min(s.scale.length - 1, k + Math.round((hash(phrase * 13 + i * 3 + n) - 0.5) * 3.4)));
    out.push({ at: when(s, i), key: s.scale[k]!, len: 0.3 });
  }
  return out;
}

export class Jukebox {
  private readonly out: GainNode;
  private readonly pan: PannerNode;
  private readonly soft: BiquadFilterNode;
  private readonly noise: AudioBuffer;
  private piano: Piano | null = null;
  private record = 0;
  private from = 0;
  private bar = -1;
  private readonly live = new Set<Hit>();

  constructor(
    private readonly ctx: AudioContext,
    to: AudioNode,
    at: { x: number; z: number },
    /** The shared clock, in seconds. */
    private readonly now: () => number,
  ) {
    this.pan = ctx.createPanner();
    this.pan.panningModel = 'equalpower';
    this.pan.distanceModel = 'inverse';
    this.pan.refDistance = 3;
    this.pan.rolloffFactor = 0.9;
    this.move(at);
    this.out = ctx.createGain();
    this.out.gain.value = 0.3;
    this.soft = ctx.createBiquadFilter();
    this.soft.type = 'lowpass';
    this.soft.frequency.value = 2600;
    this.soft.connect(this.out);
    this.out.connect(this.pan).connect(to);
    this.noise = whiteNoise(ctx, 0.5);
  }

  move(at: { x: number; z: number }): void {
    setPosition(this.pan, at.x, 1, at.z);
  }

  /** Put a record on, as of `from` (s on the shared clock); 0 takes it off. */
  put(record: number, from: number): void {
    if (record === this.record && from === this.from) return;
    this.hush();
    this.record = record;
    this.from = from;
    this.bar = -1;
  }

  update(): void {
    if (!this.record || this.ctx.state !== 'running') return;
    // (Late Tune is the bar's pianist, recorded)
    if (this.record === 1) {
      this.piano ??= new Piano(this.ctx, this.pan, () => this.now() - this.from);
      this.piano.update();
      return;
    }
    const secs = barSecs(this.record);
    const t = this.now() - this.from + 0.3;
    const bar = Math.floor(t / secs);
    if (bar === this.bar || bar < 0) return;
    const joined = bar !== this.bar + 1;
    const late = t - bar * secs - 0.3;
    this.bar = bar;
    // (come in halfway through a bar: the next one's the first you hear)
    if (joined && late > 0) return;
    this.play(STYLES[this.record]!, bar, this.ctx.currentTime + Math.max(0.01, -late));
  }

  private play(s: Style, n: number, t0: number): void {
    const { ctx, out, noise } = this;
    const hits: Hit[] = [];
    const [root, ...steps] = s.chords[n % 4]!;
    // (the first bars let it in: the hats, then the drums, then the lot)
    const drums = n > 0;
    for (let i = 0; i < 16; i++) {
      const t = t0 + when(s, i);
      if (drums && s.kick[i] === 'x') hits.push(kick(ctx, out, t));
      if (drums && s.snare?.[i] === 'x') hits.push(snare(ctx, noise, out, t));
      if (drums && s.clap?.[i] === 'x') hits.push(clap(ctx, noise, out, t));
      if (s.hat[i] === 'x') hits.push(hat(ctx, noise, out, t));
      const b = s.bass[i]!;
      if (b !== '.') hits.push(tone(ctx, this.soft, t, hz(root - (root > 46 ? 12 : 0) + (b === '8' ? 12 : b === '5' ? 7 : 0)), 'triangle', 0.24, 0.75));
      if (n > 1 && s.stab[i] === 'x') for (const k of steps) hits.push(tone(ctx, this.soft, t, hz(root + k + (root < 46 ? 12 : 0)), s.pad, s.pad === 'triangle' ? 0.9 : 0.2, s.pad === 'triangle' ? 0.13 : 0.07));
    }
    for (const m of tuneOf(this.record, n)) hits.push(tone(ctx, this.soft, t0 + m.at, hz(m.key), s.lead, m.len, s.lead === 'square' ? 0.09 : 0.24));
    for (const h of hits) {
      this.live.add(h);
      h.src.onended = () => {
        this.live.delete(h);
        for (const x of h.nodes) x.disconnect();
      };
    }
  }

  private hush(): void {
    for (const h of this.live) {
      try {
        h.src.stop();
      } catch {
        /* already over */
      }
    }
    this.piano?.dispose();
    this.piano = null;
  }

  dispose(): void {
    this.hush();
    this.out.disconnect();
    this.pan.disconnect();
  }
}

/** The jukebox's sound, or null where there is none (a page with no sound). */
export function jukeboxAt(sfx: Sfx | undefined, at: { x: number; z: number }, now: () => number): Jukebox | null {
  return sfx ? new Jukebox(sfx.audio, sfx.music, at, now) : null;
}
