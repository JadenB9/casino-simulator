// The valet's driving: how a called car gets from the lot to its space at the curb and back again,
// as pure functions of the time, so everyone out front sees the same car in the same place and the
// whole of it can be checked against what stands around it (client/test/cars-drives.test.ts).
//
// Both ways keep to where a car can go: in from the surface lot south of the lobby by its near
// aisle, over the sidewalk, down the drive's far lane and across into the space; away down the far
// lane and into the north lot's far aisle. (They used to come out between the valet's two stacked
// rows, which stand nose to nose with no aisle between them, and leave against the street's
// traffic.) The ends are round the corner of the building from the curb, so nobody waiting there
// sees a car appear or vanish.
//
// Two of the valet's cars never meet: one waits in the lot, or at the curb, until its way is clear
// of whoever was called (or sent back) before it (`timetable`).

import { ARRIVE_MS, CURB, type CarCall } from '../../../../shared/src/valet.ts';
import { boxesTouch, type RoadCar } from '../city/parking.ts';
import { CURB_LANE, THROUGH_LANE } from './layout.ts';
import { CAR_SIZES } from './sizes.ts';

/** Seconds the drive in takes out of ARRIVE_MS; the rest is the handover. */
export const DRIVE_S = ARRIVE_MS / 1000 - 3;

/** The lot's aisle a car comes in by (z), beside the light poles down its middle, and where in it
 * the car for each space sets off: out of sight from that space, and no further back than that. */
const IN_Z = 27.25;
const IN_X = [114, 119, 123] as const;
/** The aisle it leaves by, and how far into it it goes. */
const OUT_Z = -40.75;
const OUT_X = 114;
/** The turns between an aisle and the drive (m), and how much of the lane a change of lane takes. */
const TURN_R = 6;
const SWAP_IN = 11;
const SWAP_OUT = 10;

/** How the valet drives (m/s, m/s²): brisk, but it's a guest's car. */
const PACE = { cruise: 11, accel: 2.8, brake: 3.2, side: 5 };
/** Rolling already when it comes round the corner of the building. */
const ROLLING = 6.5;

/** Where a car is on its way, and which way it points and steers. */
export interface Pose {
  x: number;
  z: number;
  /** Object3D.rotation.y: 0 faces +z. */
  yaw: number;
  /** How far it has come (m), for the wheels' roll. */
  d: number;
  /** How tightly it turns here (1/m, left +), for the front wheels. */
  bend: number;
}

const STEP = 0.2;

/** A way to drive, laid piece by piece from a start: straights, turns, a move over into the next lane. */
class Way {
  readonly at: Pose[];

  constructor(x: number, z: number, yaw: number) {
    this.at = [{ x, z, yaw, d: 0, bend: 0 }];
  }

  private get end(): Pose {
    return this.at[this.at.length - 1]!;
  }

  straight(length: number): this {
    const e = { ...this.end };
    return this.lay(length, (d) => ({ x: e.x + Math.sin(e.yaw) * d, z: e.z + Math.cos(e.yaw) * d, yaw: e.yaw }));
  }

  /** Round by `angle` (left +) on a circle of radius `r`. */
  turn(r: number, angle: number): this {
    const e = { ...this.end };
    const side = Math.sign(angle);
    const cx = e.x + Math.cos(e.yaw) * r * side;
    const cz = e.z - Math.sin(e.yaw) * r * side;
    return this.lay(r * Math.abs(angle), (d) => {
      const yaw = e.yaw + (side * d) / r;
      return { x: cx - Math.cos(yaw) * r * side, z: cz + Math.sin(yaw) * r * side, yaw };
    });
  }

  /** On by `length` and over by `side` (left +), ending parallel to where it started. */
  over(length: number, side: number): this {
    const e = { ...this.end };
    const lx = Math.cos(e.yaw);
    const lz = -Math.sin(e.yaw);
    return this.lay(length, (d) => {
      const k = d / length;
      const o = side * k * k * (3 - 2 * k);
      return {
        x: e.x + Math.sin(e.yaw) * d + lx * o,
        z: e.z + Math.cos(e.yaw) * d + lz * o,
        yaw: e.yaw + Math.atan((side * 6 * k * (1 - k)) / length),
      };
    });
  }

  private lay(length: number, point: (d: number) => { x: number; z: number; yaw: number }): this {
    const n = Math.max(1, Math.ceil(length / STEP));
    for (let i = 1; i <= n; i++) {
      const p = point((length * i) / n);
      const e = this.end;
      this.at.push({ ...p, d: e.d + Math.hypot(p.x - e.x, p.z - e.z), bend: 0 });
    }
    return this;
  }

