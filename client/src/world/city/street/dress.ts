// The ground floor's buildings and everything that stands along its streets: the rows of shops with
// homes over them round the loop road and behind the valet's lots, the hotel over the lobby, the
// city past them, and the furniture of a street (trees, hydrants, meters, bins, benches, newspaper
// boxes, signals, signs). Layout is decoration only: the streets, stalls, doors and walls anyone can
// touch are streets.ts's and ground.ts's.

import * as THREE from 'three';
import type { Making } from '../../../render/slices.ts';
import { hdr } from '../../materials.ts';
import type { Kit } from '../kit.ts';
import { LOOP } from '../loop.ts';
import { GROUND } from '../plan.ts';
import { rng } from '../sky.ts';
import { dressAcross, type Across } from './across.ts';
import { cityFar, row, type Row } from './blocks.ts';
import type { Block } from './facade.ts';
import { dressFront, dressRoof, Front } from './front.ts';
import { shops, SHOP_H, type ShopsOut } from './shops.ts';
import type { Look } from './skin.ts';

const G = GROUND;
const OUTER = G.walkWest.x1 - G.walkWest.x0;
/** From the loop road's middle to the fronts of the buildings outside it. */
export const FRONT = LOOP.half + OUTER + 1.2;
/** How deep a shop is, and the wall at its back. */
const CORNER = 3.35;
const X1 = LOOP.x1 + FRONT;
const Z1 = LOOP.z1 + FRONT;

export interface Dressed {
  blocks: Block[];
  shops: ShopsOut;
  /** The signs on the block across the street (across.ts). */
  signs: Across['signs'];
  /** Tops for the aircraft lights. */
  tops: THREE.Vector3[];
}

