// 2.2: the track's shapes, worked out from its line (shared/src/play/karts-track.ts): the barriers'
// runs along both edges and round the pit lane, open where the two meet; its corners; strips of
// surface along it. Pure geometry, no materials.

import * as THREE from 'three';
import { PITLANE, TRACK, along, project, type Line } from '../../../../../shared/src/play/karts-track.ts';
import { ZONES } from '../../../../../shared/src/zones.ts';

/** Metres from the zone's north-west corner to the world. */
export const U = (u: number): number => ZONES.karts.minX / 100 + u;
export const V = (v: number): number => ZONES.karts.minZ / 100 + v;

/** The hall the track is in, and the lobby beside the pit lane. */
export const HALL = { x0: U(1.2), x1: U(66.9), z0: V(1.2), z1: V(64.8), height: 6.4 } as const;
export const LOBBY = { x0: U(66.9), x1: U(83), z0: V(14), z1: V(53), height: 4.7 } as const;
/** The tunnel over the run behind the far straight. */
export const TUNNEL = { x0: U(18.5), x1: U(42.5), z0: V(56.35), z1: V(64.65), height: 3.5 } as const;
/** The wall between the start straight and the pit lane. */
export const PIT_WALL = { x0: U(60.5), x1: U(61.65), z0: V(22.3), z1: V(40.7), height: 1.02 } as const;
/** How thick the barriers are. */
export const THICK = 0.46;

/** A run of barrier: points along its inner face, the way out of the track at each, and how far round they are. */
export interface Edge {
  x: number[];
  z: number[];
  nx: number[];
  nz: number[];
  s: number[];
  /** All the way round: the last point joins the first. */
  closed: boolean;
  /** On the track's own edge (not the pit lane's), and which: + left, - right. */
  track: boolean;
  side: 1 | -1;
}

/** Is a point inside the pit lane, or inside the track, by this much? */
export const inPit = (x: number, z: number, by = 0): boolean => {
  const p = project(PITLANE.line, x, z);
  return p.s > 0.05 && p.s < PITLANE.length - 0.05 && p.d < PITLANE.left(p.s) - by && p.d > -PITLANE.right(p.s) + by;
};
export const inTrack = (x: number, z: number, by = 0): boolean => Math.abs(project(TRACK.line, x, z).d) < TRACK.half - by;

/** One side of a line as runs of barrier, left out where `open` says. */
function runs(l: Line, side: 1 | -1, off: (s: number) => number, step: number, track: boolean, open: (x: number, z: number, s: number) => boolean): Edge[] {
  const n = Math.round(l.length / step);
  const at = Array.from({ length: l.closed ? n : n + 1 }, (_, i) => {
    const s = (i * l.length) / n;
    const p = along(l, s, side * off(s));
    return { ...p, s, open: open(p.x, p.z, s) };
  });
  const out: Edge[] = [];
  const first = l.closed ? at.findIndex((p) => p.open) : 0;
  const fresh = (closed: boolean): Edge => ({ x: [], z: [], nx: [], nz: [], s: [], closed, track, side });
  const put = (e: Edge, p: (typeof at)[number]) => {
    e.x.push(p.x);
    e.z.push(p.z);
    e.nx.push(Math.cos(p.yaw) * side);
    e.nz.push(-Math.sin(p.yaw) * side);
    e.s.push(p.s);
  };
  if (first < 0) {
    const e = fresh(true);
    for (const p of at) put(e, p);
    return [e];
  }
  let cur: Edge | null = null;
  for (let i = 0; i < at.length; i++) {
    const p = at[(first + i) % at.length]!;
    if (p.open) {
      cur = null;
      continue;
    }
    if (!cur) out.push((cur = fresh(false)));
    put(cur, p);
  }
  return out.filter((e) => e.x.length > 1);
}

/**
 * Between the track and the pit lane, from the pit wall's ends to where the two meet, an island
 * fills the wedge: its outline (x, z), from the wall along the track, round its nose, and back
 * along the pit lane.
 */
