// 2.2: The Speedway's own drivers. Nobody steers them: where each is follows from the clock alone, so
// every client draws the same race and the server knows their times before the lights go out. The
// quick way round the track is worked out once (as wide and as straight as the barriers allow);
// a driver goes along it as fast as their grip, their brakes and their nerve let them.

import type { KartState, Race } from './karts.ts';
import { PITLANE, TRACK, along, housePark, lineOf, project, slotPose, wrapAngle, type Line } from './karts-track.ts';

export const HOUSE_DRIVERS: readonly { name: string; n: number }[] = [
  { name: 'Roxy', n: 11 },
  { name: 'Dash', n: 12 },
  { name: 'Otis', n: 13 },
];

/** How good each of the three is at each level, 0 to 1: the quickest starts in front. */
const SKILL: readonly (readonly number[])[] = [
  [0.2, 0.12, 0.05],
  [0.47, 0.39, 0.31],
  [0.77, 0.69, 0.6],
];
/** How they drive for show. */
const SHOW = 0.16;

const L = TRACK.length;
/** The middle of a kart keeps this far off the barriers. */
const ROOM = TRACK.half - 1.05;

const mod = (a: number, n: number) => ((a % n) + n) % n;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// --- the quick way round -----------------------------------------------------------------------------

/**
 * How far left of the track's middle the quick way runs, every metre or so. Each point is moved
 * until it bends as much as the ones either side of it on average, far apart points first (Coulom's
 * K1999 method): a wide way in, the inside of the corner, a wide way out.
 */
const QUICK: Float64Array = (() => {
  const n = Math.round(L);
  const gap = L / n;
  const base = Array.from({ length: n }, (_, i) => along(TRACK.line, i * gap));
  const left = base.map((b) => [Math.cos(b.yaw), -Math.sin(b.yaw)] as const);
  const d = new Float64Array(n);
  const x = new Float64Array(n);
  const z = new Float64Array(n);
  const put = (i: number, v: number) => {
    d[i] = Math.min(ROOM, Math.max(-ROOM, v));
    x[i] = base[i]!.x + left[i]![0] * d[i]!;
    z[i] = base[i]!.z + left[i]![1] * d[i]!;
  };
  for (let i = 0; i < n; i++) put(i, 0);
  const bend = (a: number, px: number, pz: number, b: number) => {
    const ax = px - x[a]!;
    const az = pz - z[a]!;
    const bx = x[b]! - px;
    const bz = z[b]! - pz;
    const cx = x[b]! - x[a]!;
    const cz = z[b]! - z[a]!;
    const m = Math.sqrt((ax * ax + az * az) * (bx * bx + bz * bz) * (cx * cx + cz * cz));
    return m > 1e-9 ? (2 * (az * bx - ax * bz)) / m : 0;
  };
  for (let step = 32; step > 0; step >>= 1) {
    const at: number[] = [];
    for (let i = 0; i + step <= n || i === 0; i += step) at.push(i);
    const k = at.length;
    for (let pass = 0; pass < 60 * Math.round(Math.sqrt(step)) + 40; pass++) {
      for (let q = 0; q < k; q++) {
        const pp = at[(q - 2 + k) % k]!;
        const p = at[(q - 1 + k) % k]!;
        const i = at[q]!;
        const s = at[(q + 1) % k]!;
        const ss = at[(q + 2) % k]!;
        const before = bend(pp, x[p]!, z[p]!, i);
        const after = bend(i, x[s]!, z[s]!, ss);
        const lp = Math.sqrt((x[i]! - x[p]!) ** 2 + (z[i]! - z[p]!) ** 2);
        const ls = Math.sqrt((x[i]! - x[s]!) ** 2 + (z[i]! - z[s]!) ** 2);
        const want = (ls * before + lp * after) / (lp + ls);
        // straight between its neighbours first, then out until it bends as it should
        const [nx, nz] = left[i]!;
        const ex = x[s]! - x[p]!;
        const ez = z[s]! - z[p]!;
        const cross = nx * ez - nz * ex;
        if (Math.abs(cross) < 1e-9) continue;
        const flat = ((x[p]! - base[i]!.x) * ez - (z[p]! - base[i]!.z) * ex) / cross;
        const D = 1e-3;
        const slope = bend(p, base[i]!.x + nx * (flat + D), base[i]!.z + nz * (flat + D), s) / D;
        put(i, Math.abs(slope) > 1e-9 ? flat + want / slope : flat);
      }
    }
    // the points between, evenly from one to the next
    if (step > 1) {
      for (let q = 0; q < k; q++) {
        const a = at[q]!;
        const b = q + 1 < k ? at[q + 1]! : n;
        for (let i = a + 1; i < b; i++) put(i, d[a]! + ((d[b % n]! - d[a]!) * (i - a)) / (b - a));
      }
    }
  }
  return d;
})();

