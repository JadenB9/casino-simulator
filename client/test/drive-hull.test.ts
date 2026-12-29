// Driving into things with the real physics and each car's real footprint, at 144, 60 and 20 frames
// a second: straight on, at a slant, into corners, backwards, wedged between two things, and all
// over the ground floor as the game builds it. It never ends up in anything, never jumps, never
// shakes, and can always be driven away again.

import { beforeAll, describe, expect, it } from 'vitest';
import { Collider } from '../src/world/collision.ts';
import { CAR_SIZES } from '../src/world/cars/sizes.ts';
import { besideCar, boxContact, driveCar, postContact, standsIn, type Around, type Hull } from '../src/world/drive/hull.ts';
import { handlingOf, type CarInput, type CarState, type Handling } from '../src/world/drive/physics.ts';
import { GROUND } from '../src/world/city/plan.ts';
import { onLoopRoad } from '../src/world/city/loop.ts';
import { carsFromDisk } from './cars-disk.ts';
import { groundWorld, type Ground } from './ground-world.ts';

let ground: Ground;
beforeAll(async () => {
  await carsFromDisk(false);
  ground = await groundWorld();
});

const FPS = [144, 60, 20];
const GO: CarInput = { throttle: 1, steer: 0, handbrake: false };
const BACK: CarInput = { throttle: -1, steer: 0, handbrake: false };

interface Car {
  s: CarState;
  h: Handling;
  size: { hl: number; hw: number; height: number };
}

function car(id: string, x: number, z: number, yaw: number, v = 0): Car {
  const k = CAR_SIZES[id]!;
  return { s: { x, z, yaw, v, steer: 0 }, h: handlingOf(id, { wheelbase: k.wheels[0]![2] - k.wheels[2]![2], height: k.height }), size: { hl: k.length / 2, hw: k.width / 2, height: k.height } };
}
const hull = (c: Car): Hull => ({ ...c.s, ...c.size });
const around = (...cols: Collider[]): Around => ({ cols, cars: [], people: [] });

/** The deepest a car is in anything that stands. */
function inside(c: Car, cols: readonly Collider[]): number {
  let d = 0;
  const h = hull(c);
  for (const col of cols) {
    for (const b of col.boxes) if (b.walk && b.bottom < c.size.height && b.top > 0.15 && Math.hypot(b.cx - h.x, b.cz - h.z) < Math.hypot(b.hx, b.hz) + 5) d = Math.max(d, boxContact(h, b)?.depth ?? 0);
    for (const p of col.posts) if (p.walk) d = Math.max(d, postContact(h, p.cx, p.cz, p.r)?.depth ?? 0);
  }
  return d;
}

/** Drive for `secs`, checking every frame that it's in nothing and hasn't jumped. */
function drive(c: Car, a: Around, input: CarInput | ((t: number) => CarInput), secs: number, fps: number, each?: (c: Car, t: number) => void): void {
  const dt = 1 / fps;
  for (let t = 0; t < secs; t += dt) {
    const was = { ...c.s };
    driveCar(c.s, typeof input === 'function' ? input(t) : input, c.h, c.size, a, dt);
    const far = Math.hypot(c.s.x - was.x, c.s.z - was.z);
    expect(far, `a jump at ${c.s.x.toFixed(2)}, ${c.s.z.toFixed(2)}`).toBeLessThan(Math.max(Math.abs(was.v), Math.abs(c.s.v)) * dt + 0.12 + 12 * dt * dt);
    expect(inside(c, a.cols), `in something at ${c.s.x.toFixed(2)}, ${c.s.z.toFixed(2)}`).toBeLessThan(0.021);
    each?.(c, t);
  }
}

