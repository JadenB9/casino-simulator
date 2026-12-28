// What the home pack's makers use besides the furniture's own kit (../kit.mjs): soft things
// (cushions, pillows, cloth), joinery (panelled doors, handles, turned legs), a sculptor's lump
// (a signed distance turned to triangles), and `Item`: a piece that can stand others of the pack in
// itself (six of one chair round a table), each stored once however often it's placed.
//
// Colours are the corners' own: one wood, one metal and one cloth serve every piece, tinted. The
// fourth number of a corner's colour is how much light it gives of its own (0 for none): `glow`.

import { Bvh, Piece, Soup, TAU, box, circle, clamp, curve, grid, hemisphere, lathe, lerp, loft, rectPlan, rng, roundRect, smooth, sweep, tube, vec } from '../kit.mjs';
import { linear } from '../green.mjs';

export { Soup, TAU, box, circle, clamp, curve, grid, lathe, lerp, linear, loft, rectPlan, rng, roundRect, smooth, sweep, tube, vec };
export { buttoned, buttonsOn, piping, rod, roundPlan, tacks } from '../kit.mjs';

const { add, sub, mul, cross, unit, len } = vec;

/** Metals and paints by name, linear, to tint the pack's few materials with. */
export const HUE = Object.fromEntries(
  Object.entries({
    chrome: '#e8edf2', steel: '#b9c0c9', brass: '#dcc084', gold: '#eccb80', copper: '#dba588', bronze: '#8d6c46', iron: '#3c3c3e', gun: '#5a5d62',
    black: '#0d0d0e', ink: '#17171a', char: '#2a2a2c', white: '#f0eee8', ivory: '#e9e1cf', bone: '#d8ccb4', cream: '#e6d9be',
    emerald: '#1c4034', crimson: '#5e1420', oxblood: '#5a1214', cognac: '#6b4126', red: '#a81a1c', navy: '#1b2a52', indigo: '#2a3566', teal: '#1f6a70',
    oatmeal: '#cfc1a6', linen: '#ece5d8', grey: '#8b8d90', slate: '#565a60', dusk: '#3c4048', sage: '#7d8a70', terra: '#a5654a', stone: '#a89f92',
    oak: '#ffffff', walnut: '#ffffff', pink: '#ff4fb0', amber: '#ffb65a', lamp: '#ffd9a2', day: '#fff2e0', blue: '#4aa8ff', lime: '#a8ff5a',
  }).map(([k, v]) => [k, linear(v)]),
);
/** f at n even steps from 0 to 1. */
export const steps = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
export const dim = (c, k) => c.map((v) => v * k);
export const mixed = (a, b, t) => (typeof a === 'number' ? lerp(a, b, t) : a.map((v, i) => lerp(v, b[i], t)));

// --- a piece that holds others ----------------------------------------------------------------------

/** Materials that neither shade nor are shaded: glass, light, the floor's shadow itself. */
const CLEAR = /^(glass|crystal|flame|water|shadow|smoke|screen|fish)/;

/** Materials drawn from behind too (look.ts). */
const TWO_SIDED = /^(leaf|shade)/;

export class Item extends Piece {
  constructor(name) {
    super(name);
    /** Other pieces standing in this one: { name, x, y, z, rx, ry, rz, s, tint }. */
    this.kids = [];
  }

  /** Soups in a material, in a colour (`HUE.brass`, a grey), giving off `glow` (0..1) light of their own. */
  add(mat, soups, tint = 1, glow = 0) {
    super.add(mat, soups, tint);
    const p = this.parts.get(mat);
    if (!p) return this;
    p.a ??= [];
    while (p.a.length < p.p.length / 3) p.a.push(glow);
    return this;
  }

  /** Stand another piece of the pack in this one. */
  place(name, at = {}, tint = null) {
    this.kids.push({ name, tint, ...at });
    return this;
  }

  /** Every opaque triangle, its placed pieces' too (`lib`: the pieces made so far, by name). */
  solids(lib, out = []) {
    for (const [mat, s] of this.parts) if (!CLEAR.test(mat)) for (let i = 0; i < s.p.length; i += 9) out.push(s.p.slice(i, i + 9));
    for (const k of this.kids) {
      const kid = lib.get(k.name);
      if (!kid) throw new Error(`${this.name} holds "${k.name}", which isn't made yet`);
      const m = turner(k);
      for (const t of kid.solids(lib)) {
        const q = [];
        for (let i = 0; i < 9; i += 3) q.push(...m([t[i], t[i + 1], t[i + 2]]));
        out.push(q);
      }
    }
    return out;
  }

