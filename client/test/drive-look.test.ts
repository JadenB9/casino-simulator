// Looking around at the wheel: how far each view lets you, that it comes back to straight ahead only
// when left alone in a moving car, and that the chase camera never goes under the road.

import { describe, expect, it } from 'vitest';
import { BACK_AFTER, CAM_LOW, LookAround, SEAT_PITCH, SEAT_YAW, chaseOrbit, roomBefore, underRoof } from '../src/world/drive/look.ts';

const run = (l: LookAround, secs: number, speed: number, calm = false, fps = 60) => {
  for (let t = 0; t < secs; t += 1 / fps) l.update(1 / fps, speed, calm);
};

describe('looking around in a car', () => {
  it('turns the way the mouse goes: right for right, down for down', () => {
    const l = new LookAround();
    l.add(0.3, 0.2, 'seat');
    expect(l.yaw).toBeCloseTo(-0.3);
    expect(l.pitch).toBeCloseTo(0.2);
  });

  it("goes as far as a head turns in the seat, and right round the car behind it", () => {
    const l = new LookAround();
    for (let i = 0; i < 100; i++) l.add(-0.2, 0.1, 'seat');
    expect(l.yaw).toBeCloseTo(SEAT_YAW);
    expect(l.pitch).toBeCloseTo(SEAT_PITCH);
    expect((SEAT_YAW * 180) / Math.PI).toBeCloseTo(130);
    for (let i = 0; i < 100; i++) l.add(0.2, -0.1, 'seat');
    expect(l.yaw).toBeCloseTo(-SEAT_YAW);
    expect(l.pitch).toBeCloseTo(-SEAT_PITCH);
    const c = new LookAround();
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      c.add(0.2, 0, 'chase');
      if (Math.abs(c.yaw) > 3) seen++;
      expect(Math.abs(c.yaw)).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('comes back by itself about two seconds after the last look, while the car moves', () => {
    for (const fps of [144, 60, 20]) {
      const l = new LookAround();
      l.add(1.5, 0.3, 'seat');
      run(l, BACK_AFTER - 0.1, 12, false, fps);
      expect(l.yaw).toBeCloseTo(-1.5);
      run(l, 0.6, 12, false, fps);
      expect(l.yaw).toBeGreaterThan(-1.5);
      expect(l.yaw).toBeLessThan(-0.2);
      run(l, 3, 12, false, fps);
      expect(Math.abs(l.yaw)).toBeLessThan(0.01);
      expect(Math.abs(l.pitch)).toBeLessThan(0.01);
    }
  });

  it('eases: no jolt as it sets off, no swing past the middle, slower with motion toned down', () => {
    const l = new LookAround();
    const slow = new LookAround();
    for (const k of [l, slow]) {
      k.add(1.5, 0, 'chase');
      run(k, BACK_AFTER, 10);
    }
    let last = l.yaw;
    for (let i = 0; i < 300; i++) {
      l.update(1 / 60, 10, false);
      slow.update(1 / 60, 10, true);
      expect(l.yaw - last).toBeGreaterThanOrEqual(-1e-9);
      expect(l.yaw - last).toBeLessThan(0.045);
      expect(l.yaw).toBeLessThanOrEqual(1e-9);
      if (i > 5 && i < 60) expect(slow.yaw).toBeLessThan(l.yaw);
      last = l.yaw;
    }
  });

  it('stays where you left it in a car standing still, and starts the wait again with every look', () => {
    const l = new LookAround();
    l.add(-0.8, 0.1, 'seat');
    run(l, 20, 0);
    expect(l.yaw).toBeCloseTo(0.8);
    for (let i = 0; i < 10; i++) {
      l.add(-0.01, 0, 'seat');
      run(l, 1, 15);
    }
    expect(l.yaw).toBeCloseTo(0.9);
    // (a hand resting on the mouse isn't a look)
    for (let i = 0; i < 400; i++) {
      l.add(0.0002, 0, 'seat');
      l.update(1 / 60, 15, false);
    }
    expect(Math.abs(l.yaw)).toBeLessThan(0.1);
  });

  it('swings the chase camera round the car and never under the road', () => {
    const ahead = chaseOrbit(0, { yaw: 0, pitch: 0 }, 7, 2.1, 1.4);
    // behind the car (it faces +z), a little over it
    expect(ahead.dir.z * ahead.far).toBeCloseTo(-7);
    expect(1.4 + ahead.dir.y * ahead.far).toBeCloseTo(2.1);
    expect(ahead.tilt).toBe(0);
    // looking left (+x), it stands to the car's right
    expect(chaseOrbit(0, { yaw: Math.PI / 2, pitch: 0 }, 7, 2.1, 1.4).dir.x).toBeLessThan(-0.9);
    const l = new LookAround();
    for (let i = 0; i < 60; i++) {
      l.add(0.1, -0.05, 'chase');
      const o = chaseOrbit(1, l, 7, 2.1, 1.4);
      expect(1.4 + o.dir.y * o.far).toBeGreaterThanOrEqual(CAM_LOW - 1e-9);
      expect(Math.hypot(o.dir.x, o.dir.y, o.dir.z)).toBeCloseTo(1);
    }
    // up against the lowest, it looks up instead
    expect(chaseOrbit(1, l, 7, 2.1, 1.4).tilt).toBeGreaterThan(0.3);
    for (let i = 0; i < 60; i++) l.add(0, 0.05, 'chase');
    expect(chaseOrbit(1, l, 7, 2.1, 1.4).dir.y).toBeLessThan(0.95);
  });

  it('comes in front of a column or a palm, not of a lamp post, a bollard or what is behind the car', () => {
    const from = { x: 0, y: 1.4, z: 0 };
    const out = { x: 1, y: 0, z: 0 };
    const post = (cx: number, r: number, top: number) => ({ cx, cz: 0, r, top, walk: true, cam: true });
    expect(roomBefore(from, out, 8, [], [])).toBe(8);
    expect(roomBefore(from, out, 8, [post(5, 0.5, 6)], [])).toBeCloseTo(4.2);
    expect(roomBefore(from, out, 8, [post(5, 0.12, 6), post(4, 0.5, 0.95), post(-3, 0.5, 6), post(12, 0.5, 6)], [])).toBe(8);
    // over a palm's crown and under it the view is clear; into it, or through it, it stops short
    const palm = [{ x: 5, z: 0 }];
    const at = (a: number) => ({ x: Math.cos(a), y: Math.sin(a), z: 0 });
    expect(roomBefore(from, out, 8, [], palm)).toBe(8);
    expect(roomBefore(from, at(0.6), 8, [], palm)).toBeLessThan(3);
    expect(roomBefore(from, at(0.6), 1.5, [], palm)).toBe(1.5);
    expect(roomBefore(from, at(1.2), 8, [], palm)).toBe(8);
    expect(roomBefore(from, at(0.6), 8, [], [{ x: -5, z: 0 }])).toBe(8);
    // from a tall car, level with the fronds
    expect(roomBefore({ x: 0, y: 2.8, z: 0 }, out, 8, [], palm)).toBeCloseTo(1.53, 1);
  });

  it('looks for them along the line it is really on, under a roof', () => {
    const from = { x: 0, y: 1.4, z: 0 };
    const o = chaseOrbit(0, { yaw: 0, pitch: 0.9 }, 7, 2.1, 1.4);
    expect(underRoof(from, o, 20)).toBe(o);
    const low = underRoof(from, o, 4.8);
    expect(from.y + low.dir.y * low.far).toBeCloseTo(4.8);
    expect(low.dir.z * low.far).toBeCloseTo(o.dir.z * o.far);
    expect(Math.hypot(low.dir.x, low.dir.y, low.dir.z)).toBeCloseTo(1);
  });
});