/** Held against something with the foot down: at most it swings round slowly, one way; it never shakes. */
function quiet(c: Car, a: Around, fps: number): void {
  const from = { ...c.s };
  let last = { ...c.s };
  let back = 0;
  drive(c, a, GO, 1, fps, (k) => {
    expect(Math.hypot(k.s.x - last.x, k.s.z - last.z)).toBeLessThan(0.02);
    expect(Math.abs(k.s.yaw - last.yaw)).toBeLessThan(0.02);
    if ((k.s.yaw - last.yaw) * (last.yaw - from.yaw) < 0) back += Math.abs(k.s.yaw - last.yaw);
    last = { ...k.s };
  });
  expect(back).toBeLessThan(0.01);
  expect(Math.hypot(c.s.x - from.x, c.s.z - from.z)).toBeLessThan(0.25);
  expect(Math.abs(c.s.yaw - from.yaw)).toBeLessThan(0.2);
}

describe('a car against a box and a post', () => {
  const h: Hull = { x: 0, z: 0, yaw: 0, hl: 2.5, hw: 1 };
  it('touches with its own length and width, not a circle', () => {
    // beside it: clear at 1.05 m where a circle over its length would have been hit
    expect(boxContact(h, { cx: 1.55, cz: 2.3, hx: 0.5, hz: 0.5, yaw: 0 })).toBeNull();
    expect(boxContact(h, { cx: 1.4, cz: 2.3, hx: 0.5, hz: 0.5, yaw: 0 })).toMatchObject({ nx: -1, depth: expect.closeTo(0.1) as number });
    // ahead of a corner: its real corner is there
    expect(boxContact(h, { cx: 0.9, cz: 2.9, hx: 0.5, hz: 0.5, yaw: 0 })).toMatchObject({ nz: -1, depth: expect.closeTo(0.1) as number });
    expect(postContact(h, 1.2, 2.7, 0.2)).toBeNull();
    expect(postContact(h, 0, 2.6, 0.2)).toMatchObject({ nz: -1, depth: expect.closeTo(0.1) as number });
  });

  it('is the same whichever way it all is turned', () => {
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const at = (x: number, z: number) => ({ x: x * Math.cos(a) + z * Math.sin(a), z: -x * Math.sin(a) + z * Math.cos(a) });
      const p = at(1.4, 1);
      const c = boxContact({ ...h, yaw: a }, { cx: p.x, cz: p.z, hx: 0.5, hz: 0.5, yaw: a })!;
      expect(c.depth).toBeCloseTo(0.1);
      const n = at(-1, 0);
      expect(c.nx).toBeCloseTo(n.x);
      expect(c.nz).toBeCloseTo(n.z);
    }
  });
});

