// High Roller, the arcade's pinball table: its layout and its ball, in metres on the playfield
// (x to the right of its middle, y up the table from the drain). What it looks like is in
// machines.ts; this is only where things are and what the ball does to them.

export const R = 0.0135;
export const FIELD = { x0: -0.25, x1: 0.25, y0: 0, y1: 1.0, lane: 0.212 } as const;
/** The middle of the field without the plunger's lane. */
export const MID = (FIELD.x0 + FIELD.lane) / 2;
const G = 1.55;
const H = 1 / 1000;

export interface Seg {
  a: [number, number];
  b: [number, number];
  /** How much of its speed the ball keeps, a kick it gets (m/s), what it is. */
  e: number;
  kick?: number;
  id?: string;
}

const mirror = (x: number) => 2 * MID - x;

/** The arch over the top, from the left wall to the right. */
export const ARCH = { x: 0, y: 0.74, rx: 0.25, ry: 0.245 } as const;
const arch: [number, number][] = Array.from({ length: 33 }, (_, i) => {
  const a = Math.PI - (i / 32) * Math.PI;
  return [ARCH.x + Math.cos(a) * ARCH.rx, ARCH.y + Math.sin(a) * ARCH.ry];
});

/** The guides down to the flippers and the kicking corners over them, the left side's (the right is its mirror). */
export const GUIDE: [number, number][] = [[-0.215, 0.305], [-0.215, 0.232], [-0.118, 0.153]];
export const SLING: [number, number][] = [[-0.178, 0.312], [-0.178, 0.243], [-0.124, 0.198]];

export const BUMPERS = [
  { x: -0.078, y: 0.7, r: 0.03 },
  { x: 0.056, y: 0.712, r: 0.03 },
  { x: -0.016, y: 0.595, r: 0.03 },
] as const;
/** Rubber posts. */
export const POSTS = [
  { x: -0.196, y: 0.6, r: 0.007 },
  { x: 0.163, y: 0.56, r: 0.007 },
  { x: -0.215, y: 0.312, r: 0.006 },
  { x: mirror(-0.215), y: 0.312, r: 0.006 },
] as const;
/** The short walls between the three lanes at the top; the lanes' middles. */
export const TOPS = [-0.094, -0.044, 0.006, 0.056] as const;
export const TOP_Y = [0.828, 0.885] as const;
export const ROLLS = [-0.069, -0.019, 0.031] as const;
/** The four suits to knock down on the left, the three letters on the right. */
export const DROPS = [0.4, 0.44, 0.48, 0.52] as const;
export const DROP_X = -0.226;
export const BARS = [0.4, 0.45, 0.5] as const;
export const BAR_X = 0.19;
/** The saucer: a ball that comes to it slowly is held, then thrown back. */
export const CUP = { x: 0.155, y: 0.655, r: 0.017 } as const;

export const FLIP = { y: 0.135, off: 0.088, len: 0.073, r0: 0.011, r1: 0.0065, rest: -0.5, up: 0.52, speed: 27 } as const;
/** Where a flipper turns: 0 the left one, 1 the right. */
export const PIVOT = [
  [MID - FLIP.off, FLIP.y],
  [MID + FLIP.off, FLIP.y],
] as const;

const line = (pts: [number, number][], e: number, more: Partial<Seg> = {}): Seg[] => pts.slice(1).map((b, i) => ({ a: pts[i]!, b, e, ...more }));
const flip = (pts: [number, number][]): [number, number][] => pts.map(([x, y]) => [mirror(x), y]);

