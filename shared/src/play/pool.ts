// 2.2: eight-ball on a seven-foot-and-a-bit table: how the balls run, and the rules as friends play
// them. The server plays every shot (server/src/floor/play/stations.ts) and everyone at the table
// plays the same shot again on their own screen: nothing here but + - * / and square roots, so it
// comes out the same everywhere, to the last bit.
//
// Table frame, metres: x along its length (the break comes from -x), y across it.

import type { PlayEvent, PlayMsg } from './protocol.ts';

/** Half the playing surface, a ball, and the pockets' mouths (c: how far a corner's reaches along each rail; m: half a side's). */
export const POOL = { L: 1.27, W: 0.635, r: 0.028575, c: 0.083, m: 0.066, jaw: 0.01, spot: 0.635 } as const;
const { L, W, r: R } = POOL;
/** Positions on the wire and in the state: hundredths of a millimetre. */
export const UNIT = 100_000;
/** All sixteen on the table (bit 0 the cue ball, 1-7 solids, 8, 9-15 stripes). */
export const FULL = 0xffff;
const SOLIDS = 0b11111110;
const STRIPES = 0b1111111000000000;
const EIGHT = 1 << 8;

const DT = 1 / 120;
/** How hard the cloth holds a ball: always, and the more the faster it goes. */
const DRAG = 0.17;
const DRAG_V = 0.11;
const E_BALL = 0.95;
/** Balls this near each other are packed; how hard one pushes back when squeezed, and the steps that's worked out in (s). */
const PACK = R * 2 + 0.0006;
const STIFF = 3.2e9;
const TINY = 6e-6;
const E_RAIL = 0.76;
const STOP = 0.012;
/** A shot is over by then, whatever is still creeping about (s). */
const MOST_S = 24;

/** A shot on the wire: which way (any two whole numbers), how hard (1-1000), follow (+) or draw (-), side; where the cue ball is put, when it's in hand. */
export interface Shot {
  dx: number;
  dy: number;
  p: number;
  f: number;
  e: number;
  x?: number;
  y?: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  on: boolean;
}

/** Something to hear or see in a shot: two balls met, a rail, a pocket (which). */
export interface Knock {
  t: number;
  k: 'ball' | 'rail' | 'pot';
  /** The ball, and for two that met the other one. */
  a: number;
  b: number;
  /** How hard, m/s. */
  v: number;
}

/** The six pockets' middles, from the far left corner (-x, -y) along that side and back. */
export const POCKETS: readonly (readonly [number, number])[] = [
  [-L - 0.032, -W - 0.032],
  [0, -W - 0.052],
  [L + 0.032, -W - 0.032],
  [L + 0.032, W + 0.032],
  [0, W + 0.052],
  [-L - 0.032, W + 0.032],
];

/** The rubber's ends beside the pockets, as small posts a ball can rattle on. */
const JAWS: readonly (readonly [number, number])[] = (() => {
  const j = POOL.jaw;
  const out: [number, number][] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      out.push([sx * (L - POOL.c), sy * (W + j)], [sx * (L + j), sy * (W - POOL.c)], [sx * POOL.m, sy * (W + j)]);
    }
  return out;
})();

export const speedOf = (p: number): number => {
  const k = p / 1000;
  return 0.35 + 1.6 * k + 7.5 * k * k;
};

/** The balls as racked for the break (units), the eight in the middle, a solid and a stripe in the back corners. */
export function racked(): number[] {
  const order = [1, 9, 2, 10, 8, 3, 11, 7, 14, 4, 5, 13, 15, 6, 12];
  const b: number[] = [-Math.round(POOL.spot * UNIT), 0];
  for (let i = 0; i < 30; i++) b.push(0);
  let n = 0;
  // (a hair apart, as a rack always is)
  const d = R * 2 + 0.00012;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++) {
      const ball = order[n++]!;
      b[ball * 2] = Math.round((POOL.spot + row * d * 0.8660254) * UNIT);
      b[ball * 2 + 1] = Math.round((i - row / 2) * d * UNIT);
    }
  return b;
}

