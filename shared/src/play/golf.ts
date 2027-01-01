// 2.2: mini golf on the Lucky Links floor: nine holes, the ball's roll on them, and a player's round.
// Like the bowling, the server rolls every putt and everyone watches the same one: fixed steps with
// nothing but + - * / and square roots, so a putt is only its direction, its speed and when it was
// hit. What moves on the course (the roulette ring, the reels, the windmill) goes by the clock.
//
// Each hole has a frame of its own, metres: the tee at 0, 0, x to the right, y down the hole.

import type { PlayEvent, PlayMsg } from './protocol.ts';

export type Pt = readonly [number, number];

/** A little over the real ones, so they can be seen from standing height. */
export const BALL_R = 0.026;
export const CUP_R = 0.066;
/** A putt's speed on the wire, cm/s. */
export const PUTT = { min: 15, max: 600 } as const;
/** Strokes on a hole before you pick the ball up. */
export const MAX_STROKES = 7;

export const GOLF_DT = 1 / 480;
/** Rolling drag (m/s²) on turf and in sand. */
const TURF = 0.9;
const SAND = 5.2;
/** What a slope does to a rolling ball: five sevenths of g. */
const PULL = 7;
/** How much a curb gives back, and how much speed along it a knock costs. */
const CURB = 0.74;
const SCRAPE = 0.96;
/** The fastest ball the cup takes, met in the middle (m/s). */
const CUP_V = 1.9;
/** No putt goes on longer (s). */
const LONGEST = 24;

const PI2 = 6.283185307179586;

/** Cosine and sine of a share of a full turn, worked out by hand: Math's own may differ in the last bit. */
export function turn(f: number): Pt {
  const u = f - Math.floor(f);
  const q = Math.floor(u * 4 + 0.5);
  const a = (u - q / 4) * PI2;
  const b = a * a;
  const s = a * (1 - (b / 6) * (1 - (b / 20) * (1 - (b / 42) * (1 - b / 72))));
  const c = 1 - (b / 2) * (1 - (b / 12) * (1 - (b / 30) * (1 - (b / 56) * (1 - b / 90))));
  return q === 1 ? [-s, c] : q === 2 ? [-c, -s] : q === 3 ? [s, -c] : [c, s];
}

/** A raised or sloping stretch: its height goes from h0 to h1 along y. Elsewhere the turf lies at 0. */
export interface Pad {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h0: number;
  h1: number;
}
/** A round rise (or dip, h below 0) from r1 out to r0 in the middle, with a crater `c` deep inside r0. */
export interface Mound {
  x: number;
  y: number;
  r0: number;
  r1: number;
  h: number;
  c: number;
}
/** Something round to bounce off. */
export interface Post {
  x: number;
  y: number;
  r: number;
  e: number;
}
/** A door across the way, shut from `from` to `to` of every `period` ms. */
export interface Gate {
  a: Pt;
  b: Pt;
  period: number;
  from: number;
  to: number;
}
/** In at a hole in the turf (if the ball isn't too fast), out somewhere else. */
export interface Pipe {
  x: number;
  y: number;
  r: number;
  max: number;
  out: Pt;
  v: Pt;
  secs: number;
}
/** A track that turns over once: in at (x, y) going up the hole, out at (x2, y2). Too slow and it rolls back. */
export interface Loop {
  x: number;
  y: number;
  half: number;
  x2: number;
  y2: number;
  r: number;
  need: number;
}
/** A ring standing on the turf and turning, with gaps in it. */
export interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  gaps: number;
  /** Half a gap, as a share of a turn. */
  half: number;
  period: number;
}
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Oval {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface Hole {
  name: string;
  par: number;
  /** One line on the card: what to do here. */
  tip: string;
  /** The tee in the world, and which way the hole runs: quarter turns of yaw (0 is +z, 1 is +x). */
  x: number;
  z: number;
  q: 0 | 1 | 2 | 3;
  /** The curb, all round, counted left from the bottom left corner. */
  edge: readonly Pt[];
  cup: Pt;
  pads?: readonly Pad[];
  mounds?: readonly Mound[];
  /** Solid things on the turf, by their outlines. */
  blocks?: readonly (readonly Pt[])[];
  rails?: readonly (readonly [Pt, Pt])[];
  posts?: readonly Post[];
  gates?: readonly Gate[];
  pipes?: readonly Pipe[];
  loop?: Loop;
  ring?: Ring;
  sand?: readonly Oval[];
  water?: readonly Box[];
}

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Points on a circle from one share of a turn to another. */
function arc(x: number, y: number, r: number, f0: number, f1: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const [c, s] = turn(f0 + ((f1 - f0) * i) / n);
    out.push([x + c * r, y + s * r]);
  }
  return out;
}

