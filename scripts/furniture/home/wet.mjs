// The kitchens along the north glass, the bathrooms, and what stands in them. A kitchen's frame has
// its middle at KITCHEN_AT (the run's back at z = -2.12, its fronts at -1.4); a bathroom's is the
// middle of the room.

import { HUE, Item, TAU, ball, basin, box, card, clamp, cloth, curve, curtain, cutout, dial, dim, disc, drape, front, grid, hull, knob, lathe, lerp, linear, loft, mixed, noise, pull, rectPlan, ring, rng, rod, roundPlan, roundRect, slab, smooth, steps, tube } from './kit.mjs';
import { print } from './prints.mjs';
import { APT, BATH, BATH_AT } from './plan.mjs';
import { scanned } from './scan.mjs';

const H = APT.height;
const seg = (d, hi, lo) => (d ? hi : lo);
const PORCELAIN = linear('#f3f1ec');
const YELLOWED = linear('#d8cba4');

/** A picture lying face up. */
const flat = (x0, x1, y, z0, z1, p) => card(x0, x1, -z1, -z0, y, p).at({ rx: -Math.PI / 2 });

/** A tap with a swan's neck, reaching toward +z from its foot, a lever at its side. */
function tap(o, d, m, { x, y, z, h = 0.34, reach = 0.2, r = 0.011, ry = 0, mat = 'metal' }) {
  const at = { x, y, z, ry };
  const n = seg(d, 12, 6);
  const R = reach / 2;
  const path = [[0, 0, 0], [0, h - R, 0], ...steps(seg(d, 10, 6), (t) => [0, h - R + Math.sin(t * Math.PI) * R, R - Math.cos(t * Math.PI) * R]).slice(1), [0, h - R - 0.05, reach]];
  o.add(mat, [tube(path, r, n), lathe([[r * 2.4, 0], [r * 2.4, 0.006], [r * 1.5, 0.012], [r * 1.45, 0.075], [r, 0.082]], n + 6), lathe([[r * 1.25, 0], [r * 1.25, 0.022], [r, 0.024]], n).at({ y: h - R - 0.052, z: reach })].map((s) => s.at(at)), m);
  o.add(mat, tube([[r, 0.052, 0], [0.034, 0.056, 0], [0.085, 0.078, 0]], (t) => lerp(0.0065, 0.0045, t), Math.max(5, n - 4)).at(at), m);
}

// --- small things of a kitchen --------------------------------------------------------------------------

/** A board with a loaf half cut on it, and the knife. */
function breadBoard(d, lib) {
  const o = new Item('bread-board');
  o.add('walnut', loft(rectPlan(0.42, 0.26, 0.03, seg(d, 4, 2), 1), [[0.002, 0], [0, 0.003], [0, 0.017], [0.003, 0.02]], { rings: 1, bottom: true }));
  const crust = (y) => mixed(linear('#5c2f12'), linear('#c98a4a'), clamp(0.35 + y * 6));
  const loaf = grid(seg(d, 18, 8), seg(d, 14, 7), (u, v) => {
    const a = u * Math.PI;
    const t = v * 2 - 1;
    const k = Math.sqrt(Math.max(0, 1 - Math.max(0, t) ** 6));
    const slash = 0.006 * Math.max(0, Math.sin((t * 0.13 + Math.cos(a) * 0.05) * 95)) * Math.sin(a) ** 2;
    return [-Math.cos(a) * 0.055 * k, 0.02 + Math.sin(a) ** 0.8 * (0.075 * k - slash), 0.11 * t - 0.03];
  });
  loaf.crease = 80;
  const L = loaf.paint(([x, y, z]) => mixed(crust(y - 0.03), linear('#e2b87a'), 0.4 * Math.max(0, noise(x * 60, y * 60, z * 60))));
  o.add('matte', L.outward().at({ ry: 0.5, x: -0.06 }));
  // the cut face and two slices
  const slice = (z, t) => {
    const pts = steps(seg(d, 14, 8), (k) => [Math.cos(k * Math.PI) * 0.054, Math.sin(k * Math.PI) ** 0.8 * 0.074]);
    return cutout(pts, t, { ease: 0.001 }).paint(([x, y, zz]) => (Math.hypot(x / 0.05, (y - 0.012) / 0.058) < 0.96 && (zz < 0.0006 || zz > t - 0.0006) ? linear('#ecd9b0') : crust(y))).at({ z });
  };
  o.add('matte', slice(-0.143, 0.003).at({ y: 0.02 }).at({ ry: 0.5, x: -0.06 }));
  o.add('matte', slice(0, 0.012).at({ rx: -Math.PI / 2 }).at({ y: 0.021, x: 0.09, z: -0.02, ry: 0.3 }));
  o.add('matte', slice(0, 0.012).at({ rx: -Math.PI / 2 }).at({ y: 0.034, x: 0.1, z: -0.005, ry: 0.7 }));
  o.add('metal', slab(0.02, 0.036, 0.0215, 0.0232, -0.1, 0.09, 0.0006).at({ ry: 0.2, x: 0.13, z: 0.02 }), HUE.steel);
  o.add('paint', box(0.017, 0.014, 0.11, 0.004).at({ x: 0.028, y: 0.029, z: 0.144 }).at({ ry: 0.2, x: 0.13, z: 0.02 }), HUE.ink);
  return o.finish(d, lib, { reach: 0.06, ground: false });
}

/** Three jars with what's kept in them. */
function jars(d, lib) {
  const o = new Item('jars');
  [[-0.13, 0.055, 0.21, '#e9dcc0', 0.75], [0, 0.05, 0.165, '#5a3218', 0.7], [0.115, 0.045, 0.125, '#b5632a', 0.6]].forEach(([x, r, h, c, f], i) => {
    const n = seg(d, 24, 10);
    o.add('glass', lathe([[r * 0.9, 0], [r, 0.006], [r, h - 0.02], [r * 0.86, h - 0.004], [r * 0.86, h]], n).at({ x }), linear('#eef4f2'));
    o.add('matte', lathe([[r * 0.88, 0.004], [r * 0.93, 0.01], [r * 0.93, h * f], [r * 0.5, h * f + 0.006], [0, h * f + 0.003]], n).paint(([a, b, e]) => 0.8 + 0.35 * noise(a * 160, b * 160, e * 160 + i)).at({ x }), linear(c));
    o.add('oak', lathe([[r * 0.8, h - 0.002], [r * 0.94, h], [r * 0.94, h + 0.016], [r * 0.9, h + 0.02], [0, h + 0.02]], n).at({ x }), 0.85);
  });
  return o.finish(d, lib, { reach: 0.05, ground: false });
}

/** A block of knives. */
function knives(d, lib) {
  const o = new Item('knives');
  const lean = -0.32;
  o.add('walnut', box(0.11, 0.2, 0.13, 0.005).at({ y: 0.1 }).at({ rx: lean, y: 0.022, z: 0 }));
  for (let i = 0; i < 5; i++) o.add('paint', box(0.015, 0.1, 0.024, 0.004).at({ x: -0.038 + i * 0.019, y: 0.252 - (i % 2) * 0.008, z: i % 2 ? 0.026 : -0.02 }).at({ rx: lean, y: 0.022 }), HUE.ink);
  for (let i = 0; i < 5; i++) o.add('metal', box(0.0025, 0.012, 0.02, 0).at({ x: -0.038 + i * 0.019, y: 0.204 - (i % 2) * 0.008 + 0.0, z: i % 2 ? 0.026 : -0.02 }).at({ rx: lean, y: 0.022 }), HUE.steel);
  return o.finish(d, lib, { reach: 0.06, ground: false });
}

/** A kettle of brushed steel. */
function kettle(d, lib) {
  const o = new Item('kettle');
  const n = seg(d, 30, 13);
  o.add('satin', lathe([[0.085, 0.018], [0.092, 0.024], [0.09, 0.08], [0.078, 0.15], [0.066, 0.19], [0.062, 0.198], [0.05, 0.205], [0.014, 0.212], [0.012, 0.222], [0.016, 0.23], [0, 0.234]], n, { crease: 45 }), HUE.steel);
  o.add('paint', lathe([[0.095, 0], [0.095, 0.014], [0.088, 0.018]], n), HUE.ink);
  o.add('paint', tube(curve([[0, 0.196, -0.06], [0, 0.215, -0.105], [0, 0.18, -0.142], [0, 0.1, -0.132], [0, 0.055, -0.092]], seg(d, 4, 1)), 0.0095, seg(d, 9, 5)), HUE.ink);
  o.add('satin', tube([[0, 0.14, 0.07], [0, 0.175, 0.1], [0, 0.194, 0.118]], (t) => lerp(0.02, 0.01, t), seg(d, 12, 6)), HUE.steel);
  return o.finish(d, lib, { reach: 0.06, ground: false });
}

// --- kitchens ------------------------------------------------------------------------------------------------

/** The run: from x0 to x1, its back at z0, the carcass's face at z1; the sink's hole in its top. */
const RUN = { x0: -5, x1: 4.8, z0: -2.12, z1: -1.42, top: 0.9, under: 0.86 };
const SINK = { x0: -2.28, x1: -1.48, z0: -1.98, z1: -1.54 };
const STOVE = { x0: -4.3, x1: -3.6 };
const RANGE = { x0: -0.8, x1: 0.8 };
const FRIDGE = { x0: -5.85, x1: -5.05, z0: -2.1, z1: -1.34 };

/** The worktop in `mat`, cut round the sink (and left out from x to x in `gaps`), with the steel let into it. */
function worktop(o, d, mat, tint, { gaps = [], bevel = 0.004, sinkMat = 'satin', sink = HUE.steel, paint = null, back = 0.1 }) {
  const { x0, x1, z0, z1, top, under } = RUN;
  const f = z1 + 0.05;
  const S = SINK;
  const put = (a, b, c, e) => {
    let s = slab(a, b, under, top, c, e, bevel).shiftUv(a * 0.13, c);
    if (paint) s = grid(Math.max(1, Math.round((b - a) / 0.05)), Math.max(1, Math.round((e - c) / 0.05)), (u, v) => [lerp(a, b, u), top + 0.0004, lerp(e, c, v)]).paint(paint);
    if (paint) o.add(mat, slab(a, b, under, top, c, e, bevel), tint);
    o.add(mat, s, tint);
  };
  const cuts = [[S.x0, S.x1, true], ...gaps.map(([a, b]) => [a, b, false])].sort((a, b) => a[0] - b[0]);
  let x = x0 - 0.02;
  for (const [a, b, sunk] of cuts) {
    put(x, a, z0, f);
    if (sunk) {
      put(a, b, z0, S.z0);
      put(a, b, S.z1, f);
    }
    x = b;
  }
  put(x, x1 + 0.02, z0, f);
  if (back) for (const [a, b] of gaps.length ? [[x0 - 0.02, gaps[0][0]], [gaps[0][1], x1 + 0.02]] : [[x0 - 0.02, x1 + 0.02]]) o.add(mat, slab(a, b, top, top + back, z0, z0 + 0.018, 0.002), tint);
  // the bowl, a hair wider than its hole, its drain
  o.add(sinkMat, basin(S.x0 - 0.004, S.x1 + 0.004, S.z0 - 0.004, S.z1 + 0.004, under + 0.002, 0.2, { r: 0.04, n: seg(d, 4, 2) }), sink);
  o.add('metal', lathe([[0.045, 0.6635], [0.04, 0.6655], [0.03, 0.663], [0, 0.6632]], seg(d, 20, 9)).at({ x: (S.x0 + S.x1) / 2, z: (S.z0 + S.z1) / 2 }), HUE.chrome);
}

