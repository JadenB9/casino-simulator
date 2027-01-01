// 2.2: the Pool Deck's things to do, as the floor server and every client work them out: the pool
// itself (where the water is and how deep), the water slide, dives off the springboard and what the
// judges give them, and the beach ball. Metres; the deck is at 0, the water a hand below it.
// Nothing here is money. Only + - * / and sqrt where both sides must come to the same number.

import { intOf, type PlayEvent, type PlayMsg } from './protocol.ts';

/** The pool: an infinity edge to the west, steps and a beach on the east, deep under the board. */
export const POOL = {
  x0: -214.8,
  x1: -199.5,
  z0: 61.5,
  z1: 79.5,
  water: -0.12,
  /** The steps down from the east side: how wide and how deep each is. */
  step: 0.5,
  steps: [0.3, 0.52, 0.74],
  /** The floor past the steps, the swimming end, and the hopper under the board. */
  from: 1.5,
  flat: 6,
  swim: 1.55,
  deep: 3.5,
} as const;

const ramp = (v: number, a: number, b: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** How far down the pool's floor is at a point (m, 0 on the deck). */
export function poolDepth(x: number, z: number): number {
  const P = POOL;
  if (x <= P.x0 || x >= P.x1 || z <= P.z0 || z >= P.z1) return 0;
  const u = P.x1 - x;
  if (u < P.from) return P.steps[Math.min(P.steps.length - 1, Math.floor(u / P.step))]!;
  const last = P.steps[P.steps.length - 1]!;
  const slope = last + (P.swim - last) * Math.min(1, (u - P.from) / (P.flat - P.from));
  return slope + (P.deep - slope) * ramp(u, 3.2, 6) * ramp(z, 72, 67.5);
}

/** Where a pool floor is this deep you swim rather than wade (m). */
export const SWIM_DEPTH = 1.3;
/** A swimmer's own feet hang this far under the deck: the water up to the shoulders. */
export const FLOATS = 1.4;

/** How high someone in the pool (or on the deck) stands at a point (m). */
export function deckHeight(x: number, z: number): number {
  return 0 - Math.min(FLOATS, poolDepth(x, z));
}

// --- the slide and the springboard --------------------------------------------------------------------

/** The slide's tower: its platform, and the stairs up to it from the east. */
export const TOWER = { x0: -202.6, x1: -200.4, z0: 56.7, z1: 58.7, top: 4.5, stairs: { x0: -200.4, x1: -195, z0: 56.7, z1: 57.9 } } as const;
/** The springboard's stand, its stairs from the west, and the board out over the deep end. */
export const BOARD = { x: -205.5, top: 3, stand: { x0: -206.1, x1: -204.9, z0: 58.9, z1: 60.5 }, stairs: { x0: -209.9, x1: -206.1, z0: 59.1, z1: 60.1 }, rails: 61.7, tip: 63.3, w: 0.52 } as const;

/** Where a slide starts and ends, and how long it takes (the client draws the way between). */
export const SLIDE = { ms: 6400, gap: 1700, start: { x: -202.3, z: 57.6 }, end: { x: -211.1, z: 64.2 } } as const;

/** How high the deck's stairs and platforms are under a point, or null for none there. */
export function deckStairs(x: number, z: number): number | null {
  const inside = (r: { x0: number; x1: number; z0: number; z1: number }) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  if (inside(TOWER)) return TOWER.top;
  if (inside(TOWER.stairs)) return (TOWER.top * (TOWER.stairs.x1 - x)) / (TOWER.stairs.x1 - TOWER.stairs.x0);
  if (inside(BOARD.stand)) return BOARD.top;
  if (inside(BOARD.stairs)) return (BOARD.top * (x - BOARD.stairs.x0)) / (BOARD.stairs.x1 - BOARD.stairs.x0);
  // (between its rails, and then out over the water on nothing but the board)
  if (z > BOARD.stand.z1 && z <= BOARD.tip && Math.abs(x - BOARD.x) <= (z < BOARD.rails ? 0.46 : BOARD.w / 2 + 0.05)) return BOARD.top;
  return null;
}

/** How high the ground is anywhere on the deck floor: the stairs, the deck, the pool. */
export const poolGround = (x: number, z: number): number => deckStairs(x, z) ?? deckHeight(x, z);

/** A dive, in its own time (a little slower than the world's, so there's time to play it). */
export const DIVE = {
  g: 6.2,
  /** Off the board: the least, and what a full spring adds (m/s). */
  up: 2.5,
  more: 2.8,
  /** How fast a stretched body goes over, and a tucked one (radians a second). */
  slow: 1.2,
  fast: 8.4,
  /** How far a dive carries out from the tip (m). */
  out: 2.1,
  /** The middle of a body over its feet, and the same over the water as its hands or toes go in (m). */
  middle: 0.9,
  enter: 0.95,
  best: [640, 860],
} as const;

/** A spring's speed up, from how hard it was pressed (0-1000): past the best of it some is lost. */
export function diveUp(p: number): number {
  const k = Math.min(1000, Math.max(0, p)) / 1000;
  const top = DIVE.best[1] / 1000;
  return DIVE.up + DIVE.more * (k <= top ? k / top : 1 - (k - top) * 3.2);
}

/** How long a dive is in the air (s). */
export function diveAir(p: number): number {
  const v = diveUp(p);
  const fall = BOARD.top + DIVE.middle - (POOL.water + DIVE.enter);
  return (v + Math.sqrt(v * v + 2 * DIVE.g * fall)) / DIVE.g;
}

/** Where the body is `t` seconds into a dive: out from the tip, and its feet's height standing (m). */
export function diveAt(p: number, t: number): { out: number; y: number } {
  const T = diveAir(p);
  return { out: (DIVE.out * Math.min(t, T)) / T, y: BOARD.top + diveUp(p) * t - (DIVE.g * t * t) / 2 };
}

/** How long it has been tucked by `t` (s); `tucks` are its starts and ends in turn, ms. */
export function tucked(tucks: readonly number[], t: number): number {
  let sum = 0;
  for (let i = 0; i < tucks.length; i += 2) {
    const a = tucks[i]! / 1000;
    const b = (tucks[i + 1] ?? Infinity) / 1000;
    if (t > a) sum += Math.min(t, b) - a;
  }
  return sum;
}

/** How far over it has gone (radians). */
export const diveTurn = (tucks: readonly number[], t: number): number => DIVE.slow * t + (DIVE.fast - DIVE.slow) * tucked(tucks, t);

const PI = 3.141592653589793;
/** What each half turn is worth: a plain jump, a dive, a somersault, one and a half ... */
const WORTH = [1, 1.6, 2.1, 2.7, 3.2, 3.9, 4.6];
const HALVES = ['Pencil jump', 'Dive', 'Somersault', 'One and a half', 'Double somersault', 'Two and a half', 'Triple somersault'];

export type DiveWay = 'front' | 'back' | 'bomb';

export interface Judged {
  /** Half turns done. */
  halves: number;
  name: string;
  /** The three judges, in halves of a point (0-20). */
  marks: [number, number, number];
  /** Their sum times what it's worth. */
  points: number;
  /** How straight it went in, 0-1. */
  clean: number;
}

/** What the judges say. `r` (three numbers in [0,1)) is how each of them saw it. */
export function judge(way: DiveWay, p: number, tucks: readonly number[], r: readonly [number, number, number]): Judged {
  const T = diveAir(p);
  if (way === 'bomb') {
    // a cannonball: how big a splash
    const high = (diveUp(p) - DIVE.up) / DIVE.more;
    const marks = r.map((v) => Math.round((6 + 3.4 * high + (v - 0.5)) * 2)) as Judged['marks'];
    return { halves: 0, name: 'Cannonball', marks, points: Math.round(((marks[0] + marks[1] + marks[2]) / 2) * 1.2), clean: high };
  }
  const turn = diveTurn(tucks, T);
  const halves = Math.min(WORTH.length - 1, Math.round(turn / PI));
  const off = Math.abs(turn - halves * PI) / (PI / 2);
  const clean = Math.max(0, 1 - off * 1.05);
  const base = 10 * (1 - (1 - clean) * (1 - clean) * 1.15) - (diveUp(p) < DIVE.up + DIVE.more * 0.35 ? 0.7 : 0);
  const marks = r.map((v) => Math.min(20, Math.max(0, Math.round((base + (v - 0.55) * 1.2) * 2)))) as Judged['marks'];
  const worth = WORTH[halves]! + (way === 'back' ? 0.2 : 0);
  const name = `${way === 'back' && halves ? 'Back ' : ''}${way === 'back' && halves ? HALVES[halves]!.toLowerCase() : HALVES[halves]!}`;
  return { halves, name, marks, points: Math.round(((marks[0] + marks[1] + marks[2]) / 2) * worth), clean };
}

/** Who is on the springboard, and the last dive's marks for the board by the pool. */
export interface BoardState {
  p: { id: number; name: string } | null;
  last: { name: string; dive: string; marks: number[]; points: number } | null;
}
export const freshBoard = (): BoardState => ({ p: null, last: null });

export interface DeckCtx {
  id: number;
  name: string;
  now: number;
  pos: { x: number; z: number };
  rnd: () => number;
  emit: (e: PlayEvent) => void;
  score: (board: string, id: number, v: number) => void;
}

const WAYS: readonly DiveWay[] = ['front', 'back', 'bomb'];

export function boardAct(s: BoardState, m: PlayMsg, c: DeckCtx): string | null {
  if (m.k === 'up') {
    if (s.p && s.p.id !== c.id) return `${s.p.name} is on the board. You're next.`;
    s.p = { id: c.id, name: c.name };
    c.emit({ k: 'up', at: c.now });
    return null;
  }
  if (s.p?.id !== c.id) return 'Step onto the board first.';
  if (m.k === 'down') {
    s.p = null;
    c.emit({ k: 'down', at: c.now });
    return null;
  }
  if (m.k !== 'dive') return 'That can’t be done here.';
  const p = intOf(m, 'p', 0, 1000);
  const way = WAYS[intOf(m, 'd', 0, 2) ?? -1];
  if (p === null || !way) return 'That wasn’t a dive.';
  const T = diveAir(p) * 1000;
  const tucks: number[] = [];
  for (const key of ['a', 'b', 'c', 'e', 'f', 'g']) {
    const v = intOf(m, key, 0, 4000);
    if (v === null) break;
    if (v < (tucks.at(-1) ?? 0) || v > T + 60) return 'That wasn’t a dive.';
    tucks.push(v);
  }
  if (tucks.length % 2) tucks.push(Math.round(T));
  const j = judge(way, p, way === 'bomb' ? [] : tucks, [c.rnd(), c.rnd(), c.rnd()]);
  s.p = null;
  s.last = { name: c.name, dive: j.name, marks: j.marks, points: j.points };
  c.emit({ k: 'dive', at: c.now, name: c.name, p, way, tucks, ...{ dive: j.name, marks: j.marks, points: j.points, clean: Math.round(j.clean * 100) } });
  c.score('dive', c.id, j.points);
  return null;
}

export function boardLeave(s: BoardState, c: DeckCtx): boolean {
  if (s.p?.id !== c.id) return false;
  s.p = null;
  c.emit({ k: 'down', at: c.now });
  return true;
}

/** Who is on the slide, each from when. */
export interface SlideState {
  r: { id: number; at: number }[];
}
export const freshSlide = (): SlideState => ({ r: [] });

export function slideAct(s: SlideState, m: PlayMsg, c: DeckCtx): string | null {
  if (m.k !== 'go') return 'That can’t be done here.';
  s.r = s.r.filter((r) => c.now < r.at + SLIDE.ms);
  if (s.r.some((r) => r.id === c.id)) return 'You’re on it already.';
  if (s.r.length > 4) return 'The slide is full. Give it a moment.';
  // one after the other, never into the back of someone
  const at = Math.max(c.now, ...s.r.map((r) => r.at + SLIDE.gap));
  s.r.push({ id: c.id, at });
  c.emit({ k: 'go', at });
  return null;
}

// --- the beach ball ------------------------------------------------------------------------------------

export const BALL = { r: 0.3, g: 3.4, drag: 0.55, reach: 1.1, every: 260, fast: 700 } as const;

/** The ball from its last knock: where (cm), how fast (cm/s), when (server ms). */
export interface BallState {
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  vy: number;
  at: number;
}
export const freshBall = (): BallState => ({ x: -20_600, z: 7_500, y: 0, vx: 20, vz: -12, vy: 0, at: 0 });

const fold = (v: number, lo: number, hi: number) => {
  const w = hi - lo;
  let k = (v - lo) % (2 * w);
  if (k < 0) k += 2 * w;
  return lo + (k <= w ? k : 2 * w - k);
};

/** Where the ball is `t` seconds after a knock (m; y over the water): up and over, then drifting, off the pool's sides. */
export function ballAt(s: BallState, t: number): { x: number; z: number; y: number; flying: boolean } {
  const h = s.y / 100;
  const up = s.vy / 100;
  const land = (up + Math.sqrt(up * up + 2 * BALL.g * h)) / BALL.g;
  const air = Math.min(t, land);
  const drift = Math.max(0, t - land);
  // (drifting it slows: v / (1 + drag t))
  const gone = air + Math.log(1 + BALL.drag * 3 * drift) / (BALL.drag * 3);
  const P = POOL;
  const r = BALL.r + 0.05;
  const x = fold(s.x / 100 + (s.vx / 100) * gone, P.x0 + r, P.x1 - P.from - r);
  const z = fold(s.z / 100 + (s.vz / 100) * gone, P.z0 + r, P.z1 - r);
  return { x, z, y: Math.max(0, h + up * air - (BALL.g * air * air) / 2), flying: t < land };
}

export function ballAct(s: BallState, m: PlayMsg, c: DeckCtx): string | null {
  const P = POOL;
  const x = intOf(m, 'x', P.x0 * 100, P.x1 * 100);
  const z = intOf(m, 'z', P.z0 * 100, P.z1 * 100);
  const y = intOf(m, 'y', 0, 400);
  const vx = intOf(m, 'vx', -BALL.fast, BALL.fast);
  const vz = intOf(m, 'vz', -BALL.fast, BALL.fast);
  const vy = intOf(m, 'vy', 0, BALL.fast);
  if (m.k !== 'hit' || x === null || z === null || y === null || vx === null || vz === null || vy === null) return 'That can’t be done here.';
  // (two at it at once: the first has it, the other hears where it went)
  if (c.now - s.at < BALL.every) return null;
  Object.assign(s, { x, z, y, vx, vz, vy, at: c.now });
  c.emit({ k: 'hit', at: c.now });
  return null;
}