export function* dressStreet(kit: Kit, high: boolean): Making<Dressed> {
  const skin = kit.skin!;
  const pieces = kit.pieces;
  const out: ShopsOut = { glow: kit.glow, lamps: kit.lights, regions: [], signs: [], glass: [] };
  const blocks: Block[] = [];

  // --- the rows ---------------------------------------------------------------------------------------
  const homes = ['brick', 'pale', 'stone', 'stucco', 'loft', 'brick', 'stone'] as const;
  const rows: (Row & { shop: number; floors: number })[] = [
    // round the loop: its east side, and both ends
    { side: 'x', at: X1, from: -104, to: 104, depth: 18, low: 17, high: 46, styles: homes, seed: 0x11, step: 0, foot: SHOP_H, shop: 0.14, floors: 6 },
    { side: 'z', at: Z1, from: LOOP.x0 + LOOP.r - 2, to: X1, depth: 18, low: 15, high: 40, styles: homes, seed: 0x27, foot: SHOP_H, shop: 0.18, floors: 5 },
    { side: 'Z', at: -Z1, from: LOOP.x0 + LOOP.r - 2, to: X1, depth: 18, low: 15, high: 42, styles: homes, seed: 0x3b, foot: SHOP_H, shop: 0.18, floors: 5 },
    // behind the valet's lots
    { side: 'z', at: 62, from: 98, to: 150, depth: 18, low: 14, high: 34, styles: homes, seed: 0x4d, foot: SHOP_H, shop: 0.35, floors: 5, ends: true },
    { side: 'Z', at: -62, from: 98, to: 150, depth: 18, low: 14, high: 36, styles: homes, seed: 0x53, foot: SHOP_H, shop: 0.35, floors: 5, ends: true },
  ];
  const walls: Record<string, Look> = {
    brick: { of: 'brick', tint: '#c0a090' },
    loft: { of: 'brick', tint: '#a08878' },
    pale: { of: 'pale-brick', tint: '#c8bca4' },
    stone: { of: 'stone', tint: '#d4c8b2' },
    stucco: { of: 'plaster', tint: '#b8ac98' },
  };
  for (const r of rows) {
    const list = row(r);
    // the ends of the valet's rows turn the corner onto the street
    for (const b of list) {
      yield;
      const turned = r.ends && b.x + b.w / 2 > 149;
      const f = Front.of(skin, pieces, b, r.side);
      dressFront(f, b, high, high ? r.floors : 2);
      // (on a corner the shops of one side stop short of the other's, a plain wall between)
      const short = turned ? CORNER : 0;
      shops(turned ? Front.of(skin, pieces, { ...b, w: b.w - short, x: b.x - short / 2 }, r.side) : f, Math.floor(b.seed * 1e6), walls[b.style]!, high, out, r.shop);
      if (turned) {
        const at = (o: number): [number, number] => (r.side === 'z' ? [r.at - o, r.at + 0.12 - o] : [r.at - 0.12 + o, r.at + o]);
        skin.box(walls[b.style]!, b.x + b.w / 2 - short, b.x + b.w / 2 - 0.01, 0, SHOP_H - 0.44, ...at(0));
        skin.box({ of: 'granite', tint: '#8a847c' }, b.x + b.w / 2 - short + 0.01, b.x + b.w / 2 - 0.02, 0, 0.7, ...at(0.05));
      }
      dressRoof(pieces, b);
      if (turned) {
        const e = Front.of(skin, pieces, b, 'X');
        b.bare = b.bare?.replace('X', '');
        dressFront(e, b, high, high ? 4 : 1);
        shops(e, Math.floor(b.seed * 1e6) + 7, walls[b.style]!, high, out, 0.2);
      }
      // the wall behind the shops, down to the ground, and their flat ceiling's top
      blocks.push(b);
      const inset = 3.25;
      const [dx, dz] = r.side === 'x' ? [inset, 0] : r.side === 'z' ? [0, inset] : [0, -inset];
      blocks.push({ x: b.x + dx / 2 - (turned ? inset / 2 : 0), z: b.z + dz / 2, w: b.w - Math.abs(dx) - (turned ? inset : 0), d: b.d - Math.abs(dz), y0: 0, y1: SHOP_H, style: 'blank', tint: new THREE.Color('#5a544c'), seed: b.seed, lit: 0, open: true });
      // the slab the storeys over the shops stand on
      // (a hand's breadth in from their faces, so it shares no plane with them)
      skin.box({ of: 'plaster', tint: '#5a544c' }, b.x - b.w / 2 + 0.08, b.x + b.w / 2 - 0.08, SHOP_H - 0.06, SHOP_H, b.z - b.d / 2 + 0.08, b.z + b.d / 2 - 0.08, 'Y');
    }
  }
  yield;
  // the pockets behind the street's two bends
  for (const s of [1, -1] as const) {
    const b = row({ side: s > 0 ? 'z' : 'Z', at: s * 80.4, from: 150, to: LOOP.x0 + LOOP.r - 2, depth: 20, low: 22, high: 30, styles: [s > 0 ? 'stone' : 'loft'], seed: 0x61 + s, foot: SHOP_H })[0]!;
    const f = Front.of(skin, pieces, b, s > 0 ? 'z' : 'Z');
    dressFront(f, b, high, high ? 5 : 2);
    shops(f, 0x71 + s, walls[b.style]!, high, out, 0);
    dressRoof(pieces, b);
    blocks.push(b, { ...b, d: b.d - 3.25, z: b.z + s * 1.62, y0: 0, y1: SHOP_H, style: 'blank', open: true });
  }
  // behind the lobby and its lots: hotels and offices, their backs to the valet
  const west: [number, number, number, number, number, Block['style']][] = [
    [89, -41, 18, 40, 52, 'pale'],
    [87, 0, 18, 42, 92, 'glass'],
    [89, 41, 18, 40, 62, 'ribbon'],
  ];
  west.forEach(([x, z, w, d, h, style], i) => blocks.push({ x, z, w, d, y0: 0, y1: h, style, tint: new THREE.Color(['#c0b49c', '#7a8490', '#a8a49c'][i]!), seed: 0.13 + i * 0.29, lit: 0.36 }));

  yield;
  // --- the hotel over the lobby -------------------------------------------------------------------------
  const B = G.building;
  const hotel: Block = { x: (B.x0 + B.x1) / 2 - 0.1, z: 0, w: B.x1 - B.x0 - 0.2, d: B.z1 - B.z0 + 0.4, y0: 12, y1: 78, style: 'stone', tint: new THREE.Color('#dccdb0'), seed: 0.417, lit: 0.55 };
  blocks.push(hotel);
  const hf = Front.of(skin, pieces, hotel, 'X');
  const stone: Look = { of: 'stone', tint: '#e8dac0' };
  const gold: Look = { of: 'plain', tint: '#a8843f', rough: 0.3, metal: 0.95 };
  // piers running up the front with a line of light down each side of the middle ones
  for (let i = 0; i <= 8; i++) {
    const u = (hf.wide * i) / 8;
    // (only the corner ones come down past the band: the casino's name is between them)
    hf.box(stone, Math.max(0, u - 0.3), Math.min(hf.wide, u + 0.3), 12, 79, 0, i % 4 === 0 ? 0.62 : 0.36);
    if (i % 8 === 0) hf.box(stone, Math.max(0.01, u - 0.3), Math.min(hf.wide - 0.01, u + 0.3), 6.86, 12, 0.21, 0.62);
    if (i % 4 === 0) hf.box(gold, Math.max(0, u - 0.08), Math.min(hf.wide, u + 0.08), 13, 78, 0.62, 0.66);
  }
  for (const y of [12, 78]) {
    hf.box(stone, -0.3, hf.wide + 0.3, y - 0.5, y, 0, 0.8);
    hf.box(gold, -0.35, hf.wide + 0.35, y, y + 0.12, 0, 0.88);
  }
  for (const u of [0.5, hf.wide - 0.5]) {
    const [x, , z] = hf.at(u, 0, 0.72);
    // (wide enough to stay a line from across the street: a thinner one would twinkle in the bloom)
    kit.light(hdr('#ffb860', 1.35), x, 45, z, 0.12, 65, 0.12);
  }
  yield;
  // --- past the rows: the rest of the city
  const near = { x0: 62, x1: X1 + 22, z0: -Z1 - 24, z1: Z1 + 24 };
  const far = cityFar({
    cx: 158,
    cz: 0,
    r0: 60,
    r1: high ? 430 : 330,
    y0: 0,
    seed: 0x3107,
    peak: 210,
    low: 24,
    keep: (x, z, w, d) => x + w / 2 > near.x0 && x - w / 2 < near.x1 && z + d / 2 > near.z0 && z - d / 2 < near.z1,
  });
  blocks.push(...far);
  yield;
  // --- the block across the street: what stands over the jail, the garage and the stores
  const across = dressAcross(kit, high, out);
  blocks.push(...across.blocks);
  yield;
  furnish(kit);
  return {
    blocks,
    shops: out,
    signs: across.signs,
    tops: far.filter((b) => b.y1 > 120 && !b.open && b.w > 4).map((b) => new THREE.Vector3(b.x, b.y1 + 1.5, b.z)),
  };
}

