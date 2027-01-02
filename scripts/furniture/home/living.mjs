// What stands round the living room: televisions, rugs, pictures, plants, lamps, bookcases, desks.

import { palm } from '../green.mjs';
import { HUE, Item, Soup, TAU, ball, card, circle, clamp, curve, dial, dim, front, grid, knob, lathe, leg, lerp, linear, loft, mixed, noise, rectPlan, ring, rng, rod, roundPlan, roundRect, slab, smooth, steps, sweep, tube, turned, vec } from './kit.mjs';
import { print } from './prints.mjs';
import { books } from './props.mjs';
import { shadeOn } from './seating.mjs';

const { add, mul, sub, unit, cross } = vec;
const seg = (d, hi, lo) => (d ? hi : lo);

// --- televisions --------------------------------------------------------------------------------------

/** The panel: a thin black slab with a bright metal edge, its picture drawn by the game just before it. */
function panel(o, w, h, y, z0 = -0.075) {
  o.add('paint', slab(-w / 2, w / 2, y, y + h, z0, -0.027, 0.003), HUE.black);
  o.add('satin', slab(-w / 2 - 0.004, w / 2 + 0.004, y - 0.004, y + h + 0.004, z0 + 0.012, -0.034, 0.003), HUE.gun);
  // the bracket that holds it out from the wall
  const m = y + h / 2;
  o.add('satin', [slab(-0.22, 0.22, m - 0.14, m + 0.14, -0.282, -0.268, 0), ...[-0.14, 0.14].map((x) => slab(x - 0.02, x + 0.02, m - 0.12, m + 0.12, -0.268, z0 + 0.012, 0))], HUE.iron);
}

/** The low console: walnut, 2.4 m, doors of slats either side of an open bay with the boxes in it. */
function console_(o, d, { wood = 'walnut' } = {}) {
  const [W, z0, z1, y0, y1] = [1.2, -0.48, -0.03, 0.12, 0.43];
  o.add(wood, [slab(-W, W, y1, 0.45, -0.5, 0, 0.003), slab(-W + 0.01, W - 0.01, y0, y0 + 0.022, z0, z1, 0.002), slab(-W + 0.01, -W + 0.032, y0, y1, z0, z1, 0.002), slab(W - 0.032, W - 0.01, y0, y1, z0, z1, 0.002), slab(-0.4, -0.38, y0, y1, z0, z1 - 0.01, 0.002), slab(0.38, 0.4, y0, y1, z0, z1 - 0.01, 0.002), slab(-0.38, 0.38, 0.27, 0.285, z0 + 0.02, z1 - 0.03, 0.002)]);
  o.add(wood, slab(-W + 0.02, W - 0.02, y0, y1, z0, z0 + 0.01, 0), 0.5);
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-W + 0.034, -0.402] : [0.402, W - 0.034];
    const n = seg(d, 26, 12);
    const w = (b - a) / n;
    o.add('matte', slab(a, b, y0 + 0.024, y1 - 0.002, z1 - 0.03, z1 - 0.02, 0), linear('#1a100a'));
    for (let i = 0; i < n; i++) o.add(wood, slab(a + i * w + w * 0.14, a + (i + 1) * w - w * 0.14, y0 + 0.024, y1 - 0.003, z1 - 0.02, z1, d ? 0.002 : 0).shiftUv(i * 0.31, i * 0.57), 0.86 + 0.14 * noise(i * 3.3, s));
    o.add('metal', slab((a + b) / 2 - 0.004, (a + b) / 2 + 0.004, 0.24, 0.32, z1, z1 + 0.014, 0.002), HUE.brass);
  }
  for (const x of [-1.05, 1.05]) for (const z of [-0.42, -0.09]) o.add('satin', leg(x, z, y0, { top: 0.034, foot: 0.02, dx: Math.sign(x) * 0.02, round: true, seg: seg(d, 12, 6) }), HUE.brass);
  // in the bay: a player and an amplifier, their lamps lit
  o.add('paint', [slab(-0.24, 0.2, 0.146, 0.2, -0.4, -0.08, 0.004), slab(-0.3, 0.28, 0.288, 0.36, -0.42, -0.07, 0.004)], HUE.ink);
  o.add('satin', slab(-0.3, 0.28, 0.292, 0.356, -0.071, -0.066, 0.002), HUE.gun);
  for (const [x, r] of [[-0.22, 0.02], [0.2, 0.013], [0.15, 0.013]]) o.add('metal', dial(r, 0.016, seg(d, 18, 8)).map((s) => s.at({ x, y: 0.324, z: -0.066 })), HUE.steel);
  o.add('matte', [slab(-0.12, 0.06, 0.312, 0.336, -0.0655, -0.065, 0)], linear('#9fe0ff'), 0.35);
  o.add('matte', slab(0.15, 0.156, 0.17, 0.176, -0.0795, -0.078, 0), HUE.lime, 0.6);
}

function tv55(d, lib) {
  const o = new Item('tv-55');
  console_(o, d);
  panel(o, 1.24, 0.72, 1.05);
  // its lead in a flat channel down to the console
  o.add('paint', slab(-0.02, 0.02, 0.45, 1.28, -0.28, -0.27, 0.003), HUE.white);
  o.place('book-stack', { x: -0.85, y: 0.45, z: -0.24, ry: 0.25 });
  o.place('succulent', { x: 0.9, y: 0.45, z: -0.24 });
  return o.finish(d, lib, { reach: 0.3 });
}

function bar_(o, d, w, y, z = -0.14) {
  o.add('felt', loft(rectPlan(w, 0.09, 0.04, seg(d, 5, 2), 4), [[0.008, 0], [0, 0.008], [0, 0.056], [0.008, 0.064]], { rings: 1, bottom: true }).at({ y, z }), HUE.char);
  o.add('matte', slab(-0.008, 0.008, y + 0.026, y + 0.03, z + 0.045, z + 0.0465, 0), HUE.white, 0.5);
}

function tv85(d, lib) {
  const o = new Item('tv-85');
  console_(o, d);
  panel(o, 1.9, 1.08, 1.05, -0.05);
  bar_(o, d, 1.3, 0.45);
  o.place('vase', { x: -0.98, y: 0.45, z: -0.24, s: 0.9 });
  o.place('bust', { x: 0.98, y: 0.45, z: -0.26, ry: -0.3, s: 0.6 });
  return o.finish(d, lib, { reach: 0.3 });
}

/** A loudspeaker on the floor: lacquer, rounded, its cones bare. */
function speaker(o, d, x, w, h, z0, z1, cones) {
  o.add('paint', loft(rectPlan(w, z1 - z0, 0.05, seg(d, 5, 2), 3), [[0.012, 0.03], [0, 0.045], [0, h - 0.02], [0.006, h - 0.006], [0.02, h]], { rings: 1, bottom: true }).at({ x, z: (z0 + z1) / 2 }), HUE.ink);
  o.add('satin', slab(x - w / 2 - 0.015, x + w / 2 + 0.015, 0.011, 0.03, z0 - 0.01, z1 + 0.02, 0.004), HUE.iron);
  for (const [y, r] of cones) {
    const n = seg(d, 30, 14);
    o.add('metal', lathe([[r * 1.12, 0], [r * 1.12, 0.006], [r * 1.02, 0.009], [r, 0.004]], n).at({ rx: Math.PI / 2 }).at({ x, y, z: z1 }), HUE.copper);
    o.add('matte', lathe([[r, 0.004], [r * 0.93, 0.01], [r * 0.85, 0.003], [r * 0.36, -0.03 * (r / 0.07)], [r * 0.3, -0.018 * (r / 0.07)], [0, -0.008]], n, { crease: 60 }).at({ rx: Math.PI / 2 }).at({ x, y, z: z1 }), HUE.char);
  }
}

function tvCinema(d, lib) {
  const o = new Item('tv-cinema');
  console_(o, d);
  panel(o, 4.4, 2.2, 0.7, -0.05);
  // a strip of light behind it, washing the wall
  o.add('matte', [slab(-2.17, 2.17, 2.9, 2.908, -0.02, -0.006, 0), slab(-2.208, -2.2, 0.75, 2.85, -0.02, -0.006, 0), slab(2.2, 2.208, 0.75, 2.85, -0.02, -0.006, 0)], linear('#8fb4ff'), 0.42);
  // the laser projector on the console, its lens looking up the wall; the seven speakers' front three
  o.add('paint', loft(rectPlan(0.62, 0.34, 0.06, seg(d, 6, 2), 3), [[0.01, 0.462], [0, 0.472], [0, 0.55], [0.01, 0.565], [0.03, 0.57]], { rings: 1, bottom: true }).at({ z: -0.24 }), HUE.white);
  o.add('paint', slab(-0.14, 0.14, 0.5705, 0.574, -0.36, -0.26, 0), HUE.black);
  o.add('matte', slab(-0.05, 0.05, 0.5742, 0.5746, -0.33, -0.29, 0), linear('#cfe0ff'), 0.6);
  o.add('felt', slab(-0.31, 0.31, 0.476, 0.53, -0.075, -0.068, 0.003), HUE.slate);
  for (const s of [-1, 1]) {
    speaker(o, d, s * 2.4, 0.3, 1.4, -0.4, -0.05, [[1.22, 0.026], [1.04, 0.075], [0.8, 0.075], [0.5, 0.1], [0.25, 0.1]]);
  }
  return o.finish(d, lib, { reach: 0.3 });
}

