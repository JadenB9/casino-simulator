// 2.2: what Lucky Links is painted with, all of it drawn here: the turf, the terrazzo of the paths,
// the dusk over the desert on the walls and the ceiling, the water, the lava, the signs, the cards.

import * as THREE from 'three';
import type { Making } from '../../../render/slices.ts';
import { HOLES } from '../../../../../shared/src/play/golf.ts';
import { rng } from '../../city/sky.ts';
import { canvas, signFonts, textureOf } from '../common.ts';

/** A stripe of turf and its darker neighbour make one repeat (m). */
export const TURF_M = 1.2;
export const TERRAZZO_M = 2.4;

/** Smooth noise that repeats every `n` cells. */
function noise(seed: number, n: number): (x: number, y: number) => number {
  const rnd = rng(seed);
  const v = Float32Array.from({ length: n * n }, () => rnd());
  const at = (x: number, y: number) => v[(((y % n) + n) % n) * n + (((x % n) + n) % n)]!;
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const a = x - i;
    const b = y - j;
    const u = a * a * (3 - 2 * a);
    const w = b * b * (3 - 2 * b);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
  };
}

/** Putting turf: short fibres lying every way, mown in two tones. */
export function turfTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(0x601f);
  g.fillStyle = '#1d6a49';
  g.fillRect(0, 0, size, size);
  const k = size / 1024;
  const greens = ['#14563b', '#1c6c4a', '#237c55', '#2b8d61', '#3aa273', '#56b889'];
  g.lineCap = 'round';
  const n = Math.round(46_000 * k * k * (k < 1 ? 1.3 : 1));
  for (let i = 0; i < n; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const a = rnd() * Math.PI * 2;
    const l = (5 + rnd() * 8) * k;
    const late = i / n;
    g.strokeStyle = greens[Math.min(5, Math.floor(rnd() * 3.2 + late * 2.9))]!;
    g.globalAlpha = 0.55 + rnd() * 0.4;
    g.lineWidth = (1.5 + rnd() * 1.4) * k;
    // (drawn again over the seam, so it repeats)
    for (const dx of x < 14 * k ? [0, size] : x > size - 14 * k ? [0, -size] : [0])
      for (const dy of y < 14 * k ? [0, size] : y > size - 14 * k ? [0, -size] : [0]) {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.6, y + dy + Math.sin(a) * l * 0.6, x + dx + Math.cos(a + 0.7) * l, y + dy + Math.sin(a + 0.7) * l);
        g.stroke();
      }
  }
  g.globalAlpha = 1;
  // mown one way, then the other
  const s = g.createLinearGradient(0, 0, 0, size);
  for (const [t, a] of [[0, 0], [0.03, 0.17], [0.47, 0.17], [0.53, 0], [1, 0]] as const) s.addColorStop(t, `rgba(3,40,34,${a})`);
  g.fillStyle = s;
  g.fillRect(0, 0, size, size);
  return textureOf(c, true);
}

/** Raked sand: fine grains, and the rake's grooves running across it. */
export function sandTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(0x5a7d);
  g.fillStyle = '#e3c48d';
  g.fillRect(0, 0, size, size);
  const k = size / 512;
  // (a whole number of waves and grooves, so it repeats)
  const grooves = 16;
  for (let i = 0; i < grooves; i++)
    for (const [off, color, wide] of [[0.5, 'rgba(146,104,56,0.34)', 9], [0.78, 'rgba(255,238,200,0.42)', 7]] as const) {
      g.strokeStyle = color;
      g.lineWidth = wide * k;
      g.beginPath();
      for (let x = 0; x <= 32; x++) g.lineTo((x / 32) * size, ((i + off) / grooves) * size + Math.sin((x / 32) * Math.PI * 4) * 5 * k);
      g.stroke();
    }
  for (let i = 0; i < 26_000 * k * k; i++) {
    g.fillStyle = ['rgba(255,244,214,0.5)', 'rgba(150,108,62,0.34)', 'rgba(232,160,120,0.4)'][Math.floor(rnd() * 2.25)]!;
    const r = (0.7 + rnd() * 1.1) * k;
    g.fillRect(rnd() * size, rnd() * size, r, r);
  }
  return textureOf(c, true);
}