/** The street's furniture, on the kerb's line or against the buildings, clear of where people cross. */
function furnish(kit: Kit): void {
  const p = kit.pieces;
  const rnd = rng(0x5ea);
  const H = LOOP.half;
  /** Something on the kerb's line you walk round. */
  const kerb = (name: string, x: number, z: number, ry: number, r: number, h: number, s = 1) => {
    p.put(name, { x, z, ry, s });
    kit.post(x, z, r, h);
    kit.shadeRound(x, z, r, h);
  };
  // east side: outer sidewalk (kerb at x = LOOP.x1 + H), then both ends
  for (let z = -51; z <= 51; z += 6) if (Math.abs((((z % 18) + 18) % 18) - 0) > 1.5) kerb('meter', LOOP.x1 + H + 0.45, z, -Math.PI / 2, 0.09, 1.4);
  for (const s of [-1, 1] as const) {
    for (let x = 180; x <= 200; x += 6) kerb('meter', x + 1, s * (LOOP.z1 + H + 0.45), s > 0 ? Math.PI : 0, 0.09, 1.4);
    kerb('hydrant', 176.6, s * (LOOP.z1 + H + 0.55), s > 0 ? Math.PI : 0, 0.18, 0.8);
    kerb('litter', 196, s * (LOOP.z1 + H + 0.65), 0, 0.31, 1.15);
  }
  kerb('hydrant', LOOP.x1 + H + 0.55, -30.4, -Math.PI / 2, 0.18, 0.8);
  kerb('hydrant', LOOP.x1 + H + 0.55, 24.6, -Math.PI / 2, 0.18, 0.8);
  kerb('litter', LOOP.x1 + H + 0.65, 3.4, 0, 0.31, 1.15);
  kerb('litter', LOOP.x1 + H + 0.65, -39.4, 0, 0.31, 1.15);
  // the street: the west sidewalk's kerb, then the east one's
  const west = G.walkWest.x1 - 0.5;
  const east = G.walkEast.x0 + 0.5;
  for (const z of [-31.5, 13.8, 32.6]) kerb('litter', west - 0.12, z, 0, 0.31, 1.15);
  for (const z of [-15.5, 28]) kerb('hydrant', west, z, Math.PI / 2, 0.18, 0.8);
  kerb('hydrant', east, 41, -Math.PI / 2, 0.18, 0.8);
  kerb('mailbox', west - 0.1, 7.2, -Math.PI / 2, 0.34, 1.2);
  kerb('newsbox-a', west - 0.05, 9.2, -Math.PI / 2, 0.26, 1.1);
  kerb('newsbox-b', west - 0.05, 9.75, -Math.PI / 2, 0.26, 1.1);
  for (const z of [-19.4, -18.4, 21.2, 22.2]) kerb('hoop', west - 0.1, z, 0, 0.2, 0.85);
  // against the buildings, past where anyone can walk: boxes, planters, bicycles' hoops
  for (let z = -98; z < 98; z += 9 + rnd() * 9) against(X1 - 0.34, z, -Math.PI / 2);
  for (const s of [-1, 1] as const) for (let x = 174; x < 214; x += 9 + rnd() * 9) against(x, s * (Z1 - 0.34), s > 0 ? Math.PI : 0);
  function against(x: number, z: number, ry: number): void {
    const k = rnd();
    if (k < 0.22) p.put(rnd() < 0.5 ? 'util-a' : 'util-b', { x, z, ry });
    else if (k < 0.75) {
      p.put('pot', { x, z, s: [0.62, 0.6, 0.62], tint: ['#c8beb0', '#6a665f', '#a8765a'][Math.floor(rnd() * 3)]! });
      p.put('hedge', { x, y: 0.5, z, ry: rnd() * 3, s: [0.6, 0.95, 0.85] });
    } else p.put(rnd() < 0.5 ? 'newsbox-a' : 'newsbox-b', { x, z, ry });
  }
}