/**
 * The units under it. `list`: [x0, x1, kind], kind 'doors' (a pair), 'left'/'right' (one door),
 * 'drawers', 'dish' (one tall front) or 'oven'. `face(o, x0, x1, y0, y1, handle)` makes one front.
 */
function units(o, d, list, face, { plinth = HUE.black, body = 0.5, wood = 'matte', low = 0.11, high = 0.835 }) {
  const { z0, z1, under } = RUN;
  for (const [a, b, kind] of list) {
    if (kind === 'gap') continue;
    o.add(wood, slab(a, b, 0.1, under, z0 + 0.02, z1 - 0.001, 0), body);
    o.add('matte', slab(a, b, 0.0, 0.1, z0 + 0.1, z1 - 0.05, 0), plinth);
    const g = 0.0015;
    if (kind === 'doors') {
      const m = (a + b) / 2;
      face(o, a + g, m - g, low, high, 'right');
      face(o, m + g, b - g, low, high, 'left');
    } else if (kind === 'drawers') {
      const y = [low, lerp(low, high, 0.38), lerp(low, high, 0.76), high];
      for (let i = 0; i < 3; i++) face(o, a + g, b - g, y[i] + g, y[i + 1] - g, 'top');
    } else if (kind === 'oven') oven(o, d, a, b, z1);
    else face(o, a + g, b - g, low, high, kind === 'dish' ? 'top' : kind);
  }
}

/** A built-in oven: steel round black glass, its clock, knobs and handle. */
function oven(o, d, a, b, z) {
  const m = (a + b) / 2;
  o.add('satin', slab(a + 0.002, b - 0.002, 0.7, 0.835, z, z + 0.02, 0.002), HUE.steel);
  o.add('satin', slab(a + 0.002, b - 0.002, 0.2, 0.695, z, z + 0.022, 0.003), HUE.steel);
  o.add('satin', slab(a + 0.002, b - 0.002, 0.11, 0.196, z, z + 0.02, 0.002), HUE.steel);
  o.add('paint', slab(a + 0.06, b - 0.06, 0.25, 0.605, z + 0.0222, z + 0.0245, 0.0015), linear('#08080a'));
  o.add('sheet', card(m - 0.09, m + 0.09, 0.745, 0.793, z + 0.0215, print('oven')), 1, 0.35);
  for (const s of [-1, 1]) o.add('metal', dial(0.021, 0.024, seg(d, 20, 9)).map((q) => q.at({ x: m + s * (b - a) * 0.34, y: 0.769, z: z + 0.02 })), HUE.steel);
  o.add('metal', pull(b - a - 0.1, { r: 0.008, out: 0.045, seg: seg(d, 10, 6) }).map((q) => q.at({ x: m, y: 0.652, z: z + 0.022 })), HUE.steel);
}

/** A French-doored fridge of brushed steel, two metres tall. */
function fridgeSteel(o, d, m = HUE.steel) {
  const { x0, x1, z0, z1 } = FRIDGE;
  const c = (x0 + x1) / 2;
  o.add('paint', slab(x0, x1, 0.02, 2.0, z0, z1 - 0.062, 0.003), HUE.gun);
  o.add('matte', slab(x0 + 0.02, x1 - 0.02, 0.0, 0.06, z0 + 0.05, z1 - 0.1, 0), HUE.black);
  const door = (a, b, y0, y1) => o.add('satin', slab(a, b, y0, y1, z1 - 0.058, z1, 0.006), m);
  door(x0 + 0.001, c - 0.002, 0.8, 1.998);
  door(c + 0.002, x1 - 0.001, 0.8, 1.998);
  door(x0 + 0.001, x1 - 0.001, 0.435, 0.794);
  door(x0 + 0.001, x1 - 0.001, 0.07, 0.429);
  const n = seg(d, 10, 6);
  for (const s of [-1, 1]) o.add('metal', pull(0.8, { r: 0.0095, out: 0.05, up: true, seg: n }).map((q) => q.at({ x: c + s * 0.05, y: 1.3, z: z1 })), m);
  for (const y of [0.735, 0.37]) o.add('metal', pull(0.62, { r: 0.0095, out: 0.05, seg: n }).map((q) => q.at({ x: c, y, z: z1 })), m);
  // water and ice in the left door
  o.add('paint', slab(x0 + 0.1, x0 + 0.27, 1.2, 1.54, z1 - 0.001, z1 + 0.003, 0.002), HUE.ink);
  o.add('matte', slab(x0 + 0.115, x0 + 0.255, 1.215, 1.42, z1 + 0.002, z1 + 0.0044, 0), linear('#050506'));
  o.add('matte', slab(x0 + 0.15, x0 + 0.22, 1.47, 1.505, z1 + 0.002, z1 + 0.0044, 0), HUE.blue, 0.4);
  o.add('metal', slab(x0 + 0.165, x0 + 0.205, 1.38, 1.4, z1 + 0.003, z1 + 0.014, 0.002), HUE.chrome);
}

/** What the flat came with: tired laminate, a stained top, a yellowed fridge, a freestanding stove. */
async function kitchenOld(d, lib, stage) {
  const o = new Item('kitchen-old');
  const LAM = linear('#b9a784');
  const rnd = rng(5);
  const face = (it, x0, x1, y0, y1, h) => {
    // one door hangs a little low on its hinges; grime round the handles, wear along the foot
    const slip = rnd() < 0.3 ? -0.004 : 0;
    const t = (rnd() - 0.5) * 0.008;
    const hx = h === 'top' ? (x0 + x1) / 2 : h === 'left' ? x0 + 0.05 : x1 - 0.05;
    const hy = h === 'top' ? (y0 + y1) / 2 : y1 - 0.12;
    const own = 0.92 + rnd() * 0.12;
    const s = grid(seg(d, 7, 3), seg(d, 9, 4), (u, v) => [lerp(x0, x1, u), lerp(y0, y1, v) + slip, RUN.z1 + 0.0184]);
    s.paint(([x, y]) => mixed(mixed(LAM, linear('#6f5a38'), 0.7 * Math.exp(-(Math.hypot(x - hx, y - hy) ** 2) / 0.005)), linear('#7d6a48'), 0.6 * smooth(0.24, 0.1, y) * (0.6 + 0.4 * noise(x * 30, y * 30))).map((v) => v * own));
    it.add('matte', s.at({ rz: t * 0.4 }));
    it.add('matte', slab(x0, x1, y0 + slip, y1 + slip, RUN.z1, RUN.z1 + 0.018, 0.0015).at({ rz: t * 0.4 }), dim(LAM, 0.62 * own));
    const bow = curve([[-0.045, 0, 0], [-0.04, 0, 0.02], [0, 0, 0.026], [0.04, 0, 0.02], [0.045, 0, 0]], seg(d, 4, 1));
    it.add('metal', tube(bow, 0.0045, seg(d, 7, 4)).at(h === 'top' ? { x: hx, y: hy, z: RUN.z1 + 0.018 } : { rz: Math.PI / 2 }).at(h === 'top' ? {} : { x: hx, y: hy, z: RUN.z1 + 0.018 }), dim(HUE.steel, 0.8));
  };
  units(o, d, [[-5, STOVE.x0, 'drawers'], [STOVE.x1, -2.9, 'left'], [-2.9, -2.3, 'drawers'], [-2.3, -1.4, 'doors'], [-1.4, -0.6, 'doors'], [-0.6, 0.2, 'doors'], [0.2, 0.8, 'drawers'], [0.8, 1.6, 'doors'], [1.6, 2.4, 'doors'], [2.4, 3.2, 'doors'], [3.2, 4.0, 'doors'], [4.0, 4.8, 'doors']], face, { plinth: linear('#3b3024'), body: linear('#8c7a5a') });
  const TOP = linear('#a99a80');
  const stain = ([x, , z]) => {
    const ringAt = (cx, cz, r) => Math.exp(-(((Math.hypot(x - cx, z - cz) - r) / 0.012) ** 2));
    const k = 0.35 * Math.max(0, noise(x * 2.2, z * 5)) + 0.5 * ringAt(-0.9, -1.62, 0.09) + 0.4 * ringAt(1.7, -1.75, 0.12) + 0.75 * Math.exp(-((x + 3.4) ** 2 + (z + 1.7) ** 2) / 0.02);
    return mixed([1, 1, 1], linear('#6a4a2a'), clamp(k)).map((v) => v * (0.93 + 0.1 * noise(x * 70, z * 70)));
  };
  worktop(o, d, 'matte', TOP, { gaps: [[STOVE.x0, STOVE.x1]], bevel: 0.006, sink: dim(HUE.steel, 0.75), paint: d ? stain : null, back: 0.06 });
  o.add('satin', slab(SINK.x0 - 0.6, SINK.x0 - 0.02, 0.9, 0.904, -2.0, -1.52, 0.001), dim(HUE.steel, 0.8));
  for (let i = 0; i < 7; i++) o.add('satin', slab(SINK.x0 - 0.56, SINK.x0 - 0.08, 0.904, 0.907, -1.95 + i * 0.063, -1.94 + i * 0.063, 0.001), dim(HUE.steel, 0.9));
  // two pillar taps
  for (const s of [-1, 1]) {
    const at = { x: (SINK.x0 + SINK.x1) / 2 + s * 0.09, y: 0.9, z: -2.03 };
    o.add('metal', [lathe([[0.02, 0], [0.02, 0.006], [0.012, 0.012], [0.012, 0.07], [0.016, 0.078], [0.01, 0.09], [0, 0.092]], seg(d, 12, 6)), tube(curve([[0, 0.055, 0], [0, 0.062, 0.06], [0, 0.056, 0.1], [0, 0.035, 0.106]], seg(d, 3, 1)), 0.0085, seg(d, 8, 5)), ...[0, Math.PI / 2].map((ry) => box(0.052, 0.009, 0.009, 0.003).at({ y: 0.098, ry: ry + 0.4 }))].map((q) => q.at(at)), dim(HUE.chrome, 0.85));
  }
  // the fridge: round-shouldered enamel, a freezer over it, chrome pulls, rust at its foot
  const F = FRIDGE;
  const [fx, fz] = [(F.x0 + F.x1) / 2, (F.z0 + F.z1) / 2];
  const age = ([x, y, z]) => mixed(YELLOWED, linear('#7a4a22'), clamp(0.8 * smooth(0.16, 0.05, y) * (0.5 + noise(x * 24, y * 24, z * 24)) + 0.1 * Math.max(0, noise(x * 5, y * 5, z * 5))));
  o.add('paint', loft(rectPlan(0.79, 0.66, 0.05, seg(d, 4, 2), 2), [[0.01, 0.04], [0, 0.06], [0, 0.3], [0, 1.54], [0.012, 1.59], [0.05, 1.62]], { rings: 1, bottom: true }).at({ x: fx, z: fz - 0.045 }).paint(age));
  for (const [y0, y1] of [[0.08, 1.1], [1.112, 1.6]]) {
    const w = 0.78;
    const outline = roundRect(w, y1 - y0, 0.05, seg(d, 5, 2));
    o.add('paint', cutout(outline, 0.062, { ease: 0.014, crease: 60 }).at({ x: fx, y: (y0 + y1) / 2, z: F.z1 - 0.06 }).paint(age));
    const hy = y0 > 1 ? 1.26 : 0.94;
    o.add('metal', [slab(F.x1 - 0.075, F.x1 - 0.045, hy - 0.1, hy + 0.1, F.z1 + 0.012, F.z1 + 0.03, 0.007), slab(F.x1 - 0.072, F.x1 - 0.048, hy - 0.09, hy - 0.06, F.z1, F.z1 + 0.014, 0.002), slab(F.x1 - 0.072, F.x1 - 0.048, hy + 0.06, hy + 0.09, F.z1, F.z1 + 0.014, 0.002)], dim(HUE.chrome, 0.85));
  }
  o.add('matte', slab(F.x0 + 0.02, F.x1 - 0.02, 0, 0.06, F.z0 + 0.04, F.z1 - 0.09, 0), HUE.black);
  // what's stuck on its door
  for (const [x, y, w, h, c, r] of [[-5.6, 0.86, 0.1, 0.13, '#efe6c8', 0.06], [-5.45, 0.8, 0.075, 0.075, '#d8b04a', -0.1], [-5.62, 1.42, 0.11, 0.08, '#dcd6c6', -0.04]]) {
    o.add('matte', box(w, h, 0.001, 0).at({ rz: r, x, y, z: F.z1 + 0.0032 }), linear(c));
    o.add('paint', lathe([[0.011, 0], [0.011, 0.005], [0, 0.007]], 10).at({ rx: Math.PI / 2 }).at({ x, y: y + h * 0.4, z: F.z1 + 0.0037 }), HUE.red);
  }
  const stove = await scanned(stage, 'electric_stove', { tris: d ? 5200 : 1100, gain: 0.95 });
  const sx = (STOVE.x1 - STOVE.x0 - 0.04) / stove.size[0];
  o.add('matte', stove.map(([x, y, z]) => [x * sx, y * (0.93 / stove.size[1]), z]).at({ x: (STOVE.x0 + STOVE.x1) / 2, y: 0.002, z: RUN.z1 + 0.03 - stove.size[2] / 2 }));
  o.add('matte', (await scanned(stage, 'vintage_microwave', { tris: d ? 2200 : 480, k: 0.5 })).at({ x: 3.4, y: 0.905, z: -1.8, ry: -0.08 }));
  o.add('matte', (await scanned(stage, 'vintage_electric_kettle', { tris: d ? 1800 : 420, k: 0.85 })).at({ x: -0.95, y: 0.905, z: -1.8, ry: 0.6 }));
  // yesterday's plates by the sink, a drying cloth
  for (let i = 0; i < 4; i++) o.add('paint', lathe([[0.06, 0], [0.115, 0.012], [0.117, 0.015], [0.06, 0.004], [0, 0.004]], seg(d, 24, 10)).at({ x: -2.6 + noise(i, 1) * 0.012, y: 0.908 + i * 0.0075, z: -1.72 + noise(i, 2) * 0.012 }), i % 2 ? PORCELAIN : YELLOWED);
  o.place('mug', { x: -2.42, y: 0.907, z: -1.85, ry: 1 });
  o.add('waffle', drape([[-1.36, 0.62], [-1.362, 0.8], [-1.355, 0.904], [-1.45, 0.908], [-1.6, 0.907]].map(([z, y]) => [z, y]), 0.3, { nz: seg(d, 8, 3), n: seg(d, 3, 1), amp: 0.003, seed: 4 }).map((s) => s.at({ ry: -Math.PI / 2, x: -1.2 })), linear('#c9b8a0'));
  return o.finish(d, lib, { reach: 0.35 });
}