/** A square about a point, turned by the angle of a right triangle (c, s from its sides). */
export interface Die {
  x: number;
  y: number;
  c: number;
  s: number;
}
export const DIE = 0.6;
export const DICE: readonly Die[] = [
  { x: -0.42, y: 2.5, c: 12 / 13, s: 5 / 13 },
  { x: 0.56, y: 4.35, c: 15 / 17, s: -8 / 17 },
  { x: -0.28, y: 6.2, c: 4 / 5, s: 3 / 5 },
];
const dieAt = (d: Die): Pt[] => {
  const k = DIE / 2;
  return [[-k, -k], [k, -k], [k, k], [-k, k]].map(([a, b]) => [d.x + a! * d.c - b! * d.s, d.y + a! * d.s + b! * d.c] as const);
};

/** The slot machine's three doors, one open at a time. */
const REEL_MS = 1600;
const reel = (i: number): Gate => ({ a: [-0.8 + i * 0.6, 4.46], b: [-0.4 + i * 0.6, 4.46], period: 3 * REEL_MS, from: ((i + 1) * REEL_MS) % (3 * REEL_MS), to: i * REEL_MS + (i === 0 ? 3 * REEL_MS : 0) });

/** The windmill's four sails: one passes the door every `period` ms. */
export const SAILS = { period: 2100, n: 4 } as const;

