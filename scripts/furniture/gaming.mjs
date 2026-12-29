// The gaming tables' own furniture: their padded armrests with cup holders, moulded mahogany and brass
// aprons, panelled cabinets, turned legs, the craps tub, the money wheel's counter, and the slot
// islands' end caps. The games lay their felt, wheel, chips and signs on these (each game's model.ts,
// world/pieces.ts pieceGroup); every edge that a felt meets is where it always was, so the numbers in
// PLAN are the games' own (client/test/gaming-pack.test.ts holds the two together).
//
// Designed from pictures made with Z-Image-Turbo (Tongyi-MAI, Apache 2.0): a craps, a card and a
// roulette table; drawn here by hand.

import { Piece, Soup, TAU, box, buttoned, buttonsOn, circle, clamp, grid, lathe, lerp, loft, rectPlan, rod, roundRect, smooth, sweep, tacks, tube } from './kit.mjs';

const RAD = Math.PI / 180;
const pick = (d, hi, lo) => (d ? hi : lo);
const mids = (deg) => deg.slice(1).map((a, i) => (a + deg[i]) / 2);

/**
 * The tables by name. A half-moon: its armrest's middle runs round an arc about (0, cz), rx by rz,
 * from one end of the dealer's side (z = back) to the other; `half` is the armrest's half width and
 * `out` how far its middle stands off that arc. `seats` are the places' angles from straight ahead.
 * A long table: `w` by `deep` with corners `r`.
 */
export const PLAN = {
  blackjack: { top: 0.78, cz: -0.45, rx: 1.035, rz: 0.935, back: -0.51, end: -0.45, out: 0.006, half: 0.058, seats: [62, 41.3, 20.6, 0, -20.6, -41.3, -62], base: 'cabinet', at: -0.2 },
  baccarat: { top: 0.76, cz: -0.46, rx: 1.03, rz: 1.03, back: -0.54, end: -0.522, out: 0.006, half: 0.056, bow: 0.04, seats: [69.4, 46.2, 23.1, 0, -23.1, -46.2, -69.4], base: 'drums', at: -0.06, x: 0.5 },
  half: { top: 0.76, cz: -0.64, rx: 1.155, rz: 1.155, back: -0.475, end: -0.45, out: 0.012, half: 0.054, seats: [50, 30, 10, -10, -30, -50], base: 'cabinet', at: -0.14 },
  'half-wide': { top: 0.76, cz: -0.72, rx: 1.275, rz: 1.275, back: -0.535, end: -0.51, out: 0.012, half: 0.054, seats: [48, 32, 16, 0, -16, -32, -48], base: 'drums', at: -0.12, x: 0.62 },
  roulette: { top: 0.78, w: 2.86, deep: 1.06, r: 0.16 },
  sicbo: { top: 0.78, w: 2.5, deep: 1.42, r: 0.2, felt: [2.32, 1.24] },
  bigsix: { top: 0.9, w: 2.32, deep: 0.96, r: 0.14, felt: [2.12, 0.76] },
  craps: { bed: 0.8, wall: 0.99, rail: 1.03, felt: [3.24, 1.16], corner: 0.16, ledge: [0.1, 0.23] },
  holdem: { top: 0.76, apron: -0.13, x: 0.62 * 0.72 },
};

const done = (p, d, o = {}) => {
  for (const s of p.parts.values()) for (let i = 1; i < s.p.length; i += 3) s.p[i] = Math.max(0, s.p[i]);
  return p.shade({ reach: 0.3, rays: pick(d, 72, 40), least: 0.36, power: 0.85, ...o });
};

// --- shapes this file is made of ---------------------------------------------------------------------

/** A half-moon's outline `off` outside its armrest's arc: round the players' side, back along the dealer's. */
function moon(t, n, back = 6) {
  return (off) => {
    const [rx, rz] = [t.rx + off, t.rz + off];
    const z1 = t.back - Math.max(0, off - 0.05);
    const a1 = Math.acos(clamp((z1 - t.cz) / rz, -1, 1));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = -a1 + (2 * a1 * i) / n;
      out.push([Math.sin(a) * rx, t.cz + Math.cos(a) * rz]);
    }
    const [x0] = out[n];
    for (let i = 1; i < back; i++) out.push([lerp(x0, -x0, i / back), z1 + (t.bow ?? 0) * Math.sin((Math.PI * i) / back)]);
    return out;
  };
}

/** Points along the armrest's arc: `t`'s share of the way and the point, closer together at `at` (angles) and the ends. */
function arc(t, step, extra = []) {
  const off = t.out;
  const a1 = Math.acos(clamp((t.end - t.cz) / (t.rz + off), -1, 1));
  const n = Math.round(((t.rx + t.rz) * a1) / step);
  const as = Array.from({ length: n + 1 }, (_, i) => -a1 + (2 * a1 * i) / n);
  for (const e of extra) as.push(clamp(e, -a1, a1));
  as.sort((a, b) => a - b);
  const list = as.filter((a, i) => i === 0 || a - as[i - 1] > 1e-4);
  return { a1, angles: list, at: (a) => [Math.sin(a) * (t.rx + off), 0, t.cz + Math.cos(a) * (t.rz + off)] };
}

const pillow = (hw, hh, n, e = 2.7) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * TAU + Math.PI / n;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    return [hw * Math.sign(c) * Math.abs(c) ** (2 / e), hh * Math.sign(s) * Math.abs(s) ** (2 / e)];
  });

