// The two hands, on a canvas: yours comes in from the left and the house's from the right, palms to
// the viewer. Each finger is a chain of two bones with a curl of its own, so a fist opens into paper
// or scissors by moving, not by swapping pictures: three shakes, and the hands show what they are.

import { calm, wave } from '../../app/comfort.ts';
import { BoardCanvas } from '../online/canvas.ts';

/** How far each finger is curled for a hand: thumb, index, middle, ring, little. */
const POSES: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [1, 0, 0, 1, 1],
];
/** How far the fingers spread: paper a little, scissors wide. */
const SPREAD = [0, 0.5, 1] as const;

/** Each finger's root on the palm, how long its two bones are, how thick, and which way it leans. */
const FINGERS = [
  { x: -33, y: -44, a: 50, b: 52, w: 25, lean: -0.24 },
  { x: -11, y: -50, a: 56, b: 58, w: 26, lean: 0.12 },
  { x: 12, y: -47, a: 52, b: 54, w: 25, lean: 0.16 },
  { x: 33, y: -38, a: 41, b: 42, w: 22, lean: 0.3 },
] as const;

const YOU = { skin: '#e9b48c', dark: '#b87a52', light: '#ffd9b8', cuff: '#1fa952', trim: '#c9f5d8' };
const HOUSE = { skin: '#a9714c', dark: '#744628', light: '#d39a72', cuff: '#20303d', trim: '#f5b93b' };
type Look = typeof YOU;

/** The hand that lost, sinking into the board: its colours, not its strokes, fade. */
function faded(look: Look, k: number): Look {
  if (k <= 0) return look;
  const back = [18, 34, 45];
  const mix = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (back[i]! - v) * k));
    return `rgb(${c.join(', ')})`;
  };
  return { skin: mix(look.skin), dark: mix(look.dark), light: mix(look.light), cuff: mix(look.cuff), trim: mix(look.trim) };
}

class HandPose {
  curl = [1, 1, 1, 1, 1];
  spread = 0;
  private to: readonly number[] = POSES[0]!;
  private spreadTo = 0;

  set(hand: number, at = false): void {
    this.to = POSES[hand]!;
    this.spreadTo = SPREAD[hand]!;
    if (at) {
      this.curl = [...this.to];
      this.spread = this.spreadTo;
    }
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 26);
    this.curl = this.curl.map((c, i) => c + (this.to[i]! - c) * k);
    this.spread += (this.spreadTo - this.spread) * k;
  }
}

export class Hands {
  readonly board = new BoardCanvas('cl-canvas');
  top = 64;
  foot = 230;
  private you = new HandPose();
  private house = new HandPose();
  /** Seconds into the shake, and how long a shake takes. */
  private t = 0;
  private each = 0.2;
  private shaking: { you: number; house: number; done: () => void } | null = null;
  /** 1 you took it, -1 the house did, 0 a draw, null nothing to say. */
  private verdict: number | null = null;
  private said = 0;
  private clock = 0;
  /** The hand you have chosen shows while nothing has been thrown. */
  ready(hand: number): void {
    if (this.shaking) return;
    this.verdict = null;
    this.you.set(hand);
    this.house.set(0);
  }

  /** Lie as the last throw left them. */
  rest(you: number, house: number, verdict: number): void {
    if (this.shaking) return;
    this.you.set(you);
    this.house.set(house);
    this.verdict = verdict;
    if (this.said === 0) this.said = 1;
  }

  /** Three shakes and the reveal. */
  throw(you: number, house: number, verdict: number, quick: boolean): Promise<void> {
    this.verdict = null;
    this.said = 0;
    this.you.set(0);
    this.house.set(0);
    this.t = 0;
    this.each = quick ? 0.13 : 0.23;
    return new Promise((done) => {
      this.shaking = {
        you,
        house,
        done: () => {
          this.verdict = verdict;
          done();
        },
      };
    });
  }

  frame(dt: number): void {
    if (!this.board.begin()) return;
    const step = Math.min(dt, 0.05);
    this.clock += step;
    this.t += step;
    this.said = this.verdict === null ? 0 : Math.min(1, this.said + step * 4);
    const s = this.shaking;
    if (s && this.t >= this.each * 2.6) {
      // the fingers open on the way down of the third shake
      this.you.set(s.you);
      this.house.set(s.house);
    }
    let done: (() => void) | null = null;
    if (s && this.t >= this.each * 3.5) {
      this.shaking = null;
      done = s.done;
    }
    this.you.update(step);
    this.house.update(step);
    this.draw();
    done?.();
  }

  private draw(): void {
    const { g, w, h } = this.board;
    const room = h - this.top - this.foot;
    const y = this.top + room * 0.52;
    const size = Math.min(1.75, room / 235, w / 540);
    // where the forearms are in the shake: up between beats, down on them
    const beats = this.shaking ? Math.min(3, this.t / this.each) : 3;
    const up = this.shaking && beats < 3 ? Math.abs(Math.sin(Math.PI * beats)) : 0;
    const idle = calm() ? 0 : wave(this.clock * 1.5) * 2.5;
    const reach = w * 0.5 - Math.min(w * 0.33, 182 * size);
    for (const mine of [true, false]) {
      const won = this.verdict !== null && this.verdict === (mine ? 1 : -1);
      const lost = this.verdict !== null && this.verdict === (mine ? -1 : 1);
      const nudge = this.said * (won ? 12 : lost ? -14 : 0);
      const x = mine ? reach + nudge : w - reach - nudge;
      if (won) {
        const glow = g.createRadialGradient(x, y, 10, x, y, 190 * size);
        glow.addColorStop(0, `rgba(${mine ? '31, 214, 95' : '255, 90, 95'}, ${0.3 * this.said})`);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        g.fillStyle = glow;
        g.fillRect(x - 200 * size, this.top, 400 * size, room);
      }
      g.save();
      g.translate(x, y + idle * (mine ? 1 : -1));
      if (!mine) g.scale(-1, 1);
      g.scale(size, size);
      // the forearm swings from the elbow, off at the side
      g.translate(-250, 60);
      g.rotate(-up * 0.3);
      g.translate(250, -60);
      g.rotate(Math.PI / 2);
      this.hand(mine ? this.you : this.house, faded(mine ? YOU : HOUSE, lost ? 0.5 * this.said : 0));
      g.restore();
    }
  }

