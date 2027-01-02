// 2.2.2: where a bank's cars are and what their doors do, with nothing drawn (bank.ts draws it, the
// unit tests run it alone). A car stands at a floor, goes up and down the shaft by itself as others
// use it (the same on everyone's screen: it goes by the server's clock), and comes when it's called:
// the display counts it in, the bell rings, the doors open. While somebody is by the doors or you're
// in the car they stay open; a car somebody else is in shuts behind them, and goes with them.

import { FLOORS, floorOf } from '../../../../shared/src/lifts.ts';
import type { ZoneId } from '../../../../shared/src/zones.ts';

/** How long the doors take to open and to shut (s), and how far open they let people through. */
const OPEN_S = 0.95;
const CLOSE_S = 1.3;
export const PASSABLE = 0.5;
/** A door stays open this long after nobody is at it, and after a call (s). */
const DWELL_S = 1.6;
const CALL_S = 4;
/** From the bell to the doors (s), and how long the lights over them stay lit. */
const BELL_S = 0.3;
const LIT_S = 2.4;
/** A car with others in it waits this long for more before it shuts (s). */
const WAIT_S = 2.5;
/** A car nobody wants stands this long where it is before others have the use of it (s). */
const STAY_S = 9;
/** Others send it to another floor about this often (ms), and this share of the time it's here. */
const SPELL_MS = 21_000;
const HERE = 0.3;

/** Who is where, for one car: somebody by its doors, you in it, how many others in it. */
export interface Sensed {
  near: boolean;
  you: boolean;
  others: number;
}

export interface Car {
  /** The level it's at (lifts.ts FLOORS), in between while it goes; and which way (0 standing). */
  level: number;
  dir: -1 | 0 | 1;
  /** Called, and on its way here. */
  coming: boolean;
  /** How far open its doors are, and where they're going (0 or 1). */
  open: number;
  want: 0 | 1;
  /** Seconds the lights over its doors are still on. */
  lit: number;
  trip: { from: number; to: number; t: number; secs: number } | null;
  dwell: number;
  called: number;
  bell: number;
  others: number;
  alone: number;
  idle: number;
}

/** How long a car takes over `floors`, when it's called (you're waiting) and when it isn't (s). */
export function tripSecs(floors: number, called: boolean): number {
  const d = Math.abs(floors);
  return called ? Math.min(3.2, 1.2 + 0.5 * Math.sqrt(d)) : Math.min(11, 1.6 + 0.42 * d);
}

const ease = (k: number) => k * k * (3 - 2 * k);

export class Cars {
  readonly cars: Car[];
  readonly home: number;
  private last = 0;

  constructor(
    readonly zone: ZoneId,
    n: number,
    private readonly clock: () => number,
    private readonly hears: { bell(car: number, down: boolean): void; doors(car: number, opening: boolean): void; pressed(car: number): void },
  ) {
    this.home = floorOf(zone).level;
    this.cars = Array.from({ length: n }, () => ({ level: this.home, dir: 0, coming: false, open: 0, want: 0, lit: 0, trip: null, dwell: 0, called: 0, bell: 0, others: 0, alone: 0, idle: STAY_S }));
  }

  /** The floor others have sent car i to by now. */
  elsewhere(i: number, now = this.clock()): number {
    const at = FLOORS.findIndex((f) => f.zone === this.zone);
    const spell = Math.floor(now / SPELL_MS + i * 0.37 + at * 0.19);
    const r = frac(Math.sin(spell * 12.9898 + i * 78.233 + at * 37.719) * 43758.5453);
    if (r < HERE) return this.home;
    const rest = FLOORS.filter((f) => f.zone !== this.zone);
    return rest[Math.floor(((r - HERE) / (1 - HERE)) * rest.length)]!.level;
  }

  isHere(i: number): boolean {
    const c = this.cars[i];
    return !!c && c.level === this.home && !c.trip;
  }

  /** Call car i here (its doors open at once if it's here, for a while). */
  call(i: number): void {
    const c = this.cars[i];
    if (!c) return;
    if (this.isHere(i)) {
      c.called = CALL_S;
      return;
    }
    if (c.coming) return;
    c.coming = true;
    c.trip = { from: c.level, to: this.home, t: 0, secs: tripSecs(this.home - c.level, true) };
    this.hears.pressed(i);
  }

  /** Car i is here with its doors shut, whatever it was doing (a ride has come in it). */
  arrive(i: number): void {
    const c = this.cars[i];
    if (!c) return;
    this.stand(c);
    c.open = 0;
    c.want = 0;
    c.dwell = 0;
    c.called = 0;
  }

  private stand(c: Car): void {
    c.level = this.home;
    c.dir = 0;
    c.trip = null;
    c.coming = false;
    c.bell = 0;
    c.idle = 0;
  }