/** A moulding round a whole outline: its section ([off, y] from the bottom up its outside) run round it. */
export function band(plan, profile, crease = 38) {
  const s = new Soup();
  s.crease = crease;
  const rows = profile.map(([off, y]) => plan(off).map(([x, z]) => [x, y, z]));
  const n = rows[0].length;
  const run = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(rows[0][i % n][0] - rows[0][i - 1][0], rows[0][i % n][2] - rows[0][i - 1][2]));
  const down = [0];
  for (let j = 1; j < profile.length; j++) down.push(down[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  // which way round the outline runs, seen from above, so the section always faces out
  let turn = 0;
  for (let i = 0; i < n; i++) turn += rows[0][i][0] * rows[0][(i + 1) % n][2] - rows[0][(i + 1) % n][0] * rows[0][i][2];
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;
      const q = [rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]];
      const T = [[run[i], down[j]], [run[i + 1], down[j]], [run[i + 1], down[j + 1]], [run[i], down[j + 1]]];
      if (turn < 0) s.quad(...q, ...T);
      else s.quad(q[1], q[0], q[3], q[2], T[1], T[0], T[3], T[2]);
    }
  }
  return s;
}

/** An outline filled in at height y, facing up or down; the wood's grain along x. */
export function lid(outline, y, up = true) {
  const s = new Soup();
  const n = outline.length;
  const c = outline.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
  let turn = 0;
  for (let i = 0; i < n; i++) turn += outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1];
  for (let i = 0; i < n; i++) {
    const [a, b] = [outline[i], outline[(i + 1) % n]];
    const [p, q] = turn < 0 === up ? [a, b] : [b, a];
    s.tri([c[0], y, c[1]], [p[0], y, p[1]], [q[0], y, q[1]], [c[0], c[1]], [p[0], p[1]], [q[0], q[1]]);
  }
  return s;
}

/**
 * A raised and fielded panel, w by h, facing +z and standing on z = 0: a round moulding, a quirk, a
 * bevel up to the field. `n` cuts its length up, for one that's bent round a corner afterwards.
 */
export function fielded(w, h, d, n = 1) {
  const steps = d ? [0, 0.004, 0.013, 0.019, 0.025, 0.062] : [0, 0.006, 0.05];
  const high = d ? [0.0012, 0.0078, 0.0098, 0.0032, 0.0028, 0.0078] : [0.0012, 0.007, 0.0065];
  const lift = (m) => {
    for (let i = 1; i < steps.length; i++) if (m <= steps[i]) return lerp(high[i - 1], high[i], (m - steps[i - 1]) / (steps[i] - steps[i - 1]));
    return high[high.length - 1];
  };
  const cuts = (len, k) => {
    const side = steps.map((x) => x / len);
    const mid = Array.from({ length: k - 1 }, (_, i) => lerp(side[side.length - 1], 1 - side[side.length - 1], (i + 1) / k));
    return [...side, ...mid, ...side.map((x) => 1 - x).reverse()];
  };
  const f = (u, v) => {
    const [x, y] = [(u - 0.5) * w, (v - 0.5) * h];
    return [x, y, lift(Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y)))];
  };
  // the grain stands upright, as a panel's does
  const s = grid(1, 1, f, { us: cuts(w, n), vs: cuts(h, 1), uv: (u, v) => [v * h, u * w] });
  s.crease = 24;
  return s;
}

/** A piece drawn flat (x along, y up, z out) laid round an outline from `s0` along it. */
function wrapped(soup, plan, off, s0) {
  const pts = plan(off);
  const n = pts.length;
  const run = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + Math.hypot(pts[i % n][0] - pts[i - 1][0], pts[i % n][1] - pts[i - 1][1]));
  const total = run[n];
  const at = (s) => {
    s = ((s % total) + total) % total;
    let i = 1;
    while (i < n && run[i] < s) i++;
    const [a, b] = [pts[i - 1], pts[i % n]];
    const k = (s - run[i - 1]) / (run[i] - run[i - 1] || 1);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // (outline running round so that its right hand is outside: see band)
    return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), nx: (b[1] - a[1]) / l, nz: -(b[0] - a[0]) / l };
  };
  let turn = 0;
  for (let i = 0; i < n; i++) turn += pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1];
  const sign = turn > 0 ? 1 : -1;
  const out = soup.map(([x, y, z]) => {
    const p = at(s0 - sign * x);
    return [p.x + sign * p.nx * z, y, p.z + sign * p.nz * z];
  });
  return out;
}

/** The running length round an outline, and where along it a point nearest (x, z) lies. */
function along(plan, off, x, z) {
  const pts = plan(off);
  const n = pts.length;
  let run = 0;
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % n]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const l2 = dx * dx + dz * dz || 1e-9;
    const k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2);
    const e = Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z);
    if (e < best) {
      best = e;
      at = run + Math.sqrt(l2) * k;
    }
    run += Math.sqrt(l2);
  }
  return at;
}

/** A brass cup holder let into an armrest at (x, y, z): its flange, a fine step inside it, the dark well. */
function cup(out, d, x, y, z) {
  out.add('gilt', lathe(d ? [[0.0445, -0.004], [0.0448, 0.0006], [0.0425, 0.003], [0.038, 0.0038], [0.036, 0.0032], [0.0352, -0.003]] : [[0.0445, -0.003], [0.042, 0.003], [0.0355, 0.001]], pick(d, 24, 10), { crease: 50 }).at({ x, y, z }));
  out.add('lacquer', lathe([[0.0362, 0.0028], [0, 0.0024]], pick(d, 20, 10)).at({ x, y, z }), 0.45);
}