  /**
   * Bake the shade: each corner's open sky among the piece and all it holds, and (with `ground`) the
   * shadow it stands in, a patch of the floor darkened by what's over it.
   */
  finish(d, lib, { reach = 0.4, rays = d ? 56 : 28, least = 0.2, power = 1.1, floor = true, ground = true, room = 0.35, far = 1.1, dark = 0.8, cell = 0.06, y = 0.024, top = Infinity } = {}) {
    const tris = this.solids(lib);
    if (!tris.length) return this;
    const bvh = new Bvh(tris);
    const dirs = hemisphere(rays);
    for (const [mat, s] of this.parts) {
      if (CLEAR.test(mat)) continue;
      const done = new Map();
      const seen = [];
      for (let i = 0; i < s.p.length; i += 3) {
        const p = [s.p[i], s.p[i + 1], s.p[i + 2]];
        const n = [s.n[i], s.n[i + 1], s.n[i + 2]];
        const key = `${p.map((v) => Math.round(v * 5000))}|${n.map((v) => Math.round(v * 20))}`;
        let k = done.get(key);
        if (k === undefined) {
          k = open(bvh, dirs, add(p, mul(n, 0.0015)), n, reach, floor);
          done.set(key, k);
        }
        seen.push(k);
        k = lerp(least, 1, k ** power);
        // what shines isn't dimmed
        const g = s.a?.[i / 3] ?? 0;
        for (let c = 0; c < 3; c++) s.c[i + c] *= lerp(k, 1, clamp(g * 3));
      }
      if (!TWO_SIDED.test(mat)) this.unseen(s, seen, (p, n) => open(bvh, dirs, add(p, mul(n, 0.0015)), n, reach, floor));
    }
    if (ground) this.shadow(d, bvh, { room, far, dark, cell, y, top });
    return this;
  }

  /** Leave out the triangles nobody can see: the backs of what's fixed flat to something, feet on the floor. */
  unseen(s, seen, sky) {
    const none = 0.03;
    const keep = [];
    for (let i = 0; i < seen.length; i += 3) {
      let hid = Math.max(seen[i], seen[i + 1], seen[i + 2]) < none;
      if (hid) {
        const at = (k) => s.p.slice((i + k) * 3, (i + k) * 3 + 3);
        const [a, b, c] = [at(0), at(1), at(2)];
        const n = unit(add(add(s.n.slice(i * 3, i * 3 + 3), s.n.slice(i * 3 + 3, i * 3 + 6)), s.n.slice(i * 3 + 6, i * 3 + 9)));
        const mix = (u, v, w) => [0, 1, 2].map((k) => a[k] * u + b[k] * v + c[k] * w);
        hid = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7]].every((q) => sky(mix(...q), n) < none);
      }
      if (!hid) keep.push(i);
    }
    if (keep.length * 3 === seen.length) return;
    for (const [k, w] of [['p', 3], ['n', 3], ['c', 3], ['t', 2], ['a', 1]]) if (s[k]) s[k] = keep.flatMap((i) => s[k].slice(i * w, (i + 3) * w));
  }

  /** The floor under the piece, as dark as the piece keeps the room's light from it. */
  shadow(d, bvh, { room, far, dark, cell, y, top }) {
    const { min, max } = bvh.root;
    const step = d ? cell : cell * 1.8;
    const [x0, x1, z0, z1] = [min[0] - room, max[0] + room, min[2] - room, max[2] + room];
    const nx = Math.min(72, Math.ceil((x1 - x0) / step));
    const nz = Math.min(72, Math.ceil((z1 - z0) / step));
    const dirs = hemisphere(d ? 72 : 48);
    const up = [0, 1, 0];
    const at = [];
    for (let j = 0; j <= nz; j++) {
      at.push([]);
      for (let i = 0; i <= nx; i++) {
        const x = lerp(x0, x1, i / nx);
        const z = lerp(z0, z1, j / nz);
        // (`room` under nothing: the piece is a room, its floor shaded right up to its walls)
        const edge = room < 0 ? 1 : Math.min(1, Math.min(i, nx - i) / 2, Math.min(j, nz - j) / 2);
        const k = edge <= 0 || min[1] > top ? 0 : (1 - open(bvh, dirs, [x, 0.001, z], up, far, false)) * edge;
        at[j].push({ p: [x, y, z], k: clamp(k * 1.25 - 0.04) * dark });
      }
    }
    // where the shade runs even the cells are drawn together, up to eight a side
    const least = d ? 0.012 : 0.03;
    const even = (i, j, n) => {
      const [a, b, c, e] = [at[j][i].k, at[j + n][i].k, at[j + n][i + n].k, at[j][i + n].k];
      for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) if (Math.abs(lerp(lerp(a, e, u / n), lerp(b, c, u / n), v / n) - at[j + v][i + u].k) > least) return false;
      return true;
    };
    const blocks = [];
    const split = (i, j, n) => {
      if (i >= nx || j >= nz) return;
      if (n === 1 || (i + n <= nx && j + n <= nz && even(i, j, n))) return void blocks.push([i, j, n]);
      const h = n / 2;
      for (const [u, v] of [[0, 0], [h, 0], [0, h], [h, h]]) split(i + u, j + v, h);
    };
    for (let j = 0; j < nz; j += 8) for (let i = 0; i < nx; i += 8) split(i, j, 8);
    const corner = new Set(blocks.flatMap(([i, j, n]) => [[i, j], [i + n, j], [i, j + n], [i + n, j + n]].map(([u, v]) => v * 1000 + u)));
    const s = { p: [], n: [], t: [], c: [], a: [] };
    for (const [i, j, n] of blocks) {
      // round its edge, through any corner of a smaller neighbour (or there'd be hairline gaps)
      const ring = [];
      for (const [u, v, du, dv] of [[0, 0, 0, 1], [0, n, 1, 0], [n, n, 0, -1], [n, 0, -1, 0]]) {
        for (let k = 0; k < n; k++) {
          const [x, z] = [i + u + du * k, j + v + dv * k];
          if (k === 0 || corner.has(z * 1000 + x)) ring.push(at[z][x]);
        }
      }
      if (ring.reduce((t, v) => t + v.k, 0) < 0.02 && (n === 1 || at[j + n / 2][i + n / 2].k < 0.01)) continue;
      const tris = [];
      if (ring.length === 4) {
        const [a, b, c, e] = ring;
        tris.push(...(Math.abs(a.k - c.k) < Math.abs(b.k - e.k) ? [a, b, c, a, c, e] : [a, b, e, b, c, e]));
      } else {
        const mid = at[j + n / 2][i + n / 2];
        ring.forEach((v, k) => tris.push(mid, v, ring[(k + 1) % ring.length]));
      }
      for (const v of tris) {
        s.p.push(...v.p);
        s.n.push(0, 1, 0);
        s.t.push(0, 0);
        s.c.push(0, 0, 0);
        s.a.push(v.k);
      }
    }
    if (s.p.length) this.parts.set('shadow', s);
  }
}

