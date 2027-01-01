// 2.2: the seats of an apartment (client/src/world/home/seats.ts) and the jukebox's records.

import { describe, expect, it, vi } from 'vitest';
import { HOME_ITEMS, type HomeSlot } from '../../shared/src/estate.ts';
import { RECORDS } from '../../shared/src/play/home.ts';

vi.hoisted(() => Object.assign(globalThis, { __API_ORIGIN__: '' }));

const { seatsOf } = await import('../src/world/home/seats.ts');
const { APT, SLOTS, TERRACE } = await import('../src/world/home/plan.ts');
const { barSecs, tuneOf } = await import('../src/audio/records.ts');

/** An apartment with the last (or the first) style of everything in its own place. */
const stands = (pick: (styles: string[]) => string) => {
  const by = new Map<HomeSlot, string[]>();
  for (const h of HOME_ITEMS) by.set(h.slot, [...(by.get(h.slot) ?? []), h.style]);
  return new Map([...by].map(([slot, styles]) => [slot, { style: pick(styles), at: SLOTS[slot] }]));
};

describe('the seats of an apartment', () => {
  it.each([1, 2, 3])('are names the floor takes, one of each, inside the walls (step %i)', (tier) => {
    for (const pick of [(s: string[]) => s[0]!, (s: string[]) => s.at(-1)!]) {
      const seats = seatsOf(123456, stands(pick), tier);
      expect(seats.length).toBeGreaterThan(8);
      for (const s of seats) expect(s.id).toMatch(/^[a-z0-9][a-z0-9._:-]{0,39}$/);
      expect(new Set(seats.map((s) => s.id)).size).toBe(seats.length);
      for (const s of seats) {
        const inside = s.x > APT.x0 && s.x < APT.x1 && s.z > APT.z0 && s.z < APT.z1;
        const out = s.x > TERRACE.x0 && s.x < TERRACE.x1 && s.z > TERRACE.z0 && s.z < TERRACE.z1;
        expect(inside || (tier === 3 && out), `${s.id} at ${s.x}, ${s.z}`).toBe(true);
      }
      // nobody shares a seat with somebody else
      for (const [i, a] of seats.entries()) for (const b of seats.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} and ${b.id}`).toBeGreaterThan(0.38);
    }
  });

  it('go with a piece that is moved and turned', () => {
    const at = (x: number, z: number, yaw: number) => seatsOf(7, new Map([['sofa', { style: 'linen', at: { ...SLOTS.sofa, x, z, yaw } }]] as const), 1);
    const [still, moved] = [at(-140, 70, 0), at(-145, 75, Math.PI / 2)];
    expect(moved.length).toBe(still.length);
    still.forEach((s, i) => {
      expect(moved[i]!.x).toBeCloseTo(-145 + (s.z - 70), 5);
      expect(moved[i]!.z).toBeCloseTo(75 - (s.x + 140), 5);
      expect(moved[i]!.yaw - s.yaw).toBeCloseTo(Math.PI / 2, 5);
    });
  });
});

describe('the jukebox', () => {
  it('has a tune for every record of its own, the same for everyone', () => {
    for (let r = 2; r < RECORDS.length; r++) {
      const bar = barSecs(r);
      expect(bar).toBeGreaterThan(1);
      let notes = 0;
      for (let n = 0; n < 16; n++) {
        const tune = tuneOf(r, n);
        expect(tune).toEqual(tuneOf(r, n));
        notes += tune.length;
        for (const k of tune) {
          expect(k.at).toBeGreaterThanOrEqual(0);
          expect(k.key).toBeGreaterThan(30);
          expect(k.key).toBeLessThan(100);
        }
      }
      expect(notes, RECORDS[r]).toBeGreaterThan(16);
    }
  });
});
