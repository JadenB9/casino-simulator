// 2.2: how a kart drives. Lighter and quicker on its wheels than the street's cars: it has a speed
// along its nose and one across it, and four slicks that take the one across away as fast as their
// grip allows, so turned in too hard it slides, and the slide costs speed. The barriers are the
// track's own edges (shared/src/play/karts-track.ts), met corner by corner in short steps, so
// nothing is jumped over at top speed and nothing catches on a joint: the kart is set back along
// the barrier's face, loses what it drove into it, and runs on along it.
//
// Pure: no scene, no clock.

import { boxContact, type Hull } from '../../drive/hull.ts';
import { PITLANE, TRACK, along, project, wrapAngle, type On, type Place } from '../../../../../shared/src/play/karts-track.ts';

/** Half a kart's length and width over its bumpers (m). */
export const KART_HL = 0.94;
export const KART_HW = 0.66;

export interface KartDrive {
  x: number;
  z: number;
  yaw: number;
  /** Along the nose and to its left (m/s). */
  v: number;
  w: number;
  /** How fast it turns (rad/s, + to the left), and where the steering is (-1 to 1, + to the left). */
  r: number;
  steer: number;
  /** How far round the track it is, for the next look (m), and in the pit lane. */
  s: number;
  p: number;
}

export interface KartInput {
  /** -1 (brake, then back) to 1. */
  throttle: number;
  /** -1 (right) to 1 (left). */
  steer: number;
  /** The rear wheels locked: it swings round. */
  hand: boolean;
}

export const KART = {
  /** Flat out on a long straight (m/s: 59 km/h), and backward. */
  top: 16.4,
  back: 3.4,
  accel: 6.4,
  brake: 11.5,
  /** Rolling with no throttle, and the air. */
  roll: 1.1,
  /** What the slicks hold sideways (m/s²), and with the rear ones locked. */
  grip: 13.2,
  slip: 7,
  wheelbase: 1.05,
  /** Full lock (radians). */
  lock: 0.52,
} as const;

/** What a step ran into: the hardest knock (m/s into it), and whether it's rubbing along. */
export interface Knock {
  hard: number;
  rub: boolean;
  /** Which side it was on: + to the left. */
  side: number;
  /** Against another kart. */
  kart: boolean;
}

export const freshKart = (x: number, z: number, yaw: number): KartDrive => {
  const at = project(TRACK.line, x, z);
  return { x, z, yaw, v: 0, w: 0, r: 0, steer: 0, s: at.s, p: project(PITLANE.line, x, z).s };
};

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** The longest single step: 1/120 s, and a kart at top speed comes 14 cm in it. */
const STEP = 1 / 120;

const _p: Place = { s: 0, d: 0 };
const _q: Place = { s: 0, d: 0 };
const _on: On = { x: 0, z: 0, yaw: 0, bend: 0 };
const _hull: Hull = { x: 0, z: 0, yaw: 0, hl: KART_HL, hw: KART_HW };

/** How far off its edges a point may be: inside the track, or inside the pit lane. */
const free = (d: number, left: number, right: number) => Math.max(d - left, -d - right);

/**
 * One frame of driving. `others` are karts standing or driving about: `yields` ones are pushed as
 * much as they push (somebody else's, who does the same at home), the rest don't give.
 */
export function stepKart(k: KartDrive, input: KartInput, dt: number, others: readonly { x: number; z: number; yaw: number; v: number; yields: boolean }[] = []): Knock {
  const out: Knock = { hard: 0, rub: false, side: 0, kart: false };
  // (two frames in the same moment: nothing has happened yet)
  if (!(dt > 1e-6)) return out;
  const n = Math.max(1, Math.ceil(Math.min(dt, 0.25) / STEP));
  const h = Math.min(dt, 0.25) / n;
  for (let i = 0; i < n; i++) {
    roll(k, input, h);
    for (const o of others) bump(k, o, out);
    if (barrier(k, out) && input.throttle > 0 && Math.abs(k.v) < 4) swing(k, h);
  }
  return out;
}

/** The barrier a kart leans on: the way out of it. */
const wall = { nx: 0, nz: 0 };

