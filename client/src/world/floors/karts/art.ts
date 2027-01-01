// The Speedway's own pictures, drawn once: the track's surface and the rubber on it, the walls, the
// boards beside the track, the arrows before the corners, the karts' numbers, the lap board.

import * as THREE from 'three';
import { rng } from '../../city/sky.ts';
import { TRACK } from '../../../../../shared/src/play/karts-track.ts';
import { canvas, clip, scoreText, signFonts, textureOf } from '../common.ts';

export const INK = '#121418';
export const GRAPHITE = '#24272d';
export const LIME = '#b4f52b';
export const ORANGE = '#ff6a1c';
export const WHITE = '#eef1f4';

const KANIT = (px: number) => `800 italic ${px}px Kanit, Rubik, sans-serif`;

/** Draw again once the sign fonts are in. */
function lettered(tex: THREE.CanvasTexture, draw: () => void): THREE.CanvasTexture {
  draw();
  void signFonts().then(() => {
    draw();
    tex.needsUpdate = true;
  });
  return tex;
}

/** The track: dark sealed concrete, 7 m across and 14 m along, scuffed the way it's driven, a white line down each side. */
export function trackTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size * 2);
  const rnd = rng(77);
  const W = size;
  const H = size * 2;
  const m = W / 7;
  g.fillStyle = '#4b4e55';
  g.fillRect(0, 0, W, H);
  // broad unevenness, wrapped along
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = (0.5 + rnd() * 1.9) * m;
    for (const dy of [-H, 0, H]) {
      if (y + dy + r < 0 || y + dy - r > H) continue;
      const q = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
      q.addColorStop(0, rnd() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)');
      q.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = q;
      g.fillRect(x - r, y + dy - r, r * 2, r * 2);
    }
  }
  // grain
  const img = g.getImageData(0, 0, W, H);
  const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    const v = (rnd() - 0.5) * 17 + (rnd() < 0.006 ? 26 : 0);
    px[i]! += v;
    px[i + 1]! += v;
    px[i + 2]! += v;
  }
  g.putImageData(img, 0, 0);
  // wheel scuffs along it, most of them in the middle
  g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = W * (0.5 + (rnd() + rnd() - 1) * 0.42);
    const y = rnd() * H;
    const len = (1 + rnd() * 4) * m;
    g.strokeStyle = `rgba(12,13,16,${0.05 + rnd() * 0.13})`;
    g.lineWidth = (0.03 + rnd() * 0.11) * m;
    const bend = (rnd() - 0.5) * 0.6 * m;
    for (const dy of [-H, 0]) {
      g.beginPath();
      g.moveTo(x, y + dy);
      g.quadraticCurveTo(x + bend, y + dy + len / 2, x + bend * 2.2, y + dy + len);
      g.stroke();
    }
  }
  // the joints between the pours
  g.fillStyle = 'rgba(10,11,13,0.4)';
  g.fillRect(0, H * 0.5, W, Math.max(1.5, m * 0.018));
  g.fillRect(0, 0, W, Math.max(1.5, m * 0.018));
  // the lines down the sides, worn
  for (const x of [0.62, 7 - 0.62 - 0.09]) {
    g.fillStyle = 'rgba(232,236,240,0.82)';
    g.fillRect(x * m, 0, 0.09 * m, H);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(60,63,70,${0.15 + rnd() * 0.4})`;
      g.fillRect(x * m + rnd() * 0.09 * m, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 7);
    }
  }
  return textureOf(c, true);
}

/** Rubber laid down along the quick way: two soft bands a kart's width apart, 6 m a repeat, on clear. */
export function rubberTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size * 2);
  const rnd = rng(19);
  const img = g.createImageData(size, size * 2);
  const px = img.data;
  const band = (u: number, at: number, w: number) => Math.exp(-(((u - at) / w) ** 2));
  // streaks: a different strength for each column of pixels, and a slow change along
  const col = Array.from({ length: size }, () => 0.72 + rnd() * 0.5);
  for (let y = 0; y < size * 2; y++) {
    const wob = Math.sin((y / (size * 2)) * Math.PI * 2) * 0.012;
    for (let x = 0; x < size; x++) {
      const u = x / size + wob;
      const a = (band(u, 0.3, 0.075) + band(u, 0.7, 0.075)) * 0.62 + band(u, 0.5, 0.3) * 0.2;
      const o = (y * size + x) * 4;
      px[o] = 9;
      px[o + 1] = 10;
      px[o + 2] = 12;
      px[o + 3] = Math.max(0, Math.min(255, a * col[x]! * 255 * (0.9 + rnd() * 0.2)));
    }
  }
  g.putImageData(img, 0, 0);
  const t = textureOf(c);
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * The walls' two pictures, one over the other on a sheet, 24.8 m by 6.2 each: graphite panels with a
 * fan of slanted bars in lime, orange and white rushing along them, and on one of them the floor's
 * name as big as it goes, on the other the track's own shape.
 */
export function wallTexture(w: number): THREE.CanvasTexture {
  const h = w / 4;
  const [c, g] = canvas(w, h * 2);
  const tex = textureOf(c, true);
  return lettered(tex, () => {
    const rnd = rng(5);
    const u = h / 6.2;
    for (const k of [0, 1]) {
      g.save();
      g.translate(0, k * h);
      g.beginPath();
      g.rect(0, 0, w, h);
      g.clip();
      const back = g.createLinearGradient(0, 0, 0, h);
      back.addColorStop(0, '#16181d');
      back.addColorStop(0.55, '#2a2e36');
      back.addColorStop(1, '#1d2026');
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      // a slanted bar: where it starts at the top, how wide, all the way down, wrapped round
      const bar = (x: number, wide: number, fill: string) => {
        g.fillStyle = fill;
        for (const dx of [-w, 0, w]) {
          g.beginPath();
          g.moveTo(x * u + dx, 0);
          g.lineTo((x + wide) * u + dx, 0);
          g.lineTo((x + wide - 3.84) * u + dx, h);
          g.lineTo((x - 3.84) * u + dx, h);
          g.fill();
        }
      };
      if (!k) {
        for (let i = 0; i < 9; i++) bar(-4 + i * 1.02, 0.1 + i * 0.07, `rgba(180,245,43,${(0.1 + i * 0.1).toFixed(2)})`);
        bar(5.35, 0.95, ORANGE);
        bar(6.55, 0.22, WHITE);
        for (let i = 0; i < 7; i++) bar(21.2 + i * 0.42, 0.15, `rgba(238,241,244,${(0.34 - i * 0.045).toFixed(3)})`);
        // the name, and a run of checks under it
        g.textAlign = 'left';
        g.textBaseline = 'alphabetic';
        g.fillStyle = WHITE;
        g.font = KANIT(2.15 * u);
        g.fillText('SPEEDWAY', 8.1 * u, 3.55 * u, 12.6 * u);
        g.fillStyle = LIME;
        g.font = KANIT(0.62 * u);
        g.fillText('INDOOR KARTING', 8.2 * u, 1.42 * u);
        const s = 0.24 * u;
        for (let i = 0; i < 46; i++)
          for (let j = 0; j < 3; j++) {
            if ((i + j) % 2 || rnd() < i / 52) continue;
            g.fillStyle = 'rgba(238,241,244,0.9)';
            g.fillRect(8.1 * u + i * s, 4.05 * u + j * s, s, s);
          }
      } else {
        // (the last bars of the other picture run on into this one's start)
        for (let i = 0; i < 8; i++) bar(7 + i * 0.95, 0.66 - i * 0.07, `rgba(255,106,28,${(0.95 - i * 0.11).toFixed(2)})`);
        bar(5.9, 0.6, WHITE);
        bar(4.9, 0.3, LIME);
        // the checks, flying off to the left
        const s = 0.62 * u;
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 10; j++) {
            if ((i + j) % 2 || rnd() < (8 - i) / 11) continue;
            g.fillStyle = `rgba(238,241,244,${(0.16 + i * 0.09).toFixed(2)})`;
            g.save();
            g.transform(1, 0, -0.62, 1, 0, 0);
            g.fillRect(3.2 * u + i * s, j * s, s, s);
            g.restore();
          }
        // the track itself
        const { line } = TRACK;
        const k2 = (5 * u) / 60;
        const X = (x: number) => 14.6 * u + (x - line.x[0]! + 52) * k2;
        const Y = (z: number) => 0.62 * u + (z + 120 - 5.5) * k2;
        g.lineJoin = 'round';
        for (const [wide, ink] of [[0.66, '#0d0e11'], [0.44, LIME], [0.12, '#1b1e24']] as const) {
          g.beginPath();
          for (let i = 0; i < line.n; i++) g.lineTo(X(line.x[i]!), Y(line.z[i]!));
          g.closePath();
          g.strokeStyle = ink;
          g.lineWidth = wide * u;
          g.stroke();
        }
        g.fillStyle = WHITE;
        g.fillRect(X(line.x[0]!) - 0.34 * u, Y(line.z[0]!) - 0.06 * u, 0.68 * u, 0.12 * u);
        g.textAlign = 'left';
        g.textBaseline = 'alphabetic';
        g.fillStyle = WHITE;
        g.font = KANIT(1.3 * u);
        g.fillText(String(Math.round(TRACK.length)), 20.4 * u, 2.5 * u);
        g.fillText('13', 20.4 * u, 4.6 * u);
        g.fillStyle = LIME;
        g.font = KANIT(0.46 * u);
        g.fillText('METERS', 20.45 * u, 3.05 * u);
        g.fillText('CORNERS', 20.45 * u, 5.15 * u);
      }
      // panel joints
      g.fillStyle = 'rgba(0,0,0,0.34)';
      for (let i = 0; i <= 10; i++) g.fillRect(i * 2.48 * u - 1, 0, Math.max(1.5, u * 0.014), h);
      g.fillRect(0, h * 0.5, w, Math.max(1.5, u * 0.014));
      g.restore();
    }
  });
}

/** The boards beside the track, one above the other on a sheet: 4 m by 0.8 each. */
export const BOARDS = ['THE SPEEDWAY', 'LIGHTS OUT', 'GRIP', 'FULL CHARGE', 'BOX BOX', 'APEX', 'SLICKS', 'PIT LANE'] as const;
export function boardTexture(w: number): THREE.CanvasTexture {
  const h = w / 5;
  const [c, g] = canvas(w, h * BOARDS.length);
  const tex = textureOf(c);
  const inks: [string, string, string][] = [
    [LIME, INK, ORANGE],
    [INK, WHITE, LIME],
    [ORANGE, INK, WHITE],
    [WHITE, INK, LIME],
    [INK, LIME, ORANGE],
    [LIME, INK, WHITE],
    [WHITE, INK, ORANGE],
    [INK, ORANGE, WHITE],
  ];
  return lettered(tex, () => {
    BOARDS.forEach((t, i) => {
      const [back, ink, edge] = inks[i]!;
      const y = i * h;
      g.fillStyle = back;
      g.fillRect(0, y, w, h);
      // slanted ends
      for (const s of [0, 1]) {
        g.fillStyle = edge;
        g.beginPath();
        const x = s ? w : 0;
        const d = s ? -1 : 1;
        g.moveTo(x, y);
        g.lineTo(x + d * h * (s ? 0.35 : 0.85), y);
        g.lineTo(x + d * h * (s ? 0.85 : 0.35), y + h);
        g.lineTo(x, y + h);
        g.fill();
      }
      g.fillStyle = ink;
      g.font = KANIT(h * 0.74);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, w / 2, y + h * 0.55, w - h * 2);
    });
  });
}

/** An arrow board's picture: one chevron pointing right, twice along the sheet, lit on black. */
export function arrowTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  g.fillStyle = '#050608';
  g.fillRect(0, 0, size, size);
  const k = size / 2;
  for (const x of [0, k]) {
    g.beginPath();
    g.moveTo(x + k * 0.16, size * 0.1);
    g.lineTo(x + k * 0.5, size * 0.1);
    g.lineTo(x + k * 0.86, size * 0.5);
    g.lineTo(x + k * 0.5, size * 0.9);
    g.lineTo(x + k * 0.16, size * 0.9);
    g.lineTo(x + k * 0.52, size * 0.5);
    g.closePath();
    g.fillStyle = '#fff';
    g.fill();
  }
  // (lamps in rows, as such boards are)
  g.fillStyle = 'rgba(5,6,8,0.55)';
  const n = 32;
  for (let i = 0; i <= n; i++) {
    g.fillRect((i * size) / n - 0.6, 0, 1.6, size);
    g.fillRect(0, (i * size) / n - 0.6, size, 1.6);
  }
  return textureOf(c, true);
}

/** The lobby's rubber floor: graphite with lime, white and orange flecks, 2 m a repeat. */
export function rubberFloor(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(41);
  g.fillStyle = '#34373e';
  g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (rnd() - 0.5) * 13;
    img.data[i]! += v;
    img.data[i + 1]! += v;
    img.data[i + 2]! += v;
  }
  g.putImageData(img, 0, 0);
  const inks = ['#6f8f2a', '#8b919c', '#717782', '#5d636e', '#5d636e', '#4a4f59', '#1b1d22', '#1b1d22', '#24262c'];
  const s = size / 1024;
  for (let i = 0; i < 1900; i++) {
    g.fillStyle = inks[Math.floor(rnd() * inks.length)]!;
    const x = rnd() * size;
    const y = rnd() * size;
    const r = (1.3 + rnd() * 2.6) * s;
    for (const dx of [-size, 0, size])
      for (const dy of [-size, 0, size]) {
        if (x + dx < -r || x + dx > size + r || y + dy < -r || y + dy > size + r) continue;
        g.beginPath();
        for (let k = 0; k < 5; k++) g.lineTo(x + dx + Math.cos(k * 1.26 + i) * r * (0.6 + ((i * 7 + k * 3) % 5) / 9), y + dy + Math.sin(k * 1.26 + i) * r * (0.6 + ((i * 5 + k * 2) % 5) / 9));
        g.fill();
      }
  }
  // tiles a metre square
  g.fillStyle = 'rgba(8,9,11,0.5)';
  for (const k of [0, 0.5]) {
    g.fillRect(k * size, 0, 2 * s + 1, size);
    g.fillRect(0, k * size, size, 2 * s + 1);
  }
  return textureOf(c, true);
}

/** The karts' numbers, 1 to 16, four by four, black on white with a lime edge; the house's (11 on) white on black. */
export function numberTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const tex = textureOf(c);
  const k = size / 4;
  return lettered(tex, () => {
    for (let n = 1; n <= 16; n++) {
      const x = ((n - 1) % 4) * k;
      const y = Math.floor((n - 1) / 4) * k;
      const house = n > 10;
      g.fillStyle = house ? INK : WHITE;
      g.fillRect(x, y, k, k);
      g.fillStyle = house ? ORANGE : LIME;
      g.fillRect(x, y + k * 0.86, k, k * 0.14);
      g.fillStyle = house ? WHITE : INK;
      g.font = KANIT(k * 0.74);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), x + k * 0.48, y + k * 0.47, k * 0.86);
    }
  });
}

export interface BoardRow {
  /** Their place, or 0 for none to say. */
  place: number;
  name: string;
  /** What stands at the right: a time, "Lap 2", "Out". */
  text: string;
  tint: string;
  you?: boolean;
}

/** The lap board: a heading and up to eight lines, drawn when something changes. */
export class LapBoard {
  readonly texture: THREE.CanvasTexture;
  private readonly g: CanvasRenderingContext2D;
  private readonly c: HTMLCanvasElement;
  private was = '';

  constructor(size: number) {
    [this.c, this.g] = canvas(size, size / 2);
    this.texture = textureOf(this.c);
    this.draw('THE SPEEDWAY', '', []);
    void signFonts().then(() => {
      const w = this.was;
      this.was = '';
      if (w) this.draw(...(JSON.parse(w) as [string, string, BoardRow[]]));
    });
  }

  draw(title: string, note: string, rows: readonly BoardRow[]): void {
    const key = JSON.stringify([title, note, rows]);
    if (key === this.was) return;
    this.was = key;
    const { g, c } = this;
    const W = c.width;
    const H = c.height;
    const u = W / 1024;
    g.fillStyle = '#07080a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = LIME;
    g.fillRect(0, 0, W, 78 * u);
    g.fillStyle = INK;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = KANIT(60 * u);
    g.fillText(title, 26 * u, 43 * u, 640 * u);
    g.textAlign = 'right';
    g.font = `700 36px Rubik, sans-serif`.replace('36', String(36 * u));
    g.fillText(note, W - 26 * u, 42 * u, 330 * u);
    const wide = rows.length > 4;
    rows.slice(0, 8).forEach((r, i) => {
      const col = wide ? Math.floor(i / 4) : 0;
      const x = col * (W / 2);
      const w = wide ? W / 2 : W;
      const y = (92 + (i % 4) * 104) * u;
      g.fillStyle = r.you ? '#2b3a10' : i % 2 ? '#14161b' : '#1b1e24';
      g.fillRect(x + 10 * u, y, w - 20 * u, 96 * u);
      g.fillStyle = r.tint;
      g.fillRect(x + 10 * u, y, 14 * u, 96 * u);
      g.textAlign = 'left';
      g.fillStyle = WHITE;
      let left = x + 42 * u;
      if (r.place) {
        g.font = KANIT(64 * u);
        g.fillText(String(r.place), left, y + 52 * u);
        left += 58 * u;
      }
      g.font = `600 ${(wide ? 38 : 50) * u}px Rubik, sans-serif`;
      g.textAlign = 'right';
      g.fillStyle = LIME;
      g.fillText(r.text, x + w - 28 * u, y + 51 * u);
      const room = w - (left - x) - 50 * u - g.measureText(r.text).width;
      g.textAlign = 'left';
      g.fillStyle = WHITE;
      g.font = `500 ${(wide ? 36 : 48) * u}px Rubik, sans-serif`;
      g.fillText(clip(g, r.name, room), left, y + 51 * u);
    });
    this.texture.needsUpdate = true;
  }
}

export const lapText = (ms: number): string => scoreText('kart', ms);