/** When two points `dx, dy` apart, closing at `vx, vy`, are `reach` from each other; -1: not before `most`. */
function meets(dx: number, dy: number, vx: number, vy: number, reach: number, most: number): number {
  const b = dx * vx + dy * vy;
  if (b >= 0) return -1;
  const c = dx * dx + dy * dy - reach * reach;
  if (c <= 0) return 0;
  const a = vx * vx + vy * vy;
  const q = b * b - a * c;
  if (q <= 0) return -1;
  const t = (-b - Math.sqrt(q)) / a;
  return t <= most ? t : -1;
}

/** One shot, stepped. */
export class PoolSim {
  readonly balls: Ball[] = [];
  readonly knocks: Knock[] = [];
  t = 0;
  done = false;
  /** The first ball the cue ball touched, 0 for none yet. */
  first = 0;
  /** The balls that went down, in order (the cue ball as 0). */
  readonly potted: number[] = [];
  /** Any ball met a rail after the first touch. */
  rail = false;
  /** What the cue ball's spin still has to give, along the cloth, and its side. */
  private sx: number;
  private sy: number;
  private side: number;

  constructor(b: readonly number[], on: number, s: Shot) {
    for (let i = 0; i < 16; i++) this.balls.push({ x: b[i * 2]! / UNIT, y: b[i * 2 + 1]! / UNIT, vx: 0, vy: 0, on: (on & (1 << i)) !== 0 });
    const cue = this.balls[0]!;
    if (s.x !== undefined && s.y !== undefined) {
      cue.x = s.x / UNIT;
      cue.y = s.y / UNIT;
      cue.on = true;
    }
    const n = Math.sqrt(s.dx * s.dx + s.dy * s.dy) || 1;
    const v = speedOf(s.p);
    cue.vx = (s.dx / n) * v;
    cue.vy = (s.dy / n) * v;
    this.sx = cue.vx * (s.f / 100) * 0.5;
    this.sy = cue.vy * (s.f / 100) * 0.5;
    this.side = s.e / 100;
  }

  /** One step; false once everything lies still. */
  step(): boolean {
    if (this.done) return false;
    let left = DT;
    for (let n = 0; n < 60 && left > 0; n++) left -= this.until(left);
    this.t += DT;
    let moving = false;
    const cue = this.balls[0]!;
    if (cue.on && this.first) {
      // the spin takes hold once it has hit something
      const k = 5.5 * DT;
      cue.vx += this.sx * k;
      cue.vy += this.sy * k;
      this.sx -= this.sx * k;
      this.sy -= this.sy * k;
    } else if (cue.on) {
      // on the way there the cloth turns whatever it was given into plain roll
      const k = 0.9 * DT;
      this.sx += (cue.vx * 0.16 - this.sx) * k;
      this.sy += (cue.vy * 0.16 - this.sy) * k;
    }
    for (const b of this.balls) {
      if (!b.on || (b.vx === 0 && b.vy === 0)) continue;
      const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      const w = v - (DRAG + DRAG_V * v) * DT;
      const spun = b === cue && this.first !== 0 && this.sx * this.sx + this.sy * this.sy > 0.0016;
      if (w < STOP && !spun) b.vx = b.vy = 0;
      else {
        const k = (w > 0 ? w : 0) / v;
        b.vx *= k;
        b.vy *= k;
        moving = true;
      }
    }
    if (!moving || this.t >= MOST_S) {
      for (const b of this.balls) b.vx = b.vy = 0;
      this.done = true;
    }
    return !this.done;
  }

