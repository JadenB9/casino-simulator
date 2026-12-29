// The block across the street from the casino: what stands over and round the jail, the garage and
// the two stores, and closes the plaza between them. Their rooms are built by the law, the cars and
// stores.ts, each one storey high; left at that they were four plain boxes with flat roofs in front
// of a street of real buildings. Here they get the rest of their buildings: a stone hall of justice
// over the jail, stepped up to a clock over its door; two brick houses over the garage, set back
// behind a terrace; a house over each store; shops with homes over them at the plaza's end; and,
// where their ground floors were bare walls, piers, a plinth, courses of stone and windows.
//
// The rooms are untouched: everything here starts outside their walls or over their roofs. The
// jail's yard stays open to the sky.

import * as THREE from 'three';
import { JAIL } from '../../../../../shared/src/law/rules.ts';
import { STORES } from '../../../../../shared/src/stores.ts';
import { GARAGE } from '../../cars/layout.ts';
import { hdr } from '../../materials.ts';
import type { Kit } from '../kit.ts';
import { rng } from '../sky.ts';
import { LOOKS, type Block, type Style } from './facade.ts';
import { dressFront, dressRoof, Front } from './front.ts';
import { shops, SHOP_H, type ShopsOut } from './shops.ts';
import type { Look } from './skin.ts';

/** The signs this block adds, as rows for the ground floor's atlas. */
export const ACROSS_SIGNS = [{ text: 'HALL OF JUSTICE', font: '600 84px Cinzel, Georgia, serif', color: '#f2e2bd', glow: '#c98f3a' }];

/** The house at the plaza's end: its shops look down the walk at the casino's doors. */
export const PLAZA_END = { x0: 186, x1: 195.6, z0: -5, z1: 5, y1: SHOP_H + 4 * LOOKS.stucco.floor + 0.9 };

/** The jail's walls stand this high; the stone round its foot reaches a little over them. */
const JAIL_TOP = 4.4;
const GARAGE_TOP = GARAGE.height + 0.3;

const STONE: Look = { of: 'stone', tint: '#cbbfa8' };
const STONE_DARK: Look = { of: 'stone', tint: '#8f8470' };
const GRANITE: Look = { of: 'granite', tint: '#6f6a64', rough: 0.45 };
const IRON: Look = { of: 'plain', tint: '#17191c', rough: 0.5, metal: 0.4 };
const STEEL: Look = { of: 'plain', tint: '#4a4f55', rough: 0.4, metal: 0.7 };
const BRONZE: Look = { of: 'plain', tint: '#7a5a2c', rough: 0.35, metal: 0.9 };

type Rgb = readonly [number, number, number];

/** A house's walls: `floors` storeys of its style from y0 up, with the parapet facade.ts leaves room for. */
function house(x0: number, x1: number, z0: number, z1: number, y0: number, floors: number, style: Style, tint: string, seed: number, lit = 0.4, bare?: string): Block {
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0, y1: y0 + floors * LOOKS[style].floor + 0.9, style, tint: new THREE.Color(tint), seed, lit, bare };
}

/** What fills a bay of a ground floor's wall. */
type Bay = 'cell' | 'block' | 'shutter' | 'plain';

interface Foot {
  /** Along the wall (m), and how high it reaches. */
  from: number;
  to: number;
  top: number;
  /** About how wide a bay is. */
  bay: number;
  stone: Look;
  /** The colour behind the joints. */
  joint: Look;
  fill: (i: number, n: number) => Bay;
  /** A lantern on every other pier. */
  lanterns?: boolean;
  /** Which of its two ends turn a corner of the building (one of two walls that meet does). */
  turns?: readonly [boolean, boolean];
}

/**
 * A ground floor's wall made a front: a granite plinth, courses of stone with their joints, a pier
 * between the bays, a window or a shutter in each, and a cornice along the top.
 */