/** Cream terrazzo with chips of coral, teal and shell, a thin brass joint every 1.2 m. */
export function terrazzoTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(0x7e4a);
  g.fillStyle = '#d9cfbf';
  g.fillRect(0, 0, size, size);
  const k = size / 1024;
  for (let i = 0; i < 2600 * k; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,250,240,0.10)' : 'rgba(120,100,84,0.06)';
    g.beginPath();
    g.arc(rnd() * size, rnd() * size, (3 + rnd() * 16) * k, 0, 7);
    g.fill();
  }
  const chips = ['#d9836c', '#c96a58', '#2f8a80', '#5fa79c', '#f6efe2', '#f6efe2', '#b9a992', '#8f8172', '#e3b9a2', '#3b4f52'];
  for (let i = 0; i < 2500; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = (1.6 + rnd() ** 2.4 * 9) * k;
    const m = 5 + Math.floor(rnd() * 3);
    const turn = rnd() * 7;
    const pts = Array.from({ length: m }, (_, j) => {
      const a = turn + (j / m) * Math.PI * 2;
      const q = r * (0.62 + rnd() * 0.6);
      return [Math.cos(a) * q, Math.sin(a) * q * 0.8] as const;
    });
    g.fillStyle = chips[Math.floor(rnd() * chips.length)]!;
    for (const dx of x < 14 * k ? [0, size] : x > size - 14 * k ? [0, -size] : [0])
      for (const dy of y < 14 * k ? [0, size] : y > size - 14 * k ? [0, -size] : [0]) {
        g.beginPath();
        pts.forEach(([px, py], j) => (j ? g.lineTo(x + dx + px, y + dy + py) : g.moveTo(x + dx + px, y + dy + py)));
        g.fill();
      }
  }
  g.fillStyle = '#a58a5c';
  const w = Math.max(1, 3 * k);
  for (const t of [0, size / 2]) {
    g.fillRect(t, 0, w, size);
    g.fillRect(0, t, size, w);
  }
  return textureOf(c, true);
}

/** The colours of the dusk from the horizon up, by share of the wall's height (the cove's top is 1). */
const DUSK: readonly (readonly [number, string])[] = [
  [0, '#ffc58c'],
  [0.16, '#ffb07c'],
  [0.3, '#f58a72'],
  [0.46, '#c96a7e'],
  [0.62, '#7f5a86'],
  [0.8, '#3a5479'],
  [1, '#1b4258'],
];