export const HOLES: readonly Hole[] = [
  {
    name: 'Opening Bet',
    par: 2,
    tip: 'Bank it off the corner.',
    x: -186.6,
    z: -6.4,
    q: 2,
    edge: [[-1, -0.7], [1, -0.7], [1, 6.4], [-0.2, 7.6], [-4.3, 7.6], [-5, 6.9], [-5, 6.3], [-4.3, 5.6], [-1, 5.6]],
    cup: [-4.15, 6.6],
    posts: [{ x: -2.5, y: 6.02, r: 0.17, e: 0.9 }, { x: -2.9, y: 7.22, r: 0.17, e: 0.9 }],
  },
  {
    name: 'Roulette',
    par: 3,
    tip: 'Wait for a gap in the wheel.',
    x: -194,
    z: -13.2,
    q: 3,
    edge: [[-0.85, -0.7], [0.85, -0.7], ...arc(0, 8.2, 1.6, -0.1609, 0.6609, 20)],
    cup: [0, 8.2],
    ring: { x: 0, y: 8.2, r0: 0.72, r1: 0.86, gaps: 3, half: 0.062, period: 10_000 },
  },
  {
    name: 'High Roller',
    par: 3,
    tip: 'Hit it hard enough to go over the top.',
    x: -206.3,
    z: -13.2,
    q: 3,
    edge: [[-0.95, -0.7], [0.95, -0.7], [0.95, 9.4], [0.35, 10], [-0.35, 10], [-0.95, 9.4]],
    cup: [0.15, 8.75],
    pads: [{ x0: -1, y0: 5, x1: 1, y1: 6.8, h0: 0, h1: 0.45 }, { x0: -1, y0: 6.8, x1: 1, y1: 10, h0: 0.45, h1: 0.45 }],
    blocks: [[[-0.95, 2.9], [0.02, 3.9], [0.02, 4.1], [-0.95, 4.1]], [[0.95, 2.9], [0.95, 4.1], [0.34, 4.1], [0.34, 3.9]]],
    loop: { x: 0.18, y: 3.95, half: 0.16, x2: -0.18, y2: 4.16, r: 0.42, need: 3.25 },
  },
  {
    name: 'Loaded Dice',
    par: 3,
    tip: 'Round the dice, or off them.',
    x: -216.9,
    z: -9.2,
    q: 0,
    edge: [[-1.2, -0.7], [1.2, -0.7], [1.2, 7.9], [0.5, 8.6], [-0.5, 8.6], [-1.2, 7.9]],
    cup: [-0.3, 7.55],
    blocks: DICE.map(dieAt),
  },
  {
    name: 'Three Reels',
    par: 3,
    tip: 'One door is open at a time.',
    x: -216.9,
    z: 1.7,
    q: 0,
    edge: [[-0.95, -0.7], [0.95, -0.7], [0.95, 5.5], [1.15, 5.7], [1.15, 7.9], [0.45, 8.6], [-0.45, 8.6], [-1.15, 7.9], [-1.15, 5.7], [-0.95, 5.5]],
    cup: [0, 7.45],
    blocks: [box(-0.95, 4.4, -0.8, 5.5), box(-0.4, 4.4, -0.2, 5.5), box(0.2, 4.4, 0.4, 5.5), box(0.8, 4.4, 0.95, 5.5)],
    gates: [reel(0), reel(1), reel(2)],
  },
  {
    name: 'The River',
    par: 3,
    tip: 'Over the bridge. Water costs a stroke.',
    x: -215.4,
    z: 13.1,
    q: 1,
    edge: [[-1.1, -0.7], [1.1, -0.7], [1.1, 8.7], [0.4, 9.4], [-0.4, 9.4], [-1.1, 8.7]],
    cup: [-0.5, 8.1],
    pads: [{ x0: 0.08, y0: 3, x1: 0.72, y1: 4.25, h0: 0, h1: 0.1 }, { x0: 0.08, y0: 4.25, x1: 0.72, y1: 5.5, h0: 0.1, h1: 0 }],
    sand: [{ x: 0.56, y: 7.7, rx: 0.38, ry: 0.72 }],
    water: [{ x0: -1.1, y0: 3, x1: 0.08, y1: 5.5 }, { x0: 0.72, y0: 3, x1: 1.1, y1: 5.5 }],
  },
  {
    name: 'Windfall',
    par: 3,
    tip: 'Time it between the sails.',
    x: -203.5,
    z: 13.1,
    q: 1,
    edge: [[-1, -0.7], [1, -0.7], [1, 8.9], [0.3, 9.6], [-0.3, 9.6], [-1, 8.9]],
    cup: [0.3, 8.6],
    pads: [{ x0: -1, y0: 2.2, x1: 1, y1: 3.8, h0: 0, h1: 0.16 }, { x0: -1, y0: 3.8, x1: 1, y1: 6.1, h0: 0.16, h1: 0.16 }, { x0: -1, y0: 6.1, x1: 1, y1: 7.1, h0: 0.16, h1: 0 }],
    blocks: [box(-1, 4.5, -0.21, 5.9), box(0.21, 4.5, 1, 5.9)],
    gates: [{ a: [-0.21, 4.44], b: [0.21, 4.44], period: SAILS.period, from: SAILS.period * 0.83, to: SAILS.period * 0.17 }],
  },
  {
    name: 'House of Cards',
    par: 3,
    tip: 'Up the ramp. Pick a card, pick a hole.',
    x: -193,
    z: 8.5,
    q: 3,
    edge: [[-0.95, -0.7], [0.95, -0.7], [0.95, 9.5], [0.25, 10.2], [-0.25, 10.2], [-0.95, 9.5]],
    cup: [0, 8.35],
    pads: [{ x0: -1, y0: 2.2, x1: 1, y1: 4, h0: 0, h1: 0.5 }, { x0: -1, y0: 4, x1: 1, y1: 6.5, h0: 0.5, h1: 0.5 }],
    mounds: [-0.6, 0, 0.6].map((x) => ({ x, y: 5.45, r0: 0, r1: 0.25, h: -0.036, c: 0 })),
    blocks: [box(-0.95, 5.9, 0.95, 6.5)],
    rails: [
      [[-0.3, 4.9], [-0.3, 5.9]],
      [[0.3, 4.9], [0.3, 5.9]],
      [[-0.95, 4.9], [-0.77, 4.9]],
      [[-0.43, 4.9], [-0.17, 4.9]],
      [[0.17, 4.9], [0.43, 4.9]],
      [[0.77, 4.9], [0.95, 4.9]],
    ],
    pipes: [
      { x: -0.6, y: 5.45, r: 0.095, max: 3, out: [-0.6, 6.56], v: [0, 2.35], secs: 0.9 },
      { x: 0, y: 5.45, r: 0.095, max: 3, out: [0, 6.56], v: [0, 2.05], secs: 0.9 },
      { x: 0.6, y: 5.45, r: 0.095, max: 3, out: [0.6, 6.56], v: [0, 1.6], secs: 0.9 },
    ],
    sand: [{ x: 0.55, y: 7.75, rx: 0.3, ry: 0.5 }],
  },
  {
    name: 'Jackpot',
    par: 4,
    tip: 'Up the volcano and into the crater.',
    x: -209.6,
    z: 8,
    q: 2,
    edge: [[-0.9, -0.7], [0.9, -0.7], ...arc(0, 6.3, 2.9, -0.1997, 0.6997, 28)],
    cup: [0, 6.3],
    mounds: [{ x: 0, y: 6.3, r0: 0.6, r1: 2.1, h: 0.56, c: 0.15 }],
  },
];

