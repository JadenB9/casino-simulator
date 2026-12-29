import { describe, expect, it } from 'vitest';
import { countLoss, leaveSpot, LOST_MAX, LOST_MS, takeSpot } from '../src/app/picture.ts';

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

describe('the picture coming back', () => {
  it('hands the spot over once', () => {
    const s = store();
    const spot = { x: 3.25, z: -8, yaw: 1.5, table: { station: 'bj-1', choice: { kind: 'solo' as const } } };
    leaveSpot(spot, 1000, s);
    expect(takeSpot(5000, s)).toEqual(spot);
    expect(takeSpot(5000, s)).toBeNull();
  });
  it('forgets a spot that is old, broken or from the future', () => {
    const s = store();
    leaveSpot({ x: 0, z: 0, yaw: 0 }, 1000, s);
    expect(takeSpot(1000 + 11 * 60_000, s)).toBeNull();
    leaveSpot({ x: 0, z: 0, yaw: 0 }, 9000, s);
    expect(takeSpot(1000, s)).toBeNull();
    s.setItem('casino.back', '{"x":1');
    expect(takeSpot(1000, s)).toBeNull();
    s.setItem('casino.back', '{"x":null,"z":1,"yaw":0,"at":900}');
    expect(takeSpot(1000, s)).toBeNull();
    expect(takeSpot(1000, null)).toBeNull();
  });
  it('stops reloading when it keeps happening, and starts over after a while', () => {
    const s = store();
    for (let i = 0; i < LOST_MAX; i++) expect(countLoss(i * 1000, s)).toBe(true);
    expect(countLoss(LOST_MAX * 1000, s)).toBe(false);
    expect(countLoss(LOST_MAX * 1000 + LOST_MS + 1, s)).toBe(true);
  });
  it('never reloads by itself where it cannot count', () => {
    expect(countLoss(1000, null)).toBe(false);
    expect(countLoss(1000, { ...store(), setItem: () => { throw new Error('full'); } })).toBe(false);
  });
});
