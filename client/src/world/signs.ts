// Signs: neon script, lit box signs and overhead wayfinding. Every face is drawn once into one
// canvas atlas (Tilt Neon, Limelight and Cinzel from the site's fonts) and all faces share one
// additive material, so the whole floor's signage is one draw call.
//
// 2.0: a sign on a wall is a dark panel cut to its words, in a thin metal frame, and its letters
// keep their colour: before, they were lit straight onto the wallpaper, three times as bright, and
// read as a white smear with the pattern showing through.

import { blurred } from '../render/blur.ts';
import * as THREE from 'three';
import type { Batch } from './batch.ts';
import type { Mats } from './materials.ts';
import { WALL, ceilingAt, roomAt, type FloorPlan, type Hanging } from './layout.ts';

export type Arrow = 'left' | 'right' | 'up' | 'down';

export interface SignSpec {
  /** neon: glowing tubes on nothing; lit: bright letters on a dark face; way: wayfinding panel. */
  kind: 'neon' | 'lit' | 'way';
  text: string;
  sub?: string;
  /** Wayfinding segments, left to right. */
  segments?: { text: string; arrow: Arrow; before?: boolean }[];
  color: string;
  font: 'Tilt Neon' | 'Limelight' | 'Cinzel';
  at: [number, number, number];
  ry: number;
  w: number;
  h: number;
  /** A panel cut to its words (panelFor): the letters are drawn at their own size, in a frame. */
  panel?: true;
  /** How far its light falls on the wall round it, metres (neon panels). */
  halo?: number;
}

const FONTS = ['Tilt Neon', 'Limelight', 'Cinzel'];

/** Wait for the sign fonts (declared in theme.css) so the atlas isn't drawn in a fallback face. */
export async function loadSignFonts(): Promise<void> {
  try {
    await Promise.race([Promise.all(FONTS.map((f) => document.fonts.load(`64px "${f}"`))), new Promise((r) => setTimeout(r, 3000))]);
  } catch {
    /* fall back to whatever the browser has */
  }
}

/**
 * How wide the sign fonts' letters are, hundredths of their size (measured from the fonts: a panel
 * is cut before any canvas exists, and the plan's tests run without one).
 */
const LETTERS: Record<SignSpec['font'], Record<string, number>> = {
  'Tilt Neon': { A: 65, B: 54, C: 60, D: 66, E: 52, F: 50, G: 65, H: 69, I: 27, J: 45, K: 59, L: 50, M: 81, N: 69, O: 73, P: 56, Q: 73, R: 60, S: 52, T: 50, U: 67, V: 62, W: 89, X: 62, Y: 58, Z: 60, ' ': 22, '&': 63, '·': 26 },
  Limelight: { A: 66, B: 73, C: 70, D: 77, E: 58, F: 57, G: 79, H: 71, I: 40, J: 56, K: 71, L: 54, M: 94, N: 75, O: 82, P: 74, Q: 80, R: 73, S: 58, T: 60, U: 77, V: 62, W: 96, X: 64, Y: 64, Z: 58, ' ': 22, '&': 69, '·': 33 },
  Cinzel: { A: 72, B: 65, C: 77, D: 82, E: 61, F: 58, G: 82, H: 85, I: 37, J: 36, K: 72, L: 60, M: 95, N: 86, O: 87, P: 63, Q: 87, R: 72, S: 54, T: 65, U: 81, V: 73, W: 98, X: 71, Y: 69, Z: 66, ' ': 25, '&': 75, '·': 20 },
};
/** A panel's letters against its height, the space let in between them, and the margin at each end. */
const PANEL = { neon: { size: 0.72, spacing: 0.02, margin: 0.42 }, lit: { size: 0.62, spacing: 0.08, margin: 0.46 } } as const;

