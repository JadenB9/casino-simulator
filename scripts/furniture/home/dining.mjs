// The dining tables, laid: oak for six, marble on brass for ten, smoked glass on chrome for eight.

import { HUE, Item, TAU, box, circle, cloth, curve, dim, lathe, leg, lerp, linear, loft, noise, rectPlan, ring, rod, roundPlan, roundRect, slab, steps, sweep, tube } from './kit.mjs';

const seg = (d, hi, lo) => (d ? hi : lo);
const CHINA = linear('#f1ede4');

/** A piece of cutlery lying along z, its handle to +z, `l` long. */
function cutlery(o, d, kind, x, z0, l, m) {
  const n = seg(d, 6, 4);
  const y = 0.004;
  // the handle swells toward its end
  o.add('metal', sweep(curve([[x, y, z0], [x, y + 0.006, z0 - l * 0.35], [x, y + 0.004, z0 - l * 0.62]], seg(d, 3, 1)), (t) => circle(1, n).map(([a, b]) => [a * lerp(0.0062, 0.0028, Math.sqrt(t)), b * 0.0018]), { fixed: true, crease: 80 }), m);
  const head = z0 - l * 0.62;
  if (kind === 'knife') o.add('metal', slab(x - 0.0085, x + 0.0065, y - 0.001, y + 0.001, z0 - l, head + 0.004, 0.0007), m);
  else if (kind === 'spoon') o.add('metal', loft(roundPlan(1, seg(d, 14, 8)), [[0, 0.004], [0.06, 0.0052], [0.16, 0.0046]], { rings: 2, crown: (t) => -0.003 * (1 - (1 - t) ** 2), bottom: true, crease: 80 }).map(([a, b, c]) => [x + a * 0.02, b, head - 0.028 + c * 0.032]), m);
  else {
    o.add('metal', slab(x - 0.0115, x + 0.0115, y - 0.0008, y + 0.0012, head - 0.022, head + 0.003, 0.0008), m);
    for (let i = 0; i < 4; i++) o.add('metal', slab(x - 0.0115 + i * 0.0065, x - 0.0082 + i * 0.0065, y - 0.0006, y + 0.0012, z0 - l, head - 0.02, 0), m);
  }
}

/** One place laid, whoever sits at it at +z: two plates, a napkin, cutlery, a glass. */
const setting = (metal, napkin, band) => (d, lib) => {
  const o = new Item('setting');
  const n = seg(d, 36, 12);
  const dish = (r, y) => lathe(!d ? [[r * 0.56, y], [r, y + 0.0165], [r * 0.7, y + 0.0095], [0, y + 0.006]] : [[r * 0.52, y], [r * 0.56, y + 0.003], [r * 0.7, y + 0.006], [r * 0.98, y + 0.014], [r, y + 0.0165], [r * 0.985, y + 0.018], [r * 0.7, y + 0.0095], [r * 0.62, y + 0.0065], [0, y + 0.006]], n, { crease: 50 });
  o.add('paint', dish(0.138, 0), CHINA);
  if (band) o.add('metal', d ? ring(0.1365, 0.0011, n, 4).at({ y: 0.0175 }) : lathe([[0.1385, 0.0168], [0.134, 0.0172]], n), HUE.gold);
  o.add('paint', dish(0.1, 0.0085), CHINA);
  // the napkin folded in three on the plate
  o.add('linen', [box(0.085, 0.006, 0.17, 0.0028).at({ y: 0.021 }), box(0.082, 0.005, 0.166, 0.0024).at({ x: 0.001, y: 0.0262, ry: 0.012 })], napkin);
  cutlery(o, d, 'fork', -0.172, 0.1, 0.2, metal);
  if (d) cutlery(o, d, 'fork', -0.202, 0.1, 0.175, metal);
  cutlery(o, d, 'knife', 0.172, 0.1, 0.225, metal);
  if (d) cutlery(o, d, 'spoon', 0.205, 0.1, 0.19, metal);
  o.place('glass-wine', { x: 0.19, z: -0.19 });
  return o.finish(d, lib, { reach: 0.05, room: 0.04, far: 0.08, dark: 0.45, cell: 0.03, y: 0.0012 });
};

/** Chairs down both sides and a place laid before each. */
function seats(o, { n, w, dp, top, chair, set, at = dp / 2 + 0.35 }) {
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n);
    // nobody pushes their chair in quite square
    o.place(chair, { x: x + noise(i * 3.1, s) * 0.02, z: s * (at + noise(i * 1.7, s * 2) * 0.03), ry: (s > 0 ? Math.PI : 0) + noise(i * 2.3, s * 5) * 0.09 });
    o.place(set, { x, y: top + 0.0004, z: s * (dp / 2 - 0.19), ry: s > 0 ? 0 : Math.PI });
  }
}

