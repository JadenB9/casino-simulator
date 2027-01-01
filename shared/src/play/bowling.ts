// 2.2: ten-pin bowling on the Lucky Lanes floor: the lane, the ball's roll, the pins' fall, and the
// score. The server rolls every ball (server/src/floor/play.ts) and everyone on the floor watches the
// same roll: it is worked out in fixed steps with nothing but + - * / and square roots, which come out
// the same to the last bit in every browser and on the server, so a throw is only its four numbers.
//
// Lane frame, metres: x across (+ to the bowler's right), y down the lane from the foul line.

/** The real lane: 41.5 in wide, 60 ft to the head pin, pins a foot apart. */
export const LANE = { width: 1.054, length: 18.288, gutter: 0.235, deck: 0.87, ballR: 0.1085, pinR: 0.0605, pinH: 0.381, approach: 4.6 } as const;
const HALF = LANE.width / 2;
const GUTTER_X = HALF + LANE.gutter / 2;
/** The kickbacks (the walls either side of the pins) and the back of the deck, where a pin drops into the pit. */
const KICK = HALF + LANE.gutter + 0.02;
const PIT = LANE.length + LANE.deck + 0.1;

/** Where pin i (0 is the head pin, then row by row from the left) stands. */
export const PINS: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) out.push([(i - row / 2) * 0.3048, LANE.length + row * 0.26397]);
  return out;
})();
/** All ten standing, as a mask. */
export const ALL = 1023;

/** A throw on the wire: where the ball crosses the line (mm), how far sideways it goes a thousand forward, its speed (cm/s), its hook (-100 left .. 100 right). */
export interface Throw {
  x: number;
  a: number;
  v: number;
  s: number;
}

export const THROW = { x: 440, a: 70, v: [420, 1000], s: 100 } as const;

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

export function parseThrow(m: Record<string, unknown>): Throw | null {
  const { x, a, v, s } = m;
  return int(x, -THROW.x, THROW.x) && int(a, -THROW.a, THROW.a) && int(v, THROW.v[0], THROW.v[1]) && int(s, -THROW.s, THROW.s) ? { x, a, v, s } : null;
}

export const BOWL_DT = 1 / 240;
/** Ball and pin, kg; how much they bounce. */
const BALL_M = 6.8;
const PIN_M = 1.58;
const E_BALL = 0.6;
const E_PIN = 0.5;
/** A pin takes a knock this hard (m/s) without going over. */
const STANDS = 0.55;
/** The lane is oiled this far down: the ball only hooks past it. */
const OIL = 11.2;

export interface Pin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** In the rack at the start of this ball. */
  up: boolean;
  /** Knocked, and how long ago (s). */
  down: boolean;
  t: number;
  /** Over the back, in the pit. */
  gone: boolean;
}

export class BowlSim {
  t = 0;
  readonly ball: { x: number; y: number; vx: number; vy: number; gutter: 0 | 1 | -1; gone: boolean; spin: number };
  readonly pins: Pin[];
  /** When the ball first touched a pin (s), for the sound; -1 before. */
  hitAt = -1;

  constructor(t: Throw, standing: number = ALL) {
    const vy = t.v / 100;
    this.ball = { x: t.x / 1000, y: 0, vx: (vy * t.a) / 1000, vy, gutter: 0, gone: false, spin: t.s / 100 };
    this.pins = PINS.map(([x, y], i) => ({ x, y, vx: 0, vy: 0, up: (standing & (1 << i)) !== 0, down: false, t: 0, gone: false }));
  }