/** Things out on a good kitchen's top. */
function laidOut(o, d, { fruit = 2.1, wood = false } = {}) {
  const y = 0.9;
  o.place('kettle', { x: -1.1, y, z: -1.8, ry: 0.7 });
  o.place('bread-board', { x: 1.3, y, z: -1.7, ry: 0.12 });
  o.place('knives', { x: 1.75, y, z: -1.92, ry: -0.15 });
  o.place('jars', { x: -3.1, y, z: -1.95 });
  o.place('bowl-fruit', { x: fruit + 0.4, y, z: -1.74 });
  o.place('bottle-white', { x: -3.45, y, z: -1.98, ry: 0.3 });
  o.place('flowers', { x: 3.4, y, z: -1.8 });
  for (let i = 0; i < 3; i++) o.place('mug', { x: 4.2 + i * 0.12, y, z: -1.86 + (i % 2) * 0.05, ry: i });
  if (wood) o.place('pot-copper', { x: 3.95, y, z: -1.62, ry: 1.1 });
}

/** The Modern Kitchen: flat fronts with no handles, a stone top, a hob flush in it. */
const kitchenModern = (walnut) => (d, lib) => {
  const o = new Item('kitchen-modern');
  const rnd = rng(8);
  const face = (it, x0, x1, y0, y1) => {
    if (walnut) it.add('walnut', slab(x0, x1, y0, y1, RUN.z1, RUN.z1 + 0.02, 0.0015).shiftUv(rnd() * 3, rnd() * 3), 0.86 + rnd() * 0.14);
    else it.add('paint', slab(x0, x1, y0, y1, RUN.z1, RUN.z1 + 0.02, 0.002), HUE.white);
  };
  units(o, d, [[-5, -4.4, 'dish'], [-4.4, -3.6, 'oven'], [-3.6, -2.8, 'drawers'], [-2.8, -2.3, 'dish'], [-2.3, -1.4, 'doors'], [-1.4, -0.8, 'dish'], [-0.8, 0, 'drawers'], [0, 0.8, 'drawers'], [0.8, 1.6, 'doors'], [1.6, 2.4, 'doors'], [2.4, 3.2, 'drawers'], [3.2, 4.0, 'doors'], [4.0, 4.8, 'doors']], face, { high: walnut ? 0.82 : 0.825, body: walnut ? linear('#2a1a10') : linear('#c9c6be'), wood: 'matte' });
  // the channel the fingers go in, along under the top
  o.add('satin', slab(RUN.x0 + 0.002, RUN.x1 - 0.002, 0.828, 0.858, RUN.z1 - 0.03, RUN.z1 - 0.012, 0.001), walnut ? HUE.brass : HUE.steel);
  worktop(o, d, walnut ? 'nero' : 'marble', walnut ? 1 : 0.95, { sink: HUE.steel });
  tap(o, d, walnut ? HUE.brass : HUE.chrome, { x: (SINK.x0 + SINK.x1) / 2, y: 0.9, z: -2.04, h: 0.38, reach: 0.22, r: 0.0125 });
  // the hob: black glass with its rings marked on it
  o.add('paint', slab(-4.38, -3.62, 0.9, 0.906, -2.0, -1.5, 0.002), linear('#060607'));
  o.add('sheet', flat(-4.36, -3.64, 0.9072, -1.98, -1.52, print('hob')));
  o.place('pot-copper', { x: -4.2, y: 0.9074, z: -1.86, ry: 0.4 });
  fridgeSteel(o, d);
  laidOut(o, d);
  return o.finish(d, lib, { reach: 0.35 });
};

/** A gas burner under its cast-iron grate, `w` by `l`. */
function burner(o, d, x, z, w, l, y) {
  const n = seg(d, 18, 8);
  o.add('satin', lathe([[0.055, 0], [0.052, 0.008], [0.036, 0.01]], n).at({ x, y, z }), HUE.brass);
  o.add('matte', lathe([[0.043, 0.009], [0.045, 0.014], [0.038, 0.019], [0, 0.02]], n).at({ x, y, z }), HUE.iron);
  const bar = (a, b, c, e) => o.add('matte', slab(a, b, y + 0.03, y + 0.042, c, e, 0.002), HUE.iron);
  bar(x - w / 2, x + w / 2, z - l / 2, z - l / 2 + 0.012);
  bar(x - w / 2, x + w / 2, z + l / 2 - 0.012, z + l / 2);
  bar(x - w / 2, x - w / 2 + 0.012, z - l / 2, z + l / 2);
  bar(x + w / 2 - 0.012, x + w / 2, z - l / 2, z + l / 2);
  for (const s of [-1, 1]) {
    bar(x - 0.005, x + 0.005, s > 0 ? z + 0.03 : z - l / 2, s > 0 ? z + l / 2 : z - 0.03);
    bar(s > 0 ? x + 0.03 : x - w / 2, s > 0 ? x + w / 2 : x - 0.03, z - 0.005, z + 0.005);
    if (d) for (const e of [-1, 1]) o.add('matte', slab(x + s * (w / 2 - 0.012) - 0.006, x + s * (w / 2 - 0.012) + 0.006, y, y + 0.031, z + e * (l / 2 - 0.012) - 0.006, z + e * (l / 2 - 0.012) + 0.006, 0), HUE.iron);
  }
}

