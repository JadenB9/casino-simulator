// What stands out from a wall by the street, built for real: stone sills and lintels round the
// windows facade.ts draws, a cornice and its brackets, a band over the shops, balconies, air
// conditioners, a fire escape, downpipes. Everything is placed on one wall of one building by how
// far along it, how high and how far out from it.

import * as THREE from 'three';
import { rng } from '../sky.ts';
import { gridOf, MARGIN, type Block, type Grid } from './facade.ts';
import type { Pieces, Put } from './pack.ts';
import type { Look, Skin } from './skin.ts';
import type { Side } from './blocks.ts';

const FRAMES: Record<Side, { t: [number, number]; n: [number, number]; ry: number; back: string }> = {
  Z: { t: [1, 0], n: [0, 1], ry: 0, back: 'z' },
  z: { t: [-1, 0], n: [0, -1], ry: Math.PI, back: 'Z' },
  X: { t: [0, -1], n: [1, 0], ry: Math.PI / 2, back: 'x' },
  x: { t: [0, 1], n: [-1, 0], ry: -Math.PI / 2, back: 'X' },
};

/** A wall seen from outside: `u` metres along it from its left end, `y` up it, `o` out from it. */
export class Front {
  readonly t: [number, number];
  readonly n: [number, number];
  /** How a piece whose front is +z is turned to face out from it. */
  readonly ry: number;
  private readonly back: string;

  constructor(
    readonly skin: Skin,
    readonly pieces: Pieces,
    readonly x: number,
    readonly z: number,
    readonly side: Side,
    readonly wide: number,
  ) {
    const f = FRAMES[side];
    this.t = f.t;
    this.n = f.n;
    this.ry = f.ry;
    this.back = f.back;
  }

  /** The wall of a building that faces `side`. */
  static of(skin: Skin, pieces: Pieces, b: { x: number; z: number; w: number; d: number }, side: Side): Front {
    const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
    const [x, z, wide] = side === 'Z' ? [x0, z1, b.w] : side === 'z' ? [x1, z0, b.w] : side === 'X' ? [x1, z1, b.d] : [x0, z0, b.d];
    return new Front(skin, pieces, x, z, side, wide);
  }

  at(u: number, y: number, o: number): [number, number, number] {
    return [this.x + this.t[0] * u + this.n[0] * o, y, this.z + this.t[1] * u + this.n[1] * o];
  }

  /** A box on the wall; its back is left out unless `whole`. */
  box(l: Look, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, whole = false): void {
    const a = this.at(u0, y0, o0);
    const b = this.at(u1, y1, o1);
    this.skin.box(l, Math.min(a[0], b[0]), Math.max(a[0], b[0]), y0, y1, Math.min(a[2], b[2]), Math.max(a[2], b[2]), whole ? '' : this.back);
  }

  /** A face by its corners (u, y, out), counter-clockwise from its front. */
  quad(l: Look, ...p: [number, number, number][]): void {
    const [a, b, c, d] = p.map((v) => this.at(...v));
    this.skin.quad(l, a!, b!, c!, d!);
  }

  put(name: string, u: number, y: number, o: number, more: Omit<Put, 'x' | 'y' | 'z'> = {}): void {
    const [x, , z] = this.at(u, y, o);
    this.pieces.put(name, { ...more, x, y, z, ry: this.ry + (more.ry ?? 0) });
  }
}

const STONE: Look = { of: 'plaster', tint: '#8f877a' };
const IRON: Look = { of: 'plain', tint: '#17191c', rough: 0.55, metal: 0.4 };

/**
 * Dress a building's street wall: `high` with a sill and a lintel to every window for `floors`
 * storeys up, less on Low. `plain`: nobody lives there, so no balconies, fire escapes or air
 * conditioners. `foot`: how low its band, its pipe and its drop ladder may come (a house that stands
 * on another's roof must not reach down into the rooms below).
 */