function foot(kit: Kit, f: Front, o: Foot, high: boolean, seed: number): void {
  const rnd = rng(seed);
  const n = Math.max(1, Math.round((o.to - o.from) / o.bay));
  const w = (o.to - o.from) / n;
  // (a few millimetres higher along x than along z, where two walls' cornices meet in a corner)
  const up = f.t[0] ? 0.008 : 0;
  const field = o.top - 0.42;
  f.box(o.joint, o.from + 0.01, o.to - 0.01, 0, field + 0.1, -0.04, 0.045);
  f.box(GRANITE, o.from, o.to, 0, 0.62, 0.045, 0.16);
  const [t0, t1] = o.turns ?? [false, false];
  const rows = Math.round((field - 0.62) / 0.6);
  const course = (field - 0.62) / rows;
  for (let k = 0; k < rows; k++) f.box(o.stone, o.from, o.to, 0.62 + k * course + 0.03, 0.62 + (k + 1) * course, 0.045, 0.1);
  for (let i = 0; i <= n; i++) {
    const u = o.from + i * w;
    // (at a corner a pier goes as far round it as it stands out, so the two walls' meet square)
    const [l, r] = [i === 0 && t0, i === n && t1];
    const [a, b] = [i === 0 ? u : u - 0.34, i === n ? u : u + 0.34];
    const [ea, eb] = [i === 0 ? 0 : 1, i === n ? 0 : 1];
    f.box(GRANITE, a - (l ? 0.33 : 0.05 * ea), b + (r ? 0.33 : 0.05 * eb), 0, 0.66, l || r ? -0.05 : 0.1, 0.33);
    f.box(o.stone, a - (l ? 0.25 : 0), b + (r ? 0.25 : 0), 0.66, field, l || r ? -0.05 : 0.09, 0.25);
    f.box(o.stone, a - (l ? 0.31 : 0.04 * ea), b + (r ? 0.31 : 0.04 * eb), field - 0.2, field, l || r ? -0.05 : 0.09, 0.31);
    if (o.lanterns && i % 2 === 1 && i < n) lantern(kit, f, u, 2.9, 0.25);
  }
  f.box(o.stone, o.from - (t0 ? 0.3 : 0), o.to + (t1 ? 0.3 : 0), field, o.top + up, 0, 0.3);
  f.box(o.stone, o.from - (t0 ? 0.46 : 0), o.to + (t1 ? 0.46 : 0), o.top + up, o.top + 0.18 + up, -0.45, 0.46, true);
  for (let i = 0; i < n; i++) {
    const kind = o.fill(i, n);
    const mid = o.from + (i + 0.5) * w;
    if (kind === 'cell') cellWindow(f, mid, rnd, high);
    else if (kind === 'block') glassBlock(kit, f, mid, w - 1.5, field, rnd, high);
    else if (kind === 'shutter') rollUp(kit, f, mid, Math.min(3, w - 1.0), field, o.stone);
  }
}

/** A lantern on a pier: iron, a lit pane, and its light on the wall and the walk. */
function lantern(kit: Kit, f: Front, u: number, y: number, o: number): void {
  f.box(IRON, u - 0.1, u + 0.1, y - 0.36, y - 0.3, o, o + 0.2, true);
  f.box(IRON, u - 0.12, u + 0.12, y + 0.3, y + 0.38, o, o + 0.24, true);
  const at = f.at(u, y, o + 0.1);
  kit.light(hdr('#ffc98a', 2.4), at[0], at[1], at[2], 0.14, 0.58, 0.14);
  const l = f.at(u, y, o + 0.5);
  kit.lamp({ x: l[0], y: l[1], z: l[2], color: '#ffc080', k: 9, reach: 8, shine: 0.45 });
}

/** A pane brighter toward its head, as a lamp in the ceiling behind it lights it. */
function pane(f: Front, l: Look, u0: number, u1: number, y0: number, y1: number, o: number, foot: Rgb, head: Rgb): void {
  f.skin.quad(l, f.at(u0, y0, o), f.at(u1, y0, o), f.at(u1, y1, o), f.at(u0, y1, o), undefined, [foot, foot, head, head]);
}