/** A line of stems in a low vase down the middle: leaf and small white heads. */
function flowers(d, lib) {
  const o = new Item('flowers');
  const [n, hi] = [seg(d, 24, 10), seg(d, 34, 13)];
  o.add('paint', lathe([[0.035, 0], [0.055, 0.012], [0.068, 0.05], [0.058, 0.1], [0.038, 0.13], [0.042, 0.14], [0.036, 0.139], [0.032, 0.12], [0, 0.118]], n, { crease: 60 }), linear('#dcd6ca'));
  for (let i = 0; i < hi; i++) {
    const a = i * 2.39996;
    const k = Math.sqrt((i + 0.5) / hi);
    const tip = [Math.sin(a) * k * 0.15, 0.27 - k * k * 0.09 + noise(i, 3) * 0.02, Math.cos(a) * k * 0.13];
    const root = [Math.sin(a) * 0.016, 0.12, Math.cos(a) * 0.016];
    const mid = [lerp(root[0], tip[0], 0.45), lerp(root[1], tip[1], 0.62), lerp(root[2], tip[2], 0.45)];
    o.add('leaf', tube(d ? curve([root, mid, tip], 3) : [root, tip], 0.0014, 3, { caps: false }), linear('#4c6a34'));
    if (i % 3) {
      // a rose: petals wrapped in rings round a bud
      const r = 0.017 + 0.006 * noise(i, 9);
      const c = i % 4 === 1 ? linear('#e9c9bd') : linear('#f3eee4');
      const petals = lathe([[r * 0.3, 0], [r * 0.95, r * 0.5], [r * 1.05, r * 1.05], [r * 0.82, r * 1.25], [r * 0.72, r * 0.95], [r * 0.55, r * 1.35], [r * 0.38, r * 1.05], [r * 0.2, r * 1.3], [0, r * 1.2]], seg(d, 9, 6), { crease: 30 }).paint(([, y]) => 0.55 + 0.45 * Math.min(1, y / r));
      o.add('leaf', petals.at({ rx: k * 0.7, ry: a }).at({ x: tip[0], y: tip[1], z: tip[2] }), c);
    } else {
      for (let j = 0; j < 4; j++) {
        const t = 0.45 + j * 0.16;
        const p = [lerp(mid[0], tip[0], t), lerp(mid[1], tip[1], t), lerp(mid[2], tip[2], t)];
        const s = loft(() => [[0, 0], [0.012, 0.02], [0, 0.052], [-0.012, 0.02]], [[0, 0]], { rings: 1 });
        o.add('leaf', s.at({ rx: -0.4, ry: a + j * 2.2 }).at({ x: p[0], y: p[1], z: p[2] }), linear(j % 2 ? '#56793c' : '#3f5f30'));
      }
    }
  }
  return o.finish(d, lib, { reach: 0.06, room: 0.05, far: 0.1, dark: 0.5, cell: 0.03, y: 0.0014 });
}

function diningOak(d, lib) {
  const o = new Item('dining-oak');
  const [W, D, top] = [1.1, 0.55, 0.76];
  // five boards with their ends breadboarded, on tapered legs joined by an apron
  for (let i = 0; i < 5; i++) {
    const w = (D * 2) / 5;
    o.add('oak', slab(-W + 0.09, W - 0.09, top - 0.034, top, -D + i * w + 0.0006, -D + (i + 1) * w - 0.0006, 0.002).shiftUv(i * 0.7, i * 0.43), 0.94 + 0.06 * noise(i * 2.1, 3));
  }
  for (const s of [-1, 1]) o.add('oak', slab(s > 0 ? W - 0.0895 : -W, s > 0 ? W : -W + 0.0895, top - 0.034, top, -D, D, 0.004).shiftUv(0.3, s), 0.93);
  for (const s of [-1, 1]) {
    o.add('oak', slab(-W + 0.14, W - 0.14, top - 0.125, top - 0.034, s * (D - 0.085) - 0.011, s * (D - 0.085) + 0.011, 0.002));
    o.add('oak', slab(s * (W - 0.115) - 0.011, s * (W - 0.115) + 0.011, top - 0.125, top - 0.034, -D + 0.1, D - 0.1, 0.002));
    for (const z of [-1, 1]) o.add('oak', leg(s * (W - 0.115), z * (D - 0.085), top - 0.034, { top: 0.075, foot: 0.045, r: 0.01, dx: s * 0.012, dz: z * 0.012 }));
  }
  // a linen runner over the ends, candles and fruit on it
  const run = (x, z) => {
    const over = Math.max(0, Math.abs(x) - W);
    const e = 0.02;
    return [Math.sign(x) * (Math.min(Math.abs(x), W) + Math.min(over, e) * 0.6 + 0.004 * Math.sin(z * 40) * Math.min(1, over * 9)), top + 0.0035 - Math.max(0, over - e * 0.4) + noise(x * 9, z * 9) * 0.0008, z];
  };
  o.add('linen', cloth(-W - 0.17, W + 0.17, -0.17, 0.17, seg(d, 40, 12), seg(d, 10, 3), run, { thick: 0.0016 }), HUE.sage);
  o.place('flowers', { y: top + 0.004 });
  o.place('candle', { x: -0.45, y: top + 0.004 });
  o.place('candle', { x: 0.42, y: top + 0.004, z: 0.03 });
  o.place('bowl-fruit', { x: 0.78, y: top + 0.004, s: 0.8 });
  seats(o, { n: 3, w: 2.08, dp: 1.1, top, chair: 'chair-oak', set: 'setting-steel' });
  return o.finish(d, lib, { reach: 0.4 });
}

