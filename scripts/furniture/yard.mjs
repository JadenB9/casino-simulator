// The Tin Yard's: crates and pallets of sawn boards nailed up, steel drums, one with a fire in it,
// the scrap heap, the workbench with its vice, the plank bench. Sizes from furniture-spec.ts.

import { Piece, Soup, TAU, box, circle, curve, lathe, lerp, rng, rod, roundRect, sweep, tacks, tube } from './kit.mjs';
import { prop } from './found.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);
const done = (p, d, o = {}) => p.shade({ reach: 0.28, rays: pick(d, 56, 36), skip: ['@fire', 'flame'], ...o });

/** Boards cut from a shared stock (its picture's grain runs up it): each its own weathering. */
function yard(out, seed) {
  const rnd = rng(seed);
  /** A sawn board (its size and place as `box` and `at` take them), never quite true. */
  const board = (w, h, t, at, wobble = 0.004) => {
    const tone = 0.62 + rnd() * 0.5;
    const warm = (rnd() - 0.5) * 0.12;
    out.add('timber', box(w, h, t, 0.003).crossGrain().shiftUv(rnd() * 3, rnd() * 3).at({ ...at, rx: (at.rx ?? 0) + (rnd() - 0.5) * wobble, ry: (at.ry ?? 0) + (rnd() - 0.5) * wobble, rz: (at.rz ?? 0) + (rnd() - 0.5) * wobble }), [Math.min(1, tone * (1 + warm)), Math.min(1, tone), Math.min(1, tone * (1 - warm))]);
  };
  return { rnd, board };
}

/** Nail heads at points on a face looking along `n`. */
const nails = (pts, n, r = 0.0045) => {
  const s = [];
  for (const p of pts) s.push(tacks([p, p.map((v, i) => v + (n[i] ? 0 : 1e-4))], 1, r, () => n, false, 5));
  return s;
};

/** A shipping crate: slatted sides between corner battens, a cleated lid that will take a sitter. */
export function crate(name, spec, { d }) {
  const out = new Piece(name);
  const { board, rnd } = yard(out, 21);
  const { w, h, d: deep } = spec;
  const t = 0.02;
  const rows = pick(d, 4, 2);
  const slat = (h - 0.05) / rows;
  // a dark inside, seen through the gaps
  out.add('timber', box(w - 0.06, h - 0.06, deep - 0.06, 0).at({ y: h / 2 - 0.01 }), 0.1);
  for (let k = 0; k < rows; k++) {
    const y = 0.022 + slat * (k + 0.5);
    for (const e of [-1, 1]) {
      board(w - 0.05, slat - 0.01, t, { y, z: e * (deep / 2 - 0.025) });
      board(deep - 0.05, slat - 0.01, t, { x: e * (w / 2 - 0.025), y, ry: Math.PI / 2 });
    }
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    board(0.075, h - 0.026, 0.015, { x: x * (w / 2 - 0.0385), y: h / 2 - 0.01, z: z * (deep / 2 - 0.0085) }, 0.001);
    board(0.06, h - 0.026, 0.015, { x: x * (w / 2 - 0.0085), y: h / 2 - 0.01, z: z * (deep / 2 - 0.047), ry: Math.PI / 2 }, 0.001);
    if (d) for (let k = 0; k < rows; k++) out.add('steel', nails([-0.018, 0.018].map((o) => [x * (w / 2 - 0.0385) + o, 0.022 + slat * (k + 0.5) + o * 0.6, z * (deep / 2 - 0.001)]), [0, 0, z]));
  }
  // the lid: boards across, their tops at the plan's height
  const planks = pick(d, 5, 3);
  const pw = (deep - 0.004) / planks;
  for (let k = 0; k < planks; k++) {
    board(w - 0.004, 0.022, pw - 0.006, { y: h - 0.011, z: -deep / 2 + 0.002 + pw * (k + 0.5) }, 0.0015);
    if (d) out.add('steel', nails([-1, 1].flatMap((e) => [-0.02, 0.02].map((o) => [e * (w / 2 - 0.035), h - 0.0002, -deep / 2 + 0.002 + pw * (k + 0.5) + o])), [0, 1, 0]));
  }
  // a stencil: a strip of old paint across one side
  if (d) out.add('steel', box(0.2, 0.05, 0.003, 0.001).at({ x: 0.02 + rnd() * 0.02, y: h * 0.56, z: deep / 2 - 0.0135 }), [0.35, 0.05, 0.04]);
  return done(out, d);
}