/** A barred window in a stone surround, its room lit cold or dark. */
function cellWindow(f: Front, u: number, rnd: () => number, high: boolean): void {
  const [w, y0, y1] = [0.72, 1.5, 3.2];
  // (a dark pane lit from outside only; a lit one pale, as if the blind behind it caught the lamp)
  const on = rnd() < 0.6 ? 0.45 + rnd() * 0.6 : 0;
  pane(f, { of: 'plain', tint: on ? '#77858f' : '#171c21', rough: 0.12 }, u - w, u + w, y0, y1, 0.13, [0.3 * on, 0.38 * on, 0.42 * on], [0.95 * on, 1.1 * on, 1.15 * on]);
  // the surround stands out from the wall, so the glass lies back in it
  f.box(STONE, u - w - 0.2, u - w, y0, y1, 0.1, 0.27);
  f.box(STONE, u + w, u + w + 0.2, y0, y1, 0.1, 0.27);
  f.box(STONE, u - w - 0.28, u + w + 0.28, y1, y1 + 0.24, 0.1, 0.31);
  f.box(STONE, u - w - 0.3, u + w + 0.3, y0 - 0.16, y0, 0.1, 0.35);
  const n = high ? 8 : 4;
  for (let i = 1; i < n; i++) f.box(IRON, u - w + (2 * w * i) / n - 0.014, u - w + (2 * w * i) / n + 0.014, y0, y1, 0.17, 0.2, true);
  for (const y of [y0 + 0.5, y1 - 0.5]) f.box(IRON, u - w, u + w, y - 0.02, y + 0.02, 0.165, 0.205, true);
}

/** A wide window of glass blocks, lit from the showroom behind it. */
function glassBlock(kit: Kit, f: Front, u: number, wide: number, top: number, rnd: () => number, high: boolean): void {
  const [y0, y1] = [1.15, top - 0.45];
  const [a, b] = [u - wide / 2, u + wide / 2];
  // lights of six blocks, no two quite as bright
  const cols = Math.max(2, Math.round(wide / 0.62));
  const rows = 4;
  for (let i = 0; i < cols; i++)
    for (let k = 0; k < rows; k++) {
      const s = (0.2 + 0.18 * rnd()) * (0.55 + (0.75 * (k + 0.5)) / rows);
      const e: Rgb = [0.62 * s, 0.82 * s, 1.1 * s];
      const [p, q] = [y0 + ((y1 - y0) * k) / rows, y0 + ((y1 - y0) * (k + 1)) / rows];
      pane(f, { of: 'plain', tint: '#5f7482', rough: 0.18 }, a + (wide * i) / cols, a + (wide * (i + 1)) / cols, p, q, 0.13, e, [e[0] * 1.25, e[1] * 1.25, e[2] * 1.25]);
    }
  // the joints between the blocks, the steel between the lights, the frame round them
  const fine = high ? 3 : 1;
  for (let i = 1; i < cols * fine; i++) {
    const t = i % fine ? 0.008 : 0.022;
    const x = a + (wide * i) / (cols * fine);
    f.box(i % fine ? { of: 'plain', tint: '#39444c' } : STEEL, x - t, x + t, y0, y1, 0.13, i % fine ? 0.138 : 0.17);
  }
  for (let k = 1; k < rows * fine; k++) {
    const t = k % fine ? 0.008 : 0.022;
    const y = y0 + ((y1 - y0) * k) / (rows * fine);
    f.box(k % fine ? { of: 'plain', tint: '#39444c' } : STEEL, a, b, y - t, y + t, 0.13, k % fine ? 0.137 : 0.168);
  }
  for (const s of [a - 0.12, b]) f.box(IRON, s, s + 0.12, y0, y1, 0.1, 0.24);
  f.box(IRON, a - 0.12, b + 0.12, y1, y1 + 0.12, 0.1, 0.26);
  f.box(STONE, a - 0.2, b + 0.2, y0 - 0.16, y0, 0.1, 0.34);
  const l = f.at(u, 2.4, 0.4);
  kit.lamp({ x: l[0], y: l[1], z: l[2], color: '#a8ccff', k: 5, reach: 7, shine: 0.3 });
}

/** A service door: a steel shutter in a frame, its box over it and a lamp over that. */
function rollUp(kit: Kit, f: Front, u: number, wide: number, top: number, stone: Look): void {
  const [a, b] = [u - wide / 2, u + wide / 2];
  const h = Math.min(3.3, top - 0.7);
  f.box({ of: 'shutter', tint: '#8f979c' }, a, b, 0.02, h, 0.1, 0.17);
  for (const s of [a - 0.14, b]) f.box(IRON, s, s + 0.14, 0, h, 0.1, 0.3);
  f.box(IRON, a - 0.14, b + 0.14, h, h + 0.34, 0.1, 0.42);
  f.box(stone, a - 0.24, b + 0.24, h + 0.34, h + 0.46, 0.1, 0.48);
  const at = f.at(u, h + 0.62, 0.3);
  f.box(IRON, u - 0.16, u + 0.16, h + 0.62, h + 0.7, 0.1, 0.5, true);
  kit.light(hdr('#ffe0b0', 2.2), at[0], at[1] - 0.02, at[2], 0.2, 0.03, 0.2);
  const l = f.at(u, h + 0.5, 0.9);
  kit.lamp({ x: l[0], y: l[1], z: l[2], color: '#ffd6a0', k: 10, reach: 8, shine: 0.4 });
}

