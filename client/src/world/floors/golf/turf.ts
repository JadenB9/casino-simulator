// 2.2: the nine greens of Lucky Links as built: turf cut to each hole's outline and its slopes, the
// curbs round them, sand, cups, flags, the boards at the tees. All of it is drawn from the same
// numbers the ball rolls by (shared/src/play/golf.ts).

import * as THREE from 'three';
import type { Quality } from '../../../render/engine3d.ts';
import { BALL_R, CUP_R, HOLES, holeToWorld, turfAt, type Hole, type Pt } from '../../../../../shared/src/play/golf.ts';
import { hdr } from '../../materials.ts';
import type { Kit } from '../../city/kit.ts';
import type { Look, Skin } from '../../city/street/skin.ts';
import { own } from '../common.ts';
import { ACCENT, SIGN, TURF_M, sandTexture, signsTexture, turfTexture } from './art.ts';

/** The turf lies this high over the paths; the curb stands this high over the turf, and is this wide. */
export const TURF = 0.03;
export const CURB_H = 0.075;
export const CURB_W = 0.12;

export type V3 = [number, number, number];

export const cream: Look = { of: 'plain', tint: '#efe3cf', rough: 0.38 };
export const white: Look = { of: 'plain', tint: '#f7f1e6', rough: 0.3 };
export const teal: Look = { of: 'plain', tint: '#0f5f5e', rough: 0.4 };
export const deep: Look = { of: 'plain', tint: '#0b3a40', rough: 0.5 };
export const coral: Look = { of: 'plain', tint: '#e2604e', rough: 0.34 };
export const steel: Look = { of: 'plain', tint: '#b9bec2', rough: 0.25, metal: 0.9 };
export const dark: Look = { of: 'plain', tint: '#0a1316', rough: 0.9 };
export const timber: Look = { of: 'deck', tint: '#d8b48c', rough: 0.45 };

/** A hole's own frame in the world: x right, y down the hole, u up from its turf. */
export class Frame {
  readonly hole: Hole;
  readonly m = new THREE.Matrix4();
  readonly yaw: number;
  constructor(
    readonly i: number,
    readonly kit: Kit,
  ) {
    this.hole = HOLES[i]!;
    this.yaw = (this.hole.q - 2) * (Math.PI / 2);
    this.m.makeRotationY(this.yaw).setPosition(this.hole.x, TURF, this.hole.z);
  }
  get skin(): Skin {
    return this.kit.skin!;
  }
  p(x: number, y: number, u = 0): V3 {
    const w = holeToWorld(this.i, x, y);
    return [w.x, TURF + u, w.z];
  }
  /** On the turf, as it slopes. */
  on(x: number, y: number, u = 0): V3 {
    return this.p(x, y, turfAt(this.hole, x, y) + u);
  }
  /** A geometry with x right, y up and z back toward the tee, set down at a point. */
  add(geo: THREE.BufferGeometry, look: Look, x = 0, y = 0, u = 0, ry = 0, rx = 0, rz = 0): void {
    const l = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, u, -y);
    this.skin.add(geo, look, l.premultiply(this.m));
    geo.dispose();
  }
  private span(x0: number, x1: number, y0: number, y1: number): [number, number, number, number] {
    const a = this.p(x0, y0);
    const b = this.p(x1, y1);
    return [Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[2], b[2])];
  }
  box(look: Look, x0: number, x1: number, y0: number, y1: number, u0: number, u1: number): void {
    const [a, b, c, d] = this.span(x0, x1, y0, y1);
    this.skin.box(look, a, b, TURF + u0, TURF + u1, c, d);
  }
  solid(x0: number, x1: number, y0: number, y1: number, top: number, opts?: { walk?: boolean; cam?: boolean; bottom?: number }): void {
    const [a, b, c, d] = this.span(x0, x1, y0, y1);
    this.kit.solid(a, b, c, d, top, opts);
  }
  light(color: THREE.Color, x: number, y: number, u: number, sx: number, sy: number, su: number): void {
    const [a, b, c, d] = this.span(x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2);
    this.kit.light(color, (a + b) / 2, TURF + u, (c + d) / 2, b - a, su, d - c);
  }
  lamp(x: number, y: number, u: number, color: string, k: number, reach: number): void {
    const [wx, wy, wz] = this.p(x, y, u);
    this.kit.lamp({ x: wx, y: wy, z: wz, color, k, reach, in: 'hall' });
  }
}