/** How open the hemisphere round `n` is from `p`: 1 with nothing near. */
function open(bvh, dirs, p, n, reach, floor) {
  const a = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
  const b = cross(n, a);
  let sum = 0;
  for (const [dx, dy, dz] of dirs) {
    const d = [a[0] * dx + b[0] * dy + n[0] * dz, a[1] * dx + b[1] * dy + n[1] * dz, a[2] * dx + b[2] * dy + n[2] * dz];
    let hit = bvh.cast(p, d, reach);
    if (floor && d[1] < -1e-3) hit = Math.min(hit, Math.max(0, p[1]) / -d[1]);
    sum += hit >= reach ? 1 : (hit / reach) ** 0.8;
  }
  return sum / dirs.length;
}

/** A placed piece's points in its holder. */
function turner({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 }) {
  const one = new Soup();
  return (p) => {
    one.p = p;
    one.t = [0, 0];
    one.n = null;
    one.c = null;
    return one.at({ x, y, z, rx, ry, rz, s }).p;
  };
}

// --- noise --------------------------------------------------------------------------------------------

const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise in -1..1 at a point, one lump a unit. */
export function noise(x, y = 0, z = 0) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = [x - i, y - j, z - k].map((t) => t * t * t * (t * (t * 6 - 15) + 10));
  let v = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) v += hash(i + a, j + b, k + c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]);
  return v * 2 - 1;
}
export const fbm = (x, y, z = 0, n = 3) => {
  let [v, a, t] = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    v += noise(x * 2 ** i + i * 17.3, y * 2 ** i, z * 2 ** i) * a;
    t += a;
    a *= 0.5;
  }
  return v / t;
};

/** A shape pushed about by noise, `amp` metres, a lump every `size`: the unevenness of stuffed cloth. */
export function rumple(s, amp, size, seed = 0, by = [1, 1, 1]) {
  const o = seed * 7.13;
  const out = s.map(([x, y, z]) => {
    const [a, b, c] = [x / size + o, y / size, z / size - o];
    return [x + noise(a, b, c) * amp * by[0], y + noise(a + 31, b, c) * amp * by[1], z + noise(a, b + 57, c) * amp * by[2]];
  });
  return out;
}

// --- soft things -----------------------------------------------------------------------------------------

/**
 * A box cushion lying flat, its middle on the origin's plane: w across, d deep, h thick at the
 * edges, crowned `crown` over its middle, dented by `sag` where people sit, rounded `r` at the edges
 * and `corner` at the corners. With `welt`, a piped seam round both edges.
 */
