// Being knocked down, getting up and jumping (world/falls.ts, world/gestures.ts): the body goes the
// way it's thrown, nothing it's told to do is under the floor, it lies flat, then ends on its feet
// where it started; a gun comes up from the floor in between. And the ones who aren't players
// (world/law/downed.ts) lie where they fell and then catch their round up.

import { describe, expect, it } from 'vitest';
import { FALL_DOWN, FALL_S, FALL_UP, PROP_FROM, PROP_TO, Track, fallPose, slumpPose, wrap, type Thrown } from '../src/world/falls.ts';
import { JUMP_LAND, gestureOf, type Hand, type How, type Pose } from '../src/world/gestures.ts';
import { Downed } from '../src/world/law/downed.ts';

const every = (dur: number, n = 200) => Array.from({ length: n + 1 }, (_, i) => (dur * i) / n);
const WAYS = [0, 0.8, 1.4, -1.4, 1.8, -2.4, Math.PI];
const all = function* (): Generator<Thrown> {
  for (const way of WAYS) for (const side of [1, -1] as const) for (const armed of [0, 1, 2] as const) yield { way, side, armed };
};
const at = (how: Partial<Thrown>, t: number): Pose => fallPose(t, { way: Math.PI, side: 1, armed: 0, ...how });

describe('a knock', () => {
  it('starts and ends standing where it was, facing the same way', () => {
    for (const how of all()) {
      for (const t of [0, FALL_S]) {
        const p = fallPose(t, how);
        expect(p.bodyAt![1]).toBeCloseTo(0.895, 2);
        expect(Math.abs(p.bodyAt![2])).toBeLessThan(0.01);
        for (const n of p.body!) expect(Math.abs(n)).toBeLessThan(0.01);
        expect(Math.abs(p.spin!)).toBeLessThan(0.01);
      }
    }
  });

  it('is down flat on the floor in between, and never puts a hand, a foot or the hips through it', () => {
    for (const how of all()) {
      const name = JSON.stringify(how);
      // (hips' middle to the back or the belly: about 12 cm)
      const low = Math.min(...every(FALL_S).map((t) => fallPose(t, how).bodyAt![1]));
      expect(low, name).toBeGreaterThan(0.11);
      expect(low, name).toBeLessThan(0.14);
      const lying = fallPose((FALL_DOWN + FALL_UP) / 2, how);
      if (!how.armed) expect(Math.abs(lying.body![0]), name).toBeGreaterThan(1.4);
      for (const t of every(FALL_S)) {
        const p = fallPose(t, how);
        for (const h of [p.handR, p.handL] as Hand[]) expect(h.place![1], `${name} ${t}`).toBeGreaterThan(0.04);
        for (const f of [p.footR!, p.footL!]) expect(f.at[1], `${name} ${t}`).toBeGreaterThan(-0.05);
      }
    }
  });

  it('goes the way it was thrown: onto the back or the front, turned the rest of the way', () => {
    const heading = (way: number) => {
      const p = at({ way }, FALL_DOWN);
      // (over backwards is along the body's own back)
      return wrap(p.spin! + (p.body![0] < 0 ? Math.PI : 0));
    };
    expect(at({ way: 0.3 }, FALL_DOWN).body![0]).toBeGreaterThan(1);
    expect(at({ way: 2.8 }, FALL_DOWN).body![0]).toBeLessThan(-1);
    for (const way of WAYS) expect(Math.abs(wrap(heading(way) - way)), `${way}`).toBeLessThan(0.05);
  });

  it('never jumps from one frame to the next', () => {
    for (const how of all()) {
      let was = fallPose(0, how);
      for (const t of every(FALL_S, 150)) {
        const p = fallPose(t, how);
        expect(Math.hypot(p.bodyAt![1] - was.bodyAt![1], p.bodyAt![2] - was.bodyAt![2]), `${t}`).toBeLessThan(0.08);
        expect(Math.abs(p.body![0] - was.body![0]), `${t}`).toBeLessThan(0.2);
        expect(Math.abs(p.spin! - was.spin!), `${t}`).toBeLessThan(0.2);
        was = p;
      }
    }
  });

  it('with a gun out, has it up to fire from the floor, the chest off it, facing the way it did', () => {
    for (const armed of [1, 2] as const)
      for (const way of WAYS)
        for (const t of [PROP_FROM + 0.05, 1.35, PROP_TO - 0.1]) {
          const p = at({ armed, way }, t);
          expect(p.gun!.right).toBeGreaterThan(0.95);
          expect(p.gun!.up).toBeGreaterThan(0.95);
          expect(Math.abs(p.spin!)).toBeLessThan(0.1);
          expect(p.bodyAt![1]).toBeLessThan(0.14);
        }
    // both hands on a long one; sat back, a pistol leaves one to lean on
    expect(at({ armed: 2 }, 1.35).gun!.left).toBeGreaterThan(0.95);
    expect(at({ armed: 1 }, 1.35).gun!.left).toBe(0);
    expect(at({ armed: 1, way: 0 }, 1.35).gun!.left).toBeGreaterThan(0.95);
    expect(at({}, 1.35).gun).toBeUndefined();
  });

  it('on a throne only folds you up in it', () => {
    for (const t of every(FALL_S)) {
      const p = slumpPose(t, { way: 2, side: 1, armed: 0 });
      for (const k of ['bodyAt', 'pelvis', 'footR', 'footL', 'body', 'hop', 'spin'] as const) expect(p[k]).toBeUndefined();
    }
    const end = slumpPose(FALL_S, { way: 2, side: 1, armed: 0 });
    for (const n of [...end.torso!, ...end.head!]) expect(Math.abs(n)).toBeLessThan(1e-9);
  });

  it('goes through its keys without overshooting any of them', () => {
    const keys = [[0, 1], [0.1, 0.9], [0.3, 0.12], [0.5, 0.12], [1, 0.5], [1.1, 1]] as const;
    const track = new Track(keys.map(([t, v]) => ({ t, v: [v] })));
    for (const [t, v] of keys) expect(track.at(t, [])[0]).toBeCloseTo(v, 9);
    for (const t of every(1.1)) {
      const v = track.at(t, [])[0]!;
      expect(v).toBeGreaterThanOrEqual(0.12 - 1e-9);
      expect(v).toBeLessThanOrEqual(1 + 1e-9);
      if (t > 0.3 && t < 0.5) expect(v).toBeCloseTo(0.12, 9);
    }
  });
});