  /** Everything on to the next thing that happens within `left` seconds; how long that took. */
  private until(left: number): number {
    const bs = this.balls;
    let t = left;
    let a = -1;
    let b = -1;
    let jaw = -1;
    let rail = 0;
    for (let i = 0; i < 16; i++) {
      const p = bs[i]!;
      if (!p.on) continue;
      const moving = p.vx !== 0 || p.vy !== 0;
      for (let j = i + 1; j < 16; j++) {
        const q = bs[j]!;
        if (!q.on || (!moving && q.vx === 0 && q.vy === 0)) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        // (too far apart to meet in a step)
        if (dx > 0.24 || dx < -0.24 || dy > 0.24 || dy < -0.24) continue;
        const m = meets(dx, dy, q.vx - p.vx, q.vy - p.vy, R * 2, t);
        if (m >= 0 && m < t) {
          t = m;
          a = i;
          b = j;
          jaw = -1;
          rail = 0;
        }
      }
      if (!moving) continue;
      // the long rails, then the short ones, where there's rubber
      if (p.vy !== 0) {
        const m = ((p.vy > 0 ? W - R : R - W) - p.y) / p.vy;
        if (m < t && m > -DT) {
          const x = p.x + p.vx * m;
          const ax = x < 0 ? -x : x;
          if (ax > POOL.m && ax < L - POOL.c) {
            t = m > 0 ? m : 0;
            a = i;
            b = -1;
            jaw = -1;
            rail = 2;
          }
        }
      }
      if (p.vx !== 0) {
        const m = ((p.vx > 0 ? L - R : R - L) - p.x) / p.vx;
        if (m < t && m > -DT) {
          const y = p.y + p.vy * m;
          if (y < W - POOL.c && y > POOL.c - W) {
            t = m > 0 ? m : 0;
            a = i;
            b = -1;
            jaw = -1;
            rail = 1;
          }
        }
      }
      if (p.y > W - 0.12 || p.y < 0.12 - W || p.x > L - 0.12 || p.x < 0.12 - L)
        for (let j = 0; j < JAWS.length; j++) {
          const m = meets(JAWS[j]![0] - p.x, JAWS[j]![1] - p.y, -p.vx, -p.vy, R + POOL.jaw, t);
          if (m >= 0 && m < t) {
            t = m;
            a = i;
            b = -1;
            jaw = j;
            rail = 0;
          }
        }
    }
    for (const p of bs) {
      if (!p.on) continue;
      p.x += p.vx * t;
      p.y += p.vy * t;
    }
    if (a >= 0) {
      const p = bs[a]!;
      if (b >= 0) this.knock(a, b);
      else if (jaw >= 0) this.bounce(a, p.x - JAWS[jaw]![0], p.y - JAWS[jaw]![1], 0.62);
      else if (rail === 1) this.bounce(a, p.vx > 0 ? -1 : 1, 0, E_RAIL);
      else this.bounce(a, 0, p.vy > 0 ? -1 : 1, E_RAIL);
    }
    this.drop();
    return t;
  }

  /** Whether a ball other than `but` all but touches ball i. */
  private packed(i: number, but: number): boolean {
    const p = this.balls[i]!;
    for (let j = 0; j < 16; j++) {
      const q = this.balls[j]!;
      if (j === i || j === but || !q.on) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      if (dx * dx + dy * dy < PACK * PACK) return true;
    }
    return false;
  }

  /**
   * Balls packed together (the break, a cluster) give way all at once, not two by two: each presses
   * on those it touches as the squeezed resin does, in very small steps, until they have parted.
   */
  private press(): void {
    const near: [Ball, Ball][] = [];
    const reach = R * 2 + 0.012;
    for (let i = 0; i < 16; i++)
      for (let j = i + 1; j < 16; j++) {
        const p = this.balls[i]!;
        const q = this.balls[j]!;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (p.on && q.on && dx * dx + dy * dy < reach * reach) near.push([p, q]);
      }
    for (let n = 0; n < 700; n++) {
      let tight = false;
      for (const [p, q] of near) {
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const dd = dx * dx + dy * dy;
        if (dd >= 4 * R * R) continue;
        const d = Math.sqrt(dd);
        const over = 2 * R - d;
        const nx = dx / d;
        const ny = dy / d;
        const v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        const give = 1 + 0.03 * v;
        const k = STIFF * over * Math.sqrt(over) * (give > 0 ? give : 0) * TINY;
        p.vx -= nx * k;
        p.vy -= ny * k;
        q.vx += nx * k;
        q.vy += ny * k;
        tight = true;
      }
      if (!tight && n > 40) break;
      for (const p of this.balls) {
        if (!p.on) continue;
        p.x += p.vx * TINY;
        p.y += p.vy * TINY;
      }
    }
  }

