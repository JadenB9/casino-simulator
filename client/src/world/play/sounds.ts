// 2.2: the sounds of the things to play, made on the game's audio context as the elevator's are
// (city/sound.ts): a ball's rumble down the boards, pins going over, billiard balls, a putt, water.
// Each takes how loud (0-1), already worked out for how far off it is (`near`).

import type { Sfx } from '../../audio/sfx.ts';

/** How loud something `d` metres off is, of what it is beside you. */
export const near = (d: number, half = 7): number => 1 / (1 + (d / half) ** 2);

export class PlaySounds {
  constructor(private readonly sfx: Sfx | undefined) {}

  private ctx(): AudioContext | null {
    if (!this.sfx || this.sfx.muted) return null;
    const c = this.sfx.audio;
    return c.state === 'running' ? c : null;
  }

  /** A burst of filtered noise: most knocks, splashes and rolls are one. */
  private puff(o: { at?: number; secs: number; f: number; to?: number; q?: number; vol: number; type?: BiquadFilterType; attack?: number }): void {
    const c = this.ctx();
    if (!c || o.vol < 0.002) return;
    const t = c.currentTime + (o.at ?? 0);
    const src = c.createBufferSource();
    src.buffer = white(c);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.setValueAtTime(o.f, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.secs);
    f.Q.value = o.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol, t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.secs);
    src.connect(f).connect(g).connect(this.sfx!.out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + o.secs + 0.05);
  }

  /** A struck note dying away. */
  private tone(o: { at?: number; f: number; to?: number; secs: number; vol: number; type?: OscillatorType }): void {
    const c = this.ctx();
    if (!c || o.vol < 0.002) return;
    const t = c.currentTime + (o.at ?? 0);
    const osc = c.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.secs);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, t + o.secs);
    osc.connect(g).connect(this.sfx!.out);
    osc.start(t);
    osc.stop(t + o.secs + 0.05);
  }

  /** A bowling ball set down on the boards, rolling for `secs`. */
  roll(vol: number, secs: number): void {
    this.tone({ f: 92, to: 52, secs: 0.16, vol: 0.34 * vol });
    this.puff({ secs: 0.07, f: 420, vol: 0.2 * vol });
    const c = this.ctx();
    if (!c || vol < 0.01) return;
    const t = c.currentTime + 0.04;
    const src = c.createBufferSource();
    src.buffer = white(c);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(190, t);
    f.frequency.linearRampToValueAtTime(260, t + secs);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.19 * vol, t + 0.1);
    g.gain.linearRampToValueAtTime(0.13 * vol, t + secs);
    g.gain.linearRampToValueAtTime(0, t + secs + 0.06);
    src.connect(f).connect(g).connect(this.sfx!.out);
    src.start(t);
    src.stop(t + secs + 0.1);
  }

  /** `n` pins knocked over: wood on wood, a clatter that dies away. */
  pins(vol: number, n: number): void {
    const k = Math.min(1, 0.35 + n / 12);
    this.puff({ secs: 0.12, f: 1500, q: 0.8, vol: 0.5 * vol * k });
    this.tone({ f: 620, to: 480, secs: 0.09, vol: 0.18 * vol * k, type: 'triangle' });
    for (let i = 0; i < n * 2 + 2; i++) {
      const at = 0.02 + Math.random() ** 1.6 * 0.75;
      const f = 700 + Math.random() * 900;
      this.tone({ at, f, to: f * 0.8, secs: 0.05 + Math.random() * 0.05, vol: 0.11 * vol * (1 - at), type: 'triangle' });
      this.puff({ at, secs: 0.045, f: f * 2, q: 1.4, vol: 0.13 * vol * (1 - at) });
    }
  }

  /** The ball in the gutter. */
  gutter(vol: number): void {
    this.tone({ f: 130, to: 70, secs: 0.22, vol: 0.22 * vol });
    this.puff({ secs: 0.3, f: 300, vol: 0.14 * vol });
  }

  /** The machine: a bar down, pins set. */
  machine(vol: number): void {
    this.puff({ secs: 0.5, f: 240, q: 2, vol: 0.13 * vol, attack: 0.12 });
    for (const at of [0.95, 1.0, 1.05]) this.tone({ at, f: 300, to: 220, secs: 0.06, vol: 0.05 * vol, type: 'triangle' });
  }

  /** Two billiard balls, a cue on a ball, a cushion, a pocket. */
  click(vol: number): void {
    this.tone({ f: 2350, to: 1900, secs: 0.035, vol: 0.2 * vol, type: 'triangle' });
    this.puff({ secs: 0.025, f: 4200, vol: 0.18 * vol });
  }
  cue(vol: number): void {
    this.tone({ f: 980, to: 700, secs: 0.05, vol: 0.18 * vol, type: 'triangle' });
    this.puff({ secs: 0.03, f: 1800, vol: 0.14 * vol });
  }
  cushion(vol: number): void {
    this.tone({ f: 170, to: 110, secs: 0.07, vol: 0.14 * vol });
  }
  pocket(vol: number): void {
    this.puff({ secs: 0.1, f: 500, vol: 0.2 * vol });
    for (const at of [0.06, 0.15, 0.27]) this.tone({ at, f: 260, to: 180, secs: 0.07, vol: 0.1 * vol, type: 'triangle' });
  }

  /** A putter on a golf ball, a board it bounces off, the cup. */
  putt(vol: number): void {
    this.tone({ f: 1500, to: 1050, secs: 0.045, vol: 0.16 * vol, type: 'triangle' });
    this.puff({ secs: 0.03, f: 2600, vol: 0.1 * vol });
  }
  board(vol: number): void {
    this.tone({ f: 420, to: 300, secs: 0.06, vol: 0.14 * vol, type: 'triangle' });
  }
  cup(vol: number): void {
    for (const [at, f] of [[0, 900], [0.07, 760], [0.13, 840], [0.18, 700]] as const) this.tone({ at, f, secs: 0.06, vol: 0.13 * vol, type: 'triangle' });
  }

  /** Into the water: a little one wading, a big one off the board. */
  splash(vol: number, big = false): void {
    this.puff({ secs: big ? 1.1 : 0.4, f: big ? 900 : 1500, to: big ? 350 : 800, q: 0.5, vol: (big ? 0.5 : 0.16) * vol, attack: 0.02 });
    if (big) this.tone({ f: 120, to: 55, secs: 0.3, vol: 0.3 * vol });
  }

  /** A few notes up (done well), or down. */
  chime(vol: number, up = true): void {
    const notes = up ? [659, 784, 988, 1319] : [494, 440, 370];
    notes.forEach((f, i) => this.tone({ at: i * 0.085, f, secs: 0.5, vol: 0.09 * vol }));
  }
  /** The arcade: a jump, a chip picked up, a knock taken, a prize. */
  jump(vol: number): void {
    this.tone({ f: 260, to: 620, secs: 0.13, vol: 0.06 * vol, type: 'square' });
  }
  coin(vol: number, step = 0): void {
    const f = 880 * 2 ** (Math.min(12, step) / 12);
    this.tone({ f, secs: 0.05, vol: 0.05 * vol, type: 'square' });
    this.tone({ at: 0.05, f: f * 1.5, secs: 0.12, vol: 0.05 * vol, type: 'square' });
  }
  ouch(vol: number): void {
    this.tone({ f: 300, to: 70, secs: 0.3, vol: 0.1 * vol, type: 'sawtooth' });
    this.puff({ secs: 0.16, f: 700, vol: 0.14 * vol });
  }
  /** Pinball: a flipper, a bumper, a target, its bells; the plunger. */
  flipper(vol: number): void {
    this.puff({ secs: 0.035, f: 900, vol: 0.2 * vol });
    this.tone({ f: 150, to: 90, secs: 0.05, vol: 0.2 * vol });
  }
  bumper(vol: number): void {
    this.tone({ f: 200, to: 90, secs: 0.07, vol: 0.24 * vol });
    this.tone({ f: 1180, secs: 0.16, vol: 0.05 * vol, type: 'triangle' });
  }
  target(vol: number): void {
    this.puff({ secs: 0.04, f: 1500, vol: 0.2 * vol });
    this.tone({ f: 1560, secs: 0.2, vol: 0.05 * vol, type: 'triangle' });
  }
  bells(vol: number, n = 5): void {
    for (let i = 0; i < n; i++) this.tone({ at: i * 0.075, f: [1046, 1319, 1568, 2093][i % 4]!, secs: 0.22, vol: 0.07 * vol, type: 'triangle' });
  }
  spring(vol: number): void {
    this.tone({ f: 90, to: 320, secs: 0.16, vol: 0.14 * vol, type: 'triangle' });
    this.puff({ secs: 0.1, f: 600, vol: 0.14 * vol });
  }
  /** Basketball: the ring, the board, through the net, on the ramp. */
  rim(vol: number): void {
    this.tone({ f: 430, secs: 0.22, vol: 0.1 * vol, type: 'triangle' });
    this.tone({ f: 1130, secs: 0.13, vol: 0.04 * vol, type: 'triangle' });
  }
  thud(vol: number): void {
    this.tone({ f: 190, to: 85, secs: 0.1, vol: 0.22 * vol });
    this.puff({ secs: 0.05, f: 400, vol: 0.1 * vol });
  }
  net(vol: number): void {
    this.puff({ secs: 0.24, f: 2600, to: 1500, q: 0.7, vol: 0.13 * vol, attack: 0.03 });
  }
  /** Air hockey: the puck on a mallet or a rail. */
  puck(vol: number): void {
    this.tone({ f: 1500, to: 900, secs: 0.03, vol: 0.18 * vol, type: 'triangle' });
    this.puff({ secs: 0.03, f: 2400, vol: 0.14 * vol });
  }
  tick(vol: number): void {
    this.tone({ f: 1200, secs: 0.03, vol: 0.06 * vol });
  }
  /** The start lights of a race. */
  light(vol: number, go = false): void {
    this.tone({ f: go ? 1046 : 523, secs: go ? 0.7 : 0.22, vol: 0.14 * vol, type: 'square' });
  }
}

const whites = new WeakMap<AudioContext, AudioBuffer>();
function white(c: AudioContext): AudioBuffer {
  let b = whites.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    whites.set(c, b);
  }
  return b;
}