// --- rugs ------------------------------------------------------------------------------------------------

/** A rug w by l lying a pile's height off the floor, its edge bound; `half`: its picture is one quarter of it. */
function rug(name, w, l, mat, { h = 0.008, edge = HUE.char, half = false, fringe = null, seed = 3 }) {
  return (d, lib) => {
    const o = new Item(name);
    const [nx, nz] = d ? [40, 30] : [14, 10];
    const y0 = 0.0105;
    // (lying not quite flat: a ripple here and there no eye would name)
    const rise = (x, z) => h + 0.0014 * noise(x * 1.7 + seed, z * 1.7);
    const s = grid(nx, nz, (u, v) => { const [x, z] = [lerp(-w / 2, w / 2, u), lerp(l / 2, -l / 2, v)]; const e = Math.min(w / 2 - Math.abs(x), l / 2 - Math.abs(z)); return [x, y0 + rise(x, z) * Math.min(1, 0.35 + e / 0.04), z]; }, { uv: (u, v) => (half ? [Math.abs(2 * u - 1), Math.abs(2 * v - 1)] : [u, 1 - v]) });
    s.crease = 80;
    o.add(mat, s);
    const e = 0.004;
    o.add('pile', [slab(-w / 2 - e, w / 2 + e, y0 - 0.001, y0 + h * 0.5, -l / 2 - e, -l / 2 + 0.003, 0.001), slab(-w / 2 - e, w / 2 + e, y0 - 0.001, y0 + h * 0.5, l / 2 - 0.003, l / 2 + e, 0.001), slab(-w / 2 - e, -w / 2 + 0.003, y0 - 0.001, y0 + h * 0.5, -l / 2, l / 2, 0.001), slab(w / 2 - 0.003, w / 2 + e, y0 - 0.001, y0 + h * 0.5, -l / 2, l / 2, 0.001)], edge);
    if (fringe) {
      // the warp's own ends, knotted in tassels past either short side
      const rnd = rng(19);
      const n = seg(d, Math.round(l / 0.022), Math.round(l / 0.06));
      const f = new Soup();
      for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
        const z = lerp(-l / 2 + 0.01, l / 2 - 0.01, (i + 0.5) / n);
        const wd = (l / n) * 0.36;
        const [len, sk] = [0.07 + rnd() * 0.02, (rnd() - 0.5) * 0.03];
        const x = side * (w / 2);
        const [a, b, c, e2] = [[x, y0 + 0.003, z + wd * side * 0.6], [x + side * len, y0 + 0.0006, z + sk + wd * side], [x + side * len, y0 + 0.0006, z + sk - wd * side], [x, y0 + 0.003, z - wd * side * 0.6]];
        f.quad(a, b, c, e2, [0, 0], [len, 0], [len, wd], [0, wd]);
      }
      o.add('linen', f, fringe);
    }
    return o.finish(d, lib, { reach: 0.05, ground: false });
  };
}

// --- pictures --------------------------------------------------------------------------------------------

/**
 * A gilt frame round a picture `w` by `h`: a moulding `fw` wide and `dp` deep, a string of beads at
 * its sight edge, laurel running to the corners along its crest, a palmette on each corner.
 */
function carvedFrame(o, d, w, h, fw, dp) {
  const prof = curve([[0, 0.3, 0], [0.05, 0.42, 0], [0.12, 0.4, 0], [0.18, 0.28, 0], [0.34, 0.26, 0], [0.48, 0.5, 0], [0.56, 0.74, 0], [0.72, 0.88, 0], [0.88, 0.76, 0], [0.92, 0.6, 0], [1, 0.5, 0]], seg(d, 3, 1));
  const at = (t) => { const q = prof.findIndex((p) => p[0] >= t - 1e-9); const i = Math.max(0, (q < 0 ? prof.length - 1 : q) - 1); return lerp(prof[i][1], prof[i + 1][1], clamp((t - prof[i][0]) / (prof[i + 1][0] - prof[i][0]))); };
  const gold = dim(HUE.gold, 0.9);
  /** One leaf of the laurel, `l` long, lying along x with its tip at +x. */
  const leaf = (l, wide, high) => grid(2, 4, (u, v) => {
    const k = Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92) ** 0.8);
    const q = Math.abs(u * 2 - 1);
    return [(v - 0.5) * l, (0.5 - u) * wide * k, high * k ** 0.5 * (1 - q * q) * 1.35 - high * 0.25];
  }).sharp(70);
  for (const [len, turn, off] of [[w, 0, h / 2], [h, Math.PI / 2, w / 2], [w, Math.PI, h / 2], [h, -Math.PI / 2, w / 2]]) {
    const put = (s, tint = gold, mat = 'satin') => o.add(mat, s.at({ rz: -turn }), tint);
    const n = prof.length - 1;
    const mould = grid(1, n, (u, v) => { const [t, y] = prof[n - Math.round(v * n)]; const reach = len / 2 + t * fw; return [lerp(-reach, reach, u), off + t * fw, dp * y]; });
    mould.crease = 40;
    put(mould.flip());
    put(slab(-len / 2 - fw, len / 2 + fw, off + fw * 0.97, off + fw, 0, dp * 0.5, 0), linear('#5a3a18'), 'matte');
    if (!d) continue;
    const beads = Math.round((len + fw * 0.1) / 0.021);
    for (let i = 0; i <= beads; i++) put(ball(0.0085, 6, 3).at({ x: lerp(-0.5, 0.5, i / beads) * (len + fw * 0.17), y: off + fw * 0.085, z: dp * 0.41 }));
    // (the laurel sets out from a knot in the middle)
    const run = len / 2 + fw * 0.72 - 0.085;
    const steps2 = Math.round(run / 0.044);
    const foot = turn === Math.PI;
    for (const s of [-1, 1]) for (let i = foot ? 3 : 0; i < steps2; i++) for (const k of [-1, 1]) {
      const l = leaf(0.062, 0.03, 0.0075).at({ rz: k * 0.42 });
      put((s > 0 ? l : l.at({ rz: Math.PI })).at({ x: s * (0.045 + (i / steps2) * (run - 0.02)), y: off + fw * 0.72 + k * 0.0115 * s, z: dp * 0.87 }));
    }
    // (the foot has the picture's name there)
    if (!foot) put(ball(0.02, 12, 7, 0.6).at({ rx: Math.PI / 2 }).at({ y: off + fw * 0.72, z: dp * 0.89 }));
    // the corner at its right hand: a palmette fanned over the mitre
    const c = [len / 2 + fw * 0.62, off + fw * 0.62];
    for (let i = -3; i <= 3; i++) put(leaf(0.1 - Math.abs(i) * 0.012, 0.03, 0.013).at({ x: 0.045 }).at({ rz: -Math.PI * 0.75 + i * 0.42 }).at({ x: c[0] + 0.018, y: c[1] + 0.018, z: dp * 0.86 }));
    put(ball(0.017, 10, 6, 0.8).at({ rx: Math.PI / 2 }).at({ x: c[0] + 0.02, y: c[1] + 0.02, z: dp * 0.93 }));
  }
}

function artPrint(d, lib) {
  const o = new Item('art-print');
  const [w, h, y] = [1.0, 0.7, 1.55];
  const f = 0.022;
  const mould = (x0, x1, y0, y1) => slab(x0, x1, y0, y1, 0.002, 0.03, d ? 0.002 : 0);
  o.add('paint', [mould(-w / 2, w / 2, y - h / 2, y - h / 2 + f), mould(-w / 2, w / 2, y + h / 2 - f, y + h / 2), mould(-w / 2, -w / 2 + f, y - h / 2 + f, y + h / 2 - f), mould(w / 2 - f, w / 2, y - h / 2 + f, y + h / 2 - f)], HUE.ink);
  o.add('matte', slab(-w / 2 + f, w / 2 - f, y - h / 2 + f, y + h / 2 - f, 0.002, 0.018, 0), linear('#f4f0e6'));
  const m = 0.04;
  o.add('print', card(-w / 2 + f + m, w / 2 - f - m, y - h / 2 + f + m, y + h / 2 - f - m, 0.0194));
  // the mount's bevel round the picture
  for (const [x0, x1, y0, y1] of [[-w / 2 + f + m - 0.003, w / 2 - f - m + 0.003, y - h / 2 + f + m - 0.003, y - h / 2 + f + m], [-w / 2 + f + m - 0.003, w / 2 - f - m + 0.003, y + h / 2 - f - m, y + h / 2 - f - m + 0.003]]) o.add('matte', slab(x0, x1, y0, y1, 0.018, 0.0205, 0), linear('#ffffff'));
  return o.finish(d, lib, { reach: 0.08, ground: false, floor: false });
}

