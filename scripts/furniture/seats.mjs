// The chairs and stools: the casino table chair and its Hold'em cousin, the salon's channelled
// tub chairs, the swivel stools, the bar stool, the bingo hall's stacking chair and the parlour's
// stool. Each is made to furniture-spec.ts's sizes and its own built seat height (furniture.ts
// BUILT_TOP); `d` is the detail: 1 near, 0 for Low.

import { Piece, Soup, TAU, box, buttoned, buttonsOn, circle, curve, grid, lathe, lerp, loft, piping, rectPlan, rod, roundPlan, roundRect, smooth, sweep, tacks, tube } from './kit.mjs';

/** Finer in the high pack, coarser in the low one. */
const pick = (d, hi, lo) => (d ? hi : lo);

/** Grid lines with a few extra close to both ends, where a cushion turns over its edge. */
export function edged(n, ends) {
  const e = ends;
  const mid = Array.from({ length: n + 1 }, (_, i) => lerp(e[e.length - 1], 1 - e[e.length - 1], i / n));
  return [...e.slice(0, -1), ...mid, ...e.slice(0, -1).map((x) => 1 - x).reverse()];
}

/**
 * An upholstered back, standing at the origin and facing +z: w wide and h tall, `thick` through its
 * middle, its sides swelling a little and its corners drawn in, buttoned in front when asked.
 * `bend` curves it round the sitter afterwards.
 */
function backPad({ w, h, thick, d, tuft = null, arch = 0, round = 0.07, bend, fronts = [16, 16], cord = 0.0042, cordSides = 6, plumpBack = 0.35, backs = [5, 5], fine = false }) {
  const ha = w / 2;
  const hb = h / 2;
  // a point on the edge of the unit square to the pad's rounded outline
  const rim1 = (a, b) => {
    const side = (c, half) => {
      const c0 = (half - round) / half;
      if (c <= c0) return [round, c * half];
      const g = ((c - c0) / (1 - c0)) * (Math.PI / 4);
      return [Math.cos(g) * round, half - round + Math.sin(g) * round];
    };
    if (Math.abs(a) >= Math.abs(b)) {
      const [o, y] = side(Math.abs(b), hb);
      return [Math.sign(a) * (ha - round + o), Math.sign(b) * y];
    }
    const [o, x] = side(Math.abs(a), ha);
    return [Math.sign(a) * x, Math.sign(b) * (hb - round + o)];
  };
  const shape = (u, v) => {
    const a = u * 2 - 1;
    const b = v * 2 - 1;
    const m = Math.max(Math.abs(a), Math.abs(b));
    let [x, y] = [a * ha, b * hb];
    if (m > 1e-6) {
      const [ex, ey] = rim1(a / m, b / m);
      const k = m ** 3;
      [x, y] = [lerp(x, ex * m, k), lerp(y, ey * m, k)];
    }
    // its sides belly out a little, its top arches
    x *= 1 + 0.025 * (1 - (y / hb) ** 2) * (Math.abs(x) / ha);
    y += arch * (1 - (x / ha) ** 2) * Math.max(0, y / hb);
    return [x, y + hb, a, b];
  };
  const full = (a, b) => Math.pow(1 - Math.pow(Math.abs(a), 7), 0.42) * Math.pow(1 - Math.pow(Math.abs(b), 7), 0.42);
  const front = (u, v) => {
    const [x, y, a, b] = shape(u, v);
    const f = full(a, b);
    return bend([x, y, thick * (1 - plumpBack) * f + (tuft ? tuft(x, y - h / 2) * f : 0)]);
  };
  const back = (u, v) => {
    const [x, y, a, b] = shape(1 - u, v);
    return bend([x, y, -thick * plumpBack * full(a, b)]);
  };
  const ends = d ? [0, 0.012, 0.045, 0.1] : [0, 0.06];
  const uv = (f) => (u, v) => {
    const [x, y] = shape(u, v);
    return [x * f, y];
  };
  const rim = [];
  const steps = d ? [0, 0.045, 0.1, 0.17, ...(fine ? [0.24, 0.31, 0.38, 0.46, 0.54, 0.62, 0.69, 0.76] : [0.38, 0.62]), 0.83, 0.9, 0.955] : [0, 0.12, ...(fine ? [0.3, 0.5, 0.7] : []), 0.88];
  for (const side of [(t) => [t, 0], (t) => [1, t], (t) => [1 - t, 1], (t) => [0, 1 - t]]) for (const k of steps) {
    const [x, y] = shape(...side(k));
    rim.push(bend([x, y, 0]));
  }
  return {
    front: grid(0, 0, front, { uv: uv(1), us: edged(pick(d, fronts[0], 4), ends), vs: edged(pick(d, fronts[1], 4), ends) }).sharp(60),
    back: grid(0, 0, back, { uv: uv(-1), us: edged(pick(d, backs[0], 2), ends), vs: edged(pick(d, backs[1], fine ? 4 : 2), ends) }).sharp(60),
    cord: tube(rim, cord, pick(d, cordSides, 4), { closed: true }),
    rim,
    at: (x, y, z) => bend([x, y + h / 2, z]),
    /** How far its front stands out at a point (before the buttoning). */
    out: (x, y) => thick * (1 - plumpBack) * full(x / ha, y / hb),
  };
}

/** A square leg from the seat to the floor, tapering, with a brass shoe on its foot. */
function squareLeg(path, w0, w1, d, shoe = 0.05) {
  const n = pick(d, 1, 1);
  const foot = path[path.length - 1];
  const prev = path[path.length - 2];
  const k = shoe / Math.hypot(...prev.map((v, i) => v - foot[i]));
  // (the leg stops a centimetre up inside its shoe)
  const wood = sweep([...path.slice(0, -1), foot.map((v, i) => lerp(v, prev[i], shoe ? k * 0.2 : 0))], (t) => roundRect(lerp(w0, w1, t), lerp(w0, w1, t), 0.0045, n), { up: [0, 0, 1], crease: 50 });
  const top = foot.map((v, i) => lerp(v, prev[i], k));
  // (2.7 mm proud of the leg: nearer than 2 and the two fight across a room, zfight.ts)
  const w = w1 + 0.0055;
  const cap = shoe ? sweep([[top[0], top[1], top[2]], [foot[0], 0.0035, foot[2]]], () => roundRect(w, w, 0.004, n), { up: [0, 0, 1], crease: 50 }) : null;
  return { wood, cap };
}

/** Small covered buttons on a panel, their middles at z, bent with it. */
const studs = (spots, r, bend, sides = 7) => {
  const s = new Soup();
  s.crease = 85;
  for (const [x, y, z] of spots) {
    const rim = circle(r, sides).map(([a, b]) => bend([x + a, y + b, z]));
    const mid = bend([x, y, z + r * 0.6]);
    for (let k = 0; k < sides; k++) s.tri(mid, rim[k], rim[(k + 1) % sides]);
  }
  return s;
};

