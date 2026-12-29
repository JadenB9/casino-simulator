// The valet's cars on their way in and out, swept along the whole of it with their real footprints:
// against everything solid on the ground floor as the game builds it (the cars parked in the lots,
// the posts, bollards, poles, planters and walls), the street's traffic, and each other.

import { beforeAll, describe, expect, it } from 'vitest';
import { CARS } from '../../shared/src/items.ts';
import { ARRIVE_MS, CURB, CURB_MS, VALET_STAND, callCar, sendBack, type CarCall } from '../../shared/src/valet.ts';
import { DRIVE_S, callKey, calledCar, driveIn, driveOut, timetable, type Drive, type Times } from '../src/world/cars/drives.ts';
import { CAR_SIZES } from '../src/world/cars/sizes.ts';
import { boxesTouch, touches, type RoadCar } from '../src/world/city/parking.ts';
import { GROUND } from '../src/world/city/plan.ts';
import { carsFromDisk } from './cars-disk.ts';
import { groundWorld, type Ground } from './ground-world.ts';

let ground: Ground;
beforeAll(async () => {
  await carsFromDisk(false);
  ground = await groundWorld();
});

const body = (car: string, p: { x: number; z: number; yaw: number }): RoadCar => {
  const s = CAR_SIZES[car]!;
  return { x: p.x, z: p.z, yaw: p.yaw, v: 0, hl: s.length / 2, hw: s.width / 2 };
};
const drives = (): [string, Drive][] => CURB.flatMap((_, i) => [[`in to ${i}`, driveIn(i)], [`out of ${i}`, driveOut(i)]] as [string, Drive][]);

