import { describe, it, expect } from 'vitest';
import { Runner, SCREEN } from '../src/world/play/arcade/runner.ts';
import { ARCH, FIELD, Pinball, R } from '../src/world/play/arcade/pinball.ts';

const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('Neon Runner', () => {
  it('can be run: the machine itself gets a long way, and picks up chips', () => {
    const far: number[] = [];
    for (let n = 1; n <= 12; n++) {
      const r = new Runner(rng(n * 77));
      for (let i = 0; i < 60 * 90 && !r.over; i++) {
        r.auto();
        r.step(1 / 60);
        expect(r.y).toBeLessThan(SCREEN.h + 80);
      }
      far.push(r.at);
      expect(r.score).toBeGreaterThan(r.at * 0.1 - 1);
    }
    far.sort((a, b) => a - b);
    expect(far[6]!).toBeGreaterThan(9000);
  });

  it('ends after three falls when nobody touches it', () => {
    const r = new Runner(rng(3));
    let t = 0;
    for (; t < 60 && !r.over; t += 1 / 60) r.step(1 / 60);
    expect(r.over).toBe(true);
    expect(r.lives).toBe(0);
    expect(r.heard.filter((h) => h === 'hit').length).toBe(3);
  });
});

describe('High Roller', () => {
  const play = (seed: number, secs: number) => {
    const p = new Pinball(rng(seed));
    const seen = new Set<string>();
    let t = 0;
    for (; t < secs && !p.over; t += 1 / 60) {
      p.auto();
      p.step(1 / 60);
      for (const e of p.events.splice(0)) seen.add(e.k);
      if (p.x < FIELD.x0 + R - 0.002 || p.x > FIELD.x1 - R + 0.002) throw new Error(`out at the side: ${p.x}, ${p.y}`);
      if (p.y > ARCH.y && ((p.x - ARCH.x) / (ARCH.rx - R + 0.003)) ** 2 + ((p.y - ARCH.y) / (ARCH.ry - R + 0.003)) ** 2 > 1) throw new Error(`out over the top: ${p.x}, ${p.y}`);
    }
    return { p, t, seen };
  };

  it('keeps its ball on the table, and a game ends', () => {
    const all = Array.from({ length: 24 }, (_, i) => play(i * 991 + 5, 600));
    const mean = all.reduce((a, r) => a + r.t, 0) / all.length;
    expect(all.filter((r) => r.p.over).length).toBeGreaterThan(20);
    expect(mean).toBeGreaterThan(35);
    const seen = new Set(all.flatMap((r) => [...r.seen]));
    for (const k of ['launch', 'bumper', 'sling', 'drop', 'bar', 'roll', 'cup', 'drain', 'flip', 'save']) expect(seen, k).toContain(k);
  });

  it('a soft shot comes back to the plunger, a hard one goes round', () => {
    const soft = new Pinball(rng(1));
    soft.pull = 0.1;
    soft.launch();
    for (let i = 0; i < 60 * 4; i++) soft.step(1 / 60);
    expect(soft.ready).toBe(true);
    const hard = new Pinball(rng(1));
    hard.pull = 1;
    hard.launch();
    let left = 0;
    for (let i = 0; i < 60; i++) {
      hard.step(1 / 60);
      left = Math.min(left, hard.x);
    }
    expect(left).toBeLessThan(-0.1);
  });
});