/** A steel drum (Poly Haven's Barrel_01), its paint gone over by textures.mjs. */
export async function barrel(name, spec, { d, stage }) {
  const out = new Piece(name);
  const s = await prop(stage, 'Barrel_01', { tris: pick(d, 2000, 420) });
  const k = spec.w / 0.5645;
  out.add('barrel', s.map(([x, y, z]) => [x * k, Math.max(0, ((y + 0.007) / 0.88) * spec.h), z * k], (n) => n));
  return done(out, d);
}

/** A drum cut open and burning: the same steel, holes punched round it, coals and flame at its mouth. */
export async function drumFire(name, spec, { d }) {
  const out = new Piece(name);
  // (the flames reach the plan's height, the drum itself cut down to stand under them)
  const h = 0.72;
  const r = 0.283;
  const seg = pick(d, 32, 14);
  const rib = (y) => (d ? [[r, y - 0.018], [r + 0.009, y - 0.006], [r + 0.009, y + 0.006], [r, y + 0.018]] : [[r + 0.005, y]]);
  const rnd = rng(8);
  const burnt = (s) => s.paint(([x, y, z]) => {
    // the paint burnt off from the mouth down, rust streaks round it
    const a = Math.atan2(x, z);
    const n = 0.5 + 0.5 * Math.sin(a * 5 + Math.sin(a * 13) * 1.4);
    const k = Math.max(0, Math.min(1, (y / h - 0.35 - n * 0.25) / 0.35));
    return [lerp(0.8, 0.16, k), lerp(0.62, 0.11, k), lerp(0.5, 0.09, k)];
  });
  out.add('rust', burnt(lathe([[r - 0.012, 0], [r, 0.004], [r + 0.006, 0.014], [r, 0.024], ...rib(h * 0.34), ...rib(h * 0.67), [r, h - 0.02], [r + 0.008, h - 0.008], [r + 0.004, h], [r - 0.006, h - 0.002]], seg, { crease: 50 })));
  out.add('rust', lathe([[r - 0.006, h - 0.002], [r - 0.012, h - 0.02], [r - 0.012, h - 0.24]], seg), 0.16);
  // the punched holes, their edges burred, the fire behind them
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + (rnd() - 0.5) * 0.2;
    const y = 0.17 + (k % 3) * 0.055 + rnd() * 0.02;
    const q = 0.021 + rnd() * 0.008;
    out.add('@fire', lathe([[q, 0], [0, 0]], pick(d, 9, 5)).at({ rx: Math.PI / 2 }).map(([x, yy, z]) => [x, yy, z + r + 0.0015]).at({ y, ry: a }));
    if (d) out.add('rust', tube(circle(q, 10).map(([x, yy]) => [x, yy, r + 0.002]), 0.0035, 4, { closed: true, up: [0, 0, 1] }).at({ y, ry: a }), 0.3);
  }
  // the coals, heaped and glowing between their dark crusts
  for (let k = 0; k < pick(d, 22, 9); k++) {
    const a = rnd() * TAU;
    const q = Math.sqrt(rnd()) * (r - 0.06);
    const s = 0.032 + rnd() * 0.03;
    const lump = box(s * 1.5, s, s * 1.2, s * 0.25).at({ x: Math.sin(a) * q, y: h - 0.11 + rnd() * 0.035 + (0.05 - q * 0.14), z: Math.cos(a) * q, rx: rnd() * 3, ry: rnd() * 3 });
    if (k % 3 === 0) out.add('@fire', zeroUv(lump));
    else out.add('rust', lump, 0.08);
  }
  // the flames: tongues crossed on the coals, their edges in the picture
  for (let k = 0; k < pick(d, 5, 3); k++) {
    const a = (k / pick(d, 5, 3)) * Math.PI;
    const [fw, fh] = [0.2 + rnd() * 0.05, 0.24 + rnd() * 0.08];
    const cell = k % 2;
    const s = new Soup();
    s.quad([-fw, 0, 0], [fw, 0, 0], [fw, fh, 0], [-fw, fh, 0], [cell / 2, 1], [(cell + 1) / 2, 1], [(cell + 1) / 2, 0], [cell / 2, 0]);
    out.add('flame', s.at({ x: (rnd() - 0.5) * 0.05, y: h - 0.13, z: (rnd() - 0.5) * 0.05, ry: a }));
  }
  return done(out, d);
}