  /** How tightly it turns all along, eased over a car's front wheels' own turning (about 1.5 m either way). */
  bent(): this {
    const n = Math.round(1.5 / STEP);
    this.at.forEach((p, i) => {
      const a = this.at[Math.max(0, i - n)]!;
      const b = this.at[Math.min(this.at.length - 1, i + n)]!;
      p.bend = b.d > a.d ? (b.yaw - a.yaw) / (b.d - a.d) : 0;
    });
    return this;
  }
}

/** A drive: a way and the time it's at each point of it. */
export class Drive {
  /** Seconds from setting off to the end. */
  readonly secs: number;
  /** The time and the speed (before any stretching) at each point of the way. */
  private readonly t: number[] = [0];
  private readonly v: number[];

  /** `v0` and `v1` are the speeds at its ends; `secs` stretches it to take exactly that long. */
  constructor(private readonly way: readonly Pose[], v0: number, v1: number, secs?: number) {
    // as fast as the bends allow, then no harder on the throttle and the brakes than the valet is
    const v = way.map((p) => Math.min(PACE.cruise, Math.sqrt(PACE.side / Math.max(1e-6, Math.abs(p.bend)))));
    v[0] = Math.min(v[0]!, v0);
    v[v.length - 1] = Math.min(v[v.length - 1]!, v1);
    for (let i = 1; i < v.length; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * PACE.accel * (way[i]!.d - way[i - 1]!.d)));
    for (let i = v.length - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * PACE.brake * (way[i + 1]!.d - way[i]!.d)));
    for (let i = 1; i < v.length; i++) this.t.push(this.t[i - 1]! + (way[i]!.d - way[i - 1]!.d) / ((v[i]! + v[i - 1]!) / 2));
    this.v = v;
    const own = this.t[this.t.length - 1]!;
    this.secs = secs ?? own;
    if (secs !== undefined) for (let i = 0; i < this.t.length; i++) this.t[i]! *= secs / own;
  }

  /** Where the car is `t` seconds after setting off (standing at either end outside of that). */
  at(t: number): Pose {
    const { way, t: times, v } = this;
    if (t <= 0) return way[0]!;
    if (t >= this.secs) return way[way.length - 1]!;
    let lo = 0;
    let hi = times.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid]! <= t) lo = mid;
      else hi = mid;
    }
    const a = way[lo]!;
    const b = way[hi]!;
    // (its speed changes evenly between two points)
    const k = (t - times[lo]!) / (times[hi]! - times[lo]!);
    const e = (2 * v[lo]! * k + (v[hi]! - v[lo]!) * k * k) / (v[lo]! + v[hi]!);
    const mix = (p: number, q: number) => p + (q - p) * e;
    return { x: mix(a.x, b.x), z: mix(a.z, b.z), yaw: mix(a.yaw, b.yaw), d: mix(a.d, b.d), bend: mix(a.bend, b.bend) };
  }
}

const ways = new Map<string, Drive>();
const made = (key: string, make: () => Drive): Drive => ways.get(key) ?? ways.set(key, make()).get(key)!;

/** The way in to a space: from the lot south of the lobby (+z) to standing at the curb, nose to -z. */
export function driveIn(slot: number): Drive {
  return made(`in${slot}`, () => {
    const c = CURB[slot] ?? CURB[0]!;
    const from = IN_X[slot] ?? IN_X[0];
    const way = new Way(from, IN_Z, Math.PI / 2)
      .straight(THROUGH_LANE - TURN_R - from)
      .turn(TURN_R, Math.PI / 2)
      .straight(IN_Z - TURN_R - (c.z + SWAP_IN))
      .over(SWAP_IN, THROUGH_LANE - c.x)
      .bent();
    return new Drive(way.at, ROLLING, 0, DRIVE_S);
  });
}

/** And away: out into the far lane, to the drive's north end (-z) and into the lot there. */
export function driveOut(slot: number): Drive {
  return made(`out${slot}`, () => {
    const c = CURB[slot] ?? CURB[0]!;
    const way = new Way(CURB_LANE, c.z, Math.PI)
      .over(SWAP_OUT, -(THROUGH_LANE - CURB_LANE))
      .straight(c.z - SWAP_OUT - (OUT_Z + TURN_R))
      .turn(TURN_R, Math.PI / 2)
      .straight(THROUGH_LANE - TURN_R - OUT_X)
      .bent();
    return new Drive(way.at, 0, PACE.cruise);
  });
}

// --- the valet's cars and each other --------------------------------------------------------------

/** A car that has to wait looks again this much later (ms), and goes anyway after waiting this long. */
const WAIT_MS = 250;
const WAIT_MAX_MS = 30_000;
/** One called off on its way in stands at the curb this long before it goes again (ms). */
const BREATHE_MS = 400;
/** The room it leaves between itself and another of the valet's cars (m, all round). */
const ROOM = 0.3;