/**
 * The casino table chair (and Hold'em's, lower and in black): a crowned leather seat with a corded
 * edge and a row of brass tacks along its foot, a buttoned back curved round the sitter with a
 * brass pull behind it, dark legs in brass shoes, a brass rail for the feet.
 */
export function tableChair(name, { top, d, leather, wood = 'wood', w = 0.445, rail = 0.2 }) {
  const out = new Piece(name);
  const t = top;
  // --- the seat: wider in front, its front edge rolled over
  const z0 = 0.018;
  const plan0 = rectPlan(w, 0.43, 0.05, pick(d, 4, 1), pick(d, 3, 1));
  const taper = ([x, y, z]) => [x * lerp(0.9, 1, smooth(-0.215, 0.1, z)), y - 0.006 * smooth(0.12, 0.215, z), z + z0];
  const seat = loft(
    plan0,
    d
      ? [[0.006, t - 0.082], [0, t - 0.076], [-0.002, t - 0.05], [-0.0015, t - 0.034], [0.002, t - 0.028], [0.009, t - 0.024], [0.024, t - 0.017]]
      : [[0, t - 0.082], [0, t - 0.03], [0.02, t - 0.017]],
    { crown: (k) => 0.017 * (1 - (1 - k) ** 2), rings: pick(d, 5, 2) },
  ).map(taper);
  out.add(leather, seat);
  out.add(leather, piping(plan0, -0.0015, t - 0.031, 0.0042, pick(d, 6, 3), taper), 0.86);
  if (d) {
    // tacks round the front and both sides, along the seat's foot
    const edge = plan0(-0.002).map(([x, z]) => taper([x, t - 0.071, z]));
    const from = edge.findIndex(([, , z]) => z < z0 - 0.19);
    const till = edge.length - [...edge].reverse().findIndex(([, , z]) => z < z0 - 0.19);
    const run = [...edge.slice(till - 1), ...edge.slice(0, from + 1)];
    out.add('brass', tacks(run, 0.0165, 0.006, ([x, , z]) => {
      // out from the seat's middle, square to its sides
      const ax = Math.abs(x) / (w / 2);
      const az = Math.abs(z - z0) / 0.215;
      return ax > az ? [Math.sign(x), 0, 0.06] : [x * 0.4, 0, Math.sign(z - z0)];
    }, false, 5));
  }
  // --- the frame under it
  const y1 = t - 0.082;
  out.add(wood, [
    box(0.355, 0.05, 0.022, 0.003).at({ y: y1 - 0.025, z: 0.196 }),
    box(0.33, 0.05, 0.022, 0.003).at({ y: y1 - 0.025, z: -0.178 }).shiftUv(0.4, 0.1),
    ...[-1, 1].map((e) => box(0.022, 0.05, 0.34, 0.003).at({ x: e * 0.178, y: y1 - 0.025, z: 0.01, ry: e * 0.035 }).shiftUv(0.2 * e, 0.3)),
  ]);
  // --- legs: the front pair straight and tapered, the back pair one sweep from the floor to the back
  for (const e of [-1, 1]) {
    const front = squareLeg([[e * 0.186, y1, 0.199], [e * 0.186, y1 - 0.06, 0.199], [e * 0.194, 0.004, 0.212]], 0.04, 0.026, d);
    out.add(wood, front.wood.shiftUv(e * 0.37, e * 0.21)).add('brass', front.cap);
    const post = curve([[e * 0.154, t + 0.4, -0.236], [e * 0.162, t + 0.36, -0.247], [e * 0.167, t + 0.2, -0.236], [e * 0.174, t + 0.02, -0.214], [e * 0.178, y1 - 0.05, -0.206], [e * 0.182, 0.22, -0.222], [e * 0.188, 0.004, -0.256]], pick(d, 3, 1));
    const back = squareLeg(post, 0.03, 0.028, d);
    out.add(wood, back.wood.shiftUv(e * 0.13, 0.5 + e * 0.2)).add('brass', back.cap);
  }
  // --- the back
  const H = 0.39;
  const lean = 0.14;
  const bend = ([x, y, z]) => {
    // round the sitter (its sides come forward), then leaned back over the posts
    const z1 = z + 0.55 * x * x * (0.75 + y) + 0.012;
    const c = Math.cos(lean);
    const s = Math.sin(lean);
    return [x, t + 0.068 + y * c + z1 * s, -0.199 - y * s + z1 * c];
  };
  const a = 0.104;
  const b = 0.0845;
  const tuft = buttoned(a, b, 0.02, { pleat: 0.55 });
  const pad = backPad({ w: 0.44, h: H, thick: 0.05, d, tuft: d ? tuft : null, arch: 0.016, bend, fronts: [18, 20] });
  out.add(leather, pad.front).add(leather, pad.back, 0.96).add(leather, pad.cord, 0.86);
  if (d) {
    // the leather buttons at the lattice's knots
    out.add(leather, studs(buttonsOn(a, b, 0.4, H - 0.05).map(([x, y]) => [x, y + H / 2, pad.out(x, y) + 0.0015]), 0.0095, bend), 0.9);
    // behind: tacks along the seam, and a brass pull to draw the chair by
    out.add('brass', tacks(pad.rim.map(([x, y, z]) => [x * 0.93, t + 0.27 + (y - t - 0.27) * 0.93, z - 0.0165 - Math.abs(x) * 0.012]), 0.024, 0.006, () => [0, Math.sin(-lean), -1], true, 5));
    const grip = curve([[-0.05, 0.315, -0.015], [-0.046, 0.312, -0.029], [-0.02, 0.306, -0.037], [0.02, 0.306, -0.037], [0.046, 0.312, -0.029], [0.05, 0.315, -0.015]], 3).map(bend);
    out.add('brass', [tube(grip, 0.0055, 7), ...[-0.05, 0.05].map((x) => lathe([[0.014, 0], [0.013, 0.004], [0.007, 0.006], [0, 0.0065]], 10).map(([px, py, pz]) => bend([x + px, 0.315 + pz, -0.0165 - py])).outward())]);
  }
  // --- the feet's rail: brass across the front in turned collars, stretchers round the rest
  const ry = rail;
  const legX = (y) => lerp(0.194, 0.186, y / y1);
  const legZ = (y) => lerp(0.212, 0.199, y / y1);
  out.add('brass', rod([-legX(ry), ry, legZ(ry)], [legX(ry), ry, legZ(ry)], 0.0105, pick(d, 10, 5)));
  if (d) for (const e of [-1, 1]) out.add('brass', lathe([[0.0105, 0], [0.0175, 0], [0.0175, 0.004], [0.013, 0.009], [0.0105, 0.012]], 10).at({ x: e * (legX(ry) - 0.0125), y: ry, z: legZ(ry), rz: (e * Math.PI) / 2 }).outward());
  for (const e of [-1, 1]) out.add(wood, sweep([[e * legX(ry + 0.03), ry + 0.03, legZ(ry) - 0.01], [e * 0.182, ry + 0.03, -0.224]], () => roundRect(0.017, 0.026, 0.004, 1), { crease: 50 }).shiftUv(e * 0.3, 0.7));
  out.add(wood, box(0.35, 0.026, 0.017, 0.003).at({ y: ry + 0.03, z: -0.222 }).shiftUv(0.9, 0.15));
  return out.shade({ reach: 0.3, rays: pick(d, 72, 48) });
}

