// v7.5: a car against the world, as what it is: a box of its own model's length and width, turned
// the way the car is. One drive step is cut into short ones (no longer than a hand's breadth of
// road), so at top speed or a low frame rate nothing is ever jumped over, and after each of them
// the car is moved out of whatever it touched by the shortest way, turning as it goes: a corner
// that catches a wall swings the car along it, and it slides. If there is no way out (wedged
// between two things) it stays where it last stood free and stops dead; from there it can always
// be driven back out the way it came.
//
// Pure: colliders, other cars and people in, the car's state changed. No scene, no clock.

import type { Box, Collider, Post } from '../collision.ts';
import type { RoadCar } from '../city/parking.ts';
import { stepCar, type CarInput, type CarState, type Handling } from './physics.ts';

/** A footprint: its middle, its heading, half its length and width. */
export interface Hull {
  x: number;
  z: number;
  yaw: number;
  hl: number;
  hw: number;
}

/** Where a hull touches something: the way out (a unit vector), how far (m), and the point of it. */
export interface Contact {
  nx: number;
  nz: number;
  depth: number;
  px: number;
  pz: number;
}

/** What a car may run into. */
export interface Around {
  /** Everything that stands: the world's walls and posts, the doorways a car can't go through. */
  cols: readonly Collider[];
  /** Other cars on the move. */
  cars: readonly RoadCar[];
  /** People on foot (they're not run over: the car stops short of them). */
  people: readonly { x: number; z: number }[];
  /** Shapes to drive out of rather than be thrown out of (what the car stood in when you got in). */
  skip?: Set<Box | Post>;
}

/** The hardest knock of a step: how fast into it (m/s), and where. */
export interface Bump {
  speed: number;
  x: number;
  z: number;
}

/** The longest short step, in metres driven and in seconds. */
const STEP_M = 0.18;
const STEP_S = 1 / 90;
/** Overlaps smaller than this aren't worth pushing (m); one bigger than STUCK after all the pushing is no way out. */
const SLOP = 5e-4;
const STUCK = 0.02;
const PUSHES = 14;
/** Moving slower than this (m/s, radians/s) while pressed against something, a car stands still. */
const REST_V = 0.06;
const REST_TURN = 0.08;
/** Nothing this low stops a car (a kerb, a marking). */
const KERB = 0.15;
/** A person's radius (m), with a little air. */
const PERSON = 0.35;
/** The most a car is turned by one push (radians), and the most another car shoves it in one short step (m). */
const TURN_MAX = 0.05;
const SHOVE_MAX = 0.12;

/** A hull against a box (`hx`, `hz` its half sizes along its own x and z): the shortest way out, or null. */
export function boxContact(h: Hull, b: { cx: number; cz: number; hx: number; hz: number; yaw: number }): Contact | null {
  const fx = Math.sin(h.yaw);
  const fz = Math.cos(h.yaw);
  const bs = Math.sin(b.yaw);
  const bc = Math.cos(b.yaw);
  const dx = h.x - b.cx;
  const dz = h.z - b.cz;
  let best = Infinity;
  let nx = 0;
  let nz = 0;
  // the four sides' directions: the hull's length and width, the box's two
  for (let i = 0; i < 4; i++) {
    const ax = i === 0 ? fx : i === 1 ? fz : i === 2 ? bc : bs;
    const az = i === 0 ? fz : i === 1 ? -fx : i === 2 ? -bs : bc;
    const d = dx * ax + dz * az;
    const mine = h.hl * Math.abs(fx * ax + fz * az) + h.hw * Math.abs(fz * ax - fx * az);
    const its = b.hx * Math.abs(bc * ax - bs * az) + b.hz * Math.abs(bs * ax + bc * az);
    const over = mine + its - Math.abs(d);
    if (over <= 0) return null;
    if (over < best) {
      best = over;
      const s = d < 0 ? -1 : 1;
      nx = ax * s;
      nz = az * s;
    }
  }
  // where: the hull's corners inside the box and the box's inside the hull, the deepest counting most
  const face = b.cx * nx + b.cz * nz + b.hx * Math.abs(bc * nx - bs * nz) + b.hz * Math.abs(bs * nx + bc * nz);
  const side = h.x * nx + h.z * nz - h.hl * Math.abs(fx * nx + fz * nz) - h.hw * Math.abs(fz * nx - fx * nz);
  let w = 0;
  let px = 0;
  let pz = 0;
  let low = Infinity;
  let lx = h.x;
  let lz = h.z;
  for (let i = 0; i < 4; i++) {
    const u = i & 1 ? 1 : -1;
    const v = i & 2 ? 1 : -1;
    const cx = h.x + fx * h.hl * u + fz * h.hw * v;
    const cz = h.z + fz * h.hl * u - fx * h.hw * v;
    const s = cx * nx + cz * nz;
    if (s < low) {
      low = s;
      lx = cx;
      lz = cz;
    }
    const rx = cx - b.cx;
    const rz = cz - b.cz;
    if (Math.abs(rx * bc - rz * bs) <= b.hx + 1e-6 && Math.abs(rx * bs + rz * bc) <= b.hz + 1e-6) {
      const k = Math.max(0, face - s);
      w += k;
      px += cx * k;
      pz += cz * k;
    }
    const qx = b.cx + bc * b.hx * u + bs * b.hz * v;
    const qz = b.cz - bs * b.hx * u + bc * b.hz * v;
    const ox = qx - h.x;
    const oz = qz - h.z;
    if (Math.abs(ox * fx + oz * fz) <= h.hl + 1e-6 && Math.abs(ox * fz - oz * fx) <= h.hw + 1e-6) {
      const k = Math.max(0, qx * nx + qz * nz - side);
      w += k;
      px += qx * k;
      pz += qz * k;
    }
  }
  return w > 1e-9 ? { nx, nz, depth: best, px: px / w, pz: pz / w } : { nx, nz, depth: best, px: lx, pz: lz };
}

