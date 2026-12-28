// The shops along the street's feet: real rooms three metres deep behind real glass, each fitted
// out for its trade (shelves of goods, a cafe's counter and tables, a barber's chairs, a row of
// washers, flowers, a bar), a door, a stall riser, a fascia with its name, an awning or a blade
// sign; some shut for the night behind a steel shutter. Each lights its own room and spills onto the
// sidewalk (lamplight.ts). Trades only, and names nobody has.

import * as THREE from 'three';
import { hdr } from '../../materials.ts';
import type { GlowMerge } from '../../lighting.ts';
import { rng } from '../sky.ts';
import type { Front } from './front.ts';
import type { Lamp, Region } from './lamplight.ts';
import type { Look } from './skin.ts';

/** How high the shops' storey is, and how deep a shop goes (m). */
export const SHOP_H = 5.4;
const DEEP = 3.2;
const CEIL = 3.45;

type Fit = 'shelves' | 'cafe' | 'salon' | 'laundry' | 'flowers' | 'bar' | 'clothes' | 'cases';
const TRADES: { name: string; fit: Fit; sign: string; light: string }[] = [
  { name: 'PHARMACY', fit: 'shelves', sign: '#7dffb0', light: '#eaf4ff' },
  { name: 'DELI', fit: 'cafe', sign: '#ffd070', light: '#ffe2b4' },
  { name: 'CAFE LUNA', fit: 'cafe', sign: '#ffdca0', light: '#ffcf94' },
  { name: 'WINE & SPIRITS', fit: 'shelves', sign: '#ff7a6a', light: '#ffd8a4' },
  { name: 'PIZZA', fit: 'cafe', sign: '#ff5a44', light: '#ffdcae' },
  { name: 'FLOWERS', fit: 'flowers', sign: '#ff9ad0', light: '#fff0dc' },
  { name: 'BAKERY', fit: 'cafe', sign: '#ffe0a8', light: '#ffd49a' },
  { name: 'NAILS', fit: 'salon', sign: '#ff80c8', light: '#ffeef4' },
  { name: 'OPTICAL', fit: 'cases', sign: '#9fe0ff', light: '#f2f8ff' },
  { name: 'LAUNDRY', fit: 'laundry', sign: '#7ac8ff', light: '#e4f0ff' },
  { name: 'SHOES', fit: 'shelves', sign: '#ffffff', light: '#fff2de' },
  { name: 'BOOKS', fit: 'shelves', sign: '#ffe27a', light: '#ffdcaa' },
  { name: 'THE LAMPLIGHTER', fit: 'bar', sign: '#ff9a3a', light: '#ff9a50' },
  { name: 'NOODLES', fit: 'cafe', sign: '#ff4a3a', light: '#ffd0a0' },
  { name: 'GELATO', fit: 'cafe', sign: '#a0ffe8', light: '#f4fff8' },
  { name: 'TAILOR', fit: 'clothes', sign: '#f0dcb0', light: '#ffe6c4' },
  { name: 'BARBER', fit: 'salon', sign: '#ff6a5a', light: '#fff4e4' },
  { name: 'MARKET', fit: 'shelves', sign: '#b8ff90', light: '#f4faff' },
  { name: 'DINER', fit: 'bar', sign: '#ff5a8a', light: '#ffe4c4' },
  { name: 'JEWELRY', fit: 'cases', sign: '#ffe9b8', light: '#fff4dc' },
  { name: 'VINTAGE', fit: 'clothes', sign: '#ffb85a', light: '#ffdcb0' },
  { name: 'RECORDS', fit: 'shelves', sign: '#c89aff', light: '#ffd8b4' },
];
export const SHOP_NAMES = TRADES.map((t) => ({ text: t.name, font: /^(THE|CAFE|TAILOR|JEWELRY|BAKERY)/.test(t.name) ? '600 84px Cinzel, Georgia, serif' : '700 98px "Barlow Condensed", "Arial Narrow", sans-serif', color: t.sign, glow: t.sign }));