/** A railing along a wall's top: posts, a rail, and bars between them on High. */
function railing(f: Front, u0: number, u1: number, y: number, o: number, high: boolean): void {
  f.box(IRON, u0, u1, y + 0.98, y + 1.04, o - 0.03, o + 0.03, true);
  f.box(IRON, u0, u1, y + 0.1, y + 0.13, o - 0.015, o + 0.015, true);
  const n = Math.round((u1 - u0) / 2);
  for (let i = 0; i <= n; i++) f.box(IRON, u0 + ((u1 - u0 - 0.05) * i) / n, u0 + ((u1 - u0 - 0.05) * i) / n + 0.05, y, y + 1, o - 0.025, o + 0.025, true);
  if (high) for (let u = u0 + 0.15; u < u1; u += 0.15) f.box(IRON, u - 0.008, u + 0.008, y + 0.13, y + 0.98, o - 0.008, o + 0.008, true);
}

export interface Across {
  blocks: Block[];
  /** Signs to hang: `row` counts from ACROSS_SIGNS' first. */
  signs: { row: number; x: number; y: number; z: number; h: number; ry: number }[];
}

export function dressAcross(kit: Kit, high: boolean, shop: ShopsOut): Across {
  const skin = kit.skin!;
  const pieces = kit.pieces;
  const out: Across = { blocks: [], signs: [] };
  const of = (b: { x: number; z: number; w: number; d: number }, side: 'x' | 'X' | 'z' | 'Z') => Front.of(skin, pieces, b, side);
  const box = (r: { x0: number; x1: number; z0: number; z1: number }) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, w: r.x1 - r.x0, d: r.z1 - r.z0 });

  // --- the jail: a county hall of justice in stone -----------------------------------------------------
  const J = JAIL.building;
  const j = box(J);
  const front = of(j, 'x');
  const cells = { top: JAIL_TOP, bay: 4.1, stone: STONE, joint: STONE_DARK };
  // the street's side in two runs, the portal between them round the visitors' door
  const door = { mid: 16, half: 3.7 };
  foot(kit, front, { ...cells, from: 0, to: door.mid - door.half, fill: () => 'cell', lanterns: true, turns: [true, false] }, high, 0x201);
  foot(kit, front, { ...cells, from: door.mid + door.half, to: front.wide, fill: () => 'cell', lanterns: true, turns: [false, true] }, high, 0x202);
  foot(kit, of(j, 'Z'), { ...cells, from: 0, to: j.w, fill: (i) => (i === 4 ? 'shutter' : 'cell'), lanterns: true }, high, 0x203);
  foot(kit, of(j, 'X'), { ...cells, from: 0, to: j.d, fill: (i) => (i === 1 ? 'shutter' : i > 4 ? 'plain' : 'cell'), turns: [true, true] }, high, 0x204);
  foot(kit, of(j, 'z'), { ...cells, top: JAIL_TOP + 0.6, from: 0, to: j.w, fill: () => 'plain', lanterns: true }, high, 0x205);
  portal(kit, front, door.mid, door.half);

  const pale = '#d6cab2';
  const wings = [
    house(J.x0 + 0.5, 171.75, J.z0 + 0.3, -29, JAIL_TOP, 3, 'stone', pale, 0.231, 0.34),
    house(J.x0 + 0.5, 171.75, -21, J.z1 - 0.3, JAIL_TOP, 3, 'stone', pale, 0.352, 0.34),
  ];
  const main = house(171.75, J.x1 - 0.4, -29.8, J.z1 - 0.3, JAIL_TOP, 4, 'stone', '#c8bca4', 0.473, 0.34);
  const middle = house(J.x0 - 0.05, 174.5, -29, -21, JAIL_TOP, 5, 'stone', '#ded3bc', 0.594, 0.4);
  const over = { plain: true, foot: JAIL_TOP };
  for (const w of wings) dressFront(of(w, 'x'), w, high, high ? 3 : 2, over);
  dressFront(of(wings[1]!, 'Z'), wings[1]!, high, high ? 3 : 1, over);
  dressFront(of(main, 'Z'), main, high, high ? 4 : 2, over);
  dressFront(of(main, 'X'), main, high, high ? 2 : 0, over);
  dressFront(of(middle, 'x'), middle, high, high ? 5 : 2, { ...over, pipe: false });
  dressRoof(pieces, main);
  out.blocks.push(...wings, main, middle);
  // giant piers up the middle, the name between them, a stepped crown with the clock
  const mf = of(middle, 'x');
  for (const u of [-0.04, mf.wide - 0.76]) pier(mf, u, u + 0.8, JAIL_TOP + 0.05, middle.y1 - 0.8, 0.34);
  mf.box(STONE_DARK, 1.0, mf.wide - 1.0, middle.y1 - 2.1, middle.y1 - 0.95, 0, 0.1);
  const name = mf.at(mf.wide / 2, middle.y1 - 1.52, 0.115);
  out.signs.push({ row: 0, x: name[0], y: name[1], z: name[2], h: 0.86, ry: mf.ry });
  const crown = (inset: number, y0: number, y1: number) => {
    const [x0, x1, z0, z1] = [middle.x - middle.w / 2 + inset, middle.x + middle.w / 2 - inset, middle.z - middle.d / 2 + inset, middle.z + middle.d / 2 - inset];
    skin.box(STONE, x0, x1, y0, y1 - 0.3, z0, z1, 'Y');
    skin.box(STONE, x0 - 0.18, x1 + 0.18, y1 - 0.3, y1, z0 - 0.18, z1 + 0.18);
    for (const z of [z0, z1 - 0.7]) skin.box(STONE, x0 - 0.12, x0, y0, y1 - 0.3, z, z + 0.7, 'X');
    return x0;
  };
  const cx = crown(0.7, middle.y1 + 0.3, middle.y1 + 4.1);
  crown(1.9, middle.y1 + 4.1, middle.y1 + 5.3);
  clock(kit, cx - 0.02, middle.y1 + 2.05, middle.z, 1.35, high);
  skin.box(STEEL, middle.x - 0.05, middle.x + 0.05, middle.y1 + 5.3, middle.y1 + 11, middle.z - 0.05, middle.z + 0.05);
  // tubs of green along the plaza's side
  for (const x of [171.2, 179.4, 191.8]) tub(kit, x, J.z1 + 1.0);

  // --- the garage: the showroom keeps its glass; two houses stand over it, back behind a terrace --------
  const G = GARAGE;
  const g = box({ x0: G.x0 - 0.15, x1: G.x1 + 0.3, z0: G.z0 - 0.3, z1: G.z1 + 0.3 });
  const cream: Look = { of: 'pale-brick', tint: '#8d8478' };
  const bays = { top: GARAGE_TOP, bay: 4.1, stone: cream, joint: { of: 'pale-brick', tint: '#4c4740' } as Look };
  foot(kit, of(g, 'z'), { ...bays, from: 0, to: g.w, fill: () => 'block', lanterns: true }, high, 0x301);
  foot(kit, of(g, 'Z'), { ...bays, from: 0, to: g.w, fill: (i) => (i % 3 === 1 ? 'shutter' : 'block') }, high, 0x302);
  foot(kit, of(g, 'X'), { ...bays, from: 0, to: g.d, fill: (i) => (i % 4 === 2 ? 'shutter' : 'block'), lanterns: true, turns: [true, true] }, high, 0x303);
  const hotel = house(G.x0 + 1.9, G.x1 - 0.5, G.z0 + 0.3, G.z0 + 17.8, GARAGE_TOP, 5, 'brick', '#b98f7c', 0.137, 0.5);
  const flats = house(G.x0 + 3.1, G.x1 - 0.5, G.z0 + 17.8, G.z1 - 0.4, GARAGE_TOP, 3, 'loft', '#a8907c', 0.708, 0.42);
  for (const b of [hotel, flats]) {
    dressFront(of(b, 'x'), b, high, high ? 5 : 2, { foot: GARAGE_TOP });
    dressFront(of(b, 'X'), b, high, high ? 2 : 0, { foot: GARAGE_TOP });
    dressRoof(pieces, b);
  }
  dressFront(of(hotel, 'z'), hotel, high, high ? 5 : 1, { foot: GARAGE_TOP });
  out.blocks.push(hotel, flats);
  // the terrace over the glass: its rail and a hedge in boxes
  const gf = of(g, 'x');
  railing(gf, 0.1, gf.wide - 0.1, GARAGE_TOP, -0.25, high);
  for (let u = 1.2; u < gf.wide - 1; u += high ? 1.02 : 2.04) gf.put('hedge', u, GARAGE_TOP + 0.18, -0.75, { s: [high ? 1.02 : 2, 0.7, 0.8] });
  gf.box({ of: 'plain', tint: '#2a2622' }, 0.6, gf.wide - 0.6, GARAGE_TOP, GARAGE_TOP + 0.34, -1.1, -0.45, true);
  blade(kit, { x: G.x0 + 1.9, z: G.z0 + 0.3 }, GARAGE_TOP + 5.2, 9.4);

  // --- a house over each store -------------------------------------------------------------------------
  for (const [s, style, floors, tint, seed] of [
    [STORES.guns, 'brick', 4, '#c4a08e', 0.813],
    [STORES.homes, 'pale', 5, '#cfc4b0', 0.266],
  ] as const) {
    const R = s.room;
    const b = house(R.x0 + 0.5, R.x1 + 0.1, R.z0 - 0.1, R.z1 + 0.1, s.height + 0.6, floors, style, tint, seed, 0.44);
    dressFront(of(b, 'x'), b, high, high ? floors : 2, { foot: b.y0 });
    for (const side of ['X', 'z', 'Z'] as const) dressFront(of(b, side), b, high, high ? 2 : 0, { plain: true, foot: b.y0 });
    dressRoof(pieces, b);
    out.blocks.push(b);
  }

  // --- the plaza's end: two shops with homes over them, facing the casino's doors ------------------------
  const E = PLAZA_END;
  const end: Block = { ...box(E), y0: SHOP_H, y1: E.y1, style: 'stucco', tint: new THREE.Color('#d6a878'), seed: 0.419, lit: 0.55 };
  const wall: Look = { of: 'plaster', tint: '#c9a07a' };
  for (const [side, floors, seed] of [['x', 4, 0x411], ['X', 2, 0x412]] as const) {
    const f = of(end, side);
    dressFront(f, end, high, high ? floors : 1);
    shops(f, seed, wall, high, shop, 0);
  }
  dressRoof(pieces, end);
  // the walls between the shops' backs, and the ground floor's two sides (clear of the shops' own piers)
  const deep = 3.25;
  out.blocks.push(end, { ...end, x: (E.x0 + E.x1) / 2, w: E.x1 - E.x0 - 2 * deep, d: end.d - 0.4, y0: 0, y1: SHOP_H, style: 'blank', tint: new THREE.Color('#5a544c'), lit: 0, open: true });
  for (const s of [-1, 1] as const) {
    const at = (a: number, b: number): [number, number] => (s < 0 ? [E.z0 - b, E.z0 - a] : [E.z1 + a, E.z1 + b]);
    skin.box(wall, E.x0 + 0.33, E.x1 - 0.33, 0, SHOP_H, ...at(-0.3, -0.004));
    skin.box(GRANITE, E.x0 + 0.33, E.x1 - 0.33, 0, 0.67, ...at(-0.004, 0.08));
    const f = of(end, s < 0 ? 'z' : 'Z');
    lantern(kit, f, f.wide * 0.3, 2.8, 0);
    lantern(kit, f, f.wide * 0.7, 2.8, 0);
  }
  skin.box({ of: 'plaster', tint: '#5a544c' }, E.x0 + 0.08, E.x1 - 0.08, SHOP_H - 0.06, SHOP_H, E.z0 + 0.08, E.z1 - 0.08, 'Y');
  kit.solid(E.x0, E.x1, E.z0, E.z1, E.y1);
  return out;
}