/** The desert at dusk, with the Strip in the distance: once along half of the room's walls. */
export function duskTexture(w: number, h: number): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  const rnd = rng(0xd05c);
  const sky = g.createLinearGradient(0, h, 0, 0);
  for (const [t, s] of DUSK) sky.addColorStop(t, s);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const X = (x: number) => ((x % 1) + 1) * w % w;
  // where the sun went down
  for (const [sx, r, a] of [[0.27, 0.19, 0.55], [0.27, 0.08, 0.6]] as const) {
    const s = g.createRadialGradient(sx * w, h * 0.82, 0, sx * w, h * 0.82, r * w);
    s.addColorStop(0, `rgba(255,236,178,${a})`);
    s.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
  }
  // long thin clouds lit from under
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w;
    const y = h * (0.1 + rnd() * 0.5);
    const l = w * (0.02 + rnd() * 0.07);
    const t = h * (0.006 + rnd() * 0.018);
    for (const dx of [0, -w, w])
      for (let k = 0; k < 3; k++) {
        g.fillStyle = ['rgba(92,62,104,0.22)', 'rgba(255,150,120,0.24)', 'rgba(255,214,168,0.22)'][k]!;
        g.beginPath();
        g.ellipse(x + dx + k * l * 0.08, y + k * t * 0.7, l * (1 - k * 0.22), t * (1 - k * 0.25), 0, 0, 7);
        g.fill();
      }
  }
  // (at the very top it is the ceiling's blue all along, so the two meet unseen)
  const last = g.createLinearGradient(0, h * 0.4, 0, 0);
  const blue = DUSK.at(-1)![1];
  last.addColorStop(0, `${blue}00`);
  last.addColorStop(0.5, `${blue}70`);
  last.addColorStop(0.93, blue);
  last.addColorStop(1, blue);
  g.fillStyle = last;
  g.fillRect(0, 0, w, h * 0.4);
  // the mountains, one behind another: soft ranges far off, then flat-topped mesas
  const range = (base: number, high: number, color: string, seed: number, mesa: number) => {
    const n = noise(seed, 16);
    const f = noise(seed + 5, 128);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 512; i++) {
      const u = i / 512;
      let v = n(u * 16, 0.5) * 0.85 + n(u * 16 * 2, 3.5) * 0.15;
      if (mesa) {
        const s = Math.min(1, Math.max(0, (v - 0.46) * 9));
        v = s * (0.78 + n(u * 16, 7.5) * 0.22) + (1 - s) * 0.16;
      }
      v += (f(u * 128, 0.5) - 0.5) * 0.06;
      g.lineTo(u * w, h * (1 - base - high * v));
    }
    g.lineTo(w, h);
    g.fill();
  };
  range(0.15, 0.24, '#b56a74', 11, 0);
  range(0.13, 0.2, '#8f5068', 23, 1);
  range(0.1, 0.16, '#6b3f5e', 37, 1);
  // the Strip: towers with their windows lit, a wheel, a needle, a pyramid
  const base = h * 0.865;
  const u = h / 100;
  const dark = '#3c2a4c';
  const lit = (x: number, y: number, ww: number, hh: number, col: string) => {
    for (let a = x + u * 0.5; a < x + ww - u * 0.5; a += u * 0.85) for (let b = y + u * 0.6; b < y + hh; b += u * 1.05) if (rnd() < 0.62) {
      g.globalAlpha = 0.5 + rnd() * 0.5;
      g.fillStyle = col;
      g.fillRect(a, b, u * 0.42, u * 0.5);
    }
    g.globalAlpha = 1;
  };
  for (const at of [0.52, 0.94]) {
    for (let i = 0; i < 24; i++) {
      const x = X(at - 0.09 + i * 0.0076 + rnd() * 0.002);
      const ww = u * (3 + rnd() * 5);
      const mid = 1 - Math.abs(i - 12) / 12;
      const hh = u * (5 + rnd() * 8 + mid * 13);
      g.fillStyle = dark;
      g.fillRect(x, base - hh, ww, hh + h * 0.2);
      g.fillStyle = ['#ff7a66', '#4fd6c4', '#ffd48a', '#ff9fc4'][i % 4]!;
      g.globalAlpha = 0.9;
      g.fillRect(x, base - hh, ww, u * 0.5);
      g.globalAlpha = 1;
      lit(x, base - hh + u, ww, hh, i % 3 ? '#ffdca0' : '#a7f0e4');
    }
    const nx = X(at + 0.045);
    g.fillStyle = dark;
    g.beginPath();
    g.moveTo(nx - u * 1.6, base);
    g.lineTo(nx - u * 0.35, base - u * 31);
    g.lineTo(nx + u * 0.35, base - u * 31);
    g.lineTo(nx + u * 1.6, base);
    g.fill();
    g.beginPath();
    g.ellipse(nx, base - u * 31, u * 3, u * 1.3, 0, 0, 7);
    g.fill();
    g.fillStyle = '#ff8a76';
    g.fillRect(nx - u * 2.8, base - u * 31.2, u * 5.6, u * 0.45);
    g.fillRect(nx - u * 0.18, base - u * 38, u * 0.36, u * 7);
    const wx = X(at - 0.055);
    g.strokeStyle = '#5fe0cf';
    g.lineWidth = u * 0.55;
    g.beginPath();
    g.arc(wx, base - u * 11, u * 9, 0, 7);
    g.stroke();
    g.lineWidth = u * 0.2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(wx, base - u * 11);
      g.lineTo(wx + Math.cos(a) * u * 9, base - u * 11 + Math.sin(a) * u * 9);
      g.stroke();
      g.fillStyle = '#ffe9b8';
      g.fillRect(wx + Math.cos(a) * u * 9 - u * 0.5, base - u * 11 + Math.sin(a) * u * 9 - u * 0.5, u, u);
    }
    const px = X(at + 0.085);
    g.fillStyle = '#4a3158';
    g.beginPath();
    g.moveTo(px - u * 10, base);
    g.lineTo(px, base - u * 13);
    g.lineTo(px + u * 10, base);
    g.fill();
    g.fillStyle = '#ffe9b8';
    g.fillRect(px - u * 0.3, base - u * 13.6, u * 0.6, u * 0.9);
  }
  // the near ground, and palms and cactus against the light
  const near = noise(71, 64);
  g.fillStyle = '#3b2440';
  g.beginPath();
  g.moveTo(0, h);
  for (let i = 0; i <= 256; i++) g.lineTo((i / 256) * w, h * (0.875 - 0.02 * near((i / 256) * 64, 0.5)));
  g.lineTo(w, h);
  g.fill();
  g.strokeStyle = '#2c1a34';
  g.fillStyle = '#2c1a34';
  for (let i = 0; i < 26; i++) {
    const x = (i / 26) * w + rnd() * w * 0.02;
    if (i % 5 === 3) {
      const s = u * (9 + rnd() * 5);
      g.lineWidth = u * 1.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, h * 0.9);
      g.lineTo(x, h * 0.9 - s);
      g.moveTo(x, h * 0.9 - s * 0.45);
      g.lineTo(x + s * 0.24, h * 0.9 - s * 0.48);
      g.lineTo(x + s * 0.24, h * 0.9 - s * 0.76);
      g.moveTo(x, h * 0.9 - s * 0.35);
      g.lineTo(x - s * 0.22, h * 0.9 - s * 0.38);
      g.lineTo(x - s * 0.22, h * 0.9 - s * 0.6);
      g.stroke();
      continue;
    }
    const tall = u * (16 + rnd() * 16);
    const lean = (rnd() - 0.5) * u * 5;
    const ty = h * 0.89 - tall;
    g.lineWidth = u * 0.7;
    g.beginPath();
    g.moveTo(x, h * 0.9);
    g.quadraticCurveTo(x, h * 0.89 - tall * 0.5, x + lean, ty);
    g.stroke();
    for (let f = 0; f < 11; f++) {
      const a = Math.PI + (f / 10) * Math.PI;
      const l = u * (5.5 + rnd() * 2);
      const ex = x + lean + Math.cos(a) * l;
      const ey = ty + Math.sin(a) * l * 0.55 + u * 1.9;
      g.lineWidth = u * 0.32;
      g.beginPath();
      g.moveTo(x + lean, ty);
      g.quadraticCurveTo(x + lean + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.8 - u, ex, ey);
      g.stroke();
      for (let q = 2; q < 8; q++) {
        const t = q / 8;
        const mx = x + lean + Math.cos(a) * l * t;
        const my = ty + (Math.sin(a) * l * 0.55 + u * 1.9) * t * t + Math.sin(a) * l * 0.5 * t * (1 - t);
        g.beginPath();
        g.moveTo(mx, my);
        g.lineTo(mx + Math.cos(a) * u * 0.5, my + u * 1.5 * (1 - t * 0.5));
        g.stroke();
      }
    }
  }
  const t = textureOf(c, true);
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** The evening overhead: the walls' last blue, clouds still pink on their undersides, the first stars. */
export function* ceilingTexture(size: number): Making<THREE.CanvasTexture> {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const n = [noise(3, 8), noise(5, 16), noise(7, 32), noise(9, 64), noise(13, 128)];
  const top = new THREE.Color(DUSK.at(-1)![1]).convertLinearToSRGB();
  const deep = new THREE.Color('#0e2b40').convertLinearToSRGB();
  const pink = new THREE.Color('#e98a80').convertLinearToSRGB();
  const mauve = new THREE.Color('#5d5f86').convertLinearToSRGB();
  for (let y = 0; y < size; y++) {
    if (y % 16 === 0) yield;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const edge = Math.min(u, v, 1 - u, 1 - v) * 2;
      const q = Math.min(1, edge * 2.2);
      // (drawn out along one way, as high cloud is)
      const wx = u + 0.06 * n[1]!(u * 16, v * 16);
      let f = 0;
      let a = 0.5;
      for (const [i, s] of [8, 16, 32, 64, 128].entries()) {
        f += a * n[i]!(wx * s * 0.6, v * s * 1.5);
        a *= 0.52;
      }
      let lit = 0;
      a = 0.5;
      for (const [i, s] of [8, 16, 32, 64].entries()) {
        lit += a * n[i]!(wx * s * 0.6, (v + 0.016) * s * 1.5);
        a *= 0.52;
      }
      const cloud = Math.min(1, Math.max(0, (f - 0.5) * 4.2)) * Math.min(1, edge * 5);
      const under = Math.min(1, Math.max(0, 0.45 + (f - lit - 0.02) * 9));
      const o = (y * size + x) * 4;
      for (const [k, ch] of (['r', 'g', 'b'] as const).entries()) {
        const b = top[ch] + (deep[ch] - top[ch]) * q;
        const cl = mauve[ch] + (pink[ch] - mauve[ch]) * under;
        img.data[o + k] = (b + (cl - b) * cloud * 0.8) * 255;
      }
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const rnd = rng(0x57a5);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = `rgba(255,248,230,${0.25 + rnd() * 0.6})`;
    const r = (size / 1024) * (0.5 + rnd() * 0.9);
    g.fillRect(rnd() * size, rnd() * size, r * 1.4, r * 1.4);
  }
  return textureOf(c);
}