/** A panel of height `h` for some words: as wide as they are, and lower if that's wider than `max`. */
export function panelFor(kind: 'neon' | 'lit', text: string, font: SignSpec['font'], h: number, max = Infinity): { w: number; h: number } {
  const p = PANEL[kind];
  const em = [...text].reduce((n, c) => n + (LETTERS[font][c] ?? 65) / 100, 0) + (text.length - 1) * p.spacing;
  const wide = em * p.size + p.margin * 2;
  const high = Math.min(h, max / wide);
  return { w: wide * high, h: high };
}

/** How each room's name reads over its doors: a lit box in gold, or a neon of its own. */
const DOOR_SIGNS: Record<string, { kind: 'lit' | 'neon'; color: string; font: SignSpec['font'] }> = {
  lobby: { kind: 'lit', color: '#ffe0a0', font: 'Cinzel' },
  pit: { kind: 'lit', color: '#ffe0a0', font: 'Cinzel' },
  slots: { kind: 'neon', color: '#ff2f9a', font: 'Tilt Neon' },
  bar: { kind: 'neon', color: '#2fdccb', font: 'Tilt Neon' },
  lounge: { kind: 'lit', color: '#ffd09a', font: 'Cinzel' },
  poker: { kind: 'neon', color: '#ff4636', font: 'Tilt Neon' },
  salon: { kind: 'lit', color: '#f2cf7c', font: 'Cinzel' },
  online: { kind: 'neon', color: '#1fe07e', font: 'Tilt Neon' },
  yard: { kind: 'neon', color: '#ff8a2a', font: 'Tilt Neon' },
  bank: { kind: 'lit', color: '#ffe2a8', font: 'Cinzel' },
  boutique: { kind: 'lit', color: '#f6dca0', font: 'Cinzel' },
  parlour: { kind: 'neon', color: '#ff3f9f', font: 'Tilt Neon' },
  cardroom: { kind: 'lit', color: '#f2cf7c', font: 'Cinzel' },
  bingo: { kind: 'neon', color: '#ffc61a', font: 'Tilt Neon' },
};

/**
 * The floor's own signs: over every doorway, on both sides, the name of the room it leads to;
 * the hanging signs the rooms ask for (lit boxes and wayfinding with arrows); the rooms' wall
 * neons; and the casino's name over the doors, seen on the way out.
 */