/** The armrest round the players' side of a half-moon, sewn in panels, a cup holder between each two places. */
function moonRail(out, t, d) {
  const cups = mids(t.seats).map((a) => a * RAD);
  // a seam where each place's panel meets the next one's, either side of a cup holder
  const seams = d ? cups.flatMap((a) => [a - 0.062, a + 0.062]) : [];
  const near = [0.0045, 0.0016].map((m) => m / t.rx);
  const { a1, angles, at } = arc(t, pick(d, 0.055, 0.17), seams.flatMap((a) => [a - near[0], a - near[1], a, a + near[1], a + near[0]]));
  const round = 0.045 / t.rx;
  const ends = (d ? [0, 0.06, 0.2, 0.45, 0.75] : [0, 0.3]).map((k) => k * round);
  const list = [...angles.filter((a) => a > -a1 + round && a < a1 - round), ...ends.flatMap((e) => [-a1 + e, a1 - e]), -a1 + round, a1 - round].sort((a, b) => a - b);
  const size = (a) => {
    const e = Math.min(a + a1, a1 - a) / round;
    const end = e >= 1 ? 1 : Math.sqrt(Math.max(0.0004, 1 - (1 - e) ** 2));
    let k = 1;
    for (const s of seams) k = Math.min(k, 1 - 0.075 * Math.exp(-(((a - s) * t.rx) ** 2) / (2 * 0.0022 ** 2)));
    return end * k;
  };
  const y = t.top + 0.013;
  const path = list.map((a) => {
    const [x, , z] = at(a);
    return [x, y, z];
  });
  const sec = pillow(t.half, 0.033, pick(d, 16, 7));
  out.add('leather-rail', sweep(path, (u) => sec.map(([p, q]) => [p * size(list[Math.round(u * (list.length - 1))]), q * size(list[Math.round(u * (list.length - 1))])]), { fixed: true, crease: 70 }));
  for (const a of cups) {
    const [x, , z] = at(a);
    cup(out, d, x, y + 0.0325, z);
  }
  // a brass bead under the leather, on the wood
  const bead = path.filter((_, i) => i % 2 === 0 || !d);
  out.add('gilt', tube(bead.map(([x, , z], i) => {
    const a = Math.atan2(x / (t.rx + t.out), (z - t.cz) / (t.rz + t.out));
    return [Math.sin(a) * (t.rx + t.out + t.half + 0.0045), t.top - 0.004 + 0 * i, t.cz + Math.cos(a) * (t.rz + t.out + t.half + 0.0045)];
  }), 0.0036, pick(d, 6, 4), { fixed: true }));
}

/** The table's edge under the armrest, in turned mahogany with two lines of brass let into it, down to its soffit. */
function apron(out, plan, off, top, d, deep = 0.15, flush = false) {
  const y = (v) => top - v;
  out.add('mahogany', band(plan, d
    ? [[off - 0.07, y(deep)], [off - 0.012, y(deep)], [off - 0.006, y(deep - 0.004)], [off - 0.004, y(deep - 0.012)], [off - 0.01, y(deep - 0.02)], [off - 0.018, y(deep - 0.024)], [off - 0.018, y(0.05)], [off - 0.012, y(0.042)], [off - 0.004, y(0.036)], [off, y(0.028)], [off, y(0.012)], [off - 0.004, y(0.006)], [off - 0.012, y(0.004)]]
    : [[off - 0.07, y(deep)], [off - 0.006, y(deep)], [off - 0.018, y(deep - 0.024)], [off - 0.018, y(0.05)], [off, y(0.03)], [off, y(0.01)], [off - 0.012, y(0.004)]]));
  // (inlay: proud by two and a half millimetres, so it never shares the wood's face from across the room)
  for (const v of d ? [0.062, deep - 0.036] : [0.062]) out.add('gilt', band(plan, [[off - 0.0185, y(v + 0.006)], [off - 0.0154, y(v + 0.005)], [off - 0.0154, y(v + 0.001)], [off - 0.0185, y(v)]], 30));
  out.add('mahogany', lid(plan(off - 0.068), y(deep) + 0.0004, false), 0.7);
  // the top itself, clear under the felt (zfight.ts); `flush` where a rail stands straight on the wood round it
  if (flush) out.add('mahogany', band(plan, [[off - 0.0118, y(0.004)], [off - 0.0125, y(0.0022)], [off - 0.016, y(0.0018)], [off - 0.115, y(0.0018)], [off - 0.115, y(0.0045)]]));
  out.add('mahogany', lid(plan(off - (flush ? 0.114 : 0.0115)), y(0.0042)));
}

/** A foot rail on brackets: a brass tube with turned ends, w long, its middle at (0, y, z). */
function footRail(out, d, w, y, z, back, brackets = 3) {
  const r = 0.016;
  out.add('gilt', rod([-w / 2, y, z], [w / 2, y, z], r, pick(d, 12, 6)));
  for (const e of [-1, 1]) if (d) out.add('gilt', lathe([[r, 0], [r * 1.35, 0.003], [r * 1.35, 0.012], [r * 0.9, 0.02], [r * 0.5, 0.027], [0, 0.029]], 12, { crease: 50 }).at({ rz: (-e * Math.PI) / 2, x: (e * w) / 2, y, z }));
  for (let i = 0; i < brackets; i++) {
    const x = lerp(-w / 2 + 0.07, w / 2 - 0.07, brackets > 1 ? i / (brackets - 1) : 0.5);
    out.add('gilt', tube(d ? [[x, y, z], [x, y - 0.012, z - 0.02], [x, y - 0.018, (z + back) / 2], [x, y - 0.012, back]] : [[x, y, z], [x, y - 0.014, back]], 0.0085, pick(d, 8, 4)));
    if (d) out.add('gilt', [lathe([[r * 1.3, -0.013], [r * 1.42, -0.01], [r * 1.42, 0.01], [r * 1.3, 0.013]], 12, { crease: 50 }).at({ rz: Math.PI / 2, x, y, z }), lathe([[0.022, 0], [0.022, 0.003], [0.012, 0.007], [0, 0.007]], 12, { crease: 50 }).at({ rx: Math.PI / 2, x, y: y - 0.012, z: back - 0.0008 })]);
  }
}

