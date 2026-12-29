// The flight's own clock. The server's time reaches this page in messages that arrive early and
// late, so the estimate of it (net/clock.ts) steps by a few milliseconds whenever one does, and a
// rocket drawn from it twitches. This clock runs on the frames instead: each one adds exactly the
// time since the last, and the estimate only leans on it, making it run a touch fast or slow (never
// by more than LEAN) until the two agree. The rocket therefore moves by the same amount every frame.

/** The most the clock runs fast or slow while it closes on the server's: 8%. */
const LEAN = 0.08;
/** How much of the gap it would close in a second, if LEAN let it. */
const PULL = 2.5;
/** Further off than this (ms) isn't drift: the tab slept, or a round was joined midway. Start there. */
const JUMP_MS = 400;

export class FlightClock {
  private t = 0;

  /** ms since the launch, as drawn. */
  get now(): number {
    return this.t;
  }

  /** Begin at `ms` into the flight. */
  start(ms: number): void {
    this.t = Math.max(0, ms);
  }

  /** One frame of `dt` seconds, with the server's clock putting the flight at `target` ms. */
  step(dt: number, target: number): number {
    const ms = Math.max(0, dt) * 1000;
    const next = this.t + ms;
    const gap = target - next;
    if (Math.abs(gap) > JUMP_MS) this.t = Math.max(0, target);
    else {
      const lean = LEAN * ms;
      this.t = next + Math.min(lean, Math.max(-lean, gap * (1 - Math.exp(-PULL * dt))));
    }
    return this.t;
  }

  /** The flight is over at `end` ms: settle there quickly rather than snap (the crash was known a moment late). */
  land(dt: number, end: number): number {
    const gap = end - this.t;
    if (Math.abs(gap) > JUMP_MS) this.t = end;
    else this.t += gap * (1 - Math.exp(-Math.max(0, dt) * 28));
    return this.t;
  }
}