const FWD: readonly Pt[] = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** A point of a hole's frame in the world (x, z). */
export function holeToWorld(h: number, x: number, y: number): { x: number; z: number } {
  const o = HOLES[h]!;
  const [fx, fz] = FWD[o.q]!;
  // (to the right of a yaw: -x when it looks along +z)
  return { x: o.x + y * fx - x * fz, z: o.z + y * fz + x * fx };
}

/** The other way: a place in the world in a hole's frame. */
export function worldToHole(h: number, wx: number, wz: number): { x: number; y: number } {
  const o = HOLES[h]!;
  const [fx, fz] = FWD[o.q]!;
  const dx = wx - o.x;
  const dz = wz - o.z;
  return { x: -dx * fz + dz * fx, y: dx * fx + dz * fz };
}

/** How high the turf lies at a point of a hole. */
export function turfAt(h: Hole, x: number, y: number): number {
  let up = 0;
  for (const p of h.pads ?? [])
    if (x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1) {
      up = p.h0 + ((p.h1 - p.h0) * (y - p.y0)) / (p.y1 - p.y0);
      break;
    }
  for (const m of h.mounds ?? []) {
    const d = Math.sqrt((x - m.x) * (x - m.x) + (y - m.y) * (y - m.y));
    if (d >= m.r1) continue;
    up += d >= m.r0 ? (m.h * (m.r1 - d)) / (m.r1 - m.r0) : m.h - (m.c * (m.r0 - d)) / m.r0;
  }
  return up;
}

/** Whether a door is shut at a moment (ms). */
export function gateShut(g: Gate, ms: number): boolean {
  const p = ms % g.period;
  return g.from <= g.to ? p >= g.from && p < g.to : p >= g.from || p < g.to;
}

const inOval = (o: Oval, x: number, y: number) => ((x - o.x) * (x - o.x)) / (o.rx * o.rx) + ((y - o.y) * (y - o.y)) / (o.ry * o.ry) < 1;

