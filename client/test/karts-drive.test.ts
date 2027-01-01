import { describe, it, expect } from 'vitest';
import { KART, KART_HL, KART_HW, freshKart, inPits, pilot, stepKart, type KartDrive } from '../src/world/floors/karts/drive.ts';
import { HOUSE_DRIVERS, houseAt, quickWay, type HousePose } from '../../shared/src/play/karts-house.ts';
import { freshKarts } from '../../shared/src/play/karts.ts';
import { PITLANE, TRACK, along, bayOf, project, slotPose, trackPlace } from '../../shared/src/play/karts-track.ts';
import { seededRng } from '../../shared/test/helpers/seeded.ts';

const L = TRACK.length;
/** How far the worst corner of a kart is outside both the track and the pit lane. */
function outside(k: KartDrive): number {
  let worst = -9;
  const sin = Math.sin(k.yaw);
  const cos = Math.cos(k.yaw);
  for (const a of [1, -1]) for (const b of [1, -1]) {
    const x = k.x + sin * KART_HL * a + cos * KART_HW * b;
    const z = k.z + cos * KART_HL * a - sin * KART_HW * b;
    const t = Math.abs(trackPlace(x, z).d) - TRACK.half;
    const p = project(PITLANE.line, x, z);
    const q = p.s > 0.05 && p.s < PITLANE.length - 0.05 ? Math.max(p.d - PITLANE.left(p.s), -p.d - PITLANE.right(p.s)) : 9;
    worst = Math.max(worst, Math.min(t, q));
  }
  return worst;
}
const at = (s: number, d = 0, turn = 0): KartDrive => {
  const p = along(TRACK.line, s, d);
  return freshKart(p.x, p.z, p.yaw + turn);
};