function artAbstract(d, lib) {
  const o = new Item('art-abstract');
  const [w, h, y] = [2.4, 1.6, 1.55];
  o.add('abstract', card(-w / 2 + 0.02, w / 2 - 0.02, y - h / 2 + 0.02, y + h / 2 - 0.02, 0.05));
  // a floating tray of thin gold
  for (const [x0, x1, y0, y1] of [[-w / 2, w / 2, y - h / 2, y - h / 2 + 0.008], [-w / 2, w / 2, y + h / 2 - 0.008, y + h / 2], [-w / 2, -w / 2 + 0.008, y - h / 2, y + h / 2], [w / 2 - 0.008, w / 2, y - h / 2, y + h / 2]]) o.add('metal', slab(x0, x1, y0, y1, 0.002, 0.066, 0.001), HUE.gold);
  o.add('matte', slab(-w / 2 + 0.008, w / 2 - 0.008, y - h / 2 + 0.008, y + h / 2 - 0.008, 0.002, 0.02, 0), HUE.ink);
  o.add('linen', slab(-w / 2 + 0.02, w / 2 - 0.02, y - h / 2 + 0.02, y + h / 2 - 0.02, 0.02, 0.0485, 0), HUE.bone);
  return o.finish(d, lib, { reach: 0.1, ground: false, floor: false });
}

function artMaster(d, lib) {
  const o = new Item('art-master');
  const [W, H, y, fw] = [2.2, 1.6, 1.55, 0.17];
  const [w, h] = [W - fw * 2, H - fw * 2];
  const inner = new Item('');
  carvedFrame(inner, d, w, h, fw, 0.085);
  for (const [m, s] of inner.parts) {
    const t = new Soup();
    t.p = s.p; t.n = s.n; t.t = s.t; t.c = s.c;
    o.add(m, t.at({ y }));
  }
  o.add('master', card(-w / 2 - 0.004, w / 2 + 0.004, y - h / 2 - 0.004, y + h / 2 + 0.004, 0.024));
  // the brass lamp over it on its two arms, and a plate with its name
  const ly = y + H / 2 + 0.07;
  o.add('metal', [-0.18, 0.18].map((x) => tube(curve([[x, y + H / 2 - 0.05, 0.03], [x, ly + 0.02, 0.06], [x, ly + 0.05, 0.17]], seg(d, 6, 3)), 0.006, seg(d, 8, 5))), HUE.brass);
  const hood = sweep([[-0.42, 0, 0], [0.42, 0, 0]], () => steps(seg(d, 11, 6), (k) => [Math.cos(k * Math.PI) * 0.03 + 0.17, ly + 0.045 + Math.sin(k * Math.PI) * 0.03]), { fixed: true, crease: 60 });
  o.add('metal', hood, HUE.brass);
  o.add('matte', slab(-0.4, 0.4, ly + 0.036, ly + 0.044, 0.15, 0.19, 0), HUE.lamp, 0.55);
  o.add('metal', slab(-0.1, 0.1, y - H / 2 + 0.024, y - H / 2 + 0.066, 0.07, 0.084, 0.002), HUE.brass);
  if (d) for (const [w1, dy] of [[0.13, 0.053], [0.09, 0.043], [0.11, 0.034]]) o.add('matte', slab(-w1 / 2, w1 / 2, y - H / 2 + dy, y - H / 2 + dy + 0.0035, 0.084, 0.0842, 0), HUE.char);
  return o.finish(d, lib, { reach: 0.12, ground: false, floor: false });
}

// --- plants --------------------------------------------------------------------------------------------

/** Soil heaped in a pot of radius r at y. */
const soil = (d, r, y, seed = 1) => { const s = lathe([[r, y], [r * 0.7, y + 0.012], [r * 0.35, y + 0.016], [0, y + 0.02]], seg(d, 24, 10), { crease: 80 }); s.map(([a, b, c]) => [a, b + 0.008 * noise(a * 30, c * 30, seed), c]); return s; };

/**
 * One leaf: `l` long and `w` wide from its stalk's end at `p`, going out along `dir`, folded and
 * drooping; its colours go in `c`.
 */
function leafBlade(s, c, { p, dir, l, w, droop = 0.4, fold = 0.25, nu = 4, nv = 6, waist = 0, dark, pale, rnd, curl = 0 }) {
  const side = unit(cross(dir, [0, 1, 0]));
  const up = unit(cross(side, dir));
  const g = (u, v) => {
    const a = (u - 0.5) * 2;
    // broad past its middle, drawn in at the waist like a fiddle's if it has one
    const wide = w * Math.sin(Math.PI * Math.min(1, 0.06 + v ** 0.85 * 0.94)) ** 0.62 * (1 - waist * Math.exp(-(((v - 0.36) / 0.13) ** 2)));
    const lift = Math.abs(a) * wide * fold + Math.sin(v * 9 + a * 2) * curl * Math.abs(a);
    const q = add(p, add(mul(dir, l * v * (1 - 0.12 * v * droop)), mul(side, a * wide)));
    return add(add(q, mul(up, lift)), [0, -droop * l * v * v, 0]);
  };
  const t = grid(nu, nv, g, { uv: (u, v) => [u, v] });
  const tone = 0.75 + rnd() * 0.45;
  s.p.push(...t.p);
  // coloured by where on the leaf a corner is: the midrib and the veins pale
  for (let i = 0; i < t.count; i++) {
    const [u, v] = [t.t[i * 2], t.t[i * 2 + 1]];
    const rib = Math.max(0, 1 - Math.abs(u - 0.5) * 5) * 0.7 + 0.18 * (Math.round(u * nu + v * nv) % 2);
    s.t.push(0, 0);
    c.push(...mixed(dark, pale, clamp(rib * (1 - v * 0.4))).map((q) => q * tone));
  }
}
const foliage = () => { const s = new Soup(); s.crease = 60; s.c = []; return s; };

/** Fired clay: a bare colour with the speckle of its grit in it. */
const clay = (s, hex, seed = 1) => { const c = linear(hex); return s.paint(([x, y, z]) => dim(c, 0.86 + 0.14 * noise(x * 90 + seed, y * 90, z * 90) + 0.1 * noise(x * 14, y * 22 + seed, z * 14))); };

function plantFig(d, lib) {
  const o = new Item('plant-fig');
  const rnd = rng(5);
  // a stoneware pot, thrown and speckled, on three feet
  o.add('plaster', clay(lathe([[0.15, 0.03], [0.2, 0.035], [0.245, 0.09], [0.262, 0.2], [0.255, 0.3], [0.238, 0.36], [0.245, 0.375], [0.245, 0.39], [0.225, 0.392], [0.215, 0.36], [0.215, 0.33]], seg(d, 48, 14), { crease: 50 }), '#a39a8c'));
  o.add('soil', soil(d, 0.216, 0.335));
  for (let i = 0; i < 3; i++) o.add('plaster', lathe([[0.02, 0.011], [0.026, 0.03], [0.026, 0.045]], 10).at({ x: Math.sin(i * 2.1) * 0.13, z: Math.cos(i * 2.1) * 0.13 }), linear('#8d8274'));
  const stems = [[[0.02, 0.33, 0], [0.03, 0.7, 0.02], [-0.02, 1.1, 0.03], [0.01, 1.62, 0.0]], [[-0.03, 0.33, 0.02], [-0.07, 0.65, 0.05], [-0.16, 1.0, 0.09], [-0.18, 1.34, 0.12]], [[0.03, 0.33, -0.03], [0.1, 0.66, -0.06], [0.17, 0.95, -0.12], [0.19, 1.2, -0.14]]];
  const s = foliage();
  const [dark, pale] = [linear('#234a1c'), linear('#7f9a48')];
  stems.forEach((pts, k) => {
    const line = curve(pts, seg(d, 7, 3));
    o.add('bark', tube(line, (t) => lerp(0.017, 0.007, t), seg(d, 9, 5)), linear('#8a7660'));
    const n = seg(d, [30, 20, 17][k], [15, 10, 8][k]);
    for (let i = 0; i < n; i++) {
      const t = lerp(0.3, 1, (i / (n - 1)) ** 0.8);
      const j = Math.min(line.length - 2, Math.floor(t * (line.length - 1)));
      const p = line[j].map((v, q) => lerp(v, line[j + 1][q], t * (line.length - 1) - j));
      const a = i * 2.4 + k + rnd() * 0.5;
      const rise = lerp(0.15, 1.0, t ** 3) + rnd() * 0.25;
      const dir = unit([Math.sin(a), rise, Math.cos(a)]);
      const stalk = add(p, mul(dir, 0.03));
      if (d) o.add('leaf', tube([p, stalk], 0.0024, 4, { caps: false }).paint(() => pale));
      leafBlade(s, s.c, { p: stalk, dir, l: lerp(0.17, 0.27, Math.sin(t * 2.6)) * (0.85 + rnd() * 0.3), w: 0.072 * (0.9 + rnd() * 0.3), droop: 0.35 + rnd() * 0.4, fold: 0.28, waist: 0.3, nu: 4, nv: seg(d, 7, 3), dark, pale, rnd, curl: 0.008 });
    }
  });
  o.add('leaf', s);
  return o.finish(d, lib, { reach: 0.25, least: 0.3 });
}