export function cushion(w, d, h, { r = 0.035, corner = 0.05, crown = 0.03, sag = 0.012, amp = 0.003, size = 0.16, seed = 1, fine = 1, bulge = 0.008, welt = 0 } = {}) {
  const plan = rectPlan(w, d, corner, Math.max(2, Math.round(4 * fine)), Math.max(2, Math.round(7 * fine)));
  const steps = Math.max(2, Math.round(4 * fine));
  const prof = [];
  for (let k = 0; k <= steps; k++) {
    const a = (k / steps) * (Math.PI / 2);
    prof.push([r * (1 - Math.sin(a)), r * (1 - Math.cos(a))]);
  }
  const mids = fine > 0.6 ? [0.5] : [];
  for (const m of mids) prof.push([-bulge, lerp(r, h - r, m)]);
  for (let k = 0; k <= steps; k++) {
    const a = (k / steps) * (Math.PI / 2);
    prof.push([r * (1 - Math.cos(a)), h - r + r * Math.sin(a)]);
  }
  // it rises off its edge steeply and lies nearly flat in the middle, as smooth across its corners
  const off = (v, half) => Math.max(0, 1 - (v / (half - r)) ** 2);
  const up = (t, x, z) => crown * (off(x, w / 2) * off(z, d / 2)) ** 0.55 - sag * Math.exp(-((x / (w * 0.3)) ** 2 + ((z - d * 0.05) / (d * 0.3)) ** 2));
  const rings = Math.max(3, Math.round(7 * fine));
  const s = loft(plan, prof, { crown: (t, x, z) => up(t, x, z), rings, bottom: true, crease: 80 });
  const out = [rumple(s, amp, size, seed)];
  if (welt) {
    for (const y of [r * 0.62, h - r * 0.62]) {
      const line = plan(r * 0.12).map(([x, z]) => [x, y, z]);
      out.push(rumple(tube(line, welt, fine > 0.6 ? 6 : 4, { closed: true }), amp, size, seed));
    }
  }
  return out;
}

/**
 * A scatter cushion or a pillow standing in the x-y plane, its middle at the origin: two sheets sewn
 * at the edge, the corners drawn in to points, the filling settled toward the foot.
 */
export function pillow(w, h, t, { seed = 1, n = 12, pinch = 0.06, slump = 0.12, amp = 0.006, chop = 0 } = {}) {
  const side = (sgn) =>
    grid(n, n, (u, v) => {
      const [a, b] = [u * 2 - 1, v * 2 - 1];
      // the edge between two corners is drawn in
      const x = a * (w / 2) * (1 - pinch * (1 - b * b) * Math.abs(a) ** 3);
      const y = b * (h / 2) * (1 - pinch * (1 - a * a) * Math.abs(b) ** 3);
      const full = Math.max(0, (1 - a ** 4) * (1 - b ** 4)) ** 0.55;
      const low = 1 - slump * b;
      const k = noise(a * 2.3 + seed * 5.1, b * 2.3, sgn * 3) * 0.5 + noise(a * 5 + seed, b * 5, sgn) * 0.25;
      // creases running in from the corners
      const crease = Math.abs(a * b) ** 1.5 * Math.sin((a * b > 0 ? a - b : a + b) * 22 + seed) * 0.5;
      const dent = chop * Math.exp(-((a / 0.22) ** 2)) * Math.max(0, b);
      return [x, y - dent * h * 0.18, sgn * (full * (t / 2) * low * (1 - dent * 0.5) + (k + crease) * amp * full ** 0.5)];
    }, { uv: (u, v) => [u * w, v * h] });
  const front = side(1);
  const back = side(-1).flip();
  front.crease = back.crease = 80;
  return [front, back];
}

/**
 * Cloth laid over something: a w by d sheet whose height is `f(x, z)`, cells `nx` by `nz`, with a
 * rolled hem `thick` deep all round so it has an edge.
 */
export function cloth(x0, x1, z0, z1, nx, nz, f, { thick = 0.006 } = {}) {
  const at = (u, v) => f(lerp(x0, x1, u), lerp(z0, z1, v));
  const uv = (u, v) => [lerp(x0, x1, u), lerp(z0, z1, v)];
  const top = grid(nx, nz, (u, v) => at(u, 1 - v), { uv: (u, v) => uv(u, 1 - v) });
  top.crease = 70;
  const rim = [];
  for (let i = 0; i <= nx; i++) rim.push(at(i / nx, 0));
  for (let j = 1; j <= nz; j++) rim.push(at(1, j / nz));
  for (let i = nx - 1; i >= 0; i--) rim.push(at(i / nx, 1));
  for (let j = nz - 1; j > 0; j--) rim.push(at(0, j / nz));
  return thick ? [top, tube(rim, thick, 4, { closed: true })] : [top];
}

/** A hanging of cloth: `w` wide at x, from y1 down to y0, folds `n` deep `depth`; both sides. */
export function curtain(w, y0, y1, { folds = 8, depth = 0.05, seg = 6, rows = 4, seed = 1, gather = 0.9 } = {}) {
  const f = (u, v) => {
    const a = u * folds * TAU;
    const k = lerp(gather, 1, 1 - v);
    const sway = noise(u * folds * 0.8 + seed, v * 1.5) * 0.35;
    return [(u - 0.5) * w * k + Math.sin(a * 2) * depth * 0.18, lerp(y0, y1, v), Math.sin(a + sway * 2) * depth * (1 + sway) * lerp(1.15, 0.8, v)];
  };
  const s = grid(folds * seg, rows, f);
  s.crease = 80;
  return s;
}

