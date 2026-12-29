// Snakes' board, on a canvas: Start and the eleven squares two dice can reach, in a ring, with the
// dice thrown in the middle. The counter hops square by square to the one the dice make; a square
// with a number multiplies what rides, and a snake strikes. Every movement is eased, and the snakes
// sway while they wait.

import { calm, wave } from '../../app/comfort.ts';
import { diceOf, factorOf, MAX_ROLLS, sumOf, type Board } from '../../../../shared/src/games/snakes/rules.ts';
import { BoardCanvas } from '../online/canvas.ts';
import { Die } from '../online/die.ts';
import { stepText } from '../online/ladder.ts';

/** The ring's cells clockwise from the top left, as column and row of a 4 by 4 grid. */
const RING: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1]];
/** The cell of a sum: Start is 0, two is the next one round, twelve the last. */
const cellOf = (sum: number) => sum - 1;
const GAP = 10;

const factorText = (f: number) => `${(f / 100).toFixed(2)}×`;

export interface RingScene {
  board: Board;
  path: readonly number[];
  playing: boolean;
  bust: boolean;
  mult: number;
}

interface Walk {
  t: number;
  each: number;
  to: number;
  done: () => void;
}

export class Ring {
  readonly board = new BoardCanvas('cl-canvas');
  top = 64;
  private scene: RingScene = { board: 'easy', path: [], playing: false, bust: false, mult: 0 };
  private dice = [new Die(), new Die()];
  private at = 0;
  private walk: Walk | null = null;
  /** The counter going home for the next roll. */
  private home = 0;
  private homeFrom = 0;
  private bite = 0;
  private biting = false;
  private glow = 0;
  private clock = 0;
  private thrown = false;
  private waits: { left: number; done: () => void }[] = [];

  constructor() {
    this.dice[0]!.rest(3);
    this.dice[1]!.rest(4);
  }

  show(s: RingScene): void {
    this.scene = s;
    this.walk = null;
    const last = s.path.at(-1);
    this.at = last === undefined ? 0 : cellOf(sumOf(last));
    this.home = 0;
    if (last !== undefined && !this.thrown) diceOf(last).forEach((v, i) => this.dice[i]!.rest(v));
    this.thrown = false;
    this.biting = s.bust;
    if (!s.bust) this.bite = 0;
  }

  /** Throw the dice, walk the counter, and let a snake have it. */
  async roll(mark: number, safe: boolean, quick: boolean, landed: () => void): Promise<void> {
    const [a, b] = diceOf(mark);
    this.thrown = true;
    this.glow = 0;
    if (this.at !== 0) {
      this.homeFrom = this.at;
      this.home = 1;
      this.at = 0;
    }
    const secs = quick ? 0.42 : 0.85;
    this.dice[0]!.throw(a, secs, [-190, 120]);
    this.dice[1]!.throw(b, secs * 1.08, [-150, 190]);
    await this.wait(secs * 1.02);
    landed();
    await new Promise<void>((done) => {
      this.walk = { t: 0, each: quick ? 0.035 : 0.075, to: cellOf(sumOf(mark)), done };
    });
    if (safe) {
      this.glow = 1;
      await this.wait(quick ? 0.06 : 0.2);
    } else {
      this.biting = true;
      await this.wait(quick ? 0.25 : 0.55);
    }
  }

  /** Waits kept on the frame clock, so the dice and the counter never drift apart. */
  private wait(secs: number): Promise<void> {
    return new Promise((done) => this.waits.push({ left: secs, done }));
  }

  frame(dt: number): void {
    if (!this.board.begin()) return;
    const step = Math.min(dt, 0.05);
    this.clock += step;
    for (const d of this.dice) d.update(step);
    for (const w of this.waits) w.left -= step;
    const over = this.waits.filter((w) => w.left <= 0);
    this.waits = this.waits.filter((w) => w.left > 0);
    this.home = Math.max(0, this.home - step * 3.2);
    this.glow = Math.max(0, this.glow - step * 1.4);
    if (this.biting) this.bite = Math.min(1, this.bite + step * 5);
    if (this.walk) {
      this.walk.t += step;
      if (this.walk.t >= this.walk.each * this.walk.to) {
        this.at = this.walk.to;
        const { done } = this.walk;
        this.walk = null;
        done();
      }
    }
    this.draw();
    for (const w of over) w.done();
  }

  private cell(i: number): { x: number; y: number; w: number; h: number } {
    const { w, h } = this.board;
    const wide = Math.min(w - 48, 830);
    const x0 = (w - wide) / 2;
    const y0 = this.top + 12;
    const cw = (wide - GAP * 3) / 4;
    const ch = (h - y0 - 24 - GAP * 3) / 4;
    const [c, r] = RING[((i % 12) + 12) % 12]!;
    return { x: x0 + c * (cw + GAP), y: y0 + r * (ch + GAP), w: cw, h: ch };
  }

