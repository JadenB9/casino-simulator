// The Speedway's sounds, on the game's audio context as the street's are (drive/sound.ts): an
// electric kart's whine that climbs with its speed (yours, and the nearest other's), slicks that
// squeal when they slide, and the knock of a bumper on a barrier.

import type { Sfx } from '../../../audio/sfx.ts';

interface Whine {
  a: OscillatorNode;
  b: OscillatorNode;
  hum: OscillatorNode;
  band: BiquadFilterNode;
  g: GainNode;
}
interface Hiss {
  src: AudioBufferSourceNode;
  f: BiquadFilterNode;
  g: GainNode;
}

export class KartSounds {
  private readonly whines: (Whine | null)[] = [null, null];
  private hiss: Hiss | null = null;
  private noise: AudioBuffer | null = null;
  private knockAt = 0;

  constructor(private readonly sfx: Sfx | undefined) {}

  private ctx(): AudioContext | null {
    if (!this.sfx || this.sfx.muted) return null;
    const c = this.sfx.audio;
    return c.state === 'running' ? c : null;
  }

  private white(c: AudioContext): AudioBuffer {
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  /** A kart's motor: `k` how fast (0-1), `load` how hard it pulls (0-1), `vol` how near. Null stops it. Voice 0 is yours, 1 the nearest other's. */
  motor(voice: 0 | 1, k: number | null, load = 0, vol = 1): void {
    const c = this.ctx();
    const had = this.whines[voice];
    if (k === null || !c || vol < 0.02) {
      if (!had) return;
      this.whines[voice] = null;
      const t = had.g.context.currentTime;
      had.g.gain.cancelScheduledValues(t);
      had.g.gain.setTargetAtTime(0, t, 0.06);
      for (const o of [had.a, had.b, had.hum]) o.stop(t + 0.4);
      return;
    }
    let w = had;
    if (!w) {
      const a = c.createOscillator();
      const b = c.createOscillator();
      const hum = c.createOscillator();
      a.type = 'sawtooth';
      b.type = 'triangle';
      hum.type = 'triangle';
      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 1.1;
      const low = c.createGain();
      low.gain.value = 0.5;
      const g = c.createGain();
      g.gain.value = 0;
      a.connect(band);
      b.connect(band);
      hum.connect(low).connect(g);
      band.connect(g).connect(this.sfx!.out);
      for (const o of [a, b, hum]) o.start();
      w = this.whines[voice] = { a, b, hum, band, g };
    }
    const t = c.currentTime;
    // (the motor's note, its inverter's an interval over it, and the tyres' hum under both)
    const hz = 150 + k * 640;
    w.a.frequency.setTargetAtTime(hz, t, 0.04);
    w.b.frequency.setTargetAtTime(hz * 2.52, t, 0.04);
    w.hum.frequency.setTargetAtTime(44 + k * 60, t, 0.05);
    w.band.frequency.setTargetAtTime(420 + k * 1500 + load * 300, t, 0.05);
    w.g.gain.setTargetAtTime((0.006 + k * 0.02 + load * 0.014) * vol, t, 0.07);
  }

  /** The slicks sliding: how much (0-1). */
  squeal(k: number): void {
    const c = this.ctx();
    if (!c || k <= 0.01) {
      if (this.hiss) this.hiss.g.gain.setTargetAtTime(0, this.hiss.g.context.currentTime, 0.05);
      return;
    }
    if (!this.hiss) {
      const src = c.createBufferSource();
      src.buffer = this.white(c);
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 7;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.sfx!.out);
      src.start();
      this.hiss = { src, f, g };
    }
    const t = c.currentTime;
    this.hiss.f.frequency.setTargetAtTime(880 + k * 420, t, 0.05);
    this.hiss.g.gain.setTargetAtTime(0.11 * k, t, 0.04);
  }

  /** Into a barrier, or another kart: how hard (0-1). */
  knock(hard: number, vol = 1): void {
    const c = this.ctx();
    const now = performance.now();
    if (!c || hard < 0.05 || now - this.knockAt < 140) return;
    this.knockAt = now;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.16);
    const og = c.createGain();
    og.gain.setValueAtTime((0.08 + 0.3 * hard) * vol, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(og).connect(this.sfx!.out);
    o.start(t);
    o.stop(t + 0.26);
    const src = c.createBufferSource();
    src.buffer = this.white(c);
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1500, t);
    f.frequency.exponentialRampToValueAtTime(260, t + 0.18);
    const g = c.createGain();
    g.gain.setValueAtTime((0.05 + 0.22 * hard) * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(f).connect(g).connect(this.sfx!.out);
    src.start(t, Math.random() * 0.7);
    src.stop(t + 0.22);
  }

  stop(): void {
    this.motor(0, null);
    this.motor(1, null);
    if (this.hiss) {
      const t = this.hiss.g.context.currentTime;
      this.hiss.g.gain.setTargetAtTime(0, t, 0.05);
      this.hiss.src.stop(t + 0.3);
      this.hiss = null;
    }
  }
}