// --- the salon's tub chairs --------------------------------------------------------------------------

/**
 * A barrel back sewn in upright channels: a shell round the sitter from one arm's front to the
 * other's, high behind and sweeping down to the arms, rolled over its top edge. `R` its outer
 * radius, `thick` its padding, `open` how far round it reaches either side of the back (degrees).
 */
function channelled({ R, thick, y0, foot, back, arm, channels, per, open = 128, d, flute = 0.011, squash = 1, dip = 0.42 }) {
  const reach = (open * Math.PI) / 180;
  const roll = thick * 0.5;
  // the section: up the inside from the seat, over the roll, down the outside to the foot
  const rows = d ? [0, 0.18, 0.4, 0.62, 0.82, 0.93, 1] : [0, 0.6, 1];
  const over = d ? [0.2, 0.42, 0.64, 0.85] : [0.5];
  const down = d ? [0, 0.12, 0.45, 1] : [0, 1];
  const n = rows.length + over.length + down.length;
  const point = (u, k) => {
    const th = lerp(-reach, reach, u);
    const s = Math.abs(th) / reach;
    // the arms' fronts close in a round, and their tops fall to it
    const near = clampTo(1 - s) / 0.06;
    const shut = near >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - near) ** 2));
    const drop = clampTo(1 - s) / 0.14;
    const top = lerp(back, arm, smooth(dip, 0.97, s)) - roll - (drop >= 1 ? 0 : (1 - Math.sqrt(1 - (1 - drop) ** 2)) * thick * 0.9);
    const f = flute * Math.pow(Math.abs(Math.sin(Math.PI * channels * u)), 0.6);
    let r;
    let y;
    if (k < rows.length) {
      r = R - thick - f * shut;
      y = lerp(y0, top, rows[k]);
    } else if (k < rows.length + over.length) {
      const g = Math.PI * over[k - rows.length];
      r = R - roll - Math.cos(g) * (roll + f * (1 - over[k - rows.length]));
      y = top + Math.sin(g) * roll * 1.05;
    } else {
      const q = down[k - rows.length - over.length];
      r = R - q * 0.014;
      y = lerp(top, foot, q);
    }
    r = lerp(R - roll, r, shut);
    return [Math.sin(th) * r, y, -Math.cos(th) * r * squash];
  };
  const us = [];
  if (d) for (const e of [0, 0.004, 0.012, 0.026]) us.push(e);
  const m = channels * per;
  for (let i = 1; i < m; i++) if (!d || Math.abs(i / m - 0.5) < 0.465) us.push(i / m);
  if (d) for (const e of [0.974, 0.988, 0.996, 1]) us.push(e);
  else us.unshift(0), us.push(1);
  us.sort((a, b) => a - b);
  const vs = Array.from({ length: n }, (_, k) => k / (n - 1));
  return grid(0, 0, (u, v) => {
    // (between two rows: only the splitting of a cell asks, and the straight between them will do)
    const k = v * (n - 1);
    const [a, b] = [point(u, Math.floor(k)), point(u, Math.min(n - 1, Math.ceil(k)))];
    return a.map((x, i) => lerp(x, b[i], k - Math.floor(k)));
  }, { us, vs }).sharp(70);
}
const clampTo = (x) => Math.max(0, Math.min(1, x));

/** The salon's table chair: emerald velvet in upright channels, brass legs and a foot ring. */
export function plushChair(name, { top: t, d }) {
  const out = new Piece(name);
  const R = 0.246;
  out.add('velvet-green', channelled({ R, thick: 0.052, y0: t - 0.03, foot: t - 0.118, back: t + 0.44, arm: t + 0.17, channels: 13, per: pick(d, 5, 2), d }));
  const plan = roundPlan(0.211, pick(d, 28, 12));
  out.add('velvet-green', loft(plan, d ? [[0.004, t - 0.1], [-0.002, t - 0.07], [-0.002, t - 0.04], [0.004, t - 0.026], [0.02, t - 0.013]] : [[0, t - 0.1], [0, t - 0.03], [0.02, t - 0.013]], { crown: (k) => 0.013 * (1 - (1 - k) ** 2), rings: pick(d, 4, 2) }));
  if (d) out.add('velvet-green', piping(plan, -0.001, t - 0.036, 0.0045, 6), 0.85);
  out.add('velvet-green', lathe([[0.226, t - 0.118], [0.23, t - 0.112], [0.23, t - 0.094], [0.224, t - 0.086], [0.19, t - 0.082]], pick(d, 32, 14)));
  // the brass hoop the shell stands in, its dark underside, the legs and their foot ring
  out.add('brass', lathe([[0.226, t - 0.136], [0.237, t - 0.134], [0.239, t - 0.127], [0.237, t - 0.118], [0.226, t - 0.116]], pick(d, 32, 14)));
  out.add('wood', lathe([[0, t - 0.128], [0.228, t - 0.128]], pick(d, 20, 10)).flip(), 0.25);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const [ax, az] = [x * 0.158, z * 0.152];
    const foot = [ax * 1.13, 0, az * 1.13];
    out.add('brass', tube([[ax, t - 0.125, az], [lerp(ax, foot[0], 0.5), (t - 0.125) / 2, lerp(az, foot[2], 0.5)], [foot[0], 0.004, foot[2]]], (k) => lerp(0.0155, 0.0085, k), pick(d, 10, 5)));
    if (d) out.add('brass', lathe([[0.0105, 0], [0.0125, 0.002], [0.0125, 0.012], [0.0105, 0.016]], 10).at({ x: foot[0], z: foot[2] }));
  }
  const ry = 0.2;
  out.add('brass', tube(circle(0.232, pick(d, 32, 12)).map(([x, z]) => [x, ry, z]), 0.0075, pick(d, 7, 4), { closed: true }));
  return out.shade({ reach: 0.3, rays: pick(d, 72, 48) });
}

