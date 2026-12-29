// A die on an online game's canvas, a real cube turned in space and seen from straight above: it
// tumbles in on an axis of its own and settles with the face the server drew on top. Seen without
// perspective, every face is a flat stretch of the page, so the canvas draws rounded faces and round
// pips itself and the cube costs a few dozen fills.

type M = readonly number[];

const mul = (a: M, b: M): number[] => {
  const o: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[c + 3]! + a[r * 3 + 2]! * b[c + 6]!);
  return o;
};

/** A turn about a unit axis. */
function turn(x: number, y: number, z: number, a: number): number[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 1 - c;
  return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
}

/** Each face: its outward normal and its two edges, opposite faces adding to seven. */
const FACES: readonly { n: number; u: readonly number[]; v: readonly number[]; o: readonly number[] }[] = [
  { n: 1, o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: 6, o: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { n: 2, o: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: 5, o: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: 3, o: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: 4, o: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
];

/** The turn that brings a number to the top (towards the eye). */
const UP: Record<number, number[]> = {
  1: turn(1, 0, 0, 0),
  6: turn(1, 0, 0, Math.PI),
  2: turn(1, 0, 0, Math.PI / 2),
  5: turn(1, 0, 0, -Math.PI / 2),
  3: turn(0, 1, 0, -Math.PI / 2),
  4: turn(0, 1, 0, Math.PI / 2),
};

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** The light comes from over the player's left shoulder. */
const LIGHT = [-0.36, -0.48, 0.8] as const;

export class Die {
  private value = 1;
  /** Seconds into the throw, and how long it takes; settled past the end. */
  private t = 1;
  private secs = 1;
  private axis: [number, number, number] = [1, 0, 0];
  private spin = 0;
  private lie = 0;
  private from: [number, number] = [0, 0];

  /** Lying still with `value` up. */
  rest(value: number): void {
    this.value = value;
    this.t = this.secs;
  }

  /** Throw it: in from `from` (page px off its place), settling on `value` after `secs`. */
  throw(value: number, secs: number, from: [number, number]): void {
    this.value = value;
    this.secs = secs;
    this.t = 0;
    this.from = from;
    this.lie = (Math.random() - 0.5) * 0.5;
    // it rolls the way it travels
    const long = Math.hypot(from[0], from[1]) || 1;
    this.axis = [from[1] / long, -from[0] / long, 0.22];
    const n = Math.hypot(...this.axis);
    this.axis = [this.axis[0] / n, this.axis[1] / n, this.axis[2] / n];
    this.spin = Math.PI * (3.2 + Math.random() * 1.6);
  }

  update(dt: number): void {
    this.t = Math.min(this.secs, this.t + dt);
  }

  draw(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
    const k = this.secs > 0 ? this.t / this.secs : 1;
    const left = (1 - k) ** 2.4;
    const lift = Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k) ** 1.4 * size * 0.75;
    const px = x + this.from[0] * left;
    const py = y + this.from[1] * left;
    // lying still it is tipped a touch, so it reads as a cube and not a tile
    const tilt = mul(turn(1, 0, 0, 0.2), turn(0, 1, 0, 0.16));
    const m = mul(tilt, mul(turn(...this.axis, -this.spin * left), mul(turn(0, 0, 1, this.lie), UP[this.value]!)));
    const h = size / 2;
    g.save();
    g.translate(px, py);
    g.fillStyle = `rgba(0, 0, 0, ${0.42 - 0.2 * Math.min(1, lift / size)})`;
    g.beginPath();
    g.ellipse(size * 0.1 + lift * 0.25, size * 0.16 + lift * 0.4, h * (1.12 + lift / size / 3), h * (1.06 + lift / size / 3), 0, 0, Math.PI * 2);
    g.fill();
    g.translate(0, -lift);
    const big = 1 + lift / size / 4;
    g.scale(big, big);
    for (const f of FACES) {
      const at = (p: readonly number[]) => [m[0]! * p[0]! + m[1]! * p[1]! + m[2]! * p[2]!, m[3]! * p[0]! + m[4]! * p[1]! + m[5]! * p[2]!, m[6]! * p[0]! + m[7]! * p[1]! + m[8]! * p[2]!] as const;
      const o = at(f.o);
      if (o[2] <= 0.02) continue;
      const u = at(f.u);
      const v = at(f.v);
      const lit = Math.max(0, o[0] * LIGHT[0] + o[1] * LIGHT[1] + o[2] * LIGHT[2]);
      const shade = 0.5 + 0.5 * lit;
      g.save();
      g.transform(u[0], u[1], v[0], v[1], o[0] * h, o[1] * h);
      // the corner's own round edge, a shade darker, under the face
      g.fillStyle = `rgb(${Math.round(206 * shade)}, ${Math.round(210 * shade)}, ${Math.round(216 * shade)})`;
      g.beginPath();
      g.roundRect(-h, -h, size, size, size * 0.12);
      g.fill();
      g.fillStyle = `rgb(${Math.round(250 * shade)}, ${Math.round(251 * shade)}, ${Math.round(253 * shade)})`;
      g.beginPath();
      g.roundRect(-h * 0.94, -h * 0.94, size * 0.94, size * 0.94, size * 0.2);
      g.fill();
      const r = size * (f.n === 1 ? 0.125 : 0.092);
      for (const [a, b] of PIPS[f.n]!) {
        const cx = a * size * 0.25;
        const cy = b * size * 0.25;
        g.fillStyle = f.n === 1 ? '#c22f38' : '#17222c';
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(255, 255, 255, 0.2)';
        g.beginPath();
        g.arc(cx + r * 0.25, cy + r * 0.3, r * 0.5, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
    g.restore();
  }
}
