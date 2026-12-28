// Which buildings stand where: rows shoulder to shoulder along the streets, a taller second rank
// behind them, and the city going on to the horizon, as plain boxes for facade.ts to draw. A row's
// buildings share their party walls, so nothing shows between them but their neighbour's side.

import * as THREE from 'three';
import { rng } from '../sky.ts';
import { LOOKS, type Block, type Style } from './facade.ts';

export type Side = 'x' | 'X' | 'z' | 'Z';

const pick = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;

export function tintOf(style: Style, r: number, k = 1): THREE.Color {
  return new THREE.Color(pick(LOOKS[style].tints, r)).multiplyScalar(k);
}

export interface Row {
  /** The way the row faces, and the line its fronts stand on. */
  side: Side;
  at: number;
  /** From one end to the other along it. */
  from: number;
  to: number;
  depth: number;
  low: number;
  high: number;
  styles: readonly Style[];
  seed: number;
  /** Fronts stepped back by up to this (m). */
  step?: number;
  /** The share of homes with a light on isn't the block's: `ends` keeps windows on the row's two outer sides. */
  ends?: boolean;
  /** How far the front is lifted off the ground (shops stand under it). */
  foot?: number;
}

/** A row's buildings, left to right along x or z. */
export function row(r: Row): Block[] {
  const rnd = rng(r.seed);
  const out: Block[] = [];
  const alongX = r.side === 'z' || r.side === 'Z';
  const dir = r.side === 'X' || r.side === 'Z' ? 1 : -1;
  const len = r.to - r.from;
  let t = 0;
  let last: Style | null = null;
  while (t < len - 0.5) {
    let w = Math.round((11 + rnd() * 13) * 2) / 2;
    if (len - t - w < 9) w = len - t;
    let style = pick(r.styles, rnd());
    if (style === last) style = pick(r.styles, rnd());
    last = style;
    const L = LOOKS[style];
    const floors = Math.max(3, Math.round((r.low + (r.high - r.low) * rnd() ** 1.4) / L.floor));
    const back = (r.step ?? 0) * Math.floor(rnd() * 3) * 0.5;
    const foot = r.foot ?? 0;
    const y1 = foot + floors * L.floor + 0.9;
    const mid = r.from + t + w / 2;
    const depth = r.depth - back;
    const c = r.at - dir * (back + depth / 2);
    const first = t === 0;
    const end = t + w >= len - 0.5;
    const [lo, hi] = alongX ? (['x', 'X'] as const) : (['z', 'Z'] as const);
    out.push({
      x: alongX ? mid : c,
      z: alongX ? c : mid,
      w: alongX ? w : depth,
      d: alongX ? depth : w,
      y0: foot,
      y1,
      style,
      tint: tintOf(style, rnd(), 0.88 + rnd() * 0.24),
      seed: rnd(),
      lit: 0.4,
      bare: `${first && r.ends ? '' : lo}${end && r.ends ? '' : hi}`,
    });
    t += w;
  }
  return out;
}

/** A tower of one to three setbacks, on its own ground. */
export function tower(x: number, z: number, w: number, d: number, y0: number, h: number, style: Style, rnd: () => number): Block[] {
  const seed = rnd();
  const tint = tintOf(style, rnd(), 0.85 + rnd() * 0.3);
  const tiers = h > 70 && rnd() < 0.6 ? 2 + Math.floor(rnd() * 2) : 1;
  const out: Block[] = [];
  let [cw, cd, y] = [w, d, y0];
  for (let i = 0; i < tiers; i++) {
    const last = i === tiers - 1;
    const top = last ? y0 + h : y + (y0 + h - y) * (0.45 + rnd() * 0.25);
    out.push({ x, z, w: cw, d: cd, y0: y, y1: top, style, tint, seed: (seed + i * 0.17) % 1, lit: 0.4 });
    y = top;
    cw *= 0.66 + rnd() * 0.16;
    cd *= 0.66 + rnd() * 0.16;
  }
  // a plant room, and on some a mast
  const top = y0 + h;
  const k = cw / w;
  const pw = Math.min(cw * 0.6, 12);
  const pd = Math.min(cd * 0.6, 12);
  out.push({ x: x + cw * 0.08, z: z - cd * 0.06, w: pw, d: pd, y0: top, y1: top + 3 + rnd() * 3, style: 'blank', tint: new THREE.Color('#6a6662'), seed, lit: 0 });
  if (h > 110 && rnd() < 0.2) out.push({ x, z, w: 0.7 * k + 0.3, d: 0.7 * k + 0.3, y0: top + 3, y1: top + 18 + rnd() * 22, style: 'blank', tint: new THREE.Color('#5a5a5e'), seed, lit: 0 });
  return out;
}

const FAR: readonly Style[] = ['glass', 'glass', 'ribbon', 'stone', 'brick', 'pale', 'glass', 'stucco'];

/**
 * The city from `r0` out to `r1` round (cx, cz), on a grid of blocks, clear of `keep`: taller in
 * two or three quarters, lower between, so it has a skyline and not a wall.
 */
export function cityFar(o: { cx: number; cz: number; r0: number; r1: number; y0: number; seed: number; peak: number; low: number; pitch?: number; keep?: (x: number, z: number, w: number, d: number) => boolean; most?: (x: number, z: number) => number }): Block[] {
  const rnd = rng(o.seed);
  const out: Block[] = [];
  const pitch = o.pitch ?? 46;
  const n = Math.ceil(o.r1 / pitch);
  const hills = [0, 1, 2].map(() => ({ a: rnd() * Math.PI * 2, r: o.r0 + (o.r1 - o.r0) * (0.25 + rnd() * 0.5), k: 0.6 + rnd() * 0.4 }));
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const x = o.cx + i * pitch + (rnd() - 0.5) * 8;
      const z = o.cz + j * pitch + (rnd() - 0.5) * 8;
      const w = 18 + rnd() * 16;
      const d = 18 + rnd() * 16;
      const [a, b, c] = [rnd(), rnd(), rnd()];
      const r = Math.hypot(x - o.cx, z - o.cz);
      if (r < o.r0 || r > o.r1 || o.keep?.(x, z, w, d)) continue;
      let hill = 0;
      for (const p of hills) hill = Math.max(hill, p.k * Math.exp(-((x - o.cx - Math.sin(p.a) * p.r) ** 2 + (z - o.cz - Math.cos(p.a) * p.r) ** 2) / (2 * 95 ** 2)));
      let h = o.low + (o.peak - o.low) * (0.16 * a + 0.84 * hill * (0.35 + 0.65 * b));
      if (o.most) h = Math.min(h, o.most(x, z));
      out.push(...tower(x, z, w, d, o.y0, Math.max(12, h), h > 90 ? pick(['glass', 'glass', 'stone', 'ribbon'] as const, c) : pick(FAR, c), rnd));
    }
  }
  return out;
}