/** The lounge's tub chair: the same channels, deeper and down to a brass plinth. */
export function tubChair(name, spec, { d }) {
  const out = new Piece(name);
  const t = spec.top;
  const R = spec.w / 2 - 0.006;
  out.add('velvet-green', channelled({ R, thick: 0.1, y0: t - 0.06, foot: 0.11, back: spec.h - 0.012, arm: t + 0.19, channels: 15, per: pick(d, 6, 2), open: 132, d, flute: 0.016, dip: 0.36 }));
  // the seat: a thick loose cushion on the tub's own front
  const plan = (inset) => rectPlan(0.53, 0.56, 0.2, pick(d, 6, 2), pick(d, 3, 1))(inset).map(([x, z]) => [x, z + 0.055]);
  out.add('velvet-green', loft(plan, d ? [[0.012, t - 0.155], [0.001, t - 0.145], [-0.003, t - 0.1], [0.001, t - 0.05], [0.01, t - 0.034], [0.03, t - 0.018]] : [[0, t - 0.155], [0, t - 0.04], [0.03, t - 0.018]], { crown: (k) => 0.018 * (1 - (1 - k) ** 2.2), rings: pick(d, 5, 2) }));
  if (d) for (const y of [t - 0.043, t - 0.146]) out.add('velvet-green', piping(plan, 0, y, 0.0055, 6), 0.85);
  const skirt = (inset) => rectPlan(0.6, 0.6, 0.27, pick(d, 6, 2), pick(d, 3, 1))(inset).map(([x, z]) => [x, z + 0.045]);
  out.add('velvet-green', loft(skirt, [[0.014, 0.11], [0, 0.13], [0, t - 0.17], [0.02, t - 0.155]], { rings: 1 }));
  out.add('brass', lathe([[R - 0.06, 0.012], [R - 0.022, 0.012], [R - 0.016, 0.018], [R - 0.016, 0.1], [R - 0.022, 0.108], [R - 0.06, 0.108]], pick(d, 40, 16)));
  out.add('wood', lathe([[0, 0.02], [R - 0.05, 0.02]], 16).flip(), 0.2);
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) out.add('wood', lathe([[0.02, 0], [0.024, 0.004], [0.024, 0.02]], 8).at({ x: x * 0.2, z: z * 0.2 }), 0.3);
  return out.shade({ reach: 0.4, rays: pick(d, 72, 48) });
}

// --- stools ----------------------------------------------------------------------------------------

/** The backless swivel stool of the wheels and the slots: a buttoned round cushion on a polished post. */
export function swivelStool(name, { top: t, d, cover, metal }) {
  const out = new Piece(name);
  const seg = pick(d, 24, 10);
  const plan = roundPlan(0.153, seg);
  const pucker = (k) => (d ? -0.007 * Math.exp(-(((1 - k) * 0.13) ** 2) / 0.0009) : 0);
  out.add(cover, loft(plan, d ? [[0.006, t - 0.074], [0, t - 0.066], [-0.001, t - 0.048], [0, t - 0.03], [0.006, t - 0.02], [0.02, t - 0.0085]] : [[0, t - 0.074], [0, t - 0.028], [0.02, t - 0.0085]], { crown: (k) => 0.0085 * Math.sin((k * Math.PI) / 2) ** 0.8 + pucker(k), rings: pick(d, 6, 2) }));
  if (d) {
    out.add(cover, piping(plan, -0.001, t - 0.026, 0.0042, 5), 0.85);
    out.add(cover, lathe([[0.012, -0.004], [0.011, 0], [0.006, 0.0035], [0, 0.0045]], 8).at({ y: t - 0.006 }), 0.92);
  }
  // the pan it sits in, the post in its two sleeves, the foot ring on three arms, the trumpet foot
  // (domed, never flat: a flat polished disc mirrors a spot overhead whole and glows like a lamp)
  const turned = (p, o) => lathe(p, pick(d, 20, 9), o);
  out.add(metal, lathe([[0.05, t - 0.096], [0.13, t - 0.09], [0.1555, t - 0.084], [0.158, t - 0.078], [0.1555, t - 0.071]], seg));
  out.add(metal, turned(d ? [[0.0175, 0.22], [0.0175, t - 0.17], [0.026, t - 0.168], [0.026, t - 0.11], [0.05, t - 0.094]] : [[0.0175, 0.22], [0.026, t - 0.094]]));
  out.add(metal, turned(d ? [[0.026, 0.05], [0.026, 0.27], [0.0285, 0.272], [0.0285, 0.312], [0.024, 0.317], [0.0175, 0.318]] : [[0.026, 0.05], [0.026, 0.318]]));
  out.add(metal, turned(d ? [[0.146, 0], [0.15, 0.003], [0.149, 0.0085], [0.14, 0.013], [0.1, 0.021], [0.06, 0.032], [0.038, 0.047], [0.029, 0.068], [0.026, 0.09]] : [[0.15, 0], [0.145, 0.012], [0.06, 0.03], [0.026, 0.09]]));
  const ring = circle(0.121, pick(d, 26, 10)).map(([x, z]) => [x, 0.292, z]);
  out.add(metal, tube(ring, 0.0095, pick(d, 7, 4), { closed: true }));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.5;
    out.add(metal, rod([Math.cos(a) * 0.024, 0.292, Math.sin(a) * 0.024], [Math.cos(a) * 0.118, 0.292, Math.sin(a) * 0.118], 0.006, pick(d, 6, 4), { caps: false }));
  }
  return out.shade({ reach: 0.25, rays: pick(d, 72, 48) });
}