export function floorSigns(plan: FloorPlan, b: Batch, m: Mats): SignSpec[] {
  const out: SignSpec[] = [];
  const lacquer = m.get('lacquer');
  const brass = m.get('brass');
  const chrome = m.get('chrome');
  const byId = new Map(plan.rooms.map((r) => [r.id, r]));
  const hang = ({ x, y, z, ry, w, h, room }: Hanging) => {
    // a sign box hung from the ceiling on two rods
    b.room = room;
    const top = ceilingAt(plan, x, z);
    b.box(lacquer, x, y, z, w + 0.16, h + 0.14, 0.14, undefined, ry);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    for (const e of [-1, 1]) {
      const dx = e * (w / 2 - 0.2) * c;
      const dz = -e * (w / 2 - 0.2) * s;
      b.add(new THREE.CylinderGeometry(0.008, 0.008, top - (y + h / 2), 6), chrome, { x: x + dx, y: (top + y + h / 2) / 2, z: z + dz });
    }
    b.box(brass, x, y + h / 2 + 0.07, z, w + 0.2, 0.02, 0.17, undefined, ry);
    b.box(brass, x, y - h / 2 - 0.07, z, w + 0.2, 0.02, 0.17, undefined, ry);
  };
  // both faces of a hanging sign, inset (dw, dh) from the box; `back` is what the second face says when it differs
  const faces = (hs: Hanging, dw: number, dh: number, face: Omit<SignSpec, 'at' | 'ry' | 'w' | 'h'>, back: Partial<SignSpec> = {}) => {
    hang(hs);
    for (const [k, ry] of [hs.ry, hs.ry + Math.PI].entries()) {
      const at: [number, number, number] = [hs.x + Math.sin(ry) * 0.075, hs.y, hs.z + Math.cos(ry) * 0.075];
      out.push({ ...face, ...(k === 1 ? back : {}), at, ry, w: hs.w - dw, h: hs.h - dh });
    }
  };
  /** A sign on a wall: a dark box standing off it in a thin frame, its letters on the front. */
  const panel = (face: Pick<SignSpec, 'kind' | 'text' | 'color' | 'font' | 'w' | 'h'>, [x, y, z]: [number, number, number], ry: number, room: string, low = false) => {
    b.room = room;
    const [nx, nz] = [Math.sin(ry), Math.cos(ry)];
    const at = (out: number, along = 0): [number, number] => [x + nx * out + nz * along, z + nz * out - nx * along];
    const { w, h } = face;
    // in front of everything on the wall there (the crown at 0.1, the rail at 0.12, a keystone or
    // an entablature's band at 0.13): in any of their planes it would flicker against them
    const [bx, bz] = at(OFF / 2);
    b.box(lacquer, bx, y, bz, w, h, OFF, undefined, ry);
    const metal = face.kind === 'neon' ? chrome : brass;
    // (a sign across a doorway's head shows its back to the next room: that has its frame too)
    for (const out of low ? [OFF - 0.012, 0.012] : [OFF - 0.012]) {
      const [fx, fz] = at(out);
      for (const e of [-1, 1]) {
        b.box(metal, fx, y + e * (h / 2 + 0.008), fz, w + 0.032, 0.016, 0.034, undefined, ry);
        const [sx, sz] = at(out, e * (w / 2 + 0.008));
        b.box(metal, sx, y, sz, 0.016, h, 0.034, undefined, ry);
      }
    }
    const [px, pz] = at(OFF + 0.003);
    out.push({ ...face, at: [px, y, pz], ry, panel: true, ...(face.kind === 'neon' ? { halo: 0.42 } : {}) });
  };
  for (const hs of plan.hanging) {
    if (hs.kind === 'way') faces(hs, 0.1, 0.06, { kind: 'way', text: '', color: '#f4e6c8', font: 'Cinzel', segments: hs.front ?? [] }, { segments: hs.back ?? hs.front ?? [] });
    else if (hs.kind === 'neon') faces(hs, 0.1, 0.04, { kind: 'neon', text: hs.text ?? '', color: hs.color ?? '#ff3fa4', font: 'Tilt Neon' });
    else faces(hs, 0.2, 0.08, { kind: 'lit', text: hs.text ?? '', color: hs.color ?? '#ffe0a0', font: 'Cinzel' });
  }

  // over every doorway, on each side, the room beyond
  for (const d of plan.doors) {
    if (d.b === 'outside') continue;
    for (const [here, there] of [
      [d.a, d.b],
      [d.b, d.a],
    ] as const) {
      const r = byId.get(here);
      const beyond = byId.get(there);
      if (!r || !beyond) continue;
      const style = DOOR_SIGNS[there] ?? DOOR_SIGNS.pit!;
      const text = there === 'lobby' && r.id === 'pit' ? 'LOBBY · EXIT' : beyond.sign;
      // which way is into this room from the wall
      const n = d.axis === 'x' ? (r.bounds.z1 === d.c ? -1 : 1) : r.bounds.x1 === d.c ? -1 : 1;
      // under whatever hangs lowest along this wall (a tray's band and its lip, a truss's lights),
      // over the doorway where there's wall for it and across the doorway's head where there isn't
      const top = wallTop(r.style) - 0.05;
      const want = Math.min(style.kind === 'neon' ? 0.56 : 0.52, top - (d.height - HEAD));
      const mid = (d.a0 + d.a1) / 2;
      // (a doorway near a corner: no wider than the wall it has on that side)
      const [lo, hi] = d.axis === 'x' ? [r.inner.x0, r.inner.x1] : [r.inner.z0, r.inner.z1];
      const corner = 2 * (Math.min(mid - lo, hi - mid) - 0.16);
      const { w, h } = panelFor(style.kind, text, style.font, want, Math.min(d.kind === 'shopfront' ? 5.2 : d.a1 - d.a0 + 1.7, 6.2, corner));
      const y = Math.min(d.height + 0.3 + h / 2, top - h / 2);
      // facing into the room: +z is ry 0, -z is PI, +x is PI/2, -x is -PI/2
      const ry = d.axis === 'x' ? (n > 0 ? 0 : Math.PI) : n > 0 ? Math.PI / 2 : -Math.PI / 2;
      const face = d.c + n * WALL / 2;
      panel({ kind: style.kind, text, color: style.color, font: style.font, w, h }, d.axis === 'x' ? [mid, y, face] : [face, y, mid], ry, here, y - h / 2 < d.height);
    }
  }

  // the rooms' wall neons (HOUSE ORIGINALS, HIGH LIMIT)
  for (const n of plan.neons) {
    // (1.3: kept under a tray's band, like the doors' signs)
    const r = byId.get(n.room);
    const { w, h } = panelFor('neon', n.text, n.font, n.h, n.w);
    const y = r ? Math.min(n.y, wallTop(r.style) - 0.05 - h / 2) : n.y;
    // (the plan puts them a hand off the wall)
    panel({ kind: 'neon', text: n.text, color: n.color, font: n.font, w, h }, [n.x - Math.sin(n.ry) * 0.05, y, n.z - Math.cos(n.ry) * 0.05], n.ry, n.room);
  }

  // the casino's name over the doors, seen on the way out (2.2.1: and over the elevator's own sign,
  // city/entrance-signs.ts)
  const lobby = byId.get('lobby');
  const top = lobby ? wallTop(lobby.style) - 0.05 : 3.4;
  const name = panelFor('neon', 'CASINO SIMULATOR', 'Tilt Neon', 0.62);
  panel({ kind: 'neon', text: 'CASINO SIMULATOR', color: '#ffb52e', font: 'Tilt Neon', ...name }, [(plan.door.x0 + plan.door.x1) / 2, Math.min(plan.door.height + 0.36 + name.h / 2, top - name.h / 2), plan.door.z - WALL / 2], Math.PI, 'lobby');
  return out;
}

