// v7.5: looking around while you drive. The mouse (held, or dragged) and a finger on a phone turn
// your head in the driver's seat, or swing the chase camera round the car; the car goes on where
// it's steered. Left alone for a couple of seconds with the car moving, the look comes back to
// straight ahead by itself; standing still it stays where you left it.
//
// Pure: angles in and out, no camera, no clock of its own.

import { spring } from '../player.ts';
import type { Post } from '../collision.ts';

export type CarView = 'chase' | 'seat';

const DEG = Math.PI / 180;
/** How far you can look round from straight ahead (radians): a head's turn in the seat, right round the car behind it. */
export const SEAT_YAW = 130 * DEG;
export const SEAT_PITCH = 45 * DEG;
const CHASE_UP = -32 * DEG;
const CHASE_DOWN = 55 * DEG;
/** Left alone this long (s) with the car moving faster than this (m/s), it comes back. */
export const BACK_AFTER = 2;
const MOVING = 1;
/** How quickly it comes back (a spring's omega: about 4 / omega seconds), and with motion toned down. */
const BACK = 4;
const BACK_CALM = 2;
/** Less than this (radians) is a hand resting on the mouse, not a look. */
const REST = 0.0012;

export class LookAround {
  /** Round from straight ahead (left +) and down from level (+ down), radians. */
  yaw = 0;
  pitch = 0;
  private idle = 0;
  private readonly sy = { x: 0, v: 0 };
  private readonly sp = { x: 0, v: 0 };

  /** Turned by the mouse or a finger: +dx to the right, +dy down (radians), as the walker's look. */
  add(dx: number, dy: number, view: CarView): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (Math.abs(dx) + Math.abs(dy) > REST) this.idle = this.sy.v = this.sp.v = 0;
    this.yaw -= dx;
    this.pitch += dy;
    this.keep(view);
  }

  /** Every frame: it comes back once it's been left alone, if the car is moving (`speed`, m/s). */
  update(dt: number, speed: number, calm: boolean): void {
    this.idle += dt;
    if (this.idle < BACK_AFTER || Math.abs(speed) < MOVING) {
      this.sy.v = this.sp.v = 0;
      return;
    }
    const w = calm ? BACK_CALM : BACK;
    this.sy.x = this.yaw;
    this.sp.x = this.pitch;
    this.yaw = spring(this.sy, 0, w, dt);
    this.pitch = spring(this.sp, 0, w, dt);
    if (Math.abs(this.yaw) + Math.abs(this.pitch) < 1e-4) this.yaw = this.pitch = 0;
  }

  /** Straight ahead at once (getting in, the other view). */
  reset(): void {
    this.yaw = this.pitch = this.idle = 0;
    this.sy.v = this.sp.v = 0;
  }

  private keep(view: CarView): void {
    if (view === 'seat') {
      this.yaw = Math.max(-SEAT_YAW, Math.min(SEAT_YAW, this.yaw));
      this.pitch = Math.max(-SEAT_PITCH, Math.min(SEAT_PITCH, this.pitch));
    } else {
      // (right round, and it comes back the short way)
      this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
      this.pitch = Math.max(CHASE_UP, Math.min(CHASE_DOWN, this.pitch));
    }
  }
}

/** The chase camera's lowest (m over the ground). */
export const CAM_LOW = 0.55;

/**
 * Where the chase camera wants to be: `back` metres behind the car's middle and `up` over the
 * ground when you look straight ahead, swung round it by the look. Looking up first brings it down
 * to just over the road, then tilts it. `yaw` is the way it faces, `dir` the way out to it from the
 * pivot (a unit vector), `far` how far, `tilt` how much it looks up beyond facing the car (radians).
 */
export function chaseOrbit(carYaw: number, look: { yaw: number; pitch: number }, back: number, up: number, pivot: number): { yaw: number; dir: { x: number; y: number; z: number }; far: number; tilt: number } {
  const far = Math.hypot(back, up - pivot);
  const own = Math.asin((up - pivot) / far);
  const low = Math.asin(Math.max(-1, Math.min(1, (CAM_LOW - pivot) / far)));
  const want = own + look.pitch;
  const rise = Math.max(low, want);
  const yaw = carYaw + look.yaw;
  const c = Math.cos(rise);
  return { yaw, dir: { x: -Math.sin(yaw) * c, y: Math.sin(rise), z: -Math.cos(yaw) * c }, far, tilt: rise - want };
}

/**
 * The same orbit under a roof `top` metres up: as far out over the ground, but no higher, so what
 * stands in the way is looked for along the line the camera is really on.
 */
export function underRoof(from: { y: number }, o: ReturnType<typeof chaseOrbit>, top: number): ReturnType<typeof chaseOrbit> {
  if (from.y + o.dir.y * o.far <= top) return o;
  const x = o.dir.x * o.far;
  const y = top - from.y;
  const z = o.dir.z * o.far;
  const far = Math.hypot(x, y, z);
  return { ...o, dir: { x: x / far, y: y / far, z: z / far }, far };
}

/** A palm's crown, an umbrella: the fronds hang down to LOW, reach OUT from the trunk there, and stop TOP over it (m). */
const CROWN_LOW = 2.4;
const CROWN_OUT = 3.2;
const CROWN_TOP = 3;
/** A post this wide and tall hides the car: a column, a trunk. Lamp posts and bollards don't. */
const WIDE = 0.25;
const TALL = 2.5;
/** The camera stays this far in front of one (m). */
const CLEAR = 0.3;

/**
 * How far out along `dir` (a unit vector) from `from` the camera can stand, up to `far`, before a
 * column or a palm's crown comes between it and the car.
 */
export function roomBefore(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, far: number, posts: readonly Post[], palms: readonly { x: number; z: number }[]): number {
  let room = far;
  const flat = dir.x * dir.x + dir.z * dir.z;
  for (const q of posts) {
    if (!q.cam || q.r < WIDE || q.top < TALL) continue;
    const x = from.x - q.cx;
    const z = from.z - q.cz;
    const c = x * x + z * z - q.r * q.r;
    const b = x * dir.x + z * dir.z;
    const d = b * b - flat * c;
    if (flat < 1e-9 || c <= 0 || b >= 0 || d <= 0) continue;
    const t = (-b - Math.sqrt(d)) / flat;
    if (from.y + dir.y * t < q.top) room = Math.min(room, t - CLEAR);
  }
  for (const p of palms) {
    // the top half of a ball, drawn out sideways: into the ball, and over the height it hangs down to
    const x = (from.x - p.x) / CROWN_OUT;
    const y = (from.y - CROWN_LOW) / CROWN_TOP;
    const z = (from.z - p.z) / CROWN_OUT;
    const dx = dir.x / CROWN_OUT;
    const dy = dir.y / CROWN_TOP;
    const dz = dir.z / CROWN_OUT;
    const a = dx * dx + dy * dy + dz * dz;
    const b = x * dx + y * dy + z * dz;
    const d = b * b - a * (x * x + y * y + z * z - 1);
    if (d <= 0) continue;
    let into = (-b - Math.sqrt(d)) / a;
    let out = (-b + Math.sqrt(d)) / a;
    if (dy > 0) into = Math.max(into, -y / dy);
    else if (y <= 0) continue;
    else if (dy < 0) out = Math.min(out, -y / dy);
    if (out > Math.max(into, 0)) room = Math.min(room, into - CLEAR);
  }
  return Math.max(0, room);
}