/** Nose against a barrier and the throttle on: it swings round along it, the way the track goes, and is off again. */
function swing(k: KartDrive, h: number): void {
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  if (fx * wall.nx + fz * wall.nz > -0.05) return;
  let tx = -wall.nz;
  let tz = wall.nx;
  const on = fx * tx + fz * tz;
  const way = along(TRACK.line, k.s, 0, _on).yaw;
  if (Math.abs(on) > 0.35 ? on < 0 : tx * Math.sin(way) + tz * Math.cos(way) < 0) {
    tx = -tx;
    tz = -tz;
  }
  // (+ to the left: where the yaw has to go)
  k.yaw = wrapAngle(k.yaw + Math.sign(fz * tx - fx * tz) * 3.6 * h);
}

/** The wheels: throttle, steering, grip. */
function roll(k: KartDrive, input: KartInput, h: number): void {
  const want = clamp(input.steer, -1, 1);
  const rate = want === 0 || Math.sign(want) !== Math.sign(k.steer) ? 9 : 5.5;
  k.steer += clamp(want - k.steer, -rate * h, rate * h);
  const t = clamp(input.throttle, -1, 1);
  // along the nose
  let a = -Math.sign(k.v) * Math.min(Math.abs(k.v) / h, KART.roll) - 0.0045 * k.v * Math.abs(k.v);
  if (input.hand) a = -Math.sign(k.v) * Math.min(Math.abs(k.v) / h, KART.brake * 0.62);
  else if (t > 0) a = k.v < 0 ? KART.brake * t : KART.accel * t * Math.max(0, 1 - (k.v / (KART.top * (0.55 + 0.45 * t))) ** 3);
  else if (t < 0) a = k.v > 0.15 ? KART.brake * t : k.v > -KART.back ? KART.accel * 0.6 * t : 0;
  if (t > 0 && k.v > KART.top * (0.55 + 0.45 * t)) a = -KART.roll;
  // how fast it may turn: the lock, or as much as the slicks hold at this speed and a little more
  const speed = Math.abs(k.v);
  const grip = input.hand ? KART.slip : KART.grip;
  const lock = Math.tan(k.steer * KART.lock) / KART.wheelbase;
  const most = (input.hand ? 17 : KART.grip * 1.1) / Math.max(speed, 2.5);
  const turn = clamp(k.v * lock, -most, most);
  k.r += (turn - k.r) * Math.min(1, h * (input.hand ? 7 : 11));
  // across it: the nose swings round, and the slicks pull the kart after it
  const pull = clamp(-k.w * 16, -grip, grip);
  const v = k.v + (a + k.w * k.r) * h;
  k.w += (pull - k.v * k.r) * h;
  k.v = v;
  // sliding scrubs speed off
  if (Math.abs(k.w) > 0.9) k.v -= Math.sign(k.v) * Math.min(Math.abs(k.v), (Math.abs(k.w) - 0.9) * 1.5 * h);
  if (t === 0 && Math.abs(k.v) < 0.12) {
    k.v = k.w = 0;
    k.r *= 0.5;
  }
  k.yaw = wrapAngle(k.yaw + k.r * h);
  const sin = Math.sin(k.yaw);
  const cos = Math.cos(k.yaw);
  k.x += (sin * k.v + cos * k.w) * h;
  k.z += (cos * k.v - sin * k.w) * h;
}

/** Take away what drives into `n` (a unit vector out of it), and turn along it. */
function knock(k: KartDrive, nx: number, nz: number, px: number, pz: number, vInto: number, bounce: number, rub: number): void {
  const sin = Math.sin(k.yaw);
  const cos = Math.cos(k.yaw);
  let vx = sin * k.v + cos * k.w;
  let vz = cos * k.v - sin * k.w;
  const j = vInto * (1 + bounce);
  vx += nx * j;
  vz += nz * j;
  // along it: a little less than it had
  const tx = -nz;
  const tz = nx;
  const along = vx * tx + vz * tz;
  const lose = Math.min(Math.abs(along), vInto * rub) * Math.sign(along);
  vx -= tx * lose;
  vz -= tz * lose;
  k.v = sin * vx + cos * vz;
  k.w = cos * vx - sin * vz;
  // the knock turns it about its middle: a corner caught swings the nose away
  const arm = (pz - k.z) * nx - (px - k.x) * nz;
  k.r += clamp(arm * vInto * 0.85, -2.6, 2.6);
}

