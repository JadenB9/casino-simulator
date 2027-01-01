// The bowling floor's own pictures, drawn once: the lanes' maple, the carpet, the board over the
// pins, and the score monitors.

import * as THREE from 'three';
import { rng } from '../../city/sky.ts';
import { canvas, clip, textureOf } from '../common.ts';
import { FRAMES, frameOf, marks, total, totals, type Card } from '../../../../../shared/src/play/bowling.ts';

/** Maple strips, 39 across a lane (1.054 m) and 2.4 m to the repeat down it, polished pale. */
export function mapleTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(311);
  const n = 39;
  const bw = size / n;
  for (let i = 0; i < n; i++) {
    let y = -rnd() * size;
    while (y < size) {
      const len = size * (0.4 + rnd() * 0.55);
      const v = 0.9 + rnd() * 0.16;
      const warm = rnd() * 10;
      g.fillStyle = `rgb(${Math.round(222 * v + warm)},${Math.round(184 * v)},${Math.round(132 * v - warm)})`;
      g.fillRect(i * bw, y, bw + 1, len);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = `rgba(140,92,48,${0.05 + rnd() * 0.09})`;
        g.fillRect(i * bw + rnd() * bw, y + rnd() * len * 0.4, Math.max(1, bw * 0.06), len * (0.3 + rnd() * 0.5));
      }
      g.fillStyle = 'rgba(80,48,24,0.4)';
      g.fillRect(i * bw, y, bw, 1.2);
      y += len;
    }
    g.fillStyle = 'rgba(80,48,24,0.26)';
    g.fillRect(i * bw, 0, 1, size);
  }
  return textureOf(c, true);
}

/** The carpet: midnight, with comets, rings, dashes and stars in the neon's colours (3 m a repeat). */
export function carpetTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(91);
  g.fillStyle = '#141a3a';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 14; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.09)';
    g.fillRect(rnd() * size, rnd() * size, 2, 2);
  }
  const inks = ['#d8408c', '#25b7c9', '#e6b93c', '#7a5bd6', '#4b83e8'];
  const s = size / 1024;
  // drawn wrapped round the edges, so the repeat has no seam
  const all = (x: number, y: number, r: number, draw: () => void) => {
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        if (x + dx < -r || x + dx > size + r || y + dy < -r || y + dy > size + r) continue;
        g.save();
        g.translate(x + dx, y + dy);
        draw();
        g.restore();
      }
  };
  const placed: [number, number, number][] = [];
  const free = (r: number): [number, number] | null => {
    for (let t = 0; t < 40; t++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const near = placed.some(([px, py, pr]) => {
        const dx = Math.min(Math.abs(px - x), size - Math.abs(px - x));
        const dy = Math.min(Math.abs(py - y), size - Math.abs(py - y));
        return Math.hypot(dx, dy) < pr + r + 10 * s;
      });
      if (!near) {
        placed.push([x, y, r]);
        return [x, y];
      }
    }
    return null;
  };
  g.lineCap = 'round';
  const put = (n: number, r: number, draw: (ink: string) => void) => {
    for (let i = 0; i < n; i++) {
      const at = free(r * s);
      if (!at) continue;
      const a = rnd() * Math.PI * 2;
      const ink = inks[Math.floor(rnd() * inks.length)]!;
      all(at[0], at[1], r * s * 1.2, () => {
        g.rotate(a);
        g.scale(s, s);
        draw(ink);
      });
    }
  };
  // comets
  put(7, 92, (ink) => {
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = ink;
      g.globalAlpha = 0.9 - k * 0.22;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(40, (k - 1) * 17);
      g.quadraticCurveTo(-20, (k - 1) * 20, -78 + k * 12, (k - 1) * 40 - 16);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = ink;
    g.beginPath();
    g.arc(56, 0, 24, 0, 7);
    g.fill();
    g.fillStyle = '#141a3a';
    for (const [x, y] of [[50, -7], [60, -8], [56, 3]] as const) {
      g.beginPath();
      g.arc(x, y, 3.4, 0, 7);
      g.fill();
    }
  });
  // ringed planets
  put(5, 56, (ink) => {
    g.fillStyle = ink;
    g.beginPath();
    g.arc(0, 0, 27, 0, 7);
    g.fill();
    g.strokeStyle = '#e8e6f4';
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(0, 0, 50, 13, 0, 0.35, Math.PI * 2 - 3.5);
    g.stroke();
  });
  // four-pointed stars
  put(15, 26, (ink) => {
    g.fillStyle = ink;
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 ? 6 : 24;
      g.lineTo(Math.cos((k * Math.PI) / 4) * r, Math.sin((k * Math.PI) / 4) * r);
    }
    g.fill();
  });
  put(12, 34, (ink) => {
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.beginPath();
    for (let k = 0; k <= 20; k++) g.lineTo(-30 + k * 3, Math.sin(k * 0.95) * 9);
    g.stroke();
  });
  put(60, 9, (ink) => {
    g.fillStyle = ink;
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(0, 0, 4.6, 0, 7);
    g.fill();
    g.globalAlpha = 1;
  });
  return textureOf(c, true);
}