/** The bar's stool: a deep leather drum with a row of tacks, four turned legs, a brass ring for the feet. */
export function barStool(name, spec, { d }) {
  const out = new Piece(name);
  const t = spec.h;
  const seg = pick(d, 28, 12);
  const plan = roundPlan(0.186, seg);
  out.add('leather-brown', loft(plan, d ? [[0.006, t - 0.104], [0, t - 0.097], [-0.002, t - 0.07], [-0.001, t - 0.044], [0.006, t - 0.031], [0.024, t - 0.0145]] : [[0, t - 0.104], [0, t - 0.036], [0.024, t - 0.0145]], { crown: (k) => 0.0145 * (1 - (1 - k) ** 2), rings: pick(d, 5, 2) }));
  if (d) {
    out.add('leather-brown', piping(plan, -0.001, t - 0.038, 0.0046, 6), 0.85);
    out.add('brass', tacks(plan(-0.001).map(([x, z]) => [x, t - 0.09, z]), 0.0195, 0.0068, ([x, , z]) => [x, 0, z], true, 6));
  }
  out.add('wood', lathe([[0.1, t - 0.15], [0.158, t - 0.15], [0.164, t - 0.145], [0.164, t - 0.112], [0.17, t - 0.106], [0.17, t - 0.102]], seg));
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const yTop = t - 0.125;
  const at = (x, z, y) => [x * lerp(0.143, 0.1, y / yTop), y, z * lerp(0.143, 0.1, y / yTop)];
  // turned: a square block at the top, a ring, a long taper with a bead where the foot ring goes through
  const prof = d
    ? [[0.0155, 0], [0.0165, 0.02], [0.0145, 0.1], [0.0175, 0.17], [0.0135, 0.18], [0.019, 0.195], [0.019, 0.235], [0.0135, 0.25], [0.0165, 0.262], [0.019, 0.36], [0.0205, 0.47], [0.0165, 0.52], [0.0225, 0.53], [0.0225, 0.542], [0.0165, 0.553], [0.021, 0.565], [0.022, yTop]]
    : [[0.0155, 0], [0.019, 0.36], [0.022, yTop]];
  for (const [x, z] of legs) {
    const leg = lathe(prof, pick(d, 9, 5), { grain: 'long' }).map(([a, y, c]) => {
      const p = at(x, z, y);
      return [p[0] + a, y, p[2] + c];
    });
    out.add('wood', leg.shiftUv(x * 0.31, z * 0.17));
    if (d) out.add('brass', lathe([[0.0165, 0], [0.0196, 0.002], [0.0196, 0.026], [0.0165, 0.029]], 9).at({ x: at(x, z, 0.01)[0], z: at(x, z, 0.01)[2] }));
  }
  const fr = Math.hypot(...[0, 2].map((k) => at(1, 1, 0.215)[k]));
  out.add('brass', tube(circle(fr + 0.004, pick(d, 32, 12)).map(([x, z]) => [x, 0.215, z]), 0.0092, pick(d, 7, 4), { closed: true }));
  for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) out.add('wood', rod(at(...legs[i], 0.43), at(...legs[j], 0.43), 0.0085, pick(d, 7, 4), { caps: false }).shiftUv(i * 0.2, j * 0.15));
  return out.shade({ reach: 0.28, rays: pick(d, 72, 48) });
}

/** The bingo hall's stacking chair: corded pads on a frame of bent chrome tube. */
export function stackingChair(name, { top: t, d }) {
  const out = new Piece(name);
  const seg = pick(d, 8, 4);
  const plan = rectPlan(0.375, 0.385, 0.06, pick(d, 4, 1), pick(d, 3, 1));
  const lay = ([x, y, z]) => [x, y - 0.012 * smooth(0.1, 0.2, z), z + 0.02];
  out.add('leather-red', loft(plan, d ? [[0.006, t - 0.052], [0, t - 0.046], [-0.001, t - 0.026], [0.006, t - 0.016], [0.024, t - 0.0075]] : [[0, t - 0.052], [0, t - 0.02], [0.024, t - 0.0075]], { crown: (k) => 0.0075 * (1 - (1 - k) ** 2), rings: pick(d, 4, 2) }).map(lay));
  if (d) out.add('leather-red', piping(plan, 0, t - 0.022, 0.004, 5, lay), 0.85);
  out.add('wood', box(0.33, 0.012, 0.33, 0.002).at({ y: t - 0.056, z: 0.02 }), 0.3);
  const lean = 0.13;
  const bend = ([x, y, z]) => {
    const z1 = z + 0.5 * x * x;
    return [x, t + 0.125 + y * Math.cos(lean) + z1 * Math.sin(lean), -0.183 - y * Math.sin(lean) + z1 * Math.cos(lean)];
  };
  // two stitched lines across the back's pad
  const lines = (x, y) => (d ? -0.006 * [-0.04, 0.045].reduce((s, l) => s + Math.exp(-((y - l) ** 2) / 0.00003), 0) : 0);
  const pad = backPad({ w: 0.36, h: 0.24, thick: 0.036, d, tuft: lines, round: 0.05, bend, fronts: [6, 14], cord: 0.0038 });
  out.add('leather-red', pad.front).add('leather-red', pad.back, 0.96).add('leather-red', pad.cord, 0.85);
  for (const e of [-1, 1]) {
    const x = e * 0.176;
    const front = [[x, 0.006, 0.212], [x, 0.24, 0.198], [x, t - 0.09, 0.187], [x, t - 0.066, 0.176], [x, t - 0.061, 0.15], [x, t - 0.061, 0], [x, t - 0.064, -0.172]];
    const back = [[x, 0.006, -0.214], [x, 0.24, -0.193], [x, t, -0.182], [x * 0.99, t + 0.12, -0.193], [x * 0.95, t + 0.24, -0.2], [x * 0.9, t + 0.32, -0.205]];
    out.add('chrome', tube(curve(front, pick(d, 3, 1)), 0.0105, seg)).add('chrome', tube(curve(back, pick(d, 3, 1)), 0.0105, seg));
    for (const z of [0.212, -0.214]) out.add('chrome', lathe([[0.0125, 0], [0.0135, 0.003], [0.0135, 0.022], [0.0105, 0.024]], seg).at({ x, z }), 0.07);
    out.add('chrome', rod([x, 0.16, 0.204], [x, 0.16, -0.2], 0.0075, pick(d, 6, 4), { caps: false }));
  }
  out.add('chrome', [rod([-0.176, 0.16, 0], [0.176, 0.16, 0], 0.0075, pick(d, 6, 4), { caps: false }), rod([-0.176, t - 0.062, -0.16], [0.176, t - 0.062, -0.16], 0.0085, pick(d, 6, 4), { caps: false }), rod([-0.176, t - 0.062, 0.15], [0.176, t - 0.062, 0.15], 0.0085, pick(d, 6, 4), { caps: false })]);
  return out.shade({ reach: 0.26, rays: pick(d, 72, 48) });
}