/** What a hole's walls are, as straight pieces (worked out once). */
const WALLS = new WeakMap<Hole, number[]>();
function wallsOf(h: Hole): number[] {
  let w = WALLS.get(h);
  if (!w) {
    w = [];
    for (const ring of [h.edge, ...(h.blocks ?? [])])
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!;
        const b = ring[(i + 1) % ring.length]!;
        w.push(a[0], a[1], b[0], b[1]);
      }
    for (const [a, b] of h.rails ?? []) w.push(a[0], a[1], b[0], b[1]);
    WALLS.set(h, w);
  }
  return w;
}

/** A putt: which way (a whole-number vector), how hard (cm/s), and when the ball is struck (server ms). */
export interface Putt {
  dx: number;
  dy: number;
  v: number;
  t: number;
}

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

/** `t` is checked where the clock is known (golfAct). */
export function parsePutt(m: Record<string, unknown>): Putt | null {
  const { x, y, v, t } = m;
  if (!int(x, -1000, 1000) || !int(y, -1000, 1000) || !int(v, PUTT.min, PUTT.max) || !int(t, 0, Number.MAX_SAFE_INTEGER)) return null;
  return x * x + y * y < 10_000 ? null : { dx: x, dy: y, v, t };
}

/** What a ball did last, for its sounds: how hard it met a curb, and so on. */
export type Knock = 'curb' | 'post' | 'gate' | 'lip' | 'pipe' | 'out' | 'loop';

export class GolfSim {
  /** Steps done. */
  n = 0;
  x: number;
  y: number;
  vx: number;
  vy: number;
  end: 'cup' | 'water' | 'rest' | null = null;
  /** On its way through a pipe or round the loop: how far along (s), how long it takes, how it comes out. */
  ride: { kind: 'pipe' | 'loop'; i: number; t: number; secs: number; x: number; y: number; vx: number; vy: number; back: boolean; top: number } | null = null;
  /** The last knock, and the step it came at. */
  knock: { kind: Knock; v: number; n: number } | null = null;
  private lip = false;
  readonly hole: Hole;
  readonly putt: Putt;
  private readonly walls: number[];

  constructor(hole: Hole, x: number, y: number, putt: Putt) {
    this.hole = hole;
    this.putt = putt;
    this.x = x;
    this.y = y;
    const d = Math.sqrt(putt.dx * putt.dx + putt.dy * putt.dy);
    const v = putt.v / 100;
    this.vx = (putt.dx / d) * v;
    this.vy = (putt.dy / d) * v;
    this.walls = wallsOf(hole);
  }

  get secs(): number {
    return this.n / 480;
  }

  /** The clock at this step, whole ms. */
  get ms(): number {
    return this.putt.t + Math.floor((this.n * 25) / 12);
  }