/** Bun feet in brass at the corners of a base. */
const buns = (out, d, x, z, zc) => {
  for (const e of [-1, 1]) for (const f of [-1, 1]) out.add('gilt', lathe(d ? [[0.026, 0], [0.036, 0.004], [0.041, 0.014], [0.037, 0.026], [0.026, 0.032], [0.024, 0.04]] : [[0.028, 0], [0.04, 0.014], [0.026, 0.04]], pick(d, 16, 8), { crease: 50 }).at({ x: e * x, z: zc + f * z }));
};

/**
 * A panelled cabinet under a table: a plinth on brass feet, corner pilasters with brass studs,
 * fielded panels between them, a cove out to the table's soffit. `panels` across its front.
 */
function cabinet(out, d, { w, deep, z, top, panels = 3, rail = true }) {
  const plan = (o) => rectPlan(w + o * 2, deep + o * 2, 0.02, pick(d, 3, 1), 1)(0).map(([x, q]) => [x, q + z]);
  const [y0, y1] = [0.036, top];
  buns(out, d, w / 2 - 0.03, deep / 2 - 0.03, z);
  out.add('mahogany', band(plan, d
    ? [[0.02, y0], [0.045, y0], [0.05, y0 + 0.006], [0.05, y0 + 0.048], [0.044, y0 + 0.056], [0.03, y0 + 0.06], [0.022, y0 + 0.07], [0.012, y0 + 0.078], [0, y0 + 0.082], [0, y1 - 0.09], [0.008, y1 - 0.086], [0.012, y1 - 0.074], [0.02, y1 - 0.05], [0.036, y1 - 0.026], [0.06, y1 - 0.012], [0.062, y1]]
    : [[0.02, y0], [0.05, y0], [0.05, y0 + 0.05], [0, y0 + 0.08], [0, y1 - 0.09], [0.014, y1 - 0.07], [0.06, y1]], 34));
  out.add('gilt', band(plan, [[0.0495, y0 + 0.02], [0.0526, y0 + 0.021], [0.0526, y0 + 0.027], [0.0495, y0 + 0.028]], 30));
  out.add('gilt', band(plan, [[0.0005, y1 - 0.108], [0.0026, y1 - 0.107], [0.0026, y1 - 0.102], [0.0005, y1 - 0.101]], 30));
  out.add('mahogany', lid(plan(0.03), y0 + 0.0004, false), 0.5);
  const [p0, p1] = [y0 + 0.1, y1 - 0.126];
  const h = p1 - p0;
  const y = (p0 + p1) / 2;
  const post = 0.066;
  const face = (len, n, ry, ox, oz, tint) => {
    const put = (s) => s.at({ ry }).at({ x: ox, y, z: oz });
    const bay = (len - post * 2 - 0.02) / n;
    for (let k = 0; k < n; k++) out.add('mahogany', put(fielded(bay - 0.022, h, d).shiftUv(k * 0.31 + ox, k * 0.17).at({ x: -len / 2 + post + 0.01 + (k + 0.5) * bay })), tint);
    for (const e of [-1, 1]) {
      const x = e * (len / 2 - post / 2 - 0.004);
      // a pilaster with a cap and a foot, and its brass studs
      out.add('mahogany', put(box(post - 0.012, h, 0.014, 0.004).at({ x, z: 0.005 })), 0.86);
      if (d) {
        for (const f of [-1, 1]) out.add('mahogany', put(box(post, 0.026, 0.022, 0.004).at({ x, y: f * (h / 2 - 0.013), z: 0.009 })), 0.86);
        out.add('gilt', put(tacks([[x, -h / 2 + 0.05, 0.0118], [x, h / 2 - 0.05, 0.0118]], 0.075, 0.0062, () => [0, 0, 1], false, 8)));
      }
    }
  };
  face(w, panels, 0, 0, z + deep / 2, 1);
  face(w, panels, Math.PI, 0, z - deep / 2, 1);
  face(deep, 1, Math.PI / 2, w / 2, z, 0.95);
  face(deep, 1, -Math.PI / 2, -w / 2, z, 0.95);
  if (rail) footRail(out, d, w - 0.02, 0.17, z + deep / 2 + 0.1, z + deep / 2 + 0.002);
}

/** A reeded drum on a stepped foot, brass at its neck and ankle, flaring out under the table. */
function drum(out, d, { x, z, top, r = 0.1, foot = 0.255 }) {
  const seg = pick(d, 40, 14);
  const at = (s) => s.at({ x, z });
  out.add('lacquer', at(lathe(d ? [[foot + 0.004, 0], [foot + 0.01, 0.004], [foot + 0.01, 0.014], [foot, 0.02]] : [[foot + 0.01, 0], [foot, 0.02]], seg, { crease: 50 })));
  out.add('mahogany', at(lathe(d
    ? [[foot - 0.004, 0.0195], [foot - 0.004, 0.034], [foot - 0.016, 0.046], [foot - 0.05, 0.05], [foot - 0.06, 0.056], [foot - 0.064, 0.066], [r + 0.05, 0.078], [r + 0.024, 0.096], [r + 0.014, 0.12]]
    : [[foot - 0.004, 0.0195], [foot - 0.01, 0.045], [foot - 0.06, 0.056], [r + 0.014, 0.12]], seg, { crease: 34 })));
  const reeds = 16;
  const [y0, y1] = [0.142, top - 0.115];
  // the reeds swell out a little at the column's middle and die into its ends
  if (d) {
    const body = (u, v) => {
      const a = u * TAU;
      const end = Math.min(1, Math.min(v, 1 - v) / 0.07);
      const k = r + 0.006 * Math.sin(Math.PI * v) - 0.0075 * (1 - Math.abs(Math.sin((a * reeds) / 2))) * smooth(0, 1, end);
      return [Math.sin(a) * k, lerp(y0, y1, v), Math.cos(a) * k];
    };
    const s = grid(1, 1, body, { us: Array.from({ length: reeds * 4 + 1 }, (_, i) => i / (reeds * 4)), vs: [0, 0.05, 0.5, 0.95, 1], uv: (u, v) => [v * (y1 - y0), u * TAU * r] });
    s.crease = 50;
    out.add('mahogany', at(s));
  } else out.add('mahogany', at(lathe([[r, y0], [r + 0.004, (y0 + y1) / 2], [r, y1]], seg, { grain: 'up' })));
  for (const [y, k] of [[0.131, 0.012], [top - 0.104, 0.009]]) out.add('gilt', at(lathe(d ? [[r + k - 0.006, y - 0.011], [r + k, y - 0.008], [r + k + 0.004, y], [r + k, y + 0.008], [r + k - 0.006, y + 0.011]] : [[r, y - 0.011], [r + k + 0.003, y], [r, y + 0.011]], seg, { crease: 60 })));
  out.add('mahogany', at(lathe(d ? [[r + 0.004, top - 0.094], [r + 0.014, top - 0.074], [r + 0.04, top - 0.046], [r + 0.08, top - 0.022], [r + 0.09, top - 0.012], [r + 0.09, top]] : [[r + 0.004, top - 0.094], [r + 0.09, top - 0.012], [r + 0.09, top]], seg, { crease: 34 })));
}