// --- joinery -----------------------------------------------------------------------------------------------

/** A box by its corners, eased. */
export const slab = (x0, x1, y0, y1, z0, z1, b = 0.003) => box(x1 - x0, y1 - y0, z1 - z0, b).at({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 });

/**
 * A cabinet door or drawer front, its back at z = 0, by its corners in x and y: `flat`, `shaker` (a
 * frame round a sunk panel) or `raised` (a fielded panel).
 */
export function front(x0, x1, y0, y1, { style = 'flat', t = 0.02, rail = 0.055, ease = 0.0025 } = {}) {
  if (style === 'flat') return [slab(x0, x1, y0, y1, 0, t, ease)];
  const out = [
    slab(x0, x0 + rail, y0, y1, 0, t, ease),
    slab(x1 - rail, x1, y0, y1, 0, t, ease).shiftUv(0.4, 0.7),
    slab(x0 + rail, x1 - rail, y0, y0 + rail, 0, t, ease),
    slab(x0 + rail, x1 - rail, y1 - rail, y1, 0, t, ease),
  ];
  // (its panel's corners stand clear of the frame, or the shade under it would spread over the whole)
  if (style !== 'raised') {
    const [w, h] = [x1 - x0 - rail * 2, y1 - y0 - rail * 2];
    const e = [0, Math.min(0.2, 0.018 / w), Math.max(0.8, 1 - 0.018 / w), 1];
    const k = [0, Math.min(0.2, 0.018 / h), Math.max(0.8, 1 - 0.018 / h), 1];
    const tall = h > w;
    out.push(grid(3, 3, (u, v) => [lerp(x0 + rail, x1 - rail, u), lerp(y0 + rail, y1 - rail, v), t * 0.45], { us: e, vs: k, uv: (u, v) => (tall ? [v * h + 1.3, u * w + 0.2] : [u * w + 1.3, v * h + 0.2]) }));
  }
  if (style === 'raised') {
    const w = x1 - x0 - rail * 2;
    const h = y1 - y0 - rail * 2;
    const m = 0.03;
    out.push(frustum(w - 0.012, h - 0.012, w - 0.012 - m * 2, h - 0.012 - m * 2, t * 0.45, t * 0.95).at({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }));
  }
  return out;
}

/** A panel's bevelled field: a w0 by h0 rectangle at z0 rising to w1 by h1 at z1. */
export function frustum(w0, h0, w1, h1, z0, z1) {
  const s = new Soup();
  s.crease = 10;
  const ring = (w, h, z) => [[-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]];
  const [a, b] = [ring(w0, h0, z0), ring(w1, h1, z1)];
  const uv = (p) => [p[1], p[0]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    s.quad(a[i], a[j], b[j], b[i], uv(a[i]), uv(a[j]), uv(b[j]), uv(b[i]));
  }
  s.quad(...b, ...b.map(uv));
  return s;
}

/** A bar handle on two posts standing out from z = 0, along x (or y with `up`), `l` long. */
export function pull(l, { r = 0.005, out = 0.03, up = false, seg = 8, square = false } = {}) {
  const e = l / 2 - Math.min(0.03, l * 0.15);
  const bar = square ? box(l, r * 2, r * 2, 0.001).at({ z: out }) : tube([[-l / 2, 0, out], [l / 2, 0, out]], r, seg);
  const posts = [-e, e].map((x) => tube([[x, 0, 0], [x, 0, out]], r * 0.8, Math.max(5, seg - 2), { up: [1, 0, 0], caps: false }));
  const s = [bar, ...posts];
  return up ? s.map((x) => x.at({ rz: Math.PI / 2 })) : s;
}

/** A round knob standing out from z = 0. */
export const knob = (r = 0.015, seg = 12) => lathe([[r * 0.7, 0], [r * 0.45, r * 0.25], [r * 0.45, r * 0.8], [r * 0.95, r * 1.15], [r, r * 1.5], [r * 0.7, r * 1.85], [0, r * 1.95]], seg, { crease: 50 }).at({ rx: Math.PI / 2 });

/** A control knob with a pointer's flat, standing out from z = 0. */
export const dial = (r = 0.02, h = 0.022, seg = 16) => [lathe([[r * 1.12, 0], [r * 1.12, h * 0.18], [r, h * 0.24], [r * 0.94, h * 0.9], [r * 0.85, h], [0, h]], seg, { crease: 35 }).at({ rx: Math.PI / 2 }), box(r * 0.22, r * 1.5, h * 0.18, 0.001).at({ z: h * 1.02 })];