  /** Every frame. `held`: a car that's taking you somewhere (its doors stay shut), or -1. True if a door moved. */
  update(dt: number, sensed: readonly Sensed[], held: number): boolean {
    const now = this.clock();
    // (nobody was on this floor to see where the cars went)
    const away = Math.abs(now - this.last) > 5000;
    this.last = now;
    let moved = false;
    this.cars.forEach((c, i) => {
      const s = sensed[i]!;
      if (away && !c.coming && c.open === 0 && !s.you && !s.others && held !== i) {
        c.trip = null;
        c.dir = 0;
        c.level = this.elsewhere(i, now);
        c.idle = STAY_S;
        c.others = 0;
      }
      // somebody in it: then it's here. Others who weren't in it before the doors shut have come up in it
      if ((s.you || held === i || s.others > 0) && !this.isHere(i)) this.stand(c);
      if (s.others > c.others && c.open === 0 && !s.you) {
        c.alone = 0;
        c.called = Math.max(c.called, WAIT_S);
        this.ring(i, c, false);
      }
      // and gone from it behind shut doors: it has taken them somewhere
      const left = c.others > 0 && s.others === 0 && c.open === 0 && !s.you && held !== i;
      c.others = s.others;
      c.alone = s.others > 0 && !s.near && !s.you ? c.alone + dt : 0;

      if (s.near && held !== i && !this.isHere(i)) this.call(i);
      c.called = Math.max(0, c.called - dt);
      c.bell = Math.max(0, c.bell - dt);
      c.lit = Math.max(0, c.lit - dt);
      if (c.trip) this.go(i, c, dt);

      const here = this.isHere(i);
      if (here && (s.near || s.you || c.called > 0 || (s.others > 0 && c.alone < WAIT_S))) c.dwell = DWELL_S;
      else c.dwell = Math.max(0, c.dwell - dt);
      const want = held === i || !here || c.bell > 0 ? 0 : c.dwell > 0 ? 1 : 0;
      if (want !== c.want) {
        c.want = want;
        // (it stood here all along: its bell rings as the doors begin)
        if (want === 1 && c.lit === 0 && c.open === 0) this.ring(i, c, false, 0);
        this.hears.doors(i, want === 1);
      }
      const next = want ? Math.min(1, c.open + dt / OPEN_S) : Math.max(0, c.open - dt / CLOSE_S);
      if (next !== c.open) {
        c.open = next;
        moved = true;
      }

      // nobody wants it: others, on other floors, do
      const wanted = s.near || s.you || s.others > 0 || held === i || c.open > 0 || c.coming || c.called > 0;
      c.idle = wanted ? 0 : left ? STAY_S : c.idle + dt;
      if (!wanted && !c.trip && c.idle >= STAY_S) {
        let to = this.elsewhere(i, now);
        if (left && to === this.home) to = this.elsewhere(i + 7, now);
        if (to !== c.level) c.trip = { from: c.level, to, t: 0, secs: tripSecs(to - c.level, false) };
      }
    });
    return moved;
  }

  private go(i: number, c: Car, dt: number): void {
    const t = c.trip!;
    t.t = Math.min(t.secs, t.t + dt);
    c.dir = t.to > t.from ? 1 : t.to < t.from ? -1 : 0;
    c.level = t.from + (t.to - t.from) * ease(t.t / t.secs);
    if (t.t < t.secs) return;
    const down = c.dir < 0;
    c.level = t.to;
    c.dir = 0;
    c.trip = null;
    if (!c.coming) return;
    c.coming = false;
    c.called = CALL_S;
    this.ring(i, c, down);
  }

  private ring(i: number, c: Car, down: boolean, wait = BELL_S): void {
    c.bell = wait;
    c.lit = LIT_S;
    this.hears.bell(i, down);
  }
}

const frac = (v: number) => v - Math.floor(v);

/** How far off a doorway's middle a walker gets through it untouched (m), from how far off they're brought over, and how fast (m/s). */
const THROUGH = 0.2;
const BESIDE = 1.1;
const OVER = 1.2;

/**
 * Somebody walking at a doorway but a little to one side of it is brought over to its middle, rather
 * than caught on the jamb; waiting for the car with the key held, they'd slide off along the wall.
 * `p` is moved: it's `out` in front of the doorway (behind it in the car) and `off` beside its middle,
 * going `vOut` and `vOff`. What to add to `off`.
 */
export function lineUp(out: number, off: number, vOut: number, vOff: number, dt: number): number {
  const beside = Math.abs(off);
  if (beside <= THROUGH || beside > BESIDE || out > 1.3 || out < -1.2) return 0;
  // walking in from the hall or out of the car, and not along the wall
  const toward = out > -0.1 ? -vOut : vOut;
  if (toward < 0.4 || Math.abs(vOff) > toward * 0.6) return 0;
  return -Math.sign(off) * Math.min(beside - THROUGH, OVER * dt);
}

/**
 * What the display shows of a level on the way: each number stands still a moment and rolls over to
 * the next, as the drum of one does.
 */
export function rolled(level: number): number {
  const n = Math.floor(level);
  const k = (level - n - 0.5) / 0.5;
  return n + ease(Math.min(1, Math.max(0, 0.5 + k * 0.9)));
}