describe('a jump', () => {
  const g = gestureOf('jump')!;
  const how = (run: number): How => ({ way: 0, side: 1, run, armed: 0 });

  it('bends the knees, goes up, and gives as it lands', () => {
    for (const run of [0, 1]) {
      const ts = every(g.dur);
      const hop = (t: number) => g.pose(t, false, how(run)).hop ?? 0;
      const dip = (t: number) => g.pose(t, false, how(run)).pelvis?.[1] ?? 0;
      const off = ts.find((t) => hop(t) > 0)!;
      // down first, with the feet still on the floor
      expect(off).toBeGreaterThan(0.1);
      // (a stride does half of it for someone running)
      expect(Math.min(...ts.filter((t) => t < off).map(dip))).toBeLessThan(run ? -0.04 : -0.1);
      expect(Math.max(...ts.map(hop))).toBeGreaterThan(0.35);
      // once up, once down
      const up = ts.filter((t) => hop(t) > 0);
      expect(up[0]!).toBe(off);
      expect(up.at(-1)!).toBeLessThan(JUMP_LAND + 0.01);
      expect(up.length).toBe(ts.indexOf(up.at(-1)!) - ts.indexOf(off) + 1);
      expect(Math.min(...ts.filter((t) => t > JUMP_LAND).map(dip))).toBeLessThan(run ? -0.03 : -0.1);
      expect(hop(g.dur)).toBe(0);
    }
  });

  it('plays to its end: a landing isn\'t cut off, nor is getting up', () => {
    expect(g.dur).toBeGreaterThan(JUMP_LAND + 0.3);
    expect(gestureOf('knock')!.dur).toBe(FALL_S);
  });
});

describe('a guard or an inmate knocked down', () => {
  it('lies where they fell while their round goes on, then catches it up', () => {
    const d = new Downed();
    const dt = 1 / 60;
    let z = 0;
    const round = () => d.place(dt, 0, (z += 1.2 * dt), 0);
    expect(round()).toEqual({ x: 0, z, yaw: 0, off: false });
    d.knock(0, z, 0);
    const fell = z;
    for (let t = 0; t < FALL_S - 0.05; t += dt) {
      const p = round();
      expect(p.z).toBe(fell);
      expect(p.off).toBe(true);
    }
    // up, and after it: never backwards, never in a leap
    let was = fell;
    let n = 0;
    for (;;) {
      const p = round();
      expect(p.z - was).toBeGreaterThanOrEqual(-1e-9);
      expect(p.z - was).toBeLessThan(4 * dt);
      was = p.z;
      if (!p.off) break;
      if (++n > 60 * 8) throw new Error('never caught up');
    }
    expect(was).toBeCloseTo(z, 9);
  });

  it('goes straight back to a round that has moved somewhere else', () => {
    const d = new Downed();
    d.knock(0, 0, 0);
    for (let t = 0; t < FALL_S + 0.1; t += 1 / 60) d.place(1 / 60, 50, 0, 1);
    expect(d.place(1 / 60, 50, 0, 1)).toEqual({ x: 50, z: 0, yaw: 1, off: false });
  });
});
