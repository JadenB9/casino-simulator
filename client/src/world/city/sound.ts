// The elevator's sounds, made on the game's audio context (so the volume and mute apply): the
// two-note chime a car gives as its doors open, the doors' soft rumble, and the ride's hum.

import type { Sfx } from '../../audio/sfx.ts';

export class LiftSounds {
  constructor(private readonly sfx: Sfx | undefined) {}

  /** The arrival chime: two bell notes, a fifth apart, going up (or down for a car going down). */
  chime(down = false): void {
    const ctx = this.ctx();
    if (!ctx) return;
    const notes = down ? [1318.5, 880] : [880, 1318.5];
    notes.forEach((f, i) => this.bell(ctx, f, ctx.currentTime + i * 0.28, 0.12));
  }

  /** A call button under a finger: a small click, and the soft tone that says it's heard. */
  press(): void {
    const ctx = this.ctx();
    if (!ctx) return;
    this.bell(ctx, 1760, ctx.currentTime, 0.025);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t = ctx.currentTime;
    o.type = 'square';
    o.frequency.value = 140;
    g.gain.setValueAtTime(0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    o.connect(g).connect(this.sfx!.out);
    o.start(t);
    o.stop(t + 0.04);
  }

  /** The doors running on their track, quietly. */
  doors(volume = 0.05): void {
    const ctx = this.ctx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const len = 1.0;
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx, len);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 220;
    band.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.15);
    g.gain.setValueAtTime(volume, t + len - 0.3);
    g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(band).connect(g).connect(this.sfx!.out);
    src.start(t);
  }

  /** The ride's hum: `pace` (0-1) every frame as the car goes, and `stop` when it's there. */
  hum(): { pace(k: number): void; stop(): void } | null {
    const ctx = this.ctx();
    if (!ctx) return null;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 52;
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx, 4);
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.value = 0;
    o.connect(g);
    src.connect(low).connect(g);
    g.connect(this.sfx!.out);
    o.start();
    src.start();
    return {
      pace: (k) => {
        const t = ctx.currentTime;
        g.gain.setTargetAtTime(0.07 * k, t, 0.08);
        o.frequency.setTargetAtTime(52 + 24 * k, t, 0.1);
        low.frequency.setTargetAtTime(180 + 260 * k, t, 0.1);
      },
      stop: () => {
        const t = ctx.currentTime;
        g.gain.setTargetAtTime(0, t, 0.08);
        o.stop(t + 0.6);
        src.stop(t + 0.6);
      },
    };
  }

  private ctx(): AudioContext | null {
    if (!this.sfx || this.sfx.muted) return null;
    const ctx = this.sfx.audio;
    return ctx.state === 'running' ? ctx : null;
  }

  private bell(ctx: AudioContext, f: number, at: number, vol: number): void {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 1.6);
    g.connect(this.sfx!.out);
    // a bell: the note, a quieter inharmonic partial, and a touch of the octave
    for (const [k, v] of [
      [1, 1],
      [2.76, 0.18],
      [2, 0.12],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * k;
      const og = ctx.createGain();
      og.gain.value = v;
      o.connect(og).connect(g);
      o.start(at);
      o.stop(at + 1.7);
    }
  }
}

const noises = new WeakMap<AudioContext, AudioBuffer>();

/** A few seconds of soft noise, made once per context and reused. */
function noise(ctx: AudioContext, secs: number): AudioBuffer {
  let b = noises.get(ctx);
  if (!b || b.duration < secs) {
    const n = Math.ceil(ctx.sampleRate * Math.max(secs, 4));
    b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      // brown-ish: each sample a small step from the last
      last = (last + (Math.random() * 2 - 1) * 0.08) * 0.985;
      d[i] = last * 3;
    }
    noises.set(ctx, b);
  }
  return b;
}