  /** One step; false once the ball lies still (or in the cup, or in the water). */
  step(): boolean {
    if (this.end) return false;
    const h = this.hole;
    const dt = GOLF_DT;
    this.n++;
    if (this.ride) {
      const r = this.ride;
      r.t += dt;
      if (r.t < r.secs) return true;
      this.ride = null;
      this.x = r.x;
      this.y = r.y;
      this.vx = r.vx;
      this.vy = r.vy;
      this.hit('out', Math.sqrt(r.vx * r.vx + r.vy * r.vy));
      return true;
    }

    // the slope under it, and what it rolls on
    let ax = 0;
    let ay = 0;
    for (const p of h.pads ?? [])
      if (this.x >= p.x0 && this.x <= p.x1 && this.y >= p.y0 && this.y <= p.y1) {
        ay = (-PULL * (p.h1 - p.h0)) / (p.y1 - p.y0);
        break;
      }
    for (const m of h.mounds ?? []) {
      const dx = this.x - m.x;
      const dy = this.y - m.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= m.r1 * m.r1 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const k = d >= m.r0 ? (PULL * m.h) / (m.r1 - m.r0) : (-PULL * m.c) / m.r0;
      ax += (k * dx) / d;
      ay += (k * dy) / d;
    }
    let drag = TURF;
    for (const s of h.sand ?? []) if (inOval(s, this.x, this.y)) drag = SAND;
    this.vx += ax * dt;
    this.vy += ay * dt;
    let v = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (v <= drag * dt) {
      this.vx = this.vy = v = 0;
      if (ax * ax + ay * ay <= drag * drag || this.n >= LONGEST * 480) return this.stop('rest');
    } else {
      const k = (v - drag * dt) / v;
      this.vx *= k;
      this.vy *= k;
      v *= k;
    }
    if (this.n >= LONGEST * 480) return this.stop('rest');
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // curbs and everything straight
    const w = this.walls;
    for (let i = 0; i < w.length; i += 4) this.wall(w[i]!, w[i + 1]!, w[i + 2]!, w[i + 3]!, 0, 0, CURB, 'curb');
    for (const p of h.posts ?? []) {
      const dx = this.x - p.x;
      const dy = this.y - p.y;
      const d2 = dx * dx + dy * dy;
      const r = p.r + BALL_R;
      if (d2 >= r * r || d2 === 0) continue;
      const d = Math.sqrt(d2);
      this.x = p.x + (dx / d) * r;
      this.y = p.y + (dy / d) * r;
      this.bounce(dx / d, dy / d, 0, 0, p.e, 'post');
    }
    for (const g of h.gates ?? []) if (gateShut(g, this.ms)) this.wall(g.a[0], g.a[1], g.b[0], g.b[1], 0, 0, 0.5, 'gate');
    if (h.ring) this.around(h.ring);

    // in the water
    for (const b of h.water ?? []) if (this.x > b.x0 && this.x < b.x1 && this.y > b.y0 && this.y < b.y1) return this.stop('water');

    // down a pipe, or into the loop
    v = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    for (let i = 0; i < (h.pipes?.length ?? 0); i++) {
      const p = h.pipes![i]!;
      const dx = this.x - p.x;
      const dy = this.y - p.y;
      if (dx * dx + dy * dy < p.r * p.r * 0.7 && v < p.max) {
        this.ride = { kind: 'pipe', i, t: 0, secs: p.secs, x: p.out[0], y: p.out[1], vx: p.v[0], vy: p.v[1], back: false, top: 0 };
        this.hit('pipe', v);
        return true;
      }
    }
    const l = h.loop;
    if (l && this.vy > 0 && this.y >= l.y && this.y < l.y + 0.1 && this.x > l.x - l.half && this.x < l.x + l.half) {
      // fast enough and it goes over; else up as far as it gets, and back down again
      const over = v >= l.need;
      const top = over ? 1 : (v * v) / (l.need * l.need);
      const secs = over ? (PI2 * l.r) / (v * 0.72) : 0.35 + 0.75 * top;
      this.ride = { kind: 'loop', i: 0, t: 0, secs, x: over ? l.x2 : this.x, y: over ? l.y2 : l.y - 0.01, vx: over ? this.vx * 0.3 : this.vx * 0.3, vy: over ? v * 0.94 : -v * 0.8, back: !over, top };
      this.hit('loop', v);
      return true;
    }

    // the cup
    const cx = h.cup[0] - this.x;
    const cy = h.cup[1] - this.y;
    if (cx * cx + cy * cy < CUP_R * CUP_R) {
      if (!this.lip) {
        // how far off its middle the ball would pass decides how fast it may be
        const off = v > 0 ? (cx * this.vy - cy * this.vx) / v / CUP_R : 0;
        const k = 1 - off * off;
        if (v <= CUP_V * Math.sqrt(k > 0.04 ? k : 0.04)) return this.stop('cup');
        // round the lip and out again: it turns toward the side the cup was on, and is slower for it
        this.lip = true;
        const t = off * 0.55;
        const nx = this.vx + this.vy * t;
        const ny = this.vy - this.vx * t;
        const f = (v * 0.78) / Math.sqrt(nx * nx + ny * ny);
        this.vx = nx * f;
        this.vy = ny * f;
        this.hit('lip', v);
      } else if (v < 0.5) return this.stop('cup');
    } else this.lip = false;
    return true;
  }