  /** One step; false once nothing moves any more. */
  step(): boolean {
    const dt = BOWL_DT;
    const b = this.ball;
    this.t += dt;
    if (!b.gone) {
      if (b.gutter === 0) {
        // skid on the oil, then the hook bites; it loses a little speed all the way
        b.vx += b.spin * (b.y < OIL ? 0.12 : 1.5) * dt;
        b.vy -= 0.28 * dt;
        if (b.y < LANE.length + LANE.deck && (b.x > HALF + 0.02 || b.x < -HALF - 0.02)) {
          b.gutter = b.x > 0 ? 1 : -1;
          b.vx = 0;
        }
      } else {
        b.x += (b.gutter * GUTTER_X - b.x) * 0.06;
        b.vy -= 0.5 * dt;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > PIT + 0.1) b.gone = true;
    }
    let moving = !b.gone;
    const P = this.pins;
    if (!b.gone && b.gutter === 0 && b.y > LANE.length - 0.3)
      for (const p of P) {
        if (!p.up || p.gone) continue;
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        // (a pin lying down is hit lower: the ball rolls through it)
        const r = LANE.ballR + LANE.pinR - (p.t > 0.25 ? 0.03 : 0);
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const rel = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
        if (rel <= 0) continue;
        const j = ((1 + E_BALL) * rel) / (1 / BALL_M + 1 / PIN_M);
        b.vx -= (j / BALL_M) * nx;
        b.vy -= (j / BALL_M) * ny;
        this.knock(p, p.vx + (j / PIN_M) * nx, p.vy + (j / PIN_M) * ny);
        if (this.hitAt < 0) this.hitAt = this.t;
      }
    for (const p of P) {
      if (!p.down || p.gone) continue;
      p.t += dt;
      const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      // flying at first, then sliding and rolling to a stop
      const slow = (p.t < 0.18 ? 1.2 : 4.2) * dt;
      if (v <= slow) {
        p.vx = 0;
        p.vy = 0;
        continue;
      }
      moving = true;
      const k = (v - slow) / v;
      p.vx *= k;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x > KICK || p.x < -KICK) {
        p.x = p.x > 0 ? KICK : -KICK;
        p.vx *= -0.55;
      }
      if (p.y > PIT) p.gone = true;
    }
    for (let i = 0; i < 10; i++) {
      const p = P[i]!;
      if (!p.up || p.gone) continue;
      for (let k = i + 1; k < 10; k++) {
        const q = P[k]!;
        if (!q.up || q.gone || (!p.down && !q.down)) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        // a tumbling pin sweeps wider than a standing one
        const r = reach(p) + reach(q);
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        if (rel <= 0) continue;
        const j = ((1 + E_PIN) * rel) / 2;
        // (a soft touch leaves a standing pin standing, and the other goes on)
        if (!q.down && j < STANDS) continue;
        if (!p.down && j < STANDS) continue;
        this.knock(p, p.vx - j * nx, p.vy - j * ny);
        this.knock(q, q.vx + j * nx, q.vy + j * ny);
      }
    }
    return moving && this.t < 9;
  }

  private knock(p: Pin, vx: number, vy: number): void {
    p.vx = vx;
    p.vy = vy;
    p.down = true;
  }

  /** The pins knocked down so far, as a mask. */
  get downMask(): number {
    let m = 0;
    this.pins.forEach((p, i) => {
      if (p.up && p.down) m |= 1 << i;
    });
    return m;
  }
}

function reach(p: Pin): number {
  return p.down ? LANE.pinR + Math.min(0.015, p.t * 0.5) : LANE.pinR;
}

/** A whole roll at once: what it knocks down and how long it takes (s, from the release). */
export function roll(t: Throw, standing: number = ALL): { down: number; secs: number } {
  const s = new BowlSim(t, standing);
  while (s.step());
  return { down: s.downMask, secs: s.t };
}

export const count = (mask: number): number => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};

// --- the score -----------------------------------------------------------------------------------

/** A bowler's card: each frame's balls as pins knocked down. */
export type Card = number[][];

export const FRAMES = 10;

/** The frame a card is on (0-9), or 10 when the game's over. */
export function frameOf(card: Card): number {
  for (let f = 0; f < FRAMES; f++) if (!frameDone(card[f] ?? [], f)) return f;
  return FRAMES;
}