/** The steel drop box hung under the dealer's side, where a table's cash goes. */
function dropBox(out, d, x, y, z) {
  if (!d) return;
  out.add('lacquer', box(0.17, 0.25, 0.15, 0.006).at({ x, y: y - 0.131, z }), 1);
  out.add('steel', [box(0.182, 0.012, 0.162, 0.003).at({ x, y: y - 0.008, z }), box(0.09, 0.05, 0.004, 0.0015).at({ x, y: y - 0.09, z: z - 0.0765 }), lathe([[0.011, 0], [0.011, 0.006], [0.008, 0.009], [0, 0.009]], 12, { crease: 50 }).at({ x: x + 0.055, y: y - 0.15, z: z - 0.0745, rx: -Math.PI / 2 })]);
}

// --- the half-moon tables ---------------------------------------------------------------------------

/** A half-moon table without its felt: armrest, cup holders, apron, the dealer's edge and what it stands on. */
export function moonTable(name, t, { d }) {
  const out = new Piece(name);
  const plan = moon(t, pick(d, 44, 18), pick(d && t.bow, 10, 4) || 4);
  const off = t.out + t.half + 0.012;
  moonRail(out, t, d);
  apron(out, plan, off, t.top, d);
  // the dealer's edge: a rounded mahogany lip the felt runs up to
  const ends = plan(off - 0.02);
  const x1 = Math.max(...ends.filter(([, z]) => z < t.back + 0.03).map(([x]) => x)) - 0.02;
  const lip = Array.from({ length: pick(d && t.bow, 12, 1) + 1 }, (_, i, a) => {
    const k = i / (pick(d && t.bow, 12, 1));
    return [lerp(-x1, x1, k), t.top + 0.004, t.back + 0.021 + (t.bow ?? 0) * Math.sin(Math.PI * k)];
  });
  out.add('mahogany', sweep(lip, () => roundRect(0.032, 0.026, 0.009, pick(d, 3, 1)), { fixed: true, crease: 50 }), 0.9);
  const under = t.top - 0.15;
  if (t.base === 'cabinet') cabinet(out, d, { w: 1.24, deep: 0.42, z: t.at, top: under });
  else {
    for (const e of [-1, 1]) drum(out, d, { x: e * t.x, z: t.at, top: under });
    // the two joined by a stretcher, and a foot rail in front of them
    out.add('mahogany', box(t.x * 2 - 0.16, 0.075, 0.05, 0.008).at({ y: 0.21, z: t.at }), 0.9);
    footRail(out, d, t.x * 2 + 0.3, 0.17, t.at + 0.3, t.at + 0.02, 2);
  }
  dropBox(out, d, 0.36, under, t.back + 0.14);
  return done(out, d);
}

// --- the long tables ----------------------------------------------------------------------------------

/** A turned and reeded leg on a brass foot, a square block at its head. */
function leg(out, d, x, z, top, r = 0.052) {
  const b = r * 2.05;
  const at = (s) => s.at({ x, z });
  const head = 0.12;
  out.add('mahogany', at(box(b, head, b, 0.005).at({ y: top - head / 2 }).shiftUv(x, z)), 0.95);
  if (d) for (const ry of [0, 1, 2, 3]) out.add('mahogany', at(lathe([[0.03, 0], [0.032, 0.003], [0.026, 0.007], [0.014, 0.004], [0.008, 0.008], [0, 0.009]], 14, { crease: 40 }).at({ rx: Math.PI / 2, z: b / 2 - 0.0006, y: top - head / 2 }).at({ ry: (ry * Math.PI) / 2 })));
  const y1 = top - head;
  out.add('gilt', at(lathe(d ? [[0.02, 0], [0.03, 0.003], [0.033, 0.014], [0.028, 0.026], [0.024, 0.034], [0.03, 0.04], [0.031, 0.048], [0.025, 0.054]] : [[0.022, 0], [0.033, 0.014], [0.026, 0.054]], pick(d, 16, 8), { crease: 45 })));
  // foot, tapering reeded shaft, a turned collar under the block
  out.add('mahogany', at(lathe(d ? [[0.024, 0.0535], [0.034, 0.062], [0.043, 0.082], [0.04, 0.102], [0.03, 0.112], [0.034, 0.12], [0.034, 0.128]] : [[0.024, 0.0535], [0.043, 0.082], [0.032, 0.12]], pick(d, 18, 8), { crease: 45 })));
  const [y0, y2] = [0.1275, y1 - 0.085];
  if (d) {
    const n = 12;
    const s = grid(1, 1, (u, v) => {
      const a = u * TAU;
      const k = lerp(0.034, r - 0.003, v) - 0.0045 * (1 - Math.abs(Math.sin((a * n) / 2))) * smooth(0, 0.08, Math.min(v, 1 - v));
      return [Math.sin(a) * k, lerp(y0, y2, v), Math.cos(a) * k];
    }, { us: Array.from({ length: n * 2 + 1 }, (_, i) => i / (n * 2)), vs: [0, 0.05, 0.1, 0.9, 0.95, 1], uv: (u, v) => [v * 0.4, u * 0.3] });
    s.crease = 50;
    out.add('mahogany', at(s));
  } else out.add('mahogany', at(lathe([[0.034, y0], [r - 0.003, y2]], 8, { grain: 'up' })));
  out.add('mahogany', at(lathe(d ? [[r - 0.004, y2 - 0.0005], [r + 0.004, y2 + 0.008], [r + 0.006, y2 + 0.018], [r - 0.004, y2 + 0.028], [r - 0.012, y2 + 0.036], [r - 0.006, y2 + 0.05], [r, y2 + 0.066], [r, y1 + 0.001]] : [[r - 0.004, y2 - 0.0005], [r + 0.006, y2 + 0.02], [r, y1 + 0.001]], pick(d, 20, 8), { crease: 45 })));
}