/** The Chef's Kitchen: framed walnut and marble, a six-burner range under a copper hood. */
function kitchenChef(d, lib) {
  const o = new Item('kitchen-chef');
  const rnd = rng(12);
  const z = RUN.z1;
  const face = (it, x0, x1, y0, y1, h) => {
    const s = front(x0, x1, y0, y1, { style: y1 - y0 < 0.2 ? 'flat' : 'shaker', t: 0.022, rail: 0.06 });
    s.forEach((q) => it.add('walnut', q.shiftUv(rnd() * 2, rnd() * 2).at({ z }), 0.9 + rnd() * 0.1));
    const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
    if (h === 'top') it.add('metal', pull(Math.min(0.22, (x1 - x0) * 0.4), { r: 0.0055, out: 0.03, seg: seg(d, 8, 5) }).map((q) => q.at({ x: mx, y: y1 - y0 < 0.3 ? my : y1 - 0.03, z: z + 0.022 })), HUE.copper);
    else it.add('metal', knob(0.0155, seg(d, 14, 7)).at({ x: h === 'left' ? x0 + 0.03 : x1 - 0.03, y: y1 - 0.09, z: z + 0.022 }), HUE.copper);
  };
  units(o, d, [[-5, -4.2, 'doors'], [-4.2, -3.4, 'drawers'], [-3.4, -2.3, 'doors'], [-2.3, -1.4, 'doors'], [-1.4, RANGE.x0, 'dish'], [RANGE.x1, 1.6, 'drawers'], [1.6, 2.4, 'doors'], [2.4, 3.2, 'doors'], [3.2, 4.0, 'drawers'], [4.0, 4.8, 'doors']], face, { body: linear('#2a1a10'), high: 0.852 });
  worktop(o, d, 'marble', 1, { gaps: [[RANGE.x0, RANGE.x1]], bevel: 0.006, sinkMat: 'metal', sink: dim(HUE.copper, 0.9) });
  tap(o, d, HUE.copper, { x: (SINK.x0 + SINK.x1) / 2, y: 0.9, z: -2.04, h: 0.4, reach: 0.22, r: 0.0125 });
  // the range
  const [a, b, f] = [RANGE.x0 + 0.002, RANGE.x1 - 0.002, z + 0.09];
  const S = HUE.steel;
  o.add('satin', slab(a, b, 0.13, 0.925, RUN.z0 + 0.03, f - 0.03, 0.002), dim(S, 0.75));
  for (const x of [a + 0.06, b - 0.06]) for (const zz of [f - 0.09, RUN.z0 + 0.1]) o.add('metal', lathe([[0.026, 0], [0.026, 0.012], [0.016, 0.02], [0.016, 0.13]], seg(d, 14, 7)).at({ x, z: zz }), S);
  o.add('satin', slab(a, b, 0.115, 0.17, f - 0.05, f - 0.03, 0.002), S);
  o.add('satin', slab(a, b, 0.925, 0.94, RUN.z0 + 0.03, f, 0.005), S);
  o.add('matte', slab(a + 0.03, b - 0.03, 0.9402, 0.944, RUN.z0 + 0.07, f - 0.05, 0.001), HUE.black);
  o.add('satin', slab(a, b, 0.94, 1.02, RUN.z0 + 0.03, RUN.z0 + 0.055, 0.004), S);
  o.add('satin', slab(a, b, 0.765, 0.915, f - 0.032, f - 0.004, 0.004), S);
  for (let i = 0; i < 8; i++) o.add('metal', dial(0.026, 0.034, seg(d, 20, 9)).map((q) => q.at({ rz: i % 3 ? 0 : 0.7 }).at({ x: lerp(a + 0.1, b - 0.1, i / 7), y: 0.842, z: f - 0.004 })), i === 3 || i === 4 ? HUE.copper : S);
  for (const [x0, x1] of [[a, -0.012], [0.012, b]]) {
    const m = (x0 + x1) / 2;
    o.add('satin', slab(x0 + 0.004, x1 - 0.004, 0.18, 0.755, f - 0.03, f - 0.004, 0.005), S);
    o.add('paint', slab(x0 + 0.13, x1 - 0.13, 0.33, 0.57, f - 0.0045, f - 0.0025, 0.001), linear('#0a0908'));
    o.add('satin', [slab(x0 + 0.115, x1 - 0.115, 0.57, 0.585, f - 0.004, f + 0.001, 0.002), slab(x0 + 0.115, x1 - 0.115, 0.315, 0.33, f - 0.004, f + 0.001, 0.002)], dim(S, 0.85));
    o.add('metal', pull(x1 - x0 - 0.08, { r: 0.0125, out: 0.06, seg: seg(d, 12, 6) }).map((q) => q.at({ x: m, y: 0.69, z: f - 0.004 })), S);
  }
  for (const x of [-0.52, 0, 0.52]) for (const zz of [-1.875, -1.565]) burner(o, d, x, zz, 0.5, 0.3, 0.944);
  o.place('pot-copper', { x: -0.52, y: 0.987, z: -1.86, ry: 2.2 });
  o.place('pan-copper', { x: 0.5, y: 0.987, z: -1.57, ry: -0.6 });
  // the hood: beaten copper, a belled skirt banded in brass, its flue to the ceiling
  const rows = [[1.7, 0.9, 0.36], [1.78, 0.9, 0.36], [1.785, 0.88, 0.345], ...steps(seg(d, 8, 4), (t) => [lerp(1.79, 2.3, t), lerp(0.25, 0.875, (1 - t) ** 2.4), lerp(0.19, 0.342, (1 - t) ** 2.4)]), [H - 0.012, 0.25, 0.19]];
  const cz = -1.76;
  const hw = seg(d, 20, 6);
  const hood = grid(4 * hw, rows.length - 1, (u, v) => {
    const i = Math.min(rows.length - 2, Math.floor(v * (rows.length - 1) + 1e-9));
    const k = v * (rows.length - 1) - i;
    const [y, w, q] = rows[i].map((e, j) => lerp(e, rows[i + 1][j], k));
    const e = (u * 4) % 4;
    const s = Math.floor(e + 1e-9) % 4;
    const t = (e - Math.floor(e + 1e-9)) * 2 - 1;
    const p = s === 0 ? [t * w, q] : s === 1 ? [w, -t * q] : s === 2 ? [-t * w, -q] : [-w, t * q];
    const beat = d ? noise(p[0] * 26, y * 26, p[1] * 26) * 0.0022 : 0;
    return [p[0] + (s % 2 ? Math.sign(p[0]) * beat : 0), y, cz + p[1] + (s % 2 ? 0 : Math.sign(p[1]) * beat)];
  });
  hood.crease = 35;
  hood.paint(([x, y, w]) => 0.84 + 0.16 * noise(x * 5, y * 5, w * 5) - 0.1 * Math.max(0, noise(x * 30, y * 30, w * 30)));
  o.add('metal', hood, HUE.copper);
  o.add('satin', slab(-0.88, 0.88, 1.712, 1.716, cz - 0.34, cz + 0.34, 0).flip(), HUE.gun);
  o.add('satin', slab(-0.88, 0.88, 1.708, 1.712, cz - 0.34, cz + 0.34, 0), HUE.gun);
  for (const [y, w, q] of [[1.74, 0.905, 0.365], [2.32, 0.256, 0.196], [3.3, 0.256, 0.196]]) {
    o.add('metal', [slab(-w, w, y - 0.016, y + 0.016, cz + q - 0.003, cz + q + 0.002, 0.001), ...[-1, 1].map((s) => slab(s * w - 0.0025, s * w + 0.0025, y - 0.016, y + 0.016, cz - q, cz + q, 0.001))], HUE.brass);
    if (d) for (let i = 0; i <= Math.round(w / 0.075); i++) o.add('metal', ball(0.0055, 8, 5).at({ x: lerp(-w + 0.02, w - 0.02, i / Math.round(w / 0.075)), y, z: cz + q + 0.002 }), HUE.brass);
  }
  for (const x of [-0.5, 0.5]) o.add('matte', disc(0.045, 0, seg(d, 16, 8)).flip().at({ x, y: 1.7065, z: cz + 0.06 }), HUE.lamp, 0.8);
  // a rail along the hood's foot, ladles hung from it
  o.add('metal', rod([-0.8, 1.655, cz + 0.33], [0.8, 1.655, cz + 0.33], 0.006, seg(d, 8, 5)), HUE.brass);
  for (const x of [-0.8, 0.8]) o.add('metal', rod([x, 1.655, cz + 0.33], [x, 1.71, cz + 0.33], 0.005, 6), HUE.brass);
  for (let i = 0; i < 5; i++) {
    const x = -0.66 + i * 0.13;
    o.add('metal', tube([[x, 1.66, cz + 0.337], [x, 1.42, cz + 0.337]], 0.0035, 5), S);
    const head = i % 2 ? ball(0.032, seg(d, 14, 7), seg(d, 8, 5), 0.7) : box(0.06, 0.08, 0.003, 0.001);
    o.add('metal', head.at({ x, y: 1.39, z: cz + 0.337 }), S);
  }
  fridgeSteel(o, d);
  laidOut(o, d, { fruit: 2.3, wood: true });
  return o.finish(d, lib, { reach: 0.4 });
}

/** The cups on the ceiling over the island that its three lamps' cords come out of. */
function lampCaps(d, lib) {
  const o = new Item('lamp-caps');
  for (const x of [-1, 0, 1]) o.add('satin', lathe([[0.0035, H - 0.17], [0.012, H - 0.034], [0.046, H - 0.03], [0.05, H - 0.026], [0.05, H - 0.004]], seg(d, 20, 9), { crease: 30 }).at({ x, z: 1.62 }), HUE.iron);
  return o.finish(d, lib, { reach: 0.05, ground: false, floor: false });
}

/** The chef's island: walnut under a marble slab with waterfall ends, three stools at it, lamps over. */
function kitchenIsland(d, lib) {
  const o = new Item('kitchen-island');
  const rnd = rng(3);
  const [W, z0, z1, top] = [1.7, 1.1, 2.3, 0.94];
  for (const [a, b, c, e] of [[-W, W, z0, z1]]) o.add('marble', slab(a, b, top - 0.05, top, c, e, 0.007));
  for (const s of [-1, 1]) o.add('marble', slab(s > 0 ? W - 0.05 : -W, s > 0 ? W : -W + 0.05, 0.012, top - 0.0502, z0, z1, 0.005).shiftUv(s, 0.4));
  const [bx, b0, b1] = [W - 0.052, z0 + 0.04, z1 - 0.32];
  o.add('walnut', slab(-bx, bx, 0.1, top - 0.051, b0 + 0.02, b1 - 0.02, 0), 0.8);
  o.add('matte', slab(-bx, bx, 0.0, 0.1, b0 + 0.07, b1 - 0.07, 0), HUE.black);
  // drawers on the cook's side, panels on the other
  const w = (bx * 2) / 4;
  for (let i = 0; i < 4; i++) {
    const [a, b] = [-bx + i * w + 0.002, -bx + (i + 1) * w - 0.002];
    [[0.11, 0.36], [0.364, 0.62], [0.624, 0.88]].forEach(([y0, y1]) => {
      front(a, b, y0, y1, { style: 'shaker', t: 0.022, rail: 0.05 }).forEach((q) => o.add('walnut', q.shiftUv(rnd() * 2, rnd()).at({ ry: Math.PI, z: b0 + 0.021 }), 0.9 + rnd() * 0.1));
      o.add('metal', pull(0.2, { r: 0.0055, out: 0.03, seg: seg(d, 8, 5) }).map((q) => q.at({ x: (a + b) / 2, y: (y0 + y1) / 2, z: 0.022 }).at({ ry: Math.PI, z: b0 + 0.021 })), HUE.copper);
    });
    front(a, b, 0.11, 0.88, { style: 'raised', t: 0.022, rail: 0.075 }).forEach((q) => o.add('walnut', q.shiftUv(rnd() * 2, rnd()).at({ z: b1 - 0.021 }), 0.9 + rnd() * 0.1));
  }
  for (const x of [-1.1, 0, 1.1]) o.place('stool-counter', { x, z: 2.75, ry: Math.PI + x * 0.06 });
  // three bells of copper on cords
  for (const x of [-1.0, 0, 1.0]) {
    const at = { x, z: 1.62 };
    const n = seg(d, 30, 13);
    const bell = [[0.13, 1.76], [0.132, 1.765], [0.125, 1.82], [0.1, 1.88], [0.055, 1.925], [0.024, 1.94], [0.02, 1.99], [0, 2.0]];
    o.add('metal', lathe(bell, n).at(at), HUE.copper);
    o.add('matte', lathe(bell.slice(0, 6).map(([r, y]) => [r - 0.003, y]), n).flip().at(at), linear('#f4d9b0'), 0.25);
    o.add('matte', ball(0.034, seg(d, 14, 7), seg(d, 9, 5)).at({ ...at, y: 1.83 }), HUE.lamp, 0.85);
    o.add('satin', [rod([x, 1.99, 1.62], [x, H - 0.16, 1.62], 0.003, 5)], HUE.iron);
  }
  o.place('lamp-caps');
  o.place('bread-board', { x: -0.55, y: top, z: 1.5, ry: Math.PI - 0.2 });
  o.place('bowl-fruit', { x: 0.35, y: top, z: 1.75 });
  o.place('flowers', { x: 1.2, y: top, z: 1.7 });
  o.place('glass-wine', { x: 0.95, y: top, z: 2.05 });
  o.place('glass-wine', { x: -0.14, y: top, z: 2.08 });
  o.place('bottle-red', { x: 0.82, y: top, z: 1.85, ry: 0.4 });
  return o.finish(d, lib, { reach: 0.35 });
}