/** A pier with a plain face, as tall as you like. */
function pier(f: Front, u0: number, u1: number, y0: number, y1: number, deep: number): void {
  f.box(STONE, u0, u1, y0, y1, 0, deep);
  f.box(STONE, u0 - 0.06, u1 + 0.06, y1 - 0.5, y1, 0, deep + 0.08);
  f.box(BRONZE, (u0 + u1) / 2 - 0.06, (u0 + u1) / 2 + 0.06, y0 + 0.4, y1 - 0.9, deep, deep + 0.03);
}

/** Round the visitors' door: two pillars, a panel for the name, a bronze canopy with its lights. */
function portal(kit: Kit, f: Front, mid: number, half: number): void {
  const [a, b] = [mid - half, mid + half];
  const d = 1.12;
  const top = JAIL_TOP + 0.02;
  // the wall either side of the door and over it
  for (const [u0, u1, y0, y1] of [[a, mid - d, 0.62, 2.76], [mid + d, b, 0.62, 2.76], [a, b, 2.76, top]] as const) f.box(STONE, u0, u1, y0, y1, -0.04, 0.12);
  for (const [u0, u1] of [[a, mid - d], [mid + d, b]] as const) f.box(GRANITE, u0, u1, 0, 0.62, -0.04, 0.18);
  for (const u of [a, b - 0.9]) {
    f.box(STONE, u, u + 0.9, 0.66, top - 0.3, 0.1, 0.52);
    f.box(GRANITE, u - 0.05, u + 0.95, 0, 0.66, 0.1, 0.6);
    f.box(STONE, u - 0.06, u + 0.96, top - 0.3, top, 0.1, 0.6);
    lantern(kit, f, u + 0.45, 2.5, 0.52);
  }
  f.box(STONE, a - 0.02, b + 0.02, top, top + 0.24, -0.45, 0.7);
  // the panel jail.ts's name hangs on
  f.box(BRONZE, mid - 2.72, mid + 2.72, 2.9, 3.82, 0.12, 0.17);
  // the canopy, its lamps under it, a jamb each side of the door
  f.box(BRONZE, mid - 1.7, mid + 1.7, 2.72, 2.86, 0.12, 1.5);
  f.box(IRON, mid - 1.62, mid + 1.62, 2.7, 2.72, 0.14, 1.42);
  for (const s of [-1, 1]) f.box(BRONZE, mid + s * d - 0.07, mid + s * d + 0.07, 0, 2.72, 0.06, 0.2);
  for (const u of [mid - 0.9, mid, mid + 0.9]) {
    const p = f.at(u, 2.69, 0.8);
    kit.light(hdr('#ffe2b8', 2.6), p[0], p[1], p[2], 0.18, 0.02, 0.18);
  }
  const l = f.at(mid, 2.6, 0.9);
  kit.lamp({ x: l[0], y: l[1], z: l[2], color: '#ffd9a8', k: 16, reach: 9, shine: 0.6 });
}