export function dressFront(f: Front, b: Block, high: boolean, floors: number, { plain = false, foot = 0.2, pipe = true }: { plain?: boolean; foot?: number; pipe?: boolean } = {}): void {
  const rnd = rng(Math.floor(b.seed * 1e6) ^ 0x3a7);
  const g: Grid = gridOf(b.style, f.wide, b.y1 - b.y0);
  const trim: Look = b.style === 'stucco' ? { of: 'plaster', tint: b.tint.clone().multiplyScalar(0.95).lerp(new THREE.Color('#d8d0c0'), 0.5) } : b.style === 'stone' ? { of: 'plaster', tint: '#a89c88' } : STONE;
  const dark: Look = { of: 'plaster', tint: '#4c4843' };
  const n = Math.min(floors, g.floors);
  const mid = (i: number) => MARGIN + (i + 0.5) * g.bay;
  const winY = (k: number) => b.y0 + (k + 0.5) * g.floor + g.floor * 0.02;
  const punched = b.style !== 'glass' && b.style !== 'ribbon';

  // the band between the shops and the storeys over them
  // (a few millimetres higher along x than along z: two rows meet in a corner)
  const up = f.t[0] ? 0.008 : 0;
  if (foot < b.y0 - 0.42) f.box(trim, 0.012, f.wide - 0.012, b.y0 - 0.42 + up, b.y0 - 0.1 + up, 0, 0.26);
  f.box(trim, 0.012, f.wide - 0.012, Math.max(foot, b.y0 - 0.1) + up, b.y0 + 0.04 + up, 0, 0.42);
  // the cornice: a frieze, brackets and the shelf over them
  const top = b.y1;
  if (b.style !== 'glass') {
    const deep = b.style === 'ribbon' ? 0.16 : 0.55 + rnd() * 0.25;
    f.box(trim, -0.05, f.wide + 0.05, top - 0.75, top - 0.3, 0, 0.12);
    f.box(trim, -0.12, f.wide + 0.12, top - 0.3, top - 0.12, 0, deep * 0.75);
    f.box(trim, -0.16, f.wide + 0.16, top - 0.12, top + 0.32, -0.3, deep, true);
    if (high && deep > 0.4 && b.y1 < 46) for (let u = 0.35; u < f.wide; u += 0.9) f.box(trim, u - 0.09, u + 0.09, top - 0.72, top - 0.3, 0.1, deep * 0.6);
  } else f.box({ of: 'plain', tint: '#5c6066', rough: 0.4, metal: 0.7 }, 0, f.wide, top - 0.2, top + 0.9, -0.2, 0.1, true);
  // the party walls' ends: a pilaster at each side of a stone front
  if (b.style === 'stone' || b.style === 'pale') for (const u of [0, f.wide - 0.42]) f.box(trim, u, u + 0.42, b.y0, top - 0.75, 0, 0.09);
  if (b.style === 'glass') {
    // fins standing out between the panes, the full height
    if (high) for (let i = 0; i <= g.bays; i++) f.box({ of: 'plain', tint: '#6a6e74', rough: 0.35, metal: 0.8 }, MARGIN + i * g.bay - 0.025, MARGIN + i * g.bay + 0.025, b.y0 + 0.1, Math.min(top - 0.2, b.y0 + 24), 0, 0.14);
    return;
  }
  if (b.style === 'ribbon') {
    for (let k = 0; k < n; k++) f.box({ of: 'concrete', tint: b.tint }, 0, f.wide, winY(k) - g.h / 2 - 0.14, winY(k) - g.h / 2, 0, 0.22);
    return;
  }

  // which bays carry a fire escape, and which a stack of balconies
  const escape = !plain && (b.style === 'brick' || b.style === 'pale' || b.style === 'loft') && g.bays >= 4 && rnd() < (high ? 0.72 : 0.4) ? 1 + Math.floor(rnd() * (g.bays - 3)) : -1;
  const balconies = !plain && escape < 0 && rnd() < 0.75 ? (b.style === 'stucco' ? 2 : 3) : 0;
  const juliet = rnd() < 0.4;
  for (let k = 0; k < g.floors; k++) {
    const y = winY(k);
    for (let i = 0; i < g.bays; i++) {
      const u = mid(i);
      if (punched && k < n && high) {
        f.box(trim, u - g.w / 2 - 0.1, u + g.w / 2 + 0.1, y - g.h / 2 - 0.13, y - g.h / 2 - 0.005, 0, 0.13);
        if (b.style !== 'stucco') f.box(trim, u - g.w / 2 - 0.13, u + g.w / 2 + 0.13, y + g.h / 2 + 0.01, y + g.h / 2 + 0.22, 0, 0.06);
        if (b.style === 'stone' && k % 2 === 0) f.box(trim, u - g.w / 2 - 0.2, u + g.w / 2 + 0.2, y + g.h / 2 + 0.22, y + g.h / 2 + 0.3, 0, 0.2);
      } else if (punched && k < n && k < 2) f.box(trim, u - g.w / 2 - 0.1, u + g.w / 2 + 0.1, y - g.h / 2 - 0.13, y - g.h / 2, 0, 0.12);
      const onEscape = escape >= 0 && (i === escape || i === escape + 1);
      if (balconies && k < 7 && (i % balconies === 1 || (juliet && k === 1))) balcony(f, u, y - g.h / 2 - 0.02, g.w + 0.7, juliet ? 0.35 : 1.0, high, trim);
      else if (!plain && !onEscape && k < 6 && rnd() < (b.style === 'stucco' ? 0.16 : 0.1)) {
        // an air conditioner on its bracket under the sill
        f.put('aircon', u + (rnd() - 0.5) * 0.3, y - g.h / 2 - 0.86, 0.3);
        if (high) for (const s of [-0.28, 0.28]) f.box(IRON, u + s - 0.02, u + s + 0.02, y - g.h / 2 - 0.9, y - g.h / 2 - 0.86, 0, 0.48);
      }
    }
  }
  if (escape >= 0) {
    const u = MARGIN + (escape + 1) * g.bay;
    const last = Math.min(g.floors, 7);
    for (let k = 0; k < last; k++) f.put(k === last - 1 ? 'escape-b' : 'escape-a', u, winY(k) - g.h / 2 - 0.1, 0.02, { s: [1, k === last - 1 ? 1 : g.floor / 3.9, 1] });
    // the drop ladder, hung up
    const hung = Math.max(foot + 0.25, b.y0 - 1.6);
    f.box(IRON, u + 1.5, u + 1.54, hung, winY(0) - g.h / 2, 1.2, 1.24, true);
    f.box(IRON, u + 1.92, u + 1.96, hung, winY(0) - g.h / 2, 1.2, 1.24, true);
    if (high) for (let y = hung + 0.1; y < winY(0) - g.h / 2; y += 0.32) f.box(IRON, u + 1.5, u + 1.96, y, y + 0.03, 1.205, 1.235, true);
  }
  // a downpipe at one side, a hopper at its head
  if (pipe && b.y1 < 60) {
    const u = rnd() < 0.5 ? 0.2 : f.wide - 0.3;
    f.box(dark, u, u + 0.1, foot, top - 1.2, 0, 0.12);
    f.box(dark, u - 0.06, u + 0.16, top - 1.2, top - 0.85, 0, 0.2);
  }
}