for (const fps of FPS)
  describe(`driving at ${fps} fps`, () => {
    const wall = () => {
      const col = new Collider();
      // a wall along x at z 60, thin, in pieces as the city's are
      for (let x = -100; x < 100; x += 8) col.box(x + 4, 60.1, 8, 0.2, 0, 4);
      return col;
    };

    it('stops against a wall straight on at top speed, and backs off again', () => {
      for (const id of ['ombra-oro', 'aurelian-stretch', 'kodiak-monster', 'halden-roadster']) {
        const c = car(id, 0, 0, 0);
        c.s.v = c.h.top;
        const a = around(wall());
        drive(c, a, GO, 6, fps);
        expect(c.s.z, id).toBeCloseTo(60 - c.size.hl, 1);
        expect(Math.abs(c.s.v), id).toBeLessThan(0.4);
        expect(Math.abs(c.s.x), id).toBeLessThan(0.05);
        // pressed against it: still
        const still = { ...c.s };
        drive(c, a, GO, 1, fps, (k) => expect(Math.hypot(k.s.x - still.x, k.s.z - still.z)).toBeLessThan(0.01));
        drive(c, a, BACK, 1.5, fps);
        expect(c.s.z, id).toBeLessThan(60 - c.size.hl - 2);
      }
    });

    it('slides along a wall it meets at a slant, turning along it, without a bounce or a shake', () => {
      for (const deg of [8, 20, 35, 50]) {
        const yaw = Math.PI / 2 - (deg * Math.PI) / 180;
        const c = car('raffica-v10', -20, 57 - 12 * Math.cos(yaw), yaw, 15);
        let last = c.s.x;
        let flips = 0;
        let lastTurn = 0;
        let touched = false;
        drive(c, around(wall()), GO, 4, fps, (k) => {
          // always on along the wall, never back
          expect(k.s.x, `${deg}°`).toBeGreaterThanOrEqual(last - 1e-6);
          last = k.s.x;
          const turn = k.s.yaw - lastTurn;
          if (touched && Math.abs(turn) > 0.002) flips += turn < 0 ? 1 : 0;
          lastTurn = k.s.yaw;
          if (k.s.z > 60 - Math.hypot(k.size.hl, k.size.hw)) touched = true;
        });
        expect(touched, `${deg}°`).toBe(true);
        expect(flips, `${deg}°`).toBeLessThan(3);
        // along the wall now, and moving
        expect(Math.abs(Math.sin(c.s.yaw - Math.PI / 2)), `${deg}°`).toBeLessThan(0.03);
        expect(c.s.v, `${deg}°`).toBeGreaterThan(6);
      }
    });

    it('goes past the joints of a wall in pieces as past one piece', () => {
      const c = car('stallard-440', -60, 60 - CAR_SIZES['stallard-440']!.width / 2 - 0.01, Math.PI / 2, 10);
      // steering into it all the way
      drive(c, around(wall()), { throttle: 0.6, steer: -0.4, handbrake: false }, 5, fps);
      expect(c.s.v).toBeGreaterThan(5);
      expect(c.s.x).toBeGreaterThan(-20);
    });

    it('pulls away from along a wall when it steers off it', () => {
      for (const id of ['aurelian-stretch', 'raffica-v10', 'kodiak-monster']) {
        const c = car(id, -40, 60 - CAR_SIZES[id]!.width / 2 - 0.005, Math.PI / 2);
        drive(c, around(wall()), { throttle: 0.7, steer: 1, handbrake: false }, 3, fps);
        expect(c.s.z, id).toBeLessThan(56);
        // and backing out from along it, either way
        for (const steer of [-1, 1]) {
          const b = car(id, 0, 60 - CAR_SIZES[id]!.width / 2 - 0.005, Math.PI / 2);
          drive(b, around(wall()), { throttle: -0.7, steer, handbrake: false }, 3, fps);
          expect(Math.hypot(b.s.x, b.s.z - 60), `${id} ${steer}`).toBeGreaterThan(5);
        }
      }
    });

    it('comes to rest in a corner, and backs out of it', () => {
      const col = wall();
      col.box(20.1, 40, 0.2, 40, 0, 4);
      for (const yaw of [Math.PI / 4, 0.3, 1.2]) {
        const c = car('spectre-ev', 20 - 14 * Math.sin(yaw) - 2.6, 60 - 14 * Math.cos(yaw) - 2.6, yaw, 14);
        drive(c, around(col), GO, 5, fps);
        quiet(c, around(col), fps);
        const still = { ...c.s };
        drive(c, around(col), BACK, 2, fps);
        expect(Math.hypot(c.s.x - still.x, c.s.z - still.z)).toBeGreaterThan(3);
      }
    });

    it('reverses into things as surely as it drives into them', () => {
      const col = wall();
      col.post(0, 30, 0.12, 1);
      const c = car('aurelian-saloon', 0, 50, 0);
      drive(c, around(col), BACK, 6, fps);
      // backed up against the bollard
      expect(c.s.z - c.size.hl).toBeGreaterThan(30);
      expect(c.s.z - c.size.hl).toBeLessThan(30.3);
      drive(c, around(col), GO, 1.5, fps);
      expect(c.s.z).toBeGreaterThan(35);
    });

    it('wedges in a gap too narrow for it, still and quiet, and comes out the way it went in', () => {
      for (const gap of [1.7, 1.95, 2.02]) {
        const col = new Collider();
        col.box(-(gap / 2 + 2), 20, 4, 4, 0.03, 2);
        col.box(gap / 2 + 2, 20, 4, 4, -0.05, 2);
        for (const x of [0, 0.15, -0.3]) {
          const c = car('raffica-v10', x, 0, 0, 12);
          drive(c, around(col), GO, 3, fps);
          quiet(c, around(col), fps);
          const still = { ...c.s };
          drive(c, around(col), BACK, 2, fps);
          expect(c.s.z).toBeLessThan(still.z - 3);
        }
      }
    });

    it('drives through a gap just wide enough', () => {
      const col = new Collider();
      const w = CAR_SIZES['raffica-v10']!.width;
      col.box(-(w / 2 + 0.06 + 2), 20, 4, 6, 0, 2);
      col.box(w / 2 + 0.06 + 2, 20, 4, 6, 0, 2);
      const c = car('raffica-v10', 0.05, 0, 0, 6);
      drive(c, around(col), { throttle: 0.4, steer: 0, handbrake: false }, 5, fps);
      expect(c.s.z).toBeGreaterThan(30);
    });

    it('is pushed on by a car that runs into it, and pushes nothing through a wall', () => {
      const c = car('halden-roadster', 0, 0, 0);
      const other = { x: 0.3, z: -9, yaw: 0, v: 9, hl: 2.5, hw: 1 };
      const a: Around = { cols: [wall()], cars: [other], people: [] };
      const dt = 1 / fps;
      for (let t = 0; t < 2; t += dt) {
        other.z = Math.min(-4.2, other.z + other.v * dt);
        if (other.z >= -4.2) other.v = 0;
        driveCar(c.s, { throttle: 0, steer: 0, handbrake: false }, c.h, c.size, a, dt);
      }
      expect(c.s.z).toBeGreaterThan(0.2);
      expect(boxContact(hull(c), { cx: other.x, cz: other.z, hx: other.hw, hz: other.hl, yaw: 0 })?.depth ?? 0).toBeLessThan(0.02);
      expect(inside(c, a.cols)).toBe(0);
    });

    it('drives wildly all over the ground floor and is never in anything, never thrown, never shut in', () => {
      const cols = [ground.col];
      let seed = 11 + fps;
      const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      const starts: [number, number, number][] = [[132.2, 2, Math.PI], [135.8, -25, Math.PI], [156, 20, 0], [115, 25.5 + 1.6, Math.PI / 2], [160, -60, Math.PI], [208, 0, 0], [144, 0, Math.PI / 2]];
      for (const id of ['aurelian-stretch', 'kodiak-monster', 'ombra-oro'])
        for (const [x, z, yaw] of starts) {
          const c = car(id, x, z, yaw);
          expect(inside(c, cols), `${id} starts at ${x}, ${z}`).toBe(0);
          let input = GO;
          let until = 0;
          drive(c, around(...cols), (t) => {
            if (t >= until) {
              until = t + 0.3 + rnd() * 1.6;
              input = { throttle: rnd() < 0.72 ? 1 : -1, steer: Math.round(rnd() * 2 - 1), handbrake: rnd() < 0.1 };
            }
            return input;
          }, 25, fps);
          expect(c.s.x > GROUND.walk.x0 && c.s.x < 217 && Math.abs(c.s.z) < 82, `${id} got out to ${c.s.x}, ${c.s.z}`).toBe(true);
          // wherever it ended up it can be driven off: forwards or back, some way of steering
          c.s.v = 0;
          const best = Math.max(...[1, -1].flatMap((throttle) => [-1, 0, 1].map((steer) => {
            const k: Car = { ...c, s: { ...c.s } };
            drive(k, around(...cols), { throttle, steer, handbrake: false }, 1.6, fps);
            return Math.hypot(k.s.x - c.s.x, k.s.z - c.s.z);
          })));
          expect(best, `${id} is shut in at ${c.s.x.toFixed(2)}, ${c.s.z.toFixed(2)}`).toBeGreaterThan(1);
          // and there's a place to get out
          const out = besideCar(hull(c), cols);
          expect(out, `${id} at ${c.s.x.toFixed(2)}, ${c.s.z.toFixed(2)}`).toBeTruthy();
          const p = { ...out! };
          ground.col.resolve(p, 0.3);
          expect(Math.hypot(p.x - out!.x, p.z - out!.z)).toBeLessThan(1e-6);
          expect(postContact(hull(c), out!.x, out!.z, 0.3)).toBeNull();
          expect(Math.hypot(out!.x - c.s.x, out!.z - c.s.z)).toBeLessThan(c.size.hl + 1.2);
        }
    });
  });