/** Light playing on water: pale threads on dark, repeating. */
export function rippleTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const n = [noise(31, 5), noise(33, 10), noise(37, 20)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const a = n[0]!(u * 5 + 0.7 * n[1]!(u * 10, v * 10), v * 5 + 0.7 * n[1]!(v * 10, u * 10)) * 0.7 + n[2]!(u * 20, v * 20) * 0.3;
      const t = 1 - Math.min(1, Math.abs(a - 0.5) * 7);
      const o = (y * size + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 255 * t * t;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = textureOf(c, true);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Water running down a rock: streaks that repeat down the fall. */
export function fallTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const rnd = rng(0xfa11);
  g.fillStyle = '#4a4a4a';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const l = size * (0.08 + rnd() * 0.3);
    g.fillStyle = rnd() < 0.7 ? `rgba(255,255,255,${0.08 + rnd() * 0.3})` : 'rgba(0,0,0,0.25)';
    const w = (size / 256) * (0.6 + rnd() * 1.8);
    for (const dy of [0, -size]) {
      g.beginPath();
      g.ellipse(x, y + dy + l / 2, w, l / 2, 0, 0, 7);
      g.fill();
    }
  }
  const t = textureOf(c, true);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** The signs' sheet: a board for each tee (three across, three down) and under them the flags' numbers. */
export const SIGN = { w: 1536, h: 1280, cell: [512, 384], flag: 128 } as const;
export const ACCENT = ['#ff6f5e', '#ffcf66', '#35c9b4', '#ff8fa8', '#ff6f5e', '#56d3e0', '#ffcf66', '#ff8fa8', '#ff7a3c'] as const;

export function signsTexture(k: number): THREE.CanvasTexture {
  const [c, g] = canvas(SIGN.w * k, SIGN.h * k);
  const t = textureOf(c);
  const draw = () => {
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#f4ead8';
    g.fillRect(0, 0, SIGN.w, SIGN.h);
    HOLES.forEach((h, i) => {
      const x = (i % 3) * 512;
      const y = Math.floor(i / 3) * 384;
      g.save();
      g.translate(x, y);
      g.fillStyle = '#0f4a4a';
      g.fillRect(0, 0, 512, 384);
      g.fillStyle = '#f7efdf';
      g.fillRect(14, 14, 484, 356);
      g.fillStyle = '#0f4a4a';
      g.fillRect(14, 270, 484, 100);
      // the number on a chip
      chip(g, 132, 142, 104, ACCENT[i]!, '#f7efdf');
      g.fillStyle = '#f7efdf';
      g.beginPath();
      g.arc(132, 142, 62, 0, 7);
      g.fill();
      g.fillStyle = '#0f3c40';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 italic 104px Kanit, Rubik, sans-serif';
      g.fillText(String(i + 1), 126, 150);
      // the hole from above, its tee at the foot
      const xs = h.edge.map((p) => p[0]);
      const ys = h.edge.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const s = Math.min(216 / (x1 - x0), 226 / (y1 - y0));
      const P = (px: number, py: number) => [368 + (px - (x0 + x1) / 2) * s, 142 - (py - (y0 + y1) / 2) * s] as const;
      const path = (pts: readonly (readonly [number, number])[]) => {
        g.beginPath();
        pts.forEach((p, j) => (j ? g.lineTo(...P(...p)) : g.moveTo(...P(...p))));
        g.closePath();
      };
      path(h.edge);
      g.fillStyle = '#2b8d61';
      g.fill();
      for (const o of h.sand ?? []) {
        g.fillStyle = '#ecd6a4';
        g.beginPath();
        g.ellipse(...P(o.x, o.y), o.rx * s, o.ry * s, 0, 0, 7);
        g.fill();
      }
      for (const b of h.water ?? []) {
        path([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]);
        g.fillStyle = '#35a9c4';
        g.fill();
      }
      for (const m of h.mounds ?? []) if (m.h > 0) {
        g.fillStyle = ACCENT[i]!;
        g.beginPath();
        g.arc(...P(m.x, m.y), m.r1 * s, 0, 7);
        g.fill();
        g.fillStyle = '#f7efdf';
        g.beginPath();
        g.arc(...P(m.x, m.y), m.r0 * s, 0, 7);
        g.fill();
      }
      for (const b of h.blocks ?? []) {
        path(b);
        g.fillStyle = ACCENT[i]!;
        g.fill();
      }
      if (h.ring) {
        g.strokeStyle = ACCENT[i]!;
        g.lineWidth = 7;
        g.beginPath();
        g.arc(...P(h.ring.x, h.ring.y), h.ring.r1 * s, 0, 7);
        g.stroke();
      }
      path(h.edge);
      g.strokeStyle = '#0f3c40';
      g.lineWidth = 5;
      g.stroke();
      g.fillStyle = '#0f3c40';
      g.beginPath();
      g.arc(...P(...h.cup), 6, 0, 7);
      g.fill();
      g.fillRect(P(0, 0)[0] - 9, P(0, 0)[1] - 3, 18, 6);
      g.fillStyle = '#f7efdf';
      g.textAlign = 'left';
      g.font = '800 italic 46px Kanit, Rubik, sans-serif';
      g.fillText(h.name, 36, 323, 300);
      g.textAlign = 'right';
      g.fillStyle = ACCENT[i]!;
      g.font = '700 38px Rubik, sans-serif';
      g.fillText(`Par ${h.par}`, 476, 322);
      g.restore();
      // the flag's own number
      const fx = i * 128;
      g.fillStyle = ACCENT[i]!;
      g.fillRect(fx, 1152, 128, 128);
      g.fillStyle = '#fff9ec';
      g.textAlign = 'center';
      g.font = '800 italic 62px Kanit, Rubik, sans-serif';
      g.fillText(String(i + 1), fx + 38, 1219);
    });
    g.fillStyle = '#0f4a4a';
    g.fillRect(1152, 1152, 384, 128);
    t.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  return t;
}

/** A casino chip seen from above. */
export function chip(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, pale: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
  g.fillStyle = pale;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.arc(x, y, r * 0.985, a - 0.17, a + 0.17);
    g.arc(x, y, r * 0.78, a + 0.17, a - 0.17, true);
    g.fill();
  }
  g.strokeStyle = pale;
  g.lineWidth = r * 0.035;
  g.beginPath();
  g.arc(x, y, r * 0.72, 0, 7);
  g.stroke();
}

const RED = '#c8324a';
const INK = '#22222e';
/** The wheel's numbers in their real order. */
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const pocket = (n: number) => (n === 0 ? '#17906a' : REDS.has(n) ? RED : INK);

/** The big wheel on the wall, face on. */
export function wheelTexture(size: number): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const t = textureOf(c);
  const R = size / 2;
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(R, R);
    const ring = (r: number, s: string) => {
      g.fillStyle = s;
      g.beginPath();
      g.arc(0, 0, r * R, 0, 7);
      g.fill();
    };
    ring(1, '#0f5a58');
    ring(0.93, '#e9c27a');
    const n = WHEEL.length;
    WHEEL.forEach((v, i) => {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      g.fillStyle = pocket(v);
      g.beginPath();
      g.arc(0, 0, 0.915 * R, a + 0.008, b - 0.008);
      g.arc(0, 0, 0.56 * R, b - 0.012, a + 0.012, true);
      g.fill();
      g.save();
      g.rotate((a + b) / 2 + Math.PI / 2);
      g.fillStyle = '#fff6e6';
      g.font = `700 ${Math.round(R * 0.095)}px Rubik, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(v), 0, -0.845 * R);
      g.restore();
    });
    g.strokeStyle = '#e9c27a';
    g.lineWidth = R * 0.014;
    for (const r of [0.77, 0.56]) {
      g.beginPath();
      g.arc(0, 0, r * R, 0, 7);
      g.stroke();
    }
    const cone = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.55);
    cone.addColorStop(0, '#f6e6c4');
    cone.addColorStop(0.35, '#1c8a80');
    cone.addColorStop(1, '#0c4a4a');
    ring(0.55, cone as unknown as string);
    g.fillStyle = '#e9c27a';
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * Math.PI * 2);
      g.beginPath();
      g.moveTo(0, -0.5 * R);
      g.lineTo(0.035 * R, -0.16 * R);
      g.lineTo(-0.035 * R, -0.16 * R);
      g.fill();
      g.restore();
    }
    ring(0.15, '#e9c27a');
    ring(0.1, '#fff2d2');
    t.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  return t;
}

/** The turning ring's top, laid out straight: its pockets, and a plain gold strip for its sides. */
export function ringTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(2048, 64);
  const t = textureOf(c, true);
  const draw = () => {
    g.fillStyle = '#e2b866';
    g.fillRect(0, 0, 2048, 64);
    const w = 2048 / 36;
    for (let i = 0; i < 36; i++) {
      const v = WHEEL[i + 1]!;
      g.fillStyle = i % 2 ? INK : RED;
      g.fillRect(i * w + 2, 12, w - 4, 44);
      g.fillStyle = '#fff6e6';
      g.font = '700 30px Rubik, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(v), (i + 0.5) * w, 35);
    }
    t.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  return t;
}

/** What is on a reel, once round: a seven, a cherry, a golf ball, a clover, a bar, a bell. */
export function reelTexture(k: number): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S * k, S * 6 * k);
  const t = textureOf(c, true);
  const draw = () => {
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#fbf4e6';
    g.fillRect(0, 0, S, S * 6);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(15,74,74,0.16)';
      g.fillRect(0, i * S - 2, S, 4);
      g.save();
      g.translate(S / 2, (i + 0.5) * S);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (i === 0) {
        g.font = '800 italic 230px Kanit, Rubik, sans-serif';
        g.lineWidth = 14;
        g.strokeStyle = '#8d1f30';
        g.strokeText('7', -8, 14);
        g.fillStyle = '#ee4a4f';
        g.fillText('7', -8, 14);
      } else if (i === 1) {
        g.strokeStyle = '#2c8a4e';
        g.lineWidth = 10;
        g.beginPath();
        g.moveTo(-42, 26);
        g.quadraticCurveTo(-26, -60, 34, -84);
        g.quadraticCurveTo(38, -30, 46, 30);
        g.stroke();
        for (const [x, y] of [[-46, 42], [46, 48]] as const) {
          const s = g.createRadialGradient(x - 14, y - 16, 4, x, y, 46);
          s.addColorStop(0, '#ff8d86');
          s.addColorStop(1, '#c41f35');
          g.fillStyle = s;
          g.beginPath();
          g.arc(x, y, 44, 0, 7);
          g.fill();
        }
      } else if (i === 2) {
        const s = g.createRadialGradient(-26, -30, 8, 0, 0, 92);
        s.addColorStop(0, '#ffffff');
        s.addColorStop(1, '#b9c8c6');
        g.fillStyle = s;
        g.beginPath();
        g.arc(0, 0, 88, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(60,90,92,0.28)';
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
          const x = a * 21 + (b % 2 ? 10 : 0);
          const y = b * 18;
          if (x * x + y * y > 5600) continue;
          g.beginPath();
          g.arc(x, y, 5.5, 0, 7);
          g.fill();
        }
      } else if (i === 3) {
        g.fillStyle = '#2b9a66';
        for (let a = 0; a < 4; a++) {
          g.save();
          g.rotate((a * Math.PI) / 2);
          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(-70, -30, -58, -96, 0, -66);
          g.bezierCurveTo(58, -96, 70, -30, 0, 0);
          g.fill();
          g.restore();
        }
        g.strokeStyle = '#2b9a66';
        g.lineWidth = 11;
        g.beginPath();
        g.moveTo(0, 6);
        g.quadraticCurveTo(10, 60, 44, 92);
        g.stroke();
      } else if (i === 4) {
        g.fillStyle = '#0f4a4a';
        g.fillRect(-104, -44, 208, 88);
        g.fillStyle = '#ffd48a';
        g.fillRect(-96, -36, 192, 72);
        g.fillStyle = '#0f4a4a';
        g.font = '800 70px Rubik, sans-serif';
        g.fillText('BAR', 0, 4);
      } else {
        g.fillStyle = '#f2b43c';
        g.beginPath();
        g.moveTo(-78, 52);
        g.quadraticCurveTo(-52, 30, -50, -16);
        g.quadraticCurveTo(-44, -76, 0, -80);
        g.quadraticCurveTo(44, -76, 50, -16);
        g.quadraticCurveTo(52, 30, 78, 52);
        g.fill();
        g.fillStyle = '#c47f1a';
        g.beginPath();
        g.arc(0, 64, 18, 0, 7);
        g.fill();
      }
      g.restore();
    }
    t.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  return t;
}

/** The giant cards of the card house: four faces and a back, side by side. */
export const CARDS = 5;
export function cardsTexture(k: number): THREE.CanvasTexture {
  const W = 300;
  const H = 420;
  const [c, g] = canvas(W * CARDS * k, H * k);
  const t = textureOf(c);
  const pip: Record<string, (s: number) => void> = {
    heart: (s) => {
      g.moveTo(0, s * 0.9);
      g.bezierCurveTo(-s * 1.3, 0, -s * 0.9, -s, 0, -s * 0.38);
      g.bezierCurveTo(s * 0.9, -s, s * 1.3, 0, 0, s * 0.9);
    },
    diamond: (s) => {
      g.moveTo(0, -s);
      g.lineTo(s * 0.74, 0);
      g.lineTo(0, s);
      g.lineTo(-s * 0.74, 0);
    },
    spade: (s) => {
      g.moveTo(0, -s);
      g.bezierCurveTo(-s * 1.3, 0, -s * 0.8, s * 0.8, -s * 0.1, s * 0.32);
      g.lineTo(-s * 0.3, s * 0.95);
      g.lineTo(s * 0.3, s * 0.95);
      g.lineTo(s * 0.1, s * 0.32);
      g.bezierCurveTo(s * 0.8, s * 0.8, s * 1.3, 0, 0, -s);
    },
    club: (s) => {
      g.arc(0, -s * 0.48, s * 0.44, 0, 7);
      g.moveTo(-s * 0.02, s * 0.2);
      g.arc(-s * 0.46, s * 0.2, s * 0.44, 0, 7);
      g.moveTo(s * 0.9, s * 0.2);
      g.arc(s * 0.46, s * 0.2, s * 0.44, 0, 7);
      g.moveTo(-s * 0.1, 0);
      g.lineTo(-s * 0.3, s * 0.95);
      g.lineTo(s * 0.3, s * 0.95);
      g.lineTo(s * 0.1, 0);
    },
  };
  const draw = () => {
    g.setTransform(k, 0, 0, k, 0, 0);
    (
      [
        ['A', 'heart', '#d8364a'],
        ['K', 'spade', '#22343a'],
        ['A', 'diamond', '#d8364a'],
        ['Q', 'club', '#22343a'],
      ] as const
    ).forEach(([rank, suit, color], i) => {
      g.save();
      g.translate(i * W, 0);
      g.fillStyle = '#fffaf0';
      g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(15,74,74,0.25)';
      g.lineWidth = 5;
      g.strokeRect(4, 4, W - 8, H - 8);
      g.fillStyle = color;
      for (const turn of [0, 1]) {
        g.save();
        if (turn) {
          g.translate(W, H);
          g.rotate(Math.PI);
        }
        g.font = '700 74px Rubik, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(rank, 46, 54);
        g.translate(46, 122);
        g.beginPath();
        pip[suit]!(24);
        g.fill();
        g.restore();
      }
      g.translate(W / 2, H / 2);
      g.beginPath();
      pip[suit]!(88);
      g.fill();
      g.restore();
    });
    // the back: coral lattice
    g.save();
    g.translate(4 * W, 0);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#e5604f';
    g.fillRect(18, 18, W - 36, H - 36);
    g.strokeStyle = '#ffd9c4';
    g.lineWidth = 4;
    g.beginPath();
    g.rect(18, 18, W - 36, H - 36);
    g.clip();
    for (let d = -H; d < W + H; d += 34) {
      g.beginPath();
      g.moveTo(d, 0);
      g.lineTo(d + H, H);
      g.moveTo(d, H);
      g.lineTo(d + H, 0);
      g.stroke();
    }
    chip(g, W / 2, H / 2, 74, '#0f6a66', '#fffaf0');
    g.restore();
    t.needsUpdate = true;
  };
  draw();
  void signFonts().then(draw);
  return t;
}

/** Dark rock with the lava showing in its cracks, as seen from above; the glow of it in the alpha. */
export interface Lava {
  map: THREE.CanvasTexture;
  glow: THREE.CanvasTexture;
}

export function* lavaTexture(size: number): Making<Lava> {
  const [c, g] = canvas(size, size);
  const [c2, g2] = canvas(size, size);
  const a = g.createImageData(size, size);
  const b = g2.createImageData(size, size);
  const n = [noise(91, 64), noise(93, 128), noise(97, 32), noise(99, 16)];
  const R = size / 2;
  for (let y = 0; y < size; y++) {
    if (y % 16 === 0) yield;
    for (let x = 0; x < size; x++) {
      const dx = (x - R) / R;
      const dy = (y - R) / R;
      const r = Math.hypot(dx, dy);
      const an = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
      const o = (y * size + x) * 4;
      const rough = n[0]!(x / size * 64, y / size * 64) * 0.5 + n[1]!(x / size * 128, y / size * 128) * 0.5;
      const v = 0.6 + rough * 0.65;
      a.data[o] = 66 * v;
      a.data[o + 1] = 52 * v;
      a.data[o + 2] = 66 * v;
      a.data[o + 3] = 255;
      // streams that start at the crater and wander down, thinner the further they get
      let hot = 0;
      for (let s = 0; s < 7; s++) {
        const at = s / 7 + 0.045 * Math.sin(s * 5.1) + (n[2]!(r * 9 + s * 4.7, s * 3.1) - 0.5) * 0.11;
        let d = Math.abs(an - at);
        d = Math.min(d, 1 - d) * r * 6.28;
        const w = 0.052 * (1.25 - r) * (0.7 + 0.6 * n[3]!(r * 8, s * 2.3));
        const len = 0.62 + 0.36 * n[3]!(s * 1.7, 3.3);
        if (r < len) hot = Math.max(hot, Math.min(1, Math.max(0, 1.25 - d / w)) * Math.min(1, (len - r) * 7));
      }
      if (r < 0.33) hot = Math.max(hot, 0.14 + 0.3 * Math.max(0, n[2]!(x / size * 32, y / size * 32) - 0.45) * 3);
      hot *= 0.75 + 0.5 * n[2]!(x / size * 32, y / size * 32);
      b.data[o] = 255 * Math.min(1, hot * 1.5);
      b.data[o + 1] = 255 * Math.min(1, hot * hot * 0.62);
      b.data[o + 2] = 255 * Math.min(1, hot * hot * hot * 0.2);
      b.data[o + 3] = 255;
    }
  }
  g.putImageData(a, 0, 0);
  g2.putImageData(b, 0, 0);
  return { map: textureOf(c), glow: textureOf(c2) };
}
