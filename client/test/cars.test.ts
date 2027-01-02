// The elevators' cars (client/src/world/city/cars.ts): called, they come, ring and open; they stay open
// for whoever is at the doors, shut behind others who got in and go with them; and on their own they
// stand where everybody's screen has them.

import { describe, expect, it } from 'vitest';
import { Cars, lineUp, PASSABLE, rolled, tripSecs, type Sensed } from '../src/world/city/cars.ts';
import { calledLevel } from '../src/world/city/landing.ts';
import { FLOORS } from '../../shared/src/lifts.ts';

const none: Sensed = { near: false, you: false, others: 0 };

function rig(n = 1, start = 1_900_000_000_000) {
  const heard: string[] = [];
  let now = start;
  const cars = new Cars('casino', n, () => now, {
    bell: (i, down) => heard.push(`bell ${i}${down ? ' down' : ''}`),
    doors: (i, opening) => heard.push(`${opening ? 'open' : 'shut'} ${i}`),
    pressed: (i) => heard.push(`press ${i}`),
  });
  const run = (secs: number, s: Sensed | Sensed[] = none, held = -1, each?: () => void) => {
    for (let t = 0; t < secs; t += 1 / 60) {
      now += 1000 / 60;
      cars.update(1 / 60, Array.isArray(s) ? s : cars.cars.map(() => s), held);
      each?.();
    }
  };
  return { cars, heard, run, skip: (ms: number) => (now += ms), c: cars.cars[0]! };
}
/** A car put at a level, doors shut, and left alone. */
const putAt = (r: ReturnType<typeof rig>, level: number) => {
  r.run(0.1);
  Object.assign(r.c, { level, trip: null, dir: 0, open: 0, want: 0, called: 0, dwell: 0, idle: -1000 });
  r.heard.length = 0;
};

describe('a car that is called', () => {
  it('counts down to the floor, rings, and then opens', () => {
    const r = rig();
    putAt(r, 24);
    r.cars.call(0);
    r.cars.call(0); // (pressing again changes nothing)
    expect(r.heard).toEqual(['press 0']);
    expect(r.c.coming).toBe(true);
    const seen: number[] = [];
    r.run(tripSecs(22, true) - 0.05, none, -1, () => {
      seen.push(r.c.level);
      expect(r.c.dir).toBe(-1);
      expect(r.c.open).toBe(0);
    });
    expect(seen).toEqual([...seen].sort((a, b) => b - a));
    r.run(0.2);
    expect([r.c.level, r.c.coming, r.c.dir]).toEqual([2, false, 0]);
    expect(r.heard).toEqual(['press 0', 'bell 0 down']);
    expect(r.c.open).toBe(0);
    r.run(1.4);
    expect(r.heard).toEqual(['press 0', 'bell 0 down', 'open 0']);
    expect(r.c.open).toBe(1);
  });

  it('never keeps anyone waiting long', () => {
    for (const a of FLOORS) for (const b of FLOORS) if (a !== b) expect(tripSecs(a.level - b.level, true)).toBeLessThanOrEqual(3.2);
  });

  it('comes for somebody who walks up, stays while they stand there, and shuts after', () => {
    const r = rig();
    putAt(r, -1);
    r.run(5, { near: true, you: false, others: 0 });
    expect(r.c.open).toBe(1);
    r.run(20, { near: true, you: false, others: 0 });
    expect(r.c.open).toBe(1);
    r.run(4 + 1.6 + 1.4);
    expect(r.c.open).toBe(0);
    expect(r.heard).toEqual(['press 0', 'bell 0', 'open 0', 'shut 0']);
  });

  it('opens at once when it is here already', () => {
    const r = rig();
    putAt(r, 2);
    r.cars.call(0);
    r.run(0.6);
    expect(r.c.open).toBeGreaterThan(PASSABLE);
    expect(r.heard).toEqual(['bell 0', 'open 0']);
  });
});