/** The part of an outline on one side of a line across the hole (or along it). */
function cut(poly: readonly Pt[], axis: 0 | 1, at: number, keep: 1 | -1): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const da = (a[axis] - at) * keep;
    const db = (b[axis] - at) * keep;
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

const circle = (x: number, y: number, rx: number, ry: number, n: number): Pt[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * rx, y + Math.sin((i / n) * Math.PI * 2) * ry] as const);

/** Where a hole's turf has a crease across it. */
export function creases(h: Hole): number[] {
  const ys = new Set<number>();
  for (const p of h.pads ?? []) ys.add(p.y0).add(p.y1);
  for (const w of h.water ?? []) ys.add(w.y0).add(w.y1);
  return [...ys].sort((a, b) => a - b);
}

class Sheet {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly col: number[] = [];
  put(p: V3, n: V3, u: number, v: number, c: THREE.Color): void {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(u, v);
    this.col.push(c.r, c.g, c.b);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/** The sand, and its dry rim. */
const WHITE = new THREE.Color(1, 1, 1);
const PALE = new THREE.Color(1.1, 1.08, 1.04);
/** Every other green a little bluer. */
const TINTS = [new THREE.Color(1.02, 1.05, 0.98), new THREE.Color(0.86, 1.04, 1.16)];

export interface Turf {
  /** Lay a piece of turf off the course too (the beds): a flat outline in the world, seen from above. */
  bed(outline: readonly Pt[], y: number, tint: THREE.Color): void;
  build(group: THREE.Group): { dispose(): void }[];
}

export function layTurf(kit: Kit, quality: Quality): Turf {
  const high = quality === 'high';
  const skin = kit.skin!;
  const sheet = new Sheet();
  const bunkers = new Sheet();
  const shade: number[] = [];
  const shadeA: number[] = [];
  const signs: { pos: number[]; uv: number[] } = { pos: [], uv: [] };

  HOLES.forEach((h, i) => {
    const f = new Frame(i, kit);
    const tint = TINTS[i % 2]!;
    const ys = creases(h);

    // --- the turf, in bands between its creases -----------------------------------------------------------
    const piece = (poly: readonly Pt[], y0: number, y1: number) => {
      const mid = (Math.max(y0, -1) + Math.min(y1, 20)) / 2;
      const pad = (h.pads ?? []).find((p) => mid > p.y0 && mid < p.y1);
      const slope = pad ? (pad.h1 - pad.h0) / (pad.y1 - pad.y0) : 0;
      const up = (y: number) => (pad ? pad.h0 + slope * (y - pad.y0) : 0);
      const within = (y: number) => y > y0 && y < y1;
      const gaps: Pt[][] = [];
      const seg = high ? 22 : 14;
      const crater = h.mounds?.some((m) => m.h > 0) ?? false;
      if (within(h.cup[1]) && !crater) gaps.push(circle(h.cup[0], h.cup[1], CUP_R, CUP_R, seg));
      for (const s of h.sand ?? []) if (within(s.y)) gaps.push(circle(s.x, s.y, s.rx, s.ry, high ? 32 : 20));
      for (const m of h.mounds ?? []) if (within(m.y)) gaps.push(circle(m.x, m.y, m.r1, m.r1, high ? 40 : 24));
      const flat = [...poly, ...gaps.flat()];
      const faces = THREE.ShapeUtils.triangulateShape(poly.map((p) => new THREE.Vector2(...p)), gaps.map((g) => g.map((p) => new THREE.Vector2(...p))));
      const [a0, , a2] = f.p(0, 0);
      const [b0, , b2] = f.p(0, 1);
      const k = 1 / Math.hypot(1, slope);
      const n: V3 = [-slope * (b0 - a0) * k, k, -slope * (b2 - a2) * k];
      for (const t of faces) {
        const [p, q, r] = t.map((j) => flat[j]!) as [Pt, Pt, Pt];
        const turned = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0;
        for (const v of turned ? [p, r, q] : [p, q, r]) sheet.put(f.p(v[0], v[1], up(v[1])), n, v[0] / TURF_M, v[1] / TURF_M, tint);
      }
    };
    const stops = [-2, ...ys, 20];
    for (let s = 0; s < stops.length - 1; s++) {
      const [y0, y1] = [stops[s]!, stops[s + 1]!];
      const mid = (Math.max(y0, -0.7) + Math.min(y1, 11)) / 2;
      if (h.blocks?.some((b) => b.length === 4 && b[0]![1] <= y0 && b[2]![1] >= y1 && b[0]![0] < -0.9 && b[1]![0] > 0.9)) continue;
      let poly: Pt[] = [...h.edge];
      if (ys.length) poly = cut(cut(poly, 1, y0, 1), 1, y1, -1);
      if (poly.length < 3) continue;
      if (h.water?.some((w) => mid > w.y0 && mid < w.y1)) {
        // (only the bridge is turf here)
        const b = h.pads!.find((p) => mid > p.y0 && mid < p.y1)!;
        poly = cut(cut(poly, 0, b.x0, 1), 0, b.x1, -1);
      }
      piece(poly, y0, y1);
    }

    // the dips round a pipe's mouth
    for (const m of h.mounds ?? []) {
      if (m.h > 0) continue;
      const pipe = h.pipes!.find((p) => p.x === m.x && p.y === m.y)!;
      const seg = high ? 40 : 24;
      for (let k = 0; k < seg; k++) {
        const [a, b] = [(k / seg) * Math.PI * 2, ((k + 1) / seg) * Math.PI * 2];
        const at = (r: number, t: number): Pt => [m.x + Math.cos(t) * r, m.y + Math.sin(t) * r];
        const q = [at(pipe.r, a), at(m.r1, a), at(m.r1, b), at(pipe.r, b)];
        // (on the rim the deck's own height, a hair inside it the dip's)
        const lift = (p: Pt) => f.p(p[0], p[1], turfAt(h, m.x + (p[0] - m.x) * 0.9999, m.y + (p[1] - m.y) * 0.9999));
        const c = (a + b) / 2;
        const s = -m.h / m.r1;
        const o = f.p(0, 0);
        const e = f.p(-Math.cos(c) * s, -Math.sin(c) * s);
        const n = new THREE.Vector3(e[0] - o[0], 1, e[2] - o[2]).normalize().toArray() as V3;
        for (const j of [0, 1, 2, 0, 2, 3]) sheet.put(lift(q[j]!), n, q[j]![0] / TURF_M, q[j]![1] / TURF_M, tint);
      }
      tubeIn(f, m.x, m.y, pipe.r, turfAt(h, m.x, m.y + pipe.r) + 0.001, 0.3, steel);
    }

    // --- the curb --------------------------------------------------------------------------------------------
    const ring = h.edge;
    const N = ring.length;
    const out = (a: Pt, b: Pt): Pt => {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d];
    };
    /** A corner moved outward by `w`, mitred. */
    const corner = (j: number, w: number): Pt => {
      const v = ring[j]!;
      const n1 = out(ring[(j + N - 1) % N]!, v);
      const n2 = out(v, ring[(j + 1) % N]!);
      const k = w / (1 + n1[0] * n2[0] + n1[1] * n2[1]);
      return [v[0] + (n1[0] + n2[0]) * k, v[1] + (n1[1] + n2[1]) * k];
    };
    const glow = hdr(ACCENT[i]!, 1.15);
    const c = high ? 0.014 : 0;
    for (let j = 0; j < N; j++) {
      const a = ring[j]!;
      const b = ring[(j + 1) % N]!;
      const rows = [0, c, CURB_W - c, CURB_W].map((w) => [corner(j, w), corner((j + 1) % N, w)] as const);
      const ts = [0, ...ys.map((y) => (y - a[1]) / (b[1] - a[1])).filter((t) => t > 1e-6 && t < 1 - 1e-6), 1].sort((p, q) => p - q);
      for (let s = 0; s < ts.length - 1; s++) {
        const [t0, t1] = [ts[s]!, ts[s + 1]!];
        const at = (r: number, t: number): Pt => {
          const [p, q] = rows[r]!;
          return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        };
        const my = a[1] + (b[1] - a[1]) * ((t0 + t1) / 2);
        if (h.water?.some((w) => my > w.y0 && my < w.y1)) continue;
        // (just inside the turf's edge, and just inside this piece of it)
        const inn = out(a, b);
        const high0 = turfAt(h, a[0] + (b[0] - a[0]) * (t0 + 1e-4) - inn[0] * 1e-3, a[1] + (b[1] - a[1]) * (t0 + 1e-4) - inn[1] * 1e-3);
        const high1 = turfAt(h, a[0] + (b[0] - a[0]) * (t1 - 1e-4) - inn[0] * 1e-3, a[1] + (b[1] - a[1]) * (t1 - 1e-4) - inn[1] * 1e-3);
        const v = (r: number, t: number, u: number) => f.p(...at(r, t), u);
        const [u0, u1] = [high0 + CURB_H, high1 + CURB_H];
        skin.quad(cream, v(0, t1, high1 - 0.02), v(0, t0, high0 - 0.02), v(0, t0, u0 - c), v(0, t1, u1 - c));
        if (c) {
          skin.quad(cream, v(0, t1, u1 - c), v(0, t0, u0 - c), v(1, t0, u0), v(1, t1, u1));
          skin.quad(cream, v(2, t0, u0), v(3, t0, u0 - c), v(3, t1, u1 - c), v(2, t1, u1));
        }
        skin.quad(cream, v(1, t0, u0), v(2, t0, u0), v(2, t1, u1), v(1, t1, u1));
        const low = -TURF;
        if (high0 > 0.02 || high1 > 0.02) {
          // a raised green stands on a wall of teal tile under its curb
          const s0 = Math.max(low, high0 - 0.05);
          const s1 = Math.max(low, high1 - 0.05);
          skin.quad(cream, v(3, t0, s0), v(3, t1, s1), v(3, t1, u1 - c), v(3, t0, u0 - c));
          if (s0 > low + 0.005 || s1 > low + 0.005) skin.quad(teal, v(3, t0, low), v(3, t1, low), v(3, t1, s1), v(3, t0, s0));
        } else skin.quad(cream, v(3, t0, low), v(3, t1, low), v(3, t1, u1 - c), v(3, t0, u0 - c));
        // (the end of a raised stretch)
        for (const [t, y, side] of [[t0, high0, -1], [t1, high1, 1]] as const) {
          if (t === 0 || t === 1) continue;
          const o = turfAt(h, a[0] + (b[0] - a[0]) * (t + side * 1e-4) - inn[0] * 1e-3, a[1] + (b[1] - a[1]) * (t + side * 1e-4) - inn[1] * 1e-3);
          const wet = h.water?.some((w) => Math.abs(my + (side * (t1 - t0) * (b[1] - a[1])) / 2 - (w.y0 + w.y1) / 2) < (w.y1 - w.y0) / 2 + 0.3);
          const from = wet ? -0.2 : o + CURB_H;
          if (y + CURB_H - from < 0.005) continue;
          const face: [V3, V3, V3, V3] = [v(0, t, from), v(3, t, from), v(3, t, y + CURB_H - c), v(0, t, y + CURB_H - c)];
          skin.quad(cream, ...(side > 0 ? ([face[1], face[0], face[3], face[2]] as [V3, V3, V3, V3]) : face));
        }
        // a thread of light under its foot
        const [pa, pb] = [v(3, t0, 0), v(3, t1, 0)];
        const long = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]);
        if (long > 0.05) kit.light(glow, (pa[0] + pb[0]) / 2, 0.011, (pa[2] + pb[2]) / 2, long - 0.008, 0.01, 0.014, Math.atan2(-(pb[2] - pa[2]), pb[0] - pa[0]));
      }
    }

    // --- where walls meet turf it's a little darker --------------------------------------------------------------
    const soft = (poly: readonly Pt[], sign: 1 | -1, wide: number, a0: number) => {
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j]!;
        const b = poly[(j + 1) % poly.length]!;
        const n = out(a, b);
        const ts = [0, ...ys.map((y) => (y - a[1]) / (b[1] - a[1])).filter((t) => t > 1e-6 && t < 1 - 1e-6), 1].sort((p, q) => p - q);
        for (let s = 0; s < ts.length - 1; s++) {
          const q = ([[ts[s]!, 0], [ts[s + 1]!, 0], [ts[s + 1]!, wide], [ts[s]!, wide]] as const).map(([t, w]) => [a[0] + (b[0] - a[0]) * t + n[0] * w * sign, a[1] + (b[1] - a[1]) * t + n[1] * w * sign] as const);
          const my = (q[0]![1] + q[1]![1]) / 2;
          if (h.water?.some((w) => my > w.y0 && my < w.y1)) continue;
          const v = q.map((p) => f.p(p[0], p[1], turfAt(h, Math.max(-5.2, p[0]), my + (p[1] - my) * 0.9999) + 0.003));
          for (const k of sign < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
            shade.push(...v[k]!);
            shadeA.push(0, 0.05, 0.05, k < 2 ? a0 : 0);
          }
        }
      }
    };
    soft(ring, -1, 0.15, 0.5);
    for (const b of h.blocks ?? []) soft(b, 1, 0.13, 0.5);

    // --- sand, the cup and its flag, the tee ------------------------------------------------------------------------
    for (const s of h.sand ?? []) {
      const seg = high ? 32 : 20;
      const at = (r: number, k: number): Pt => [s.x + Math.cos((k / seg) * Math.PI * 2) * s.rx * r, s.y + Math.sin((k / seg) * Math.PI * 2) * s.ry * r];
      // (a hair below the turf in its middle, level with it all round)
      const put = (p: Pt, r: number) => bunkers.put(f.p(p[0], p[1], r > 0.99 ? 0.0005 : -0.004), [0, 1, 0], p[0] / 0.8, p[1] / 0.8, r > 0.99 ? PALE : WHITE);
      for (let k = 0; k < seg; k++) {
        const [a, b, c, d] = [at(0.88, k), at(1, k), at(1, k + 1), at(0.88, k + 1)];
        const turned = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0;
        for (const [p, r] of (turned ? [[a, 0], [c, 1], [b, 1], [a, 0], [d, 0], [c, 1]] : [[a, 0], [b, 1], [c, 1], [a, 0], [c, 1], [d, 0]]) as [Pt, number][]) put(p, r);
        for (const p of turned ? [[s.x, s.y] as Pt, d, a] : [[s.x, s.y] as Pt, a, d]) put(p, 0);
      }
    }
    const [cx, cy] = h.cup;
    const lie = turfAt(h, cx, cy + CUP_R * 1.02);
    tubeIn(f, cx, cy, CUP_R, lie, 0.13, white);
    f.add(new THREE.CylinderGeometry(0.0075, 0.0075, 1.12, 8), white, cx, cy, lie + 0.45);
    for (const u of [0.28, 0.5]) f.add(new THREE.CylinderGeometry(0.0079, 0.0079, 0.09, 8), coral, cx, cy, lie + u);
    f.add(new THREE.SphereGeometry(0.016, 10, 8), { of: 'plain', tint: ACCENT[i]!, rough: 0.3 }, cx, cy, lie + 1.015);
    {
      // the flag flies to the right of the tee
      const u0 = lie + 0.77;
      const wave = (k: number) => Math.sin(k * 3.6) * 0.022 * k;
      const n = high ? 6 : 3;
      for (const back of [0, 1])
        for (let k = 0; k < n; k++) {
          const [a, b] = [k / n, (k + 1) / n];
          const q = ([[a, 0], [b, 0], [b, 1], [a, 1]] as const).map(([t, e]) => ({ p: f.p(cx + 0.009 + t * 0.34, cy + wave(t), u0 + 0.115 + (e - 0.5) * 0.23 * (1 - t * 0.72)), t, e }));
          for (const j of back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
            const o = q[j]!;
            signs.pos.push(...o.p);
            // (from behind, the number the right way round too: it sits round 38 of its 128 across)
            const across = back ? Math.max(2, 76 - o.t * 124) : 2 + o.t * 124;
            signs.uv.push((i * 128 + across) / SIGN.w, 1 - (1152 + 64 - (o.e - 0.5) * (1 - o.t * 0.72) * 120) / SIGN.h);
          }
        }
    }
    // a rubber mat with three dimples to tee off from
    f.box(deep, -0.36, 0.36, -0.28, 0.3, 0.0005, 0.0045);
    for (const x of [-0.18, 0, 0.18]) f.add(new THREE.CylinderGeometry(0.017, 0.017, 0.001, 14), cream, x, 0, 0.005);

    // --- the board at the tee: on two legs, right of the mat -----------------------------------------------------------
    {
      const bx = Math.max(...h.edge.filter((p) => p[1] < 0.5).map((p) => p[0])) + 0.34;
      const by = -0.25;
      const w = 0.66;
      const t = w * 0.75;
      const u = 0.74;
      for (const s of [-1, 1]) f.add(new THREE.CylinderGeometry(0.017, 0.017, u + t + 0.05, 10), steel, bx + (s * w) / 2, by, (u + t + 0.05) / 2 - TURF);
      f.box(teal, bx - w / 2 + 0.018, bx + w / 2 - 0.018, by + 0.006, by + 0.036, u - 0.012, u + t + 0.012);
      const cell = { x: (i % 3) * 512, y: Math.floor(i / 3) * 384 };
      const q = [f.p(bx - w / 2 + 0.03, by + 0.003, u), f.p(bx + w / 2 - 0.03, by + 0.003, u), f.p(bx + w / 2 - 0.03, by + 0.003, u + t), f.p(bx - w / 2 + 0.03, by + 0.003, u + t)];
      const uv = [[0, 384], [512, 384], [512, 0], [0, 0]] as const;
      for (const j of [0, 1, 2, 0, 2, 3]) {
        signs.pos.push(...q[j]!);
        signs.uv.push((cell.x + uv[j]![0]) / SIGN.w, 1 - (cell.y + uv[j]![1]) / SIGN.h);
      }
      const o = f.p(bx, by);
      kit.post(o[0], o[2], 0.2, 1.4);
      kit.shadeRound(o[0], o[2], 0.12, 0.6, true);
      // its own little lamp over it
      f.light(hdr('#ffe6bf', 2.2), bx, by - 0.075, u + t + 0.06, w - 0.16, 0.02, 0.012);
      f.box(steel, bx - w / 2 + 0.06, bx + w / 2 - 0.06, by - 0.09, by + 0.02, u + t + 0.067, u + t + 0.08);
    }
  });

  const green = turfTexture(high ? 1024 : 512);
  const grain = sandTexture(high ? 512 : 256);
  const sign = signsTexture(high ? 1 : 0.5);
  return {
    bed(outline, y, tint) {
      const faces = THREE.ShapeUtils.triangulateShape(outline.map((p) => new THREE.Vector2(...p)), []);
      for (const t of faces) {
        const [p, q, r] = t.map((j) => outline[j]!) as [Pt, Pt, Pt];
        // (x east, z south: clockwise on paper is up)
        const up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) < 0;
        for (const v of up ? [p, q, r] : [p, r, q]) sheet.put([v[0], y, v[1]], [0, 1, 0], v[0] / 0.9, v[1] / 0.9, tint);
      }
    },
    build(group) {
      const turf = new THREE.Mesh(sheet.geometry(), own(new THREE.MeshLambertMaterial({ map: green, vertexColors: true }), 'turf'));
      turf.name = 'golf:turf';
      const sand = new THREE.Mesh(bunkers.geometry(), own(new THREE.MeshLambertMaterial({ map: grain, vertexColors: true }), 'sand'));
      sand.name = 'golf:sand';
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(shade, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(shadeA, 4));
      const dim = new THREE.Mesh(g, own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), 'turf-shade'));
      dim.name = 'golf:turf-shade';
      dim.renderOrder = -1;
      const s = new THREE.BufferGeometry();
      s.setAttribute('position', new THREE.Float32BufferAttribute(signs.pos, 3));
      s.setAttribute('uv', new THREE.Float32BufferAttribute(signs.uv, 2));
      s.computeVertexNormals();
      const boards = new THREE.Mesh(s, own(new THREE.MeshLambertMaterial({ map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.34 }), 'signs'));
      boards.name = 'golf:signs';
      for (const m of [turf, sand, dim, boards]) {
        m.matrixAutoUpdate = false;
        group.add(m);
      }
      return [green, grain, sign];
    },
  };
}

