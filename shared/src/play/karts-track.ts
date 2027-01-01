// 2.2: where The Speedway's track runs (metres, in the world): its middle line, its width, the pit
// lane beside the start straight, the karts' places in it, the grid and the checkpoints. Lines are
// corner points with a radius each, drawn as straights and arcs and then eased a little, so the
// wheel turns in and out of a corner as it does on a real track.

import { ZONES } from '../zones.ts';

/** The zone's corner, which the points below count from. */
const X = ZONES.karts.minX / 100;
const Z = ZONES.karts.minZ / 100;
/** Metres from one sample of a line to the next (about). */
const STEP = 0.25;

/** A line along the floor, sampled evenly: where, which way it goes (rotation.y) and how it bends (1/m, + to the left). */
export interface Line {
  n: number;
  length: number;
  step: number;
  closed: boolean;
  x: Float64Array;
  z: Float64Array;
  yaw: Float64Array;
  bend: Float64Array;
}

type Corner = readonly [u: number, v: number, r: number];

/** Straights and arcs through the corners, as points every centimetre or so. */
function rounded(corners: readonly Corner[], closed: boolean): [number, number][] {
  const out: [number, number][] = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) {
    const [cx, cz, r] = corners[i]!;
    const before = corners[(i - 1 + n) % n]!;
    const after = corners[(i + 1) % n]!;
    if (r === 0 || (!closed && (i === 0 || i === n - 1))) {
      out.push([cx, cz]);
      continue;
    }
    const ax = before[0] - cx;
    const az = before[1] - cz;
    const bx = after[0] - cx;
    const bz = after[1] - cz;
    const la = Math.sqrt(ax * ax + az * az);
    const lb = Math.sqrt(bx * bx + bz * bz);
    const cos = (ax * bx + az * bz) / (la * lb);
    const half = Math.acos(Math.min(1, Math.max(-1, cos))) / 2;
    const cut = r / Math.tan(half);
    // the arc's middle lies on the line between the two straights
    const mx = ax / la + bx / lb;
    const mz = az / la + bz / lb;
    const lm = Math.sqrt(mx * mx + mz * mz);
    const far = r / Math.sin(half);
    const ox = cx + (mx / lm) * far;
    const oz = cz + (mz / lm) * far;
    const a0 = Math.atan2(cz + (az / la) * cut - oz, cx + (ax / la) * cut - ox);
    let turn = Math.atan2(cz + (bz / lb) * cut - oz, cx + (bx / lb) * cut - ox) - a0;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const k = Math.max(2, Math.ceil((Math.abs(turn) * r) / 0.05));
    for (let j = 0; j <= k; j++) out.push([ox + Math.cos(a0 + (turn * j) / k) * r, oz + Math.sin(a0 + (turn * j) / k) * r]);
  }
  return out;
}

/** Evenly spaced points along a polyline. */
function even(pts: readonly [number, number][], closed: boolean, step = STEP): { x: Float64Array; z: Float64Array; length: number; n: number; step: number } {
  const ring = closed ? [...pts, pts[0]!] : pts;
  const at = [0];
  for (let i = 1; i < ring.length; i++) at.push(at[i - 1]! + Math.sqrt((ring[i]![0] - ring[i - 1]![0]) ** 2 + (ring[i]![1] - ring[i - 1]![1]) ** 2));
  const length = at[at.length - 1]!;
  const n = Math.max(2, Math.round(length / step) + (closed ? 0 : 1));
  const gap = length / (closed ? n : n - 1);
  const x = new Float64Array(n);
  const z = new Float64Array(n);
  let j = 1;
  for (let i = 0; i < n; i++) {
    const s = Math.min(length, i * gap);
    while (j < ring.length - 1 && at[j]! < s) j++;
    const span = at[j]! - at[j - 1]! || 1;
    const k = (s - at[j - 1]!) / span;
    x[i] = ring[j - 1]![0] + (ring[j]![0] - ring[j - 1]![0]) * k;
    z[i] = ring[j - 1]![1] + (ring[j]![1] - ring[j - 1]![1]) * k;
  }
  return { x, z, length, n, step: gap };
}