export function islands(): [number, number][][] {
  return ([1, -1] as const).map((way) => {
    const to = way > 0 ? PIT_WALL.z0 + 0.02 : PIT_WALL.z1 - 0.02;
    const pit: [number, number][] = [];
    let nose: { x: number; z: number; r: number; a: number } | null = null;
    for (let s = way > 0 ? 0 : PITLANE.length; s > -1 && s < PITLANE.length + 1; s += way * 0.05) {
      const p = along(PITLANE.line, s, -PITLANE.right(s));
      const gap = project(TRACK.line, p.x, p.z).d - TRACK.half;
      if (gap < 0.32) continue;
      // (the way from its middle to the lane's edge)
      nose ??= { x: p.x - (Math.cos(p.yaw) * gap) / 2, z: p.z + (Math.sin(p.yaw) * gap) / 2, r: gap / 2, a: Math.atan2(-Math.sin(p.yaw) * way, Math.cos(p.yaw)) };
      if ((to - p.z) * way <= 0) {
        pit.push([p.x, to]);
        break;
      }
      const last = pit.at(-1);
      if (!last || Math.hypot(last[0] - p.x, last[1] - p.z) > 0.3) pit.push([p.x, p.z]);
    }
    const n = nose!;
    const edge = along(TRACK.line, 0, TRACK.half).x;
    const round = Array.from({ length: 7 }, (_, i): [number, number] => {
      // from facing the track, by way of its tip, to facing the lane
      const a = -Math.PI + ((n.a + Math.PI) * i) / 6;
      return [n.x + Math.cos(a) * n.r, n.z + Math.sin(a) * n.r * way];
    });
    round[0] = [edge, round[0]![1]];
    return [[edge, to], ...round, ...pit.slice(1)];
  });
}
/** Is a point in the wedge, or the wall between its ends? */
const between = (x: number, z: number) => x > PIT_WALL.x0 - 0.6 && x < PIT_WALL.x1 + 0.6 && z > V(17.2) && z < V(46);

/** Every barrier of the floor. The bays' side of the pit lane has a kerb in place of one. */
export function barriers(step = 0.6): Edge[] {
  const bays = (s: number) => PITLANE.left(s) > 2.5;
  return joined([
    ...runs(TRACK.line, 1, () => TRACK.half, step, true, (x, z) => inPit(x, z) || between(x, z)),
    ...runs(TRACK.line, -1, () => TRACK.half, step, true, () => false),
    ...runs(PITLANE.line, 1, (s) => PITLANE.left(s), step / 2, false, (x, z, s) => inTrack(x, z) || bays(s)),
    ...runs(PITLANE.line, -1, (s) => PITLANE.right(s), step / 2, false, (x, z) => inTrack(x, z) || between(x, z)),
  ]);
}

/** Runs whose ends nearly meet (a nose where the pit lane leaves the track) brought together. */
function joined(all: Edge[]): Edge[] {
  const ends = all.filter((e) => !e.closed).flatMap((e) => [
    { e, last: false },
    { e, last: true },
  ]);
  const point = (q: { e: Edge; last: boolean }) => {
    const i = q.last ? q.e.x.length - 1 : 0;
    return [q.e.x[i]!, q.e.z[i]!] as const;
  };
  const was = ends.map(point);
  ends.forEach((a, i) => {
    let best = -1;
    let near = 1.6;
    ends.forEach((b, j) => {
      const d = Math.hypot(was[i]![0] - was[j]![0], was[i]![1] - was[j]![1]);
      if (b.e !== a.e && d < near) {
        near = d;
        best = j;
      }
    });
    if (best < 0) return;
    const mx = (was[i]![0] + was[best]![0]) / 2;
    const mz = (was[i]![1] + was[best]![1]) / 2;
    const { e } = a;
    const q = a.last ? e.x.length - 1 : 0;
    const put = a.last ? 'push' : 'unshift';
    e.x[put](mx);
    e.z[put](mz);
    e.nx[put](e.nx[q]!);
    e.nz[put](e.nz[q]!);
    e.s[put](e.s[q]!);
  });
  return all;
}

export interface Bend {
  /** Where it begins, where it bends most, where it ends (m round the track). */
  from: number;
  apex: number;
  to: number;
  /** + to the left. */
  way: 1 | -1;
  /** How far round it goes (radians). */
  turn: number;
}

/** The track's corners, in order from the line. */
export const BENDS: readonly Bend[] = (() => {
  const l = TRACK.line;
  const out: Bend[] = [];
  let i = 0;
  while (i < l.n) {
    const b = l.bend[i]!;
    if (Math.abs(b) < 0.045) {
      i++;
      continue;
    }
    const way = b > 0 ? 1 : -1;
    let j = i;
    let turn = 0;
    while (j < l.n && l.bend[j]! * way > 0.045) turn += Math.abs(l.bend[j++]!) * l.step;
    if (turn > 0.5) out.push({ from: i * l.step, apex: ((i + j) / 2) * l.step, to: j * l.step, way, turn });
    i = Math.max(j, i + 1);
  }
  return out;
})();

