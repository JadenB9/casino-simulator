// The joiner's kit the furniture is made with (scripts/assets-furniture.mjs): shapes as loose
// triangles ("soups") that are bent, placed and merged into pieces, smooth normals split at sharp
// edges, and each piece's own ambient occlusion cast ray by ray into its vertex colours, so a
// cushion darkens into its seams and a frame under its seat without a texture of its own.
//
// Metres, y up, a piece's front at +z. UVs are metres too (u along the grain or the length), so
// one leather and one wood texture run at the same scale over every piece.

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const vec = { sub, add: add3, mul, dot, cross, len, unit };

/** A seeded generator: the same plants and the same wear every time the pack is built. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rotation (Euler, three's YXZ order) and offset as a function on points. */
function placer({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 }) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  const turn = ([a, b, c]) => {
    const a1 = a * cz - b * sz;
    const b1 = a * sz + b * cz;
    const b2 = b1 * cx - c * sx;
    const c2 = b1 * sx + c * cx;
    return [a1 * cy + c2 * sy, b2, -a1 * sy + c2 * cy];
  };
  return { turn, move: (p) => add3(turn(mul(p, s)), [x, y, z]) };
}

/** Loose triangles: positions, UVs, and (where the shape knows better than its faces) normals. */
export class Soup {
  constructor() {
    this.p = [];
    this.t = [];
    /** Normals per corner, or null to have them worked out from the faces. */
    this.n = null;
    /** Faces meeting at more than this many degrees keep a sharp edge between them. */
    this.crease = 40;
    /** A colour per corner over the part's tint, or null. */
    this.c = null;
  }

  get count() {
    return this.p.length / 3;
  }

  tri(a, b, c, ua = [0, 0], ub = [0, 0], uc = [0, 0], n = null) {
    // (a face closed to a line, as at a dome's middle, is no face)
    if (len(cross(sub(b, a), sub(c, a))) < 1e-10) return this;
    this.p.push(...a, ...b, ...c);
    this.t.push(...ua, ...ub, ...uc);
    if (n) (this.n ??= []).push(...n[0], ...n[1], ...n[2]);
    return this;
  }

  quad(a, b, c, d, ua, ub, uc, ud, n = null) {
    this.tri(a, b, c, ua, ub, uc, n && [n[0], n[1], n[2]]);
    return this.tri(a, c, d, ua, uc, ud, n && [n[0], n[2], n[3]]);
  }

  /** Several soups as one (their normals worked out first, so a seam between them stays one). */
  static join(...list) {
    const out = new Soup();
    out.n = [];
    const coloured = list.some((s) => s.c);
    if (coloured) out.c = [];
    for (const s of list.flat()) {
      const n = s.normals();
      for (const v of s.p) out.p.push(v);
      for (const v of s.t) out.t.push(v);
      for (const v of n) out.n.push(v);
      if (coloured) for (let i = 0; i < s.p.length; i++) out.c.push(s.c ? s.c[i] : 1);
    }
    return out;
  }

  at(o) {
    const { move, turn } = placer(o);
    return this.map(move, turn);
  }

  /** Every point through `f`; the normals through `turn`, or worked out again. */
  map(f, turn = null) {
    const out = new Soup();
    out.crease = this.crease;
    out.t = this.t.slice();
    out.c = this.c?.slice() ?? null;
    for (let i = 0; i < this.p.length; i += 3) out.p.push(...f([this.p[i], this.p[i + 1], this.p[i + 2]]));
    if (this.n && turn) {
      out.n = [];
      for (let i = 0; i < this.n.length; i += 3) out.n.push(...turn([this.n[i], this.n[i + 1], this.n[i + 2]]));
    }
    return out;
  }

  /** The other side of the piece: mirrored across x = 0, still facing outward. */
  mirror() {
    const out = this.map(([x, y, z]) => [-x, y, z], ([x, y, z]) => [-x, y, z]);
    return out.flip();
  }

  /** The same faces seen from their other side. */
  flip() {
    const swap = (a, k) => {
      for (let i = 0; i < a.length; i += 3 * k) for (let j = 0; j < k; j++) [a[i + k + j], a[i + 2 * k + j]] = [a[i + 2 * k + j], a[i + k + j]];
    };
    swap(this.p, 3);
    swap(this.t, 2);
    if (this.n) swap(this.n, 3);
    if (this.c) swap(this.c, 3);
    return this;
  }