  private knock(i: number, j: number): void {
    const p = this.balls[i]!;
    const q = this.balls[j]!;
    let nx = q.x - p.x;
    let ny = q.y - p.y;
    const d = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= d;
    ny /= d;
    const v = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
    if (v <= 0) return;
    if (i === 0 && !this.first) this.first = j;
    this.knocks.push({ t: this.t, k: 'ball', a: i, b: j, v });
    if (v > 0.25 && (this.packed(j, i) || this.packed(i, j))) return this.press();
    const k = (v * (1 + E_BALL)) / 2;
    p.vx -= nx * k;
    p.vy -= ny * k;
    q.vx += nx * k;
    q.vy += ny * k;
  }

  /** Off something standing still, `nx, ny` pointing away from it. */
  private bounce(i: number, nx: number, ny: number, e: number): void {
    const p = this.balls[i]!;
    const d = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= d;
    ny /= d;
    const v = p.vx * nx + p.vy * ny;
    if (v >= 0) return;
    let tx = p.vx - v * nx;
    let ty = p.vy - v * ny;
    tx *= 0.94;
    ty *= 0.94;
    if (i === 0 && this.side !== 0) {
      // side: it takes hold on the rubber, and there's less of it after
      tx += -ny * this.side * -v * 0.42;
      ty += nx * this.side * -v * 0.42;
      this.side *= 0.45;
    }
    p.vx = tx - v * nx * e;
    p.vy = ty - v * ny * e;
    if (i === 0) this.sx = this.sy = 0;
    if (this.first) this.rail = true;
    this.knocks.push({ t: this.t, k: 'rail', a: i, b: -1, v: -v });
  }

  /** Any ball over a pocket's edge goes down. */
  private drop(): void {
    for (let i = 0; i < 16; i++) {
      const p = this.balls[i]!;
      if (!p.on) continue;
      const ax = p.x < 0 ? -p.x : p.x;
      const ay = p.y < 0 ? -p.y : p.y;
      if (ay < W - 0.03 && ax < L - 0.03 && ax + ay < L + W - POOL.c) continue;
      const corner = ax + ay > L + W - POOL.c + 0.008 && ax > L - POOL.c - 0.03;
      if (!corner && !(ax < POOL.m && ay > W - 0.006)) continue;
      const pocket = ax < 0.3 ? (p.y < 0 ? 1 : 4) : p.x < 0 ? (p.y < 0 ? 0 : 5) : p.y < 0 ? 2 : 3;
      this.knocks.push({ t: this.t, k: 'pot', a: i, b: pocket, v: Math.sqrt(p.vx * p.vx + p.vy * p.vy) });
      p.on = false;
      p.vx = p.vy = 0;
      this.potted.push(i);
    }
  }

  /** How everything lies, in units, and what's still on the table. */
  rest(): { b: number[]; on: number } {
    const b: number[] = [];
    let on = 0;
    this.balls.forEach((p, i) => {
      b.push(Math.round(p.x * UNIT), Math.round(p.y * UNIT));
      if (p.on) on |= 1 << i;
    });
    return { b, on };
  }
}

/** Play a shot to the end. */
export function playShot(b: readonly number[], on: number, s: Shot): PoolSim {
  const sim = new PoolSim(b, on, s);
  while (sim.step());
  return sim;
}