describe('the same drive at any frame rate', () => {
  it('ends in about the same place, along a wall or into one', () => {
    const col = new Collider();
    col.box(0, 60.1, 400, 0.2, 0, 4);
    for (const yaw of [0, 1.1, 1.35]) {
      const ends = FPS.map((fps) => {
        const c = car('raffica-v10', -20, 40, yaw, 15);
        drive(c, around(col), { throttle: 0.5, steer: 0, handbrake: false }, 3, fps);
        return c.s;
      });
      for (const e of ends) {
        expect(Math.hypot(e.x - ends[1]!.x, e.z - ends[1]!.z), `yaw ${yaw}`).toBeLessThan(2.5);
        expect(Math.abs(e.v - ends[1]!.v)).toBeLessThan(1);
      }
    }
  });
});

describe('getting in and out', () => {
  it("drives out of what it stood in when you got in, and isn't thrown out of it", () => {
    const col = new Collider();
    // (the valet's own box round the car at the curb, there until the floor says it's yours)
    const own = col.box(0, 0, 2.04, 4.55, 0, 1.3);
    const c = car('raffica-v10', 0, 0, 0);
    const skip = standsIn(hull(c), [col], c.size.height);
    expect([...skip]).toEqual([own]);
    const a: Around = { cols: [col], cars: [], people: [], skip };
    for (let t = 0; t < 0.5; t += 1 / 60) {
      const z = c.s.z;
      driveCar(c.s, GO, c.h, c.size, a, 1 / 60);
      expect(c.s.z - z).toBeLessThan(0.2);
      expect(c.s.x).toBeCloseTo(0);
    }
    for (let t = 0; t < 1.5; t += 1 / 60) driveCar(c.s, GO, c.h, c.size, a, 1 / 60);
    expect(c.s.z).toBeGreaterThan(5);
    // once out of it, it's a thing like any other
    expect(skip.size).toBe(0);
  });

  it("puts you by the driver's door, or wherever there is room", () => {
    const h: Hull = { x: 0, z: 0, yaw: 0, hl: 2.3, hw: 1 };
    const left = besideCar(h, [new Collider()])!;
    expect(left.x).toBeGreaterThan(1.3);
    expect(Math.abs(left.z)).toBeLessThan(1);
    // a thin wall along that side: not through it, but out of the other door
    const col = new Collider();
    col.box(1.15, 0, 0.1, 20, 0, 3);
    expect(besideCar(h, [col])!.x).toBeLessThan(-1.3);
    // walls along both sides: behind it
    col.box(-1.15, 0, 0.1, 20, 0, 3);
    const back = besideCar(h, [col])!;
    expect(Math.abs(back.x)).toBeLessThan(0.7);
    expect(back.z).toBeLessThan(-2.6);
    // never where another car stands
    const beside = { x: 2.6, z: 0, yaw: 0, v: 0, hl: 2.4, hw: 1 };
    expect(besideCar(h, [new Collider()], [beside])!.x).toBeLessThan(0);
  });
});