/** A hull against an upright post of radius `r`. */
export function postContact(h: Hull, cx: number, cz: number, r: number): Contact | null {
  const fx = Math.sin(h.yaw);
  const fz = Math.cos(h.yaw);
  const dx = cx - h.x;
  const dz = cz - h.z;
  const a = dx * fx + dz * fz;
  const s = dx * fz - dz * fx;
  const ca = Math.max(-h.hl, Math.min(h.hl, a));
  const cs = Math.max(-h.hw, Math.min(h.hw, s));
  const ea = a - ca;
  const es = s - cs;
  const d2 = ea * ea + es * es;
  if (d2 >= r * r) return null;
  let na: number;
  let ns: number;
  let depth: number;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    na = -ea / d;
    ns = -es / d;
    depth = r - d;
  } else {
    // its middle is inside the car already: out by the nearest side
    const out = h.hl - Math.abs(a);
    const over = h.hw - Math.abs(s);
    na = out < over ? -Math.sign(a || 1) : 0;
    ns = out < over ? 0 : -Math.sign(s || 1);
    depth = Math.min(out, over) + r;
  }
  return { nx: fx * na + fz * ns, nz: fz * na - fx * ns, depth, px: h.x + fx * ca + fz * cs, pz: h.z + fz * ca - fx * cs };
}

/** Whether a standing shape is in a car's way at all. */
const standing = (s: Box | Post, height: number): boolean => s.walk && s.top > KERB && !('bottom' in s && s.bottom >= height);

/** The shapes a hull stands in now (to be driven out of: Around.skip). */
export function standsIn(h: Hull, cols: readonly Collider[], height: number): Set<Box | Post> {
  const all = new Set<Box | Post>();
  for (const col of cols) {
    for (const b of col.boxes) if (standing(b, height) && boxContact(h, b)) all.add(b);
    for (const p of col.posts) if (standing(p, height) && postContact(h, p.cx, p.cz, p.r)) all.add(p);
  }
  return all;
}

const asBox = (c: RoadCar) => ({ cx: c.x, cz: c.z, hx: c.hw, hz: c.hl, yaw: c.yaw });

/**
 * Drive a car on by `dt` seconds. `size` is half its length and width, and its height (what hangs
 * higher isn't in its way). Returns the hardest knock it took, if any.
 */