  private draw(): void {
    const { g } = this.board;
    const s = this.scene;
    const here = this.walk ? -1 : this.at;
    for (let i = 0; i < 12; i++) {
      const c = this.cell(i);
      const f = i === 0 ? null : factorOf(s.board, i + 1);
      const on = i === here && i > 0;
      const snake = f === 0;
      g.fillStyle = i === 0 ? '#22384a' : snake ? (on ? '#5a1720' : '#2c1c26') : on ? '#1b5a37' : '#213743';
      g.beginPath();
      g.roundRect(c.x, c.y + 5, c.w, c.h, 9);
      g.save();
      g.fillStyle = '#0d1a23';
      g.fill();
      g.restore();
      g.beginPath();
      g.roundRect(c.x, c.y, c.w, c.h, 9);
      g.fill();
      if (on) {
        g.lineWidth = 3;
        g.strokeStyle = snake ? '#ff5a5f' : '#1fd65f';
        g.stroke();
      }
      const mx = c.x + c.w / 2;
      const my = c.y + c.h / 2;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (f === null) {
        g.font = `600 ${Math.min(30, c.h * 0.24)}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
        g.fillStyle = '#a7b4c6';
        g.fillText('Start', mx, my + 1);
      } else if (snake) this.snake(c, i, on ? this.bite : 0);
      else {
        g.font = `600 ${Math.min(38, c.h * 0.31)}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
        g.fillStyle = on ? '#b9f5cf' : '#eef3f8';
        g.fillText(factorText(f), mx, my + 2);
      }
      if (f !== null) {
        g.textAlign = 'left';
        g.font = `700 ${Math.max(15, Math.min(19, c.h * 0.15))}px Figtree, system-ui, sans-serif`;
        g.fillStyle = on ? 'rgba(255, 255, 255, 0.75)' : '#8b9cb0';
        g.fillText(String(i + 1), c.x + 12, c.y + 18);
      }
    }
    this.middle();
    this.counter();
  }