const zeroUv = (s) => {
  s.t = s.t.map(() => 0.5);
  return s;
};

/** Pallets stacked, each a little round from the one under it. */
export function pallets(name, spec, { d }) {
  const out = new Piece(name);
  const { board, rnd } = yard(out, 4);
  const [w, deep] = [spec.w - 0.045, spec.d - 0.045];
  const lift = 0.15;
  for (let k = 0; k < 4; k++) {
    const y0 = k * lift;
    const turn = (k % 2 ? 1 : -1) * (0.012 + rnd() * 0.02);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const put = (x, y, z, o = {}) => ({ x: x * c + z * s, y: y0 + y, z: -x * s + z * c, ry: turn + (o.ry ?? 0) });
    const top = pick(d, 7, 5);
    // (one of the top boards is gone from the third)
    for (let i = 0; i < top; i++) if (!(k === 2 && i === 4)) board(w, 0.02, d ? 0.095 : 0.14, put(0, 0.134, -deep / 2 + 0.05 + (i * (deep - 0.1)) / (top - 1)), 0.006);
    for (const x of [-1, 0, 1]) {
      if (d) {
        for (const z of [-1, 0, 1]) board(0.1, 0.078, 0.13, put(x * (w / 2 - 0.05), 0.065, z * (deep / 2 - 0.066)), 0.004);
        board(0.1, 0.02, deep, put(x * (w / 2 - 0.05), 0.114, 0), 0.002);
      } else board(0.1, 0.098, deep, put(x * (w / 2 - 0.05), 0.075, 0), 0.002);
    }
    for (const z of [-1, 0, 1]) board(w, 0.02, 0.1, put(0, 0.016, z * (deep / 2 - 0.05)), 0.003);
  }
  return done(out, d);
}

/** A corrugated sheet, bent a little, w by l. */
function sheet(w, l, waves, d, bow = 0.05) {
  return grid2(pick(d, waves * 4, waves * 2), 3, (u, v) => [(u - 0.5) * w, Math.cos(u * waves * TAU) * 0.011 + bow * (1 - (v * 2 - 1) ** 2), (v - 0.5) * l]);
}
function grid2(nu, nv, f) {
  const s = new Soup();
  s.crease = 70;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const q = [f(i / nu, j / nv), f((i + 1) / nu, j / nv), f((i + 1) / nu, (j + 1) / nv), f(i / nu, (j + 1) / nv)];
    const uv = q.map((p) => [p[0], p[2]]);
    s.quad(q[0], q[3], q[2], q[1], uv[0], uv[3], uv[2], uv[1]);
    // its other side
    s.quad(...q.map(([x, y, z]) => [x, y - 0.002, z]), ...uv);
  }
  return s;
}