/** How far left of the middle the quick way is at s. */
export function quickWay(s: number): number {
  const f = (mod(s, L) / L) * QUICK.length;
  const i = Math.floor(f) % QUICK.length;
  return QUICK[i]! + (QUICK[(i + 1) % QUICK.length]! - QUICK[i]!) * (f - Math.floor(f));
}

// --- along a way, by the clock ---------------------------------------------------------------------------

/** What a driver dares: sideways (m/s²), flat out (m/s), away and braking (m/s²). */
interface Nerve {
  grip: number;
  top: number;
  go: number;
  stop: number;
}
const nerve = (q: number): Nerve => ({ grip: 6.4 + 6.2 * q, top: 12.9 + 3.2 * q, go: 3.9 + 1.5 * q, stop: 5.5 + 4.5 * q });

/** A drive: where they are every half metre or so, how fast, and when (seconds from its start). */
interface Run {
  line: Line;
  v: Float64Array;
  t: Float64Array;
  /** How far round the track, counted on from lap to lap; the pit lane counts on from where it leaves. */
  on: Float64Array;
}

/**
 * Time a way: `dare` is what the driver dares `s` metres into it, v0 and v1 how fast they go in and
 * out of it. Braking is worked out from the corners back, the throttle from the start on.
 */
function drive(pts: [number, number][], ons: number[], dare: (s: number, on: number) => Nerve, v0: number, v1: number): Run {
  const line = lineOf(pts, false, 0.5);
  const { n, step } = line;
  // how far on each sample is, read off the points it came from
  const on = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const f = (i / (n - 1)) * (ons.length - 1);
    const a = Math.min(ons.length - 2, Math.floor(f));
    on[i] = ons[a]! + (ons[a + 1]! - ons[a]!) * (f - a);
  }
  const v = new Float64Array(n);
  const t = new Float64Array(n);
  const d = Array.from({ length: n }, (_, i) => dare(i * step, on[i]!));
  for (let i = 0; i < n; i++) v[i] = Math.min(d[i]!.top, Math.sqrt(d[i]!.grip / Math.max(1e-4, Math.abs(line.bend[i]!))));
  v[n - 1] = Math.min(v[n - 1]!, v1);
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * d[i]!.stop * step));
  v[0] = Math.min(v[0]!, v0);
  for (let i = 1; i < n; i++) {
    const a = d[i]!.go * Math.max(0.05, 1 - (v[i - 1]! / (d[i]!.top * 1.06)) ** 2);
    v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * a * step));
    t[i] = t[i - 1]! + (2 * step) / Math.max(0.15, v[i - 1]! + v[i]!);
  }
  return { line, v, t, on };
}

/** Where one of the house's karts is. */
export interface HousePose {
  x: number;
  z: number;
  yaw: number;
  /** m/s, and how the road bends there (1/m, + to the left), for the front wheels. */
  v: number;
  bend: number;
  /** In a race: how far it has come since the line, laps counted on (m); else 0. */
  on: number;
  /** Standing in the pit lane with nobody in it. */
  parked: boolean;
}

function at(r: Run, sec: number, out: HousePose): HousePose {
  const t = r.t;
  const n = t.length;
  let lo = 0;
  let hi = n - 1;
  if (sec <= 0) hi = 1;
  else if (sec >= t[n - 1]!) lo = n - 2;
  else
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (t[m]! <= sec) lo = m;
      else hi = m;
    }
  hi = lo + 1;
  const k = Math.min(1, Math.max(0, (sec - t[lo]!) / (t[hi]! - t[lo]! || 1)));
  const l = r.line;
  out.x = l.x[lo]! + (l.x[hi]! - l.x[lo]!) * k;
  out.z = l.z[lo]! + (l.z[hi]! - l.z[lo]!) * k;
  out.yaw = l.yaw[lo]! + wrapAngle(l.yaw[hi]! - l.yaw[lo]!) * k;
  out.v = sec <= 0 || sec >= t[n - 1]! ? 0 : r.v[lo]! + (r.v[hi]! - r.v[lo]!) * k;
  out.bend = l.bend[lo]! + (l.bend[hi]! - l.bend[lo]!) * k;
  out.on = r.on[lo]! + (r.on[hi]! - r.on[lo]!) * k;
  out.parked = false;
  return out;
}