  /** The dice, what rides and the rolls so far, inside the ring. */
  private middle(): void {
    const { g } = this.board;
    const a = this.cell(0);
    const b = this.cell(6);
    const x = a.x + a.w + GAP;
    const y = a.y + a.h + GAP;
    const w = b.x - GAP - x;
    const h = b.y - GAP - y;
    g.fillStyle = '#142530';
    g.beginPath();
    g.roundRect(x, y, w, h, 12);
    g.fill();
    const cx = x + w / 2;
    const s = this.scene;
    const size = Math.min(84, h * 0.33);
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, 12);
    g.clip();
    this.dice[0]!.draw(g, cx - size * 0.72, y + h * 0.33, size);
    this.dice[1]!.draw(g, cx + size * 0.72, y + h * 0.33, size);
    g.restore();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.min(52, h * 0.2)}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
    g.fillStyle = s.bust ? '#ff7a7e' : s.mult > 0 ? '#3ce07a' : '#6d8195';
    g.fillText(s.mult > 0 ? stepText(Math.round(s.mult)) : '0.00×', cx, y + h * 0.69);
    // a mark for each roll: what it multiplied by
    const n = MAX_ROLLS;
    const pw = Math.min(64, (w - 24 - (n - 1) * 6) / n);
    const px = cx - (n * pw + (n - 1) * 6) / 2;
    for (let i = 0; i < n; i++) {
      const mark = s.path[i];
      const f = mark === undefined ? null : factorOf(s.board, sumOf(mark));
      g.fillStyle = f === null ? '#1f3340' : f === 0 ? '#5a1720' : '#1b5a37';
      g.beginPath();
      g.roundRect(px + i * (pw + 6), y + h * 0.85 - 13, pw, 26, 6);
      g.fill();
      g.font = "600 17px 'Barlow Condensed', 'Arial Narrow', sans-serif";
      g.fillStyle = f === null ? '#6d8195' : f === 0 ? '#ffb3b5' : '#b9f5cf';
      g.fillText(f === null ? String(i + 1) : f === 0 ? 'lost' : factorText(f), px + i * (pw + 6) + pw / 2, y + h * 0.85 + 1);
    }
  }

  private counter(): void {
    const { g } = this.board;
    let from = this.cell(this.at);
    let to = from;
    let k = 0;
    if (this.walk) {
      const pos = this.walk.t / this.walk.each;
      from = this.cell(Math.floor(pos));
      to = this.cell(Math.min(this.walk.to, Math.floor(pos) + 1));
      k = pos % 1;
    } else if (this.home > 0) {
      from = this.cell(this.homeFrom);
      to = this.cell(0);
      k = 0.5 - 0.5 * Math.cos(Math.PI * (1 - this.home));
    }
    const mid = (c: { x: number; y: number; w: number; h: number }) => [c.x + c.w * 0.79, c.y + c.h * 0.74] as const;
    const [x0, y0] = mid(from);
    const [x1, y1] = mid(to);
    const r = Math.min(25, from.h * 0.19);
    const lift = Math.sin(Math.PI * k) * (this.home > 0 ? 60 : 16);
    const x = x0 + (x1 - x0) * k;
    const y = y0 + (y1 - y0) * k;
    g.fillStyle = 'rgba(0, 0, 0, 0.35)';
    g.beginPath();
    g.ellipse(x, y + r * 0.62, r, r * 0.45, 0, 0, Math.PI * 2);
    g.fill();
    if (this.glow > 0) {
      g.fillStyle = `rgba(60, 224, 122, ${0.35 * this.glow})`;
      g.beginPath();
      g.arc(x, y, r * (1.3 + (1 - this.glow) * 1.4), 0, Math.PI * 2);
      g.fill();
    }
    // a wooden counter, seen from above and a little to the front
    const cy = y - lift;
    g.fillStyle = '#a5741d';
    g.beginPath();
    g.ellipse(x, cy + r * 0.3, r, r * 0.86, 0, 0, Math.PI * 2);
    g.fill();
    const face = g.createRadialGradient(x - r * 0.35, cy - r * 0.4, 1, x, cy, r * 1.1);
    face.addColorStop(0, '#ffe39a');
    face.addColorStop(0.6, '#f5b93b');
    face.addColorStop(1, '#d6951f');
    g.fillStyle = face;
    g.beginPath();
    g.ellipse(x, cy, r, r * 0.86, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(120, 78, 10, 0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x, cy, r * 0.66, r * 0.55, 0, 0, Math.PI * 2);
    g.stroke();
  }

  /** A snake lying in its square; `bite` 0 to 1 lunges it at the counter. */
  private snake(c: { x: number; y: number; w: number; h: number }, i: number, bite: number): void {
    const { g } = this.board;
    const s = Math.min(c.w / 200, c.h / 142);
    const sway = calm() ? 0 : wave(this.clock * 1.6 + i * 1.7);
    g.save();
    g.beginPath();
    g.roundRect(c.x, c.y, c.w, c.h, 9);
    g.clip();
    g.translate(c.x + c.w * 0.47, c.y + c.h * 0.53);
    g.scale(s, s);
    // the head rises off the coils, or lunges at the counter
    const hx = 26 + sway * 4 + bite * 34;
    const hy = -30 + sway * 1.5 + bite * 52;
    const body = () => {
      g.beginPath();
      g.moveTo(-70, 38);
      g.bezierCurveTo(-46, 52, -34, 24, -14, 32);
      g.bezierCurveTo(24, 48, 52, 20, 22, 8);
      g.bezierCurveTo(-8, -3, -52, 14, -44, -10);
      g.bezierCurveTo(-36, -34, 0, -14 + sway * 3, hx - 12, hy + 2);
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    g.lineWidth = 21;
    g.save();
    g.translate(3, 6);
    body();
    g.stroke();
    g.restore();
    g.strokeStyle = '#1d6b3c';
    g.lineWidth = 20;
    body();
    g.stroke();
    g.strokeStyle = '#38b566';
    g.lineWidth = 15;
    body();
    g.stroke();
    // bands along its back
    g.strokeStyle = '#f2cf4a';
    g.lineWidth = 9;
    g.lineCap = 'butt';
    g.setLineDash([5, 13]);
    body();
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    g.lineWidth = 3;
    g.save();
    g.translate(-1, -4);
    body();
    g.stroke();
    g.restore();
    // head
    g.translate(hx, hy);
    g.rotate(bite * 0.9);
    const flick = bite > 0 ? 1 : Math.max(0, wave(this.clock * 3.1 + i * 2.3) - 0.55) * 2.2;
    if (flick > 0) {
      g.strokeStyle = '#ff5a5f';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(16, 3);
      g.lineTo(16 + 13 * flick, 4);
      g.lineTo(16 + 19 * flick, 0);
      g.moveTo(16 + 13 * flick, 4);
      g.lineTo(16 + 19 * flick, 8);
      g.stroke();
    }
    const open = bite * 0.42;
    for (const side of [1, -1]) {
      g.save();
      g.rotate(side * open);
      g.fillStyle = side > 0 ? '#2b9a55' : '#3fc471';
      g.beginPath();
      g.ellipse(3, side * 2, 19, 11, 0, 0, Math.PI * 2);
      g.fill();
      if (bite > 0.3) {
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(14, side * -3);
        g.lineTo(18, side * 6 * -bite);
        g.lineTo(20, side * -2);
        g.fill();
      }
      g.restore();
    }
    g.fillStyle = '#f2cf4a';
    g.beginPath();
    g.ellipse(5, -6, 4.6, 4.2, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#10181f';
    g.beginPath();
    g.ellipse(6, -6, 1.5, 3.6, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}