function plantOlive(d, lib) {
  const o = new Item('plant-olive');
  const rnd = rng(31);
  const n = seg(d, 40, 16);
  // a terracotta urn: thick lip, a rope band, a swag of relief
  const urn = lathe([[0.24, 0.011], [0.27, 0.02], [0.275, 0.05], [0.25, 0.07], [0.33, 0.18], [0.41, 0.34], [0.43, 0.46], [0.41, 0.54], [0.4, 0.55], [0.4, 0.575], [0.445, 0.6], [0.455, 0.63], [0.445, 0.655], [0.4, 0.66], [0.385, 0.62], [0.38, 0.58]], n, { crease: 45 });
  urn.map(([x, y, z]) => { const a = Math.atan2(x, z); const k = y > 0.2 && y < 0.5 ? 0.008 * Math.max(0, Math.cos((y - 0.36 - 0.05 * Math.cos(a * 8)) * 60)) : 0; const r = Math.hypot(x, z) || 1; return [x * (1 + k / r), y, z * (1 + k / r)]; });
  o.add('plaster', clay(urn, '#a56a4e', 3));
  o.add('soil', soil(d, 0.39, 0.59, 4));
  // the old trunk, two stems grown together, hollowed and twisted
  const T = curve([[0.03, 0.56, 0], [-0.03, 0.8, 0.03], [0.03, 1.08, -0.02], [-0.02, 1.36, 0.03]], seg(d, 8, 3));
  o.add('bark', sweep(T, (t) => circle(1, seg(d, 18, 9)).map(([a, b], i, l) => { const q = (i / l.length) * TAU; const r = lerp(0.125, 0.075, t) * (1 + 0.24 * Math.sin(q * 3 + t * 5) + 0.12 * Math.sin(q * 7 - t * 9) + (t < 0.12 ? (0.12 - t) * 4 : 0)); return [a * r, b * r]; }), { crease: 70 }), linear('#b8aa96'));
  const s = foliage();
  const olives = [];
  const [dark, pale] = [linear('#54693f'), linear('#aab998')];
  const limbs = 9;
  const twig = (from, dir, len, r, depth) => {
    const mid = add(from, add(mul(dir, len * 0.5), [0, 0.04 * len, 0]));
    const end = add(from, add(mul(dir, len), [0, -0.05 * len * (depth ? 1 : -1), 0]));
    const line = curve([from, mid, end], seg(d, 4, 2));
    if (depth < 2 || d) o.add('bark', tube(depth < 2 ? line : [from, end], (t) => lerp(r, r * 0.45, t), depth < 1 ? seg(d, 7, 4) : 3, { caps: false }), linear('#a89a86'));
    if (depth < 2) {
      const m = depth ? 4 : 5;
      for (let i = 0; i < m; i++) {
        const t = lerp(0.4, 1, i / (m - 1));
        const p = add(from, add(mul(dir, len * t), [0, 0.03 * len, 0]));
        const a = rnd() * TAU;
        const nd = unit(add(mul(dir, 0.8), [Math.sin(a) * 0.9, (rnd() - 0.35) * 0.9, Math.cos(a) * 0.9]));
        twig(p, nd, len * lerp(0.42, 0.62, rnd()), r * 0.5, depth + 1);
      }
      if (depth) return;
    }
    if (depth < 1) return;
    const count = seg(d, depth > 1 ? 34 : 18, depth > 1 ? 11 : 6);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const p = line[0].map((_, q) => { const j = Math.min(line.length - 2, Math.floor(t * (line.length - 1))); return lerp(line[j][q], line[j + 1][q], t * (line.length - 1) - j); });
      const a = rnd() * TAU;
      const ld = unit(add(mul(dir, 0.7), [Math.sin(a), 0.4 - rnd() * 0.5, Math.cos(a)]));
      const l = (0.052 + rnd() * 0.026) * seg(d, 1, 1.75);
      const w = l * 0.16;
      const side = unit(cross(ld, [0.1, 1, 0.1]));
      const m2 = add(p, mul(ld, l * 0.5));
      const tip = add(p, add(mul(ld, l), [0, -0.12 * l, 0]));
      s.quad(p, add(m2, mul(side, w)), tip, add(m2, mul(side, -w)), [0, 0], [0, 0], [0, 0], [0, 0]);
      const g = mixed(dark, pale, rnd() ** 1.4).map((v) => v * (0.8 + rnd() * 0.4));
      for (let k = 0; k < 6; k++) s.c.push(...g);
      if (d && rnd() < 0.035) olives.push(ball(0.0075, 6, 4, 1.35).at({ x: p[0], y: p[1] - 0.016, z: p[2] }));
    }
  };
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.4 + 0.4;
    const up = lerp(1.5, 0.35, (i / (limbs - 1)) ** 0.8);
    twig([-0.02 + Math.sin(a) * 0.04, 1.33 - (i % 3) * 0.05, 0.03 + Math.cos(a) * 0.04], unit([Math.sin(a), up, Math.cos(a)]), lerp(0.62, 0.42, i / limbs), 0.024, 0);
  }
  s.c.length = s.p.length;
  o.add('leaf', s);
  if (olives.length) o.add('paint', olives, linear('#3a3040'));
  return o.finish(d, lib, { reach: 0.3, least: 0.35, rays: d ? 32 : 20 });
}

function plantPalm(d, lib) {
  const o = new Item('plant-palm');
  // the casino's own palm, in a white planter ringed in brass
  const p = palm('palm', { d });
  const to = { bark: 'bark', frond: 'leaf' };
  for (const [m, s] of p.parts) {
    const t = new Soup();
    Object.assign(t, { p: [...s.p], n: [...s.n], t: [...s.t], c: [...s.c] });
    o.add(to[m] ?? 'leaf', t.at({ y: 0.5, s: 2.05 }));
  }
  o.add('paint', loft(roundPlan(0.33, seg(d, 40, 16)), [[0.07, 0.03], [0.055, 0.035], [0.0, 0.52], [0.004, 0.54], [0.024, 0.545], [0.04, 0.53], [0.045, 0.47]], { rings: 1 }), HUE.white);
  o.add('soil', soil(d, 0.285, 0.5, 6));
  o.add('metal', lathe([[0.285, 0.02], [0.29, 0.012], [0.3, 0.02], [0.3, 0.036], [0.27, 0.04]], seg(d, 40, 16)), HUE.brass);
  return o.finish(d, lib, { reach: 0.3, least: 0.35, rays: d ? 28 : 18 });
}