export function driveCar(s: CarState, input: CarInput, h: Handling, size: { hl: number; hw: number; height: number }, around: Around, dt: number): Bump | null {
  // what's near enough to matter this time, once
  const far = (Math.abs(s.v) + h.accel * 2 * dt + 2) * dt + Math.hypot(size.hl, size.hw) + 0.5;
  const boxes: Box[] = [];
  const posts: Post[] = [];
  for (const col of around.cols) {
    for (const b of col.boxes) if (standing(b, size.height) && Math.hypot(b.cx - s.x, b.cz - s.z) < far + Math.hypot(b.hx, b.hz)) boxes.push(b);
    for (const p of col.posts) if (standing(p, size.height) && Math.hypot(p.cx - s.x, p.cz - s.z) < far + p.r) posts.push(p);
  }
  const cars = around.cars.filter((c) => Math.hypot(c.x - s.x, c.z - s.z) < far + Math.hypot(c.hl, c.hw) + Math.abs(c.v) * dt);
  const people = around.people.filter((p) => Math.hypot(p.x - s.x, p.z - s.z) < far + PERSON);
  const skip = around.skip;
  const hull: Hull = { x: s.x, z: s.z, yaw: s.yaw, hl: size.hl, hw: size.hw };
  if (skip) for (const o of skip) if (!('hx' in o ? boxContact(hull, o) : postContact(hull, o.cx, o.cz, o.r))) skip.delete(o);

  /** The deepest overlap with anything that stands (or with a person). */
  const deepest = (): Contact | null => {
    let c: Contact | null = null;
    const take = (o: Contact | null) => {
      if (o && (!c || o.depth > c.depth)) c = o;
    };
    for (const b of boxes) if (!skip?.has(b)) take(boxContact(hull, b));
    for (const p of posts) if (!skip?.has(p)) take(postContact(hull, p.cx, p.cz, p.r));
    for (const p of people) take(postContact(hull, p.x, p.z, PERSON));
    return c;
  };

  // about what a turn does at a corner of the car, on top of how far it drives
  const sweep = 1 + (Math.tan(h.lock) / h.wheelbase) * Math.hypot(size.hl, size.hw) * 0.5;
  const n = Math.max(1, Math.ceil(Math.max(dt / STEP_S, ((Math.abs(s.v) + h.accel * dt) * dt * sweep) / STEP_M)));
  const t = dt / n;
  let bump: Bump | null = null;
  const knock = (speed: number, c: Contact) => {
    if (speed > (bump?.speed ?? 0.5)) bump = { speed, x: c.px, z: c.pz };
  };
  for (let i = 0; i < n; i++) {
    const was = { x: s.x, z: s.z, yaw: s.yaw };
    const stood = deepest()?.depth ?? 0;
    stepCar(s, input, h, t);
    hull.x = s.x;
    hull.z = s.z;
    hull.yaw = s.yaw;
    // other cars first: shoved, and slowed (or pushed on) by what they were doing
    for (const o of cars) {
      const c = boxContact(hull, asBox(o));
      if (!c) continue;
      const v0 = s.v;
      const fn = Math.sin(hull.yaw) * c.nx + Math.cos(hull.yaw) * c.nz;
      const into = -(s.v * fn - o.v * (Math.sin(o.yaw) * c.nx + Math.cos(o.yaw) * c.nz));
      push(hull, { ...c, depth: Math.min(c.depth, SHOVE_MAX) }, s.v);
      if (into <= 0) continue;
      knock(into, c);
      s.v += into * 0.75 * fn;
      // (a knock from the side doesn't send it off along its own length)
      if (Math.sign(s.v) !== Math.sign(v0) && Math.abs(s.v) > into * 0.5) s.v = Math.sign(s.v) * into * 0.5;
    }
    // then everything that stands, the deepest first: along a row of walls that is always the wall
    // itself, never the end of the next piece of it
    let head = 0;
    let held = false;
    let first: Contact | null = null;
    let pinched = false;
    let k = 0;
    for (; k < PUSHES; k++) {
      const c = deepest();
      if (!c || c.depth < SLOP) break;
      const into = -Math.sign(s.v) * (Math.sin(hull.yaw) * c.nx + Math.cos(hull.yaw) * c.nz);
      if (into > 0) knock(Math.abs(s.v) * into, c);
      head = Math.max(head, into);
      // (pushed one way and then back the other: squeezed between two things)
      first ??= c;
      if (first.nx * c.nx + first.nz * c.nz < -0.3) pinched = true;
      push(hull, c, s.v);
    }
    if (k === PUSHES) {
      const left = deepest()?.depth ?? 0;
      // no way out: back to where it stood (unless it's on its way out, no deeper in than it was)
      if (left > STUCK && left > stood + 1e-5) held = true;
    }
    // pressed against something and as good as still, or squeezed and getting nowhere: it holds, it
    // doesn't tremble
    const on = (hull.x - was.x) * Math.sin(was.yaw) + (hull.z - was.z) * Math.cos(was.yaw);
    if (head > 0 && Math.hypot(hull.x - was.x, hull.z - was.z) < REST_V * t && Math.abs(hull.yaw - was.yaw) < REST_TURN * t && stood <= STUCK) held = true;
    if (pinched && on * Math.sign(s.v) < 0.35 * Math.abs(s.v) * t && stood <= STUCK) held = true;
    if (held) {
      hull.x = was.x;
      hull.z = was.z;
      hull.yaw = was.yaw;
      s.v = 0;
    }
    s.x = hull.x;
    s.z = hull.z;
    s.yaw = hull.yaw;
    if (head > 0) s.v = scrub(s.v, head, t);
  }
  return bump;
}

