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

  update(dt: number): void {
    this.t += dt;
    this.since += dt;
    if (this.since < 1 / TV_FPS) return;
    this.since = 0;
    this.draw();
    this.texture.needsUpdate = true;
  }

  private draw(): void {
    const { ctx, w, h } = this;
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