  /** A hand pointing up, its palm's middle at the origin. */
  private hand(p: HandPose, look: Look): void {
    const { g } = this.board;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // forearm and cuff
    const arm = g.createLinearGradient(-34, 0, 34, 0);
    arm.addColorStop(0, look.dark);
    arm.addColorStop(0.35, look.light);
    arm.addColorStop(0.75, look.skin);
    arm.addColorStop(1, look.dark);
    g.fillStyle = arm;
    g.beginPath();
    g.roundRect(-30, 30, 60, 90, 18);
    g.fill();
    const sleeve = g.createLinearGradient(-48, 0, 48, 0);
    sleeve.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    sleeve.addColorStop(0.35, 'rgba(255, 255, 255, 0.12)');
    sleeve.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
    for (const fill of [look.cuff, sleeve]) {
      g.fillStyle = fill;
      g.beginPath();
      g.roundRect(-45, 84, 90, 420, 9);
      g.fill();
    }
    g.fillStyle = look.trim;
    g.fillRect(-45, 92, 90, 7);
    // palm
    const palm = g.createRadialGradient(-12, -8, 8, 0, 4, 78);
    palm.addColorStop(0, look.light);
    palm.addColorStop(0.55, look.skin);
    palm.addColorStop(1, look.dark);
    g.fillStyle = palm;
    g.beginPath();
    g.moveTo(-47, -38);
    g.quadraticCurveTo(-52, 22, -31, 56);
    g.lineTo(31, 56);
    g.quadraticCurveTo(52, 20, 46, -32);
    g.quadraticCurveTo(0, -66, -47, -38);
    g.fill();
    g.strokeStyle = look.dark;
    g.globalAlpha *= 0.5;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-40, -8);
    g.quadraticCurveTo(-6, -4, 16, -30);
    g.moveTo(-34, 6);
    g.quadraticCurveTo(4, 10, 40, -16);
    g.stroke();
    g.globalAlpha *= 2;
    // fingers, straight ones first so that folded ones lie over the palm
    const order = [0, 1, 2, 3].sort((a, b) => p.curl[a + 1]! - p.curl[b + 1]!);
    for (const i of order) {
      const f = FINGERS[i]!;
      const c = p.curl[i + 1]!;
      const lean = f.lean * p.spread * (1 - c);
      // the first bone foreshortens as the knuckle comes forward, the second folds down over it
      const long = f.a * (1 - 0.62 * c);
      const kx = f.x + Math.sin(lean) * long;
      const ky = f.y - Math.cos(lean) * long;
      const tip = f.b * Math.cos(Math.PI * c) * (c > 0.5 ? 0.86 : 1);
      this.limb([[f.x, f.y + 6], [kx, ky], [kx + Math.sin(lean) * tip, ky - Math.cos(lean) * tip]], f.w, look, c);
    }
    // the thumb: out to the side, or folded across the fingers
    const t = p.curl[0]!;
    const mid: [number, number] = [-66 + 26 * t, -8 + 8 * t];
    const end: [number, number] = [-84 + 88 * t, -46 + 38 * t];
    this.limb([[-32, 34], mid, end], 27, look, t);
  }

  /** A finger: a dark edge, the skin, and a line of light along it. */
  private limb(pts: [number, number][], w: number, look: Look, curl: number): void {
    const { g } = this.board;
    const line = (dx: number, dy: number) => {
      g.beginPath();
      g.moveTo(pts[0]![0] + dx, pts[0]![1] + dy);
      for (const [x, y] of pts.slice(1)) g.lineTo(x + dx, y + dy);
      g.stroke();
    };
    g.strokeStyle = look.dark;
    g.lineWidth = w + 3;
    line(1.5, 1.5);
    g.strokeStyle = look.skin;
    g.lineWidth = w - 1;
    line(0, 0);
    g.strokeStyle = look.light;
    g.save();
    g.globalAlpha *= 0.55;
    g.lineWidth = w * 0.3;
    line(-w * 0.18, -w * 0.05);
    g.restore();
    // the crease at the joint of a straight finger
    if (curl < 0.4) {
      const [x, y] = pts[1]!;
      g.save();
      g.globalAlpha *= 0.35 * (1 - curl * 2.5);
      g.strokeStyle = look.dark;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - w * 0.3, y + 2);
      g.lineTo(x + w * 0.3, y + 2);
      g.stroke();
      g.restore();
    }
  }
}

/** One hand for a button or the floor's monitor: `hand` drawn upright, `size` px tall. */
export function drawHand(g: CanvasRenderingContext2D, hand: number, x: number, y: number, size: number, house = false): void {
  const one = new Hands() as unknown as { board: { g: CanvasRenderingContext2D }; hand(p: HandPose, look: Look): void };
  const pose = new HandPose();
  pose.set(hand, true);
  one.board = { g };
  g.save();
  g.translate(x, y);
  g.scale(size / 270, size / 270);
  one.hand(pose, house ? HOUSE : YOU);
  g.restore();
}