const WALLS: Seg[] = [
  { a: [FIELD.x0, 0], b: [FIELD.x0, ARCH.y], e: 0.45 },
  { a: [FIELD.x1, 0], b: [FIELD.x1, ARCH.y], e: 0.45 },
  ...line(arch, 0.35),
  { a: [FIELD.lane, 0], b: [FIELD.lane, 0.7], e: 0.45 },
  { a: [FIELD.lane, 0.045], b: [FIELD.x1, 0.045], e: 0.1, id: 'plunger' },
  ...line(GUIDE, 0.4),
  ...line(flip(GUIDE), 0.4),
  { a: SLING[0]!, b: SLING[1]!, e: 0.5 },
  { a: SLING[1]!, b: SLING[2]!, e: 0.5 },
  { a: SLING[0]!, b: SLING[2]!, e: 0.7, kick: 0.95, id: 'sling:0' },
  { a: [mirror(SLING[0]![0]), SLING[0]![1]], b: [mirror(SLING[1]![0]), SLING[1]![1]], e: 0.5 },
  { a: [mirror(SLING[1]![0]), SLING[1]![1]], b: [mirror(SLING[2]![0]), SLING[2]![1]], e: 0.5 },
  { a: [mirror(SLING[0]![0]), SLING[0]![1]], b: [mirror(SLING[2]![0]), SLING[2]![1]], e: 0.7, kick: 0.95, id: 'sling:1' },
  ...TOPS.map((x): Seg => ({ a: [x, TOP_Y[0]], b: [x, TOP_Y[1]], e: 0.4 })),
  ...BARS.map((y, i): Seg => ({ a: [BAR_X, y - 0.016], b: [BAR_X, y + 0.016], e: 0.5, id: `bar:${i}` })),
  // behind the targets, so nothing gets stuck there
  { a: [BAR_X, 0.376], b: [FIELD.lane, 0.345], e: 0.4 },
  { a: [BAR_X, 0.524], b: [FIELD.lane, 0.57], e: 0.4 },
  { a: [BAR_X + 0.004, 0.376], b: [BAR_X + 0.004, 0.524], e: 0.4 },
  { a: [FIELD.x0, 0.352], b: [DROP_X - 0.004, 0.378], e: 0.4 },
  { a: [FIELD.x0, 0.57], b: [DROP_X - 0.004, 0.542], e: 0.4 },
  { a: [DROP_X - 0.006, 0.378], b: [DROP_X - 0.006, 0.542], e: 0.4 },
];
/** Shut once the ball is out of the plunger's lane. */
export const GATE: Seg = { a: [FIELD.lane, 0.7], b: [FIELD.x1 - 0.001, 0.785], e: 0.3 };

export type PinEvent =
  | { k: 'bumper'; n: number }
  | { k: 'sling'; n: number }
  | { k: 'drop' | 'bar' | 'roll'; n: number }
  | { k: 'bank' | 'bars' | 'rolls' | 'cup' | 'jackpot' | 'eject' | 'launch' | 'save' | 'drain' | 'over' | 'flip' | 'wall' };

export class Pinball {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** Each flipper's turn over the level (rad), and how fast. */
  readonly angle = [FLIP.rest as number, FLIP.rest as number];
  private readonly turn = [0, 0];
  readonly press = [false, false];
  /** The plunger, drawn back (0 to 1). */
  pull = 0;
  ball = 1;
  score = 0;
  mult = 1;
  over = false;
  /** What's lit: suits down, letters, lanes; the saucer's jackpot. */
  readonly drops = [false, false, false, false];
  readonly bars = [false, false, false];
  readonly rolls = [false, false, false];
  jackpot = false;
  banks = 0;
  /** When each bumper and corner last kicked (the table's own seconds), for its light. */
  readonly lit = new Float32Array(5).fill(-9);
  t = 0;
  private gate = false;
  private saved = 0;
  private held = 0;
  private wait = 0;
  private still = 0;
  private left = 0;
  readonly events: PinEvent[] = [];

  constructor(private readonly rnd: () => number = Math.random) {
    this.feed();
  }

  /** A ball in the plunger's lane. */
  private feed(): void {
    this.x = (FIELD.lane + FIELD.x1) / 2;
    this.y = 0.045 + R + 0.001;
    this.vx = this.vy = 0;
    this.gate = false;
    this.pull = 0;
    this.still = 0;
  }

  /** Waiting to be shot. */
  get ready(): boolean {
    return !this.over && !this.gate && this.y < 0.1 && this.x > FIELD.lane && Math.abs(this.vy) < 0.1 && this.wait <= 0;
  }

  launch(): void {
    if (!this.ready || this.pull < 0.04) {
      this.pull = 0;
      return;
    }
    this.vy = 1.05 + 1.35 * this.pull + (this.rnd() - 0.5) * 0.03;
    this.pull = 0;
    this.saved = 9;
    this.events.push({ k: 'launch' });
  }

  /** A flipper's button: 0 left, 1 right. Pressing one moves the lit lanes along, too. */
  flip(i: 0 | 1, on: boolean): void {
    if (on === this.press[i]) return;
    this.press[i] = on;
    if (!on || this.over) return;
    this.events.push({ k: 'flip' });
    const r = this.rolls;
    if (i) r.unshift(r.pop()!);
    else r.push(r.shift()!);
  }