/** A line through points: evenly sampled, eased over `ease` metres either way, with its directions and bends. */
export function lineOf(pts: readonly [number, number][], closed: boolean, ease = 0): Line {
  let p = even(pts, closed);
  const w = Math.round(ease / p.step);
  for (let pass = 0; w > 0 && pass < 2; pass++) {
    const x = new Float64Array(p.n);
    const z = new Float64Array(p.n);
    for (let i = 0; i < p.n; i++) {
      // (an open line keeps its ends: the easing narrows toward them)
      const r = closed ? w : Math.min(w, i, p.n - 1 - i);
      let sx = 0;
      let sz = 0;
      for (let k = -r; k <= r; k++) {
        const q = (i + k + p.n) % p.n;
        sx += p.x[q]!;
        sz += p.z[q]!;
      }
      x[i] = sx / (2 * r + 1);
      z[i] = sz / (2 * r + 1);
    }
    p = even(Array.from({ length: p.n }, (_, i): [number, number] => [x[i]!, z[i]!]), closed);
  }
  const { n, x, z } = p;
  const yaw = new Float64Array(n);
  const bend = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
    const b = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
    yaw[i] = Math.atan2(x[b]! - x[a]!, z[b]! - z[a]!);
  }
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 2 + n) % n : Math.max(0, i - 2);
    const b = closed ? (i + 2) % n : Math.min(n - 1, i + 2);
    const span = closed ? 4 : Math.max(1, b - a);
    bend[i] = wrapAngle(yaw[b]! - yaw[a]!) / (span * p.step);
  }
  return { n, length: p.length, step: p.step, closed, x, z, yaw, bend };
}

export function wrapAngle(a: number): number {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r < -Math.PI) r += 2 * Math.PI;
  return r;
}

/** A point on a line, `d` metres to its left: where, which way it goes there, how it bends. */
export interface On {
  x: number;
  z: number;
  yaw: number;
  bend: number;
}

export function along(l: Line, s: number, d = 0, out: On = { x: 0, z: 0, yaw: 0, bend: 0 }): On {
  let f = s / l.step;
  if (l.closed) f = ((f % l.n) + l.n) % l.n;
  else f = Math.min(l.n - 1, Math.max(0, f));
  const i = Math.min(l.n - 1, Math.floor(f));
  const j = l.closed ? (i + 1) % l.n : Math.min(l.n - 1, i + 1);
  const k = f - i;
  const yaw = l.yaw[i]! + wrapAngle(l.yaw[j]! - l.yaw[i]!) * k;
  out.x = l.x[i]! + (l.x[j]! - l.x[i]!) * k + Math.cos(yaw) * d;
  out.z = l.z[i]! + (l.z[j]! - l.z[i]!) * k - Math.sin(yaw) * d;
  out.yaw = yaw;
  out.bend = l.bend[i]! + (l.bend[j]! - l.bend[i]!) * k;
  return out;
}

export interface Place {
  s: number;
  d: number;
}

/**
 * Where a point is along a line: how far on, how far to the left. Looks only within `reach` metres
 * of `near` when given (so a kart's corner is never taken for one on the next stretch over).
 */
export function project(l: Line, x: number, z: number, near?: number, reach = 8, out: Place = { s: 0, d: 0 }): Place {
  let best = Infinity;
  let bi = 0;
  const look = (i: number) => {
    const dx = x - l.x[i]!;
    const dz = z - l.z[i]!;
    const q = dx * dx + dz * dz;
    if (q < best) {
      best = q;
      bi = i;
    }
  };
  if (near === undefined) for (let i = 0; i < l.n; i++) look(i);
  else {
    const mid = Math.round(near / l.step);
    const w = Math.ceil(reach / l.step);
    for (let k = -w; k <= w; k++) {
      const i = mid + k;
      if (l.closed) look(((i % l.n) + l.n) % l.n);
      else if (i >= 0 && i < l.n) look(i);
    }
  }
  // the exact foot, on the piece before the nearest sample or after it
  const yaw = l.yaw[bi]!;
  const on = (x - l.x[bi]!) * Math.sin(yaw) + (z - l.z[bi]!) * Math.cos(yaw);
  const j = on >= 0 ? (l.closed ? (bi + 1) % l.n : Math.min(l.n - 1, bi + 1)) : l.closed ? (bi - 1 + l.n) % l.n : Math.max(0, bi - 1);
  const k = Math.min(1, Math.abs(on) / l.step);
  const px = l.x[bi]! + (l.x[j]! - l.x[bi]!) * k;
  const pz = l.z[bi]! + (l.z[j]! - l.z[bi]!) * k;
  const py = yaw + wrapAngle(l.yaw[j]! - yaw) * k;
  out.d = (x - px) * Math.cos(py) - (z - pz) * Math.sin(py);
  let s = bi * l.step + Math.sign(on) * k * l.step;
  if (l.closed) s = ((s % l.length) + l.length) % l.length;
  else s = Math.min(l.length, Math.max(0, s));
  out.s = s;
  return out;
}

// --- the track ---------------------------------------------------------------------------------------