/** The parlour's stool: a round leather seat with a low wrapped back, on a post bolted to the floor. */
export function parlourStool(name, { top: t, d }) {
  const out = new Piece(name);
  const seg = pick(d, 26, 11);
  const plan = roundPlan(0.17, seg);
  out.add('leather-red', loft(plan, d ? [[0.006, t - 0.088], [0, t - 0.08], [-0.001, t - 0.05], [0.001, t - 0.032], [0.008, t - 0.021], [0.024, t - 0.009]] : [[0, t - 0.088], [0, t - 0.03], [0.024, t - 0.009]], { crown: (k) => 0.009 * (1 - (1 - k) ** 2), rings: pick(d, 4, 2) }));
  if (d) out.add('leather-red', piping(plan, -0.001, t - 0.027, 0.0044, 6), 0.85);
  // the back: a pad wrapped round the seat's rear
  const wrap = ([x, y, z]) => {
    const r = 0.166 - z;
    const a = x / 0.166;
    return [Math.sin(a) * r, t + 0.092 + y, -Math.cos(a) * r];
  };
  const pad = backPad({ w: 0.4, h: 0.155, thick: 0.036, d, round: 0.055, bend: wrap, fronts: [14, 5], cord: 0.004 });
  out.add('leather-red', pad.front).add('leather-red', pad.back, 0.96).add('leather-red', pad.cord, 0.85);
  for (const e of [-1, 1]) out.add('chrome', tube(curve([[e * 0.055, t - 0.092, -0.12], [e * 0.062, t - 0.07, -0.17], [e * 0.065, t - 0.02, -0.182], [e * 0.066, t + 0.14, -0.178]], pick(d, 4, 1)), 0.0085, pick(d, 7, 4)));
  out.add('chrome', lathe([[0.05, t - 0.112], [0.14, t - 0.106], [0.1725, t - 0.099], [0.176, t - 0.092], [0.172, t - 0.085]], seg));
  out.add('chrome', lathe(d ? [[0.145, 0], [0.15, 0.003], [0.149, 0.009], [0.13, 0.015], [0.08, 0.025], [0.05, 0.04], [0.036, 0.065], [0.032, 0.09], [0.032, t - 0.16], [0.04, t - 0.155], [0.05, t - 0.11]] : [[0.15, 0], [0.14, 0.012], [0.032, 0.08], [0.032, t - 0.11]], pick(d, 20, 9)));
  out.add('chrome', tube(circle(0.13, pick(d, 26, 10)).map(([x, z]) => [x, 0.26, z]), 0.0095, pick(d, 7, 4), { closed: true }));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.5;
    out.add('chrome', rod([Math.cos(a) * 0.03, 0.26, Math.sin(a) * 0.03], [Math.cos(a) * 0.127, 0.26, Math.sin(a) * 0.127], 0.0062, pick(d, 6, 4), { caps: false }));
  }
  return out.shade({ reach: 0.25, rays: pick(d, 72, 48) });
}

/**
 * The online lounge's gaming chair: a racing seat in black leather, its sides raised round the
 * sitter, bands in its desk's colour up both faces (`trim`, coloured an instance at a time), a
 * pillow at the head and one at the small of the back, on a gas lift and a five-star foot.
 */