/** The island's own stool: the bar's, cut to a counter's height. */
function stoolCounter(d, lib) {
  const o = new Item('stool-counter');
  o.place('stool', {});
  return o;
}

/** A twin-boiler espresso machine, on the worktop. */
function espresso(d, lib) {
  const o = new Item('kitchen-espresso');
  const [y, z0, z1] = [0.9, -1.8, -1.48];
  const S = HUE.steel;
  const n = seg(d, 20, 9);
  for (const x of [-0.16, 0.16]) for (const z of [z0 + 0.04, z1 + 0.04]) o.add('paint', lathe([[0.018, 0], [0.018, 0.018], [0.014, 0.022]], 12).at({ x, y, z }), HUE.ink);
  // body, a mirror-polished back panel, the drip tray's grate, the hood over the groups
  o.add('satin', [slab(-0.2, 0.2, y + 0.022, y + 0.09, z0, z1 + 0.08, 0.006), slab(-0.2, 0.2, y + 0.09, y + 0.36, z0, z0 + 0.16, 0.006), slab(-0.2, 0.2, y + 0.25, y + 0.375, z0, z1 + 0.02, 0.01)], S);
  for (const s of [-1, 1]) o.add('walnut', slab(s * 0.2 - 0.004, s * 0.2 + 0.004, y + 0.03, y + 0.37, z0 + 0.012, z0 + 0.15, 0.003));
  o.add('matte', slab(-0.18, 0.18, y + 0.0902, y + 0.0906, z0 + 0.17, z1 + 0.07, 0), HUE.black);
  const bars = seg(d, 15, 7);
  for (let i = 0; i <= bars; i++) o.add('metal', slab(lerp(-0.178, 0.178, i / bars) - 0.002, lerp(-0.178, 0.178, i / bars) + 0.002, y + 0.0906, y + 0.094, z0 + 0.17, z1 + 0.07, 0), S);
  for (const x of [-0.085, 0.085]) {
    const at = { x, z: z1 - 0.045 };
    o.add('metal', lathe([[0.036, y + 0.2], [0.038, y + 0.204], [0.038, y + 0.235], [0.03, y + 0.252]], n).at(at), HUE.chrome);
    // the portafilter: basket, twin spouts, a walnut handle toward you
    o.add('metal', [lathe([[0.012, y + 0.168], [0.03, y + 0.176], [0.034, y + 0.2]], n).at(at), rod([x, y + 0.185, z1 - 0.015], [x, y + 0.18, z1 + 0.02], 0.008, 8)], HUE.chrome);
    for (const s of [-1, 1]) o.add('metal', tube([[x, y + 0.17, z1 - 0.045], [x + s * 0.012, y + 0.158, z1 - 0.045], [x + s * 0.013, y + 0.146, z1 - 0.045]], 0.0045, 6), HUE.chrome);
    o.add('walnut', tube([[x, y + 0.18, z1 + 0.018], [x, y + 0.172, z1 + 0.07], [x, y + 0.165, z1 + 0.115]], (t) => 0.0095 + 0.004 * Math.sin(t * 2.6), seg(d, 10, 6)), 0.8);
    o.place('mug', { x, y: y + 0.0942, z: z1 - 0.045, ry: 0.6 + x * 4, s: 0.66 });
  }
  for (const s of [-1, 1]) {
    o.add('metal', tube(curve([[s * 0.178, y + 0.255, z1 - 0.01], [s * 0.19, y + 0.22, z1 + 0.035], [s * 0.18, y + 0.14, z1 + 0.05]], seg(d, 5, 2)), 0.0045, 7), HUE.chrome);
    o.add('metal', knob(0.017, seg(d, 14, 7)).at({ x: s * 0.165, y: y + 0.312, z: z1 + 0.02 }), HUE.chrome);
  }
  for (const s of [-1, 1]) {
    const [cx, cy, r] = [s * 0.052, y + 0.312, 0.03];
    o.add('metal', ring(r, 0.004, n, 6).at({ rx: Math.PI / 2 }).at({ x: cx, y: cy, z: z1 + 0.0225 }), HUE.chrome);
    o.add('sheet', card(cx - r * 0.94, cx + r * 0.94, cy - r * 0.94, cy + r * 0.94, z1 + 0.0212, print('gauge')));
  }
  // cups warming on top behind a rail
  o.add('metal', tube(curve([[-0.185, y + 0.402, z0 + 0.012], [-0.185, y + 0.402, z1 - 0.0], [0.185, y + 0.402, z1 - 0.0], [0.185, y + 0.402, z0 + 0.012]], 1), 0.0035, 6), HUE.chrome);
  for (const x of [-0.185, 0.185]) for (const z of [z0 + 0.012, z1]) o.add('metal', rod([x, y + 0.374, z], [x, y + 0.402, z], 0.003, 5), HUE.chrome);
  for (let i = 0; i < 8; i++) o.place('mug', { x: -0.13 + (i % 4) * 0.087, y: y + 0.376, z: z0 + 0.09 + Math.floor(i / 4) * 0.11, ry: i * 1.3, s: 0.8 });
  return o.finish(d, lib, { reach: 0.12, ground: false });
}

// --- bathrooms --------------------------------------------------------------------------------------------------

const B = { x0: BATH.x0 - BATH_AT.x + 0.005, x1: BATH.x1 - BATH_AT.x - 0.005, z0: BATH.z0 - BATH_AT.z + 0.005, z1: BATH.z1 - BATH_AT.z - 0.005, d0: BATH.door.x0 - BATH_AT.x, d1: BATH.door.x1 - BATH_AT.x };

/** A close-coupled toilet, its back at z = 0, facing +z. */
function toilet(d, lib) {
  const o = new Item('toilet');
  const n = seg(d, 28, 12);
  o.add('paint', hull([[0, 0.1, 0.1, 0.42, 2.6], [0.03, 0.098, 0.1, 0.42, 2.6], [0.16, 0.1, 0.1, 0.45, 2.4], [0.28, 0.14, 0.11, 0.55, 2.2], [0.35, 0.174, 0.12, 0.612, 2.2], [0.384, 0.183, 0.13, 0.632, 2.2], [0.396, 0.18, 0.134, 0.628, 2.2]], n), PORCELAIN);
  o.add('paint', hull([[0.396, 0.18, 0.134, 0.628, 2.2], [0.399, 0.1, 0.2, 0.55, 2.2]], n), PORCELAIN);
  // seat and lid, closed
  o.add('paint', hull([[0.4, 0.182, 0.145, 0.634, 2.2], [0.404, 0.187, 0.142, 0.64, 2.2], [0.414, 0.187, 0.142, 0.64, 2.2], [0.4165, 0.182, 0.145, 0.636, 2.2], [0.4185, 0.187, 0.142, 0.641, 2.2], [0.43, 0.186, 0.143, 0.64, 2.2], [0.437, 0.172, 0.155, 0.624, 2.2], [0.44, 0.09, 0.26, 0.5, 2], [0.4405, 0.001, 0.38, 0.381, 2]], n, { crease: 50 }), PORCELAIN);
  for (const s of [-1, 1]) o.add('metal', rod([s * 0.09, 0.425, 0.137], [s * 0.05, 0.425, 0.137], 0.011, seg(d, 10, 6)), HUE.chrome);
  // the cistern, its lid, its button; the pipe and valve at the wall
  o.add('paint', slab(-0.13, 0.13, 0.3, 0.4, 0.012, 0.2, 0.02), PORCELAIN);
  o.add('paint', loft(rectPlan(0.37, 0.168, 0.035, seg(d, 5, 2), 1), [[0.014, 0.4], [0.004, 0.415], [0, 0.44], [0, 0.755]], { rings: 1, bottom: true }).at({ z: 0.096 }), PORCELAIN);
  o.add('paint', loft(rectPlan(0.392, 0.186, 0.04, seg(d, 5, 2), 1), [[0.006, 0.757], [0, 0.762], [0, 0.782], [0.008, 0.792]], { rings: 1, bottom: true }).at({ z: 0.1 }), PORCELAIN);
  o.add('metal', lathe([[0.026, 0.792], [0.026, 0.797], [0.021, 0.799], [0, 0.799]], seg(d, 20, 9)).at({ z: 0.1 }), HUE.chrome);
  o.add('metal', [tube(curve([[-0.15, 0.4, 0.06], [-0.17, 0.3, 0.05], [-0.17, 0.19, 0.03], [-0.17, 0.18, 0.002]], seg(d, 4, 1)), 0.006, 6), lathe([[0.02, 0], [0.02, 0.004], [0.01, 0.01]], 12).at({ rx: Math.PI / 2 }).at({ x: -0.17, y: 0.18, z: 0 })], HUE.chrome);
  return o.finish(d, lib, { reach: 0.2, room: 0.12, far: 0.4, dark: 0.6 });
}

/** A roll of paper on its holder, on the wall at z = 0. */
function paperRoll(d, lib) {
  const o = new Item('paper-roll');
  const n = seg(d, 20, 9);
  o.add('matte', lathe([[0.02, -0.052], [0.052, -0.052], [0.054, -0.05], [0.054, 0.05], [0.052, 0.052], [0.02, 0.052]], n).at({ rz: Math.PI / 2 }).at({ y: 0, z: 0.075 }), HUE.white);
  o.add('matte', grid(1, seg(d, 5, 2), (u, v) => [lerp(-0.05, 0.05, u), lerp(-0.13, 0, v), 0.129 + 0.003 * Math.sin(v * 5)]), HUE.white);
  o.add('metal', [tube([[-0.07, 0, 0.002], [-0.07, 0, 0.075], [0.056, 0, 0.075]], 0.0055, 7), lathe([[0.022, 0], [0.022, 0.005], [0.008, 0.008]], n).at({ rx: Math.PI / 2 }).at({ x: -0.07 })], HUE.chrome);
  return o.finish(d, lib, { reach: 0.05, ground: false, floor: false });
}

/** Two towels folded over a rail, on the wall at z = 0. */
const towels = (m, c) => (d, lib) => {
  const o = new Item('towels');
  o.add('metal', [rod([-0.33, 0, 0.075], [0.33, 0, 0.075], 0.008, seg(d, 10, 6)), ...[-0.31, 0.31].map((x) => rod([x, 0, 0], [x, 0, 0.075], 0.007, seg(d, 8, 5))), ...[-0.31, 0.31].map((x) => lathe([[0.024, 0], [0.024, 0.005], [0.01, 0.009]], seg(d, 16, 8)).at({ rx: Math.PI / 2 }).at({ x }))], m);
  for (const [x, w, f, b] of [[-0.14, 0.27, 0.52, 0.42], [0.17, 0.2, 0.36, 0.3]]) {
    const path = [[0.108, -f], [0.106, -f * 0.5], [0.098, -0.02], [0.075, 0.014], [0.053, -0.02], [0.046, -b * 0.5], [0.045, -b]];
    o.add('pile', drape(path.reverse(), w, { nz: seg(d, 8, 3), n: seg(d, 4, 1), amp: 0.004, seed: 3 + x }).map((s) => s.at({ ry: -Math.PI / 2 }).at({ x })), c);
  }
  return o.finish(d, lib, { reach: 0.08, ground: false, floor: false });
};