  /** A closed shape turned to face outward, whichever way its maker ran round it. */
  outward() {
    let v = 0;
    for (let i = 0; i < this.p.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((o) => [this.p[i + o], this.p[i + o + 1], this.p[i + o + 2]]);
      v += dot(a, cross(b, c));
    }
    if (v < 0) {
      this.flip();
      if (this.n) this.n = this.n.map((x) => -x);
    }
    return this;
  }

  sharp(deg) {
    this.crease = deg;
    return this;
  }

  /** A colour from each corner's place: f([x, y, z], [u, v]) gives a grey or [r, g, b]. */
  paint(f) {
    const was = this.c;
    this.c = [];
    for (let i = 0; i < this.count; i++) {
      const k = f([this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]], [this.t[i * 2], this.t[i * 2 + 1]]);
      const rgb = Array.isArray(k) ? k : [k, k, k];
      for (let j = 0; j < 3; j++) this.c.push(rgb[j] * (was ? was[i * 3 + j] : 1));
    }
    return this;
  }

  /** UVs swapped, so the texture's grain (its u) runs the other way over the shape. */
  crossGrain() {
    for (let i = 0; i < this.t.length; i += 2) [this.t[i], this.t[i + 1]] = [this.t[i + 1], this.t[i]];
    return this;
  }

  /** The same shape cut from another place in the texture, so no two legs share their figure. */
  shiftUv(du, dv) {
    for (let i = 0; i < this.t.length; i += 2) {
      this.t[i] += du;
      this.t[i + 1] += dv;
    }
    return this;
  }

  /** Smooth normals, each corner averaged with the faces round its point within the crease. */
  normals() {
    if (this.n) return this.n;
    const nTri = this.p.length / 9;
    const face = [];
    for (let t = 0; t < nTri; t++) {
      const o = t * 9;
      const a = [this.p[o], this.p[o + 1], this.p[o + 2]];
      const b = [this.p[o + 3], this.p[o + 4], this.p[o + 5]];
      const c = [this.p[o + 6], this.p[o + 7], this.p[o + 8]];
      face.push(cross(sub(b, a), sub(c, a))); // its length is twice the area: the average's weight
    }
    const at = new Map();
    const key = (i) => `${Math.round(this.p[i * 3] * 2e4)},${Math.round(this.p[i * 3 + 1] * 2e4)},${Math.round(this.p[i * 3 + 2] * 2e4)}`;
    for (let i = 0; i < nTri * 3; i++) {
      const k = key(i);
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(Math.floor(i / 3));
    }
    const limit = Math.cos((this.crease * Math.PI) / 180);
    const units = face.map(unit);
    const out = [];
    for (let i = 0; i < nTri * 3; i++) {
      const t = Math.floor(i / 3);
      let n = [0, 0, 0];
      for (const o of at.get(key(i))) if (dot(units[o], units[t]) >= limit) n = add3(n, face[o]);
      out.push(...unit(n));
    }
    this.n = out;
    return out;
  }
}

// --- shapes ---------------------------------------------------------------------------------------

/**
 * A surface from a function of (u, v) in 0..1, `nu` by `nv` cells. `uv(u, v)` gives its texture
 * coordinates; without one they are the distances run along the surface. Each cell is split along
 * whichever diagonal lies closer to the true surface, so creases that cross cells stay creases.
 */
export function grid(nu, nv, f, { uv = null, us = null, vs = null } = {}) {
  const U = us ?? Array.from({ length: nu + 1 }, (_, i) => i / nu);
  const V = vs ?? Array.from({ length: nv + 1 }, (_, j) => j / nv);
  const P = V.map((v) => U.map((u) => f(u, v)));
  let T;
  if (uv) T = V.map((v) => U.map((u) => uv(u, v)));
  else {
    const mid = P[Math.floor(V.length / 2)];
    const run = [0];
    for (let i = 1; i < mid.length; i++) run.push(run[i - 1] + len(sub(mid[i], mid[i - 1])));
    const side = P.map((row) => row[Math.floor(U.length / 2)]);
    const rise = [0];
    for (let j = 1; j < side.length; j++) rise.push(rise[j - 1] + len(sub(side[j], side[j - 1])));
    T = V.map((_, j) => U.map((_, i) => [run[i], rise[j]]));
  }
  const s = new Soup();
  for (let j = 0; j + 1 < V.length; j++) {
    for (let i = 0; i + 1 < U.length; i++) {
      const [a, b, c, d] = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]];
      const [ua, ub, uc, ud] = [T[j][i], T[j][i + 1], T[j + 1][i + 1], T[j + 1][i]];
      const m = f((U[i] + U[i + 1]) / 2, (V[j] + V[j + 1]) / 2);
      const ac = len(sub(mul(add3(a, c), 0.5), m));
      const bd = len(sub(mul(add3(b, d), 0.5), m));
      if (ac <= bd + 1e-9) s.tri(a, b, c, ua, ub, uc).tri(a, c, d, ua, uc, ud);
      else s.tri(a, b, d, ua, ub, ud).tri(b, c, d, ub, uc, ud);
    }
  }
  return s;
}

