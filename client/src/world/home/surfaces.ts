// The television's picture (the casino's own channel: the wheel, the reels, the night's big wins),
// and the helper the city's textures tile with.

import * as THREE from 'three';
import { canvas } from '../textures.ts';

/**
 * Draw something again a whole canvas over wherever it crosses an edge, so it comes in at the other
 * (it tiles). `at` and `r`: where it is and how far it reaches (without them, all nine copies).
 */
export function wrapped(size: number, draw: (dx: number, dy: number) => void, at?: { x: number; y: number; r: number }): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      if (at && (at.x + dx + at.r < 0 || at.x + dx - at.r > size || at.y + dy + at.r < 0 || at.y + dy - at.r > size)) continue;
      draw(dx, dy);
    }
  }
}

// --- the television's picture ------------------------------------------------------------------------

/** The reels' symbols, the night's big wins, the news along the foot. */
const REEL = ['7', 'BAR', '$', '★', '♦'];
const BIG_WINS: readonly (readonly [string, string])[] = [
  ['BLACKJACK', '$25,000'],
  ['CRAPS', '$118,400'],
  ['GOLD RUSH SLOTS', '$1,250,000'],
  ['BACCARAT', '$62,500'],
  ['ROULETTE · 17', '$350,000'],
  ['HIGH LIMIT', '$4,000,000'],
  ['VIDEO POKER · ROYAL', '$400,000'],
];
const NEWS = 'CASINO TONIGHT  ·  HAPPY HOUR AT THE BAR  ·  THE HIGH LIMIT SALON IS OPEN  ·  ACE ARMS ACROSS THE STREET  ·  ';

/** Frames a second the picture is drawn at (it's a television across the room, not the game). */
const TV_FPS = 12;
/** Seconds each programme runs before the next. */
const SHOW_S = 7;

/**
 * The casino channel: a roulette wheel spinning down to a number, three reels stopping on sevens,
 * and the night's big wins scrolling by. `draw(t)` paints the frame for `t` seconds in.
 */
export class Channel {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private t = 0;
  private since = 1;
  /** The news line's width, measured once. */
  private newsW = 0;

  constructor(
    private readonly w = 512,
    private readonly h = 288,
  ) {
    const [c, ctx] = canvas(w, h);
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw();
  }

  /** 2.2: what's on: 0 nothing, 1 the casino's channel, 2 a drive at night, 3 the bowling (play/home.ts CHANNELS). */
  tune(c: number): void {
    if (c === this.on) return;
    this.on = c;
    this.t = 0;
    this.since = 1;
  }
  private on = 1;

  update(dt: number): void {
    if (!this.on && this.since === 0) return;
    this.t += dt;
    this.since += dt;
    if (this.since < 1 / TV_FPS) return;
    this.since = 0;
    this.draw();
    this.texture.needsUpdate = true;
  }