/** The walls inside: panels of `mat` from y0 to y1, `w` by `h` each, a hair apart, off the plaster by `t`. */
function lined(o, d, mat, tint, { w, h, y0, y1, over = null, t = 0.012, ease = 0.0015, own = () => 1 }) {
  const rnd = rng(77);
  const side = (len, at, from = 0, low = y0) => {
    const nx = Math.max(1, Math.round((len - from) / w));
    const ny = Math.max(1, Math.round((y1 - low) / h));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const [a, b] = [lerp(from, len, i / nx), lerp(from, len, (i + 1) / nx)];
      const [c, e] = [lerp(low, y1, j / ny), lerp(low, y1, (j + 1) / ny)];
      const q = slab(a + 0.0008, b - 0.0008, c + 0.0008, e - 0.0008, 0, t, d ? ease : 0).shiftUv(rnd() * 2, rnd() * 2);
      o.add(mat, q.at(at), typeof tint === 'number' ? tint * own(rnd()) : dim(tint, own(rnd())));
    }
  };
  const q = Math.PI / 2;
  const { x0, x1, z0, z1, d0, d1 } = B;
  side(z1 - z0, { x: x0, z: z1, ry: q });
  side(z1 - z0, { x: x1, z: z0, ry: -q });
  side(x1 - x0, { x: x1, z: z1, ry: Math.PI });
  side(d0 - 0.09 - x0, { x: x0, z: z0 });
  side(x1 - x0, { x: x0, z: z0 }, d1 + 0.09 - x0);
  if (over) side(d1 + 0.09 - x0, { x: x0, z: z0 }, d0 - 0.09 - x0, over);
}

/** The floor in one piece of `mat` (its tiles or slabs in the UVs). */
const floorOf = (o, mat, tint, paint = null, cells = 1) => {
  const { x0, x1, z0, z1 } = B;
  const s = grid(cells, cells, (u, v) => [lerp(x0 + 0.012, x1 - 0.012, u), 0.02, lerp(z1 - 0.012, z0 + 0.012, v)], { uv: (u, v) => [lerp(x0, x1, u), lerp(z0, z1, v)] });
  o.add(mat, paint ? s.paint(paint) : s, tint);
};

function bathOld(d, lib) {
  const o = new Item('bath-old');
  const { x0, x1, z0, z1, d0, d1 } = B;
  const n = seg(d, 30, 12);
  // yellowed tiles to the shoulder, a cracked few, grime in the corners and along the floor
  const TILE = linear('#cfc6a6');
  const grime = (x, y, z) => {
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    return clamp(0.55 * smooth(0.35, 0.0, y) + 0.35 * smooth(0.4, 0.02, y > 0.03 ? Math.max(edge, 0.12) : edge) + 0.35 * noise(x * 3, y * 3, z * 3), 0, 0.85);
  };
  const dirty = ([x, y, z]) => mixed(TILE, linear('#6e5a34'), grime(x, y, z));
  const wallOf = (len, at, from = 0) => {
    const s = grid(Math.max(2, Math.round((len - from) / seg(d, 0.22, 0.5))), seg(d, 8, 4), (u, v) => [lerp(from, len, u), lerp(0.02, 1.55, v), 0.011], { uv: (u, v) => [lerp(from, len, u), lerp(0.02, 1.55, v)] });
    o.add('tile', s.at(at).paint(dirty));
    o.add('paint', slab(from, len, 1.55, 1.575, 0, 0.018, 0.005).at(at), linear('#a99a6c'));
  };
  const q = Math.PI / 2;
  wallOf(z1 - z0, { x: x0, z: z1, ry: q });
  wallOf(z1 - z0, { x: x1, z: z0, ry: -q });
  wallOf(x1 - x0, { x: x1, z: z1, ry: Math.PI });
  wallOf(d0 - 0.09 - x0, { x: x0, z: z0 });
  wallOf(x1 - x0, { x: x0, z: z0 }, d1 + 0.09 - x0);
  floorOf(o, 'tile', 1, ([x, , z]) => mixed((Math.floor(x * 10 + 100) + Math.floor(z * 10 + 100)) % 2 && d ? linear('#8d8a78') : linear('#b9b198'), linear('#54431f'), clamp(grime(x, 0, z) * 0.8)), seg(d, 43, 8));
  o.place('toilet', { x: x1 - 0.011, z: -0.2, y: 0.019, ry: -q }, linear('#e2d3a8'));
  o.place('paper-roll', { x: x1 - 0.011, y: 0.72, z: 0.32, ry: -q });
  // the tub: cast iron, a rounded rim, a rust stain under the tap, its panel boxed in
  const [tx, tz] = [x0 + 0.012 + 0.805, z1 - 0.011 - 0.355];
  const TUB = linear('#ddd0a6');
  const rust = ([x, y, z]) => mixed([1, 1, 1], linear('#8a4a18'), clamp(0.85 * Math.exp(-(((x + 0.62) / 0.06) ** 2) - ((z / 0.05) ** 2)) + 0.45 * Math.exp(-(((y - 0.2) / 0.02) ** 2)) + 0.18 * noise(x * 6, y * 6, z * 6)));
  o.add('paint', loft(rectPlan(1.61, 0.71, 0.05, seg(d, 4, 2), seg(d, 5, 2)), [[0.03, 0.02], [0.03, 0.5], [0.004, 0.505], [0, 0.52], [0, 0.545], [0.008, 0.557], [0.03, 0.56]], { rings: 0 }).at({ x: tx, z: tz }), TUB);
  o.add('paint', loft(rectPlan(1.61, 0.71, 0.14, seg(d, 6, 3), seg(d, 5, 2)), [[0.0, 0.5595], [0.055, 0.5605], [0.072, 0.552], [0.082, 0.52], [0.11, 0.25], [0.14, 0.19], [0.19, 0.17]], { rings: 2, crease: 70 }).paint(rust).at({ x: tx, z: tz }), TUB);
  const CH = dim(HUE.chrome, 0.8);
  o.add('metal', lathe([[0.03, 0.1712], [0.028, 0.1732], [0, 0.1725]], 14).at({ x: tx - 0.56, z: tz }), CH);
  for (const s of [-1, 1]) o.add('metal', [lathe([[0.022, 0], [0.022, 0.005], [0.012, 0.01], [0.012, 0.045], [0.018, 0.05], [0, 0.056]], seg(d, 12, 6)).at({ rz: -q }), ...[0, q].map((r) => box(0.008, 0.052, 0.009, 0.003).at({ x: 0.05, rx: r }))].map((e) => e.at({ x: x0 + 0.011, y: 0.76, z: tz + s * 0.1 })), CH);
  o.add('metal', [tube([[x0 + 0.011, 0.72, tz], [x0 + 0.12, 0.72, tz], [x0 + 0.15, 0.7, tz], [x0 + 0.152, 0.68, tz]], 0.014, seg(d, 10, 6)), rod([x0 + 0.03, 0.8, tz], [x0 + 0.03, 1.98, tz], 0.009, seg(d, 8, 5)), tube(curve([[x0 + 0.03, 1.98, tz], [x0 + 0.06, 2.05, tz], [x0 + 0.16, 2.04, tz], [x0 + 0.2, 1.98, tz]], seg(d, 4, 2)), 0.009, seg(d, 8, 5)), lathe([[0.045, 0], [0.047, 0.006], [0.02, 0.03], [0.01, 0.04]], n).at({ rz: 0.35 }).at({ x: x0 + 0.212, y: 1.94, z: tz })], CH);
  // the curtain, bunched at one end of a sagging rail, mildew climbing it
  const cz = z1 - 0.74;
  o.add('metal', tube(steps(seg(d, 9, 3), (t) => [lerp(x0 + 0.011, x0 + 1.64, t), 1.96 - Math.sin(t * Math.PI) * 0.03, cz]), 0.011, seg(d, 10, 6)), CH);
  o.add('metal', [rod([x0 + 1.64, 1.96, cz], [x0 + 1.64, 1.96, z1 - 0.002], 0.011, seg(d, 10, 6))], CH);
  const cur = curtain(0.62, 0.42, 1.93, { folds: 6, depth: 0.035, seg: seg(d, 7, 4), rows: seg(d, 9, 4), seed: 6 });
  cur.paint(([x, y, z]) => mixed(mixed(linear('#c7c2a6'), linear('#b4ad86'), 0.5 + 0.5 * noise(x * 9, y * 3)), linear('#3c4326'), clamp(smooth(0.95, 0.4, y) * (0.55 + 0.9 * noise(x * 16, y * 16, z * 16)))));
  o.add('shade', cur.at({ x: x0 + 0.36, z: cz }));
  for (let i = 0; i < 8; i++) o.add('metal', ring(0.018, 0.0015, seg(d, 12, 7), 4).at({ rz: q }).at({ x: x0 + 0.08 + i * 0.075, y: 1.945, z: cz }), CH);
  // the pedestal sink, a crack in its glaze, a sliver of soap
  const sz = -0.9;
  o.add('paint', hull([[0.02, 0.1, 0.06, 0.26, 3], [0.06, 0.09, 0.07, 0.25, 3], [0.4, 0.07, 0.08, 0.22, 3], [0.7, 0.085, 0.06, 0.26, 3], [0.76, 0.12, 0.03, 0.32, 3]], seg(d, 20, 10)).at({ x: x0 + 0.011, z: sz, ry: q }), TUB);
  o.add('paint', hull([[0.72, 0.1, 0.03, 0.3, 3], [0.77, 0.2, 0.006, 0.42, 3.4], [0.83, 0.238, 0.002, 0.45, 4], [0.865, 0.242, 0.001, 0.455, 4], [0.877, 0.236, 0.004, 0.45, 4], [0.878, 0.2, 0.09, 0.42, 2.6], [0.86, 0.186, 0.1, 0.405, 2.4], [0.79, 0.13, 0.15, 0.34, 2.2], [0.77, 0.02, 0.24, 0.26, 2]], seg(d, 28, 12), { crease: 50 }).paint(([x, y, z]) => mixed([1, 1, 1], linear('#8a5a28'), clamp(0.7 * Math.exp(-((x / 0.03) ** 2) - ((y - 0.79) / 0.05) ** 2) * (z > 0.1 ? 1 : 0)))).at({ x: x0 + 0.011, z: sz, ry: q }), TUB);
  o.add('metal', lathe([[0.02, 0.7705], [0.018, 0.773], [0, 0.7725]], 12).at({ x: x0 + 0.26, z: sz }), CH);
  for (const s of [-1, 1]) {
    const at = { x: x0 + 0.055, y: 0.878, z: sz + s * 0.085, ry: q };
    o.add('metal', [lathe([[0.017, 0], [0.017, 0.005], [0.01, 0.01], [0.01, 0.055], [0.014, 0.062], [0, 0.07]], seg(d, 12, 6)), tube([[0, 0.038, 0], [0, 0.045, 0.05], [0, 0.034, 0.072]], 0.0075, seg(d, 8, 5)), ...[0, q].map((r) => box(0.042, 0.008, 0.008, 0.003).at({ y: 0.072, ry: r + 0.3 }))].map((e) => e.at(at)), CH);
  }
  o.add('matte', loft(rectPlan(0.06, 0.036, 0.014, 3, 1), [[0.002, 0], [0, 0.004], [0.003, 0.011]], { rings: 1, crown: (t) => 0.003 * t }).at({ x: x0 + 0.42, y: 0.878, z: sz + 0.15, ry: 0.5 }), linear('#c9d6a8'));
  // the mirror: its silver gone in spots at the edges
  const mirror = grid(seg(d, 22, 8), seg(d, 28, 10), (u, v) => [lerp(-0.2, 0.2, u), lerp(1.18, 1.72, v), 0.006]);
  mirror.paint(([x, y]) => {
    const e = Math.min(0.2 - Math.abs(x), y - 1.18, 1.72 - y);
    const k = clamp(smooth(0.07, 0.0, e) * (0.6 + 1.2 * noise(x * 34, y * 34)) + 0.8 * smooth(0.45, 0.75, noise(x * 22 + 5, y * 22)));
    return mixed(linear('#b9bcae'), linear('#2b2415'), k);
  });
  o.add('mirror', mirror.at({ x: x0 + 0.011, z: sz, ry: q }));
  o.add('metal', [[-0.2, -0.193, 1.18, 1.72], [0.193, 0.2, 1.18, 1.72], [-0.2, 0.2, 1.173, 1.18], [-0.2, 0.2, 1.72, 1.727]].map(([a, b, c, e]) => slab(a, b, c, e, 0, 0.011, 0.001).at({ x: x0 + 0.011, z: sz, ry: q })), CH);
  // a bare bulb in a porcelain holder over it, its flex tacked to the wall
  o.add('paint', lathe([[0.045, 0], [0.045, 0.012], [0.028, 0.02], [0.026, 0.05], [0.018, 0.056]], seg(d, 20, 9)).at({ rz: -q }).at({ x: x0 + 0.004, y: 1.9, z: sz }), PORCELAIN);
  o.add('matte', lathe([[0.013, 0], [0.014, 0.014], [0.028, 0.045], [0.03, 0.06], [0.022, 0.082], [0, 0.092]], seg(d, 16, 8), { crease: 80 }).at({ rz: -q }).at({ x: x0 + 0.058, y: 1.9, z: sz }), linear('#ffe3ae'), 0.85);
  o.add('paint', tube([[x0 + 0.005, 1.94, sz], [x0 + 0.005, 2.6, sz + 0.01], [x0 + 0.005, H - 0.01, sz]], 0.004, 5), HUE.bone);
  // a thin towel on a nail, a mat gone grey
  o.place('towels-old', { x: x0 + 0.011, y: 1.22, z: 0.35, ry: q });
  o.add('pile', cloth(-0.3, 0.3, -0.2, 0.2, seg(d, 16, 6), seg(d, 12, 4), (x, z) => [x, 0.027 + 0.004 * noise(x * 14, z * 14) + 0.012 * Math.exp(-(((x - z - 0.1) / 0.04) ** 2)), z], { thick: 0.005 }).map((s) => s.at({ x: x0 + 0.95, z: z1 - 1.05, ry: 0.12 })), linear('#9a9378'));
  o.add('paint', hull([[0.02, 0.09, -0.09, 0.09, 2], [0.24, 0.115, -0.115, 0.115, 2], [0.245, 0.111, -0.111, 0.111, 2], [0.03, 0.086, -0.086, 0.086, 2], [0.029, 0.001, -0.001, 0.001, 2]], seg(d, 20, 9)).at({ x: x0 + 0.62, z: sz - 0.05 }), linear('#8f8a74'));
  return o.finish(d, lib, { reach: 0.3, room: -0.012, y: 0.0215 });
}