/** A profile ([r, y] from the bottom up its outside) turned round the y axis. */
export function lathe(profile, seg = 24, { grain = 'round', crease = 40 } = {}) {
  const s = new Soup();
  s.crease = crease;
  const rise = [0];
  for (let j = 1; j < profile.length; j++) rise.push(rise[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  const R = Math.max(...profile.map((p) => p[0]));
  const at = (i, j) => {
    const a = (i / seg) * TAU;
    return [Math.sin(a) * profile[j][0], profile[j][1], Math.cos(a) * profile[j][0]];
  };
  const uv = (i, j) => (grain === 'round' ? [(i / seg) * TAU * R, rise[j]] : [rise[j], (i / seg) * TAU * R]);
  for (let j = 0; j + 1 < profile.length; j++) for (let i = 0; i < seg; i++) s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1));
  return s;
}

/** A box with its edges eased by `b`: flat faces, the easing shaded as a round. */
export function box(w, h, d, b = 0.004) {
  const s = new Soup();
  s.n = [];
  const half = [w / 2, h / 2, d / 2];
  const e = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  const inner = half.map((x) => x - e);
  // the grain runs along the longest side
  const grain = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
  const corner = (axis, sign, su, sv, au, av) => {
    const p = [0, 0, 0];
    p[axis] = sign * half[axis];
    p[au] = su * inner[au];
    p[av] = sv * inner[av];
    return p;
  };
  const uvOf = (p, au, av) => (av === grain ? [p[av], p[au]] : [p[au], p[av]]);
  const N = (axis, sign) => [0, 0, 0].map((_, i) => (i === axis ? sign : 0));
  for (let axis = 0; axis < 3; axis++) {
    const au = (axis + 1) % 3;
    const av = (axis + 2) % 3;
    for (const sign of [-1, 1]) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, k]) => corner(axis, sign, a * sign, k, au, av));
      const n = N(axis, sign);
      s.quad(...c, ...c.map((p) => uvOf(p, au, av)), [n, n, n, n]);
    }
  }
  if (e <= 0) return s;
  // the twelve eased edges, each between two faces and carrying a face's normal at either side
  for (let axis = 0; axis < 3; axis++) {
    const a1 = (axis + 1) % 3;
    const a2 = (axis + 2) % 3;
    for (const s1 of [-1, 1]) {
      for (const s2 of [-1, 1]) {
        const at = (end, on) => {
          const p = [0, 0, 0];
          p[axis] = end * inner[axis];
          p[a1] = s1 * (on === 1 ? half[a1] : inner[a1]);
          p[a2] = s2 * (on === 2 ? half[a2] : inner[a2]);
          return p;
        };
        const q = [at(-1, 1), at(1, 1), at(1, 2), at(-1, 2)];
        const n1 = N(a1, s1);
        const n2 = N(a2, s2);
        const uv = (p, on) => (axis === grain ? [p[axis], (on === 1 ? p[a2] : p[a1])] : [on === 1 ? p[a2] : p[a1], p[axis]]);
        const T = [uv(q[0], 1), uv(q[1], 1), uv(q[2], 1), uv(q[3], 1)];
        const front = s1 * s2 > 0;
        if (front) s.quad(q[0], q[3], q[2], q[1], T[0], T[3], T[2], T[1], [n1, n2, n2, n1]);
        else s.quad(q[0], q[1], q[2], q[3], T[0], T[1], T[2], T[3], [n1, n1, n2, n2]);
      }
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const a = [sx * half[0], sy * inner[1], sz * inner[2]];
        const c = [sx * inner[0], sy * half[1], sz * inner[2]];
        const g = [sx * inner[0], sy * inner[1], sz * half[2]];
        const n = [N(0, sx), N(1, sy), N(2, sz)];
        const t = [a, c, g].map((p) => [p[0], p[1]]);
        if (sx * sy * sz > 0) s.tri(a, c, g, ...t, n);
        else s.tri(a, g, c, t[0], t[2], t[1], [n[0], n[2], n[1]]);
      }
    }
  }
  return s;
}