describe("the valet's cars", () => {
  it('end where they should: at the curb nose to -z, and out of sight in the lot', () => {
    CURB.forEach((c, i) => {
      const end = driveIn(i).at(DRIVE_S);
      expect(end.x).toBeCloseTo(c.x);
      expect(end.z).toBeCloseTo(c.z);
      expect(end.yaw).toBeCloseTo(Math.PI);
      const away = driveOut(i);
      expect(away.at(0)).toMatchObject({ x: c.x, z: c.z });
      expect(away.at(0).yaw).toBeCloseTo(Math.PI);
      // one starts and the other ends behind the building, seen from the space and from the stand
      const B = GROUND.building;
      const seen = (from: { x: number; z: number }, p: { x: number; z: number }) => from.x + ((p.x - from.x) * (Math.sign(p.z) * B.z1 - from.z)) / (p.z - from.z);
      expect(seen(c, driveIn(i).at(0)), `space ${i}`).toBeLessThan(B.x1);
      expect(seen(VALET_STAND, away.at(away.secs)), `space ${i}`).toBeLessThan(B.x1);
    });
    expect(DRIVE_S * 1000).toBeLessThan(ARRIVE_MS);
  });

  it('drive smoothly: no jump, no sudden turn, no harder than a valet would', () => {
    for (const [name, d] of drives()) {
      const dt = 1 / 60;
      let last = d.at(0);
      let v: number | null = null;
      for (let t = dt; t < d.secs; t += dt) {
        const p = d.at(t);
        const step = Math.hypot(p.x - last.x, p.z - last.z);
        expect(step, name).toBeLessThan(14 * dt);
        expect(p.d - last.d, name).toBeGreaterThanOrEqual(0);
        expect(Math.abs(p.yaw - last.yaw), name).toBeLessThan(1.6 * dt);
        // it goes where it points
        if (step > 0.01) expect(Math.cos(Math.atan2(p.x - last.x, p.z - last.z) - p.yaw), name).toBeGreaterThan(0.995);
        if (v !== null) expect(Math.abs(step / dt - v) / dt, name).toBeLessThan(6);
        v = step / dt;
        last = p;
      }
    }
  });

  it('touch nothing that stands on the ground floor, whatever the car', () => {
    const { col } = ground;
    for (const [name, d] of drives())
      for (const car of Object.keys(CAR_SIZES)) {
        const tall = CAR_SIZES[car]!.height;
        const boxes = col.boxes.filter((b) => b.walk && b.bottom < tall).map((b) => ({ b, car: { x: b.cx, z: b.cz, yaw: b.yaw, v: 0, hl: b.hz, hw: b.hx } }));
        const posts = col.posts.filter((p) => p.walk);
        for (let t = 0; t <= d.secs; t += 0.05) {
          const at = body(car, d.at(t));
          for (const { b, car: o } of boxes) if (Math.hypot(b.cx - at.x, b.cz - at.z) < Math.hypot(b.hx, b.hz) + 4) expect(boxesTouch(at, o), `${car} ${name} at ${t.toFixed(2)} s hits the box at ${b.cx}, ${b.cz}`).toBe(false);
          for (const p of posts) if (Math.hypot(p.cx - at.x, p.cz - at.z) < 5) expect(touches(at, p.cx, p.cz, p.r), `${car} ${name} at ${t.toFixed(2)} s hits the post at ${p.cx}, ${p.cz}`).toBe(false);
        }
      }
  });

  it('keep off the street, whatever the traffic is doing', () => {
    const { traffic } = ground;
    for (let i = 0; i < 1200; i++) {
      traffic.update(0.1, []);
      const t = (i * 0.1) % 10;
      for (const [name, d] of drives()) for (const c of traffic.cars()) for (const car of ['aurelian-stretch', 'kodiak-monster']) expect(boxesTouch(body(car, d.at(t)), c), name).toBe(false);
    }
  });

  it('never meet each other: called, swapped and sent back at any moment', () => {
    // the floor's own bookkeeping (shared/src/valet.ts), three people with every kind of car
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const big = ['aurelian-stretch', 'kodiak-monster', 'aerion-concept', 'nocturne-v16'];
    let waited = 0;
    let longest = 0;
    for (let night = 0; night < 120; night++) {
      let list: CarCall[] = [];
      const calls = new Map<string, CarCall>();
      let times = new Map<string, Times>();
      let next = 0;
      const step = 100;
      for (let now = 0; now < 100_000; now += step) {
        if (now >= next && now < 60_000) {
          next = now + 500 + rnd() * 9000;
          const id = 1 + Math.floor(rnd() * 3);
          if (rnd() < 0.35) {
            const back = sendBack(list, id, now);
            if (back) {
              list = back.list;
              calls.set(callKey(back.call), back.call);
            }
          } else {
            const car = rnd() < 0.7 ? big[Math.floor(rnd() * big.length)]! : CARS[Math.floor(rnd() * CARS.length)]!.id;
            const got = callCar(list, { id, name: `p${id}` }, car, now);
            if ('call' in got) {
              // (your other car goes back as the new one is called)
              for (const [k, c] of calls) if (c.id === id && c.until > now && k !== callKey(got.call)) calls.set(k, { ...c, until: now });
              list = got.list;
              calls.set(callKey(got.call), got.call);
            }
          }
          times = timetable([...calls.values()], now, times);
        }
        const out = [...calls.values()].map((c) => ({ c, p: calledCar(c.slot, now, times.get(callKey(c)) ?? { off: Infinity, away: Infinity }) })).filter((o) => o.p);
        for (let i = 0; i < out.length; i++)
          for (let j = i + 1; j < out.length; j++) {
            const [a, b] = [out[i]!, out[j]!];
            expect(boxesTouch(body(a.c.car, a.p!), body(b.c.car, b.p!)), `night ${night}, ${now} ms: ${a.c.car} (${a.p!.x.toFixed(1)}, ${a.p!.z.toFixed(1)}, space ${a.c.slot}${`, ${a.p!.doing}`}) and ${b.c.car} (${b.p!.x.toFixed(1)}, ${b.p!.z.toFixed(1)}, space ${b.c.slot}${`, ${b.p!.doing}`})`).toBe(false);
          }
      }
      for (const [k, c] of calls) {
        const t = times.get(k)!;
        if (t.off === Infinity) continue;
        const w = Math.max(t.off - c.at, t.away < Infinity ? t.away - Math.max(c.until, t.off + DRIVE_S * 1000) : 0);
        if (w > 500) waited++;
        longest = Math.max(longest, w);
      }
    }
    // it does come up, and nobody waits long for it
    expect(waited).toBeGreaterThan(0);
    expect(longest).toBeLessThan(12_000);
  });

  it('keep the time a car set off at, whatever is heard after', () => {
    const a: CarCall = { id: 1, name: 'a', car: 'stallard-440', slot: 0, at: 0, until: 20_000 };
    const first = timetable([a], 0);
    expect(first.get(callKey(a))).toMatchObject({ off: 0, away: 20_000 });
    const b: CarCall = { id: 2, name: 'b', car: 'aurelian-stretch', slot: 1, at: 16_000, until: 16_000 + CURB_MS };
    // heard in time: it lets the other one by
    const held = timetable([a, b], 16_000, first);
    expect(held.get(callKey(a))!.off).toBe(0);
    expect(held.get(callKey(a))!.away).toBeGreaterThan(20_000);
    // gone already: it stays gone
    expect(timetable([a, b], 21_000, first).get(callKey(a))).toMatchObject({ off: 0, away: 20_000 });
  });

  it('called off before it set off never comes; called off on its way, it comes in and goes again', () => {
    const a: CarCall = { id: 1, name: 'a', car: 'stallard-440', slot: 0, at: 4000, until: 3000 };
    expect(timetable([a], 3000).get(callKey(a))!.off).toBe(Infinity);
    const b = { ...a, at: 0, until: 2000 };
    const t = timetable([b], 2000, new Map([[callKey(b), { off: 0, away: 120_000 }]])).get(callKey(b))!;
    expect(t.off).toBe(0);
    expect(t.away).toBeGreaterThan(DRIVE_S * 1000);
    expect(t.away).toBeLessThan(DRIVE_S * 1000 + 1000);
  });
});