const CORNERS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** The two noses of the barrier between the track and the pit lane, where the lane leaves it and where it comes back: a round end each. */
const NOSE_R = 0.2;
const NOSES: readonly { x: number; z: number }[] = [1, -1].map((way) => {
  for (let s = way > 0 ? 0 : PITLANE.length; s >= 0 && s <= PITLANE.length; s += way * 0.05) {
    const p = along(PITLANE.line, s, -PITLANE.right(s));
    const gap = project(TRACK.line, p.x, p.z).d - TRACK.half;
    if (gap < NOSE_R * 1.6) continue;
    const q = along(PITLANE.line, s, -PITLANE.right(s) - gap / 2);
    return { x: q.x, z: q.z };
  }
  return { x: 1e9, z: 1e9 };
});

/** A nose against the kart's side or its bumper: off it. */
function nose(k: KartDrive, out: Knock): boolean {
  let met = false;
  for (const o of NOSES) {
    const dx = o.x - k.x;
    const dz = o.z - k.z;
    if (Math.abs(dx) > 1.5 || Math.abs(dz) > 1.5) continue;
    const sin = Math.sin(k.yaw);
    const cos = Math.cos(k.yaw);
    const a = dx * sin + dz * cos;
    const b = dx * cos - dz * sin;
    const ea = KART_HL + NOSE_R - Math.abs(a);
    const eb = KART_HW + NOSE_R - Math.abs(b);
    if (ea <= 0 || eb <= 0) continue;
    // (out the shorter way, away from it)
    const ahead = ea < eb;
    const way = -Math.sign(ahead ? a || 1 : b || 1);
    const nx = (ahead ? sin : cos) * way;
    const nz = (ahead ? cos : -sin) * way;
    const deep = Math.min(ea, eb);
    k.x += nx * deep;
    k.z += nz * deep;
    met = out.rub = true;
    wall.nx = nx;
    wall.nz = nz;
    const into = -((sin * k.v + cos * k.w) * nx + (cos * k.v - sin * k.w) * nz);
    if (into <= 0) continue;
    if (into > out.hard) {
      out.hard = into;
      out.side = Math.sign(b);
      out.kart = false;
    }
    knock(k, nx, nz, o.x, o.z, into, into > 2 ? 0.22 : 0, 0.3);
  }
  return met;
}

/** Keep the four corners between the barriers of the track, or of the pit lane, or of both where they meet. */
function barrier(k: KartDrive, out: Knock): boolean {
  let met = nose(k, out);
  const line = TRACK.line;
  k.s = project(line, k.x, k.z, k.s, 4, _p).s;
  const off = Math.abs(_p.d);
  const pit = k.p >= 0 && off > TRACK.half - KART_HL - 0.3;
  if (pit || off > 2) k.p = project(PITLANE.line, k.x, k.z, off > TRACK.half + 2 ? k.p : undefined, 4, _q).s;
  // (away from the walls altogether)
  if (off < TRACK.half - 1.16) return met;
  for (let pass = 0; pass < 3; pass++) {
    let deep = 0;
    let nx = 0;
    let nz = 0;
    let px = 0;
    let pz = 0;
    let side = 0;
    const sin = Math.sin(k.yaw);
    const cos = Math.cos(k.yaw);
    for (const [a, b] of CORNERS) {
      const x = k.x + sin * KART_HL * a + cos * KART_HW * b;
      const z = k.z + cos * KART_HL * a - sin * KART_HW * b;
      project(line, x, z, k.s, 4, _p);
      const t = free(_p.d, TRACK.half, TRACK.half);
      if (t <= deep) continue;
      let over = t;
      let dir = _p.d > 0 ? -1 : 1;
      let yaw = along(line, _p.s, 0, _on).yaw;
      project(PITLANE.line, x, z, k.p, 4, _q);
      // (past the pit lane's ends there is no pit lane)
      const inPit = _q.s > 0.01 && _q.s < PITLANE.length - 0.01;
      if (inPit) {
        const q = free(_q.d, PITLANE.left(_q.s), PITLANE.right(_q.s));
        if (q <= deep) continue;
        if (q < over) {
          over = q;
          dir = _q.d > 0 ? -1 : 1;
          yaw = along(PITLANE.line, _q.s, 0, _on).yaw;
        }
      }
      deep = over;
      nx = Math.cos(yaw) * dir;
      nz = -Math.sin(yaw) * dir;
      px = x;
      pz = z;
      side = b;
    }
    if (deep <= 1e-4) break;
    k.x += nx * deep;
    k.z += nz * deep;
    if (pass) nose(k, out);
    const into = -((sin * k.v + cos * k.w) * nx + (cos * k.v - sin * k.w) * nz);
    out.rub = met = true;
    wall.nx = nx;
    wall.nz = nz;
    if (into > 0) {
      if (into > out.hard) {
        out.hard = into;
        out.side = side;
        out.kart = false;
      }
      knock(k, nx, nz, px, pz, into, into > 2 ? 0.22 : 0, 0.3);
    }
  }
  return met;
}