function plantBonsai(d, lib) {
  const o = new Item('plant-bonsai');
  const rnd = rng(80);
  // a walnut plinth with an inset base, a low glazed tray on it
  o.add('walnut', loft(rectPlan(0.5, 0.38, 0.006, 2, 2), [[0.03, 0.011], [0.03, 0.06], [0, 0.062], [0, 0.81], [0.004, 0.815]], { rings: 1 }).crossGrain());
  o.add('walnut', slab(-0.275, 0.275, 0.813, 0.85, -0.215, 0.215, 0.005));
  o.add('paint', loft(rectPlan(0.44, 0.3, 0.04, seg(d, 5, 2), 3), [[0.02, 0.868], [0.004, 0.88], [0, 0.93], [-0.008, 0.94], [-0.008, 0.95], [0.012, 0.951], [0.016, 0.936]], { rings: 1, bottom: true }), linear('#28505a'));
  for (const x of [-0.16, 0.16]) for (const z of [-0.09, 0.09]) o.add('paint', slab(x - 0.03, x + 0.03, 0.85, 0.872, z - 0.012, z + 0.012, 0.004), linear('#28505a'));
  const moss = loft(rectPlan(0.4, 0.26, 0.035, seg(d, 4, 2), 4), [[0, 0.935]], { rings: seg(d, 6, 3), crown: (t, x, z) => 0.03 * Math.sin((t * Math.PI) / 2) + 0.008 * noise(x * 30, z * 30) });
  o.add('pile', moss.paint(([x, , z]) => mixed(linear('#3f5a24'), linear('#7c9440'), 0.5 + 0.5 * noise(x * 26, z * 26))));
  if (d) for (let i = 0; i < 7; i++) o.add('plaster', ball(0.012 + rnd() * 0.014, 7, 5, 0.7).at({ x: (rnd() - 0.5) * 0.34, y: 0.955, z: 0.05 + rnd() * 0.06, ry: rnd() * 3 }), linear('#8a857c'));
  // eighty years of bending: the trunk leans, doubles back, a strip of it long dead and bleached
  const T = curve([[0.05, 0.945, 0.01], [0.0, 1.0, 0.0], [-0.09, 1.07, 0.02], [-0.07, 1.16, -0.02], [0.03, 1.23, -0.01], [0.02, 1.33, 0.02], [-0.04, 1.39, 0.01]], seg(d, 7, 3));
  const trunk = sweep(T, (t) => circle(1, seg(d, 14, 7)).map(([a, b], i, l) => { const q = (i / l.length) * TAU + t * 5; const r = lerp(0.046, 0.011, t ** 0.75) * (1 + 0.22 * Math.sin(q * 2) + 0.14 * Math.sin(q * 5 + 1) + (t < 0.1 ? (0.1 - t) * 7 : 0)); return [a * r, b * r]; }), { crease: 70 });
  o.add('bark', trunk.paint(([x, y, z]) => mixed(linear('#a5805c'), linear('#ece2cd'), smooth(0.1, 0.5, noise(x * 24, y * 9, z * 24)))));
  // pads of needles, each a flat cloud of little sprays, on its own crooked branch
  const s = foliage();
  const pads = [[0.17, 1.2, 0.03, 0.1], [-0.2, 1.17, 0.03, 0.1], [0.15, 1.33, -0.05, 0.085], [-0.15, 1.32, 0.05, 0.09], [-0.05, 1.43, 0.0, 0.1], [0.03, 1.28, 0.11, 0.075], [-0.24, 1.09, -0.03, 0.07], [0.0, 1.26, -0.12, 0.08], [0.24, 1.13, 0.0, 0.065]];
  for (const [x, y, z, r] of pads) {
    const j = T.reduce((b, p, i) => (Math.abs(p[1] - y + 0.05) < Math.abs(T[b][1] - y + 0.05) ? i : b), 0);
    o.add('bark', tube(curve([T[j], [lerp(T[j][0], x, 0.5), lerp(T[j][1], y, 0.4) + 0.012, lerp(T[j][2], z, 0.5)], [x, y - 0.012, z]], seg(d, 4, 2)), (t) => lerp(0.009, 0.004, t), seg(d, 6, 4)), linear('#a5805c'));
    const n = Math.round(seg(d, 190, 46) * (r / 0.09) ** 2);
    for (let i = 0; i < n; i++) {
      const [q, a] = [Math.sqrt(rnd()) * r, rnd() * TAU];
      const h = (1 - (q / r) ** 2) * r * 0.42 * (0.4 + rnd() * 0.6);
      const p = [x + Math.sin(a) * q * 1.15, y + h - 0.012, z + Math.cos(a) * q];
      const dir = unit([Math.sin(a) * (q / r) + (rnd() - 0.5), 0.5 + rnd() * 0.7, Math.cos(a) * (q / r) + (rnd() - 0.5)]);
      const l = seg(d, 0.021, 0.036) * (0.8 + rnd() * 0.5);
      const side = mul(unit(cross(dir, [rnd() - 0.5, 0.3, rnd() - 0.5])), l * 0.24);
      const m = add(p, mul(dir, l * 0.55));
      s.quad(p, add(m, side), add(p, mul(dir, l)), sub(m, side), [0, 0], [0, 0], [0, 0], [0, 0]);
      const g = mixed(linear('#23401f'), linear('#6a8c40'), clamp(h / (r * 0.42) * 0.7 + rnd() * 0.3));
      for (let k = 0; k < 6; k++) s.c.push(...g);
    }
  }
  o.add('leaf', s);
  return o.finish(d, lib, { reach: 0.12, least: 0.35 });
}

// --- lamps ---------------------------------------------------------------------------------------------

function chandelierGlass(d, lib) {
  const o = new Item('chandelier-glass');
  const top = 3.8;
  o.add('paint', slab(-0.8, 0.8, top - 0.035, top - 0.002, -0.55, 0.55, 0.006), HUE.white);
  const rnd = rng(12);
  const n = seg(d, 26, 12);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const [x, z] = [(i - 1.5) * 0.45, (j - 1) * 0.45];
    const y = 2.9 - ((i * 5 + j * 7) % 6) * 0.095;
    const r = 0.095 + ((i * 3 + j) % 3) * 0.014;
    o.add('metal', [rod([x, y + r + 0.02, z], [x, top - 0.03, z], 0.0028, 5), lathe([[0.03, 0], [0.032, 0.006], [0.024, 0.05], [0.006, 0.062]], n).at({ x, y: y + r - 0.012, z }), lathe([[0.022, -0.012], [0.026, 0]], 14).at({ x, y: top - 0.035, z })], HUE.brass);
    // hand blown: none quite round, a swirl of thickness in each
    const g = lathe([[0.022, r - 0.002], [r * 0.45, r * 0.88], [r * 0.85, r * 0.5], [r * 1.02, 0], [r * 0.9, -r * 0.48], [r * 0.52, -r * 0.88], [0, -r * 1.0]], n, { crease: 85 });
    const [p, q] = [rnd() * 9, rnd() * 0.05 + 0.02];
    g.map(([a, b, c]) => { const k = 1 + q * Math.sin(Math.atan2(a, c) * 2 + b * 22 + p); return [a * k, b, c * k]; });
    o.add('glass', g.at({ x, y, z }), mixed(linear('#ffd9a6'), linear('#ffffff'), rnd()));
    o.add('matte', lathe([[0, -0.036], [0.013, -0.03], [0.018, -0.014], [0.012, 0.012], [0.008, 0.03]], seg(d, 12, 7), { crease: 85 }).at({ x, y: y + 0.022, z }), HUE.lamp, 0.78);
    o.add('metal', lathe([[0.009, 0.03], [0.012, 0.034], [0.012, r - 0.01]], 10).at({ x, y: y + 0.02, z }), HUE.brass);
  }
  return o.finish(d, lib, { reach: 0.15, ground: false, floor: false });
}

/** A cut drop hung from (x, y, z): long eight-sided spear or a round-cut bead. */
function crystal(s, x, y, z, r, l, sides = 6, turn = 0) {
  const ringAt = (yy, rr) => steps(sides + 1, (k) => [x + Math.sin(k * TAU + turn) * rr, yy, z + Math.cos(k * TAU + turn) * rr]);
  const [a, b] = [ringAt(y - l * 0.3, r), ringAt(y - l * 0.62, r * 0.86)];
  const [t, f] = [[x, y, z], [x, y - l, z]];
  for (let i = 0; i < sides; i++) {
    s.tri(t, a[i], a[i + 1], [0, 0], [0, 0], [0, 0]);
    s.quad(a[i], b[i], b[i + 1], a[i + 1], [0, 0], [0, 0], [0, 0], [0, 0]);
    s.tri(b[i], f, b[i + 1], [0, 0], [0, 0], [0, 0]);
  }
}