  step(dt: number): void {
    this.left = Math.min(this.left + dt, 0.06);
    while (this.left >= H) {
      this.left -= H;
      this.tick();
    }
  }

  private tick(): void {
    this.t += H;
    for (const i of [0, 1] as const) {
      const to = this.press[i] && !this.over ? FLIP.up : FLIP.rest;
      const was = this.angle[i]!;
      const v = to > was ? FLIP.speed : -FLIP.speed * 0.7;
      const now = to > was ? Math.min(to, was + v * H) : Math.max(to, was + v * H);
      this.angle[i] = now;
      this.turn[i] = (now - was) / H;
    }
    if (this.over) return;
    if (this.wait > 0) {
      if ((this.wait -= H) <= 0) this.feed();
      return;
    }
    if (this.held > 0) {
      if ((this.held -= H) > 0) return;
      this.vx = -0.75 - this.rnd() * 0.25;
      this.vy = -0.25 + this.rnd() * 0.3;
      this.events.push({ k: 'eject' });
    }
    if (this.saved > 0 && this.gate) this.saved -= H;
    this.vy -= G * H;
    const drag = 1 - 0.12 * H;
    this.vx *= drag;
    this.vy *= drag;
    const v = Math.hypot(this.vx, this.vy);
    if (v > 3.4) {
      this.vx *= 3.4 / v;
      this.vy *= 3.4 / v;
    }
    this.x += this.vx * H;
    this.y += this.vy * H;

    for (const s of WALLS) this.wall(s);
    if (this.gate) this.wall(GATE);
    else if (this.x < FIELD.lane - R && this.y > 0.5) this.gate = true;
    for (let i = 0; i < 4; i++) if (!this.drops[i]) this.wall({ a: [DROP_X, DROPS[i]! - 0.0185], b: [DROP_X, DROPS[i]! + 0.0185], e: 0.4, id: `drop:${i}` });
    for (const p of POSTS) this.round(p.x, p.y, p.r, 0.6, 0);
    BUMPERS.forEach((b, i) => {
      if (this.round(b.x, b.y, b.r, 0.5, 1.15)) {
        this.lit[i] = this.t;
        this.add(100);
        this.events.push({ k: 'bumper', n: i });
      }
    });
    this.flipper(0);
    this.flipper(1);

    for (let i = 0; i < 3; i++) {
      if (this.rolls[i] || Math.abs(this.x - ROLLS[i]!) > 0.02 || Math.abs(this.y - 0.855) > 0.012) continue;
      this.rolls[i] = true;
      this.add(250);
      this.events.push({ k: 'roll', n: i });
      if (this.rolls.every(Boolean)) {
        this.rolls.fill(false);
        this.mult = Math.min(6, this.mult + 1);
        this.add(1000);
        this.events.push({ k: 'rolls' });
      }
    }
    if (this.held <= 0 && this.gate && Math.hypot(this.x - CUP.x, this.y - CUP.y) < CUP.r && v < 1.5 && this.vx > -0.3) {
      this.x = CUP.x;
      this.y = CUP.y;
      this.vx = this.vy = 0;
      this.held = 1.1;
      if (this.jackpot) {
        this.jackpot = false;
        this.add(10_000);
        this.events.push({ k: 'jackpot' });
      } else {
        this.add(1000);
        this.events.push({ k: 'cup' });
      }
    }

    // wedged somewhere: a nudge
    this.still = v < 0.03 && !this.ready ? this.still + H : 0;
    if (this.still > 1.2 && this.gate) {
      this.vx = (this.rnd() - 0.5) * 0.8;
      this.vy = 0.5;
      this.still = 0;
    }
    if (this.y < -0.03) this.drain();
  }

  private drain(): void {
    if (this.saved > 0) {
      this.saved = 0;
      this.wait = 0.7;
      this.events.push({ k: 'save' });
      return;
    }
    this.events.push({ k: 'drain' });
    this.mult = 1;
    if (this.ball >= 3) {
      this.over = true;
      this.events.push({ k: 'over' });
      return;
    }
    this.ball++;
    this.wait = 1;
  }

  private add(v: number): void {
    this.score += v * this.mult;
  }