/** When a drive is `on` metres round (seconds). */
function when(r: Run, on: number): number {
  let lo = 0;
  let hi = r.on.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (r.on[m]! <= on) lo = m;
    else hi = m;
  }
  const k = Math.min(1, Math.max(0, (on - r.on[lo]!) / (r.on[hi]! - r.on[lo]! || 1)));
  return r.t[lo]! + (r.t[hi]! - r.t[lo]!) * k;
}

const GAP = 0.5;
const pt = (s: number, d: number): [number, number] => {
  const p = along(TRACK.line, s, d);
  return [p.x, p.z];
};

// where the pit lane leaves the track and comes back onto it
const pitA = along(PITLANE.line, 0);
const pitB = along(PITLANE.line, PITLANE.length);
const IN_S = project(TRACK.line, pitA.x, pitA.z).s;
const OUT_S = project(TRACK.line, pitB.x, pitB.z).s;
const PIT_TOP = 5.5;

/** Off the track at the end of a lap, down the pit lane and into the house's place i. */
function wayIn(i: number, from: number, pts: [number, number][], ons: number[]): void {
  const park = housePark(i);
  const n = Math.round(park.s / GAP);
  for (let k = 1; k <= n; k++) {
    const s = (park.s * k) / n;
    const p = along(PITLANE.line, s, park.d * smooth(park.s - 9, park.s - 1.5, s));
    // (off the quick way bit by bit)
    const near = project(TRACK.line, p.x, p.z, IN_S + s, 12);
    const q = pt(near.s, quickWay(near.s));
    const w = smooth(0, 12, s);
    pts.push([q[0] + (p.x - q[0]) * w, q[1] + (p.z - q[1]) * w]);
    ons.push(from + s);
  }
}

const show = nerve(SHOW);
const slow: Nerve = { ...show, top: PIT_TOP, stop: 4 };
/** In the pit lane, and braking for it. */
const pitDare = (s: number): Nerve => (s > 13 ? slow : { ...show, top: Math.sqrt(PIT_TOP ** 2 + 2 * 5 * (13 - Math.max(0, s))) });

/** One lap for show, flying: its time, and how fast it goes where. */
const LAP: Run = (() => {
  const pts: [number, number][] = [];
  const ons: number[] = [];
  for (let s = -L; s <= 2 * L; s += GAP) {
    pts.push(pt(s, quickWay(s)));
    ons.push(s);
  }
  return drive(pts, ons, () => show, show.top, show.top);
})();
const LAP_0 = when(LAP, 0);
/** How long a lap for show takes (s). */
export const SHOW_LAP = when(LAP, L) - LAP_0;
/** How far into a lap for show they are at the pit lane's way in and its way out (s). */
const IN_T = when(LAP, IN_S) - LAP_0;
const OUT_T = when(LAP, OUT_S) - LAP_0;

const INS: Run[] = [];
const OUTS: Run[] = [];
for (let i = 0; i < HOUSE_DRIVERS.length; i++) {
  const park = housePark(i);
  const v = (t: number) => at(LAP, LAP_0 + t, { x: 0, z: 0, yaw: 0, v: 0, bend: 0, on: 0, parked: false }).v;
  {
    const pts = [pt(IN_S, quickWay(IN_S))];
    const ons = [0];
    wayIn(i, 0, pts, ons);
    INS.push(drive(pts, ons, pitDare, v(IN_T), 0));
  }
  {
    const pts: [number, number][] = [];
    const ons: number[] = [];
    const far = PITLANE.length - park.s;
    const n = Math.round(far / GAP);
    for (let k = 0; k <= n; k++) {
      const s = park.s + (far * k) / n;
      const p = along(PITLANE.line, s, park.d * (1 - smooth(park.s + 1, park.s + 7, s)));
      const near = project(TRACK.line, p.x, p.z, OUT_S - (PITLANE.length - s), 12);
      const q = pt(near.s, quickWay(near.s));
      const w = smooth(PITLANE.length - 12, PITLANE.length, s);
      pts.push([p.x + (q[0] - p.x) * w, p.z + (q[1] - p.z) * w]);
      ons.push(s - park.s);
    }
    OUTS.push(drive(pts, ons, (s) => (s < far - 15 ? slow : show), 0, v(OUT_T)));
  }
}
const long = (r: Run) => r.t[r.t.length - 1]!;

// --- for show ------------------------------------------------------------------------------------------