/** The clock over the jail's door, lit from behind, at ten to two like every clock in a shop. */
function clock(kit: Kit, x: number, y: number, z: number, r: number, high: boolean): void {
  const seg = high ? 40 : 20;
  const disc = (rad: number, deep: number) => new THREE.CylinderGeometry(rad, rad, deep, seg).rotateZ(Math.PI / 2);
  kit.skin!.add(disc(r + 0.16, 0.2), BRONZE, new THREE.Matrix4().makeTranslation(x - 0.02, y, z));
  kit.glow.add(disc(r, 0.02), hdr('#ffe9c4', 1.25), { x: x - 0.13, y, z });
  const dark = { of: 'plain', tint: '#14110d', rough: 0.6 } as const;
  /** A bar from the middle out, `a` round from twelve as you face it. */
  const bar = (a: number, from: number, to: number, wide: number, out: number) => {
    const m = new THREE.Matrix4().makeRotationX(a).setPosition(x - out, y, z);
    kit.skin!.add(new THREE.BoxGeometry(0.02, to - from, wide).translate(0, (from + to) / 2, 0), dark, m);
  };
  for (let i = 0; i < 12; i++) bar((i / 12) * Math.PI * 2, r * (i % 3 ? 0.84 : 0.74), r * 0.94, i % 3 ? 0.05 : 0.09, 0.15);
  bar((-(1 + 50 / 60) / 12) * Math.PI * 2, -0.12, r * 0.5, 0.1, 0.165);
  bar((-50 / 60) * Math.PI * 2, -0.16, r * 0.8, 0.065, 0.18);
}