/**
 * A section swept along a path. `section(t)` gives the outline at t (0..1 along the path) as [side,
 * up] pairs run round it; the frame starts from `up` and turns no more than the path makes it.
 */
export function sweep(path, section, { closed = false, caps = true, up = [0, 1, 0], crease = 50, fixed = false } = {}) {
  const n = path.length;
  const tan = path.map((_, i) => {
    const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    return unit(sub(b, a));
  });
  const frames = [];
  // (a path that sets off straight along `up` takes its bearings from x instead)
  if (len(cross(up, tan[0])) < 1e-4) up = [1, 0, 0];
  let nrm = unit(sub(up, mul(tan[0], dot(up, tan[0]))));
  for (let i = 0; i < n; i++) {
    if (fixed) nrm = unit(sub(up, mul(tan[i], dot(up, tan[i]))));
    else nrm = unit(sub(nrm, mul(tan[i], dot(nrm, tan[i]))));
    frames.push([cross(tan[i], nrm), nrm]);
  }
  const run = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + len(sub(path[i % n], path[i - 1])));
  const ring = path.map((p, i) => section(n === 1 ? 0 : i / (n - 1)).map(([a, b]) => add3(p, add3(mul(frames[i][0], a), mul(frames[i][1], b)))));
  const m = ring[0].length;
  const round = ring.map((r) => {
    const o = [0];
    for (let k = 1; k <= m; k++) o.push(o[k - 1] + len(sub(r[k % m], r[k - 1])));
    return o;
  });
  const s = new Soup();
  s.crease = crease;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const i2 = (i + 1) % n;
    for (let k = 0; k < m; k++) {
      const k2 = (k + 1) % m;
      s.quad(ring[i][k], ring[i2][k], ring[i2][k2], ring[i][k2], [run[i], round[i][k]], [run[i + 1], round[i2][k]], [run[i + 1], round[i2][k + 1]], [run[i], round[i][k + 1]]);
    }
  }
  if (!closed && caps) {
    for (const [r, e] of [[ring[0], 0], [ring[n - 1], 1]]) {
      const c = mul(r.reduce(add3, [0, 0, 0]), 1 / m);
      for (let k = 0; k < m; k++) {
        const [a, b] = e ? [r[k], r[(k + 1) % m]] : [r[(k + 1) % m], r[k]];
        s.tri(c, b, a, [c[0], c[2]], [b[0], b[2]], [a[0], a[2]]);
      }
    }
  }
  return s.outward();
}

export const circle = (r, seg = 8, turn = 0) => Array.from({ length: seg }, (_, k) => [Math.cos((k / seg) * TAU + turn) * r, Math.sin((k / seg) * TAU + turn) * r]);
/** A w by h rectangle with its corners rounded by r, `n` steps a corner, as a section. */
export function roundRect(w, h, r, n = 2) {
  const out = [];
  const q = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4);
  for (const [sx, sy, a0] of [[1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI]]) {
    for (let k = 0; k <= n; k++) {
      const a = a0 + (k / n) * (Math.PI / 2);
      out.push([sx * (w / 2 - q) + Math.cos(a) * q, sy * (h / 2 - q) + Math.sin(a) * q]);
    }
  }
  return out;
}
export const tube = (path, r, seg = 8, o = {}) => sweep(path, typeof r === 'function' ? (t) => circle(r(t), seg) : () => circle(r, seg), { crease: 80, ...o });
export const rod = (a, b, r, seg = 8, o = {}) => tube([a, b], r, seg, o);