/** Whether the cue ball can be put at (x, y) (units): on the cloth, clear of every ball; behind the line for the break. */
export function canPlace(b: readonly number[], on: number, x: number, y: number, brk: boolean): boolean {
  const lim = R + 0.001;
  const px = x / UNIT;
  const py = y / UNIT;
  if (px < lim - L || px > L - lim || py < lim - W || py > W - lim) return false;
  if (brk && px > -POOL.spot + 0.0005) return false;
  for (let i = 1; i < 16; i++) {
    if (!(on & (1 << i))) continue;
    const dx = b[i * 2]! / UNIT - px;
    const dy = b[i * 2 + 1]! / UNIT - py;
    if (dx * dx + dy * dy < 4 * R * R + 1e-6) return false;
  }
  return true;
}

/** What the cue ball meets first along a line: how far off, which ball (0: a rail), and the way that ball will go. */
export function sight(b: readonly number[], on: number, x: number, y: number, dx: number, dy: number): { d: number; ball: number; nx: number; ny: number } {
  const n = Math.sqrt(dx * dx + dy * dy) || 1;
  const ux = dx / n;
  const uy = dy / n;
  let d = 9;
  let ball = 0;
  for (let i = 1; i < 16; i++) {
    if (!(on & (1 << i))) continue;
    const t = meets(b[i * 2]! / UNIT - x, b[i * 2 + 1]! / UNIT - y, -ux, -uy, R * 2, d);
    if (t >= 0 && t < d) {
      d = t;
      ball = i;
    }
  }
  if (!ball) {
    const tx = ux > 0 ? (L - R - x) / ux : ux < 0 ? (R - L - x) / ux : 9;
    const ty = uy > 0 ? (W - R - y) / uy : uy < 0 ? (R - W - y) / uy : 9;
    return { d: Math.max(0, Math.min(tx, ty)), ball: 0, nx: 0, ny: 0 };
  }
  const gx = b[ball * 2]! / UNIT - (x + ux * d);
  const gy = b[ball * 2 + 1]! / UNIT - (y + uy * d);
  const g = Math.sqrt(gx * gx + gy * gy) || 1;
  return { d, ball, nx: gx / g, ny: gy / g };
}

// --- a game -------------------------------------------------------------------------------------------

export interface Shooter {
  /** The account, or -1 for the house. */
  id: number;
  name: string;
}

export interface PoolState {
  p: Shooter[];
  turn: number;
  /** Positions (units, x and y of each ball) and which are on the table. */
  b: number[];
  on: number;
  /** What the first shooter has: 0 open, 1 solids, 2 stripes. */
  grp: 0 | 1 | 2;
  /** The cue ball is in hand; the break is still to come. */
  hand: boolean;
  brk: boolean;
  until: number;
  over: boolean;
  /** Who won (an index into p), -1 for nobody yet. */
  win: number;
  /** Shots so far (practice counts them). */
  n: number;
}

/** A shot played: the stroke starts at `at`. The table before it, and what came of it. */
export interface ShotEvent {
  k: 'shot';
  at: number;
  i: number;
  by: number;
  s: Shot;
  b: number[];
  on: number;
  /** Down, in order; why it was a foul ('' none); whose turn is next; who has won, -1 nobody. */
  pots: number[];
  foul: '' | 'scratch' | 'miss' | 'wrong';
  next: number;
  win: number;
  grp: 0 | 1 | 2;
}

/** Walking round to the shot and drawing the cue back; a breath after the last ball stops (ms). */
export const STROKE_MS = 1500;
const AFTER_MS = 700;
/** How long the house looks at the table first. */
const THINK_MS = 1300;
export const HOUSE_SHOOTER = { id: -1, name: 'Slim' } as const;

export const freshPool = (): PoolState => ({ p: [], turn: 0, b: racked(), on: FULL, grp: 0, hand: true, brk: true, until: 0, over: false, win: -1, n: 0 });

export interface PoolCtx {
  id: number;
  name: string;
  now: number;
  rnd: () => number;
  emit: (e: PlayEvent) => void;
}

/** The balls shooter i is after: everything but the eight while it's open, their own, then the eight. */
export function legal(s: Pick<PoolState, 'p' | 'grp' | 'on'>, i: number): number {
  const up = s.on & ~1;
  if (s.p.length < 2) return up;
  if (s.grp === 0) return up & ~EIGHT;
  const mine = up & ((s.grp === 1) === (i === 0) ? SOLIDS : STRIPES);
  return mine || up & EIGHT;
}

