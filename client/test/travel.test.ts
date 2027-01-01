import { describe, expect, it } from 'vitest';
import { FAST, STOREY, Travel } from '../src/world/city/travel.ts';
import { FLOORS } from '../../shared/src/lifts.ts';

// An elevator's movement: it sets off and stops gently, level with a floor, whenever the other
// floor is ready, and its display counts there without going back or arriving early.

function ride(from: number, to: number, readyAt: number, fps = 60) {
  const t = new Travel(from, to);
  const seen: { t: number; pos: number; v: number; level: number; done: number }[] = [];
  let at = 0;
  for (; !t.there && at < 30; at += 1 / fps) {
    t.update(1 / fps, at >= readyAt);
    seen.push({ t: at, pos: t.pos, v: t.v, level: t.level, done: t.done });
  }
  return { t, seen, secs: at };
}

describe('the elevator’s travel', () => {
  it('goes between any two floors and stops level, in a few seconds', () => {
    for (const a of FLOORS)
      for (const b of FLOORS) {
        if (a === b) continue;
        const { t, seen, secs } = ride(a.level, b.level, 0);
        expect(t.there).toBe(true);
        expect(t.level).toBe(b.level);
        expect(t.dir).toBe(b.level > a.level ? 1 : -1);
        expect(Math.abs(t.pos / STOREY - Math.round(t.pos / STOREY))).toBeLessThan(1e-9);
        expect(secs).toBeGreaterThan(1.3);
        expect(secs).toBeLessThan(3.6);
        for (let i = 1; i < seen.length; i++) {
          const [p, q] = [seen[i - 1]!, seen[i]!];
          expect(q.pos).toBeGreaterThanOrEqual(p.pos);
          expect(q.v).toBeLessThanOrEqual(FAST + 1e-9);
          // no jolt: the pace never changes by more than a hundredth of a second's worth at once
          expect(Math.abs(q.v - p.v)).toBeLessThan(FAST / 15);
          expect((q.level - p.level) * t.dir).toBeGreaterThanOrEqual(0);
          expect(q.done).toBeGreaterThanOrEqual(p.done - 1e-9);
        }
      }
  });

  it('keeps going until the floor is ready, and then still stops level', () => {
    for (const late of [1.1, 2.37, 4, 7.77])
      for (const fps of [24, 60, 144]) {
        const { t, seen, secs } = ride(2, 24, late, fps);
        expect(secs).toBeGreaterThan(late);
        expect(secs).toBeLessThan(late + 3.3);
        expect(Math.abs(t.pos / STOREY - Math.round(t.pos / STOREY))).toBeLessThan(1e-9);
        // (not there before it's there)
        expect(seen.filter((s) => s.t < late).every((s) => s.level < 24)).toBe(true);
      }
  });

  it('passes fewer than three storeys a second', () => {
    expect(FAST / STOREY).toBeLessThan(3);
  });
});