export function gamingChair(name, { top: t, d }) {
  const out = new Piece(name);
  // --- the seat: a flat middle between two raised bolsters, its front edge rolled down
  const plan = rectPlan(0.5, 0.49, 0.075, pick(d, 3, 2), pick(d, 4, 2));
  const side = (x) => smooth(0.135, 0.205, Math.abs(x));
  const shape = ([x, y, z]) => {
    const up = smooth(t - 0.07, t - 0.02, y);
    const groove = d ? -0.008 * Math.exp(-(((Math.abs(x) - 0.14) / 0.007) ** 2)) : 0;
    return [x * lerp(0.94, 1, smooth(-0.24, 0, z)), y + up * (0.034 * side(x) * lerp(1, 0.55, smooth(0.05, 0.24, z)) + groove - 0.03 * smooth(0.14, 0.245, z) ** 2), z + 0.012];
  };
  out.add('leather-black', loft(plan, d ? [[0.012, t - 0.115], [0, t - 0.1], [-0.003, t - 0.07], [0, t - 0.04], [0.01, t - 0.02], [0.03, t - 0.008]] : [[0.01, t - 0.115], [0, t - 0.04], [0.03, t - 0.008]], { crown: (k) => 0.008 * Math.min(1, k * 3), rings: pick(d, 6, 3), bottom: true }).map(shape));
  // --- the back
  const H = 0.8;
  const lean = 0.13;
  const bend = ([x, y, z]) => {
    // drawn in at the waist, wide at the shoulders, narrow at the head
    const v = y / H;
    const wide = 1 - 0.1 * Math.exp(-(((v - 0.2) / 0.16) ** 2)) + 0.05 * Math.exp(-(((v - 0.62) / 0.14) ** 2)) - 0.4 * smooth(0.74, 1, v);
    const x1 = x * wide;
    // the wings come forward round the sitter, the spine follows theirs
    const z1 = z + 1.15 * x1 * x1 * (0.6 + 0.8 * Math.exp(-(((v - 0.6) / 0.25) ** 2))) + 0.028 * Math.sin(v * Math.PI * 1.7 + 0.35) - 0.02;
    return [x1, t + 0.005 + y * Math.cos(lean) + z1 * Math.sin(lean), -0.166 - y * Math.sin(lean) + z1 * Math.cos(lean)];
  };
  // seams between the middle and the wings, and across the middle
  const seams = (x, y) => (d ? -0.009 * Math.exp(-(((Math.abs(x) - 0.112) / 0.006) ** 2)) - (Math.abs(x) < 0.112 ? 0.006 * [-0.2, -0.08, 0.04, 0.16].reduce((s, l) => s + Math.exp(-(((y - l) / 0.006) ** 2)), 0) : 0) : 0);
  const pad = backPad({ w: 0.5, h: H, thick: 0.095, d, tuft: seams, round: 0.09, bend, fronts: [11, 13], backs: [3, 10], fine: true, cord: 0.0045, cordSides: 4, plumpBack: 0.4 });
  out.add('leather-black', pad.front).add('leather-black', pad.back, 0.96).add('trim', pad.cord, 0.9);
  // the bands: up each wing in front, and behind, where the room sees them, a pair that opens like a V
  const band = (f, n) => grid(1, n, f, { uv: (u, v) => [u * 0.05, v * 0.6] }).sharp(70);
  const n = pick(d, 12, 5);
  for (const e of [-1, 1]) {
    const lay = (x0, x1, y0, y1, face) => (u, v) => {
      const y = lerp(y0, y1, v);
      const x = e * lerp(x0(v), x1(v), face * e > 0 ? u : 1 - u);
      const off = face > 0 ? pad.out(x, y - H / 2) + 0.0035 : -(pad.out(x, y - H / 2) / 0.6) * 0.4 - 0.0035;
      return pad.at(x, y - H / 2, off);
    };
    out.add('trim', band(lay(() => 0.135, () => 0.18, 0.1, 0.62, 1), n));
    out.add('trim', band(lay((v) => lerp(0.07, 0.135, v), (v) => lerp(0.115, 0.18, v), 0.07, 0.64, -1), n));
  }
  if (d) {
    // the two holes for a belt, framed, under the head
    for (const e of [-1, 1]) {
      const eye = (z) => circle(1, 12).map(([a, b]) => pad.at(e * 0.082 + a * 0.034, 0.235 + b * 0.015, z));
      out.add('plastic', tube(eye(pad.out(0.08, 0.235) + 0.002), 0.005, 4, { closed: true }));
      out.add('plastic', tube(eye(-0.041), 0.005, 4, { closed: true }));
      for (const [z, flip] of [[pad.out(0.08, 0.235) + 0.0022, 1], [-0.0415, -1]]) {
        const ring = eye(z);
        const mid = pad.at(e * 0.082, 0.235, z);
        const s = new Soup();
        for (let k = 0; k < 12; k++) flip > 0 ? s.tri(mid, ring[k], ring[(k + 1) % 12]) : s.tri(mid, ring[(k + 1) % 12], ring[k]);
        out.add('plastic', s, 0.2);
      }
    }
  }
  // the pillows, strapped on: one at the head, one at the small of the back
  const pillow = (w, h, thick, y0) => {
    const p = backPad({ w, h, thick, d, round: h * 0.32, bend: ([x, y, z]) => pad.at(x, y + y0 - H / 2, z + 0.052 - 0.35 * x * x), fronts: [4, 3], backs: [1, 1], cord: 0.0036, cordSides: 4, plumpBack: 0.2 });
    out.add('leather-black', p.front, 1.12).add('trim', p.cord, 0.9);
    if (d) out.add('leather-black', p.back);
  };
  pillow(0.25, 0.13, 0.07, 0.635);
  pillow(0.3, 0.17, 0.06, 0.07);
  // --- the arms: a soft pad on a post from under the seat
  for (const e of [-1, 1]) {
    out.add('plastic', sweep([[e * 0.264, 0.6625, -0.115], [e * 0.264, 0.6625, -0.105], [e * 0.264, 0.6625, 0.125], [e * 0.264, 0.6625, 0.135]], (q) => roundRect(q % 1 ? 0.072 : 0.056, q % 1 ? 0.028 : 0.016, q % 1 ? 0.01 : 0.007, pick(d, 3, 1)), { crease: 70 }));
    out.add('plastic', sweep(curve([[e * 0.1, t - 0.122, -0.01], [e * 0.215, t - 0.124, -0.01], [e * 0.268, t - 0.108, -0.01], [e * 0.274, t - 0.06, -0.01], [e * 0.272, 0.65, -0.01]], pick(d, 4, 1)), () => roundRect(0.05, 0.018, 0.005, 1), { up: [0, 0, 1], crease: 40 }));
    if (d) out.add('plastic', box(0.03, 0.09, 0.062, 0.006).at({ x: e * 0.272, y: 0.585, z: -0.01 }));
  }
  // the recliner's round hinge at either side of the waist
  for (const e of [-1, 1]) out.add('plastic', lathe([[0, 0.02], [0.03, 0.02], [0.04, 0.012], [0.042, 0]], pick(d, 16, 8)).at({ rz: (-e * Math.PI) / 2 }).at({ x: e * 0.226, y: t - 0.005, z: -0.19 }));
  // --- under it: the plate and its lever, the lift, the foot
  out.add('plastic', box(0.2, 0.034, 0.27, 0.008).at({ y: t - 0.13 }));
  if (d) out.add('chrome', rod([0.08, t - 0.13, 0.04], [0.235, t - 0.136, 0.06], 0.0055, 6));
  out.add('chrome', lathe([[0.014, 0.2], [0.014, t - 0.145]], pick(d, 12, 6)));
  out.add('plastic', lathe(d ? [[0.03, 0.095], [0.03, 0.29], [0.026, 0.3], [0.015, 0.302]] : [[0.03, 0.09], [0.03, 0.3]], pick(d, 14, 7)));
  out.add('plastic', lathe(d ? [[0.03, 0.062], [0.052, 0.068], [0.055, 0.1], [0.046, 0.12], [0.03, 0.126]] : [[0.05, 0.065], [0.055, 0.1], [0.03, 0.125]], pick(d, 16, 8)));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + 0.3;
    const at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    out.add('plastic', sweep(curve([at(0.035, 0.1), at(0.12, 0.103), at(0.2, 0.09), at(0.272, 0.07)], pick(d, 3, 1)), (q) => roundRect(lerp(0.058, 0.032, q), lerp(0.034, 0.02, q), 0.007, 1), { crease: 40 }));
    // a twin castor under its end
    const wheel = lathe(d ? [[0, -0.0195], [0.0265, -0.017], [0.0275, -0.004], [0.022, 0], [0.0275, 0.004], [0.0265, 0.017], [0, 0.0195]] : [[0, -0.019], [0.0275, -0.014], [0.0275, 0.014], [0, 0.019]], pick(d, 10, 7)).at({ rz: Math.PI / 2 }).at({ ry: a + 0.9 * (k % 2 ? 1 : -1) });
    out.add('plastic', wheel.at({ x: at(0.272, 0)[0], y: 0.0275, z: at(0.272, 0)[2] }), 0.8);
    out.add('plastic', rod(at(0.272, 0.045), at(0.272, 0.075), 0.009, pick(d, 7, 4)));
  }
  return out.shade({ reach: 0.3, rays: pick(d, 72, 48) });
}

// --- benches ---------------------------------------------------------------------------------------