export const isSolid = (ball: number): boolean => ball >= 1 && ball <= 7;

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

export function parseShot(m: Record<string, unknown>): Shot | null {
  const { dx, dy, p, f, e, x, y } = m;
  if (!int(dx, -UNIT, UNIT) || !int(dy, -UNIT, UNIT) || (dx === 0 && dy === 0) || !int(p, 1, 1000) || !int(f, -100, 100) || !int(e, -100, 100)) return null;
  if (x === undefined && y === undefined) return { dx, dy, p, f, e };
  return int(x, -2 * UNIT, 2 * UNIT) && int(y, -UNIT, UNIT) ? { dx, dy, p, f, e, x, y } : null;
}

/** Someone does something at a table; a refusal comes back in words. */
export function poolAct(s: PoolState, m: PlayMsg, c: PoolCtx): string | null {
  const me = s.p.findIndex((p) => p.id === c.id);
  if (m.k === 'join') {
    if (me >= 0) return null;
    const people = s.p.filter((p) => p.id > 0);
    if (people.length >= 2) return 'They’re in the middle of a game. Take the other table, or wait for this one.';
    // (whoever is there alone, practicing or against the house, gets a proper game)
    Object.assign(s, freshPool(), { until: Math.max(c.now, Math.min(s.until, c.now + 30_000)) });
    s.p = [...people, { id: c.id, name: c.name }];
    if (!people.length && m.h === 1) s.p.push({ ...HOUSE_SHOOTER });
    return null;
  }
  if (me < 0) return 'Join the table first.';
  if (m.k === 'leave') {
    poolLeave(s, c);
    return null;
  }
  if (m.k === 'again') {
    if (!s.over && s.p.length > 1) return null;
    // the loser breaks
    const first = s.win >= 0 ? 1 - s.win : 0;
    Object.assign(s, { ...freshPool(), p: s.p, turn: s.p.length > 1 ? first : 0, until: Math.max(s.until, c.now) });
    house(s, c, Math.max(s.until, c.now));
    return null;
  }
  if (m.k !== 'shot') return null;
  const t = parseShot(m);
  if (!t || s.over || s.turn !== me || c.now < s.until - 400) return null;
  if (s.hand) {
    if (t.x === undefined || t.y === undefined || !canPlace(s.b, s.on, t.x, t.y, s.brk)) return 'The cue ball can’t go there.';
  } else delete t.x, delete t.y;
  shoot(s, t, Math.max(c.now, s.until), c);
  house(s, c, s.until);
  return null;
}

/** Someone goes: the other one gets a fresh table to themselves. */
export function poolLeave(s: PoolState, c: PoolCtx): boolean {
  const i = s.p.findIndex((p) => p.id === c.id);
  if (i < 0) return false;
  const left = s.p.filter((p) => p.id > 0 && p.id !== c.id);
  Object.assign(s, freshPool(), { p: left, until: left.length ? s.until : 0 });
  return true;
}