/**
 * 1.3: the lowest thing along a room's walls up top (room.ts ceiling()): a tray's band sits 0.42
 * under the ceiling with its lip 0.1 under that, a truss room's lamps hang at 0.55.
 */
export function wallTop(style: { ceiling: number; kind: string; cove?: string | null }): number {
  if (style.kind === 'tray') return style.ceiling - TRAY_DROP - 0.1;
  // (a panels room's cove: a glowing strip along the walls 0.21 under the ceiling, 2 cm behind a sign)
  if (style.kind === 'panels' && style.cove) return style.ceiling - 0.24;
  // (the purlins along a yard's walls; its trusses stand well in from them)
  if (style.kind === 'truss') return style.ceiling - 0.2;
  return style.ceiling;
}

/** How far down over a doorway's head a sign may come where the wall above it is low. */
const HEAD = 0.3;
/** How far a wall sign's face stands off the wall. */
const OFF = 0.15;
/** A tray's band: its depth down from the ceiling (room.ts ceiling()). */
const TRAY_DROP = 0.42;

/**
 * 1.3, for the look script (e2e/signs-look.mjs): each sign with what's wrong with it, if anything:
 * its top up behind the lowest thing along its wall, or its face across another sign's on the same
 * wall.
 */
export function signProblems(plan: FloorPlan, specs: readonly SignSpec[]): (SignSpec & { hidden?: string; overlaps?: string[] })[] {
  return specs.map((s, i) => {
    const [x, y, z] = s.at;
    const r = roomAt(plan, x + Math.sin(s.ry) * 0.3, z + Math.cos(s.ry) * 0.3);
    const out: SignSpec & { hidden?: string; overlaps?: string[] } = { ...s };
    const I = r?.inner;
    const fromWall = I ? Math.min(Math.abs(x - I.x0), Math.abs(x - I.x1), Math.abs(z - I.z0), Math.abs(z - I.z1)) : 0;
    const limit = r ? (fromWall > 0.5 ? r.style.ceiling : wallTop(r.style)) : Infinity;
    if (r && s.kind !== 'way' && y + s.h / 2 > limit + 0.005 && !plan.hanging.some((hs) => Math.hypot(hs.x - x, hs.z - z) < 0.2)) out.hidden = `top ${(y + s.h / 2).toFixed(2)} over ${limit.toFixed(2)} in ${r.id}`;
    const ax = Math.cos(s.ry);
    const az = -Math.sin(s.ry);
    for (const [j, o] of specs.entries()) {
      if (j === i || Math.abs(Math.sin(o.ry - s.ry)) > 0.05 || Math.cos(o.ry - s.ry) < 0) continue;
      const dx = o.at[0] - x;
      const dz = o.at[2] - z;
      // the same wall: within a hand of the one plane
      if (Math.abs(dx * Math.sin(s.ry) + dz * Math.cos(s.ry)) > 0.12) continue;
      const along = dx * ax + dz * az;
      if (Math.abs(along) < (s.w + o.w) / 2 && Math.abs(o.at[1] - y) < (s.h + o.h) / 2) (out.overlaps ??= []).push(o.text || 'a sign');
    }
    return out;
  });
}