/** Marble to the ceiling, glass, a floating vanity; and with gold and copper, the spa. */
const bathNew = (spa) => (d, lib) => {
  const o = new Item(spa ? 'bath-spa' : 'bath-marble');
  const { x0, x1, z0, z1 } = B;
  const q = Math.PI / 2;
  const n = seg(d, 30, 13);
  const m = spa ? HUE.gold : HUE.chrome;
  const f = 0.013;
  lined(o, d, 'marble', 1, { w: 1.1, h: 0.94, y0: 0.02, y1: H - 0.02, over: 2.31, own: (r) => 0.93 + r * 0.07 });
  // the floor: slabs in the first, black and white in the second
  const s = 0.6;
  const rnd = rng(4);
  for (let i = 0; i < Math.ceil((x1 - x0) / s); i++) for (let j = 0; j < Math.ceil((z1 - z0) / s); j++) {
    const [a, b] = [x0 + 0.012 + i * s, Math.min(x1 - 0.012, x0 + 0.012 + (i + 1) * s)];
    const [c, e] = [z0 + 0.012 + j * s, Math.min(z1 - 0.012, z0 + 0.012 + (j + 1) * s)];
    if (b - a < 0.02 || e - c < 0.02) continue;
    const dark = spa && (i + j) % 2;
    o.add(dark ? 'nero' : 'marble', slab(a + 0.0008, b - 0.0008, 0.0085, 0.02, c + 0.0008, e - 0.0008, d ? 0.0012 : 0).shiftUv(rnd() * 2, rnd() * 2), dark ? 1 : 0.9 + rnd() * 0.08);
  }
  o.place('toilet', { x: x1 - f, z: -0.2, y: 0.02, ry: -q });
  o.place(spa ? 'paper-roll' : 'paper-roll', { x: x1 - f, y: 0.72, z: 0.34, ry: -q });
  // the shower: a low tray, two sheets of glass, a rain head, a hand shower on its rail, a niche
  const sx = [x0 + f, x0 + 0.9];
  const sz = [z1 - 1.1, z1 - f];
  o.add('tile', slab(sx[0], sx[1], 0.02, 0.05, sz[0], sz[1], 0.004), spa ? linear('#3c3a38') : linear('#c9c6c0'));
  o.add('metal', [slab(sx[0] + 0.28, sx[1] - 0.28, 0.0502, 0.0525, z1 - 0.13, z1 - 0.07, 0.0008)], m);
  const pane = (a, b, c, e) => {
    o.add('glass', slab(a, b, 0.052, 2.1, c, e, 0.001), linear('#e2f0ea'));
    o.add('metal', slab(a - 0.004, b + 0.004, 0.05, 0.066, c - 0.004, e + 0.004, 0.001), m);
  };
  pane(x0 + 0.905, x0 + 0.915, z1 - 1.115, z1 - 0.72);
  pane(x0 + 0.02, x0 + 0.9, z1 - 1.115, z1 - 1.105);
  o.add('metal', [rod([x0 + 0.91, 2.1, z1 - 1.11], [x0 + 0.91, 2.1, z1 - f], 0.009, seg(d, 8, 5)), rod([x0 + f, 2.1, z1 - 1.11], [x0 + 0.91, 2.1, z1 - 1.11], 0.009, seg(d, 8, 5))], m);
  const [cx, cz, R] = [x0 + 0.45, z1 - 0.55, spa ? 0.2 : 0.14];
  o.add('metal', [lathe([[R - 0.004, 2.284], [R, 2.287], [R, 2.294], [R * 0.5, 2.3], [0.02, 2.304], [0.014, 2.33]], n).at({ x: cx, z: cz }), disc(R - 0.004, 0, n).flip().at({ x: cx, y: 2.284, z: cz }), rod([cx, 2.32, cz], [cx, H - 0.022, cz], 0.011, seg(d, 10, 6)), lathe([[0.035, H - 0.032], [0.035, H - 0.021]], n).at({ x: cx, z: cz })], m);
  if (d) for (let i = 0; i < 60; i++) {
    const [a, r] = [i * 2.39996, Math.sqrt((i + 0.5) / 60) * (R - 0.02)];
    o.add('matte', disc(0.003, 0, 5).flip().at({ x: cx + Math.sin(a) * r, y: 2.2828, z: cz + Math.cos(a) * r }), HUE.ink);
  }
  const wz = z1 - 0.55;
  o.add('metal', [rod([x0 + 0.06, 1.0, wz], [x0 + 0.06, 1.75, wz], 0.009, seg(d, 8, 5)), rod([x0 + f, 1.02, wz], [x0 + 0.06, 1.02, wz], 0.007, 6), rod([x0 + f, 1.73, wz], [x0 + 0.06, 1.73, wz], 0.007, 6), tube([[x0 + 0.06, 1.55, wz], [x0 + 0.1, 1.58, wz], [x0 + 0.14, 1.66, wz]], 0.011, seg(d, 8, 5)), lathe([[0.046, 0], [0.048, 0.008], [0.02, 0.022], [0.01, 0.028]], n).at({ rz: 0.9 }).at({ x: x0 + 0.165, y: 1.67, z: wz })], m);
  o.add('metal', tube(curve([[x0 + 0.1, 1.54, wz], [x0 + 0.13, 1.2, wz + 0.05], [x0 + 0.1, 0.86, wz + 0.03], [x0 + 0.03, 0.98, wz]], seg(d, 7, 3)), 0.0055, 6), m);
  o.add('metal', [loft(rectPlan(0.3, 0.07, 0.012, 3, 1), [[0.002, 0], [0, 0.002], [0, 0.03], [0.003, 0.034]], { rings: 1 }).at({ rz: -q }).at({ x: x0 + f, y: 1.18, z: wz, rx: q }), ...[-0.1, 0.1].map((e) => dial(0.024, 0.03, seg(d, 18, 9)).map((g) => g.at({ ry: q }).at({ x: x0 + f + 0.03, y: 1.18, z: wz + e }))).flat()], m);
  o.add('nero', slab(x0 + 0.32, x0 + 0.72, 1.1, 1.115, z1 - 0.11, z1 - f, 0.002));
  for (const [bx, c, h] of [[0.4, '#3a4a3c', 0.17], [0.48, '#e8e2d2', 0.15], [0.56, '#a8603a', 0.12]]) o.add('paint', lathe([[0.026, 0], [0.028, 0.004], [0.028, h - 0.03], [0.014, h - 0.018], [0.012, h], [0, h]], seg(d, 16, 8)).at({ x: x0 + bx, y: 1.115, z: z1 - 0.06 }), linear(c));
  // the vanity floating on the west wall: walnut drawers, a marble top, bowls on it, tall taps
  const [v0, v1] = [spa ? -1.8 : -1.4, -0.5];
  const fx = x0 + 0.52;
  o.add('walnut', slab(x0 + f, fx - 0.02, 0.5, 0.819, v0, v1, 0.001).crossGrain(), 0.75);
  const w = (v1 - v0) / 2;
  for (let i = 0; i < 2; i++) for (const [y0, y1] of [[0.503, 0.655], [0.659, 0.8]]) {
    o.add('walnut', slab(-w / 2 + 0.002, w / 2 - 0.002, y0, y1, 0, 0.02, 0.0015).shiftUv(i * 0.7, y0).at({ ry: q, x: fx - 0.02, z: v0 + (i + 0.5) * w }));
    o.add('metal', slab(-0.07, 0.07, y1 - 0.012, y1 + 0.001, 0.0195, 0.03, 0.002).at({ ry: q, x: fx - 0.02, z: v0 + (i + 0.5) * w }), m);
  }
  o.add('marble', slab(x0 + f, x0 + 0.55, 0.82, 0.86, v0 - 0.02, v1 + 0.02, 0.004).crossGrain());
  for (const z of spa ? [-1.6, -0.9] : [-0.95]) {
    o.add(spa ? 'nero' : 'paint', lathe([[0.09, 0.8602], [0.13, 0.865], [0.182, 0.92], [0.192, 0.95], [0.19, 0.955], [0.184, 0.953], [0.172, 0.92], [0.12, 0.88], [0.03, 0.874], [0, 0.873]], seg(d, 36, 14), { crease: 50 }).at({ x: x0 + 0.31, z }), spa ? 1 : PORCELAIN);
    o.add('metal', lathe([[0.022, 0.8735], [0.02, 0.877], [0, 0.876]], seg(d, 16, 8)).at({ x: x0 + 0.31, z }), m);
    tap(o, d, m, { x: x0 + 0.075, y: 0.86, z, h: 0.25, reach: 0.15, r: 0.0095, ry: q });
  }
  // the mirror over it, light spilling from behind it on every side
  const [mm, mw] = [(v0 + v1) / 2, (v1 - v0) / 2];
  o.add('matte', slab(-mw + 0.03, mw - 0.03, 1.08, 2.07, 0, 0.016, 0).at({ ry: q, x: x0 + f - 0.002, z: mm }), HUE.lamp, 0.5);
  o.add('mirror', slab(-mw, mw, 1.05, 2.1, 0.022, 0.03, 0.002).at({ ry: q, x: x0 + f, z: mm }), linear('#eceeef'));
  o.add('matte', [slab(-mw, mw, 2.1005, 2.106, 0.012, 0.026, 0), slab(-mw, mw, 1.044, 1.0495, 0.012, 0.026, 0), slab(-mw - 0.006, -mw - 0.0005, 1.044, 2.106, 0.012, 0.026, 0), slab(mw + 0.0005, mw + 0.006, 1.044, 2.106, 0.012, 0.026, 0)].map((e) => e.at({ ry: q, x: x0 + f, z: mm })), HUE.lamp, 0.75);
  // on the top: soap, a cup of brushes, a plant; towels by the shower
  o.add('paint', lathe([[0.03, 0.8602], [0.032, 0.864], [0.032, 0.96], [0.012, 0.975], [0.012, 0.99], [0, 0.99]], seg(d, 18, 9)).at({ x: x0 + 0.15, z: v1 - 0.09 }), linear('#2f2b28'));
  o.add('metal', [tube([[0, 0.99, 0], [0, 1.012, 0], [0.035, 1.012, 0]], 0.004, 6)].map((e) => e.at({ x: x0 + 0.15, z: v1 - 0.09 })), m);
  o.place('succulent', { x: x0 + 0.16, y: 0.86, z: spa ? -1.25 : -1.27, s: 0.8 });
  o.place('candle', { x: x0 + 0.42, y: 0.86, z: spa ? -1.25 : -1.27, s: 0.7 });
  o.place(spa ? 'towels-gold' : 'towels-chrome', { x: x0 + f, y: 1.25, z: 0.45, ry: q });
  // a mat of thick white pile
  o.add('pile', cloth(-0.38, 0.38, -0.25, 0.25, seg(d, 16, 6), seg(d, 12, 4), (x, z) => [x, 0.038 + 0.002 * noise(x * 14, z * 14), z], { thick: 0.009 }).map((e) => e.at({ x: x0 + 0.95, z: spa ? -0.9 : -0.95, ry: q })), HUE.white);
  if (!spa) {
    // a stool with a folded towel and a book
    o.add('walnut', [loft(roundPlan(0.17, seg(d, 28, 12)), [[0.004, 0.42], [0, 0.424], [0, 0.45], [0.005, 0.455]], { rings: 1, bottom: true }), ...[0, 1, 2].map((i) => rod([Math.sin(i * 2.09) * 0.15, 0.02, Math.cos(i * 2.09) * 0.15], [Math.sin(i * 2.09) * 0.1, 0.422, Math.cos(i * 2.09) * 0.1], 0.013, seg(d, 10, 6)))].map((e) => e.at({ x: 1.3, z: 1.55 })));
    for (let i = 0; i < 3; i++) o.add('pile', box(0.24, 0.05, 0.17, 0.02).at({ x: 1.3, y: 0.482 + i * 0.05, z: 1.55, ry: 0.2 + i * 0.03 }), i === 1 ? HUE.sage : HUE.white);
    o.place('plant-fig', { x: 1.75, y: 0.02, z: 1.8, s: 0.62 });
  } else {
    // the copper tub, tin-lined and full, a gold spout standing by it, a tray across
    const at = { x: 0.35, z: 0.95 };
    const wall = [[0.42, 0.02], [0.5, 0.024], [0.535, 0.05], [0.58, 0.2], [0.612, 0.36], [0.628, 0.52], [0.64, 0.575], [0.652, 0.59], [0.655, 0.6], [0.645, 0.608], [0.628, 0.602], [0.612, 0.575], [0.6, 0.5]];
    const big = seg(d, 56, 22);
    const tub = lathe(wall, big, { crease: 60 });
    o.add('metal', (d ? tub.map(([x, y, z]) => { const r = Math.hypot(x, z); const k = y < 0.56 ? noise(x * 22, y * 22, z * 22) * 0.0028 : 0; return [x * (1 + k / r), y, z * (1 + k / r)]; }) : tub).paint(([x, y, z]) => 0.82 + 0.18 * noise(x * 7, y * 7, z * 7) - 0.12 * Math.max(0, noise(x * 40, y * 40, z * 40))).at(at), HUE.copper);
    o.add('water', disc(0.605, 0.505, big).at(at), linear('#4f8f92'));
    o.add('metal', disc(0.6, 0.44, big).at(at), dim(HUE.copper, 0.7));
    o.add('metal', [tube([[1.06, 0.02, 0.95], [1.06, 0.8, 0.95], ...steps(seg(d, 7, 4), (t) => [1.0 + Math.cos(t * q) * 0.06, 0.8 + Math.sin(t * q) * 0.06, 0.95]), [0.86, 0.86, 0.95], [0.835, 0.845, 0.95], [0.83, 0.82, 0.95]], 0.0145, seg(d, 12, 6)), lathe([[0.05, 0.02], [0.05, 0.028], [0.02, 0.034]], n).at({ x: 1.06, z: 0.95 }), ...[-1, 1].map((e) => rod([1.06, 0.62, 0.95], [1.06, 0.62, 0.95 + e * 0.07], 0.008, 8)), ...[-1, 1].map((e) => lathe([[0.02, 0], [0.022, 0.006], [0.02, 0.03], [0, 0.034]], seg(d, 16, 8)).at({ rx: e * q }).at({ x: 1.06, y: 0.62, z: 0.95 + e * 0.06 }))], HUE.gold);
    o.add('walnut', slab(0.13, 0.31, 0.611, 0.629, 0.24, 1.66, 0.004));
    o.place('candle', { x: 0.22, y: 0.629, z: 0.72, s: 0.8 });
    o.place('glass-wine', { x: 0.22, y: 0.629, z: 1.2 });
    o.place('book-stack', { x: 0.22, y: 0.629, z: 0.95, ry: q, s: 0.62 });
    // towels rolled in a basket of teak
    o.add('oak', [slab(1.5, 1.96, 0.05, 0.07, 1.72, 2.04, 0.003), slab(1.5, 1.96, 0.36, 0.38, 1.72, 2.04, 0.003), ...[[1.51, 1.73], [1.95, 1.73], [1.51, 2.03], [1.95, 2.03]].map(([a, b]) => slab(a - 0.012, a + 0.012, 0.02, 0.62, b - 0.012, b + 0.012, 0.003))]);
    const roll = (x, y) => {
      const t = [];
      const k = seg(d, 26, 12);
      for (let i = 0; i <= k; i++) t.push(i / k);
      const g = grid(k, 1, (u, v) => { const a = u * TAU * 2.4; const r = 0.018 + 0.045 * u; return [x + Math.sin(a) * r, y + Math.cos(a) * r, lerp(2.02, 1.74, v)]; });
      const cap = grid(k, 1, (u, v) => { const a = u * TAU * 2.4; const r = lerp(0.018 + 0.045 * u, Math.max(0.001, 0.018 + 0.045 * u - 0.0187), v); return [x + Math.sin(a) * r, y + Math.cos(a) * r, 1.74]; }).paint(([, , ]) => 0.85);
      g.crease = 80;
      return [g, cap];
    };
    for (const y of [0.133, 0.443]) for (let i = 0; i < 3; i++) o.add('pile', roll(1.6 + i * 0.13, y), HUE.white);
    // the lit ceiling: panes of glowing glass in a gold grid
    const [gx, gz] = [x1 - 0.3, z1 - 0.3];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.add('matte', disc(1, 0, 4).at({ ry: Math.PI / 4 }).map(([a, b, c]) => [a * 1.4142 * (gx / 3 - 0.012), b, c * 1.4142 * (gz / 3 - 0.012)]).flip().at({ x: ((i - 1) * gx * 2) / 3, y: H - 0.03, z: ((j - 1) * gz * 2) / 3 }), HUE.day, 0.42);
    for (let i = 0; i < 4; i++) o.add('satin', [slab(-gx + (i * gx * 2) / 3 - 0.014, -gx + (i * gx * 2) / 3 + 0.014, H - 0.045, H - 0.02, -gz - 0.014, gz + 0.014, 0.002), slab(-gx - 0.014, gx + 0.014, H - 0.0445, H - 0.02, -gz + (i * gz * 2) / 3 - 0.014, -gz + (i * gz * 2) / 3 + 0.014, 0.002)], HUE.gold);
  }
  return o.finish(d, lib, { reach: 0.35, room: -0.014, y: 0.0215 });
};

export const WET = {
  'bread-board': breadBoard,
  jars,
  knives,
  kettle,
  'stool-counter': stoolCounter,
  toilet,
  'paper-roll': paperRoll,
  'towels-old': towels(dim(HUE.chrome, 0.8), linear('#a89a7a')),
  'towels-chrome': towels(HUE.chrome, HUE.white),
  'towels-gold': towels(HUE.gold, HUE.white),
  'kitchen-old': kitchenOld,
  'kitchen-modern': kitchenModern(false),
  'kitchen-walnut': kitchenModern(true),
  'kitchen-chef': kitchenChef,
  'lamp-caps': lampCaps,
  'kitchen-island': kitchenIsland,
  'kitchen-espresso': espresso,
  'bath-old': bathOld,
  'bath-marble': bathNew(false),
  'bath-spa': bathNew(true),
};
