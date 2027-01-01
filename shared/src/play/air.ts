// 2.2: air hockey against the house, on the table at Lucky Lanes and the one in an apartment: the
// table's size, the puck and the two mallets, and the one who plays the far end. Metres; x across,
// z along, your end at +z. First to seven.

export const AIR = { w: 0.53, l: 1.08, y: 0.8, goal: 0.17, puck: 0.041, mallet: 0.05, to: 7 } as const;
const H = 1 / 240;

export interface Disc {
  x: number;
  z: number;
  vx: number;
  vz: number;
}
export type AirSound = { k: 'hit' | 'wall' | 'goal'; v: number; by: 0 | 1 };

export class AirHockey {
  readonly puck: Disc = { x: 0, z: 0.25, vx: 0, vz: 0 };
  /** The mallets: 0 yours (+z), 1 the house's. */
  readonly m: [Disc, Disc] = [
    { x: 0, z: AIR.l * 0.72, vx: 0, vz: 0 },
    { x: 0, z: -AIR.l * 0.72, vx: 0, vz: 0 },
  ];
  /** Where you want yours. */
  readonly want = { x: 0, z: AIR.l * 0.72 };
  readonly goals: [number, number] = [0, 0];
  over = false;
  /** Since the last goal, before the puck is in play again (s). */
  wait = 0.8;
  readonly heard: AirSound[] = [];
  private left = 0;
  private stuck = 0;
  private aim = 0;
  private think = 0;
  private readonly rnd: () => number;

  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
  }

  step(dt: number): void {
    this.left = Math.min(this.left + dt, 0.1);
    while (this.left >= H) {
      this.left -= H;
      this.tick();
    }
  }

  private tick(): void {
    this.move(this.m[0], this.want.x, this.want.z, 5.5, 0);
    const to = this.house();
    this.move(this.m[1], to.x, to.z, to.v, 1);
    if (this.over) return;
    if (this.wait > 0) {
      this.wait -= H;
      return;
    }
    const p = this.puck;
    p.vx *= 1 - 0.16 * H;
    p.vz *= 1 - 0.16 * H;
    p.x += p.vx * H;
    p.z += p.vz * H;
    const r = AIR.puck;
    if (Math.abs(p.x) > AIR.w - r) {
      p.x = (p.x < 0 ? -1 : 1) * (AIR.w - r);
      if (Math.abs(p.vx) > 0.15) this.heard.push({ k: 'wall', v: Math.abs(p.vx), by: 0 });
      p.vx *= -0.92;
    }
    const slot = Math.abs(p.x) < AIR.goal - r * 0.6;
    if (Math.abs(p.z) > AIR.l - r && !slot) {
      p.z = (p.z < 0 ? -1 : 1) * (AIR.l - r);
      if (Math.abs(p.vz) > 0.15) this.heard.push({ k: 'wall', v: Math.abs(p.vz), by: 0 });
      p.vz *= -0.92;
    }
    if (Math.abs(p.z) > AIR.l + r) return this.goal(p.z < 0 ? 0 : 1);
    for (const i of [0, 1] as const) {
      const m = this.m[i];
      const dx = p.x - m.x;
      const dz = p.z - m.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      const gap = r + AIR.mallet;
      if (d >= gap || d < 1e-6) continue;
      const nx = dx / d;
      const nz = dz / d;
      p.x = m.x + nx * gap;
      p.z = m.z + nz * gap;
      // (not pushed out through the rail)
      p.x = Math.max(r - AIR.w, Math.min(AIR.w - r, p.x));
      const v = (p.vx - m.vx) * nx + (p.vz - m.vz) * nz;
      if (v < 0) {
        p.vx -= 1.85 * v * nx;
        p.vz -= 1.85 * v * nz;
        this.heard.push({ k: 'hit', v: -v, by: i });
      }
    }
    const s = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    if (s > 4.6) {
      p.vx *= 4.6 / s;
      p.vz *= 4.6 / s;
    }
    // dead on the middle line, where neither reaches: a breath of air
    this.stuck = s < 0.05 && Math.abs(p.z) < 0.09 ? this.stuck + H : 0;
    if (this.stuck > 1.5) {
      p.vz = this.rnd() < 0.5 ? 0.5 : -0.5;
      this.stuck = 0;
    }
  }

  private move(m: Disc, x: number, z: number, v: number, i: 0 | 1): void {
    const r = AIR.mallet;
    const tx = Math.max(r - AIR.w, Math.min(AIR.w - r, x));
    const lo = i === 0 ? r : r - AIR.l;
    const hi = i === 0 ? AIR.l - r : -r;
    const tz = Math.max(lo, Math.min(hi, z));
    let dx = (tx - m.x) / H;
    let dz = (tz - m.z) / H;
    const d = Math.sqrt(dx * dx + dz * dz);
    // (a hand gets up to speed: it doesn't jump)
    const want = Math.min(v, d * 0.12);
    if (d > 1e-6) {
      dx *= want / d;
      dz *= want / d;
    }
    m.vx += (dx - m.vx) * 0.35;
    m.vz += (dz - m.vz) * 0.35;
    m.x = Math.max(r - AIR.w, Math.min(AIR.w - r, m.x + m.vx * H));
    m.z = Math.max(lo, Math.min(hi, m.z + m.vz * H));
  }

  /** The far end: home in front of the goal, across to where the puck will come, out to hit it when it lies there. */
  private house(): { x: number; z: number; v: number } {
    const p = this.puck;
    this.think -= H;
    if (this.think <= 0) {
      this.think = 0.12 + this.rnd() * 0.16;
      this.aim = (this.rnd() - 0.5) * 0.09;
    }
    if (this.wait > 0 || p.z > 0.1 || this.over) return { x: p.x * 0.35, z: -AIR.l * 0.78, v: 0.9 };
    if (p.vz < -0.5) return { x: Math.max(-0.26, Math.min(0.26, p.x + p.vx * 0.12 + this.aim)), z: -AIR.l * 0.82, v: 1.7 };
    // behind it, then through it
    const behind = this.m[1].z < p.z - 0.06;
    return behind ? { x: p.x + this.aim * 0.6, z: p.z + 0.1, v: 1.9 } : { x: p.x + (p.x > 0 ? -0.12 : 0.12), z: p.z - 0.16, v: 1.6 };
  }

  private goal(by: 0 | 1): void {
    this.goals[by]++;
    this.heard.push({ k: 'goal', v: 1, by });
    this.over = this.goals[by] >= AIR.to;
    this.wait = 1.2;
    const p = this.puck;
    p.x = 0;
    p.z = by === 0 ? -0.3 : 0.3;
    p.vx = p.vz = 0;
  }
}