/** A smooth curve through points (Catmull-Rom), `n` steps between each two. */
export function curve(pts, n = 6, closed = false) {
  const out = [];
  const m = pts.length;
  const at = (i) => (closed ? pts[(i + m) % m] : pts[clamp(i, 0, m - 1)]);
  const segs = closed ? m : m - 1;
  for (let i = 0; i < segs; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  if (!closed) out.push(pts[m - 1].slice());
  return out;
}

/** A plan outline: a rounded rectangle (w by d, corners r) drawn in by `inset`, `n` steps a corner. */
export const rectPlan = (w, d, r, n = 5, along = 3) => (inset) => {
  const a = w / 2 - inset;
  const b = d / 2 - inset;
  const q = clamp(r - inset, 0.0015, Math.min(a, b) - 1e-4);
  const out = [];
  const corners = [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, 1.5 * Math.PI]];
  corners.forEach(([sx, sz, a0], c) => {
    for (let k = 0; k <= n; k++) {
      const t = a0 + (k / n) * (Math.PI / 2);
      out.push([sx * (a - q) + Math.cos(t) * q, sz * (b - q) + Math.sin(t) * q]);
    }
    // the straight to the next corner, in steps, so what's bent afterwards bends smoothly
    const [nx, nz, na] = corners[(c + 1) % 4];
    const from = out[out.length - 1];
    const to = [nx * (a - q) + Math.cos(na) * q, nz * (b - q) + Math.sin(na) * q];
    for (let k = 1; k < along; k++) out.push([lerp(from[0], to[0], k / along), lerp(from[1], to[1], k / along)]);
  });
  return out;
};
export const roundPlan = (r, seg = 28) => (inset) => Array.from({ length: seg }, (_, k) => [Math.cos((k / seg) * TAU) * (r - inset), Math.sin((k / seg) * TAU) * (r - inset)]);

/**
 * A plan outline stacked up a profile and closed over its top (and its bottom): cushions, table
 * tops, plinths. The profile's steps are [inset, y]; `crown` closes the top in `rings` steps, the
 * height over the last step from crown(k), k the share of the way in from the edge (0) to the
 * middle (1). UVs lie flat on the top and run down the sides.
 */
export function loft(plan, profile, { crown = () => 0, rings = 4, bottom = false, crease = 45 } = {}) {
  const s = new Soup();
  s.crease = crease;
  const rows = profile.map(([inset, y]) => plan(inset).map(([x, z]) => [x, y, z]));
  const n = rows[0].length;
  const [topIn, topY] = profile[profile.length - 1];
  const edge = plan(topIn);
  for (let k = 1; k <= rings; k++) {
    const t = k / rings;
    rows.push(edge.map(([x, z]) => [x * (1 - t), topY + crown(t, x * (1 - t), z * (1 - t)), z * (1 - t)]));
  }
  // round the outline for the sides' u, down it for their v; the top is mapped from above
  const round = [0];
  const first = rows[profile.length - 1];
  for (let i = 1; i <= n; i++) round.push(round[i - 1] + len(sub(first[i % n], first[i - 1])));
  const down = [0];
  for (let j = 1; j < profile.length; j++) down.push(down[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  for (let j = 0; j + 1 < rows.length; j++) {
    const top = j >= profile.length - 1;
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;
      const [a, b, c, d] = [rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]];
      const T = top ? [a, b, c, d].map((p) => [p[0], p[2]]) : [[round[i], down[j]], [round[i + 1], down[j]], [round[i + 1], down[j + 1]], [round[i], down[j + 1]]];
      s.quad(b, a, d, c, T[1], T[0], T[3], T[2]);
    }
  }
  if (bottom) {
    const y = rows[0][0][1];
    for (let i = 0; i < n; i++) {
      const [a, b] = [rows[0][i], rows[0][(i + 1) % n]];
      s.tri([0, y, 0], a, b, [0, 0], [a[0], a[2]], [b[0], b[2]]);
    }
  }
  return s;
}

/** Piping: a cord sewn round a plan outline at height y. */
export const piping = (plan, inset, y, r = 0.0045, seg = 6, bend = null) =>
  tube(
    plan(inset).map(([x, z]) => (bend ? bend([x, y, z]) : [x, y, z])),
    r,
    seg,
    { closed: true },
  );