function chandelierCrystal(d, lib) {
  const o = new Item('chandelier-crystal');
  const g = HUE.gold;
  const n = seg(d, 56, 24);
  // the plate, the chain, the gilt stem with its cut-glass bulbs
  o.add('metal', lathe([[0, 3.74], [0.05, 3.742], [0.09, 3.76], [0.12, 3.785], [0.12, 3.8]], seg(d, 30, 14)), g);
  for (let i = 0; i < seg(d, 9, 5); i++) o.add('metal', ring(0.018, 0.0035, 10, 5).map(([x, y, z]) => [x, y * 1.4, z]).at({ rx: Math.PI / 2, ry: (i % 2) * Math.PI / 2 }).map(([x, y, z]) => [x, y * 1.35, z]).at({ y: 3.72 - i * (0.36 / seg(d, 9, 5)) }), g);
  o.add('metal', lathe([[0, 2.36], [0.02, 2.38], [0.05, 2.41], [0.07, 2.46], [0.018, 2.5], [0.02, 2.72], [0.05, 2.77], [0.016, 2.8], [0.02, 3.05], [0.04, 3.09], [0.014, 3.12], [0.014, 3.32], [0.03, 3.36], [0.01, 3.4]], seg(d, 20, 10), { crease: 35 }), g);
  o.add('glass', [[3.22, 0.055], [2.92, 0.07], [2.6, 0.085]].map(([y, r]) => lathe([[0.014, y - r], [r * 0.8, y - r * 0.4], [r, y], [r * 0.8, y + r * 0.4], [0.014, y + r]], 12, { crease: 10 })));
  const hang = new Soup();
  hang.crease = 5;
  const tiers = [[0.9, 2.5, 22], [0.62, 2.75, 15], [0.34, 2.98, 9]];
  for (const [r, y, lamps] of tiers) {
    o.add('metal', [lathe([[r - 0.012, y - 0.018], [r + 0.01, y - 0.016], [r + 0.016, y], [r + 0.01, y + 0.016], [r - 0.012, y + 0.018], [r - 0.014, y], [r - 0.012, y - 0.018]], n, { crease: 30 })], g);
    for (let i = 0; i < lamps; i++) {
      const a = (i / lamps) * TAU;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      // an arm's end: a pan, a candle, its flame a bulb
      o.add('metal', lathe([[0.008, 0], [0.03, 0.012], [0.032, 0.018], [0.01, 0.018]].slice(0, d ? 4 : 3), seg(d, 10, 6)).at({ x, y: y + 0.014, z }), g);
      o.add('paint', lathe([[0.0085, 0], [0.0085, 0.062], [0, 0.064]], seg(d, 8, 5)).at({ x, y: y + 0.03, z }), HUE.ivory, 0.2);
      o.add('matte', lathe([[0.004, 0], [0.0125, 0.014], [0.009, 0.034], [0, 0.054]], seg(d, 8, 5), { crease: 80 }).at({ x, y: y + 0.094, z }), HUE.lamp, 0.95);
      if (i % 2 === 0) {
        const arm = curve([[Math.sin(a) * 0.03, y - 0.05, Math.cos(a) * 0.03], [x * 0.4, y - 0.12, z * 0.4], [x * 0.8, y - 0.08, z * 0.8], [x, y - 0.012, z]], seg(d, 5, 2));
        o.add('metal', tube(arm, 0.006, seg(d, 7, 4), { caps: false }), g);
      }
    }
    // a skirt of drops round the rim, long ones and short; strings of beads swagged up to the tier over
    const m = seg(d, Math.round(r * 84), Math.round(r * 34));
    for (let i = 0; i < m; i++) {
      const a = (i / m) * TAU;
      const long = i % 4 === 0 ? 0.15 : i % 2 ? 0.075 : 0.105;
      crystal(hang, Math.sin(a) * (r + 0.004), y - 0.02, Math.cos(a) * (r + 0.004), 0.0095, long, seg(d, 5, 4), a);
      if (d) crystal(hang, Math.sin(a) * (r - 0.05), y - 0.05, Math.cos(a) * (r - 0.05), 0.008, 0.1, 4, a);
    }
    const up = r > 0.8 ? [0.62, 2.74] : r > 0.5 ? [0.34, 2.97] : [0.05, 3.33];
    const strings = seg(d, Math.round(r * 26), Math.round(r * 12));
    for (let i = 0; i < strings; i++) {
      const a = (i / strings) * TAU;
      const beads = seg(d, 13, 6);
      for (let k = 1; k < beads; k++) {
        const t = k / beads;
        const rr = lerp(r, up[0], t);
        const yy = lerp(y + 0.02, up[1], t) - 0.16 * Math.sin(t * Math.PI) * (1 - t * 0.3);
        crystal(hang, Math.sin(a) * rr, yy + 0.011, Math.cos(a) * rr, seg(d, 0.0095, 0.013), seg(d, 0.021, 0.034), 4, k);
      }
    }
  }
  // the great ball at its foot
  crystal(hang, 0, 2.36, 0, 0.045, 0.13, 10);
  o.add('crystal', hang);
  return o.finish(d, lib, { reach: 0.12, ground: false, floor: false, rays: 20 });
}

function lampArc(d, lib) {
  const o = new Item('lamp-arc');
  // a drilled block of marble, a stem, a long bow of steel out over the seats
  o.add('marble', loft(rectPlan(0.38, 0.26, 0.012, 3, 2), [[0.006, 0.011], [0, 0.018], [0, 0.2], [0.008, 0.21]], { rings: 1 }).crossGrain());
  const bow = curve([[0, 0.2, 0], [0, 0.95, 0], [0.12, 1.62, 0], [0.5, 2.05, 0], [0.95, 2.06, 0], [1.24, 1.86, 0]], seg(d, 9, 4));
  o.add('metal', [tube(bow, 0.0105, seg(d, 12, 6)), lathe([[0.03, 0.21], [0.03, 0.225], [0.016, 0.23], [0.016, 0.42]], seg(d, 20, 9))], HUE.steel);
  const n = seg(d, 40, 16);
  const dome = [[0.02, 1.83], [0.045, 1.825], [0.1, 1.79], [0.155, 1.72], [0.18, 1.62], [0.183, 1.6]];
  o.add('metal', lathe(dome.map(([r, y]) => [r, y]).reverse(), n, { crease: 70 }).at({ x: 1.24 }), HUE.steel);
  o.add('matte', lathe(dome.map(([r, y]) => [Math.max(0.001, r - 0.004), y - 0.003]), n, { crease: 70 }).flip().flip().at({ x: 1.24 }), linear('#fff0d8'), 0.24);
  o.add('metal', lathe([[0.022, 1.82], [0.026, 1.84], [0.018, 1.87], [0.008, 1.88]], seg(d, 18, 8)).at({ x: 1.24 }), HUE.steel);
  o.add('matte', ball(0.045, seg(d, 16, 8), seg(d, 10, 6)).at({ x: 1.24, y: 1.69 }), HUE.lamp, 0.72);
  return o.finish(d, lib, { reach: 0.2 });
}

function lampCrystal(d, lib) {
  const o = new Item('lamp-crystal');
  const g = HUE.gold;
  const n = seg(d, 30, 12);
  o.add('metal', lathe([[0.19, 0.011], [0.2, 0.018], [0.198, 0.032], [0.17, 0.042], [0.08, 0.052], [0.05, 0.07], [0.028, 0.1], [0.04, 0.125], [0.022, 0.15], [0.014, 0.17], [0.014, 1.3], [0.024, 1.31], [0.014, 1.335], [0.01, 1.66], [0.018, 1.67], [0.02, 1.7], [0.006, 1.735], [0, 1.75]], n, { crease: 32 }), g);
  // cut bodies threaded on the stem
  const cuts = [[0.16, 0.05, 0.1], [0.27, 0.064, 0.14], [0.42, 0.05, 0.12], [0.55, 0.036, 0.1], [0.66, 0.045, 0.12], [0.79, 0.032, 0.1], [0.9, 0.04, 0.12], [1.03, 0.028, 0.1], [1.14, 0.034, 0.12]];
  for (const [y, r, h] of cuts) {
    o.add('crystal', lathe([[0.015, y], [r * 0.72, y + h * 0.16], [r, y + h * 0.42], [r, y + h * 0.58], [r * 0.72, y + h * 0.84], [0.015, y + h]], seg(d, 12, 7), { crease: 8 }));
    o.add('metal', lathe([[0.022, y - 0.005], [0.024, y], [0.022, y + 0.005]], seg(d, 14, 7)), g);
  }
  shadeOn(o, { y0: 1.34, y1: 1.64, r0: 0.215, r1: 0.155, d, glow: 0.31 });
  // tiers of drops round the shade's foot
  const s = new Soup();
  s.crease = 5;
  const m = seg(d, 44, 18);
  for (let i = 0; i < m; i++) { const a = (i / m) * TAU; crystal(s, Math.sin(a) * 0.215, 1.338, Math.cos(a) * 0.215, 0.007, i % 2 ? 0.05 : 0.075, 4, a); }
  o.add('crystal', s);
  o.add('metal', [ring(0.215, 0.004, n, 6).at({ y: 1.34 }), ring(0.155, 0.003, n, 5).at({ y: 1.64 })], g);
  return o.finish(d, lib, { reach: 0.15 });
}

// --- books -----------------------------------------------------------------------------------------------

function booksOak(d, lib) {
  const o = new Item('books-oak');
  const [W, H, D] = [1.2, 2.0, 0.17];
  const rnd = rng(404);
  o.add('oak', [slab(-W, -W + 0.028, 0.011, H, -D, D, 0.003), slab(W - 0.028, W, 0.011, H, -D, D, 0.003), slab(-W, W, H - 0.028, H, -D, D, 0.003), slab(-0.014, 0.014, 0.08, H - 0.028, -D + 0.01, D - 0.004, 0.002)]);
  o.add('oak', slab(-W + 0.02, W - 0.02, 0.05, H - 0.01, -D, -D + 0.008, 0), 0.62);
  o.add('oak', slab(-W + 0.028, W - 0.028, 0.011, 0.07, D - 0.04, D - 0.022, 0), 0.8);
  const ys = [0.07, 0.45, 0.83, 1.2, 1.57];
  for (const y of ys) o.add('oak', slab(-W + 0.026, W - 0.026, y, y + 0.024, -D + 0.008, D - 0.006, 0.002));
  const room = (i) => (ys[i + 1] ?? H - 0.028) - ys[i] - 0.024;
  // books most of the way along, and something kept at the end of each shelf
  const gaps = [[1, 0.72], [0.62, 1], [1, 0.66], [0.55, 1], [0.98, 0.6]];
  gaps.forEach(([l, r], i) => {
    const y = ys[i] + 0.0245;
    books(o, rnd, { x0: -W + 0.03, x1: -0.016, y, z: D - 0.035, room: room(i), d, old: 0.12, fill: l });
    books(o, rnd, { x0: 0.016, x1: W - 0.03, y, z: D - 0.035, room: room(i), d, old: 0.12, fill: r });
  });
  o.place('succulent', { x: -0.17, y: ys[1] + 0.024, z: 0.02, s: 0.9 });
  o.place('vase', { x: 1.0, y: ys[2] + 0.024, z: 0.02, s: 0.62 });
  o.place('horse', { x: -0.27, y: ys[3] + 0.024, z: 0.03, ry: 0.4 });
  o.place('clock', { x: 0.9, y: ys[4] + 0.024, z: 0.02, s: 0.9 });
  o.place('candle', { x: 1.0, y: ys[0] + 0.024, z: 0.03, s: 0.9 });
  o.place('globe', { x: 0.35, y: H, z: 0, s: 0.95 });
  return o.finish(d, lib, { reach: 0.2 });
}