  private draw(): void {
    const { ctx, w, h } = this;
    if (this.on !== 1) {
      if (this.on === 2) this.drive();
      else if (this.on === 3) this.bowling();
      else {
        ctx.fillStyle = '#030304';
        ctx.fillRect(0, 0, w, h);
      }
      return;
    }
    const show = Math.floor(this.t / SHOW_S) % 3;
    const s = this.t % SHOW_S;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, show === 1 ? '#2a0a3a' : show === 2 ? '#0a1a2e' : '#062016');
    bg.addColorStop(1, '#050505');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (show === 0) this.wheel(s);
    else if (show === 1) this.reels(s);
    else this.wins(s);
    // the channel's bug in the corner, and a line of news along the foot
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, h - 30, w, 30);
    ctx.fillStyle = '#e8c068';
    ctx.font = '600 16px "Barlow Condensed", sans-serif';
    ctx.textBaseline = 'middle';
    this.newsW ||= ctx.measureText(NEWS).width || 1;
    const scroll = (this.t * 60) % this.newsW;
    ctx.fillText(NEWS + NEWS, 10 - scroll, h - 15);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '700 14px "Barlow Condensed", sans-serif';
    ctx.fillText('CASINO TV', w - 84, 20);
  }

  /** The wheel slowing to a stop, the ball on its number, and the number called. */
  private wheel(s: number): void {
    const { ctx, w, h } = this;
    const cx = w / 2;
    const cy = h / 2 - 12;
    const r = h * 0.38;
    const spin = s < 5 ? 3.2 * (5 - s) * (5 - s) * 0.5 : 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    const n = 38;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i === 0 || i === 19 ? '#1e8a3a' : i % 2 ? '#b01a22' : '#141414';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6a4424';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d8b050';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // the ball
    const ba = -spin * 1.6 - 1.2;
    ctx.fillStyle = '#f4f4f4';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ba) * r * 0.86, cy + Math.sin(ba) * r * 0.86, 5, 0, Math.PI * 2);
    ctx.fill();
    if (s > 5) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 44px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('17 BLACK', cx, cy);
      ctx.textAlign = 'left';
    }
  }

  /** Three reels spinning, stopping one after another on sevens, the win flashing. */
  private reels(s: number): void {
    const { ctx, w, h } = this;
    const cw = w * 0.22;
    for (let i = 0; i < 3; i++) {
      const x = w / 2 + (i - 1) * (cw + 12) - cw / 2;
      const y = 40;
      ctx.fillStyle = '#f2ede0';
      ctx.fillRect(x, y, cw, h - 110);
      const stop = 2 + i * 0.9;
      const roll = s < stop ? s * 14 : 0;
      ctx.fillStyle = s >= stop ? '#c0141e' : '#303030';
      ctx.font = '800 64px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sym = s >= stop ? '7' : REEL[Math.floor(roll) % REEL.length]!;
      ctx.fillText(sym, x + cw / 2, y + (h - 110) / 2 + (s < stop ? ((roll % 1) - 0.5) * 60 : 0));
    }
    if (s > 4.8 && Math.floor(s * 4) % 2 === 0) {
      ctx.fillStyle = '#ffd24a';
      ctx.font = '800 36px "Barlow Condensed", sans-serif';
      ctx.fillText('JACKPOT', w / 2, h - 52);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  /** Down an empty road by the sea at sundown, for ever. */
  private drive(): void {
    const { ctx, w, h, t } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.56);
    sky.addColorStop(0, '#120a34');
    sky.addColorStop(0.6, '#6a1f6e');
    sky.addColorStop(1, '#ff7a4a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.56);
    const hy = h * 0.56;
    const bend = Math.sin(t * 0.21) * 70 + Math.sin(t * 0.09) * 50;
    // the sun going down, cut into bars
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2 - bend * 0.5, hy - 26, 58, 0, Math.PI * 2);
    ctx.clip();
    const sun = ctx.createLinearGradient(0, hy - 84, 0, hy + 20);
    sun.addColorStop(0, '#ffe27a');
    sun.addColorStop(1, '#ff4a7a');
    ctx.fillStyle = sun;
    for (let i = 0; i < 9; i++) ctx.fillRect(0, hy - 84 + i * 12, w, 12 - i);
    ctx.restore();
    // hills, far and near
    for (const [k, c, a] of [[0.25, '#3a1650', 26], [0.6, '#1e0c34', 16]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(0, hy);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, hy - a * (0.6 + 0.4 * Math.sin((x + t * 9 * k + bend * k) * 0.021) + 0.3 * Math.sin((x + bend * k) * 0.053)));
      ctx.lineTo(w, hy);
      ctx.fill();
    }
    // the ground, the road and its lines, drawn a strip at a time as they come closer
    for (let y = hy; y < h; y += 2) {
      const k = (y - hy) / (h - hy) + 0.004;
      const z = 1 / k + t * 9;
      const x = w / 2 + bend * (1 - k) ** 2 * (1 - k);
      const half = 10 + k * w * 0.42;
      const band = Math.floor(z * 0.5) % 2 === 0;
      ctx.fillStyle = band ? '#1b0e30' : '#21113a';
      ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = '#26242f';
      ctx.fillRect(x - half, y, half * 2, 2);
      ctx.fillStyle = band ? '#ff5a8a' : '#f4f0ff';
      ctx.fillRect(x - half, y, 2 + k * 9, 2);
      ctx.fillRect(x + half - 2 - k * 9, y, 2 + k * 9, 2);
      if (Math.floor(z) % 2 === 0) {
        ctx.fillStyle = '#ffd98a';
        ctx.fillRect(x - 1 - k * 4, y, 2 + k * 8, 2);
      }
    }
    // the palms going by, either side
    for (let i = 0; i < 7; i++) {
      const d = ((i * 1.7 - t * 2.2) % 12 + 12) % 12 + 0.35;
      const k = Math.min(1, 1 / d - 0.06);
      if (k <= 0.02) continue;
      const y = hy + k * (h - hy);
      const side = i % 2 ? 1 : -1;
      const x = w / 2 + bend * (1 - k) ** 3 + side * (16 + k * w * 0.56);
      const tall = k * 190;
      ctx.strokeStyle = '#0a0618';
      ctx.lineWidth = 1 + k * 9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + side * tall * 0.06, y - tall * 0.5, x - side * tall * 0.05, y - tall);
      ctx.stroke();
      ctx.lineWidth = 1 + k * 5;
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(x - side * tall * 0.05, y - tall);
        ctx.quadraticCurveTo(x - side * tall * 0.05 + Math.cos(a) * tall * 0.2, y - tall * 1.12 + Math.sin(a) * tall * 0.08, x - side * tall * 0.05 + Math.cos(a) * tall * 0.34, y - tall * 0.93 + Math.sin(a) * tall * 0.14);
        ctx.stroke();
      }
    }
  }

  /** From Lucky Lanes: a ball down the lane, the pins it leaves, the score. */
  private bowling(): void {
    const { ctx, w, h, t } = this;
    const n = Math.floor(t / 5);
    const s = t % 5;
    const seed = (k: number) => Math.abs(Math.sin((n + 1) * 12.9898 + k * 78.233) * 43758.5453) % 1;
    const strike = seed(1) < 0.45;
    const down = strike ? 10 : 6 + Math.floor(seed(2) * 4);
    ctx.fillStyle = '#0c0a1e';
    ctx.fillRect(0, 0, w, h);
    const far = 74;
    const near = h + 30;
    const half = (k: number) => 26 + k * 190;
    // the lane, its boards, and its lit gutters
    const at = (k: number) => far + (near - far) * k * k;
    ctx.fillStyle = '#c98a4e';
    ctx.beginPath();
    ctx.moveTo(w / 2 - half(0), far);
    ctx.lineTo(w / 2 + half(0), far);
    ctx.lineTo(w / 2 + half(1), near);
    ctx.lineTo(w / 2 - half(1), near);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,48,20,0.35)';
    ctx.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + (i / 5) * half(0), far);
      ctx.lineTo(w / 2 + (i / 5) * half(1), near);
      ctx.stroke();
    }
    for (const [side, c] of [[-1, '#3ad8ff'], [1, '#ff4ac8']] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w / 2 + side * (half(0) + 4), far);
      ctx.lineTo(w / 2 + side * (half(1) + 16), near);
      ctx.stroke();
    }
    ctx.fillStyle = '#1a1440';
    ctx.fillRect(w / 2 - 70, 26, 140, 46);
    ctx.fillStyle = '#ffd34a';
    ctx.font = '800 20px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LUCKY LANES', w / 2, 40);
    const hit = 2.1;
    // ten pins: what falls flies off to its side
    for (let i = 0; i < 10; i++) {
      const row = i < 1 ? 0 : i < 3 ? 1 : i < 6 ? 2 : 3;
      const first = [0, 1, 3, 6][row]!;
      const x = w / 2 + (i - first - row / 2) * 12;
      const y = far + 16 - row * 4;
      const gone = i < down && s > hit;
      const q = gone ? s - hit - i * 0.012 : 0;
      if (q > 0.9) continue;
      ctx.save();
      ctx.translate(x + Math.max(0, q) * (seed(i + 3) - 0.5) * 130, y - Math.max(0, q) * 46 + Math.max(0, q) ** 2 * 60);
      ctx.rotate(Math.max(0, q) * (seed(i + 9) - 0.5) * 9);
      ctx.fillStyle = '#f6f2ea';
      ctx.beginPath();
      ctx.ellipse(0, -5, 3.6, 7, 0, 0, Math.PI * 2);
      ctx.ellipse(0, -13, 2.1, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d0282e';
      ctx.fillRect(-2, -11, 4, 1.6);
      ctx.restore();
    }
    // the ball, away down the boards
    if (s < hit) {
      const k = 1 - s / hit;
      const y = at(Math.max(0, k)) + 10;
      const r = 5 + 24 * k * k;
      ctx.fillStyle = '#2a5ad8';
      ctx.beginPath();
      ctx.arc(w / 2 + Math.sin(k * 2.6) * (20 + 60 * k) * (seed(4) - 0.5), y - r, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (s > hit + 0.5) {
      ctx.fillStyle = strike ? '#ffe27a' : '#ffffff';
      ctx.font = `800 ${strike ? 64 : 46}px "Barlow Condensed", sans-serif`;
      ctx.fillText(strike ? 'STRIKE!' : `${down} PINS`, w / 2, h * 0.58);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '700 14px "Barlow Condensed", sans-serif';
    ctx.fillText('LUCKY LANES LIVE · LEVEL 6', 14, h - 12);
  }

  /** The night's big wins, rolling up the screen. */
  private wins(s: number): void {
    const { ctx, w } = this;
    ctx.fillStyle = '#e8c068';
    ctx.font = '700 26px "Barlow Condensed", sans-serif';
    ctx.fillText("TONIGHT'S BIG WINS", 24, 40);
    ctx.font = '600 22px "Barlow Condensed", sans-serif';
    const off = s * 18;
    BIG_WINS.forEach(([what, amount], i) => {
      const y = 84 + i * 34 - off;
      if (y < 56 || y > 250) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(what, 24, y);
      ctx.fillStyle = '#7de0a0';
      ctx.fillText(amount, w - 24 - ctx.measureText(amount).width, y);
    });
  }

  dispose(): void {
    this.texture.dispose();
  }
}