/** A row of upholstery tacks: domed heads `gap` apart along a path, each facing `out(point)`. */
export function tacks(path, gap, r, out, closed = false, sides = 6) {
  const run = [0];
  const n = path.length;
  const m = closed ? n + 1 : n;
  for (let i = 1; i < m; i++) run.push(run[i - 1] + len(sub(path[i % n], path[i - 1])));
  const total = run[m - 1];
  const count = Math.max(2, Math.round(total / gap));
  const s = new Soup();
  s.n = [];
  for (let k = 0; k < count + (closed ? 0 : 1); k++) {
    const at = (k / count) * total;
    let i = 1;
    while (i < m - 1 && run[i] < at) i++;
    const t = (at - run[i - 1]) / (run[i] - run[i - 1] || 1);
    const p = add3(mul(path[i - 1], 1 - t), mul(path[i % n], t));
    const o = unit(out(p));
    const a = unit(cross(Math.abs(o[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], o));
    const b = cross(o, a);
    const tip = add3(p, mul(o, r * 0.62));
    const rim = Array.from({ length: sides }, (_, q) => {
      const g = (q / sides) * TAU;
      const d = add3(mul(a, Math.cos(g)), mul(b, Math.sin(g)));
      return { p: add3(p, mul(d, r)), n: unit(add3(mul(d, 0.85), mul(o, 0.5))) };
    });
    for (let q = 0; q < sides; q++) {
      const [c, d] = [rim[q], rim[(q + 1) % sides]];
      s.tri(tip, c.p, d.p, [0, 0], [r, 0], [0, r], [o, c.n, d.n]);
    }
  }
  return s;
}

/**
 * Deep buttoning over a panel: how far the surface stands out at (x, y) on a lattice of buttons `a`
 * apart across and `b` between rows, every other row half a step over. Pleats run from button to
 * button round each diamond, deepest at the buttons.
 */
export function buttoned(a, b, depth, { ox = 0, oy = 0, pleat = 0.5 } = {}) {
  return (x, y) => {
    const X = (x - ox) / a;
    const Y = (y - oy) / (2 * b);
    const u = X + Y;
    const v = X - Y;
    const fu = Math.abs(Math.sin(Math.PI * u));
    const fv = Math.abs(Math.sin(Math.PI * v));
    // full in the diamond's middle, a pleat along its sides that lifts a little between its buttons
    const dome = Math.sqrt(Math.sqrt(fu * fv));
    const side = pleat * Math.sqrt(Math.max(fu, fv));
    return depth * (dome * (1 - side * 0.5) + side * 0.5);
  };
}
/** The buttons themselves on a panel w by h centred on its origin, inset from its edges. */
export function buttonsOn(a, b, w, h, { ox = 0, oy = 0 } = {}) {
  const out = [];
  for (let j = -20; j <= 20; j++) {
    for (let i = -40; i <= 40; i++) {
      const x = ox + (i + (((j % 2) + 2) % 2) / 2) * a;
      const y = oy + j * b;
      if (Math.abs(x) < w / 2 && Math.abs(y) < h / 2) out.push([x, y]);
    }
  }
  return out;
}

// --- a piece ----------------------------------------------------------------------------------------

/** A piece of furniture: soups by material, then one vertex list a material with its light baked in. */
export class Piece {
  constructor(name) {
    this.name = name;
    this.parts = new Map();
  }

  /** Add soups in a material; `tint` darkens or colours them over it ([r, g, b] or a grey). */
  add(mat, soups, tint = 1) {
    const t = Array.isArray(tint) ? tint : [tint, tint, tint];
    for (const s of [soups].flat(3)) {
      if (!s) continue;
      const n = s.normals();
      if (!this.parts.has(mat)) this.parts.set(mat, { p: [], n: [], t: [], c: [] });
      const to = this.parts.get(mat);
      for (const v of s.p) to.p.push(v);
      for (const v of n) to.n.push(v);
      for (const v of s.t) to.t.push(v);
      for (let i = 0; i < s.p.length; i++) to.c.push(t[i % 3] * (s.c ? s.c[i] : 1));
    }
    return this;
  }

  get triangles() {
    let n = 0;
    for (const s of this.parts.values()) n += s.p.length / 9;
    return n;
  }

  bounds() {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const s of this.parts.values())
      for (let i = 0; i < s.p.length; i++) {
        min[i % 3] = Math.min(min[i % 3], s.p[i]);
        max[i % 3] = Math.max(max[i % 3], s.p[i]);
      }
    return { min, max };
  }

  /**
   * Bake the piece's own shade into its colours: from each corner, rays over the hemisphere round
   * its normal, stopped by the piece itself or (with `floor`) the ground under it. `reach` is how
   * far a neighbour still shades; `least` the darkest a corner goes; `skip` materials neither
   * shade nor are shaded (glass, light).
   */
  shade({ rays = 64, reach = 0.35, least = 0.22, power = 1.15, floor = true, skip = [] } = {}) {
    const tris = [];
    for (const [mat, s] of this.parts) if (!skip.includes(mat)) for (let i = 0; i < s.p.length; i += 9) tris.push(s.p.slice(i, i + 9));
    const bvh = new Bvh(tris);
    const dirs = hemisphere(rays);
    for (const [mat, s] of this.parts) {
      if (skip.includes(mat)) continue;
      const done = new Map();
      for (let i = 0; i < s.p.length; i += 3) {
        const p = [s.p[i], s.p[i + 1], s.p[i + 2]];
        const n = [s.n[i], s.n[i + 1], s.n[i + 2]];
        const key = `${p.map((v) => Math.round(v * 5000))}|${n.map((v) => Math.round(v * 20))}`;
        let k = done.get(key);
        if (k === undefined) {
          const a = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
          const b = cross(n, a);
          const from = add3(p, mul(n, 0.0012));
          let open = 0;
          for (const [dx, dy, dz] of dirs) {
            const d = [a[0] * dx + b[0] * dy + n[0] * dz, a[1] * dx + b[1] * dy + n[1] * dz, a[2] * dx + b[2] * dy + n[2] * dz];
            let hit = bvh.cast(from, d, reach);
            if (floor && d[1] < -1e-3) hit = Math.min(hit, from[1] / -d[1]);
            // the nearer the neighbour, the darker: past `reach` it's open
            open += hit >= reach ? 1 : (hit / reach) ** 0.8;
          }
          k = lerp(least, 1, (open / dirs.length) ** power);
          done.set(key, k);
        }
        for (let c = 0; c < 3; c++) s.c[i + c] *= k;
      }
    }
    return this;
  }
}