interface Placed {
  spec: SignSpec;
  x: number;
  y: number;
  pw: number;
  ph: number;
  padX: number;
  padY: number;
}

/** Clear pixels between faces in the atlas (1.3: 2 let the smaller mips bleed a neighbour's letters in). */
const GUTTER = 16;
/** The soft spot's side in the atlas. */
const SPOT = 64;

/**
 * How bright the sign faces are. Bright enough to be the first thing seen in a dim room, not so
 * bright that the camera burns their colour out to white.
 */
export function signGain(quality: 'high' | 'low'): number {
  return quality === 'high' ? 2.1 : 1.35;
}
/** Against that: neon, a lit box's letters, a printed panel, and a neon's light on the wall behind it. */
const SHARE = { neon: 1, lit: 0.85, way: 0.72, halo: 0.16 } as const;

/** Draw every sign into one atlas and add their faces to the scene as one mesh. */
export function buildSigns(specs: SignSpec[], parent: THREE.Object3D, quality: 'high' | 'low', anisotropy: number): { mesh: THREE.Mesh; texture: THREE.Texture } | null {
  if (specs.length === 0) return null;
  const ppm = quality === 'high' ? 200 : 128;
  const W = 2048;
  // shelf-pack the faces, padded for the glow
  const placed: Placed[] = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const spec of specs) {
    const glow = spec.panel ? 0 : spec.kind === 'neon' ? 0.35 : 0.12;
    const padY = Math.round(spec.h * ppm * glow);
    const padX = padY;
    const pw = Math.min(W, Math.round(spec.w * ppm) + padX * 2);
    const ph = Math.round(spec.h * ppm) + padY * 2;
    if (x + pw > W) {
      x = 0;
      y += shelf + GUTTER;
      shelf = 0;
    }
    placed.push({ spec, x, y, pw, ph, padX, padY });
    x += pw + GUTTER;
    shelf = Math.max(shelf, ph);
  }
  // and one soft spot of light, for what the neons throw on their walls
  if (x + SPOT > W) {
    x = 0;
    y += shelf + GUTTER;
    shelf = 0;
  }
  const spot = { x, y };
  shelf = Math.max(shelf, SPOT);
  const H = THREE.MathUtils.ceilPowerOfTwo(y + shelf);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  // (1.3: drawn on the CPU: a GPU canvas this tall drew each lit box's words a second time above it)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  for (const p of placed) drawFace(ctx, p);
  const fade = ctx.createRadialGradient(spot.x + SPOT / 2, spot.y + SPOT / 2, 0, spot.x + SPOT / 2, spot.y + SPOT / 2, SPOT / 2);
  for (let i = 0; i <= 8; i++) fade.addColorStop(i / 8, `rgba(255, 255, 255, ${(1 - i / 8) ** 2})`);
  ctx.fillStyle = fade;
  ctx.fillRect(spot.x, spot.y, SPOT, SPOT);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  const geos: THREE.BufferGeometry[] = [];
  /** A piece of the atlas on a wall, `back` metres behind the sign's face, coloured. */
  const quad = (s: SignSpec, w: number, h: number, back: number, px: { x: number; y: number; w: number; h: number }, color: THREE.Color) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (px.x + uv.getX(i) * px.w) / W, 1 - (px.y + (1 - uv.getY(i)) * px.h) / H);
    const at = new THREE.Vector3(s.at[0] - Math.sin(s.ry) * back, s.at[1], s.at[2] - Math.cos(s.ry) * back);
    g.applyMatrix4(new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.ry), new THREE.Vector3(1, 1, 1)));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: uv.count }, () => color.toArray()).flat(), 3));
    geos.push(g);
  };
  for (const p of placed) {
    const s = p.spec;
    if (s.halo) quad(s, s.w + s.halo * 2.4, s.h + s.halo * 2.4, OFF - 0.02, { ...spot, w: SPOT, h: SPOT }, new THREE.Color(s.color).multiplyScalar(SHARE.halo));
    quad(s, p.pw / ppm, p.ph / ppm, 0, { x: p.x, y: p.y, w: p.pw, h: p.ph }, new THREE.Color().setScalar(SHARE[s.kind]));
  }
  const merged = mergeAll(geos);
  const mat = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(1, 1, 1).multiplyScalar(signGain(quality)) });
  mat.name = 'signs';
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = 'signs';
  mesh.renderOrder = 2;
  parent.add(mesh);
  return { mesh, texture };
}