function balcony(f: Front, u: number, y: number, w: number, deep: number, high: boolean, trim: Look): void {
  const [a, b] = [u - w / 2, u + w / 2];
  f.box(trim, a, b, y - 0.16, y, 0, deep);
  const r: Look = IRON;
  f.box(r, a + 0.03, b - 0.03, y + 0.98, y + 1.03, deep - 0.08, deep - 0.03, true);
  for (const s of [a + 0.03, b - 0.07]) f.box(r, s, s + 0.04, y + 0.98, y + 1.03, 0, deep - 0.03);
  f.box(r, a + 0.03, b - 0.03, y + 0.08, y + 0.11, deep - 0.07, deep - 0.04, true);
  const step = high ? 0.13 : 0.4;
  for (let s = a + 0.04; s < b - 0.03; s += step) f.box(r, s, s + 0.016, y + 0.02, y + 0.98, deep - 0.065, deep - 0.045, true);
  if (deep > 0.5) for (let o = 0.1; o < deep - 0.1; o += step) for (const s of [a + 0.04, b - 0.056]) f.box(r, s, s + 0.016, y + 0.02, y + 0.98, o, o + 0.016, true);
}

/** On a roof by the street: a water tank, air handlers, vents, seen over the parapet from across the way. */
export function dressRoof(pieces: Pieces, b: Block): void {
  const rnd = rng(Math.floor(b.seed * 1e6) ^ 0x91c);
  const at = (fx: number, fz: number): Put => ({ x: b.x + fx * b.w, y: b.y1, z: b.z + fz * b.d });
  if (b.style !== 'glass' && rnd() < 0.62) pieces.put('tank', { ...at((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.3), ry: rnd() * 3, s: 1.1 + rnd() * 0.35 });
  if (rnd() < 0.7) pieces.put('hvac', { ...at((rnd() - 0.5) * 0.55, (rnd() - 0.5) * 0.5), ry: rnd() < 0.5 ? 0 : Math.PI / 2, s: 1.1 });
  for (let i = 0; i < 2; i++) pieces.put('vent', at((rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.8));
}