/** One shot and what it means. */
function shoot(s: PoolState, t: Shot, at: number, c: PoolCtx): void {
  const i = s.turn;
  const before = { b: s.b, on: s.on };
  const ok = legal(s, i);
  const solo = s.p.length < 2;
  const sim = playShot(s.b, s.on, t);
  const end = sim.rest();
  const potted = sim.potted.filter((n) => n > 0);
  const mask = potted.reduce((a, n) => a | (1 << n), 0);
  const scratch = (end.on & 1) === 0;
  let foul: ShotEvent['foul'] = scratch ? 'scratch' : !sim.first ? 'miss' : !solo && !s.brk && !(ok & (1 << sim.first)) ? 'wrong' : '';
  s.b = end.b;
  s.on = end.on;
  s.n++;
  if (mask & EIGHT && (s.brk || (solo && end.on & ~1 & ~EIGHT))) {
    // the eight on the break (or early, practicing): back on its spot
    if (s.brk) respot(s);
  } else if (mask & EIGHT && !solo) {
    s.win = !foul && ok === EIGHT ? i : 1 - i;
    s.over = true;
  }
  if (!solo && !s.over) {
    if (s.grp === 0 && !s.brk && !foul && potted.length) {
      const one = potted.find((n) => n !== 8);
      if (one !== undefined) s.grp = isSolid(one) === (i === 0) ? 1 : 2;
    }
    const mine = s.grp === 0 ? mask & ~EIGHT : mask & ((s.grp === 1) === (i === 0) ? SOLIDS : STRIPES);
    if (foul || !mine) s.turn = 1 - i;
  }
  if (solo && !(s.on & ~1)) {
    s.over = true;
    s.win = 0;
  }
  // (a miss costs nothing when you're alone)
  if (solo && foul !== 'scratch') foul = '';
  s.hand = foul !== '';
  if (s.hand) s.on |= 1;
  s.brk = false;
  s.until = at + STROKE_MS + Math.round(sim.t * 1000) + AFTER_MS;
  const e: ShotEvent = { k: 'shot', at, i, by: s.p[i]!.id, s: t, ...before, pots: sim.potted, foul, next: s.turn, win: s.win, grp: s.grp };
  c.emit(e as unknown as PlayEvent);
}

/** The eight back on the foot spot, or as near behind it as there's room. */
function respot(s: PoolState): void {
  for (let k = 0; k < 60; k++) {
    const x = Math.round((POOL.spot + k * 0.01) * UNIT);
    const y = k % 2 ? 1200 : 0;
    if (x > (L - R - 0.002) * UNIT) break;
    const others = s.on & ~1 & ~EIGHT;
    if (!canPlace(s.b, others, x, y, false)) continue;
    s.b[16] = x;
    s.b[17] = y;
    s.on |= EIGHT;
    return;
  }
  s.b[16] = 0;
  s.b[17] = 0;
  s.on |= EIGHT;
}

// --- the house's player ---------------------------------------------------------------------------------

/** The house's shots, one after another until it's somebody else's turn. */
function house(s: PoolState, c: PoolCtx, at: number): void {
  for (let n = 0; n < 24 && !s.over && s.p[s.turn]?.id === HOUSE_SHOOTER.id; n++) {
    shoot(s, houseShot(s, c.rnd), at + THINK_MS, c);
    at = s.until;
  }
}

/** A stray hand: -1 to 1, mostly near 0. */
const stray = (rnd: () => number): number => (rnd() + rnd() + rnd() - 1.5) / 1.5;