/** The board over the pins, the width of all eight lanes: a desert night, the city's signs, the name in lights. */
export function maskTexture(w: number): THREE.CanvasTexture {
  const h = Math.round(w * 0.0866);
  const [c, g] = canvas(w, h);
  const rnd = rng(5150);
  const s = w / 4096;
  const H = h / s;
  g.scale(s, s);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0f36');
  sky.addColorStop(0.55, '#3a1a6a');
  sky.addColorStop(0.85, '#c03a86');
  sky.addColorStop(1, '#ff9a5a');
  g.fillStyle = sky;
  g.fillRect(0, 0, 4096, H);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.7})`;
    const r = rnd() < 0.08 ? 3.2 : 1.5;
    g.fillRect(rnd() * 4096, rnd() * H * 0.55, r, r);
  }
  // the far hills and the near skyline, both ends; the middle is the name's
  g.fillStyle = '#4a1c5e';
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= 4096; x += 64) g.lineTo(x, H * 0.72 - Math.sin(x * 0.004) * 26 - Math.sin(x * 0.011 + 2) * 15);
  g.lineTo(4096, H);
  g.fill();
  const tower = (x: number, tw: number, th: number, top: string) => {
    g.fillStyle = '#150c34';
    g.fillRect(x, H - th, tw, th);
    for (let y = H - th + 12; y < H - 10; y += 15)
      for (let k = x + 8; k < x + tw - 8; k += 13)
        if (rnd() < 0.55) {
          g.fillStyle = ['#ffd98a', '#8ad8ff', '#ff9ad0'][Math.floor(rnd() * 3)]!;
          g.globalAlpha = 0.35 + rnd() * 0.6;
          g.fillRect(k, y, 6, 7);
        }
    g.globalAlpha = 1;
    g.fillStyle = top;
    g.fillRect(x, H - th - 5, tw, 5);
  };
  const tops = ['#ff4fa0', '#2fe0ea', '#ffd34a', '#8f6bff'];
  for (const [a, b] of [[20, 1230], [2870, 4070]] as const) for (let x = a; x < b; ) {
    const tw = 54 + rnd() * 90;
    tower(x, tw, 60 + rnd() * 175, tops[Math.floor(rnd() * 4)]!);
    x += tw + 6 + rnd() * 26;
  }
  const glow = (color: string, blur: number, draw: () => void) => {
    g.save();
    g.shadowColor = color;
    g.shadowBlur = blur * s;
    draw();
    g.restore();
  };
  // palms, a wheel, a card fan, dice, a ball into the pins
  const palm = (x: number, size: number, color: string) =>
    glow(color, 18, () => {
      g.strokeStyle = color;
      g.lineWidth = 7;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, H);
      g.quadraticCurveTo(x + 8, H - size * 0.5, x - 6, H - size);
      g.stroke();
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI + (k / 6) * Math.PI;
        g.beginPath();
        g.moveTo(x - 6, H - size);
        g.quadraticCurveTo(x - 6 + Math.cos(a) * 42, H - size + Math.sin(a) * 42 - 14, x - 6 + Math.cos(a) * 74, H - size + Math.sin(a) * 20 + 26);
        g.stroke();
      }
    });
  palm(1290, 230, '#35f0a0');
  palm(1390, 180, '#2fe0ea');
  palm(2800, 230, '#35f0a0');
  palm(2700, 180, '#2fe0ea');
  const ball = (x: number, dir: 1 | -1) => {
    glow('#ff4fa0', 26, () => {
      g.strokeStyle = '#ff8ac4';
      g.lineWidth = 8;
      for (const [y, l] of [[-46, 110], [-8, 180], [34, 130]] as const) {
        g.beginPath();
        g.moveTo(x - dir * 90, H * 0.52 + y);
        g.lineTo(x - dir * (90 + l), H * 0.52 + y);
        g.stroke();
      }
      const shine = g.createRadialGradient(x - 22, H * 0.52 - 26, 6, x, H * 0.52, 74);
      shine.addColorStop(0, '#9ff3ff');
      shine.addColorStop(0.35, '#1d7fe0');
      shine.addColorStop(1, '#0a1f66');
      g.fillStyle = shine;
      g.beginPath();
      g.arc(x, H * 0.52, 72, 0, 7);
      g.fill();
    });
    g.fillStyle = '#04102e';
    for (const [dx, dy] of [[-14, -24], [14, -28], [2, 2]] as const) {
      g.beginPath();
      g.arc(x + dx * dir, H * 0.52 + dy, 9, 0, 7);
      g.fill();
    }
  };
  const pin = (x: number, y: number, a: number, k: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(k, k);
    glow('#ffffff', 10, () => {
      g.fillStyle = '#fbf6ee';
      g.beginPath();
      g.moveTo(-15, 70);
      g.bezierCurveTo(-36, 20, -30, -6, -13, -34);
      g.bezierCurveTo(-26, -66, -16, -84, 0, -84);
      g.bezierCurveTo(16, -84, 26, -66, 13, -34);
      g.bezierCurveTo(30, -6, 36, 20, 15, 70);
      g.fill();
    });
    g.fillStyle = '#e0304a';
    g.fillRect(-14, -41, 28, 6);
    g.fillRect(-15, -29, 30, 6);
    g.restore();
  };
  ball(1600, 1);
  ball(2496, -1);
  for (const [x, y, a] of [[1100, 190, -0.5], [1010, 120, 0.9], [930, 220, -1.3]] as const) pin(x, y, a, 1.05);
  for (const [x, y, a] of [[2990, 190, 0.5], [3080, 120, -0.9], [3160, 220, 1.3]] as const) pin(x, y, a, 1.05);
  const word = (text: string, x: number, size: number, color: string) => {
    g.font = `800 italic ${size}px Kanit, Rubik, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    glow(color, 46, () => {
      g.fillStyle = color;
      g.fillText(text, x, H * 0.52);
      g.fillText(text, x, H * 0.52);
    });
    g.lineWidth = 7;
    g.strokeStyle = '#fff6ff';
    g.strokeText(text, x, H * 0.52);
    g.fillStyle = color;
    g.fillText(text, x, H * 0.52);
  };
  word('LUCKY LANES', 2048, 176, '#ff3f9a');
  g.fillStyle = 'rgba(8,10,30,0.9)';
  g.fillRect(0, H - 7, 4096, 7);
  const t = textureOf(c);
  return t;
}