describe('driving a kart', () => {
  it('goes as fast as a hire kart does, and stops', () => {
    const k = at(L - 20);
    let top = 0;
    for (let i = 0; i < 60 * 12; i++) {
      // (an endless straight: put back before the corner)
      if (k.s > 14 && k.s < L - 40) Object.assign(k, { ...at(L - 20), v: k.v });
      stepKart(k, { throttle: 1, steer: 0, hand: false }, 1 / 60);
      top = Math.max(top, k.v);
    }
    expect(top * 3.6).toBeGreaterThan(52);
    expect(top * 3.6).toBeLessThan(62);
    for (let i = 0; i < 60 * 3 && k.v > 0.2; i++) stepKart(k, { throttle: -1, steer: 0, hand: false }, 1 / 60);
    expect(k.v).toBeLessThan(0.2);
  });

  it('stays where it is between two frames of the same moment', () => {
    const k = at(20);
    const was = { ...k };
    stepKart(k, { throttle: 1, steer: 1, hand: true }, 0);
    expect(k).toEqual(was);
  });

  it('never gets through a barrier, whatever hits it how', () => {
    const r = seededRng(11);
    const rnd = () => r.next32() / 2 ** 32;
    for (let run = 0; run < 160; run++) {
      const k = at(rnd() * L, (rnd() * 2 - 1) * 1.8, (rnd() * 2 - 1) * Math.PI);
      k.v = rnd() * KART.top * 1.1;
      k.w = (rnd() * 2 - 1) * 4;
      const fps = [144, 60, 30, 12][run % 4]!;
      let steer = 0;
      for (let t = 0; t < 4; t += 1 / fps) {
        if (rnd() < 0.05) steer = rnd() * 2 - 1;
        stepKart(k, { throttle: 1, steer, hand: rnd() < 0.05 }, 1 / fps);
        expect(Number.isFinite(k.x + k.z + k.yaw + k.v)).toBe(true);
        expect(outside(k), `run ${run} at s ${k.s.toFixed(1)}`).toBeLessThan(0.06);
      }
    }
  });

  it('slides along a barrier without shaking, and is off one it drove straight into', () => {
    // at a shallow angle, full throttle
    for (const side of [1, -1]) {
      const k = at(L - 25, side * 1.5, side * 0.3);
      k.v = 12;
      let yaw = k.yaw;
      let shake = 0;
      for (let i = 0; i < 60; i++) {
        stepKart(k, { throttle: 1, steer: 0, hand: false }, 1 / 60);
        shake = Math.max(shake, Math.abs(k.yaw - yaw));
        yaw = k.yaw;
      }
      expect(shake).toBeLessThan(0.07);
      expect(k.v).toBeGreaterThan(8);
    }
    // nose on, at every place round the track
    for (let s = 0; s < L; s += 9) for (const side of [1, -1]) {
      const k = at(s, 0, (side * Math.PI) / 2);
      k.v = 10;
      let way = 0;
      for (let i = 0; i < 60 * 4; i++) {
        const was = { x: k.x, z: k.z };
        stepKart(k, { throttle: 1, steer: 0, hand: false }, 1 / 60);
        if (i > 30) way += Math.hypot(k.x - was.x, k.z - was.z);
      }
      expect(way, `at ${s} to the ${side > 0 ? 'left' : 'right'}`).toBeGreaterThan(6);
    }
  });

  it('gets round in 20 to 23 seconds by keys, without touching a thing', () => {
    const g = slotPose(0);
    const k = freshKart(g.x, g.z, g.yaw);
    const laps: number[] = [];
    let t = 0;
    let from = -1;
    let hard = 0;
    for (let was = k.s; t < 80 && laps.length < 2; was = k.s, t += 1 / 60) {
      const i = pilot(k, quickWay, 17, 10);
      // (a key is down or it isn't)
      i.steer = Math.abs(i.steer) > 0.06 ? Math.sign(i.steer) : 0;
      i.throttle = Math.sign(i.throttle);
      hard = Math.max(hard, stepKart(k, i, 1 / 60).hard);
      if (was > L - 20 && k.s < 20) {
        if (from >= 0) laps.push(t - from);
        from = t;
      }
    }
    expect(laps.length).toBe(2);
    for (const l of laps) {
      expect(l).toBeGreaterThan(19.5);
      expect(l).toBeLessThan(23);
    }
    expect(hard).toBeLessThan(1);
  });

  it('drives itself out of the pits from every place', () => {
    for (let n = 1; n <= 10; n++) {
      const b = bayOf(n);
      const k = freshKart(b.x, b.z, b.yaw);
      let t = 0;
      for (; t < 20 && inPits(k.x, k.z); t += 1 / 60) stepKart(k, pilot(k, quickWay, 16), 1 / 60);
      expect(t, `kart ${n}`).toBeLessThan(14);
      expect(Math.abs(trackPlace(k.x, k.z).d)).toBeLessThan(TRACK.half);
    }
  });

  it('is pushed by other karts softly: never through a barrier, never thrown', () => {
    const s = { ...freshKarts(), race: { at: 0, seed: 4, level: 3, house: 3, over: false, who: [{ id: 1, name: 'a', n: 1, slot: 3, laps: 0, ms: null, best: null }] } };
    const house: HousePose[] = HOUSE_DRIVERS.map(() => ({ x: 0, z: 0, yaw: 0, v: 0, bend: 0, on: 0, parked: false }));
    // left standing in the way of all three, in a few places
    for (const [place, d] of [[40, 0], [110, 1], [170, -1.5], [250, 2]] as const) {
      const k = at(place, d, 0.4);
      for (let t = 0; t < 26; t += 1 / 60) {
        const others = house.map((h, i) => ({ ...houseAt(s, i, t * 1000, h), yields: false }));
        const was = { x: k.x, z: k.z };
        stepKart(k, { throttle: 0, steer: 0, hand: false }, 1 / 60, others);
        expect(outside(k)).toBeLessThan(0.06);
        expect(Math.hypot(k.x - was.x, k.z - was.z)).toBeLessThan(1);
        expect(Math.abs(k.v)).toBeLessThan(KART.top * 1.2);
      }
    }
  });
});