/** An upholstered bench: a deep-buttoned velvet top with rolled edges on a frame with turned legs. */
export function bench(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, top: t } = spec;
  const a = 0.138;
  const b = 0.105;
  const tuft = buttoned(a, b, 0.02, { pleat: 0.55 });
  const hx = w / 2 - 0.004;
  const hz = deep / 2 - 0.004;
  // the top as one sheet over its edges: flat out from the middle, then rolled down the sides
  const R = 0.034;
  const over = (s, half) => {
    // s: 0..1 out from the middle; the last part of it runs down over the roll
    const flat = half - R;
    const total = flat + R * 1.571 + 0.045;
    const l = s * total;
    if (l <= flat) return [l, 0];
    const g = (l - flat) / R;
    if (g < 1.571) return [flat + Math.sin(g) * R, -(1 - Math.cos(g)) * R];
    return [half, -R - (l - flat - R * 1.571)];
  };
  const top = (u, v) => {
    const [x, dx] = over(Math.abs(u * 2 - 1), hx);
    const [z, dz] = over(Math.abs(v * 2 - 1), hz);
    const [px, pz] = [Math.sign(u - 0.5) * x, Math.sign(v - 0.5) * z];
    const flat = Math.max(0, 1 - (dx + dz) / -0.03);
    return [px, t - 0.02 + Math.max(dx + dz, -R - 0.045) + (d ? tuft(px, pz) : 0.016) * flat, pz];
  };
  const lines = (half, cells) => {
    // evenly spaced over the flat, closer round the roll, both ends
    const total = half - R + R * 1.571 + 0.045;
    const flat = (half - R) / total;
    const right = [...Array.from({ length: cells }, (_, i) => (flat * (i + 1)) / cells), ...(d ? [0.35, 0.7, 1] : [1]).map((k) => flat + (k * R * 1.571) / total), 1];
    return [...right.map((x) => 0.5 - x / 2).reverse(), 0.5, ...right.map((x) => 0.5 + x / 2)];
  };
  out.add('velvet-red', grid(0, 0, top, { uv: (u, v) => { const p = top(u, v); return [p[0] + 0 * u, p[2] + (p[1] - t)]; }, us: lines(hx, pick(d, 33, 6)), vs: lines(hz, pick(d, 9, 2)) }).flip().sharp(60));
  if (d) {
    out.add('velvet-red', studs(buttonsOn(a, b, w - 0.12, deep - 0.1).map(([x, y]) => [x, y, t - 0.018]), 0.0105, ([x, y, z]) => [x, z, y]).flip(), 0.9);
  }
  const plan = rectPlan(w - 0.004, deep - 0.004, 0.006, 1, 1);
  if (d) out.add('velvet-red', piping(plan, -0.001, t - 0.1, 0.0048, 5), 0.8);
  out.add('wood', box(w - 0.02, 0.052, deep - 0.02, 0.005).at({ y: t - 0.128 }));
  const prof = d
    ? [[0.012, 0.03], [0.0155, 0.036], [0.0215, 0.12], [0.027, 0.2], [0.029, 0.23], [0.02, 0.245], [0.03, 0.256], [0.03, 0.268], [0.021, 0.28], [0.031, t - 0.153]]
    : [[0.014, 0], [0.029, 0.23], [0.031, t - 0.153]];
  for (const x of [-(w / 2 - 0.09), 0, w / 2 - 0.09]) for (const z of [-1, 1]) {
    out.add('wood', lathe(prof, pick(d, 12, 6), { grain: 'long' }).shiftUv(x * 0.3, z * 0.2).at({ x, z: z * (deep / 2 - 0.075) }));
    if (d) out.add('brass', lathe([[0.01, 0], [0.0135, 0.002], [0.0165, 0.03], [0.0165, 0.036], [0.013, 0.039]], 12).at({ x, z: z * (deep / 2 - 0.075) }));
  }
  return out.shade({ reach: 0.3, rays: pick(d, 72, 48) });
}

/** The pit's round banquette: a ring of seat sewn in wedges round a channelled back, about the palm. */
export function banquette(name, spec, { d }) {
  const out = new Piece(name);
  const R = spec.w / 2;
  const t = spec.top;
  const h = spec.h;
  const wedges = 16;
  // the seat: up its front, over a soft roll, back to the foot of the back; a seam at every wedge
  const seat = d
    ? [[R - 0.03, 0.115], [R - 0.012, 0.13], [R - 0.004, 0.2], [R - 0.004, t - 0.085], [R - 0.012, t - 0.045], [R - 0.035, t - 0.018], [R - 0.08, t - 0.006], [R - 0.2, t], [R - 0.33, t], [0.98, t - 0.006], [0.8, t - 0.03]]
    : [[R - 0.03, 0.115], [R - 0.004, t - 0.07], [R - 0.06, t - 0.01], [R - 0.33, t], [0.8, t - 0.03]];
  const seam = (a, n, deep, soft) => -deep * Math.exp(-((Math.abs(((((a / TAU) * n) % 1) + 1.5) % 1 - 0.5) / soft) ** 2));
  const ring = (prof, n, deep, soft, cell) => {
    const us = [...Array.from({ length: n }, (_, i) => cell.map((c) => (i + c) / n)).flat(), 1];
    const s = grid(0, 0, (u, v) => {
      const k = v * (prof.length - 1);
      const [p, q] = [prof[Math.floor(k)], prof[Math.min(prof.length - 1, Math.ceil(k))]];
      const [r, y] = [lerp(p[0], q[0], k % 1), lerp(p[1], q[1], k % 1)];
      const a = u * TAU;
      const cut = d ? seam(a, n, deep, soft) : 0;
      return [Math.sin(a) * (r + cut), y + cut * 0.6, Math.cos(a) * (r + cut)];
    }, { uv: (u, v) => [u * TAU * 1.25, v * 0.9], us, vs: prof.map((_, k) => k / (prof.length - 1)) });
    return s.sharp(60);
  };
  out.add('velvet-red', ring(seat, wedges, 0.012, 0.05, d ? [0, 0.035, 0.09, 0.25, 0.5, 0.75, 0.91, 0.965] : [0, 0.5]));
  // the back, its channels narrower than the wedges
  const back = d
    ? [[0.845, t - 0.05], [0.842, t + 0.02], [0.82, t + 0.16], [0.795, h - 0.12], [0.785, h - 0.055], [0.765, h - 0.018], [0.735, h - 0.002], [0.7, h - 0.004], [0.675, h - 0.02], [0.665, h - 0.05]]
    : [[0.845, t - 0.05], [0.8, h - 0.1], [0.77, h - 0.02], [0.72, h - 0.002], [0.665, h - 0.05]];
  const n2 = 40;
  out.add('velvet-red', ring(back, n2, 0.016, 0.16, d ? [0, 0.12, 0.3, 0.7, 0.88] : [0]));
  if (d) {
    for (let k = 0; k < wedges; k++) {
      // a cord in every other seam, over the front edge
      const a = (k / wedges) * TAU;
      out.add('velvet-red', tube(curve(seat.slice(2, 10).map(([r, y]) => [Math.sin(a) * (r - 0.004), y - 0.002, Math.cos(a) * (r - 0.004)]), 1), 0.0045, 5, { up: [Math.cos(a), 0, -Math.sin(a)] }), 0.85);
    }
  }
  out.add('wood', lathe([[R - 0.06, 0], [R - 0.055, 0.004], [R - 0.055, 0.1], [R - 0.04, 0.112], [R - 0.02, 0.118]], pick(d, 72, 28)));
  out.add('brass', tube(circle(R - 0.05, pick(d, 72, 28)).map(([x, z]) => [x, 0.03, z]), 0.007, pick(d, 6, 4), { closed: true }));
  // the well the palm stands in: a polished lip and its lining down to the planter
  out.add('brass', lathe([[0.672, h - 0.035], [0.67, h - 0.012], [0.655, h - 0.008], [0.64, h - 0.012]], pick(d, 48, 20)));
  out.add('wood', lathe([[0.64, h - 0.012], [0.63, h - 0.03], [0.63, 0.02], [0.4, 0.02]], pick(d, 40, 20)), 0.5);
  return out.shade({ reach: 0.35, rays: pick(d, 64, 40) });
}