/** The hotel's sign on its corner, turned to the plaza: letters down a lit blade. */
function blade(kit: Kit, corner: { x: number; z: number }, y0: number, tall: number): void {
  const skin = kit.skin!;
  const turn = (-3 * Math.PI) / 4;
  const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
  const wide = 1.5;
  const off = 0.75;
  const [x, z] = [corner.x + dx * off, corner.z + dz * off];
  const place = (o: number, y: number) => new THREE.Matrix4().makeRotationY(turn).setPosition(x + dx * o, y, z + dz * o);
  const body: Look = { of: 'plain', tint: '#1b1416', rough: 0.35, metal: 0.3 };
  skin.add(new THREE.BoxGeometry(wide, tall, 0.34), body, place(0, y0 + tall / 2));
  skin.add(new THREE.BoxGeometry(wide + 0.18, 0.14, 0.46), BRONZE, place(0, y0 + tall + 0.07));
  skin.add(new THREE.BoxGeometry(wide + 0.18, 0.14, 0.46), BRONZE, place(0, y0 - 0.07));
  for (const y of [y0 + 1.2, y0 + tall - 1.2]) skin.add(new THREE.BoxGeometry(0.1, 0.1, 1.1), IRON, place(-0.6, y));
  // on both its faces a tube of neon round the edge and the letters in tubes of their own, each a few
  // straight strokes (from, to: across and up, -1 to 1)
  const LETTERS: readonly (readonly [number, number, number, number])[][] = [
    [[-1, -1, -1, 1], [1, -1, 1, 1], [-1, 0, 1, 0]],
    [[-1, -1, -1, 1], [1, -1, 1, 1], [-1, 1, 1, 1], [-1, -1, 1, -1]],
    [[0, -1, 0, 1], [-1, 1, 1, 1]],
    [[-1, -1, -1, 1], [-1, 1, 1, 1], [-1, 0, 0.7, 0], [-1, -1, 1, -1]],
    [[-1, -1, -1, 1], [-1, -1, 1, -1]],
  ];
  const red = hdr('#ff4a30', 2.2);
  const white = hdr('#ffd2b8', 2.6);
  const pitch = (tall - 0.7) / LETTERS.length;
  for (const face of [turn, turn + Math.PI]) {
    const [nx, nz] = [Math.sin(face), Math.cos(face)];
    // (seen from the front, a letter's right is the face's own +x)
    const [tx, tz] = [Math.cos(face), -Math.sin(face)];
    const tube = (c: THREE.Color, s: number, y: number, o: number, w: number, h: number) => kit.light(c, x + nx * o + tx * s, y, z + nz * o + tz * s, w, h, 0.04, face);
    for (const s of [-1, 1]) tube(red, s * (wide / 2 - 0.09), y0 + tall / 2, 0.19, 0.04, tall - 0.18);
    for (const y of [y0 + 0.09, y0 + tall - 0.09]) tube(red, 0, y, 0.19, wide - 0.24, 0.04);
    LETTERS.forEach((strokes, i) => {
      const mid = y0 + tall - 0.35 - (i + 0.5) * pitch;
      const [hw, hh] = [0.42, pitch * 0.36];
      for (const [xa, ya, xb, yb] of strokes) tube(white, ((xa + xb) / 2) * hw, mid + ((ya + yb) / 2) * hh, 0.21, Math.abs(xb - xa) * hw + 0.09, Math.abs(yb - ya) * hh + 0.09);
    });
  }
  kit.lamp({ x: x + dx * 1.2, y: y0 + 1, z: z + dz * 1.2, color: '#ff6a48', k: 26, reach: 15, shine: 0.8 });
}

/** A stone tub with a clipped shrub in it, on the pavement. */
function tub(kit: Kit, x: number, z: number): void {
  kit.pieces.put('pot', { x, z, s: [0.95, 0.7, 0.95], tint: '#b8ad9c' });
  kit.pieces.put('hedge', { x, y: 0.58, z, ry: x, s: [0.86, 1.05, 1.1] });
  kit.post(x, z, 0.48, 1.2);
  kit.shadeRound(x, z, 0.46, 0.7);
}