/** A tapered leg from the floor to y, its middle at x, z, square or round, raked by (dx, dz) at the foot. */
export function leg(x, z, y, { top = 0.045, foot = 0.026, dx = 0, dz = 0, round = false, seg = 10, r = 0.006 } = {}) {
  const path = [[x + dx, 0, z + dz], [x + dx * 0.5, y / 2, z + dz * 0.5], [x, y, z]];
  return sweep(path, (t) => (round ? circle(lerp(foot, top, t) / 2, seg) : roundRect(lerp(foot, top, t), lerp(foot, top, t), r, 1)), { up: [0, 0, 1], fixed: true, crease: round ? 80 : 35 });
}

/** A leg turned on the lathe: [share of the height, radius] steps from the foot up. */
export const turned = (steps, h, seg = 14) => lathe([[0, 0], ...steps.map(([t, r]) => [r, t * h])], seg, { grain: 'long', crease: 35 });

/** A ring (a hoop, a wheel's rim): radius R round y, wire r. */
export const ring = (R, r, seg = 28, sides = 8) => tube(Array.from({ length: seg }, (_, i) => [Math.sin((i / seg) * TAU) * R, 0, Math.cos((i / seg) * TAU) * R]), r, sides, { closed: true });

/** A ball. */
export const ball = (r, seg = 16, rows = 10, sy = 1) => lathe(Array.from({ length: rows + 1 }, (_, j) => [Math.sin((j / rows) * Math.PI) * r + 1e-6, -Math.cos((j / rows) * Math.PI) * r * sy]), seg, { crease: 90 });

/** A flat disc facing up at y. */
export const disc = (r, y = 0, seg = 20) => lathe([[r, y], [0, y]], seg);

/** A flat picture facing +z by its corners, wearing the part [u0, v0, u1, v1] of its sheet (v down). */
export function card(x0, x1, y0, y1, z, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
  const s = new Soup();
  s.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [u0, v1], [u1, v1], [u1, v0], [u0, v0]);
  return s;
}

/** UVs for a lump with no way up of its own: each face mapped from the side it most nearly faces. */
export function boxMap(s) {
  s.t = [];
  for (let i = 0; i < s.p.length; i += 9) {
    const P = [0, 3, 6].map((k) => [s.p[i + k], s.p[i + k + 1], s.p[i + k + 2]]);
    const n = cross(sub(P[1], P[0]), sub(P[2], P[0])).map(Math.abs);
    const [a, b] = n[0] > n[1] && n[0] > n[2] ? [2, 1] : n[1] > n[2] ? [0, 2] : [0, 1];
    for (const p of P) s.t.push(p[a], p[b]);
  }
  return s;
}

/** A flame of the shader's own (look.ts FLAME) on a card `w` by `h`, its foot at the origin; `k` (0-7) which. */
export const flame = (w, h, k) => card(-w / 2, w / 2, 0, h, 0, [k + 0.002, 0.998, k + 0.998, 0.002]);

/** The same, over a surface: f(u, v) gives points, the picture laid along them. */
export const wrap = (nu, nv, f, [u0, v0, u1, v1]) => grid(nu, nv, f, { uv: (u, v) => [lerp(u0, u1, u), lerp(v1, v0, v)] });

/** An outline ([x, y] run anticlockwise) cut from a board, `t` thick, facing +z, its edge eased. */
export function cutout(outline, t, { ease = 0.002, crease = 40 } = {}) {
  const s = new Soup();
  s.crease = crease;
  const n = outline.length;
  const inset = outline.map((p, i) => {
    const a = outline[(i + n - 1) % n];
    const b = outline[(i + 1) % n];
    const d = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(...d) || 1;
    return [p[0] - (d[1] / l) * ease, p[1] + (d[0] / l) * ease];
  });
  const face = (pts, z, flip) => {
    for (const [a, b, c] of earcut(pts)) {
      const P = [a, b, c].map((i) => [...pts[i], z]);
      const T = [a, b, c].map((i) => pts[i]);
      if (flip) s.tri(P[0], P[2], P[1], T[0], T[2], T[1]);
      else s.tri(P[0], P[1], P[2], ...T);
    }
  };
  face(inset, t, false);
  face(inset, 0, true);
  const rows = [[inset, 0], [outline, ease], [outline, t - ease], [inset, t]];
  let run = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const step = Math.hypot(outline[j][0] - outline[i][0], outline[j][1] - outline[i][1]);
    for (let k = 0; k < 3; k++) {
      const [[p, z0], [q, z1]] = [rows[k], rows[k + 1]];
      s.quad([...p[i], z0], [...p[j], z0], [...q[j], z1], [...q[i], z1], [run, z0], [run + step, z0], [run + step, z1], [run, z1]);
    }
    run += step;
  }
  return s;
}