/** The start line's place on the straight, from the zone's north wall. */
const LINE_V = 35;
const CORNERS: readonly Corner[] = [
  [57, LINE_V, 0],
  // the end of the straight, and the run through the tunnel
  [57, 60.5, 8.2],
  // the hairpin
  [5.5, 60.5, 6.5],
  [5.5, 47, 6.5],
  // down through the middle
  [33, 47, 11],
  [48.4, 36.2, 6.6],
  [44.2, 23, 8],
  // the S
  [31, 23, 9],
  [21, 33.4, 9],
  [5.5, 33.4, 7.5],
  [5.5, 5.5, 8],
  // the chicane, and round onto the straight
  [19.5, 5.5, 10],
  [28.5, 12.6, 9],
  [38.5, 12.6, 9],
  [46.5, 5.5, 9],
  [57, 5.5, 7],
];
const world = (c: readonly Corner[]): Corner[] => c.map(([u, v, r]) => [u + X, v + Z, r]);

const line = lineOf(rounded(world(CORNERS), true), true, 1.1);

export const TRACK = {
  line,
  length: line.length,
  /** Half its width, barrier to barrier. */
  half: 3.5,
  /** The checkpoints: how far round each is; the first is the line. */
  gates: Array.from({ length: 14 }, (_, i) => (line.length * i) / 14) as readonly number[],
  /** No kart gets round quicker than this (ms): a lap that says so isn't one. */
  quickest: 17_500,
} as const;

/** Where a point is on the track (the nearest place on it, wherever it is). */
export const trackPlace = (x: number, z: number): Place => project(line, x, z);

// --- the pit lane ---------------------------------------------------------------------------------------

const PIT: readonly Corner[] = [
  [57.2, 7.5, 0],
  [57.6, 11, 9],
  [64, 19, 9],
  [64, 43.5, 12],
  [58, 53, 14],
  [55.6, 56.4, 0],
];
const pitLine = lineOf(rounded(world(PIT), false), false, 0.8);

/** The karts' places: nose to the lane, turned toward the way out. */
export const BAYS = { x: X + 67.35, z0: Z + 21.4, pitch: 2.3, yaw: -0.92 } as const;
/** The house's karts stand one behind the other along the pit wall. */
const HOUSE_PARK = { d: -1.55, z: [Z + 32.6, Z + 29.8, Z + 27] } as const;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Half its width: a little less at its ends, where it opens off the track. */
const pitHalf = (s: number) => 1.3 + 1.05 * smooth(0, 7, Math.min(s, pitLine.length - s));

export const PITLANE = {
  line: pitLine,
  length: pitLine.length,
  /** How far it reaches to the right of its middle line (the pit wall's side). */
  right: pitHalf,
  /** And to the left: wider where the karts stand. */
  left(s: number): number {
    const z = along(pitLine, s).z;
    return pitHalf(s) + 2.2 * (smooth(BAYS.z0 - 3.4, BAYS.z0 - 1.9, z) - smooth(BAYS.z0 + 9 * BAYS.pitch + 1.9, BAYS.z0 + 9 * BAYS.pitch + 3.4, z));
  },
} as const;

/** Kart n's place (1 to 10). */
export function bayOf(n: number): { x: number; z: number; yaw: number } {
  return { x: BAYS.x, z: BAYS.z0 + (n - 1) * BAYS.pitch, yaw: BAYS.yaw };
}

/** Where the house's kart i (0 to 2) stands. */
export function housePark(i: number): { x: number; z: number; yaw: number; s: number; d: number } {
  const s = project(pitLine, X + 64, HOUSE_PARK.z[i]!).s;
  const p = along(pitLine, s, HOUSE_PARK.d);
  return { x: p.x, z: p.z, yaw: p.yaw, s, d: HOUSE_PARK.d };
}

/** Where you stand when you get out of kart n: behind its place, on the lobby's side. */
export function outSpot(n: number): { x: number; z: number; yaw: number } {
  const b = bayOf(n);
  return { x: b.x + 2.3, z: b.z + 0.2, yaw: -Math.PI / 2 };
}

/** Is (x, z) within `reach` of the karts' places? */
export function pitPlace(x: number, z: number, reach: number): boolean {
  const z1 = BAYS.z0 + 9 * BAYS.pitch;
  const dz = Math.max(0, BAYS.z0 - z, z - z1);
  const dx = Math.abs(x - BAYS.x);
  return Math.sqrt(dx * dx + dz * dz) <= reach;
}

// --- the grid -------------------------------------------------------------------------------------------

/** From the line to the first kart's middle, and from one to the next. */
export const GRID_GAP = 1.6;
export const GRID_STEP = 2.7;
export function slotPose(i: number): { x: number; z: number; yaw: number; s: number; d: number } {
  const s = line.length - GRID_GAP - i * GRID_STEP;
  const d = i % 2 ? -1.5 : 1.5;
  const p = along(line, s, d);
  return { x: p.x, z: p.z, yaw: p.yaw, s, d };
}
