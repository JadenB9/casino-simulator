// 2.2: how an elevator car travels: off gently, past the storeys at an even pace, and to a stop
// level with a floor. How long it takes isn't known when it sets off (the other floor may still be
// loading): it keeps going by storeys until it's told it may stop, then brakes so that it comes to
// rest exactly on one. No picture and no sound here, only the movement (the tests run it).

/** From one floor of the shaft to the next (m). */
export const STOREY = 3.6;
/** Its pace: few enough storeys a second that their light going by never flickers (under 3 a second). */
export const FAST = 2.2 * STOREY;
/** Getting going, and coming to rest (s). */
const UP_S = 0.65;
const DOWN_S = 0.95;
/** At most this many storeys go by, however far it is. */
const MOST = 5;

export class Travel {
  /** How far it has come (m), always up; `dir` says which way that is. */
  pos = 0;
  v = 0;
  /** -1 braking … 1 setting off, for what you feel of it. */
  push = 0;
  there = false;
  readonly dir: 1 | -1;
  private readonly fast: number;
  private readonly plan: number;
  /** Braking: where it began, where it ends, and how far in (0-1). */
  private brake: { from: number; to: number; q: number; u: number } | null = null;

  constructor(
    private readonly from: number,
    private readonly to: number,
  ) {
    this.dir = to >= from ? 1 : -1;
    this.plan = Math.max(1, Math.min(MOST, Math.abs(to - from))) * STOREY;
    // (one storey: as fast as leaves room to stop again)
    this.fast = Math.min(FAST, this.plan / ((UP_S + DOWN_S) / 2));
  }

  /** Every frame. `may`: the floor it's going to is ready behind the doors. */
  update(dt: number, may: boolean): void {
    if (this.there) return;
    let left = Math.min(dt, 0.1);
    while (left > 1e-6 && !this.there) {
      const h = Math.min(left, 1 / 120);
      left -= h;
      this.step(h, may);
    }
  }

  private step(h: number, may: boolean): void {
    const b = this.brake;
    if (b) {
      b.u = Math.min(1, b.u + h / b.q);
      const k = 1 - b.u;
      this.pos = b.to - (b.to - b.from) * k * k;
      this.v = this.fast * k;
      this.push = -Math.sin(Math.min(1, b.u * 1.15) * Math.PI);
      if (b.u >= 1) {
        this.pos = b.to;
        this.v = 0;
        this.push = 0;
        this.there = true;
      }
      return;
    }
    if (this.v < this.fast) {
      this.v = Math.min(this.fast, this.v + (this.fast * h) / UP_S);
      this.push = Math.sin((this.v / this.fast) * Math.PI);
      this.pos += this.v * h;
      if (this.v < this.fast) return;
      this.push = 0;
    } else this.pos += this.v * h;
    if (!may) return;
    const need = (this.fast * DOWN_S) / 2;
    const stop = Math.max(this.plan, Math.ceil((this.pos + need) / STOREY - 1e-3) * STOREY);
    const gap = stop - need - this.pos;
    // (near enough to where the brakes go on: what's left is taken up in the braking)
    if (gap <= this.v * h) this.brake = { from: this.pos, to: stop, q: (2 * (stop - this.pos)) / this.fast, u: 0 };
  }

  /** How much of the way it has come, 0-1: what the display counts by. It never gets there early. */
  get done(): number {
    const cruise = (p: number) => Math.min(0.9, (p / (this.plan + STOREY * 0.5)) * 0.95);
    const b = this.brake;
    if (!b) return cruise(this.pos);
    const at = cruise(b.from);
    return at + (1 - at) * (1 - (1 - b.u) ** 2);
  }

  /** The floor going by now. */
  get level(): number {
    return Math.round(this.from + (this.to - this.from) * this.done);
  }

  /** How far up the shaft the car is from where it stood (m; down is less than nothing). */
  get rise(): number {
    return this.pos * this.dir;
  }
}