/** A round hole in the turf: its wall from inside, a dark floor, a pale rim. */
function tubeIn(f: Frame, x: number, y: number, r: number, top: number, down: number, look: Look): void {
  const n = 22;
  const at = (k: number, q: number, u: number) => f.p(x + Math.cos((k / n) * Math.PI * 2) * q, y + Math.sin((k / n) * Math.PI * 2) * q, u);
  const inside: Look = { ...look, metal: 0, rough: 0.5 };
  for (let k = 0; k < n; k++) {
    f.skin.quad(inside, at(k + 1, r, top - 0.03), at(k, r, top - 0.03), at(k, r, top + 0.001), at(k + 1, r, top + 0.001));
    f.skin.quad(dark, at(k + 1, r, top - down), at(k, r, top - down), at(k, r, top - 0.03), at(k + 1, r, top - 0.03));
    f.skin.quad(look, at(k, r, top + 0.0026), at(k, r + 0.007, top + 0.0026), at(k + 1, r + 0.007, top + 0.0026), at(k + 1, r, top + 0.0026));
    f.skin.quad(dark, f.p(x, y, top - down), at(k, r, top - down), at(k + 1, r, top - down), f.p(x, y, top - down));
  }
}

/** A stack of casino chips: their edges spotted, a ring on the top one. */
export function chips(skin: Skin, x: number, y: number, z: number, r: number, n: number, tints: readonly string[], high: boolean, turn = 0): void {
  const t = r * 0.21;
  const seg = high ? 24 : 16;
  for (let k = 0; k < n; k++) {
    const color: Look = { of: 'plain', tint: tints[k % tints.length]!, rough: 0.4 };
    const ox = x + Math.sin(k * 2.3 + turn) * r * 0.05 * (k ? 1 : 0);
    const oz = z + Math.cos(k * 3.1 + turn) * r * 0.05 * (k ? 1 : 0);
    const a0 = turn + k * 0.9;
    const at = (q: number, j: number, u: number): V3 => [ox + Math.cos(a0 + (j / seg) * Math.PI * 2) * q, y + k * (t + 0.001) + u, oz - Math.sin(a0 + (j / seg) * Math.PI * 2) * q];
    for (let j = 0; j < seg; j++) {
      const l = j % 4 === 0 ? white : color;
      skin.quad(l, at(r, j, 0), at(r, j + 1, 0), at(r, j + 1, t), at(r, j, t));
      if (k < n - 1) {
        skin.quad(color, at(r * 0.85, j, t), at(r, j, t), at(r, j + 1, t), at(r * 0.85, j + 1, t));
        continue;
      }
      skin.quad(l, at(r * 0.8, j, t), at(r, j, t), at(r, j + 1, t), at(r * 0.8, j + 1, t));
      skin.quad(white, at(r * 0.74, j, t), at(r * 0.8, j, t), at(r * 0.8, j + 1, t), at(r * 0.74, j + 1, t));
      skin.quad(color, [ox, y + k * (t + 0.001) + t, oz], at(r * 0.74, j, t), at(r * 0.74, j + 1, t), [ox, y + k * (t + 0.001) + t, oz]);
    }
  }
}

/** Where a ball of this size rests on the turf. */
export const ballAt = (i: number, x: number, y: number): V3 => {
  const w = holeToWorld(i, x, y);
  return [w.x, TURF + turfAt(HOLES[i]!, x, y) + BALL_R, w.z];
};