describe('a car with somebody in it', () => {
  it('stays open for you until a ride holds it shut', () => {
    const r = rig();
    putAt(r, 2);
    r.run(30, { near: false, you: true, others: 0 });
    expect(r.c.open).toBe(1);
    r.run(2, { near: false, you: true, others: 0 }, 0);
    expect(r.c.open).toBe(0);
  });

  it('shuts behind others and goes with them', () => {
    const r = rig();
    putAt(r, 2);
    r.run(2, { near: true, you: false, others: 0 });
    r.run(1, { near: false, you: false, others: 1 });
    expect(r.c.open).toBe(1);
    r.run(6, { near: false, you: false, others: 1 });
    expect(r.c.open).toBe(0);
    expect(r.cars.isHere(0)).toBe(true);
    // they ride off: the car goes too
    r.run(0.5);
    expect(r.c.trip).not.toBeNull();
    expect(r.c.trip!.to).not.toBe(2);
  });

  it('opens when others come up in it', () => {
    const r = rig();
    putAt(r, 31);
    r.run(0.1, { near: false, you: false, others: 1 });
    expect([r.c.level, r.heard[0]]).toEqual([2, 'bell 0']);
    r.run(1.5, { near: false, you: false, others: 1 });
    expect(r.c.open).toBe(1);
  });
});

describe('a car nobody here wants', () => {
  it('goes up and down for others, and is where every screen has it', () => {
    const a = rig(3);
    const b = rig(3);
    // one of them was away from the floor for a while
    a.run(240);
    b.skip(200_000);
    b.run(40);
    for (let i = 0; i < 3; i++) expect(a.cars.elsewhere(i)).toBe(b.cars.elsewhere(i));
    const stands = a.cars.cars.map((c) => c.trip?.to ?? c.level);
    expect(b.cars.cars.map((c) => c.trip?.to ?? c.level)).toEqual(stands);
    for (const c of a.cars.cars) expect(c.open).toBe(0);
    expect(a.heard).toEqual([]);
    // over an hour it's at every floor, here the most
    const floors = new Map<number, number>();
    for (let t = 0; t < 3_600_000; t += 21_000) {
      const at = a.cars.elsewhere(0, 1_900_000_000_000 + t);
      floors.set(at, (floors.get(at) ?? 0) + 1);
    }
    expect(floors.size).toBe(FLOORS.length);
    expect([...floors.entries()].sort((x, y) => y[1] - x[1])[0]![0]).toBe(2);
  });
});

describe('the display', () => {
  it('calls the floors by their letters and the rest by number, and rests on each on the way', () => {
    expect([-1, 0, 1, 2, 5, 6, 12, 24, 30, 31, 38].map(calledLevel)).toEqual(['B', 'G', '1', 'C', '5', 'L', 'M', 'P', '30', 'A', 'R']);
    for (const [at, shows] of [[2, 2], [2.1, 2], [2.9, 3], [-1, -1], [-0.95, -1], [37.99, 38]] as const) expect(rolled(at)).toBeCloseTo(shows, 5);
    expect(rolled(4.5)).toBeCloseTo(4.5, 5);
  });
});

describe('walking at the doors', () => {
  const dt = 1 / 60;
  /** Where somebody `off` to the side ends up after a second of pushing at shut doors, drifting `drift` m/s along them. */
  const pushed = (off: number, drift: number) => {
    for (let t = 0; t < 1; t += dt) off += drift * dt + lineUp(0.25, off, -2.2, drift, dt);
    return off;
  };

  it('brings a walker who is a little to one side over to the middle, and keeps them there', () => {
    for (const off of [-0.9, -0.45, 0.45, 0.9]) expect(Math.abs(pushed(off, 0)), `${off}`).toBeLessThanOrEqual(0.21);
    expect(Math.abs(pushed(0.1, 0.4))).toBeLessThan(0.25);
  });

  it('leaves alone whoever is in the middle, walks past, stands still or is further off', () => {
    expect(lineUp(0.5, 0.15, -2, 0, dt)).toBe(0);
    expect(lineUp(0.5, 0.6, -0.5, 2, dt)).toBe(0);
    expect(lineUp(0.5, 0.6, 0, 0, dt)).toBe(0);
    expect(lineUp(0.5, 0.6, 2, 0, dt)).toBe(0); // walking away
    expect(lineUp(0.5, 1.4, -2, 0, dt)).toBe(0);
    expect(lineUp(3, 0.6, -2, 0, dt)).toBe(0);
  });

  it('helps people out of the car as well', () => {
    expect(lineUp(-0.6, 0.5, 2, 0, dt)).toBeLessThan(0);
    expect(lineUp(-0.6, -0.5, 2, 0, dt)).toBeGreaterThan(0);
    expect(lineUp(-0.6, 0.5, -2, 0, dt)).toBe(0); // further in
  });
});