/**
 * Move a hull out along a contact, turning it as a body of its size turns when pushed there. The
 * end it drives with swings freely; its tail only gives way sideways, or pulling out from along a
 * wall the tail touching it would turn the car straight back in.
 */
function push(h: Hull, c: Contact, v: number): void {
  const fx = Math.sin(h.yaw);
  const fz = Math.cos(h.yaw);
  const rx = c.px - h.x;
  const rz = c.pz - h.z;
  const a = rx * fx + rz * fz;
  const s = rx * fz - rz * fx;
  // (how far the point goes along the way out for a turn of one radian)
  const arm = a * (fz * c.nx - fx * c.nz) - s * (fx * c.nx + fz * c.nz);
  const give = Math.abs(v) < 0.05 ? 0.3 : a * v > 0 ? 1 : 0.1;
  const inertia = (h.hl * h.hl + h.hw * h.hw) / 3;
  const l = c.depth / (1 + (give * arm * arm) / inertia);
  h.x += c.nx * l;
  h.z += c.nz * l;
  h.yaw += Math.max(-TURN_MAX, Math.min(TURN_MAX, (give * arm * l) / inertia));
}

/**
 * What a wall takes off the speed, driving into it by `head` (0 along it .. 1 straight at it): all
 * of it straight on, a little of it sliding along. Worked out by the time, not by the step, so a
 * slide is as long at any frame rate.
 */
function scrub(v: number, head: number, dt: number): number {
  const sign = Math.sign(v);
  let a = Math.abs(v);
  // nose on, no more than a creep that lets the car swing round along it
  if (head > 0.75) a = Math.min(a, 6 * (1 - head));
  a -= a * head * head * (1 - Math.exp(-dt * 14)) + Math.min(a, (0.4 + 3 * head) * dt);
  return sign * Math.max(0, a);
}

/**
 * Somewhere to stand beside a car that's been got out of: by the driver's door, further back or
 * forward along that side, the other side, behind or in front of it; the first with room for a
 * person and nothing solid in between. Null when it's shut in all round.
 */
export function besideCar(h: Hull, cols: readonly Collider[], cars: readonly RoadCar[] = [], r = 0.32): { x: number; z: number } | null {
  const fx = Math.sin(h.yaw);
  const fz = Math.cos(h.yaw);
  const free = (x: number, z: number, room: number): boolean => {
    for (const col of cols) {
      const p = { x, z };
      col.resolve(p, room);
      if (Math.hypot(p.x - x, p.z - z) > 1e-6) return false;
    }
    return cars.every((c) => !postContact({ x: c.x, z: c.z, yaw: c.yaw, hl: c.hl, hw: c.hw }, x, z, room));
  };
  const out = r + 0.2;
  const spots: [a: number, s: number, da: number, ds: number][] = [];
  for (const side of [1, -1]) for (const a of [0.1, -0.35, 0.5, -0.75, 0.85]) spots.push([a * h.hl, side * h.hw, 0, side]);
  for (const end of [-1, 1]) for (const s of [0, 0.6, -0.6]) spots.push([end * h.hl, s * h.hw, end, 0]);
  for (const [a, s, da, ds] of spots) {
    const at = (d: number): [number, number] => [h.x + fx * (a + da * d) + fz * (s + ds * d), h.z + fz * (a + da * d) - fx * (s + ds * d)];
    if (!free(...at(out), r)) continue;
    // (no wall between the car and the spot: a thin one would leave you on the far side of it)
    let clear = true;
    for (let d = 0.06; d < out && clear; d += 0.08) clear = free(...at(d), 0.05);
    if (clear) return { x: at(out)[0], z: at(out)[1] };
  }
  return null;
}