/** The scrap heap: a drum on its side, tyres, corrugated sheet, pipe, beam ends and boards. */
export async function scrap(name, spec, { d, stage }) {
  const out = new Piece(name);
  const { board } = yard(out, 13);
  const drum = (await prop(stage, 'Barrel_01', { tris: pick(d, 1500, 320) })).at({ y: -0.43 });
  out.add('barrel', drum.at({ rz: Math.PI / 2, s: 0.95 }).at({ x: -0.42, y: 0.272, z: -0.34, ry: 0.35 }), [0.8, 0.72, 0.66]);
  const tyre = (await prop(stage, 'old_tyre', { tris: pick(d, 1300, 260) }));
  out.add('tyre', [tyre.at({ x: 0.52, y: 0.082, z: 0.28, rx: Math.PI / 2 }), tyre.at({ x: 0.47, y: 0.24, z: 0.25, rx: Math.PI / 2 + 0.08, rz: 1 }), tyre.at({ x: 0.02, y: 0.3, z: 0.52, rx: -0.42, rz: 0.4 })]);
  out.add('rust', sheet(0.85, 1.05, 9, d).at({ x: 0.05, y: 0.62, z: -0.12, rx: 0.16, ry: 0.5, rz: -0.34 }), [0.95, 0.85, 0.78]);
  out.add('rust', sheet(0.62, 0.95, 7, d, 0.03).at({ x: -0.42, y: 0.66, z: 0.08, rx: 0.5, ry: -0.4, rz: 0.2 }), [0.7, 0.76, 0.8]);
  // an engine block of a thing, and pipe through it all
  out.add('rust', box(0.46, 0.32, 0.36, 0.02).at({ x: 0.56, y: 0.16, z: -0.42, ry: 0.5 }), 0.5);
  if (d) for (let k = 0; k < 4; k++) out.add('steel', lathe([[0.045, 0], [0.045, 0.05], [0.036, 0.052], [0.034, 0.02], [0, 0.02]], 12).at({ x: -0.15 + k * 0.1, y: 0.16 }).at({ x: 0.56, y: 0.16, z: -0.42, ry: 0.5 }), 0.7);
  const pipe = (a, b, r, mat, tint) => out.add(mat, [rod(a, b, r, pick(d, 12, 6)), ...(d ? [0.02, 0.98].map((t) => { const p = a.map((v, i) => lerp(v, b[i], t)); const q = a.map((v, i) => lerp(v, b[i], t + (t < 0.5 ? 0.035 : -0.035))); return rod(p, q, r * 1.22, 12); }) : [])], tint);
  pipe([-0.75, 0.16, 0.42], [0.6, 0.98, -0.2], 0.034, 'rust', 0.8);
  pipe([0.8, 0.28, 0.05], [-0.5, 0.86, -0.42], 0.024, 'steel', 1);
  // a girder's end standing out of it
  const I = [[-0.05, -0.06], [0.05, -0.06], [0.05, -0.05], [0.006, -0.044], [0.006, 0.044], [0.05, 0.05], [0.05, 0.06], [-0.05, 0.06], [-0.05, 0.05], [-0.006, 0.044], [-0.006, -0.044], [-0.05, -0.05]];
  out.add('rust', sweep([[-0.05, 0.1, -0.5], [0.22, 1.1, 0.02]], () => I, { crease: 20 }), 0.75);
  board(1.3, 0.026, 0.14, { x: 0.05, y: 0.72, z: 0.3, rx: 0.2, ry: 0.25, rz: 0.36 });
  board(1.1, 0.026, 0.12, { x: -0.2, y: 0.5, z: 0.52, rx: 0.5, ry: -0.3, rz: -0.2 });
  board(0.9, 0.05, 0.08, { x: 0.35, y: 0.42, z: 0.55, ry: 0.8, rz: 0.15 });
  // a coil of cable over a corner
  if (d) out.add('steel', [0, 1, 2].map((k) => tube(circle(0.15 - k * 0.006, 22).map(([x, z]) => [x, 0, z]), 0.009, 5, { closed: true }).at({ x: -0.72, y: 0.05 + k * 0.018, z: 0.45, rx: 0.06 * k, rz: 0.1 })), 0.25);
  return done(clampBox(out, spec), d, { reach: 0.4 });
}

/** Everything held inside the plan's box and off the floor's underside. */
function clampBox(piece, { w, d: deep, h }) {
  const lim = [w / 2 - 0.005, 0, deep / 2 - 0.005];
  for (const s of piece.parts.values()) for (let i = 0; i < s.p.length; i += 3) {
    for (const k of [0, 2]) s.p[i + k] = Math.max(-lim[k], Math.min(lim[k], s.p[i + k]));
    s.p[i + 1] = Math.max(0, Math.min(h, s.p[i + 1]));
  }
  return piece;
}