/** The first moment from `t` on (s) that driver i is `phase` seconds into a lap for show. */
const nextAt = (i: number, t: number, phase: number): number => t + mod(phase - lapClock(i, t), SHOW_LAP);
/** How far into a lap driver i would be at t (s): the three spread evenly round the track. */
const lapClock = (i: number, t: number): number => mod(t + (i * SHOW_LAP) / HOUSE_DRIVERS.length, SHOW_LAP);

function onShow(s: Pick<KartState, 'out' | 'called'>, i: number, now: number, out: HousePose): HousePose {
  // counted from a whole number of seconds not long ago, so the sums stay exact
  const t = now / 1000;
  const go = s.out / 1000;
  const call = s.called / 1000;
  const join = nextAt(i, go + long(OUTS[i]!), OUT_T);
  const leave = join - long(OUTS[i]!);
  const parked = (): HousePose => {
    const p = housePark(i);
    return Object.assign(out, { x: p.x, z: p.z, yaw: p.yaw, v: 0, bend: 0, on: 0, parked: true });
  };
  if (s.called > s.out) {
    if (call <= leave) return parked();
    const off = nextAt(i, Math.max(call, join), IN_T);
    if (t >= off + long(INS[i]!)) return parked();
    if (t >= off) return Object.assign(at(INS[i]!, t - off, out), { on: 0 });
  }
  if (t < leave) return parked();
  if (t < join) return Object.assign(at(OUTS[i]!, t - leave, out), { on: 0 });
  return Object.assign(at(LAP, LAP_0 + lapClock(i, t), out), { on: 0 });
}

// --- a race -----------------------------------------------------------------------------------------------

/** A number from 0 to 1 that only depends on these. */
function chance(seed: number, a: number, b: number): number {
  let t = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

interface Raced {
  run: Run;
  finish: number;
}
const LAPS = 3;
const raced = new Map<string, Raced[]>();

/** Every house driver's whole race: off the grid, three laps, one more to cool down, and into the pits. */
function racesOf(r: Pick<Race, 'at' | 'seed' | 'level' | 'house'>): Raced[] {
  const key = `${r.seed}:${r.level}:${r.house}`;
  const had = raced.get(key);
  if (had) return had;
  const all: Raced[] = [];
  for (let i = 0; i < r.house; i++) {
    const slot = slotPose(i);
    const from = slot.s - L;
    const pts: [number, number][] = [];
    const ons: number[] = [];
    const end = LAPS * L + IN_S;
    const n = Math.round((end - from) / GAP);
    for (let k = 0; k <= n; k++) {
      const s = from + ((end - from) * k) / n;
      // straight up their own side of the grid first, then over to the quick way
      const d = slot.d + (quickWay(s) - slot.d) * smooth(from + 5, from + 32, s);
      pts.push(pt(s, d));
      ons.push(s);
    }
    wayIn(i, end, pts, ons);
    const skill = SKILL[r.level - 1]![i]!;
    const laps = Array.from({ length: LAPS }, (_, lap) => nerve(skill + (chance(r.seed, i, lap) - 0.5) * 0.06));
    const dare = (_s: number, on: number): Nerve => (on >= end ? pitDare(on - end) : on >= LAPS * L + 12 ? show : laps[Math.min(LAPS - 1, Math.max(0, Math.floor(on / L)))]!);
    const run = drive(pts, ons, dare, 0, 0);
    // (nobody's quicker off the line than their fingers, nor than the one in front of them)
    const late = 0.1 + 0.17 * i + 0.05 * chance(r.seed, i, 9);
    for (let k = 1; k < run.t.length; k++) run.t[k]! += late;
    all.push({ run, finish: when(run, LAPS * L) });
  }
  if (raced.size > 3) raced.clear();
  raced.set(key, all);
  return all;
}

/** How long house driver i takes for a race (ms from the lights). */
export const houseFinish = (r: Race, i: number): number => Math.round(racesOf(r)[i]!.finish * 1000);

/** When the last of the house's drivers is parked again after a race (server ms). */
export const raceHome = (r: Race): number => r.at + Math.ceil(Math.max(0, ...racesOf(r).map((x) => long(x.run))) * 1000);

/** Where the house's kart i is at `now` (server ms). */
export function houseAt(s: KartState, i: number, now: number, out: HousePose): HousePose {
  const r = s.race;
  if (r && now < raceHome(r) && i < r.house) return at(racesOf(r)[i]!.run, (now - r.at) / 1000, out);
  return onShow(s, i, now, out);
}