function booksLibrary(d, lib) {
  const o = new Item('books-library');
  const [W, H, D] = [1.8, 3.75, 0.18];
  const rnd = rng(1871);
  const bays = 3;
  const bw = (W * 2 - 0.08) / bays;
  o.add('walnut', slab(-W + 0.01, W - 0.01, 0.05, H - 0.05, -D, -D + 0.01, 0), 0.5);
  // the base: cupboards with fielded doors, a stone-quiet ledge; pilasters between the bays; the cornice
  o.add('walnut', slab(-W, W, 0.011, 0.1, -D, D + 0.012, 0.004));
  o.add('walnut', slab(-W, W, 0.66, 0.7, -D, D + 0.024, 0.006));
  for (let i = 0; i <= bays; i++) {
    const x = -W + 0.04 + i * bw;
    o.add('walnut', slab(x - 0.04, x + 0.04, 0.1, H - 0.2, -D, D, 0.003));
    // fluted on their faces
    for (const k of [-1, 0, 1]) o.add('walnut', slab(x + k * 0.022 - 0.0055, x + k * 0.022 + 0.0055, 0.82, H - 0.36, D, D + 0.007, 0.003));
    o.add('walnut', [slab(x - 0.046, x + 0.046, 0.7, 0.79, D - 0.01, D + 0.014, 0.004), slab(x - 0.046, x + 0.046, H - 0.33, H - 0.2, D - 0.01, D + 0.016, 0.004)]);
    if (d) o.add('metal', ball(0.012, 12, 8).at({ x, y: H - 0.265, z: D + 0.016 }), HUE.brass);
  }
  o.add('walnut', sweep([[-W, H - 0.2, 0], [W, H - 0.2, 0]], () => [[-D, 0], [D + 0.01, 0], [D + 0.012, 0.03], [D + 0.03, 0.05], [D + 0.036, 0.08], [D + 0.07, 0.12], [D + 0.078, 0.15], [D + 0.078, 0.19], [-D, 0.19]], { fixed: true, crease: 35 }));
  if (d) for (let i = 0; i < 90; i++) o.add('walnut', slab(-W + 0.02 + i * 0.0396, -W + 0.042 + i * 0.0396, H - 0.155, H - 0.125, D + 0.03, D + 0.046, 0));
  for (let b = 0; b < bays; b++) {
    const [x0, x1] = [-W + 0.08 + b * bw, -W + 0.08 + (b + 1) * bw - 0.08];
    const mid = (x0 + x1) / 2;
    for (const [a, c, s] of [[x0, mid - 0.002, 1], [mid + 0.002, x1, -1]]) {
      o.add('walnut', front(a, c, 0.105, 0.655, { style: 'raised', t: 0.024, rail: 0.07 }).map((q) => q.at({ z: D - 0.014 })));
      o.add('metal', knob(0.012, seg(d, 14, 7)).at({ x: s > 0 ? c - 0.035 : a + 0.035, y: 0.4, z: D + 0.01 }), HUE.brass);
    }
    const ys = [0.7, 1.11, 1.49, 1.86, 2.22, 2.57, 2.92, 3.25];
    ys.forEach((y, i) => {
      if (i) {
        o.add('walnut', slab(x0, x1, y, y + 0.026, -D + 0.01, D - 0.01, 0.003));
        // a brass lip and a strip of light under each
        o.add('metal', slab(x0, x1, y + 0.002, y + 0.012, D - 0.01, D - 0.006, 0.001), HUE.brass);
        if (d || i % 2) o.add('matte', slab(x0 + 0.02, x1 - 0.02, y - 0.006, y, D - 0.03, D - 0.018, 0), HUE.lamp, 0.4);
      }
      const at = y + (i ? 0.0265 : 0.001);
      const room = (ys[i + 1] ?? H - 0.2) - at;
      const special = { '0,2': ['bust', 0.95], '1,4': ['globe', 0.9], '2,1': ['horse', 1], '2,5': ['clock', 1], '1,1': ['candlesticks', 0.5], '0,5': ['vase', 0.7] }[`${b},${i}`];
      books(o, rnd, { x0, x1, y: at, z: D - 0.04, room, d, old: 0.94, fill: special ? 0.66 : 1 });
      if (special) o.place(special[0], { x: x1 - 0.16, y: at, z: 0.02, ry: 0.2, s: special[1] });
    });
  }
  // the ladder on its brass rail
  const R = 2.36;
  o.add('metal', rod([-W + 0.02, R, D + 0.045], [W - 0.02, R, D + 0.045], 0.0125, seg(d, 12, 6)), HUE.brass);
  for (let i = 0; i <= bays; i++) o.add('metal', [rod([-W + 0.04 + i * bw, R, D], [-W + 0.04 + i * bw, R, D + 0.045], 0.008, 8), ball(0.017, 12, 8).at({ x: -W + 0.04 + i * bw, y: R, z: D + 0.045 })], HUE.brass);
  const lx = 0.72;
  const foot = [0.02, 0.34];
  const head = [2.44, D + 0.05];
  const on = (t) => [lerp(foot[0], head[0], t), lerp(foot[1], head[1], t)];
  for (const s of [-1, 1]) {
    const [y0, z0] = on(0.035);
    const [y1, z1] = on(1.03);
    o.add('walnut', sweep([[lx + s * 0.2, y0, z0], [lx + s * 0.2, y1, z1]], () => roundRect(0.03, 0.055, 0.008, 2), { up: [1, 0, 0], fixed: true, crease: 35 }));
    o.add('metal', [lathe([[0.034, -0.011], [0.036, -0.008], [0.036, 0.008], [0.034, 0.011], [0, 0.011]], seg(d, 20, 9)).at({ rz: Math.PI / 2 }).at({ x: lx + s * 0.2, y: 0.047, z: foot[1] - 0.004 }), tube(curve([[lx + s * 0.2, R - 0.04, D + 0.062], [lx + s * 0.2, R + 0.03, D + 0.075], [lx + s * 0.2, R + 0.03, D + 0.03], [lx + s * 0.2, R - 0.005, D + 0.022]], seg(d, 5, 2)), 0.007, 7)], HUE.brass);
  }
  for (let i = 1; i <= 8; i++) {
    const [y, z] = on(i / 8.9);
    o.add('walnut', slab(lx - 0.19, lx + 0.19, y - 0.011, y + 0.011, z - 0.045, z + 0.045, 0.004));
    if (d) o.add('metal', slab(lx - 0.17, lx + 0.17, y + 0.011, y + 0.013, z + 0.03, z + 0.043, 0), HUE.brass);
  }
  return o.finish(d, lib, { reach: 0.2, rays: d ? 32 : 20 });
}

// --- desks ------------------------------------------------------------------------------------------------