const FRAMES = ['#16181b', '#2a1f18', '#12241c', '#3a1418', '#1a2436', '#6a5a44'];
const FASCIAS = ['#15161a', '#1d2a24', '#33161a', '#182338', '#2a2420', '#101014', '#3a3226'];
const AWNINGS: [string, string][] = [
  ['#7a1e22', '#d8ccb8'],
  ['#1e3a5a', '#d8d0c0'],
  ['#244a2a', '#d0c8b0'],
  ['#26262a', '#26262a'],
  ['#8a5a1e', '#d8cdb0'],
];
const GOODS = ['#8a4a3a', '#a8844a', '#4a5f78', '#5a7258', '#cfc6b2', '#b8ac94', '#6a5060', '#2a2e36', '#c0ab84', '#6e2a2c', '#64808a', '#e0d8c8', '#3e342c', '#94704a'];

export interface ShopsOut {
  glow: GlowMerge;
  lamps: Lamp[];
  regions: Region[];
  /** Rows of the shops' sign atlas to hang (kit.ts signMesh). */
  signs: { row: number; x: number; y: number; z: number; h: number; ry: number }[];
  /** Panes of glass, as boxes: x0, x1, y0, y1, z0, z1. */
  glass: [number, number, number, number, number, number][];
}

/** Fill a wall's foot with shops from end to end. `dead`: the share shut for the night. */
export function shops(f: Front, seed: number, wall: Look, high: boolean, out: ShopsOut, dead = 0.18): void {
  const rnd = rng(seed);
  const n = Math.max(1, Math.round(f.wide / 6.4));
  const w = f.wide / n;
  for (let i = 0; i < n; i++) shop(f, i * w, (i + 1) * w, rnd, wall, high, out, dead);
}

let turn = 0;