  private stop(end: 'cup' | 'water' | 'rest'): false {
    this.end = end;
    return false;
  }

  private hit(kind: Knock, v: number): void {
    this.knock = { kind, v, n: this.n };
  }

  /** Off a surface with this normal, which may itself be moving. */
  private bounce(nx: number, ny: number, wx: number, wy: number, e: number, kind: Knock): void {
    const into = (this.vx - wx) * nx + (this.vy - wy) * ny;
    if (into >= 0) return;
    const tx = this.vx - wx - into * nx;
    const ty = this.vy - wy - into * ny;
    this.vx = wx + tx * SCRAPE - into * e * nx;
    this.vy = wy + ty * SCRAPE - into * e * ny;
    this.hit(kind, -into);
  }

  private wall(ax: number, ay: number, bx: number, by: number, wx: number, wy: number, e: number, kind: Knock): void {
    const ex = bx - ax;
    const ey = by - ay;
    let k = ((this.x - ax) * ex + (this.y - ay) * ey) / (ex * ex + ey * ey);
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const dx = this.x - (ax + ex * k);
    const dy = this.y - (ay + ey * k);
    const d2 = dx * dx + dy * dy;
    if (d2 >= BALL_R * BALL_R || d2 === 0) return;
    const d = Math.sqrt(d2);
    this.x = ax + ex * k + (dx / d) * BALL_R;
    this.y = ay + ey * k + (dy / d) * BALL_R;
    this.bounce(dx / d, dy / d, wx, wy, e, kind);
  }

  /** The turning ring: round on the outside and the inside, and the ends of its pieces at the gaps. */
  private around(r: Ring): void {
    const dx = this.x - r.x;
    const dy = this.y - r.y;
    const d2 = dx * dx + dy * dy;
    const out = r.r1 + BALL_R;
    const inn = r.r0 - BALL_R;
    if (d2 >= out * out || d2 <= inn * inn) return;
    const d = Math.sqrt(d2);
    const ux = dx / d;
    const uy = dy / d;
    const f = (this.ms % r.period) / r.period;
    const open = turn(r.half)[0];
    let gap = -1;
    for (let i = 0; i < r.gaps; i++) {
      const [c, s] = turn(f + i / r.gaps);
      if (c * ux + s * uy > open) gap = i;
    }
    // (how fast the ring moves where the ball is)
    const w = PI2 / (r.period / 1000);
    if (gap < 0) {
      const outside = d > (r.r0 + r.r1) / 2;
      const to = outside ? out : inn;
      this.x = r.x + ux * to;
      this.y = r.y + uy * to;
      const k = outside ? 1 : -1;
      // (only a little of its turning rubs off)
      this.bounce(ux * k, uy * k, -uy * d * w * 0.3, ux * d * w * 0.3, CURB, 'curb');
      return;
    }
    for (const side of [-r.half, r.half]) {
      const [c, s] = turn(f + gap / r.gaps + side);
      this.wall(r.x + c * r.r0, r.y + s * r.r0, r.x + c * r.r1, r.y + s * r.r1, -s * d * w, c * d * w, CURB, 'curb');
    }
  }
}

/** A whole putt, as the server works it out. */
export function rollPutt(h: number, x: number, y: number, p: Putt): { end: 'cup' | 'water' | 'rest'; x: number; y: number; secs: number } {
  const s = new GolfSim(HOLES[h]!, x, y, p);
  while (s.step());
  return { end: s.end!, x: s.x, y: s.y, secs: s.secs };
}

// --- a player's round ------------------------------------------------------------------------------

/** One player's round of nine: the station `golf:<their account>`. It can start at any tee. */
export interface Round {
  /** The account, or 0 before they've teed off. */
  id: number;
  name: string;
  /** Which ball (BALLS). */
  c: number;
  /** The hole being played, 0-8, and how many are done. */
  h: number;
  done: number;
  /** Strokes on each hole; 0 is not played yet. */
  card: number[];
  /** Strokes on this one so far, and where the ball lies. */
  n: number;
  x: number;
  y: number;
  /** The ball is rolling until then, server ms. */
  until: number;
  over: boolean;
}