/** The leather round a rectangular felt, sewn in panels, cup holders along the players' side. */
function boxRail(out, d, t, cups) {
  const hw = 0.052;
  const plan = rectPlan(t.felt[0] + 0.008 + hw * 2, t.felt[1] + 0.008 + hw * 2, 0.115, pick(d, 9, 3), pick(d, 16, 2));
  const y = t.top + 0.012;
  const path = plan(0).map(([x, z]) => [x, y, z]);
  out.add('leather-rail', sweep(path, () => pillow(hw, 0.031, pick(d, 16, 7)), { closed: true, fixed: true, crease: 70 }));
  for (const x of cups) cup(out, d, x, y + 0.0305, t.felt[1] / 2 + 0.004 + hw);
  // welts across it, where one hide meets the next
  if (d) {
    const z = t.felt[1] / 2 + 0.004 + hw;
    for (const f of [-1, 1]) for (const x of [-0.62, 0, 0.62]) out.add('leather-rail', sweep(pillow(hw + 0.0012, 0.0322, 20).slice(0, 20).map(([a, b]) => [x + (f > 0 ? 0.0775 : 0), y + b, f * z + a]), () => circle(0.0024, 5), { closed: true, crease: 80 }), 0.7);
  }
}

/** A long table on six reeded legs: its apron, a panelled frieze, a shelf low between the legs. */
export function longTable(name, t, { d }) {
  const out = new Piece(name);
  const plan = rectPlan(t.w, t.deep, t.r, pick(d, 9, 3), pick(d, 3, 1));
  const p = (off) => plan(-off);
  apron(out, p, 0.006, t.top, d, 0.13, !t.felt);
  if (t.felt) boxRail(out, d, t, t.cups ?? []);
  const under = t.top - 0.13;
  // the frieze under it, set in, fielded between the legs
  const fw = t.w - 0.3;
  const fd = t.deep - 0.26;
  out.add('mahogany', box(fw, 0.1, fd, 0.004).at({ y: under - 0.05 }), 0.85);
  const lx = [-fw / 2 + 0.03, 0, fw / 2 - 0.03];
  for (const x of lx) for (const f of [-1, 1]) leg(out, d, x, f * (fd / 2 - 0.018), under);
  if (d) {
    for (const f of [-1, 1]) {
      const w = fw / 2 - 0.2;
      for (const e of [-1, 1]) {
        out.add('mahogany', fielded(w, 0.078, d).at({ ry: f > 0 ? 0 : Math.PI }).at({ x: (e * (fw / 2 - 0.03)) / 2, y: under - 0.052, z: (f * fd) / 2 }));
        out.add('gilt', box(w * 0.5, 0.0035, 0.007, 0.0008).at({ x: (e * (fw / 2 - 0.03)) / 2, y: under - 0.052, z: f * (fd / 2 + 0.0076) }));
      }
      out.add('mahogany', fielded(fd - 0.26, 0.078, d).at({ ry: (f * Math.PI) / 2 }).at({ x: (f * fw) / 2, y: under - 0.052 }));
    }
  }
  // the shelf low between the legs, a brass gallery along its edge
  out.add('mahogany', box(fw - 0.02, 0.024, fd - 0.16, 0.006).at({ y: 0.2 }).shiftUv(0.3, 0.4), 0.9);
  for (const x of lx) out.add('mahogany', box(0.05, 0.05, fd - 0.06, 0.006).at({ x, y: 0.176 }), 0.85);
  for (const f of [-1, 1]) out.add('gilt', rod([-fw / 2 + 0.03, 0.226, f * (fd / 2 - 0.1)], [fw / 2 - 0.03, 0.226, f * (fd / 2 - 0.1)], 0.0055, pick(d, 7, 4)));
  if (d) for (const f of [-1, 1]) for (let i = 0; i < 9; i++) out.add('gilt', rod([lerp(-fw / 2 + 0.06, fw / 2 - 0.06, i / 8), 0.21, f * (fd / 2 - 0.1)], [lerp(-fw / 2 + 0.06, fw / 2 - 0.06, i / 8), 0.226, f * (fd / 2 - 0.1)], 0.0035, 5, { caps: false }));
  dropBox(out, d, 0.5, under - 0.1, -fd / 2 + 0.12);
  return done(out, d);
}