/** A strip of ground along a line from s0 to s1, between a(s) and b(s) metres to its left (a > b); its picture runs across (u) and along (v, `repeat` metres). */
export function strip(l: Line, s0: number, s1: number, a: (s: number) => number, b: (s: number) => number, y: number | ((side: 0 | 1, s: number) => number), step: number, repeat: number, across = 1, fade?: (s: number) => number): THREE.BufferGeometry {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  const pos = new Float32Array((n + 1) * (across + 1) * 3);
  const uv = new Float32Array((n + 1) * (across + 1) * 2);
  const nor = new Float32Array((n + 1) * (across + 1) * 3);
  const col = fade ? new Float32Array((n + 1) * (across + 1) * 4) : null;
  const index: number[] = [];
  const h = typeof y === 'number' ? () => y : y;
  let o = 0;
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    const da = a(s);
    const db = b(s);
    for (let k = 0; k <= across; k++) {
      const t = k / across;
      const p = along(l, s, da + (db - da) * t);
      pos[o * 3] = p.x;
      pos[o * 3 + 1] = h(0, s) + (h(1, s) - h(0, s)) * t;
      pos[o * 3 + 2] = p.z;
      nor[o * 3 + 1] = 1;
      uv[o * 2] = t;
      uv[o * 2 + 1] = s / repeat;
      if (col) col.set([1, 1, 1, fade!(s)], o * 4);
      o++;
      if (i < n && k < across) {
        const q = i * (across + 1) + k;
        const r = q + across + 1;
        index.push(q, q + 1, r + 1, q, r + 1, r);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setIndex(index);
  return g;
}

/**
 * A profile drawn along an edge: `shape` is its outline as [out, up] (metres out of the track from
 * the inner face, and up), from the inside foot over the top. Smooth where the outline is, sharp at
 * the ends. `pick` leaves out the pieces it says no to (for another colour's).
 */
export function swept(e: Edge, shape: readonly (readonly [number, number])[], pick: (i: number) => boolean = () => true, caps = true): THREE.BufferGeometry | null {
  const n = e.x.length;
  const m = shape.length;
  const pos: number[] = [];
  const nor: number[] = [];
  // the outline's own normals, averaged at its points
  const sn = shape.map((_, j) => {
    const a = shape[Math.max(0, j - 1)]!;
    const b = shape[Math.min(m - 1, j + 1)]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return [-dy / len, dx / len] as const;
  });
  const at = (i: number, j: number) => {
    const q = i % n;
    const [o, y] = shape[j]!;
    const [no, ny] = sn[j]!;
    return { p: [e.x[q]! + e.nx[q]! * o, y, e.z[q]! + e.nz[q]! * o], n: [e.nx[q]! * no, ny, e.nz[q]! * no] };
  };
  const tri = (a: ReturnType<typeof at>, b: ReturnType<typeof at>, c: ReturnType<typeof at>) => {
    // (wound to face along its normals, whichever side of the track it is on)
    const ux = b.p[0]! - a.p[0]!;
    const uy = b.p[1]! - a.p[1]!;
    const uz = b.p[2]! - a.p[2]!;
    const vx = c.p[0]! - a.p[0]!;
    const vy = c.p[1]! - a.p[1]!;
    const vz = c.p[2]! - a.p[2]!;
    const f = (uy * vz - uz * vy) * a.n[0]! + (uz * vx - ux * vz) * a.n[1]! + (ux * vy - uy * vx) * a.n[2]!;
    for (const q of f >= 0 ? [a, b, c] : [a, c, b]) {
      pos.push(...q.p);
      nor.push(...q.n);
    }
  };
  for (let i = 0; i < (e.closed ? n : n - 1); i++) {
    if (!pick(i)) continue;
    for (let j = 0; j < m - 1; j++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const c = at(i + 1, j + 1);
      const d = at(i, j + 1);
      tri(a, b, c);
      tri(a, c, d);
    }
  }
  if (caps && !e.closed)
    for (const i of [0, n - 1]) {
      if (!pick(Math.min(i, n - 2))) continue;
      const q = i ? n - 1 : 0;
      const k = i ? n - 2 : 1;
      const tx = e.x[q]! - e.x[k]!;
      const tz = e.z[q]! - e.z[k]!;
      const len = Math.hypot(tx, tz) || 1;
      const nn = [tx / len, 0, tz / len];
      for (let j = 1; j < m - 1; j++) tri({ ...at(i, 0), n: nn }, { ...at(i, j), n: nn }, { ...at(i, j + 1), n: nn });
    }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