/** Directions spread over the hemisphere round +z, more of them near it (cosine weighted). */
export function hemisphere(n) {
  return Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / n);
    const a = i * 2.399963;
    return [Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)];
  });
}

/** Triangles in a tree of boxes, for the nearest hit along a ray. */
export class Bvh {
  constructor(tris) {
    this.t = tris;
    const items = tris.map((t, i) => {
      const min = [Math.min(t[0], t[3], t[6]), Math.min(t[1], t[4], t[7]), Math.min(t[2], t[5], t[8])];
      const max = [Math.max(t[0], t[3], t[6]), Math.max(t[1], t[4], t[7]), Math.max(t[2], t[5], t[8])];
      return { i, min, max, mid: min.map((v, k) => (v + max[k]) / 2) };
    });
    this.root = this.build(items);
  }

  build(items) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const it of items)
      for (let k = 0; k < 3; k++) {
        if (it.min[k] < min[k]) min[k] = it.min[k];
        if (it.max[k] > max[k]) max[k] = it.max[k];
      }
    if (items.length <= 6) return { min, max, leaf: items.map((x) => x.i) };
    const size = max.map((v, k) => v - min[k]);
    const axis = size.indexOf(Math.max(...size));
    items.sort((a, b) => a.mid[axis] - b.mid[axis]);
    const h = items.length >> 1;
    return { min, max, a: this.build(items.slice(0, h)), b: this.build(items.slice(h)) };
  }

  cast(o, d, far) {
    const inv = [1 / (d[0] || 1e-12), 1 / (d[1] || 1e-12), 1 / (d[2] || 1e-12)];
    const stack = [this.root];
    let best = far;
    while (stack.length) {
      const nd = stack.pop();
      let t0 = 0;
      let t1 = best;
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        let a = (nd.min[k] - o[k]) * inv[k];
        let b = (nd.max[k] - o[k]) * inv[k];
        if (a > b) [a, b] = [b, a];
        if (a > t0) t0 = a;
        if (b < t1) t1 = b;
      }
      if (t0 > t1) continue;
      if (!nd.leaf) {
        stack.push(nd.a, nd.b);
        continue;
      }
      for (const i of nd.leaf) {
        const t = this.t[i];
        const e1x = t[3] - t[0], e1y = t[4] - t[1], e1z = t[5] - t[2];
        const e2x = t[6] - t[0], e2y = t[7] - t[1], e2z = t[8] - t[2];
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-14 && det < 1e-14) continue;
        const f = 1 / det;
        const sx = o[0] - t[0], sy = o[1] - t[1], sz = o[2] - t[2];
        const u = (sx * px + sy * py + sz * pz) * f;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) * f;
        if (v < 0 || u + v > 1) continue;
        const h = (e2x * qx + e2y * qy + e2z * qz) * f;
        if (h > 1e-5 && h < best) best = h;
      }
    }
    return best;
  }
}