function shop(f: Front, a: number, b: number, rnd: () => number, wall: Look, high: boolean, out: ShopsOut, dead: number): void {
  const row = (turn = (turn + 5 + Math.floor(rnd() * 4)) % TRADES.length);
  const T = TRADES[row]!;
  const pier = 0.32;
  const [u0, u1] = [a + pier, b - pier];
  const frame: Look = { of: 'plain', tint: FRAMES[Math.floor(rnd() * FRAMES.length)]!, rough: 0.42, metal: 0.2 };
  const fascia: Look = { of: 'plain', tint: FASCIAS[Math.floor(rnd() * FASCIAS.length)]!, rough: 0.35 };
  const mid = (u0 + u1) / 2;
  const [sx, , sz] = f.at(mid, 0, 0);

  // the piers either side with their plinths, the wall over the shop
  for (const u of [a, u1]) {
    f.box(wall, u, u + pier, 0, SHOP_H - 0.35, -0.3, 0.06, true);
    f.box({ of: 'granite', tint: '#77726c' }, u - 0.02, u + pier + 0.02, 0, 0.67, 0, 0.1);
  }
  f.box(wall, u0, u1, 4.45, SHOP_H, -0.3, 0);
  // the fascia and its moulding
  f.box(fascia, u0, u1, 3.62, 4.38, -0.19, 0.16);
  f.box(frame, u0 - 0.04, u1 + 0.04, 4.38, 4.47, 0, 0.26);
  // (its ends a hair in, clear of the awning's sides)
  f.box(frame, u0 + 0.006, u1 - 0.006, 3.56, 3.62, -0.19, 0.2, true);

  const shut = rnd() < dead;
  const sign = f.at(mid, 4.0, 0.175);
  const wide = u1 - u0;
  const h = Math.min(0.62, (wide * 0.8) / (T.name.length * 0.42));
  if (!shut) out.signs.push({ row, x: sign[0], y: sign[1], z: sign[2], h, ry: f.ry });
  if (shut) {
    // a steel shutter down, its box over it, and the riser it meets
    f.box({ of: 'shutter', tint: ['#a8acb0', '#8a7a62', '#6f8a80', '#9a5a4a'][Math.floor(rnd() * 4)]! }, u0, u1, 0.02, 3.3, -0.2, -0.08);
    f.box(frame, u0, u1, 3.3, 3.56, -0.2, 0.08);
    f.box({ of: 'plain', tint: '#3c4044', rough: 0.4, metal: 0.7 }, u0, u1, 0, 0.1, -0.14, -0.005);
    out.lamps.push({ x: sx + f.n[0] * 0.5, y: 3.4, z: sz + f.n[1] * 0.5, color: '#ffcf9a', k: 2.2, reach: 5, shine: 0.3 });
    out.glow.box(hdr('#ffd2a0', 1.8), ...f.at(mid, 3.5, 0.2), f.t[0] ? 0.24 : 0.08, 0.05, f.t[0] ? 0.08 : 0.24);
    return;
  }

  // --- the front: a riser, glass in a frame, a door at one end set back a step
  const doorW = 1.05;
  const left = rnd() < 0.5;
  const [d0, d1] = left ? [u0, u0 + doorW] : [u1 - doorW, u1];
  const [g0, g1] = left ? [d1, u1] : [u0, d0];
  const riser = 0.42 + rnd() * 0.16;
  f.box({ of: rnd() < 0.5 ? 'granite' : 'plain', tint: fascia.tint, rough: 0.5 }, g0, g1, 0, riser, -0.16, 0.0, true);
  f.box(frame, g0, g1, riser, riser + 0.06, -0.16, 0.05, true);
  const bars = Math.max(1, Math.round((g1 - g0) / 1.9));
  for (let i = 0; i <= bars; i++) {
    const u = g0 + ((g1 - g0) * i) / bars;
    f.box(frame, u - 0.03, u + 0.03, riser + 0.06, 3.56, -0.1, -0.02, true);
  }
  f.box(frame, g0, g1, 2.72, 2.78, -0.1, -0.02, true);
  // the door: stiles, a rail, a bar to pull it by, a light over it
  for (const u of [d0, d1 - 0.09]) f.box(frame, u, u + 0.09, 0, 2.6, -0.14, -0.06, true);
  f.box(frame, d0, d1, 2.52, 2.62, -0.14, -0.06, true);
  f.box(frame, d0, d1, 0, 0.24, -0.14, -0.06, true);
  f.box({ of: 'plain', tint: '#b8b2a4', rough: 0.3, metal: 0.9 }, left ? d1 - 0.16 : d0 + 0.13, left ? d1 - 0.13 : d0 + 0.16, 0.85, 1.35, -0.06, -0.02, true);
  const pane = (p0: number, p1: number, y0: number, y1: number, o: number) => {
    const [x0, , z0] = f.at(p0, 0, o - 0.006);
    const [x1, , z1] = f.at(p1, 0, o + 0.006);
    out.glass.push([Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1)]);
  };
  pane(g0, g1, riser + 0.06, 3.56, -0.06);
  pane(d0, d1, 0.24, 3.56, -0.1);

  // --- the room
  const lamp = new THREE.Color(T.light);
  const bright = T.fit === 'bar' ? 1.5 : 3.0 + rnd() * 1.2;
  const lit = (k: number): readonly [number, number, number] => [lamp.r * k * bright * 0.24, lamp.g * k * bright * 0.24, lamp.b * k * bright * 0.24];
  const paint = ['#d8ccb4', '#c4b8a0', '#a8b4a8', '#b88a6a', '#d8d4cc', '#7a5a4a', '#8a9aa8'][Math.floor(rnd() * 7)]!;
  const tile = T.fit === 'laundry' || T.fit === 'salon' || T.name === 'PHARMACY' || T.name === 'MARKET';
  const [r0, r1] = [u0 - 0.1, u1 + 0.1];
  const wallIn: Look = { of: 'plaster', tint: paint, lit: lit(1) };
  f.quad(wallIn, [r0, 0, -DEEP], [r1, 0, -DEEP], [r1, CEIL, -DEEP], [r0, CEIL, -DEEP]);
  f.quad({ ...wallIn, lit: lit(0.8) }, [r0, 0, -0.16], [r0, 0, -DEEP], [r0, CEIL, -DEEP], [r0, CEIL, -0.16]);
  f.quad({ ...wallIn, lit: lit(0.8) }, [r1, 0, -DEEP], [r1, 0, -0.16], [r1, CEIL, -0.16], [r1, CEIL, -DEEP]);
  f.quad({ of: 'plaster', tint: '#b8b4aa', lit: lit(0.9) }, [r0, CEIL, -DEEP], [r1, CEIL, -DEEP], [r1, CEIL, 0], [r0, CEIL, 0]);
  f.quad(tile ? { of: 'stone', tint: '#c8c4bc', rough: 0.3, lit: lit(0.3) } : { of: 'deck', tint: '#a08068', rough: 0.45, lit: lit(0.3) }, [r0, 0.02, 0], [r1, 0.02, 0], [r1, 0.02, -DEEP], [r0, 0.02, -DEEP]);

  const glowAt = (u: number, y: number, o: number, du: number, dy: number, dO: number, c: THREE.Color) => out.glow.box(c, ...f.at(u, y, o), f.t[0] ? du : dO, dy, f.t[0] ? dO : du);
  const warm = hdr(T.light, 2.3);
  const goods = (u: number, y: number, o: number, du: number, dy: number, dd: number, c: string, k = 1.1) => {
    const l: Look = { of: 'plain', tint: c, rough: 0.6, lit: lit(k) };
    // (a phone gets only the side of each that faces the street)
    if (high) f.box(l, u, u + du, y, y + dy, o - dd, o);
    else f.quad(l, [u, y, o], [u + du, y, o], [u + du, y + dy, o], [u, y + dy, o]);
  };
  const wood = ['#6a4a30', '#4a3424', '#8a6a48', '#3a2a20'][Math.floor(rnd() * 4)]!;
  const board: Look = { of: 'plain', tint: wood, rough: 0.5, lit: lit(0.7) };
  const shelves = (s0: number, s1: number, o: number, levels: number, small: number) => {
    f.box({ ...board, lit: lit(0.4) }, s0, s1, 0.02, 0.32, -DEEP + 0.01, o);
    for (let k = 0; k < levels; k++) {
      const y = 0.55 + k * (2.3 / levels);
      f.box(board, s0, s1, y - 0.03, y, -DEEP + 0.01, o);
      for (let u = s0 + 0.05; u < s1 - 0.12; ) {
        const gw = small * (0.7 + rnd() * 1.1);
        if (rnd() < 0.88) goods(u, y, o - 0.04, Math.min(gw, s1 - u - 0.03), (2.3 / levels) * (0.35 + rnd() * 0.45), 0.2, GOODS[Math.floor(rnd() * GOODS.length)]!, 0.85);
        u += gw + 0.03 + (high ? (rnd() < 0.12 ? 0.16 : 0) : 0.2);
      }
    }
    if (high) glowAt((s0 + s1) / 2, 2.92, o + 0.02, s1 - s0 - 0.1, 0.02, 0.03, warm);
  };
  const counter = (c0: number, c1: number, o: number, top: string) => {
    f.box(board, c0, c1, 0.02, 1.02, o - 0.55, o);
    f.box({ of: 'granite', tint: top, rough: 0.3, lit: lit(0.8) }, c0 - 0.03, c1 + 0.03, 1.02, 1.07, o - 0.6, o + 0.05);
    // the till, a case of what they sell
    goods(c0 + 0.2, 1.07, o - 0.15, 0.32, 0.26, 0.3, '#22252a', 0.7);
    if (high) for (let u = c0 + 0.9; u < c1 - 0.3; u += 0.3) goods(u, 1.07, o - 0.12, 0.2, 0.08 + rnd() * 0.1, 0.24, GOODS[Math.floor(rnd() * GOODS.length)]!, 1.3);
  };
  const pendants = (o: number, y: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const u = u0 + ((i + 0.5) / count) * wide;
      f.box({ of: 'plain', tint: '#0c0c0e' }, u - 0.008, u + 0.008, y + 0.12, CEIL, o - 0.008, o + 0.008, true);
      f.box({ of: 'plain', tint: '#201c18', metal: 0.5, rough: 0.4 }, u - 0.13, u + 0.13, y + 0.03, y + 0.14, o - 0.13, o + 0.13, true);
      glowAt(u, y, o, 0.16, 0.06, 0.16, hdr(T.light, 3));
    }
  };
  const panels = () => {
    for (const o of [-0.9, -2.2]) glowAt(mid, CEIL - 0.015, o, wide * 0.72, 0.02, 0.16, hdr(T.light, 2.6));
  };
  const chairs = (o: number) => {
    for (let u = g0 + 0.9; u < g1 - 0.6; u += 2.1) {
      f.put('cafe-table', u, 0.02, o);
      f.put('cafe-chair', u - 0.62, 0.02, o, { ry: Math.PI / 2 });
      f.put('cafe-chair', u + 0.62, 0.02, o, { ry: -Math.PI / 2 });
    }
  };
  switch (T.fit) {
    case 'shelves':
      shelves(u0 + 0.1, u1 - 0.1, -DEEP + 0.42, high ? 4 : 3, 0.16);
      // a low island of goods in the window
      f.box(board, g0 + 0.4, g1 - 0.4, 0.02, 0.62, -1.2, -0.6);
      for (let u = g0 + 0.5; u < g1 - 0.7; u += 0.34) goods(u, 0.62, -0.68, 0.24, 0.16 + rnd() * 0.34, 0.24, GOODS[Math.floor(rnd() * GOODS.length)]!, 1.4);
      panels();
      break;
    case 'cafe':
      counter(u0 + 0.3, u1 - 0.9, -1.9, '#9a948a');
      shelves(u0 + 0.3, u1 - 0.3, -DEEP + 0.3, 3, 0.22);
      // the board with the day's things over the counter
      f.box({ of: 'plain', tint: '#14181a', rough: 0.8, lit: lit(0.4) }, u0 + 0.5, u1 - 0.6, 2.35, 2.95, -DEEP + 0.32, -DEEP + 0.36);
      if (high) for (let u = u0 + 0.7; u < u1 - 1.2; u += 0.75) for (let k = 0; k < 4; k++) f.box({ of: 'plain', tint: '#d8d0bc', lit: lit(1) }, u, u + 0.3 + rnd() * 0.25, 2.83 - k * 0.12, 2.86 - k * 0.12, -DEEP + 0.36, -DEEP + 0.363);
      pendants(-1.7, 2.2, 3);
      if (high) chairs(-0.85);
      break;
    case 'bar':
      counter(u0 + 0.3, u1 - 0.3, -1.7, '#3a3430');
      shelves(u0 + 0.3, u1 - 0.3, -DEEP + 0.3, 3, 0.09);
      if (high) for (let u = u0 + 0.8; u < u1 - 0.5; u += 0.8) {
        f.box({ of: 'plain', tint: '#7a1f22', rough: 0.4, lit: lit(0.8) }, u - 0.17, u + 0.17, 0.72, 0.8, -1.5, -1.16, true);
        f.box({ of: 'plain', tint: '#b8b2a8', rough: 0.3, metal: 0.9 }, u - 0.02, u + 0.02, 0.02, 0.72, -1.35, -1.31, true);
      }
      pendants(-1.6, 2.1, 4);
      break;
    case 'salon':
      for (let u = u0 + 0.8; u < u1 - 0.5; u += 1.5) {
        // a lit mirror, its shelf, a chair
        f.box({ of: 'plain', tint: '#dce6ea', rough: 0.05, metal: 0.9, lit: lit(0.5) }, u - 0.4, u + 0.4, 1.0, 2.1, -DEEP, -DEEP + 0.03);
        glowAt(u, 2.16, -DEEP + 0.05, 0.8, 0.05, 0.04, warm);
        f.box(board, u - 0.45, u + 0.45, 0.86, 0.9, -DEEP, -DEEP + 0.3);
        f.box({ of: 'plain', tint: '#241c1c', rough: 0.35, lit: lit(0.5) }, u - 0.28, u + 0.28, 0.45, 0.6, -2.3, -1.75, true);
        f.box({ of: 'plain', tint: '#241c1c', rough: 0.35, lit: lit(0.5) }, u - 0.26, u + 0.26, 0.6, 1.25, -1.84, -1.74, true);
        f.box({ of: 'plain', tint: '#b8b8bc', rough: 0.25, metal: 0.95 }, u - 0.05, u + 0.05, 0.02, 0.45, -2.08, -1.98, true);
      }
      panels();
      break;
    case 'laundry':
      for (let u = u0 + 0.15; u < u1 - 0.75; u += 0.78) {
        for (const y of [0.05, 1.0]) {
          f.box({ of: 'plain', tint: '#d4d8dc', rough: 0.3, lit: lit(0.7) }, u, u + 0.72, y, y + 0.9, -DEEP, -DEEP + 0.7);
          const g = new THREE.CylinderGeometry(0.24, 0.24, 0.03, high ? 18 : 8).rotateX(Math.PI / 2);
          const p = f.at(u + 0.36, y + 0.42, -DEEP + 0.715);
          f.skin.add(g, { of: 'plain', tint: '#1c2830', rough: 0.1, lit: [0.02, 0.04, 0.06] }, new THREE.Matrix4().makeRotationY(f.ry).setPosition(...p));
          f.box({ of: 'plain', tint: '#2a4a6a', lit: lit(0.8) }, u + 0.06, u + 0.66, y + 0.76, y + 0.85, -DEEP + 0.7, -DEEP + 0.71);
        }
      }
      f.box({ of: 'plain', tint: '#c98a2a', rough: 0.4, lit: lit(0.7) }, g0 + 0.5, g1 - 0.5, 0.4, 0.48, -1.2, -0.75, true);
      panels();
      break;
    case 'flowers':
      for (let k = 0; k < 3; k++) {
        f.box(board, u0 + 0.2, u1 - 0.2, 0.02, 0.3 + k * 0.32, -1.1 - k * 0.6, -0.5 - k * 0.6);
        for (let u = u0 + 0.35; u < u1 - 0.4; u += 0.42) {
          goods(u, 0.3 + k * 0.32, -0.62 - k * 0.6, 0.2, 0.2, 0.2, '#5a6a6a', 0.7);
          const c = ['#d83a5a', '#f0c040', '#e88ac0', '#f4f0e8', '#8a4ad0', '#f07030'][Math.floor(rnd() * 6)]!;
          f.put('hedge', u + 0.1, 0.44 + k * 0.32, -0.72 - k * 0.6, { s: 0.3 + rnd() * 0.1, tint: '#a8c890', ry: rnd() * 6 });
          for (let i = 0; i < (high ? 5 : 2); i++) goods(u - 0.04 + rnd() * 0.24, 0.6 + k * 0.32 + rnd() * 0.14, -0.6 - k * 0.6 - rnd() * 0.2, 0.07, 0.07, 0.07, c, 1.6);
        }
      }
      panels();
      break;
    case 'clothes':
      for (const o of [-2.4, -1.3]) {
        f.box({ of: 'plain', tint: '#b8b2a4', rough: 0.3, metal: 0.9 }, u0 + 0.5, u1 - 0.6, 1.62, 1.65, o - 0.015, o + 0.015, true);
        // (hung from the rail, some longer than others)
        for (let u = u0 + 0.6; u < u1 - 0.7; u += high ? 0.11 : 0.3) {
          const long = 0.72 + rnd() * 0.26;
          goods(u, 1.61 - long, o + 0.2, high ? 0.05 : 0.16, long, 0.4, GOODS[Math.floor(rnd() * GOODS.length)]!, 0.9);
        }
      }
      shelves(u0 + 0.1, u0 + 1.4, -DEEP + 0.35, 4, 0.3);
      pendants(-1.2, 2.5, 3);
      break;
    case 'cases':
      for (let u = u0 + 0.4; u < u1 - 1.3; u += 1.6) {
        f.box(board, u, u + 1.3, 0.02, 0.85, -1.3, -0.7);
        goods(u + 0.08, 0.86, -0.78, 1.14, 0.05, 0.44, '#1a2030', 1.4);
        if (high) for (let v = u + 0.15; v < u + 1.15; v += 0.17) goods(v, 0.91, -0.9, 0.06, 0.05, 0.06, rnd() < 0.5 ? '#f4e0a0' : '#e8f0f8', 5);
        glowAt(u + 0.65, 1.2, -0.72, 1.26, 0.015, 0.02, warm);
      }
      shelves(u0 + 0.2, u1 - 0.2, -DEEP + 0.3, 3, 0.2);
      panels();
      break;
  }
  // an OPEN in the window, on some
  if (rnd() < 0.4) {
    const u = left ? g1 - 0.7 : g0 + 0.7;
    const c = hdr(rnd() < 0.5 ? '#ff3a4a' : '#3ad0ff', 2.6);
    for (const [dy, du] of [[0.15, 0.56], [-0.15, 0.56]] as const) glowAt(u, 2.2 + dy, -0.14, du, 0.022, 0.02, c);
    for (const s of [-0.28, 0.28]) glowAt(u + s, 2.2, -0.14, 0.022, 0.3, 0.02, c);
    const letters = hdr('#ff9a7a', 2.4);
    if (high) for (let i = 0; i < 4; i++) for (const [x, y, dx, dy] of [[-0.03, 0, 0.018, 0.14], [0.03, 0.03, 0.018, 0.08], [0, 0.065, 0.07, 0.018], [0, i % 3 ? 0 : -0.065, 0.07, 0.018]] as const) glowAt(u - 0.18 + i * 0.12 + x, 2.2 + y, -0.14, dx, dy, 0.018, letters);
  }

  // --- out in front: an awning, or a sign on a bracket and lamps over the fascia
  const k = rnd();
  if (k < 0.48) {
    const [c0, c1] = AWNINGS[Math.floor(rnd() * AWNINGS.length)]!;
    const reach = 1.05;
    const [y0, y1] = [2.75, 3.6];
    const stripes = high ? Math.round(wide / 0.4) : 5;
    for (let i = 0; i < stripes; i++) {
      const [p, q] = [u0 + (wide * i) / stripes, u0 + (wide * (i + 1)) / stripes];
      const l: Look = { of: 'plaster', tint: i % 2 ? c1 : c0, rough: 0.9 };
      // the top, its lining lit by the window, and the valance hanging from its edge
      f.quad(l, [p, y0, reach], [q, y0, reach], [q, y1, 0.16], [p, y1, 0.16]);
      f.quad({ ...l, lit: lit(0.12) }, [q, y0, reach], [p, y0, reach], [p, y1 - 0.02, 0.16], [q, y1 - 0.02, 0.16]);
      f.quad(l, [p, y0 - 0.2, reach], [q, y0 - 0.2, reach], [q, y0, reach], [p, y0, reach]);
      f.quad({ ...l, lit: lit(0.1) }, [q, y0 - 0.2, reach], [p, y0 - 0.2, reach], [p, y0, reach], [q, y0, reach]);
    }
    const side: Look = { of: 'plaster', tint: c0, rough: 0.9 };
    f.quad(side, [u0, y0, reach], [u0, y1, 0.16], [u0, y1, 0.16], [u0, y0, 0.16]);
    f.quad(side, [u1, y0, 0.16], [u1, y1, 0.16], [u1, y1, 0.16], [u1, y0, reach]);
  } else {
    if (k < 0.8) {
      // a blade sign: a lit box out over the walk
      const u = left ? a + 0.16 : b - 0.16;
      const c = new THREE.Color(T.sign);
      f.box(frame, u - 0.07, u + 0.07, 2.75, 3.55, 0.3, 0.98, true);
      f.box(frame, u - 0.02, u + 0.02, 3.6, 3.64, 0.1, 0.9, true);
      for (const s of [-0.075, 0.075]) glowAt(u + s, 3.15, 0.64, 0.006, 0.66, 0.54, c.clone().multiplyScalar(0.9));
      for (const s of [-0.081, 0.081]) for (let i = 0; i < 3; i++) glowAt(u + s, 3.35 - i * 0.2, 0.64, 0.004, 0.1, 0.4 - i * 0.08, new THREE.Color('#14161a'));
    }
    if (high) for (let i = 0; i < 3; i++) {
      const u = u0 + wide * (0.2 + i * 0.3);
      f.box(frame, u - 0.012, u + 0.012, 4.5, 4.62, 0.1, 0.5, true);
      f.box(frame, u - 0.09, u + 0.09, 4.42, 4.54, 0.42, 0.6, true);
      glowAt(u, 4.41, 0.51, 0.13, 0.01, 0.13, hdr('#ffdca8', 2.4));
    }
  }

  // --- its light: the room's own, and what falls out of the window
  const [ax, , az] = f.at(r0, 0, -0.1);
  const [bx, , bz] = f.at(r1, 0, -DEEP);
  const id = `shop${out.regions.length}`;
  out.regions.push({ id, x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), even: { color: lamp, k: bright * 0.8, y: 3.2 } });
  const [lx, , lz] = f.at((g0 + g1) / 2, 0, 0.15);
  out.lamps.push({ x: lx, y: 2.5, z: lz, color: lamp.clone().lerp(new THREE.Color(T.sign), 0.12), k: bright * 4.2, reach: 11, shine: 0.55 });
}