/** Triangles filling a simple anticlockwise outline, by clipping its ears. */
function earcut(pts) {
  const idx = pts.map((_, i) => i);
  const out = [];
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const [a, b, c] = [idx[(i + idx.length - 1) % idx.length], idx[i], idx[(i + 1) % idx.length]];
      if (area(pts[a], pts[b], pts[c]) <= 1e-12) continue;
      if (idx.some((k) => k !== a && k !== b && k !== c && area(pts[a], pts[b], pts[k]) > 0 && area(pts[b], pts[c], pts[k]) > 0 && area(pts[c], pts[a], pts[k]) > 0)) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push(idx);
  return out;
}

/** A board cut to an outline seen from above ([x, z], run either way), lying from y0 to y1. */
export function plate(outline, y0, y1, o = {}) {
  let area = 0;
  outline.forEach(([x, z], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length];
    area += x * -z1 - x1 * -z;
  });
  const pts = outline.map(([x, z]) => [x, -z]);
  return cutout(area < 0 ? pts.reverse() : pts, y1 - y0, o).at({ rx: -Math.PI / 2 }).at({ y: y0 });
}

/**
 * Rings stacked up a height, each [y, half width, back z, front z, squareness]: a pan, a bath, a
 * cabinet's bulge. Rows run from the foot up the outside, and may go on over a rim and down inside.
 */
export function hull(rows, seg = 24, { crease = 60 } = {}) {
  const m = rows.length - 1;
  const at = (v) => {
    const i = Math.min(m - 1, Math.floor(v * m + 1e-9));
    const k = v * m - i;
    return rows[i].map((a, q) => lerp(a, rows[i + 1][q] ?? 2, k));
  };
  const e = (x, n) => Math.sign(x) * Math.abs(x) ** (2 / n);
  const s = grid(seg, m, (u, v) => {
    const [y, w, z0, z1, n = 2] = at(v);
    const a = u * TAU;
    return [e(Math.sin(a), n) * w, y, (z0 + z1) / 2 + e(Math.cos(a), n) * ((z1 - z0) / 2)];
  });
  s.crease = crease;
  return s;
}

/** The inside of a sink or a tray sunk in a top: x0..x1, z0..z1, its rim at y, `deep`, its corners round by r. */
export const basin = (x0, x1, z0, z1, y, deep, { r = 0.03, n = 4, ease = 0.03 } = {}) => loft(rectPlan(x1 - x0, z1 - z0, r, n, 1), [[0, y], [0.002, y - deep + ease], [ease * 0.3, y - deep + ease * 0.3], [ease, y - deep]], { rings: 1, crease: 60 }).at({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });

// --- the sculptor's lump ----------------------------------------------------------------------------------

/** Two distances run together over k: where two muscles meet. */
export const melt = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return lerp(b, a, h) - k * h * (1 - h);
};
/** The distance to a limb from a to b, r0 thick at a and r1 at b. */
export const limb = (p, a, b, r0, r1) => {
  const ab = sub(b, a);
  const t = clamp(vec.dot(sub(p, a), ab) / vec.dot(ab, ab));
  return len(sub(p, add(a, mul(ab, t)))) - lerp(r0, r1, t);
};
/** The distance (near enough) to an egg at c with half axes r, turned `ry` about y. */
export const egg = (p, c, r, ry = 0) => {
  let q = sub(p, c);
  if (ry) q = [q[0] * Math.cos(ry) - q[2] * Math.sin(ry), q[1], q[0] * Math.sin(ry) + q[2] * Math.cos(ry)];
  const k0 = len([q[0] / r[0], q[1] / r[1], q[2] / r[2]]);
  const k1 = len([q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2]);
  return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
};

/**
 * A signed distance (`f(p)` < 0 inside) between `min` and `max` as triangles, cells `size` across: a
 * corner at each cell the surface runs through, drawn onto it, joined across the cells' edges.
 */