/** The workbench: a thick laminated top on a steel frame, a vice, a lamp, tools left out on it. */
export async function workbench(name, spec, { d, stage }) {
  const out = new Piece(name);
  const { board } = yard(out, 31);
  const { w, d: deep } = spec;
  const top = 0.94;
  const n = pick(d, 5, 3);
  for (let k = 0; k < n; k++) board(w - 0.01, 0.055, (deep - 0.01) / n - 0.002, { y: top - 0.0275, z: -deep / 2 + 0.005 + ((deep - 0.01) / n) * (k + 0.5) }, 0.0008);
  for (let k = 0; k < 3; k++) board(w - 0.156, 0.022, 0.19, { y: 0.24, z: -0.2 + k * 0.2 }, 0.004);
  const L = (q) => [[-q, -q], [q, -q], [q, -q + 0.006], [-q + 0.006, -q + 0.006], [-q + 0.006, q], [-q, q]];
  const [x, z] = [w / 2 - 0.06, deep / 2 - 0.06];
  for (const e of [-1, 1]) {
    for (const f of [-1, 1]) out.add('steel', sweep([[e * x, 0, f * z], [e * x, top - 0.055, f * z]], () => L(0.028).map(([a, b]) => [a * -e * f, b * 1]), { crease: 20, up: [0, 0, -f] }));
    out.add('steel', box(0.04, 0.05, 2 * z, 0.003).at({ x: e * x, y: top - 0.082 }));
    out.add('steel', box(2 * x, 0.05, 0.03, 0.003).at({ y: top - 0.082, z: e * z }));
    out.add('steel', box(0.03, 0.03, 2 * z, 0.003).at({ x: e * x, y: 0.215 }));
  }
  const vice = await prop(stage, 'bench_vice_01', { tris: pick(d, 1300, 320), k: 0.95 });
  out.add('vice', vice.at({ x: w / 2 - 0.24, y: top - 0.001, z: deep / 2 - 0.21 }).map((p) => (p[1] < top - 0.001 ? [p[0], top - 0.001, p[2]] : p), (q) => q));
  // the lamp: a jointed arm, a spun shade, its bulb
  const [lx, lz] = [-w / 2 + 0.2, -deep / 2 + 0.13];
  const joint = [lx + 0.05, top + 0.31, lz + 0.03];
  const head = [lx + 0.24, top + 0.5, lz + 0.14];
  out.add('steel', lathe([[0.075, 0], [0.078, 0.004], [0.078, 0.014], [0.06, 0.022], [0.012, 0.028]], pick(d, 22, 10)).at({ x: lx, y: top, z: lz }), 0.8);
  out.add('steel', [rod([lx, top + 0.02, lz], joint, 0.0075, pick(d, 8, 4)), rod(joint, head, 0.0075, pick(d, 8, 4)), lathe([[0.016, -0.012], [0.016, 0.012]], 10).at({ x: joint[0], y: joint[1], z: joint[2], rx: Math.PI / 2 })]);
  const shade = lathe(d ? [[0.012, 0.055], [0.022, 0.052], [0.028, 0.02], [0.05, 0], [0.08, -0.035], [0.088, -0.055], [0.086, -0.055], [0.078, -0.034], [0.048, -0.003], [0.02, 0.01]].reverse() : [[0.02, 0.01], [0.086, -0.055], [0.05, 0], [0.012, 0.055]], pick(d, 20, 9), { crease: 60 });
  out.add('steel', shade.at({ rz: 0.5, rx: 0.25 }).at({ x: head[0], y: head[1], z: head[2] }), [0.5, 0.75, 0.6]);
  out.add('@fire', zeroUv(lathe([[0, -0.052], [0.02, -0.046], [0.027, -0.028], [0.016, -0.004]], pick(d, 12, 6), { crease: 80 }).at({ rz: 0.5, rx: 0.25 }).at({ x: head[0], y: head[1], z: head[2] })));
  // left out on it: a hammer, a spanner, a tin of nails, a rag
  const y = top + 0.0005;
  out.add('timber', sweep(curve([[-0.36, y + 0.013, 0.16], [-0.24, y + 0.014, 0.1], [-0.1, y + 0.016, 0.03]], 2), () => roundRect(0.026, 0.02, 0.008, 1), { crease: 50 }).crossGrain(), [0.95, 0.7, 0.45]);
  out.add('steel', [box(0.115, 0.03, 0.03, 0.006).at({ x: -0.09, y: y + 0.016, z: 0.025, ry: 1.1 }), ...(d ? [rod([0.1, y + 0.006, 0.18], [0.3, y + 0.006, 0.12], 0.0075, 6), tube(circle(0.017, 10).map(([a, b]) => [0.315 + a, y + 0.007, 0.115 + b]), 0.0065, 5, { closed: true })] : [])]);
  out.add('steel', lathe([[0.042, 0], [0.043, 0.09], [0.041, 0.09], [0.04, 0.06], [0, 0.058]], pick(d, 18, 8)).at({ x: 0.18, y, z: -0.18 }), [0.7, 0.35, 0.25]);
  out.add('steel', box(0.36, 0.16, 0.2, 0.008).at({ x: -0.35, y: 0.333, z: -0.02, ry: 0.2 }), [0.75, 0.12, 0.08]);
  if (d) out.add('steel', tube([[-0.45, 0.415, -0.04], [-0.45, 0.45, -0.04], [-0.26, 0.45, 0], [-0.26, 0.415, 0]], 0.007, 6));
  return done(out, d);
}