function diningMarble(d, lib) {
  const o = new Item('dining-marble');
  const [W, D, top] = [1.7, 0.55, 0.77];
  o.add('marble', loft(rectPlan(W * 2, D * 2, 0.12, seg(d, 8, 3), 2), [[0.03, top - 0.03], [0.006, top - 0.02], [0, top - 0.012], [0.0015, top - 0.003], [0.006, top]], { rings: 1, bottom: true, crease: 40 }));
  // two drums of brass reeds under it, each on a ring and holding a plate
  for (const s of [-1, 1]) {
    const x = s * 0.92;
    const n = seg(d, 40, 18);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      // pinched at the waist
      const at = (t) => { const r = lerp(0.3, 0.215, Math.sin(t * Math.PI)); return [x + Math.sin(a + t * 0.55) * r * 1.05, lerp(0.03, top - 0.045, t), Math.cos(a + t * 0.55) * r]; };
      o.add('metal', tube(steps(seg(d, 9, 5), at), 0.0085, seg(d, 7, 4), { caps: false }), HUE.brass);
    }
    for (const [y0, y1, r] of [[0, 0.032, 0.33], [top - 0.048, top - 0.03, 0.33]]) o.add('metal', loft(roundPlan(r, seg(d, 40, 18)), [[0.004, y0], [0, y0 + 0.004], [0, y1 - 0.004], [0.004, y1]], { rings: 1, bottom: true }).at({ x }), HUE.brass);
    o.add('satin', lathe([[0.14, 0.03], [0.14, top - 0.045]], seg(d, 24, 10)).at({ x }), dim(HUE.brass, 0.35));
  }
  o.place('flowers', { y: top });
  for (const x of [-0.55, 0.55]) o.place('candlesticks', { x, y: top, s: 0.62, ry: x });
  o.place('bowl-fruit', { x: -1.08, y: top, s: 0.85 });
  o.place('flowers', { x: 1.08, y: top, ry: 2, s: 0.85 });
  seats(o, { n: 5, w: 3.24, dp: 1.1, top, chair: 'chair-velvet', set: 'setting-gold' });
  return o.finish(d, lib, { reach: 0.4 });
}

function diningGlass(d, lib) {
  const o = new Item('dining-glass');
  const [W, D, top] = [1.3, 0.5, 0.75];
  o.add('smoke', loft(rectPlan(W * 2, D * 2, 0.05, seg(d, 6, 2), 1), [[0.0025, top - 0.015], [0, top - 0.0125], [0, top - 0.0025], [0.0025, top]], { rings: 1, bottom: true, crease: 50 }), linear('#2a2522'));
  // chrome frames crossing under it, a bar between them
  for (const s of [-1, 1]) {
    const x = s * 0.92;
    for (const [z0, z1] of [[-0.4, 0.4], [0.4, -0.4]]) {
      const off = z0 < 0 ? 0.0165 : -0.0165;
      o.add('metal', sweep([[x + off, 0.016, z0], [x + off, top - 0.028, z1]], () => roundRect(0.032, 0.05, 0.004, seg(d, 3, 1)), { fixed: true, up: [1, 0, 0], crease: 50 }), HUE.chrome);
    }
    for (const z of [-0.4, 0.4]) {
      o.add('metal', slab(x - 0.045, x + 0.045, 0, 0.014, z - 0.05, z + 0.05, 0.003), HUE.chrome);
      o.add('metal', lathe([[0.034, top - 0.03], [0.034, top - 0.0155]], seg(d, 20, 9)).at({ x, z }), HUE.chrome);
      o.add('metal', lathe([[0.026, top + 0.0002], [0.024, top + 0.0022], [0, top + 0.0024]], seg(d, 20, 9)).at({ x, z }), HUE.chrome);
    }
  }
  o.add('metal', rod([-0.92, top / 2, 0], [0.92, top / 2, 0], 0.016, seg(d, 14, 7)), HUE.chrome);
  o.place('vase', { x: -0.2, y: top });
  o.place('candle', { x: 0.16, y: top });
  o.place('candle', { x: 0.3, y: top, z: 0.05, s: 0.75 });
  seats(o, { n: 4, w: 2.5, dp: 1.0, top, chair: 'chair-chrome', set: 'setting-steel', at: 0.55 + 0.33 });
  return o.finish(d, lib, { reach: 0.4 });
}

export const DINING = {
  flowers,
  'setting-steel': setting(HUE.steel, linear('#8f9b8c'), false),
  'setting-gold': setting(HUE.gold, linear('#e8e2d4'), true),
  'dining-oak': diningOak,
  'dining-marble': diningMarble,
  'dining-glass': diningGlass,
};