export function carve(f, min, max, size) {
  const n = min.map((v, i) => Math.ceil((max[i] - v) / size) + 1);
  const at = (i, j, k) => [min[0] + i * size, min[1] + j * size, min[2] + k * size];
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[id(i, j, k)] = f(at(i, j, k));
  const grad = (p) => {
    const e = size * 0.2;
    return unit([0, 1, 2].map((a) => f(p.map((x, b) => (a === b ? x + e : x))) - f(p.map((x, b) => (a === b ? x - e : x)))));
  };
  const verts = new Map();
  const vert = (i, j, k) => {
    const key = id(i, j, k);
    if (verts.has(key)) return verts.get(key);
    // the middle of where the surface crosses the cell's edges, then down onto it
    let [sum, m] = [[0, 0, 0], 0];
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)]);
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
      const [va, vb] = [v[id(...c[a])], v[id(...c[b])]];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sum = add(sum, add(mul(at(...c[a]), 1 - t), mul(at(...c[b]), t)));
      m++;
    }
    let p = mul(sum, 1 / m);
    let g = grad(p);
    for (let q = 0; q < 2; q++) {
      p = sub(p, mul(g, clamp(f(p), -size * 0.5, size * 0.5)));
      g = grad(p);
    }
    const out = { p, n: g };
    verts.set(key, out);
    return out;
  };
  const s = new Soup();
  s.n = [];
  const quad = (a, b, c, e, flip) => {
    const q = flip ? [a, e, c, b] : [a, b, c, e];
    s.quad(...q.map((x) => x.p), ...q.map((x) => [x.p[0], x.p[2]]), q.map((x) => x.n));
  };
  for (let k = 1; k < n[2] - 1; k++) {
    for (let j = 1; j < n[1] - 1; j++) {
      for (let i = 1; i < n[0] - 1; i++) {
        const a = v[id(i, j, k)] < 0;
        if (a !== v[id(i + 1, j, k)] < 0) quad(vert(i, j - 1, k - 1), vert(i, j, k - 1), vert(i, j, k), vert(i, j - 1, k), !a);
        if (a !== v[id(i, j + 1, k)] < 0) quad(vert(i - 1, j, k - 1), vert(i - 1, j, k), vert(i, j, k), vert(i, j, k - 1), !a);
        if (a !== v[id(i, j, k + 1)] < 0) quad(vert(i - 1, j - 1, k), vert(i, j - 1, k), vert(i, j, k), vert(i - 1, j, k), !a);
      }
    }
  }
  return s;
}

// --- sheets with a thickness --------------------------------------------------------------------------------

/**
 * A padded or bent sheet: f(u, v) its front, `t` thick behind it (a number or t(u, v)), closed all
 * round with a soft edge: a chair's shell, a headboard, a leaf of plate.
 */
export function shell(nu, nv, f, t, { crease = 60 } = {}) {
  const e = 1e-3;
  const deep = typeof t === 'function' ? t : () => t;
  const nrm = (u, v) => {
    const [u0, u1, v0, v1] = [Math.max(0, u - e), Math.min(1, u + e), Math.max(0, v - e), Math.min(1, v + e)];
    return unit(cross(sub(f(u1, v), f(u0, v)), sub(f(u, v1), f(u, v0))));
  };
  const back = (u, v) => sub(f(u, v), mul(nrm(u, v), deep(u, v)));
  const A = grid(nu, nv, f);
  const B = grid(nu, nv, back).flip();
  A.crease = B.crease = crease;
  const rim = [];
  for (let i = 0; i < nu; i++) rim.push([i / nu, 0]);
  for (let j = 0; j < nv; j++) rim.push([1, j / nv]);
  for (let i = nu; i > 0; i--) rim.push([i / nu, 1]);
  for (let j = nv; j > 0; j--) rim.push([0, j / nv]);
  // the edge bows out by a share of the thickness, two steps round
  const E = new Soup();
  E.crease = 80;
  const cx = [0, 1].map((k) => rim.map(([u, v]) => (k ? back(u, v) : f(u, v))));
  const mid = rim.map(([u, v], i) => {
    const m = mul(add(cx[0][i], cx[1][i]), 0.5);
    const inU = clamp(u, 0.06, 0.94);
    const inV = clamp(v, 0.06, 0.94);
    const out = unit(sub(m, mul(add(f(inU, inV), back(inU, inV)), 0.5)));
    return add(m, mul(out, deep(u, v) * 0.4));
  });
  let run = 0;
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    const step = len(sub(cx[0][j], cx[0][i]));
    const T = deep(...rim[i]);
    E.quad(cx[0][j], cx[0][i], mid[i], mid[j], [run + step, 0], [run, 0], [run, T / 2], [run + step, T / 2]);
    E.quad(mid[j], mid[i], cx[1][i], cx[1][j], [run + step, T / 2], [run, T / 2], [run, T], [run + step, T]);
    run += step;
  }
  return [A, B, E];
}

/** Cloth hung over a path in the x-y plane (an arm, a rail), `w` wide along z, falling in soft waves. */
export function drape(path, w, { nz = 10, amp = 0.012, seed = 1, n = 3 } = {}) {
  const line = curve(path, n);
  const m = line.length - 1;
  const f = (u, v) => {
    const i = Math.min(m - 1, Math.floor(u * m));
    const k = u * m - i;
    const p = [lerp(line[i][0], line[i + 1][0], k), lerp(line[i][1], line[i + 1][1], k)];
    const d = unit([line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1], 0]);
    // nearly still where it's held, waving toward its two ends
    const loose = Math.abs(u - 0.5) * 2;
    const off = amp * (0.25 + loose ** 1.5) * (Math.sin(v * 9 + seed * 2 + u * 2) + noise(v * 5 + seed, u * 4) * 0.8);
    return [p[0] - d[1] * off, p[1] + d[0] * off, (v - 0.5) * w * (1 - 0.05 * loose) + noise(u * 3 + seed, 9) * 0.01];
  };
  return shell(m, nz, (u, v) => f(u, 1 - v), 0.007, { crease: 80 });
}