export function frameDone(balls: readonly number[], f: number): boolean {
  const [a, b] = balls;
  if (f < FRAMES - 1) return a === 10 || balls.length >= 2;
  // the tenth: a strike or a spare earns the third ball
  if (balls.length >= 3) return true;
  return balls.length === 2 && a! + b! < 10;
}

/** Running totals, a frame each; null while a frame still waits on its bonus balls. */
export function totals(card: Card): (number | null)[] {
  const balls = card.flat();
  const out: (number | null)[] = [];
  let sum = 0;
  let at = 0;
  let open = false;
  for (let f = 0; f < FRAMES; f++) {
    const fr = card[f] ?? [];
    const first = fr[0];
    let need: number;
    if (f === FRAMES - 1) need = frameDone(fr, f) ? fr.length : Infinity;
    else if (first === 10) need = 3;
    else if (fr.length === 2) need = first! + fr[1]! === 10 ? 3 : 2;
    else need = Infinity;
    if (open || at + need > balls.length) {
      open = true;
      out.push(null);
    } else {
      for (let i = 0; i < need; i++) sum += balls[at + i]!;
      out.push(sum);
    }
    at += fr.length;
  }
  return out;
}

export function total(card: Card): number {
  return totals(card).reduce<number>((n, t) => t ?? n, 0);
}

/** How many strikes in a row a card ends with. */
export function strikesRunning(card: Card): number {
  let n = 0;
  const balls = card.flatMap((fr, f) => fr.map((v, i) => ({ v, fresh: i === 0 || (f === FRAMES - 1 && (fr[i - 1] === 10 || (i === 2 && fr[0]! + fr[1]! === 10 && fr[0] !== 10))) })));
  for (let i = balls.length - 1; i >= 0; i--) {
    if (!balls[i]!.fresh || balls[i]!.v !== 10) break;
    n++;
  }
  return n;
}

/** The marks on the sheet for a frame's balls: X, /, -, digits. */
export function marks(balls: readonly number[], f: number): string[] {
  const out: string[] = [];
  let left = 10;
  balls.forEach((v, i) => {
    if (v === left && left === 10 && (i === 0 || f === FRAMES - 1)) out.push('X');
    else if (v === left) out.push('/');
    else out.push(v === 0 ? '-' : String(v));
    left = v === left ? 10 : left - v;
  });
  return out;
}

/** What the pins look like to the next ball: after a frame's first ball what's left, else a full rack. */
export function rackAfter(standing: number, down: number, doneFrame: boolean): number {
  const left = standing & ~down;
  return doneFrame || left === 0 ? ALL : left;
}

/**
 * A house bowler's throw: for a full rack the pocket, with a hook; for a spare, straight at the
 * middle of what's left. `rnd` gives 0..1, `skill` 0..1 how true it goes.
 */
export function botThrow(standing: number, rnd: () => number, skill: number): Throw {
  const err = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  const wide = 1 - skill;
  const clampI = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)));
  if (standing === ALL) {
    // from right of the middle, across and back into the 1-3 pocket
    const x = 150 + err() * (30 + 60 * wide);
    return { x: clampI(x, -THROW.x, THROW.x), a: clampI(2 + err() * (3 + 24 * wide), -THROW.a, THROW.a), v: clampI(780 + err() * 90, THROW.v[0], THROW.v[1]), s: clampI(-34 + err() * (6 + 40 * wide), -100, 100) };
  }
  let sx = 0;
  let n = 0;
  PINS.forEach(([x, y], i) => {
    if (!(standing & (1 << i))) return;
    // (the front ones first)
    const w = 1 / (1 + (y - LANE.length) * 6);
    sx += x * w;
    n += w;
  });
  const to = n ? sx / n : 0;
  const from = -to * 0.35;
  return { x: clampI(from * 1000 + err() * 20, -THROW.x, THROW.x), a: clampI(((to - from) / LANE.length) * 1000 + err() * (2 + 22 * wide), -THROW.a, THROW.a), v: clampI(820 + err() * 60, THROW.v[0], THROW.v[1]), s: 0 };
}