/** The money wheel's counter: a closed, panelled cabinet with a foot rail along the players' side. */
export function wheelCounter(name, t, { d }) {
  const out = new Piece(name);
  const p = (off) => rectPlan(t.w, t.deep, t.r, pick(d, 9, 3), pick(d, 3, 1))(-off);
  apron(out, p, 0.006, t.top, d, 0.13);
  boxRail(out, d, t, t.cups ?? []);
  cabinet(out, d, { w: t.w - 0.34, deep: t.deep - 0.36, z: -0.02, top: t.top - 0.13, panels: 4 });
  return done(out, d);
}

/** The craps tub: panelled mahogany round its whole outside, the chip rail, the leather armrest. */
export function crapsTub(name, t, { d }) {
  const out = new Piece(name);
  const [fw, fd] = t.felt;
  const [l0, l1] = t.ledge;
  const plan = (off) => rectPlan(fw + off * 2, fd + off * 2, t.corner + off, pick(d, 12, 4), pick(d, 4, 1))(0);
  const top = t.rail - 0.045;
  const wall = l1 - 0.03;
  // toe space, base moulding, wall, cornice under the chip rail
  out.add('lacquer', band(plan, [[wall - 0.04, 0], [wall - 0.04, 0.09]]));
  out.add('mahogany', band(plan, d
    ? [[wall - 0.05, 0.075], [wall + 0.018, 0.075], [wall + 0.026, 0.08], [wall + 0.026, 0.14], [wall + 0.02, 0.15], [wall + 0.008, 0.154], [wall + 0.004, 0.166], [wall, 0.172], [wall, 0.79], [wall + 0.006, 0.796], [wall + 0.008, 0.808], [wall + 0.016, 0.82], [wall + 0.026, 0.826], [wall + 0.026, 0.9], [wall + 0.03, 0.906], [l1 - 0.002, 0.912], [l1 + 0.006, 0.93], [l1 + 0.008, 0.945], [l1 + 0.008, top - 0.012], [l1 + 0.003, top - 0.003], [l1 - 0.006, top]]
    : [[wall - 0.05, 0.075], [wall + 0.026, 0.075], [wall + 0.026, 0.14], [wall, 0.17], [wall, 0.79], [wall + 0.026, 0.826], [wall + 0.026, 0.9], [l1 + 0.008, 0.945], [l1 + 0.008, top - 0.01], [l1 - 0.006, top]], 34));
  // the chip rail: two grooves worn into the top
  out.add('mahogany', band(plan, (d
    ? [[l1 - 0.006, top], [l1 - 0.018, top], [l1 - 0.022, top - 0.004], [l1 - 0.03, top - 0.013], [l1 - 0.046, top - 0.013], [l1 - 0.054, top - 0.004], [l1 - 0.058, top], [l1 - 0.066, top], [l1 - 0.07, top - 0.004], [l1 - 0.078, top - 0.013], [l1 - 0.094, top - 0.013], [l1 - 0.102, top - 0.004], [l1 - 0.106, top], [l0 - 0.02, top]]
    : [[l1 - 0.006, top], [l1 - 0.02, top - 0.009], [l1 - 0.1, top - 0.009], [l0 - 0.02, top]]), 30), 0.92);
  out.add('mahogany', band(plan, [[l0 - 0.008, top - 0.002], [l0 - 0.008, t.wall], [0, t.wall]]), 0.8);
  for (const [y, k] of d ? [[0.108, wall + 0.026], [0.844, wall + 0.026], [0.874, wall + 0.026]] : [[0.108, wall + 0.026], [0.86, wall + 0.026]]) out.add('gilt', band(plan, [[k - 0.0005, y], [k + 0.0026, y + 0.001], [k + 0.0026, y + 0.007], [k - 0.0005, y + 0.008]], 30));
  // panels: five along each side, one at each end, one bent round each corner, studded pilasters between
  const [y0, y1] = [0.196, 0.768];
  const h = y1 - y0;
  const [hw, hd] = [fw / 2 - t.corner, fd / 2 - t.corner];
  const r = t.corner + wall;
  const put = (s, x, z, tint = 1) => out.add('mahogany', wrapped(s.at({ y: (y0 + y1) / 2 }), plan, wall, along(plan, wall, x, z)), tint);
  const stile = (x, z) => {
    put(box(0.05, h + 0.03, 0.02, 0.004), x, z, 0.86);
    if (d) out.add('gilt', wrapped(tacks([[0, y0 + 0.06, 0.0106], [0, y1 - 0.06, 0.0106]], 0.08, 0.0065, () => [0, 0, 1], false, 8), plan, wall, along(plan, wall, x, z)));
  };
  for (const f of [-1, 1]) {
    const bay = (hw * 2) / 5;
    for (let k = 0; k < 5; k++) put(fielded(bay - 0.076, h, d).shiftUv(k * 0.27, f * 0.2), -hw + (k + 0.5) * bay, f * (fd / 2 + wall));
    for (let k = 0; k <= 5; k++) stile(-hw + k * bay, f * (fd / 2 + wall));
    put(fielded(hd * 2 - 0.076, h, d).shiftUv(f * 0.4, 0.1), f * (fw / 2 + wall), 0);
    for (const e of [-1, 1]) stile(f * (fw / 2 + wall), e * hd);
    if (d) for (const e of [-1, 1]) put(fielded((r * Math.PI) / 2 - 0.084, h, d, 8).shiftUv(e * 0.3, f * 0.6), f * (hw + r * Math.SQRT1_2), e * (hd + r * Math.SQRT1_2));
  }
  // the armrest over the wall
  const path = plan(l0 * 0.5).map(([x, z]) => [x, t.rail - 0.006, z]);
  out.add('leather-rail', sweep(path, () => pillow(0.049, 0.035, pick(d, 16, 7)), { closed: true, fixed: true, crease: 70 }));
  if (d) {
    // (a brass bead where the leather meets the chip rail)
    out.add('gilt', tube(plan(l0 + 0.004).map(([x, z]) => [x, top + 0.0022, z]), 0.0032, 6, { closed: true, fixed: true }));
  }
  return done(out, d);
}