/** Boards laid over two crates' ends: the yard's bench. */
export function plankBench(name, spec, { d }) {
  const out = new Piece(name);
  const { board } = yard(out, 9);
  const { w, d: deep, top: t } = spec;
  // three planks: the middle one where people sit
  for (let k = -1; k <= 1; k++) board(w - 0.004, 0.045, deep / 3 - 0.006, { y: t - 0.0225, z: k * (deep / 3) }, 0.001);
  for (const x of [-0.62, 0.62]) {
    out.add('timber', box(0.36, t - 0.08, deep - 0.09, 0).at({ x, y: (t - 0.07) / 2 }), 0.1);
    const rows = 3;
    const s = (t - 0.055) / rows;
    for (let k = 0; k < rows; k++) {
      const y = 0.005 + s * (k + 0.5);
      for (const e of [-1, 1]) {
        board(0.4, s - 0.009, 0.018, { x, y, z: e * (deep / 2 - 0.035) });
        board(deep - 0.09, s - 0.009, 0.018, { x: x + e * 0.19, y, ry: Math.PI / 2 });
      }
    }
    for (const e of [-1, 1]) for (const f of [-1, 1]) board(0.05, t - 0.05, 0.016, { x: x + e * 0.176, y: (t - 0.048) / 2, z: f * (deep / 2 - 0.018) }, 0.001);
  }
  if (d) out.add('steel', nails([-1, 1].flatMap((e) => [-1, 0, 1].flatMap((f) => [-0.15, 0.15].map((o) => [e * 0.62 + o, t - 0.0002, f * (deep / 3)]))), [0, 1, 0]));
  return done(out, d);
}

/** The flames' picture: two tongues side by side, their edges and holes in the alpha. */
export async function flameSheet(sharp) {
  const [W, H] = [256, 256];
  const data = Buffer.alloc(W * H * 4);
  const rnd = rng(99);
  const grid = Array.from({ length: 33 * 33 }, () => rnd());
  const noise = (x, y) => {
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - ix, y - iy].map((t) => t * t * (3 - 2 * t));
    const g = (a, b) => grid[(((b % 32) + 32) % 32) * 33 + (((a % 32) + 32) % 32)];
    return lerp(lerp(g(ix, iy), g(ix + 1, iy), fx), lerp(g(ix, iy + 1), g(ix + 1, iy + 1), fx), fy);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const cell = x < W / 2 ? 0 : 1;
    const u = ((x % (W / 2)) / (W / 2)) * 2 - 1;
    const v = 1 - y / H;
    const wob = (noise(u * 2 + cell * 9 + 5, v * 4) - 0.5) * 0.7 * v;
    const lick = 0.55 + 0.45 * noise(u * 4 + cell * 17, 3 + cell * 5);
    const wide = Math.sqrt(Math.max(0, 1 - v / lick)) * (0.75 - v * 0.2);
    const inside = wide > 0 ? 1 - Math.abs(u + wob) / wide : -1;
    const f = Math.max(0, Math.min(1, inside * 1.6 - (noise(u * 5 + 3, v * 7 + cell * 8) - 0.35) * v * 1.2));
    const o = (y * W + x) * 4;
    data[o] = 255;
    data[o + 1] = Math.round(lerp(70, 225, f ** 1.3 * (1 - v * 0.45)));
    data[o + 2] = Math.round(lerp(8, 130, f ** 3));
    data[o + 3] = Math.round(255 * Math.min(1, f * 2.2));
  }
  return sharp(data, { raw: { width: W, height: H, channels: 4 } });
}