/** When a called car sets off for the curb, and when it pulls away from it again (server ms; Infinity: never, or not known yet). */
export interface Times {
  off: number;
  away: number;
  /** The call's own `until` these were worked out for (sent back early, they're worked out again). */
  until?: number;
}

/** Where a called car is at `now` (server ms); null before it sets off and once it's gone. */
export function calledCar(slot: number, now: number, at: Times): (Pose & { doing: 'in' | 'waiting' | 'out' }) | null {
  if (now < at.off) return null;
  if (now >= at.away) {
    const out = driveOut(slot);
    const t = (now - at.away) / 1000;
    return t < out.secs ? { ...out.at(t), doing: 'out' } : null;
  }
  const t = (now - at.off) / 1000;
  return { ...driveIn(slot).at(t), doing: t < DRIVE_S ? 'in' : 'waiting' };
}

export const callKey = (c: CarCall): string => `${c.id}:${c.at}`;

/** A car's footprint at a pose, `grow` metres bigger all round. */
function footprint(car: string, p: Pose, grow = 0): RoadCar {
  const s = CAR_SIZES[car] ?? { length: 5, width: 2 };
  return { x: p.x, z: p.z, yaw: p.yaw, v: 0, hl: s.length / 2 + grow, hw: s.width / 2 + grow };
}

/**
 * When each of these cars drives in and out, by callKey: when it's called and when its time is up,
 * or as soon after that as its way is clear of the others. Worked out from the calls alone, so
 * everyone who has the same calls sees the same car wait. A car called off before it set off never
 * comes; one called off on its way comes in first and goes again.
 *
 * `had` is what was worked out before: what has happened already by `now` keeps its time, whatever
 * has been heard since, and so does what's still to come unless that would no longer be clear.
 */
export function timetable(calls: readonly CarCall[], now = -Infinity, had: ReadonlyMap<string, Times> = new Map()): Map<string, Times> {
  const times = new Map<string, Times>();
  for (const c of calls) {
    const h = had.get(callKey(c));
    times.set(callKey(c), { off: h && h.off <= now ? h.off : Infinity, away: h && h.away <= now ? h.away : Infinity, until: c.until });
  }
  /** Whether `c`, driving as `mine` says from `from` on, keeps clear of all the others as far as they're known. */
  const clear = (c: CarCall, mine: Times, from: number, room = ROOM): boolean => {
    const others = calls.filter((o) => o !== c && times.get(callKey(o))!.off < Infinity);
    // (until everything known has been driven, not just its own: it stands at the curb after)
    const last = Math.max(from + 1000 * DRIVE_S, ...[mine, ...others.map((o) => times.get(callKey(o))!)].map((t) => (t.away < Infinity ? t.away + 10_000 : t.off + 1000 * DRIVE_S)));
    for (let t = from; t < last; t += 100) {
      const at = calledCar(c.slot, t, mine);
      if (!at) break;
      const body = footprint(c.car, at, room);
      for (const o of others) {
        const theirs = calledCar(o.slot, t, times.get(callKey(o))!);
        if (theirs && Math.hypot(theirs.x - at.x, theirs.z - at.z) < 9 && boxesTouch(body, footprint(o.car, theirs))) return false;
      }
    }
    return true;
  };
  const soonest = (c: CarCall, due: number, was: number | undefined, as: (t: number) => Times): number => {
    // (what was settled stays: its room was measured the other way round, from the car that came after)
    if (was !== undefined && was < Infinity && was >= due && had.get(callKey(c))!.until === c.until && clear(c, as(was), was, 0)) return was;
    let t = due;
    while (t < due + WAIT_MAX_MS && !clear(c, as(t), t)) t += WAIT_MS;
    return t;
  };
  // every drive in and out, in the order they were asked for: whoever's after waits for them
  const asked = calls.flatMap((c) => [{ c, at: c.at, out: false }, { c, at: c.until, out: true }]);
  asked.sort((a, b) => a.at - b.at || Number(b.out) - Number(a.out) || a.c.id - b.c.id);
  for (const { c, out } of asked) {
    const t = times.get(callKey(c))!;
    const h = had.get(callKey(c));
    if (!out) {
      if (t.off < Infinity) continue;
      const off = soonest(c, Math.max(c.at, now), h?.off, (off) => ({ off, away: Infinity }));
      if (off < c.until) t.off = off;
    } else if (t.away === Infinity && t.off < Infinity) {
      t.away = soonest(c, Math.max(c.until, now, t.off + 1000 * DRIVE_S + BREATHE_MS), h?.away, (away) => ({ off: t.off, away }));
    }
  }
  return times;
}