/** A putt: the stroke starts at `at`, the ball leaves at p.t. */
export interface PuttEvent {
  k: 'putt';
  at: number;
  h: number;
  /** Where it was hit from. */
  x: number;
  y: number;
  p: Putt;
  /** Which stroke on this hole. */
  n: number;
  end: 'cup' | 'water' | 'rest';
  /** What the hole came to, once it's done with (holed out, or picked up), else 0. */
  got: number;
  secs: number;
}

/** The putter's swing before it meets the ball (ms). */
export const SWING_MS = 520;
/** The balls at the clubhouse, by colour. */
export const BALLS = ['#ff6f5e', '#ffd25a', '#fff6e6', '#35c9b4', '#5f8cff', '#ff8fc0', '#9be15d', '#ff9a3c'] as const;

export const freshRound = (): Round => ({ id: 0, name: '', c: 0, h: 0, done: 0, card: [0, 0, 0, 0, 0, 0, 0, 0, 0], n: 0, x: 0, y: 0, until: 0, over: false });

export const PAR = HOLES.reduce((n, h) => n + h.par, 0);
export const strokes = (card: readonly number[]): number => card.reduce((n, v) => n + v, 0);

export interface GolfCtx {
  /** Whose round it is (the number in the station's id). */
  owner: number;
  id: number;
  name: string;
  now: number;
  emit: (e: PlayEvent) => void;
  /** A finished round's strokes. */
  score: (id: number, strokes: number) => void;
}

/** Someone does something in a round; a refusal comes back in words. */
export function golfAct(s: Round, m: PlayMsg, c: GolfCtx): string | null {
  if (c.owner !== c.id) return 'That’s someone else’s ball.';
  if (m.k === 'tee') {
    if (!int(m.h, 0, HOLES.length - 1) || !int(m.c, 0, BALLS.length - 1)) return null;
    if (s.id && !s.over) return null;
    Object.assign(s, freshRound(), { id: c.id, name: c.name, c: m.c, h: m.h });
    return null;
  }
  if (!s.id) return 'Start at a tee first.';
  if (m.k === 'leave') {
    golfLeave(s);
    return null;
  }
  if (m.k !== 'putt' || s.over) return null;
  const p = parsePutt(m);
  // (hit again before the ball has stopped: a late tap, not worth a word)
  if (!p || c.now < s.until - 400) return null;
  // the moment it was hit, as the player's screen had it, if that can be right
  p.t = Math.min(c.now + SWING_MS + 500, Math.max(c.now - 250, s.until, p.t));
  const r = rollPutt(s.h, s.x, s.y, p);
  const e: PuttEvent = { k: 'putt', at: p.t - SWING_MS, h: s.h, x: s.x, y: s.y, p, n: s.n + 1, end: r.end, got: 0, secs: r.secs };
  s.n += r.end === 'water' ? 2 : 1;
  s.until = Math.round(p.t + r.secs * 1000);
  // (in the water the ball goes back to where it was hit from)
  if (r.end === 'rest') {
    s.x = r.x;
    s.y = r.y;
  }
  if (r.end === 'cup' || s.n >= MAX_STROKES) {
    e.got = Math.min(s.n, MAX_STROKES);
    s.card[s.h] = e.got;
    s.done++;
    s.over = s.done >= HOLES.length;
    s.h = s.over ? s.h : (s.h + 1) % HOLES.length;
    s.n = s.x = s.y = 0;
    if (s.over) c.score(s.id, strokes(s.card));
  }
  c.emit(e as unknown as PlayEvent);
  return null;
}

/** Off the course: the round is over and forgotten. */
export function golfLeave(s: Round): boolean {
  if (!s.id) return false;
  Object.assign(s, freshRound());
  return true;
}
