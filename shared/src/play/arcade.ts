// 2.2: the arcade at Lucky Lanes and the machine in an apartment. Neon Runner and the pinball table
// run on the player's own screen (client/src/world/play/arcade/); the server knows who is at which
// machine, for how long, and takes no score that time couldn't give. Hoops, the basketball machine,
// is played out here: each throw the same for everyone who watches.

import { intOf, type PlayEvent, type PlayMsg } from './protocol.ts';

export type Machine = 'runner' | 'pinball' | 'hoops' | 'air';

export interface ArcadeState {
  p: { id: number; name: string } | null;
  g: Machine;
  /** When this game began (server ms), 0 between games. */
  at: number;
  /** Hoops: points so far, and when the last ball was thrown. */
  v: number;
  last: number;
}

/** The most a machine gives: to begin with, and for each second played. */
const PACE: Record<'runner' | 'pinball', [number, number]> = { runner: [1500, 600], pinball: [70_000, 3500] };
export const BOARD_OF: Partial<Record<Machine, string>> = { runner: 'arcade', pinball: 'pinball', hoops: 'hoops' };

/** Which machine a station is: by its id on the lanes floor, by what was bought in an apartment. */
export function machineOf(at: string): Machine | null {
  return at.startsWith('cab:') ? 'runner' : at.startsWith('pin:') ? 'pinball' : at.startsWith('hoop:') ? 'hoops' : at.startsWith('air:') || at.endsWith(':air') ? 'air' : null;
}

export const freshArcade = (at: string): ArcadeState => ({ p: null, g: machineOf(at) ?? 'runner', at: 0, v: 0, last: 0 });

export interface ArcadeCtx {
  id: number;
  name: string;
  now: number;
  emit: (e: PlayEvent) => void;
  score: (board: string, id: number, v: number) => void;
}

export function arcadeAct(s: ArcadeState, m: PlayMsg, c: ArcadeCtx): string | null {
  if (m.k === 'join') {
    if (s.p && s.p.id !== c.id) return `${s.p.name} is on this one.`;
    // (an apartment's cabinet is whichever one was bought)
    if (m.g === 'runner' || m.g === 'pinball') s.g = s.g === 'hoops' || s.g === 'air' ? s.g : m.g;
    s.p = { id: c.id, name: c.name };
    s.at = s.v = s.last = 0;
    return null;
  }
  if (s.p?.id !== c.id) return 'You’re not at this machine.';
  if (m.k === 'leave') {
    arcadeLeave(s, c);
    return null;
  }
  if (m.k === 'start') {
    finish(s, c);
    s.at = s.g === 'hoops' ? c.now + HOOP.ready : c.now;
    s.v = s.last = 0;
    c.emit({ k: 'start', at: s.at });
    return null;
  }
  if (m.k === 'shot' && s.g === 'hoops') {
    const a = intOf(m, 'a', -1000, 1000);
    const p = intOf(m, 'p', 0, 1000);
    const t = c.now - s.at;
    if (a === null || p === null || !s.at) return 'That throw didn’t count.';
    // (a throw as the clock runs out, a little early at the start: the line's delay)
    if (t < -200 || t > HOOP.ms + 250 || c.now - s.last < HOOP.every - 120) return null;
    s.last = c.now;
    const made = throwBall(a, p, t).made;
    if (made) s.v += hoopWorth(t);
    c.emit({ k: 'ball', at: c.now, by: c.id, a, p, t, made });
    return null;
  }
  if (m.k === 'over') {
    if (!s.at) return null;
    const v = intOf(m, 'v', 0, 99_999_999);
    if (s.g === 'runner' || s.g === 'pinball') {
      const [first, each] = PACE[s.g];
      if (v !== null && v <= first + (each * (c.now - s.at)) / 1000) {
        s.v = v;
        finish(s, c);
      }
    } else finish(s, c);
    s.at = 0;
    return null;
  }
  return 'That isn’t something to do here.';
}

/** The game's score goes up on its board. */
function finish(s: ArcadeState, c: ArcadeCtx): void {
  const board = BOARD_OF[s.g];
  if (!s.at || !s.p || !board || s.v <= 0) return;
  c.score(board, s.p.id, s.v);
  c.emit({ k: 'score', at: c.now, by: s.p.id, v: s.v });
}

export function arcadeLeave(s: ArcadeState, c: ArcadeCtx): boolean {
  if (s.p?.id !== c.id) return false;
  if (s.g === 'hoops') finish(s, c);
  s.p = null;
  s.at = s.v = s.last = 0;
  return true;
}

// --- hoops ------------------------------------------------------------------------------------------