/** Another kart: a soft shove off it. */
function bump(k: KartDrive, o: { x: number; z: number; yaw: number; v: number; yields: boolean }, out: Knock): void {
  if (Math.abs(o.x - k.x) > 2.4 || Math.abs(o.z - k.z) > 2.4) return;
  _hull.x = k.x;
  _hull.z = k.z;
  _hull.yaw = k.yaw;
  const c = boxContact(_hull, { cx: o.x, cz: o.z, hx: KART_HW, hz: KART_HL, yaw: o.yaw });
  if (!c) return;
  const give = Math.min(c.depth * (o.yields ? 0.5 : 1), 0.05);
  k.x += c.nx * give;
  k.z += c.nz * give;
  const sin = Math.sin(k.yaw);
  const cos = Math.cos(k.yaw);
  const vx = sin * k.v + cos * k.w - Math.sin(o.yaw) * o.v;
  const vz = cos * k.v - sin * k.w - Math.cos(o.yaw) * o.v;
  const into = -(vx * c.nx + vz * c.nz);
  if (into <= 0) return;
  if (into > out.hard) {
    out.hard = into;
    out.side = (c.px - k.x) * cos - (c.pz - k.z) * sin;
    out.kart = true;
  }
  knock(k, c.nx, c.nz, c.px, c.pz, into * (o.yields ? 0.6 : 1), 0.1, 0.1);
}

/** Is a kart's middle in the pit lane (and off the track)? */
export const inPits = (x: number, z: number): boolean => {
  const t = project(TRACK.line, x, z);
  return Math.abs(t.d) > TRACK.half;
};

// --- by itself --------------------------------------------------------------------------------------------

const _a: On = { x: 0, z: 0, yaw: 0, bend: 0 };
const _b: On = { x: 0, z: 0, yaw: 0, bend: 0 };
const MIDDLE = () => 0;

/**
 * The controls for a kart that drives itself along `way` (how far left of the middle, at s), no
 * faster than `top` and braking for what's ahead: while you look at a card, and in the tests. In
 * the pit lane it goes down that first.
 */
export function pilot(k: KartDrive, way: (s: number) => number, top: number, grip = 9, out: KartInput = { throttle: 0, steer: 0, hand: false }): KartInput {
  let line = TRACK.line;
  let at = k.s;
  const pit = project(PITLANE.line, k.x, k.z);
  if (pit.s > 0.5 && pit.s < PITLANE.length - 3 && inPits(k.x, k.z)) {
    line = PITLANE.line;
    at = pit.s;
    way = MIDDLE;
    top = Math.min(top, 9);
  }
  const look = 2.2 + Math.max(1, k.v) * 0.28;
  const a = along(line, at + look, way(at + look), _a);
  const err = wrapAngle(Math.atan2(a.x - k.x, a.z - k.z) - k.yaw);
  let cap = top;
  let was = 0;
  for (let s = 0; s < 22; s += 1.5) {
    along(line, at + s, way(at + s), _a);
    along(line, at + s + 1.5, way(at + s + 1.5), _b);
    const yaw = Math.atan2(_b.x - _a.x, _b.z - _a.z);
    if (s > 0) {
      const bend = Math.abs(wrapAngle(yaw - was)) / 1.5;
      cap = Math.min(cap, Math.sqrt(grip / Math.max(bend, 1e-3) + 16 * Math.max(0, s - 1.5)));
    }
    was = yaw;
  }
  out.steer = clamp(((Math.atan((2 * Math.sin(err) * KART.wheelbase) / look) / KART.lock) * 1.15), -1, 1);
  out.throttle = k.v > cap + 0.3 ? -1 : k.v > cap ? 0 : Math.min(1, (cap - k.v) * 1.5);
  return out;
}