/** What the house plays: the easiest pot it can see, a little off as people are; else it hits something of its own. */
export function houseShot(s: PoolState, rnd: () => number): Shot {
  const ok = legal(s, s.turn);
  const aimed = (dx: number, dy: number, wild: number): { dx: number; dy: number } => {
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const k = stray(rnd) * wild;
    return { dx: Math.round(((dx - dy * k) / d) * 90_000), dy: Math.round(((dy + dx * k) / d) * 90_000) };
  };
  if (s.brk) {
    const y = Math.round(stray(rnd) * 0.2 * UNIT);
    const x = -Math.round((POOL.spot + 0.06) * UNIT);
    return { ...aimed(s.b[2]! - x, s.b[3]! - y, 0.006), p: 930 + Math.round(rnd() * 60), f: 0, e: 0, x, y };
  }
  const spots: [number, number][] = s.hand ? [[-0.6, 0], [0, 0.2], [0, -0.2], [0.55, 0.3], [0.55, -0.3], [-0.9, 0.3], [-0.9, -0.3], [0.9, 0], [-0.3, 0.4], [-0.3, -0.4]] : [[s.b[0]! / UNIT, s.b[1]! / UNIT]];
  let best: { shot: Shot; cost: number } | null = null;
  for (const [cx, cy] of spots) {
    const at = s.hand ? { x: Math.round(cx * UNIT), y: Math.round(cy * UNIT) } : {};
    if (s.hand && !canPlace(s.b, s.on, at.x!, at.y!, false)) continue;
    for (let i = 1; i < 16; i++) {
      if (!(ok & (1 << i))) continue;
      const bx = s.b[i * 2]! / UNIT;
      const by = s.b[i * 2 + 1]! / UNIT;
      POCKETS.forEach(([px, py], k) => {
        // (aimed at the mouth, not at the hole's middle)
        const mx = px * (k === 1 || k === 4 ? 1 : 0.975);
        const my = py * 0.955;
        let tx = mx - bx;
        let ty = my - by;
        const td = Math.sqrt(tx * tx + ty * ty) || 1;
        tx /= td;
        ty /= td;
        // a side pocket takes nothing from along its own rail
        if ((k === 1 || k === 4) && (ty < 0 ? -ty : ty) < 0.5) return;
        const gx = bx - tx * R * 2;
        const gy = by - ty * R * 2;
        const ax = gx - cx;
        const ay = gy - cy;
        const ad = Math.sqrt(ax * ax + ay * ay);
        if (ad < 0.01) return;
        const cut = (ax * tx + ay * ty) / ad;
        if (cut < 0.34) return;
        const line = sight(s.b, s.on, cx, cy, ax, ay);
        if (line.ball !== i || line.d < ad - 0.004) return;
        // and nothing between it and the pocket
        for (let j = 1; j < 16; j++) {
          if (j === i || !(s.on & (1 << j))) continue;
          const ox = s.b[j * 2]! / UNIT - bx;
          const oy = s.b[j * 2 + 1]! / UNIT - by;
          const along = ox * tx + oy * ty;
          const off = ox * ty - oy * tx;
          if (along > 0 && along < td && off * off < 4.1 * R * R) return;
        }
        const cost = ad * 0.5 + td * 0.9 + (1 / cut - 1) * 1.6;
        if (best && cost >= best.cost) return;
        const need = 240 + Math.min(430, Math.round(((ad * 0.5 + td) / cut) * 150));
        best = { shot: { dx: ax * 1000, dy: ay * 1000, p: need, f: cut > 0.985 ? -25 : 0, e: 0, ...at }, cost };
      });
    }
  }
  const pick = best as { shot: Shot; cost: number } | null;
  if (pick) {
    const t = pick.shot;
    return { ...t, ...aimed(t.dx, t.dy, 0.022) };
  }
  // nothing on: the nearest of its own, straight at it if it can be seen
  const at = s.hand ? { x: -Math.round(0.3 * UNIT), y: Math.round(0.11 * UNIT) } : {};
  const cx = (at.x ?? s.b[0]!) / UNIT;
  const cy = (at.y ?? s.b[1]!) / UNIT;
  let to: { dx: number; dy: number; d: number } | null = null;
  for (let i = 1; i < 16; i++) {
    if (!(ok & (1 << i))) continue;
    const dx = s.b[i * 2]! / UNIT - cx;
    const dy = s.b[i * 2 + 1]! / UNIT - cy;
    const seen = sight(s.b, s.on, cx, cy, dx, dy).ball === i;
    const d = dx * dx + dy * dy + (seen ? 0 : 100);
    if (!to || d < to.d) to = { dx, dy, d };
  }
  const go = to ?? { dx: 1, dy: 0 };
  const spot = s.hand && !canPlace(s.b, s.on, at.x!, at.y!, false) ? free(s) : at;
  return { ...aimed(go.dx, go.dy, 0.02), p: 420, f: 0, e: 0, ...spot };
}

/** Somewhere the cue ball can go. */
function free(s: PoolState): { x: number; y: number } {
  for (let x = -110; x <= 110; x += 10)
    for (let y = -50; y <= 50; y += 10) if (canPlace(s.b, s.on, x * 1000, y * 1000, false)) return { x: x * 1000, y: y * 1000 };
  return { x: 0, y: 0 };
}