function deskWriting(d, lib) {
  const o = new Item('desk-writing');
  const [W, D] = [0.7, 0.35];
  const n = seg(d, 16, 8);
  o.add('walnut', loft(rectPlan(W * 2, D * 2, 0.02, 3, 2), [[0.008, 0.732], [0, 0.738], [0, 0.752], [0.005, 0.758], [0.008, 0.76]], { rings: 1, bottom: true }));
  // a green hide let into the top, tooled in gold
  o.add('leather', slab(-W + 0.09, W - 0.09, 0.7595, 0.7613, -D + 0.07, D - 0.07, 0), linear('#1c3f2c'));
  for (const e of [0.1, 0.112]) for (const [x0, x1, z0, z1] of [[-W + e, W - e, -D + e - 0.02, -D + e - 0.018], [-W + e, W - e, D - e + 0.018, D - e + 0.02], [-W + e, -W + e + 0.002, -D + e - 0.02, D - e + 0.02], [W - e - 0.002, W - e, -D + e - 0.02, D - e + 0.02]]) if (d) o.add('metal', slab(x0, x1, 0.761, 0.7624, z0, z1, 0), HUE.gold);
  o.add('walnut', [slab(-W + 0.04, W - 0.04, 0.63, 0.735, -D + 0.03, -D + 0.05), slab(-W + 0.04, -W + 0.06, 0.63, 0.735, -D + 0.04, D - 0.04), slab(W - 0.06, W - 0.04, 0.63, 0.735, -D + 0.04, D - 0.04), slab(-W + 0.05, W - 0.05, 0.63, 0.735, D - 0.056, D - 0.05)]);
  for (let i = 0; i < 3; i++) {
    const x0 = -W + 0.065 + i * 0.425;
    o.add('walnut', slab(x0, x0 + 0.42, 0.64, 0.728, D - 0.05, D - 0.036, 0.003).shiftUv(i, i * 0.3));
    o.add('metal', [knob(0.011, n).at({ x: x0 + 0.21, y: 0.684, z: D - 0.036 }), ...(d ? [lathe([[0.009, 0], [0.009, 0.0015], [0.004, 0.002]], 12).at({ rx: Math.PI / 2 }).at({ x: x0 + 0.21, y: 0.712, z: D - 0.036 })] : [])], HUE.brass);
  }
  for (const x of [-W + 0.07, W - 0.07]) for (const z of [-D + 0.06, D - 0.06]) {
    o.add('walnut', slab(x - 0.026, x + 0.026, 0.6, 0.735, z - 0.026, z + 0.026, 0.003));
    o.add('walnut', turned([[0.03, 0.012], [0.06, 0.017], [0.075, 0.011], [0.5, 0.02], [0.86, 0.025], [0.9, 0.019], [0.93, 0.026], [0.97, 0.02], [1, 0.024]], 0.6, n).at({ x, z }));
    o.add('metal', lathe([[0.011, 0.011], [0.014, 0.014], [0.0145, 0.045], [0.012, 0.048]], n).at({ x, z }), HUE.brass);
  }
  // the brass banker's lamp, its green glass shade; a letter begun, a pen, books
  o.add('metal', lathe([[0.085, 0.761], [0.088, 0.768], [0.08, 0.778], [0.03, 0.786], [0.014, 0.8], [0.01, 0.82], [0.01, 1.03], [0.018, 1.04], [0.008, 1.055]], seg(d, 26, 12)).at({ x: -0.5, z: -0.1 }), HUE.brass);
  const sh = sweep([[-0.63, 0, 0], [-0.37, 0, 0]], () => steps(seg(d, 13, 7), (k) => [-0.1 + Math.cos(k * Math.PI) * 0.07 + 0.03, 1.03 + Math.sin(k * Math.PI) * 0.075]), { fixed: true, crease: 60, caps: false });
  o.add('paint', sh, linear('#0f5a30'), 0.12);
  o.add('matte', slab(-0.6, -0.4, 1.035, 1.045, -0.09, -0.05, 0), HUE.lamp, 0.8);
  o.add('matte', [slab(0.0, 0.21, 0.762, 0.7636, -0.1, 0.18, 0).at({ ry: 0.12 })], linear('#f2ead8'));
  if (d) for (let i = 0; i < 9; i++) o.add('matte', slab(0.025, 0.12 + 0.06 * noise(i * 3, 2) + 0.02, 0.7634, 0.7647, -0.075 + i * 0.022, -0.072 + i * 0.022, 0).at({ ry: 0.12 }), HUE.indigo);
  o.add('paint', rod([0.18, 0.769, 0.12], [0.27, 0.772, 0.02], 0.0045, seg(d, 9, 5)), HUE.ink);
  o.add('metal', rod([0.225, 0.7705, 0.07], [0.232, 0.7707, 0.062], 0.0049, seg(d, 9, 5)), HUE.gold);
  o.place('book-stack', { x: 0.5, y: 0.7622, z: -0.12, ry: -0.3, s: 0.85 });
  o.place('chair-desk', { x: 0, z: 0.68, ry: Math.PI });
  return o.finish(d, lib, { reach: 0.3 });
}

/** A monitor on its foot at x, turned in by `ry`, showing part `p` of the sheet. */
function monitor(o, d, x, z, ry, p) {
  const at = (s) => [s].flat().map((q) => q.at({ rx: -0.06 }).at({ x, y: 1.06, z, ry }));
  o.add('paint', at(slab(-0.3, 0.3, -0.18, 0.18, -0.014, 0.008, 0.004)), HUE.ink);
  o.add('sheet', at(card(-0.292, 0.292, -0.168, 0.172, 0.0095, p)), 1, 0.27);
  o.add('satin', [...at(slab(-0.05, 0.05, -0.06, 0.06, -0.03, -0.014, 0.004)), slab(-0.02, 0.02, 0.775, 1.07, -0.05, -0.03, 0.004).at({ x, z, ry }), slab(-0.11, 0.11, 0.771, 0.779, -0.1, 0.06, 0.003).at({ x, z, ry })], HUE.gun);
}

function deskExec(d, lib) {
  const o = new Item('desk-exec');
  const [W, D] = [1.0, 0.4];
  o.add('paint', loft(rectPlan(W * 2, D * 2, 0.012, 3, 2), [[0.006, 0.72], [0, 0.726], [0, 0.762], [0.006, 0.77]], { rings: 1, bottom: true }), HUE.black);
  o.add('leather', slab(-0.55, 0.55, 0.7695, 0.7725, -0.12, D - 0.03, 0.001), HUE.cognac);
  // two pedestals of drawers in lacquer, a leather panel between, brass inlaid
  for (const s of [-1, 1]) {
    const [x0, x1] = s < 0 ? [-W + 0.04, -W + 0.46] : [W - 0.46, W - 0.04];
    o.add('paint', slab(x0, x1, 0.06, 0.72, -D + 0.04, D - 0.05, 0.003), HUE.ink);
    o.add('metal', slab(x0 + 0.012, x1 - 0.012, 0.011, 0.06, -D + 0.055, D - 0.065, 0.002), HUE.brass);
    for (const [y0, y1] of [[0.07, 0.34], [0.345, 0.525], [0.53, 0.712]]) {
      o.add('paint', slab(x0 + 0.004, x1 - 0.004, y0, y1, D - 0.05, D - 0.032, 0.002), HUE.black);
      o.add('metal', slab(x0 + 0.004, x1 - 0.004, y1 - 0.016, y1 - 0.01, D - 0.033, D - 0.018, 0.001), HUE.brass);
    }
  }
  o.add('leather', slab(-W + 0.46, W - 0.46, 0.3, 0.72, -D + 0.06, -D + 0.085, 0.004), HUE.cognac);
  o.add('metal', slab(-W + 0.006, W - 0.006, 0.735, 0.741, -D - 0.0012, D + 0.0012, 0), HUE.brass);
  monitor(o, d, 0, -0.17, 0, print('mon1'));
  monitor(o, d, -0.62, -0.08, 0.42, print('mon0'));
  monitor(o, d, 0.62, -0.08, -0.42, print('mon2'));
  // a keyboard, a mouse, a pad and pen, a glass
  o.add('satin', slab(-0.22, 0.22, 0.773, 0.784, 0.1, 0.235, 0.003), HUE.gun);
  o.add('sheet', grid(1, 1, (u, v) => [lerp(-0.213, 0.213, u), lerp(0.7862, 0.7858, v), lerp(0.229, 0.106, v)], { uv: (u, v) => { const [a, b, c, e] = print('keys'); return [lerp(a, c, u), lerp(e, b, v)]; } }));
  o.add('satin', loft(rectPlan(0.058, 0.1, 0.026, seg(d, 5, 2), 2), [[0.003, 0.773], [0, 0.778], [0.002, 0.79]], { rings: 3, crown: (t) => 0.009 * Math.sin((t * Math.PI) / 2) }).at({ x: 0.31, z: 0.17 }), HUE.gun);
  o.add('leather', slab(-0.47, -0.3, 0.7725, 0.783, 0.06, 0.3, 0.002), HUE.ink);
  o.add('metal', rod([-0.36, 0.7865, 0.09], [-0.34, 0.7865, 0.23], 0.0038, 8), HUE.gold);
  o.place('tumbler', { x: 0.5, y: 0.7725, z: 0.18 });
  o.place('horse', { x: 0.86, y: 0.77, z: 0.2, ry: -0.6, s: 0.8 });
  o.place('chair-exec', { x: 0, z: 0.76, ry: Math.PI });
  return o.finish(d, lib, { reach: 0.3 });
}

export const LIVING = {
  'tv-55': tv55,
  'tv-85': tv85,
  'tv-cinema': tvCinema,
  'rug-wool': rug('rug-wool', 3.4, 2.5, 'wool', { edge: linear('#3a3734') }),
  'rug-persian': rug('rug-persian', 4.2, 3.0, 'persian', { h: 0.0055, edge: linear('#5a1a16'), fringe: linear('#d9ccb0') }),
  'rug-silk': rug('rug-silk', 3.6, 2.6, 'silkrug', { h: 0.0055, edge: linear('#141c3a'), half: true, fringe: linear('#cdb27a'), seed: 8 }),
  'art-print': artPrint,
  'art-abstract': artAbstract,
  'art-master': artMaster,
  'plant-fig': plantFig,
  'plant-olive': plantOlive,
  'plant-palm': plantPalm,
  'plant-bonsai': plantBonsai,
  'chandelier-glass': chandelierGlass,
  'chandelier-crystal': chandelierCrystal,
  'lamp-arc': lampArc,
  'lamp-crystal': lampCrystal,
  'books-oak': booksOak,
  'books-library': booksLibrary,
  'desk-writing': deskWriting,
  'desk-exec': deskExec,
};