export interface SheetRow {
  name: string;
  card: Card;
  on: boolean;
}

/** The monitors over the lanes: a cell each on one sheet, drawn again when a card changes. */
export class Monitors {
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private readonly c: HTMLCanvasElement;
  readonly cols = 4;
  private readonly w: number;
  private readonly h: number;

  constructor(
    private readonly count: number,
    k: number,
  ) {
    this.w = 512 * k;
    this.h = 272 * k;
    [this.c, this.g] = canvas(this.w * this.cols, this.h * Math.ceil(count / this.cols));
    this.texture = textureOf(this.c);
  }

  /** A cell's corner of the texture: u0, u1, v0, v1. */
  uv(i: number): [number, number, number, number] {
    const rows = Math.ceil(this.count / this.cols);
    const cx = i % this.cols;
    const cy = Math.floor(i / this.cols);
    return [cx / this.cols, (cx + 1) / this.cols, 1 - (cy + 1) / rows, 1 - cy / rows];
  }

  draw(i: number, title: string, rows: SheetRow[], word = ''): void {
    const { g } = this;
    const k = this.w / 512;
    g.save();
    g.translate((i % this.cols) * this.w, Math.floor(i / this.cols) * this.h);
    g.scale(k, k);
    g.beginPath();
    g.rect(0, 0, 512, 272);
    g.clip();
    const bg = g.createLinearGradient(0, 0, 0, 272);
    bg.addColorStop(0, '#16235a');
    bg.addColorStop(1, '#0a1030');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 272);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = '#ffd34a';
    g.font = '800 italic 27px Kanit, Rubik, sans-serif';
    g.fillText(title, 14, 23);
    if (!rows.length) {
      g.textAlign = 'center';
      g.fillStyle = '#ffffff';
      g.font = '700 44px Rubik, sans-serif';
      g.fillText('Open lane', 256, 122);
      g.fillStyle = '#9fb4e6';
      g.font = '500 25px Rubik, sans-serif';
      g.fillText('Step up to the line to bowl', 256, 168);
      g.restore();
      this.texture.needsUpdate = true;
      return;
    }
    const rh = Math.min(56, 226 / rows.length);
    rows.forEach((r, n) => {
      const y = 42 + n * rh;
      g.fillStyle = r.on ? 'rgba(61,139,255,0.34)' : 'rgba(255,255,255,0.05)';
      g.fillRect(8, y, 496, rh - 5);
      g.textAlign = 'left';
      g.fillStyle = r.on ? '#ffffff' : '#c5d2f2';
      g.font = `600 ${Math.min(23, rh * 0.42)}px Rubik, sans-serif`;
      g.fillText(clip(g, r.name, 108), 16, y + (rh - 5) / 2 + 1);
      const sums = totals(r.card);
      for (let f = 0; f < FRAMES; f++) {
        const x = 130 + f * 31;
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(x, y + 3, 1, rh - 11);
        g.textAlign = 'center';
        g.fillStyle = '#ffe9a8';
        g.font = '600 14px Rubik, sans-serif';
        g.fillText(marks(r.card[f] ?? [], f).join(' '), x + 16, y + rh * 0.24);
        g.fillStyle = '#e9eef7';
        g.font = '600 16px Rubik, sans-serif';
        if (sums[f] !== null && sums[f] !== undefined) g.fillText(String(sums[f]), x + 16, y + rh * 0.62);
      }
      g.textAlign = 'right';
      g.fillStyle = '#ffffff';
      g.font = `700 ${Math.min(30, rh * 0.54)}px Rubik, sans-serif`;
      g.fillText(String(total(r.card)), 498, y + (rh - 5) / 2 + 1);
    });
    if (word) {
      g.fillStyle = 'rgba(6,10,30,0.72)';
      g.fillRect(0, 0, 512, 272);
      g.textAlign = 'center';
      g.fillStyle = '#ffd34a';
      g.font = '800 italic 92px Kanit, Rubik, sans-serif';
      g.fillText(word, 256, 142, 480);
    }
    g.restore();
    this.texture.needsUpdate = true;
  }
}

export const bowled = (card: Card): boolean => frameOf(card) >= FRAMES;