/** The machine, in its own frame: x to the thrower's right, y up, z toward them; metres. */
export const HOOP = {
  ms: 45_000,
  ready: 2600,
  /** The last seconds count three; the hoop starts to move after these. */
  hot: 10_000,
  moves: 15_000,
  every: 420,
  ball: 0.085,
  /** The ring: its height, how far down the lane, its radius; the board behind it. */
  y: 2.05,
  z: -0.72,
  r: 0.17,
  board: { z: -0.97, x: 0.31, y0: 1.95, y1: 2.5 },
  /** Where a ball leaves the hands, how wide the lane, how far over the hoop goes. */
  from: { y: 1.58, z: 1.22 },
  half: 0.44,
  swing: 0.24,
} as const;

export const hoopWorth = (t: number): number => (t > HOOP.ms - HOOP.hot ? 3 : 2);

/** Where the hoop is across the lane, `t` ms into the game: still, then over and back every 3.6 s. */
export function hoopX(t: number): number {
  const u = t - HOOP.moves;
  if (u <= 0) return 0;
  const k = (u / 3600) % 1;
  return HOOP.swing * (k < 0.25 ? k * 4 : k < 0.75 ? 2 - k * 4 : k * 4 - 4);
}

/** One ball thrown: `a` across (-1000 to 1000), `p` how hard (0 to 1000), `t` ms into the game. */
export class HoopBall {
  x = 0;
  y: number = HOOP.from.y;
  z: number = HOOP.from.z;
  vx: number;
  vy: number;
  vz: number;
  /** ms since it left the hands. */
  ms = 0;
  made = false;
  lost = false;
  done = false;
  /** When it met the ring or the board, and dropped through (ms, how hard). */
  readonly knocks: { ms: number; k: 'rim' | 'board' | 'net'; v: number }[] = [];

  private readonly t: number;

  constructor(a: number, p: number, t: number) {
    this.t = t;
    const v = 3.9 + (2.3 * p) / 1000;
    this.vx = (a / 1000) * 0.62;
    this.vy = v * 0.788;
    this.vz = -v * 0.6157;
  }

  step(): void {
    const h = 1 / 240;
    const R = HOOP.ball;
    this.ms += 1000 * h;
    this.vy -= 9.81 * h;
    const was = this.y;
    this.x += this.vx * h;
    this.y += this.vy * h;
    this.z += this.vz * h;
    const b = HOOP.board;
    const hx = hoopX(this.t + this.ms);
    if (this.vz < 0 && this.z < b.z + R && this.z > b.z - 0.1 && this.y > b.y0 - R && this.y < b.y1 + R && this.x > hx - b.x - R && this.x < hx + b.x + R) {
      this.z = b.z + R;
      this.knocks.push({ ms: this.ms, k: 'board', v: -this.vz });
      this.vz *= -0.55;
      this.vx *= 0.85;
    }
    // the nearest point of the ring
    const dx = this.x - hx;
    const dz = this.z - HOOP.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1e-6) {
      const nx = this.x - (hx + (dx / d) * HOOP.r);
      const ny = this.y - HOOP.y;
      const nz = this.z - (HOOP.z + (dz / d) * HOOP.r);
      const n = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (n < R && n > 1e-6) {
        const v = (this.vx * nx + this.vy * ny + this.vz * nz) / n;
        this.x += (nx / n) * (R - n);
        this.y += (ny / n) * (R - n);
        this.z += (nz / n) * (R - n);
        if (v < 0) {
          const k = (-1.42 * v) / n;
          this.vx += nx * k;
          this.vy += ny * k;
          this.vz += nz * k;
          if (v < -0.4) this.knocks.push({ ms: this.ms, k: 'rim', v: -v });
        }
      }
    }
    // over the board and behind it: that one's lost
    if (this.z < b.z) this.lost = true;
    if (!this.made && !this.lost && was >= HOOP.y && this.y < HOOP.y && d < HOOP.r) {
      this.made = true;
      this.knocks.push({ ms: this.ms, k: 'net', v: 1 });
    }
    // through the net it hardly swings out
    if (this.made && this.y > HOOP.y - 0.35) {
      this.vx -= (this.vx - 0) * 9 * h;
      this.vz -= this.vz * 9 * h;
    }
    if (this.x < -HOOP.half + R || this.x > HOOP.half - R) {
      this.x = this.x < 0 ? R - HOOP.half : HOOP.half - R;
      this.vx *= -0.5;
    }
    if (this.z < -1.15 + R) {
      this.z = R - 1.15;
      this.vz *= -0.4;
    }
    if (this.y < 1.02 || this.ms > 3000) this.done = true;
  }
}

/** A throw to its end. */
export function throwBall(a: number, p: number, t: number): HoopBall {
  const b = new HoopBall(a, p, t);
  while (!b.done) b.step();
  return b;
}
