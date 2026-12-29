// The rocket's motion (games/crash/clock.ts, graph.ts): it moves by an even amount every frame even
// though the server's clock is only ever estimated, and nothing on the graph jumps.

import { describe, it, expect } from 'vitest';
import { FlightClock } from '../src/games/crash/clock.ts';
import { axes, easeMax, steps } from '../src/games/crash/graph.ts';
import { RATE } from '../../shared/src/games/crash/rules.ts';

const DT = 1 / 60;

describe('the flight clock', () => {
  it('runs with the frames and stays with a server clock that jitters', () => {
    const clock = new FlightClock();
    clock.start(40);
    let real = 40;
    let last = clock.now;
    for (let i = 0; i < 3_600; i++) {
      real += DT * 1000;
      // the estimate steps about by up to 20 ms, as messages arrive early and late
      const jitter = i % 7 === 0 ? -20 : i % 11 === 0 ? 12 : 0;
      const t = clock.step(DT, real + jitter);
      const moved = t - last;
      // never more than 8% off the frame's own time, and never backwards
      expect(moved).toBeGreaterThan(DT * 1000 * 0.919);
      expect(moved).toBeLessThan(DT * 1000 * 1.081);
      last = t;
    }
    expect(Math.abs(clock.now - real)).toBeLessThan(12);
  });

  it('closes a steady gap without a jump, and starts over from a big one', () => {
    const clock = new FlightClock();
    clock.start(0);
    let real = 120;
    for (let i = 0; i < 60 * 8; i++) clock.step(DT, (real += DT * 1000));
    expect(Math.abs(clock.now - real)).toBeLessThan(5);
    // the tab slept for ten seconds
    real += 10_000;
    expect(clock.step(DT, real)).toBe(real);
  });

  it('settles on the crash instead of snapping back to it', () => {
    const clock = new FlightClock();
    clock.start(12_060);
    const first = clock.land(DT, 12_000);
    expect(first).toBeLessThan(12_060);
    expect(first).toBeGreaterThan(12_000);
    for (let i = 0; i < 30; i++) clock.land(DT, 12_000);
    expect(clock.now).toBeCloseTo(12_000, 1);
  });
});

/** Where the tip is on a plot 700 × 400, `t` ms in. */
const tip = (t: number): [number, number] => {
  const a = axes(t);
  return [(t / a.x) * 700, ((Math.exp(RATE * t) - 1) / a.y) * 400];
};

describe('the graph', () => {
  it('moves the rocket smoothly: no frame differs from the one before by more than a hair', () => {
    let [x, y] = tip(0);
    let [vx, vy] = [NaN, NaN];
    for (let t = DT * 1000; t < 60_000; t += DT * 1000) {
      const [nx, ny] = tip(t);
      const [ax, ay] = [nx - x, ny - y];
      if (!Number.isNaN(vx)) {
        // the change in speed from one frame to the next, in pixels: far below what an eye can see
        expect(Math.abs(ax - vx)).toBeLessThan(0.02);
        expect(Math.abs(ay - vy)).toBeLessThan(0.02);
      }
      // it never drops, and once it has climbed it stays up there
      expect(ny).toBeGreaterThanOrEqual(y - 1e-9);
      [x, y, vx, vy] = [nx, ny, ax, ay];
    }
    expect(x).toBeGreaterThan(700 * 0.8);
    expect(y).toBeGreaterThan(400 * 0.76);
  });

  it('eases the axes from still to stretching', () => {
    expect(easeMax(8, 2)).toBeCloseTo(8, 2);
    expect(easeMax(8, 80)).toBeCloseTo(80, 2);
    expect(easeMax(8, 8)).toBeCloseTo(8 * 2 ** (1 / 6), 9);
    expect(axes(0).x).toBeCloseTo(8_000, 6);
  });

  it('counts its grid in 1 and 5, each step a multiple of the one before', () => {
    expect(steps(0.09, 4)).toEqual([0.1, 0.5, 1, 5].map((x) => expect.closeTo(x, 9)));
    expect(steps(1, 5)).toEqual([1, 5, 10, 50, 100]);
    expect(steps(3, 3)).toEqual([5, 10, 50]);
  });
});