/** The poker table's two drums, under its own top. */
export function pokerBase(name, t, { d }) {
  const out = new Piece(name);
  const top = t.top + t.apron - 0.0004;
  for (const e of [-1, 1]) drum(out, d, { x: e * t.x, z: 0, top, r: 0.115, foot: 0.3 });
  out.add('mahogany', box(t.x * 2 - 0.18, 0.085, 0.055, 0.008).at({ y: 0.22 }), 0.9);
  if (d) out.add('gilt', [box(t.x * 2 - 0.19, 0.004, 0.0602, 0.001).at({ y: 0.232 }), box(t.x * 2 - 0.19, 0.004, 0.0602, 0.001).at({ y: 0.208 })]);
  return done(out, d);
}

// --- the slot hall --------------------------------------------------------------------------------------

/**
 * The end of a slot island, its face at +z, `w` across: a buttoned leather panel in a mahogany
 * frame edged with brass, between two chrome posts, on a black kick under a stepped cornice.
 */
export function islandEnd(name, { w, h, deep }, { d }) {
  const out = new Piece(name);
  const f = deep / 2;
  out.add('lacquer', box(w - 0.02, h - 0.16, deep - 0.02, 0.004).at({ y: 0.08 + (h - 0.16) / 2 }));
  // plinth and cornice
  const plan = (o) => rectPlan(w + o * 2, deep + o * 2, 0.03, pick(d, 4, 1), 1)(0);
  out.add('lacquer', band(plan, d ? [[-0.004, 0], [0.012, 0.001], [0.014, 0.006], [0.014, 0.086], [0.006, 0.096], [-0.01, 0.1], [-0.02, 0.112]] : [[0.012, 0], [0.012, 0.09], [-0.02, 0.112]], 34));
  out.add('brass', band(plan, [[0.0135, 0.04], [0.0166, 0.041], [0.0166, 0.05], [0.0135, 0.051]], 30));
  out.add('brass', band(plan, d ? [[-0.02, h - 0.1], [-0.006, h - 0.096], [0.002, h - 0.084], [0.012, h - 0.066], [0.026, h - 0.054], [0.03, h - 0.044], [0.03, h - 0.022], [0.02, h - 0.012], [0.014, h - 0.004], [0.004, h]] : [[-0.02, h - 0.1], [0.028, h - 0.05], [0.03, h - 0.02], [0.004, h]], 34));
  out.add('brass', lid(plan(0.0042), h));
  // posts at both corners of the face
  for (const e of [-1, 1]) {
    const x = e * (w / 2 - 0.035);
    out.add('chrome', lathe(d ? [[0.03, 0.1], [0.033, 0.106], [0.033, 0.12], [0.026, 0.13], [0.024, 0.14], [0.024, h - 0.14], [0.026, h - 0.13], [0.033, h - 0.12], [0.033, h - 0.106], [0.03, h - 0.1]] : [[0.031, 0.1], [0.024, 0.14], [0.024, h - 0.14], [0.031, h - 0.1]], pick(d, 18, 8), { crease: 45 }).at({ x, z: f - 0.004 }));
  }
  // the panel
  const [pw, ph] = [w - 0.36, h - 0.42];
  const y = 0.12 + (h - 0.24) / 2;
  const z = f - 0.01;
  const frame = (a, b, t, deepness, mat, zz, bevel) => {
    out.add(mat, [box(a + t * 2, t, deepness, bevel).at({ y: y + b / 2 + t / 2, z: zz }), box(a + t * 2, t, deepness, bevel).at({ y: y - b / 2 - t / 2, z: zz })]);
    for (const e of [-1, 1]) out.add(mat, box(t, b, deepness, bevel).at({ x: e * (a / 2 + t / 2), y, z: zz }));
  };
  frame(pw + 0.024, ph + 0.024, 0.05, 0.036, 'mahogany', z + 0.012, 0.008);
  frame(pw, ph, 0.0115, 0.03, 'brass', z + 0.012, 0.004);
  // diamonds: the grid's corners fall on the buttons and the pleats between them, so few hold the shape
  const [a, b] = [0.26, 0.17];
  const lift = buttoned(a, b, 0.042, { pleat: 0.4 });
  const cuts = (len, step) => {
    const n = Math.floor(len / 2 / step - 0.3);
    return [0, 0.012 / len, ...Array.from({ length: n * 2 + 1 }, (_, i) => 0.5 + ((i - n) * step) / len), 1 - 0.012 / len, 1];
  };
  const edge = (x, yy) => smooth(0, 0.03, Math.min(pw / 2 - Math.abs(x), ph / 2 - Math.abs(yy)));
  const s = grid(1, 1, (u, v) => {
    const [x, yy] = [(u - 0.5) * pw, (v - 0.5) * ph];
    return [x, yy + y, z + 0.001 + lift(x, yy) * edge(x, yy)];
  }, { us: cuts(pw, a / pick(d, 8, 4)), vs: cuts(ph, b / pick(d, 4, 2)), uv: (u, v) => [u * pw, v * ph] });
  s.crease = 70;
  // the room's light comes down soft on it: the folds hold their own shade
  s.paint(([x, yy, q]) => lerp(0.3, 1, smooth(0, 0.03, q - z)) * lerp(0.8, 1, smooth(-ph / 2, ph / 2, yy - y)));
  out.add('leather-red', s);
  if (d) out.add('brass', buttonsOn(a, b, pw - 0.06, ph - 0.06).map(([x, yy]) => lathe([[0.0125, 0], [0.0105, 0.0055], [0, 0.0085]], 8, { crease: 80 }).at({ rx: Math.PI / 2, x, y: yy + y, z: z + 0.0015 })));
  return done(out, d, { reach: 0.25 });
}