function mergeAll(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const g of geos) {
    const p = g.getAttribute('position');
    const t = g.getAttribute('uv');
    const c = g.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      uv.push(t.getX(i), t.getY(i));
      col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
    for (const i of g.index!.array) idx.push(i + base);
    base += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

function drawFace(ctx: CanvasRenderingContext2D, p: Placed): void {
  const s = p.spec;
  const w = p.pw - p.padX * 2;
  const h = p.ph - p.padY * 2;
  ctx.save();
  ctx.translate(p.x + p.padX, p.y + p.padY);
  // its own place in the atlas and no more: a blur works through everything it is let draw on, and
  // the whole sheet for each of thirty signs held the loading up for three seconds
  ctx.beginPath();
  ctx.rect(-p.padX, -p.padY, p.pw, p.ph);
  ctx.clip();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (s.kind === 'neon') {
    const size = s.panel ? h * PANEL.neon.size : fit(ctx, s.text, s.font, w * 0.94, h * (s.sub ? 0.66 : 0.86));
    const cy = s.sub ? h * 0.38 : h / 2;
    ctx.shadowColor = s.color;
    ctx.lineJoin = 'round';
    if (s.panel) {
      // a tube round the edge
      const e = h * 0.11;
      const tube = (width: number, color: string, blur: number) => {
        ctx.shadowBlur = blur;
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.roundRect(e, e, w - e * 2, h - e * 2, h * 0.14);
        ctx.stroke();
      };
      tube(h * 0.032, mix(s.color, '#000000', 0.25), h * 0.1);
      tube(h * 0.012, mix(s.color, '#ffffff', 0.3), 0);
      ctx.letterSpacing = `${size * PANEL.neon.spacing}px`;
    }
    ctx.font = `${size}px "${s.font}"`;
    // a close halo, the tube's edge in its own colour, then the brighter gas inside it: the colour
    // is what's kept, so the letters stay letters from across the room
    ctx.fillStyle = s.color;
    ctx.globalAlpha = 0.5;
    ctx.shadowBlur = size * 0.24;
    ctx.fillText(s.text, w / 2, cy);
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    ctx.lineWidth = size * 0.055;
    ctx.strokeStyle = s.color;
    ctx.strokeText(s.text, w / 2, cy);
    ctx.fillStyle = mix(s.color, '#ffffff', 0.34);
    ctx.fillText(s.text, w / 2, cy);
    if (s.sub) {
      const sub = fit(ctx, s.sub, 'Cinzel', w * 0.8, h * 0.2);
      ctx.font = `600 ${sub}px "Cinzel"`;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = sub * 0.5;
      ctx.fillStyle = mix(s.color, '#ffffff', 0.4);
      ctx.fillText(s.sub, w / 2, h * 0.86);
    }
  } else if (s.kind === 'lit') {
    // (the box behind is black already; a line of gold round it)
    ctx.strokeStyle = '#8a6230';
    ctx.lineWidth = Math.max(2, h * 0.025);
    ctx.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h - h * 0.2);
    const size = s.panel ? h * PANEL.lit.size : fit(ctx, s.text, s.font, w * 0.86, h * 0.62, '700');
    ctx.font = `700 ${size}px "${s.font}"`;
    ctx.letterSpacing = `${Math.round(size * (s.panel ? PANEL.lit.spacing : 0.12))}px`;
    ctx.fillStyle = s.color;
    // the glow as a blurred copy under the letters (1.3: a canvas shadow with letter spacing drew
    // a ghost of the words above the box, showing over the doors as a row of dashes), close and
    // faint enough that the thin strokes of the letters stay sharp
    ctx.globalAlpha = 0.45;
    blurred(ctx, Math.max(1, Math.round(size) / 12), s.color, () => ctx.fillText(s.text, w / 2, h / 2 + size * 0.04));
    ctx.globalAlpha = 1;
    ctx.fillText(s.text, w / 2, h / 2 + size * 0.04);
  } else {
    // wayfinding: navy panel, cream letters, brass arrows
    ctx.fillStyle = '#0f1b36';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c9a24a';
    ctx.fillRect(0, h - h * 0.07, w, h * 0.07);
    const segs = s.segments ?? [];
    const cell = w / Math.max(1, segs.length);
    segs.forEach((seg, i) => {
      const size = fit(ctx, seg.text, s.font, cell * 0.62, h * 0.5, '600');
      ctx.font = `600 ${size}px "${s.font}"`;
      ctx.letterSpacing = `${Math.round(size * 0.1)}px`;
      const tw = ctx.measureText(seg.text).width;
      const aw = h * 0.36;
      const total = tw + aw + h * 0.18;
      const x0 = i * cell + (cell - total) / 2;
      const arrowX = seg.before ? x0 + aw / 2 : x0 + tw + h * 0.18 + aw / 2;
      const textX = seg.before ? x0 + aw + h * 0.18 + tw / 2 : x0 + tw / 2;
      ctx.fillStyle = s.color;
      ctx.shadowColor = '#fff2d0';
      ctx.shadowBlur = size * 0.2;
      ctx.fillText(seg.text, textX, h * 0.47);
      ctx.shadowBlur = 0;
      arrow(ctx, arrowX, h * 0.47, aw, seg.arrow, '#d8b06a');
      if (i > 0) {
        ctx.fillStyle = 'rgba(216,176,106,0.5)';
        ctx.fillRect(i * cell - 1, h * 0.18, 2, h * 0.58);
      }
    });
  }
  ctx.restore();
}

function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, dir: Arrow, color: string): void {
  const rot = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  const s = size / 2;
  ctx.moveTo(s, 0);
  ctx.lineTo(0, -s * 0.8);
  ctx.lineTo(0, -s * 0.32);
  ctx.lineTo(-s, -s * 0.32);
  ctx.lineTo(-s, s * 0.32);
  ctx.lineTo(0, s * 0.32);
  ctx.lineTo(0, s * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The largest font size (px) at which `text` fits in w x h. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: string, w: number, h: number, weight = ''): number {
  let size = Math.floor(h);
  ctx.font = `${weight} ${size}px "${font}"`;
  const tw = ctx.measureText(text).width * 1.12;
  if (tw > w) size = Math.floor((size * w) / tw);
  return Math.max(8, size);
}

function mix(a: string, b: string, k: number): string {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, k).getHexString()}`;
}
