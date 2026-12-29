// The new rooms' surfaces, drawn on canvases from a seed so they tile and look the same every
// visit: the online lounge's carpet tiles and acoustic wall, the yard's concrete, rusted
// corrugated sheet and raw planks, the bar's plank floor and the boutique's pale panelled wall.

import { ONCE } from '../render/paint.ts';

/** Small, fast, seeded PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', ONCE)!];
}

/** Multiply every pixel by a little noise (pile, grain, grit). */
export function grain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, rand: () => number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = 1 - amount / 2 + rand() * amount;
    d[i] = Math.min(255, d[i]! * n);
    d[i + 1] = Math.min(255, d[i + 1]! * n);
    d[i + 2] = Math.min(255, d[i + 2]! * n);
  }
  ctx.putImageData(img, 0, 0);
}

/** Dark carpet tiles, laid quarter-turned, each with a faint stripe and a fleck of colour. */
export function drawTiles(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  const n = 4;
  const t = size / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      // a dark charcoal-violet pile: dark enough for the neon, light enough to catch the room's light
      const shade = 40 + Math.floor(rand() * 9);
      ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 12})`;
      ctx.fillRect(i * t, j * t, t, t);
      // the tile's pile runs one way, the next tile's the other
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = Math.max(1, t / 64);
      const across = (i + j) % 2 === 0;
      for (let k = 0; k < 24; k++) {
        const o = (k + 0.5) * (t / 24);
        ctx.beginPath();
        if (across) {
          ctx.moveTo(i * t, j * t + o);
          ctx.lineTo((i + 1) * t, j * t + o);
        } else {
          ctx.moveTo(i * t + o, j * t);
          ctx.lineTo(i * t + o, (j + 1) * t);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = Math.max(1, t / 90);
      ctx.strokeRect(i * t + 0.5, j * t + 0.5, t - 1, t - 1);
    }
  }
  // flecks of the lounge's neon colours in the pile
  const flecks = ['#1fe07e', '#35a8ff', '#ff3d7f', '#b46bff'];
  for (let k = 0; k < size * 0.9; k++) {
    ctx.fillStyle = flecks[Math.floor(rand() * flecks.length)]!;
    ctx.globalAlpha = 0.18 + rand() * 0.2;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * (size / 512), 1 + rand() * (size / 512));
  }
  ctx.globalAlpha = 1;
  grain(ctx, size, size, 0.12, rand);
  return c;
}

/** The online lounge's walls: charcoal acoustic panels of vertical slats over black felt. */
export function drawAcoustic(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  ctx.fillStyle = '#121218';
  ctx.fillRect(0, 0, size, size);
  const slats = 16;
  const sw = size / slats;
  for (let i = 0; i < slats; i++) {
    const v = 46 + Math.floor(rand() * 9);
    ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
    ctx.fillRect(i * sw + sw * 0.18, 0, sw * 0.64, size);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(i * sw + sw * 0.18, 0, sw * 0.06, size);
  }
  grain(ctx, size, size, 0.1, rand);
  return c;
}

/** The boutique's walls: pale champagne panels with a fine gold beading. */
export function drawPanels(size: number, seed: number): HTMLCanvasElement {
  const [c, ctx] = canvas(size);
  const rand = rng(seed);
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#e9dcc6');
  g.addColorStop(1, '#dccbb1');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const m = size * 0.08;
  ctx.strokeStyle = '#b8955a';
  ctx.lineWidth = Math.max(1, size / 256);
  ctx.strokeRect(m, m, size - 2 * m, size - 2 * m);
  ctx.strokeStyle = 'rgba(120,96,60,0.35)';
  ctx.strokeRect(m * 1.5, m * 1.5, size - 3 * m, size - 3 * m);
  grain(ctx, size, size, 0.05, rand);
  return c;
}