  /** Off a surface with normal n at speed `vn` of its own toward the ball. */
  private bounce(nx: number, ny: number, e: number, kick: number, sx = 0, sy = 0): number {
    const v = (this.vx - sx) * nx + (this.vy - sy) * ny;
    if (v >= 0) return 0;
    const k = -(1 + (v > -0.12 ? 0 : e)) * v;
    this.vx += nx * k;
    this.vy += ny * k;
    if (kick && v < -0.08) {
      const out = this.vx * nx + this.vy * ny;
      if (out < kick) {
        this.vx += nx * (kick - out);
        this.vy += ny * (kick - out);
      }
      return 2;
    }
    return v < -0.25 ? 1 : 0;
  }

  private wall(s: Seg): void {
    const [ax, ay] = s.a;
    const dx = s.b[0] - ax;
    const dy = s.b[1] - ay;
    const u = Math.max(0, Math.min(1, ((this.x - ax) * dx + (this.y - ay) * dy) / (dx * dx + dy * dy)));
    const nx = this.x - (ax + dx * u);
    const ny = this.y - (ay + dy * u);
    const d = Math.hypot(nx, ny);
    if (d >= R || d < 1e-7) return;
    this.x += (nx / d) * (R - d);
    this.y += (ny / d) * (R - d);
    const hit = this.bounce(nx / d, ny / d, s.e, s.kick ?? 0);
    if (!hit) return;
    const [what, n] = (s.id ?? '').split(':') as [string, string];
    const i = Number(n);
    if (what === 'sling' && hit === 2) {
      this.lit[3 + i] = this.t;
      this.add(10);
      this.events.push({ k: 'sling', n: i });
    } else if (what === 'drop') {
      this.drops[i] = true;
      this.add(500);
      this.events.push({ k: 'drop', n: i });
      if (this.drops.every(Boolean)) {
        this.drops.fill(false);
        this.banks++;
        this.add(5000);
        this.events.push({ k: 'bank' });
      }
    } else if (what === 'bar') {
      if (!this.bars[i]) this.events.push({ k: 'bar', n: i });
      this.bars[i] = true;
      this.add(300);
      if (this.bars.every(Boolean)) {
        this.bars.fill(false);
        this.jackpot = true;
        this.add(2000);
        this.events.push({ k: 'bars' });
      }
    } else this.events.push({ k: 'wall' });
  }

  private round(x: number, y: number, r: number, e: number, kick: number): boolean {
    const nx = this.x - x;
    const ny = this.y - y;
    const d = Math.hypot(nx, ny);
    if (d >= R + r || d < 1e-7) return false;
    this.x = x + (nx / d) * (R + r);
    this.y = y + (ny / d) * (R + r);
    return this.bounce(nx / d, ny / d, e, kick) === 2;
  }

  /** The way a flipper points, as a unit vector. */
  way(i: 0 | 1): [number, number] {
    const a = this.angle[i]!;
    return [(i ? -1 : 1) * Math.cos(a), Math.sin(a)];
  }

  private flipper(i: 0 | 1): void {
    const [px, py] = PIVOT[i];
    const [dx, dy] = this.way(i);
    const u = Math.max(0, Math.min(1, ((this.x - px) * dx + (this.y - py) * dy) / FLIP.len));
    const r = FLIP.r0 + (FLIP.r1 - FLIP.r0) * u;
    const cx = px + dx * FLIP.len * u;
    const cy = py + dy * FLIP.len * u;
    const nx = this.x - cx;
    const ny = this.y - cy;
    const d = Math.hypot(nx, ny);
    if (d >= R + r || d < 1e-7) return;
    this.x = cx + (nx / d) * (R + r);
    this.y = cy + (ny / d) * (R + r);
    // (the left one turns against the clock going up, the right one with it)
    const w = this.turn[i]! * (i ? -1 : 1);
    this.bounce(nx / d, ny / d, 0.35, 0, -w * (cy - py), w * (cx - px));
  }

  /** What the machine does when nobody plays: shoots, and flips when the ball is over a flipper. */
  auto(): void {
    if (this.ready) {
      this.pull = 0.55 + this.rnd() * 0.4;
      this.launch();
    }
    for (const i of [0, 1] as const) {
      const [dx] = this.way(0);
      void dx;
      const off = (this.x - PIVOT[i][0]) * (i ? -1 : 1);
      const over = off > 0.018 && off < FLIP.len + 0.016 && this.y < FLIP.y + 0.03 && this.y > FLIP.y - 0.06 && this.vy < 0.2;
      this.flip(i, over || (this.press[i]! && this.angle[i]! < FLIP.up - 0.02));
    }
  }
}
