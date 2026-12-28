// What a home shows off: the bar cart and the wine wall, the safes, the trophy case, the two
// sculptures, the neon over the bar, the telescope and the grills.

import { HUE, Item, TAU, ball, basin, box, boxMap, card, carve, curve, cutout, dim, disc, egg, flame, front, grid, knob, lathe, lerp, limb, linear, loft, melt, mixed, noise, pull, rectPlan, ring, rng, rod, roundRect, slab, smooth, steps, sweep, tube } from './kit.mjs';
import { print } from './prints.mjs';
import { scanned } from './scan.mjs';

const Q = Math.PI / 2;
const seg = (d, hi, lo) => (d ? hi : lo);

// --- drink ---------------------------------------------------------------------------------------------------

/** Two tiers of glass in a brass frame, on four wheels, stocked. */
function barCart(d, lib) {
  const o = new Item('bar-cart');
  const [X, z0, z1] = [0.41, 0.1, 0.5];
  const n = seg(d, 10, 6);
  const m = HUE.brass;
  // each end one bent tube: up a leg, over the handle, down the other
  for (const s of [-1, 1]) {
    o.add('metal', tube(curve([[s * X, 0.09, z0], [s * X, 0.5, z0], [s * X, 0.8, z0], [s * (X + 0.012), 0.86, z0 + 0.03], [s * (X + 0.03), 0.885, z0 + 0.09], [s * (X + 0.03), 0.885, z1 - 0.09], [s * (X + 0.012), 0.86, z1 - 0.03], [s * X, 0.8, z1], [s * X, 0.5, z1], [s * X, 0.09, z1]], seg(d, 5, 2)), 0.0095, n), m);
    for (const z of [z0, z1]) {
      // a wheel: a rubber tyre on a brass rim with spokes
      const w = (y) => y.at({ rz: Q }).at({ x: s * X, y: 0.055, z });
      o.add('matte', w(lathe([[0.043, -0.009], [0.052, -0.007], [0.055, 0], [0.052, 0.007], [0.043, 0.009]], seg(d, 24, 12))), HUE.ink);
      o.add('metal', w(lathe([[0.037, -0.006], [0.044, -0.0075], [0.044, 0.0075], [0.037, 0.006], [0.037, -0.006]], seg(d, 24, 12), { crease: 40 })), m);
      for (let i = 0; i < 6; i++) o.add('metal', w(rod([0, 0, 0], [Math.sin((i / 6) * TAU) * 0.038, 0, Math.cos((i / 6) * TAU) * 0.038], 0.0025, 4)), m);
      o.add('metal', w(lathe([[0, -0.014], [0.01, -0.013], [0.01, 0.013], [0, 0.014]], n)), m);
      o.add('metal', [-1, 1].map((k) => slab(s * X + k * 0.0125 - 0.0015, s * X + k * 0.0125 + 0.0015, 0.045, 0.1, z - 0.007, z + 0.007, 0.001)), m);
    }
  }
  for (const y of [0.4, 0.8]) {
    // the shelf: a brass frame, a sheet of glass, a low gallery round it
    for (const z of [z0, z1]) o.add('metal', rod([-X, y - 0.012, z], [X, y - 0.012, z], 0.008, n), m);
    for (const s of [-1, 1]) o.add('metal', rod([s * X, y - 0.012, z0], [s * X, y - 0.012, z1], 0.008, n), m);
    o.add('glass', slab(-X + 0.004, X - 0.004, y - 0.008, y, z0 + 0.002, z1 - 0.002, 0.001), linear('#dfeee8'));
    for (const z of [z0, z1]) {
      o.add('metal', rod([-X, y + 0.055, z], [X, y + 0.055, z], 0.0045, n), m);
      for (let i = 1; i < 6; i++) o.add('metal', rod([lerp(-X, X, i / 6), y - 0.01, z], [lerp(-X, X, i / 6), y + 0.055, z], 0.003, 5), m);
    }
  }
  const top = [['bottle-whisky', -0.31, 0.2, 0.3], ['bottle-cognac', -0.21, 0.18, -0.3], ['bottle-gin', -0.12, 0.2, 0.1], ['bottle-rum', -0.25, 0.3, 0.8]];
  for (const [k, x, z, ry] of top) o.place(k, { x, y: 0.8, z, ry });
  o.place('tumbler', { x: 0.3, y: 0.8, z: 0.4 });
  o.place('tumbler', { x: 0.21, y: 0.8, z: 0.43, ry: 1 });
  o.place('glass-cocktail', { x: 0.33, y: 0.8, z: 0.27 });
  o.place('glass-cocktail', { x: 0.25, y: 0.8, z: 0.2 });
  // the ice bucket with its tongs, the shaker, a dish of lemons
  const k = seg(d, 28, 12);
  o.add('metal', lathe([[0.0, 0.004], [0.055, 0], [0.06, 0.004], [0.072, 0.11], [0.078, 0.125], [0.081, 0.128], [0.078, 0.131], [0.07, 0.122], [0.06, 0.02], [0, 0.016]], k, { crease: 50 }).at({ x: 0.06, y: 0.8, z: 0.24 }), HUE.steel);
  for (let i = 0; i < seg(d, 12, 5); i++) o.add('glass', box(0.026, 0.026, 0.026, d ? 0.003 : 0).at({ rx: i, ry: i * 2.1 }).at({ x: 0.06 + Math.sin(i * 2.4) * 0.036, y: 0.9 + (i % 3) * 0.012, z: 0.24 + Math.cos(i * 2.4) * 0.036 }), HUE.white);
  o.add('metal', lathe([[0.03, 0], [0.034, 0.003], [0.042, 0.11], [0.0425, 0.13], [0.04, 0.133], [0.036, 0.155], [0.025, 0.175], [0.019, 0.18], [0.019, 0.2], [0.012, 0.206], [0, 0.207]], k, { crease: 40 }).at({ x: 0.06, y: 0.8, z: 0.39 }), HUE.chrome);
  o.add('paint', lathe([[0, 0.002], [0.035, 0], [0.05, 0.004], [0.075, 0.03], [0.072, 0.031], [0.046, 0.009], [0, 0.007]], k).at({ x: -0.08, y: 0.8, z: 0.38 }), HUE.white);
  for (const [x, z, r] of [[-0.105, 0.37, 0], [-0.055, 0.385, 1.2], [-0.08, 0.35, 2.4]]) o.add('paint', ball(0.024, seg(d, 14, 7), seg(d, 9, 5), 1.25).map(([a, b, c]) => [a * (1 - 0.35 * smooth(0.02, 0.032, Math.abs(b))), b, c * (1 - 0.35 * smooth(0.02, 0.032, Math.abs(b)))]).at({ rx: Q, ry: r }).at({ x, y: 0.832, z }), linear('#eebc1c'));
  for (const [q, x, z, ry] of [['bottle-red', -0.32, 0.2, 0.2], ['bottle-red', -0.22, 0.22, 1.4], ['bottle-tall', -0.12, 0.2, 0], ['bottle-white', -0.27, 0.34, -0.5], ['bottle-liqueur', -0.02, 0.22, 0.3]]) o.place(q, { x, y: 0.4, z, ry });
  for (const [x, z] of [[0.14, 0.2], [0.23, 0.2], [0.32, 0.2], [0.18, 0.3], [0.28, 0.3], [0.33, 0.4], [0.22, 0.41]]) o.place('glass-wine', { x, y: 0.4, z });
  return o.finish(d, lib, { reach: 0.2 });
}

/** Four hundred bottles behind glass: walnut and black steel, lit from between the racks. */
function barWine(d, lib) {
  const o = new Item('bar-wine');
  const [W, D, top] = [2.2, 0.42, 2.6];
  const bay = (W * 2 - 0.1) / 4;
  o.add('walnut', [slab(-W, W, 0, 0.1, 0, D - 0.03, 0.002), slab(-W, W, top - 0.12, top, 0, D, 0.004), slab(-W, -W + 0.05, 0.1, top - 0.12, 0, D, 0.003), slab(W - 0.05, W, 0.1, top - 0.12, 0, D, 0.003), slab(-W + 0.05, W - 0.05, 0.1, 0.13, 0, D - 0.02, 0.002), slab(-W + 0.05, W - 0.05, 0.13, top - 0.12, 0, 0.012, 0)], 0.75);
  o.add('metal', slab(-W, W, top - 0.012, top - 0.006, D, D + 0.003, 0), HUE.brass);
  const lamp = linear('#ffcf94');
  const rnd = rng(31);
  const caps = ['#7a1424', '#2a2c30', '#a8843c', '#16382a', '#541222', '#8a8d92', '#1c2a4a'].map((c) => linear(c));
  for (let b = 0; b < 4; b++) {
    const [x0, x1] = [-W + 0.05 + b * bay, -W + 0.05 + (b + 1) * bay];
    if (b) o.add('walnut', slab(x0 - 0.012, x0 + 0.012, 0.13, top - 0.12, 0.012, D - 0.03, 0.001), 0.75);
    // warm strips up both sides of each bay
    for (const x of [x0 + 0.017, x1 - 0.017]) o.add('matte', slab(x - 0.003, x + 0.003, 0.14, top - 0.13, D - 0.05, D - 0.044, 0), lamp, 0.42);
    const rack = b !== 2;
    const rows = rack ? 13 : 5;
    for (let r = 0; r < rows; r++) {
      const y = 0.2 + r * 0.17;
      for (const z of [0.08, 0.27]) o.add('metal', rod([x0 + 0.012, y - 0.043, z], [x1 - 0.012, y - 0.043, z], 0.004, seg(d, 6, 4)), HUE.brass);
      for (let i = 0; i < 10; i++) {
        const x = lerp(x0 + 0.075, x1 - 0.075, i / 9);
        // necks out; now and then a gap where one's been drunk
        if (rnd() > 0.965) continue;
        o.place('bottle-rack', { x, y, z: 0.045 + rnd() * 0.012, rz: rnd() * 6 }, caps[Math.floor(rnd() * caps.length)]);
      }
    }
    if (rack) continue;
    // the third bay's upper half: a lit niche with the best on show, glasses, a decanter, the thermostat
    o.add('walnut', slab(x0 + 0.012, x1 - 0.012, 1.02, 1.05, 0.012, D - 0.03, 0.002));
    for (const y of [1.5, 1.95]) {
      o.add('glass', slab(x0 + 0.013, x1 - 0.013, y - 0.008, y, 0.02, D - 0.05, 0.001), linear('#dfeee8'));
      o.add('matte', slab(x0 + 0.02, x1 - 0.02, y - 0.01, y - 0.0085, 0.014, 0.02, 0), lamp, 0.5);
    }
    o.add('matte', slab(x0 + 0.05, x1 - 0.05, top - 0.126, top - 0.121, 0.1, 0.14, 0), lamp, 0.6);
    [['bottle-red', 0.14], ['bottle-red', 0.27], ['bottle-white', 0.4], ['bottle-red', 0.55], ['bottle-tall', 0.68], ['bottle-red', 0.8], ['bottle-white', 0.94]].forEach(([k, x], i) => o.place(k, { x: x0 + x, y: 1.95, z: 0.2, ry: (i * 0.7) % 0.5 }));
    [['bottle-cognac', 0.16], ['bottle-whisky', 0.32], ['bottle-red', 0.75], ['bottle-red', 0.9]].forEach(([k, x], i) => o.place(k, { x: x0 + x, y: 1.5, z: 0.2, ry: i * 0.2 }));
    const n = seg(d, 26, 12);
    o.add('glass', lathe([[0, 0], [0.07, 0], [0.095, 0.02], [0.1, 0.045], [0.07, 0.09], [0.026, 0.13], [0.02, 0.19], [0.03, 0.225]], n, { crease: 40 }).at({ x: x0 + 0.54, y: 1.5, z: 0.2 }), HUE.white);
    o.add('paint', lathe([[0, 0.006], [0.066, 0.006], [0.09, 0.024], [0.094, 0.044], [0.08, 0.062], [0, 0.062]], n).at({ x: x0 + 0.54, y: 1.5, z: 0.2 }), linear('#3a0612'));
    for (let i = 0; i < 7; i++) o.place('glass-wine', { x: x0 + 0.17 + (i % 4) * 0.1 + (i > 3 ? 0.05 : 0), y: 1.05, z: i > 3 ? 0.28 : 0.17 });
    o.place('tumbler', { x: x0 + 0.72, y: 1.05, z: 0.2 });
    o.place('tumbler', { x: x0 + 0.83, y: 1.05, z: 0.24, ry: 1 });
  }
  // four doors of glass in black steel, brass pulls where they meet
  for (let b = 0; b < 4; b++) {
    const [x0, x1] = [-W + 0.05 + b * bay + 0.004, -W + 0.05 + (b + 1) * bay - 0.004];
    const [y0, y1, z] = [0.105, top - 0.125, D - 0.024];
    o.add('satin', [slab(x0, x0 + 0.024, y0, y1, z, z + 0.022, 0.002), slab(x1 - 0.024, x1, y0, y1, z, z + 0.022, 0.002), slab(x0 + 0.024, x1 - 0.024, y0, y0 + 0.03, z, z + 0.022, 0.002), slab(x0 + 0.024, x1 - 0.024, y1 - 0.03, y1, z, z + 0.022, 0.002)], HUE.gun);
    o.add('glass', card(x0 + 0.024, x1 - 0.024, y0 + 0.03, y1 - 0.03, z + 0.01), linear('#e8efe9'));
    o.add('metal', pull(0.5, { r: 0.007, out: 0.034, up: true, seg: seg(d, 10, 6) }).map((s) => s.at({ x: b % 2 ? x0 + 0.012 : x1 - 0.012, y: 1.15, z: z + 0.022 })), HUE.brass);
  }
  // 55 degrees
  o.add('paint', slab(-0.05, 0.05, top - 0.08, top - 0.04, D, D + 0.004, 0.001), HUE.black);
  for (const x of [-0.011, 0.011]) digits(o, 5, { x, y: top - 0.06, z: D + 0.0046 }, 0.02, '#7ad0ff');
  o.add('matte', ring(0.0028, 0.0009, 8, 4).at({ rx: Q }).at({ x: 0.0225, y: top - 0.052, z: D + 0.0046 }), linear('#7ad0ff'), 0.5);
  return o.finish(d, lib, { reach: 0.3 });
}

/** A lit digit of seven strokes, `h` tall, on the plane it's put at. */
function digits(o, n, at, h, c) {
  const on = [0b1110111, 0b0010010, 0b1011101, 0b1011011, 0b0111010, 0b1101011, 0b1101111, 0b1010010, 0b1111111, 0b1111011][n];
  const [w, t] = [h * 0.5, h * 0.12];
  const bars = [[0, h / 2, w, t], [-w / 2, h / 4, t, h / 2], [w / 2, h / 4, t, h / 2], [0, 0, w, t], [-w / 2, -h / 4, t, h / 2], [w / 2, -h / 4, t, h / 2], [0, -h / 2, w, t]];
  bars.forEach(([x, y, a, b], i) => { if ((on >> (6 - i)) & 1) o.add('matte', card(-a * 0.45, a * 0.45, -b * 0.45, b * 0.45, 0).at({ x, y }).at(at), linear(c), 0.5); });
}

/** One bottle of the wine wall, its neck to +z, no more to it than four hundred can afford. */
function bottleRack(d, lib) {
  const o = new Item('bottle-rack');
  const n = seg(d, 9, 4);
  const lie = (s) => s.at({ rx: Q });
  o.add('bottle', lie(lathe(d ? [[0.03, 0], [0.0375, 0.006], [0.0375, 0.185], [0.03, 0.205], [0.015, 0.232], [0.0145, 0.25]] : [[0.0375, 0], [0.0375, 0.19], [0.015, 0.235]], n, { crease: 50 })), linear('#5a7a4a'));
  o.add('paint', lie(lathe(d ? [[0.0152, 0.236], [0.0155, 0.286], [0.0165, 0.29], [0.0165, 0.297], [0.013, 0.3], [0, 0.3]] : [[0.016, 0.233], [0.016, 0.298], [0, 0.3]], n, { crease: 40 })), 1);
  return o.finish(d, lib, { reach: 0.03, ground: false, floor: false });
}

// --- the safes --------------------------------------------------------------------------------------------------

function safeSteel(d, lib) {
  const o = new Item('safe-steel');
  const [X, Z, H] = [0.34, 0.27, 0.79];
  const C = linear('#23302c');
  const g = HUE.brass;
  const n = seg(d, 24, 12);
  const body = (w, h, r) => roundRect(w, h, r, seg(d, 5, 2)).map(([x, y]) => [x, y + H / 2 + 0.03]);
  // the box: thick walls round a door sunk in them
  o.add('paint', cutout(body(X * 2, H - 0.06, 0.035), Z * 2 - 0.02, { ease: 0.012, crease: 50 }).at({ z: -Z }), C);
  o.add('paint', cutout(body(X * 2 - 0.1, H - 0.16, 0.02), 0.02, { ease: 0.006 }).at({ z: Z - 0.024 }), dim(C, 1.15));
  o.add('satin', cutout(body(X * 2 - 0.085, H - 0.145, 0.022), 0.0035, { ease: 0.001 }).at({ z: Z - 0.0215 }), HUE.steel);
  // gilt lines round the door and the body, as they were painted on
  const line = (w, h, r, z, t = 0.0016) => o.add('metal', tube(body(w, h, r).map(([x, y]) => [x, y, z]), t, 4, { closed: true }), g);
  line(X * 2 - 0.15, H - 0.21, 0.02, Z - 0.004);
  line(X * 2 - 0.17, H - 0.23, 0.03, Z - 0.004, 0.0008);
  // hinges, ball ended
  for (const y of [0.2, H - 0.14]) {
    o.add('metal', [rod([-X + 0.028, y - 0.045, Z + 0.004], [-X + 0.028, y + 0.045, Z + 0.004], 0.012, seg(d, 14, 7)), ...[-1, 1].map((s) => ball(0.013, seg(d, 14, 7), seg(d, 8, 5)).at({ x: -X + 0.028, y: y + s * 0.05, z: Z + 0.004 })), slab(-X + 0.03, -X + 0.1, y - 0.03, y + 0.03, Z - 0.005, Z + 0.002, 0.002)], g);
  }
  // the dial: its numbers round it, a fluted knob in the middle
  const dy = 0.53;
  const [u0, v0, u1, v1] = print('dial');
  const face = lathe([[0.056, 0.0], [0, 0.0]], n);
  face.t = [];
  for (let i = 0; i < face.p.length; i += 3) face.t.push(lerp(u0, u1, 0.5 + face.p[i] / 0.112), lerp(v0, v1, 0.5 + face.p[i + 2] / 0.112));
  const at = (s, y) => s.at({ rx: Q }).at({ y, z: Z - 0.004 });
  o.add('metal', at(lathe([[0.072, 0], [0.074, 0.006], [0.068, 0.014], [0.058, 0.016], [0.056, 0.013]], seg(d, 34, 14), { crease: 40 }), dy), g);
  o.add('sheet', at(face.at({ y: 0.0135 }), dy), 1);
  const flute = seg(d, 40, 14);
  o.add('metal', at(lathe([[0.024, 0.014], [0.026, 0.018], [0.0235, 0.04], [0.02, 0.043], [0, 0.043]], flute, { crease: 40 }).map(([x, y, z]) => { const a = Math.atan2(x, z); const k = y < 0.041 ? 1 + 0.05 * Math.sign(Math.cos(a * 20)) : 1; return [x * k, y, z * k]; }), dy), g);
  o.add('metal', slab(-0.003, 0.003, dy + 0.078, dy + 0.092, Z - 0.004, Z + 0.004, 0.001), g);
  // the handle: a hub with five balled spokes
  const hy = 0.33;
  o.add('metal', at(lathe([[0.036, 0], [0.036, 0.006], [0.022, 0.01], [0.017, 0.028], [0.022, 0.034], [0.024, 0.046], [0.016, 0.056], [0, 0.058]], n, { crease: 40 }), hy), g);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.2;
    const p = (r) => [Math.sin(a) * r, hy + Math.cos(a) * r, Z + 0.036];
    o.add('metal', [tube([p(0.015), p(0.05), p(0.085)], (t) => lerp(0.0065, 0.0052, t), seg(d, 10, 6)), ball(0.0115, seg(d, 14, 7), seg(d, 9, 5)).at({ x: p(0.09)[0], y: p(0.09)[1], z: p(0.09)[2] })], g);
  }
  // the maker's plate, the feet
  o.add('metal', loft(rectPlan(0.2, 0.04, 0.008, 3, 1), [[0, 0], [0, 0.002], [0.0015, 0.003]], { rings: 1 }).at({ rx: Q }).at({ y: H - 0.115, z: Z - 0.004 }), g);
  for (const x of [-0.27, 0.27]) for (const z of [-0.2, 0.2]) o.add('metal', lathe([[0.028, 0], [0.032, 0.006], [0.032, 0.018], [0.022, 0.026], [0.022, 0.034]], n).at({ x, z }), HUE.iron);
  // on it, the evening's winnings
  o.place('chips', { x: -0.17, y: H, z: 0.05 });
  o.place('book-stack', { x: 0.14, y: H, z: -0.03, ry: -0.3 });
  return o.finish(d, lib, { reach: 0.2 });
}

/** A bank vault's round door let into the wall: 2 m of steel, its bolts, its wheel. */
function safeVault(d, lib) {
  const o = new Item('safe-vault');
  const y = 1.1;
  const n = seg(d, 72, 30);
  const at = (s) => s.at({ rx: Q }).at({ y });
  const st = HUE.steel;
  // the surround: a square of brushed steel, bolted, stepping in to the round
  o.add('satin', slab(-1.0, 1.0, 0.06, 2.18, -0.1, 0.02, 0.006), dim(st, 0.42));
  o.add('satin', at(lathe([[0.985, 0.018], [0.985, 0.05], [0.965, 0.066], [0.89, 0.07], [0.88, 0.06], [0.865, 0.022]], n, { crease: 30 })), dim(st, 0.8));
  const bolts = seg(d, 24, 16);
  for (let i = 0; i < bolts; i++) { const a = ((i + 0.5) / bolts) * TAU; o.add('metal', at(lathe([[0.017, 0.069], [0.017, 0.077], [0.011, 0.083], [0, 0.084]], seg(d, 12, 6)).at({ x: Math.sin(a) * 0.927, z: Math.cos(a) * 0.927 })), st); }
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.add('metal', at(lathe([[0.024, 0.02], [0.024, 0.026], [0.014, 0.034], [0, 0.035]], 6, { crease: 10 }).at({ x: sx * 0.93, z: sy * 0.985 })), st);
  // the door: stepped plates, a ring of polish, a brass ring
  o.add('satin', at(lathe([[0.86, 0.0], [0.86, 0.082], [0.845, 0.095], [0.76, 0.1], [0.75, 0.088], [0.7, 0.088], [0.69, 0.108], [0.4, 0.114], [0.39, 0.126], [0.0, 0.128]], n, { crease: 30 })), dim(st, 0.9));
  o.add('metal', at(ring(0.725, 0.012, n, seg(d, 10, 6)).at({ y: 0.092 })), HUE.brass);
  o.add('metal', at(ring(0.395, 0.007, n, seg(d, 8, 5)).at({ y: 0.12 })), HUE.brass);
  // the bolts run out round its edge from their brass collars
  const rods = seg(d, 16, 12);
  for (let i = 0; i < rods; i++) {
    const a = ((i + 0.5) / rods) * TAU;
    const p = (r, h) => [Math.sin(a) * r, h, Math.cos(a) * r];
    o.add('metal', at(tube([p(0.44, 0.132), p(0.675, 0.132)], 0.019, seg(d, 14, 7))), st);
    for (const r of [0.47, 0.64]) o.add('metal', at(tube([p(r - 0.016, 0.132), p(r + 0.016, 0.132)], 0.0255, seg(d, 14, 7))), HUE.brass);
  }
  // the wheel: a rim of steel, five spokes, a brass hub; the dial above it, the time lock's window
  o.add('metal', at(lathe([[0.075, 0.126], [0.075, 0.134], [0.05, 0.142], [0.04, 0.19], [0.055, 0.2], [0.055, 0.226], [0.03, 0.238], [0, 0.24]], seg(d, 30, 14), { crease: 35 })), HUE.brass);
  o.add('metal', at(ring(0.255, 0.0165, seg(d, 56, 22), seg(d, 12, 6)).at({ y: 0.213 })), HUE.chrome);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.35;
    const p = (r) => [Math.sin(a) * r, 0.213, Math.cos(a) * r];
    o.add('metal', at(tube([p(0.04), p(0.15), p(0.25)], (t) => lerp(0.015, 0.0105, t), seg(d, 10, 6))), HUE.chrome);
    o.add('metal', at(tube([p(0.262), p(0.33)], (t) => lerp(0.011, 0.014, t), seg(d, 10, 6))), HUE.chrome);
    o.add('metal', at(ball(0.0185, seg(d, 12, 7), seg(d, 8, 5)).at({ x: p(0.335)[0], y: 0.213, z: p(0.335)[2] })), HUE.brass);
  }
  // (its hinge: two knuckles on the left, as thick as a leg)
  for (const s of [-1, 1]) {
    o.add('satin', slab(-0.99, -0.72, y + s * 0.42 - 0.075, y + s * 0.42 + 0.075, 0.07, 0.118, 0.012), dim(st, 0.75));
    o.add('metal', lathe([[0.05, -0.1], [0.055, -0.095], [0.055, 0.095], [0.05, 0.1], [0.03, 0.115], [0, 0.118]], seg(d, 24, 12), { crease: 35 }).at({ x: -0.945, y: y + s * 0.42, z: 0.11 }), st);
    o.add('metal', [-0.8, -0.75].map((x) => lathe([[0.012, 0], [0.012, 0.006], [0, 0.009]], 6, { crease: 10 }).at({ rx: Q }).at({ x, y: y + s * 0.42, z: 0.118 })), st);
  }
  const [u0, v0, u1, v1] = print('dial');
  const face = lathe([[0.06, 0], [0, 0]], seg(d, 28, 14));
  face.t = [];
  for (let i = 0; i < face.p.length; i += 3) face.t.push(lerp(u0, u1, 0.5 + face.p[i] / 0.12), lerp(v0, v1, 0.5 + face.p[i + 2] / 0.12));
  const dialAt = (s) => s.at({ rx: Q }).at({ y: y + 0.335, z: 0.126 });
  o.add('metal', dialAt(lathe([[0.078, 0], [0.078, 0.008], [0.07, 0.018], [0.06, 0.018], [0.06, 0.014]], seg(d, 34, 16), { crease: 40 })), HUE.brass);
  o.add('sheet', dialAt(face.at({ y: 0.0145 })), 1);
  o.add('metal', dialAt(lathe([[0.022, 0.015], [0.024, 0.02], [0.021, 0.04], [0, 0.043]], seg(d, 20, 10), { crease: 40 })), HUE.brass);
  return o.finish(d, lib, { reach: 0.2 });
}

// --- the trophies --------------------------------------------------------------------------------------------------

function trophyCase(d, lib) {
  const o = new Item('trophy-case');
  const [X, Z] = [0.7, 0.25];
  const lamp = linear('#ffd9a4');
  // a walnut base with two doors, a cornice, four brass corner posts
  o.add('walnut', [slab(-X + 0.02, X - 0.02, 0, 0.07, -Z, Z - 0.03, 0.002), slab(-X, X, 0.07, 0.4, -Z, Z - 0.022, 0.003), slab(-X - 0.015, X + 0.015, 0.4, 0.43, -Z, Z + 0.012, 0.007)]);
  for (const s of [0, 1]) {
    o.add('walnut', front(s ? 0.003 : -X + 0.004, s ? X - 0.004 : -0.003, 0.078, 0.392, { style: 'raised', t: 0.02, rail: 0.05 }).map((q) => q.at({ z: Z - 0.022 })));
    o.add('metal', knob(0.011, seg(d, 14, 8)).at({ x: s ? 0.03 : -0.03, y: 0.25, z: Z - 0.002 }), HUE.brass);
  }
  o.add('walnut', loft(rectPlan(X * 2 + 0.03, Z * 2 + 0.012, 0.004, 1, 1), [[0.03, 1.88], [0.03, 1.915], [0.015, 1.93], [0.015, 1.95], [0, 1.965], [0, 1.99], [0.006, 2.0]], { rings: 1, bottom: true, crease: 30 }).at({ z: 0.0 }));
  for (const x of [-X + 0.02, X - 0.02]) for (const z of [-Z + 0.02, Z - 0.02]) o.add('metal', slab(x - 0.007, x + 0.007, 0.43, 1.88, z - 0.007, z + 0.007, 0.0015), HUE.brass);
  // the glass, its back a dark velvet
  o.add('velvet', card(-X + 0.02, X - 0.02, 0.43, 1.88, -Z + 0.016), linear('#12222e'));
  o.add('glass', [card(-X + 0.027, X - 0.027, 0.435, 1.88, Z - 0.02), card(-Z + 0.027, Z - 0.027, 0.435, 1.88, 0).at({ ry: Q }).at({ x: X - 0.02 }), card(-Z + 0.027, Z - 0.027, 0.435, 1.88, 0).at({ ry: -Q }).at({ x: -X + 0.02 })], linear('#e6f0ee'));
  o.add('metal', [slab(-0.004, 0.004, 0.435, 1.88, Z - 0.022, Z - 0.014, 0.001), ...pull(0.12, { r: 0.004, out: 0.02, up: true }).map((s) => s.at({ x: 0.022, y: 1.1, z: Z - 0.018 }))], HUE.brass);
  const shelves = [0.86, 1.23, 1.57];
  for (const y of shelves) {
    o.add('glass', slab(-X + 0.022, X - 0.022, y - 0.008, y, -Z + 0.02, Z - 0.03, 0.001), linear('#dfeee8'));
    o.add('matte', slab(-X + 0.03, X - 0.03, y - 0.014, y - 0.009, -Z + 0.019, -Z + 0.026, 0), lamp, 0.55);
    for (const x of [-X + 0.03, X - 0.03]) for (const z of [-0.17, 0.16]) o.add('metal', slab(x - 0.01, x + 0.01, y - 0.013, y - 0.008, z - 0.008, z + 0.008, 0.001), HUE.brass);
  }
  for (let i = 0; i < 4; i++) o.add('matte', disc(0.022, 0, seg(d, 16, 8)).flip().at({ x: -0.48 + i * 0.32, y: 1.878, z: 0.05 }), HUE.lamp, 0.8);
  // what's been won: cups, a crystal star, medals, a run of chips, the hand that did it
  o.place('cup', { x: 0, y: 0.43, z: -0.02, s: 1.25 });
  o.place('cup', { x: -0.42, y: 0.43, z: 0, s: 0.85, ry: 0.2 });
  o.place('cup', { x: 0.42, y: 0.43, z: 0, s: 0.85, ry: -0.2 });
  o.place('horse', { x: -0.36, y: 0.86, z: 0, ry: 0.4, s: 0.9 });
  o.place('cup', { x: 0.42, y: 0.86, z: 0, s: 0.72 });
  o.place('chips', { x: 0.42, y: 1.23, z: 0.02 });
  o.place('chips', { x: 0.28, y: 1.23, z: -0.06, ry: 2 });
  o.place('cup', { x: -0.45, y: 1.23, z: 0, s: 0.62 });
  o.place('cup', { x: 0.45, y: 1.57, z: 0, s: 0.68 });
  o.place('cup', { x: -0.45, y: 1.57, z: 0, s: 0.68 });
  // the royal flush framed on a stand
  const easel = (s, x, y) => s.at({ rx: -0.18 }).at({ x, y, z: -0.02 });
  o.add('metal', easel([slab(-0.17, 0.17, 0.0, 0.012, -0.008, 0.012, 0.002), slab(-0.17, 0.17, 0.128, 0.14, -0.008, 0.012, 0.002), slab(-0.17, -0.158, 0.012, 0.128, -0.008, 0.012, 0.002), slab(0.158, 0.17, 0.012, 0.128, -0.008, 0.012, 0.002)].reduce((a, b) => { for (const k of ['p', 'n', 't', 'c', 'a']) if (a[k] && b[k]) a[k].push(...b[k]); return a; }), 0.04, 0.865), HUE.gold);
  o.add('sheet', easel(card(-0.158, 0.158, 0.012, 0.128, 0.002, print('cards')), 0.04, 0.865), 1);
  // a crystal star and an obelisk, a medal on its ribbon
  const star = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; const r = i % 2 ? 0.032 : 0.078; return [-Math.sin(a) * r, Math.cos(a) * r]; });
  o.add('nero', loft(rectPlan(0.1, 0.06, 0.004, 1, 1), [[0, 0], [0, 0.03], [0.004, 0.034]], { rings: 1 }).at({ x: -0.06, y: 1.23 }));
  o.add('crystal', cutout(star, 0.022, { ease: 0.005, crease: 10 }).at({ x: -0.06, y: 1.335, z: -0.011 }), HUE.white);
  o.add('nero', loft(rectPlan(0.09, 0.09, 0.004, 1, 1), [[0, 0], [0, 0.03], [0.004, 0.034]], { rings: 1 }).at({ x: -0.16, y: 1.57 }));
  o.add('crystal', loft((k) => rectPlan(0.06, 0.06, 0.001, 1, 1)(k), [[0, 0.034], [0.009, 0.17], [0.0295, 0.205]], { rings: 1, crease: 10 }).at({ x: -0.16, y: 1.57 }), HUE.white);
  for (const [x, c] of [[0.1, HUE.gold], [0.22, HUE.steel]]) {
    o.add('velvet', slab(x - 0.055, x + 0.055, 1.57, 1.575, -0.05, 0.06, 0.002), HUE.crimson);
    o.add('metal', lathe([[0.034, 0], [0.036, 0.002], [0.034, 0.005], [0.029, 0.0045], [0.028, 0.0035], [0, 0.0035]], seg(d, 26, 12)).at({ x, y: 1.575, z: 0.018 }), c);
    o.add('felt', [-1, 1].map((s) => box(0.017, 0.001, 0.062, 0).at({ ry: s * 0.32 }).at({ x: x + s * 0.011, y: 1.576, z: -0.03 })), linear('#1c3a8a'));
  }
  return o.finish(d, lib, { reach: 0.2 });
}

// --- the sculptures ----------------------------------------------------------------------------------------------------

/** A marble plinth, moulded at foot and head. */
function plinth(o, w, l, h, d, mat = 'marble') {
  o.add(mat, loft(rectPlan(w, l, 0.004, seg(d, 2, 1), 1), [[0, 0], [0, 0.1], [0.008, 0.108], [0.02, 0.112], [0.028, 0.128], [0.045, 0.14], [0.045, h - 0.12], [0.03, h - 0.105], [0.022, h - 0.09], [0.022, h - 0.07], [0.0, h - 0.055], [0, h - 0.006], [0.006, h]], { rings: 1, crease: 30 }));
}

async function sculptureBronze(d, lib, stage) {
  const o = new Item('sculpture-bronze');
  plinth(o, 1, 1, 0.9, d);
  o.add('metal', slab(-0.14, 0.14, 0.44, 0.52, 0.455, 0.459, 0.001), HUE.brass);
  const s = await scanned(stage, 'gothic_statue', { tris: d ? 9000 : 2000, pic: null, seams: 0.5 });
  // (scanned with the ground it stands on: brought over the plinth's middle)
  o.add('statue', s.at({ y: 0.9, z: 0.0 }), linear('#c89058'));
  return o.finish(d, lib, { reach: 0.25, rays: 32 });
}

/** The bull: head down, one hoof pawing, its tail up like a whip. Along x, its head to the right. */
function bull(p) {
  const z = Math.abs(p[2]);
  const q = [p[0], p[1], z];
  // the trunk: deep chest, hump over the shoulders, tucked flank, broad rump
  let v = egg(q, [0.2, 0.52, 0], [0.2, 0.185, 0.145]);
  v = melt(v, egg(q, [0.23, 0.63, 0], [0.16, 0.12, 0.085]), 0.07);
  v = melt(v, egg(q, [-0.02, 0.5, 0], [0.24, 0.15, 0.13]), 0.08);
  v = melt(v, egg(q, [-0.27, 0.53, 0], [0.17, 0.16, 0.13]), 0.08);
  v = melt(v, egg(q, [-0.3, 0.49, 0.075], [0.125, 0.15, 0.07]), 0.04);
  // the neck, thick and low, its crest and dewlap
  v = melt(v, limb(q, [0.3, 0.56, 0], [0.5, 0.45, 0], 0.135, 0.085), 0.07);
  v = melt(v, egg(q, [0.38, 0.42, 0], [0.14, 0.1, 0.028]), 0.05);
  // shoulders
  v = melt(v, egg(q, [0.24, 0.46, 0.105], [0.105, 0.16, 0.055]), 0.045);
  // the head: skull, muzzle, brow, cheeks
  let h = melt(egg(q, [0.555, 0.42, 0], [0.075, 0.085, 0.07]), limb(q, [0.58, 0.39, 0], [0.665, 0.275, 0], 0.057, 0.04), 0.04);
  h = melt(h, egg(q, [0.67, 0.265, 0.015], [0.034, 0.028, 0.034]), 0.02);
  h = melt(h, limb(q, [0.6, 0.455, 0], [0.585, 0.46, 0.055], 0.026, 0.02), 0.02);
  h = melt(h, egg(q, [0.545, 0.36, 0.04], [0.05, 0.055, 0.02]), 0.025);
  h = Math.max(h, 0.0095 - Math.hypot(q[0] - 0.703, q[1] - 0.262, q[2] - 0.019)); // nostrils
  h = Math.min(h, Math.hypot(q[0] - 0.616, q[1] - 0.4, q[2] - 0.052) - 0.0105); // eyes
  v = melt(v, h, 0.035);
  // horns, out and up and forward; ears under them
  const horn = Math.min(limb(q, [0.545, 0.48, 0.055], [0.54, 0.5, 0.125], 0.024, 0.021), limb(q, [0.54, 0.5, 0.125], [0.575, 0.555, 0.165], 0.021, 0.013), limb(q, [0.575, 0.555, 0.165], [0.625, 0.615, 0.165], 0.013, 0.004));
  v = melt(v, horn, 0.012);
  v = melt(v, egg(q, [0.515, 0.445, 0.115], [0.018, 0.022, 0.042]), 0.014);
  // legs: each its own pose (left z > 0, right z < 0)
  const leg = (hip, knee, hock, hoof, r) => melt(melt(limb(p, hip, knee, r[0], r[1]), limb(p, knee, hock, r[1], r[2]), 0.02), limb(p, hock, hoof, r[2] * 1.06, r[2] * 1.12), 0.012);
  const foot = (a, dx = 0.018) => egg(p, [a[0] + dx, a[1] + 0.002, a[2]], [0.037, 0.026, 0.029]);
  const four = [
    [[0.27, 0.4, 0.085], [0.32, 0.24, 0.09], [0.3, 0.12, 0.09], [0.33, 0.03, 0.09], [0.07, 0.042, 0.026]],
    [[0.24, 0.4, -0.085], [0.36, 0.3, -0.09], [0.3, 0.2, -0.09], [0.235, 0.16, -0.09], [0.068, 0.042, 0.026]],
    [[-0.32, 0.42, 0.085], [-0.29, 0.26, 0.095], [-0.42, 0.15, 0.095], [-0.45, 0.03, 0.095], [0.1, 0.055, 0.028]],
    [[-0.3, 0.42, -0.085], [-0.16, 0.27, -0.095], [-0.24, 0.14, -0.095], [-0.21, 0.03, -0.095], [0.1, 0.055, 0.028]],
  ];
  for (const [a, b, c, e, r] of four) {
    v = melt(v, leg(a, b, c, e, r), 0.05);
    v = melt(v, foot(e), 0.01);
  }
  // the tail, up and over
  const t = [[-0.42, 0.6, 0], [-0.52, 0.68, 0.01], [-0.56, 0.79, 0.03], [-0.5, 0.87, 0.05], [-0.42, 0.85, 0.055]];
  for (let i = 0; i + 1 < t.length; i++) v = melt(v, limb(p, t[i], t[i + 1], 0.021 - i * 0.003, 0.018 - i * 0.003), 0.012);
  v = melt(v, limb(p, [-0.42, 0.85, 0.055], [-0.35, 0.78, 0.05], 0.022, 0.008), 0.015);
  // muscle and hide: folds at the neck, ribs, a chased surface
  v += 0.0035 * Math.sin(q[0] * 62 + q[1] * 20) * smooth(0.2, 0.34, q[0]) * smooth(0.52, 0.42, q[0]) * smooth(0.38, 0.5, q[1]);
  v += 0.0022 * Math.sin(q[0] * 88 - q[1] * 26) * smooth(0.12, 0.02, q[0]) * smooth(-0.16, -0.05, q[0]) * smooth(0.66, 0.5, q[1]);
  return v + 0.0009 * noise(p[0] * 40, p[1] * 40, p[2] * 40);
}

function sculptureGold(d, lib) {
  const o = new Item('sculpture-gold');
  plinth(o, 1, 0.8, 0.9, d, 'nero');
  const at = { x: -0.06, y: 0.93, z: 0 };
  o.add('metal', carve(bull, [-0.64, -0.03, -0.24], [0.76, 0.94, 0.24], d ? 0.0145 : 0.031).at(at), HUE.gold);
  o.add('metal', loft(rectPlan(1.0, 0.36, 0.05, seg(d, 5, 2), 1), [[0, 0.9], [0, 0.918], [0.01, 0.934]], { rings: 1, crease: 40 }).map(([x, y, z]) => [x * 0.97, y + (y > 0.93 ? 0.006 * noise(x * 14, z * 14) : 0), z]), HUE.gold);
  o.add('metal', slab(-0.13, 0.13, 0.46, 0.53, 0.355, 0.359, 0.001), HUE.brass);
  return o.finish(d, lib, { reach: 0.2, rays: 32 });
}

// --- the neon ------------------------------------------------------------------------------------------------------------

/** JACKPOT, each letter the strokes a glass bender makes it of, in a box 1 high. */
const LETTERS = [
  { w: 0.52, s: [[[0.14, 1], [0.52, 1], [0.52, 0.28], [0.45, 0.08], [0.27, 0], [0.09, 0.07], [0.0, 0.26]]] },
  { w: 0.66, s: [[[0, 0], [0.33, 1], [0.66, 0]], [[0.13, 0.34], [0.53, 0.34]]] },
  { w: 0.6, s: [[[0.6, 0.8], [0.5, 0.94], [0.31, 1], [0.12, 0.93], [0.0, 0.7], [0, 0.3], [0.12, 0.07], [0.31, 0], [0.5, 0.06], [0.6, 0.2]]] },
  { w: 0.58, s: [[[0, 1], [0, 0]], [[0.56, 1], [0.06, 0.5], [0.58, 0]]] },
  { w: 0.56, s: [[[0, 0], [0, 1], [0.32, 1], [0.5, 0.93], [0.56, 0.74], [0.5, 0.54], [0.32, 0.46], [0.07, 0.46]]] },
  { w: 0.66, s: [[[0.33, 1], [0.12, 0.92], [0, 0.68], [0, 0.32], [0.12, 0.08], [0.33, 0], [0.54, 0.08], [0.66, 0.32], [0.66, 0.68], [0.54, 0.92], [0.37, 0.998]]] },
  { w: 0.6, s: [[[0, 1], [0.6, 1]], [[0.3, 0.93], [0.3, 0]]] },
];

function neonSign(d, lib) {
  const o = new Item('neon-sign');
  // (high enough to clear the wine wall's top)
  const [X, y0, y1] = [1.1, 2.7, 3.34];
  const n = seg(d, 8, 5);
  // a black board on four standoffs, a lit line of glass round it
  o.add('paint', slab(-X, X, y0, y1, 0.02, 0.038, 0.004), linear('#0a0709'));
  for (const s of [-1, 1]) for (const y of [y0 + 0.05, y1 - 0.05]) o.add('metal', lathe([[0.012, 0], [0.012, 0.04], [0.014, 0.041], [0.014, 0.046], [0, 0.048]], seg(d, 14, 7)).at({ rx: Q }).at({ x: s * (X - 0.05), y }), HUE.chrome);
  const pink = linear('#ff2580');
  const blue = linear('#28b4ff');
  const bend = (pts) => {
    // straight runs with round corners, as heated glass bends
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 1; i + 1 < pts.length; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
      const near = (p) => { const l = Math.hypot(p[0] - b[0], p[1] - b[1]); const k = Math.min(0.45, 0.03 / l); return [lerp(b[0], p[0], k), lerp(b[1], p[1], k), b[2]]; };
      const [p, q] = [near(a), near(c)];
      for (const t of d ? [0, 0.33, 0.67, 1] : [0, 1]) out.push([0, 1].map((k) => (1 - t) ** 2 * p[k] + 2 * t * (1 - t) * b[k] + t * t * q[k]).concat(b[2]));
    }
    out.push(pts.at(-1));
    return out;
  };
  const glass = (pts, r, c, g) => {
    const path = bend(pts);
    o.add('matte', tube(path, r, n), c, g);
    // where it's held off the board, and the blacked-out ends that turn back into it
    for (const e of [path[0], path.at(-1)]) {
      o.add('matte', rod([e[0], e[1], 0.036], [e[0], e[1], e[2]], r * 1.15, n), HUE.ink);
      o.add('matte', ball(r * 1.2, n, 5).at({ x: e[0], y: e[1], z: e[2] }), HUE.ink);
    }
  };
  const h = 0.35;
  const gap = 0.078;
  const wide = LETTERS.reduce((s, l) => s + l.w * h, 0) + gap * (LETTERS.length - 1);
  let x = -wide / 2;
  for (const l of LETTERS) {
    for (const s of l.s) {
      glass(s.map(([a, b]) => [x + a * h, y0 + 0.145 + b * h, 0.075]), 0.0095, pink, 0.62);
    }
    x += l.w * h + gap;
  }
  const f = 0.045;
  glass([[-0.05, y0 + f, 0.062], [-X + f, y0 + f, 0.062], [-X + f, y1 - f, 0.062], [X - f, y1 - f, 0.062], [X - f, y0 + f, 0.062], [0.05, y0 + f, 0.062]], 0.0065, blue, 0.5);
  // the transformer's box on top and its cord
  o.add('paint', slab(-0.12, 0.12, y1, y1 + 0.05, 0.004, 0.05, 0.004), HUE.ink);
  return o.finish(d, lib, { reach: 0.1, ground: false, floor: false });
}

// --- the telescope -----------------------------------------------------------------------------------------------------------

function telescope(d, lib) {
  const o = new Item('telescope-brass');
  const g = HUE.brass;
  const n = seg(d, 28, 12);
  const head = 1.12;
  // three walnut legs of two staves each, joined by a chain at the knee and shod in brass
  const feet = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI;
    const at = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    const side = [Math.cos(a), 0, -Math.sin(a)];
    const off = (p, k) => p.map((v, q) => v + side[q] * k);
    for (const k of [-1, 1]) o.add('walnut', sweep([off(at(0.052, head - 0.03), k * 0.026), off(at(0.2, 0.56), k * 0.021)], () => roundRect(0.016, 0.026, 0.003, 1), { fixed: true, crease: 35 }), 1.05);
    o.add('walnut', sweep([at(0.165, 0.68), at(0.328, 0.05)], () => roundRect(0.024, 0.024, 0.003, 1), { fixed: true, crease: 35 }), 1.05);
    o.add('metal', [tube([at(0.324, 0.065), at(0.336, 0.02), at(0.34, 0)], (t) => lerp(0.015, 0.003, t), seg(d, 12, 6)), sweep([at(0.186, 0.605), at(0.205, 0.535)], () => roundRect(0.068, 0.034, 0.004, 1), { fixed: true, crease: 35 }), tube([off(at(0.196, 0.57), -0.05), off(at(0.196, 0.57), 0.05)], 0.006, seg(d, 10, 6)), ball(0.011, 10, 6).at({ x: off(at(0.196, 0.57), 0.053)[0], y: 0.57, z: off(at(0.196, 0.57), 0.053)[2] })], g);
    o.add('metal', tube([off(at(0.056, head - 0.03), -0.042), off(at(0.056, head - 0.03), 0.042)], 0.008, seg(d, 10, 6)), g);
    feet.push(at(0.19, 0.6));
  }
  for (const p of feet) o.add('metal', tube(curve([p, [p[0] * 0.5, 0.545, p[2] * 0.5], [0, 0.53, 0]], seg(d, 5, 2)), 0.0028, 5), g);
  o.add('metal', ring(0.014, 0.003, 14, 5).at({ y: 0.53 }), g);
  // the head: a turned hub, a fork, the pinion that tilts it
  o.add('metal', lathe([[0.02, head - 0.09], [0.05, head - 0.08], [0.06, head - 0.05], [0.06, head - 0.015], [0.045, head], [0.026, head + 0.01], [0.02, head + 0.035], [0.027, head + 0.05], [0.03, head + 0.07], [0, head + 0.072]], n, { crease: 40 }), g);
  for (const s of [-1, 1]) o.add('metal', sweep([[s * 0.012, head + 0.065, 0], [s * 0.05, head + 0.09, 0], [s * 0.056, head + 0.15, 0]], () => roundRect(0.03, 0.01, 0.003, 1), { fixed: true, up: [0, 0, 1], crease: 40 }), g);
  // the tube, tipped at the sky: drawn along +z, then tilted about the fork
  const y = head + 0.142;
  const tilt = (s) => s.at({ rx: -0.42 }).at({ y });
  const along = (rows, c = g, mat = 'metal', at = {}) => o.add(mat, tilt(lathe(rows, n, { crease: 40 }).at({ rx: Q }).at(at)), c);
  along([[0.0, -0.32], [0.02, -0.32], [0.022, -0.31], [0.022, -0.22], [0.03, -0.215], [0.03, -0.2], [0.038, -0.195], [0.0385, -0.18], [0.036, -0.175], [0.036, 0.44], [0.0385, 0.445], [0.0385, 0.46], [0.044, 0.465], [0.0445, 0.47], [0.0445, 0.6], [0.047, 0.603], [0.047, 0.612], [0.0405, 0.612], [0.0405, 0.5]]);
  along([[0.0364, -0.02], [0.0385, -0.017], [0.0385, 0.017], [0.0364, 0.02]]);
  // (a sleeve of leather round its middle, the eyepiece, the lens)
  along([[0.0365, 0.05], [0.0378, 0.053], [0.0378, 0.3], [0.0365, 0.303]], HUE.cognac, 'leather');
  along([[0, -0.4], [0.011, -0.4], [0.017, -0.396], [0.018, -0.385], [0.013, -0.376], [0.0125, -0.32]], HUE.ink, 'paint');
  o.add('smoke', tilt(disc(0.0405, 0, n).at({ rx: Q }).at({ z: 0.585 })), linear('#1a2440'));
  // the finder on two rings, the focusing wheel
  along([[0, -0.2], [0.0085, -0.2], [0.0085, 0.02], [0.012, 0.025], [0.012, 0.055], [0.01, 0.055], [0.01, 0.045]], g, 'metal', { y: 0.062 });
  for (const z of [-0.15, 0.0]) o.add('metal', tilt(rod([0, 0.035, z], [0, 0.056, z], 0.004, 6)), g);
  for (const s of [-1, 1]) o.add('metal', [tilt(rod([0, -0.012, -0.25], [s * 0.044, -0.012, -0.25], 0.004, 6)), tilt(lathe([[0.013, 0], [0.0145, 0.002], [0.0145, 0.009], [0.012, 0.012], [0, 0.012]], n, { crease: 40 }).at({ rz: -s * Q }).at({ x: s * 0.042, y: -0.012, z: -0.25 }))], g);
  for (const s of [-1, 1]) o.add('metal', lathe([[0.013, 0], [0.015, 0.003], [0.015, 0.012], [0.01, 0.018], [0, 0.019]], n, { crease: 40 }).at({ rz: -s * Q }).at({ x: s * 0.058, y }), g);
  return o.finish(d, lib, { reach: 0.15 });
}

// --- the grills -----------------------------------------------------------------------------------------------------------------

function grillKettle(d, lib) {
  const o = new Item('grill-kettle');
  const n = seg(d, 44, 18);
  const E = linear('#0c0c0d');
  const S = HUE.steel;
  const cy = 0.72;
  const bowl = (t) => [Math.cos(t) * 0.27, cy + Math.sin(t) * 0.235];
  o.add('paint', lathe([[0.03, cy - 0.234], ...steps(seg(d, 10, 5), (t) => bowl(-Q + 0.15 + t * (Q - 0.15))), [0.278, cy + 0.002], [0.279, cy + 0.008], [0.272, cy + 0.01], [0.262, cy + 0.004]], n, { crease: 60 }), E);
  o.add('paint', lathe([[0.27, cy + 0.012], [0.281, cy + 0.014], [0.281, cy + 0.024], ...steps(seg(d, 10, 5), (t) => { const [x, y] = bowl(0.1 + t * (Q - 0.1)); return [x * 0.995, y + 0.01]; })], n, { crease: 60 }), E);
  // a line of light steel where they meet
  o.add('metal', ring(0.279, 0.0035, n, 5).at({ y: cy + 0.011 }), S);
  // handles of wood on steel brackets; the vent; the thermometer
  const grip = (at) => { o.add('metal', [-1, 1].map((s) => at(tube(curve([[s * 0.062, 0, 0], [s * 0.062, 0.03, 0.006], [s * 0.06, 0.05, 0.01]], 3), 0.0045, 6))), S); o.add('oak', at(tube([[-0.075, 0.052, 0.01], [-0.03, 0.054, 0.01], [0.03, 0.054, 0.01], [0.075, 0.052, 0.01]], (t) => 0.0125 + 0.003 * Math.sin(t * Math.PI), seg(d, 12, 6))), 0.8); };
  grip((s) => s.at({ y: cy + 0.243 }));
  for (const k of [-1, 1]) grip((s) => s.at({ rx: Q }).at({ z: 0.268, y: cy - 0.03 }).at({ ry: k * Q }));
  const slope = (s, a, up) => s.at({ rx: up }).at({ y: cy + 0.01 + 0.235 * Math.sin(Q - up), z: 0.27 * Math.cos(Q - up) }).at({ ry: a });
  o.add('metal', slope(lathe([[0.034, 0], [0.034, 0.004], [0.008, 0.005], [0.006, 0.012], [0, 0.013]], n > 20 ? 24 : 12, { crease: 40 }), 2.5, 0.6), S);
  for (let i = 0; i < 3; i++) o.add('matte', slope(disc(0.0075, 0.0056, 8).at({ x: Math.sin(i * 2.1) * 0.021, z: Math.cos(i * 2.1) * 0.021 }), 2.5, 0.6), HUE.black);
  o.add('metal', slope(lathe([[0.034, 0], [0.036, 0.004], [0.034, 0.012], [0.03, 0.012], [0.03, 0.009]], n > 20 ? 24 : 12), 0.0, 0.75), S);
  const [u0, v0, u1, v1] = print('gauge');
  const face = disc(0.031, 0.0092, seg(d, 24, 12));
  face.t = [];
  for (let i = 0; i < face.p.length; i += 3) face.t.push(lerp(u0, u1, 0.5 + face.p[i] / 0.062), lerp(v0, v1, 0.5 + face.p[i + 2] / 0.062));
  o.add('sheet', slope(face, 0.0, 0.75), 1);
  // three legs, two of them on wheels; the shelf between them, the ash pan under the bowl
  const legs = [[0.0, 0.3, 0.0], [2.25, 0.29, 0.075], [-2.25, 0.29, 0.075]];
  for (const [a, r, y] of legs) o.add('metal', tube([[Math.sin(a) * 0.17, cy - 0.17, Math.cos(a) * 0.17], [Math.sin(a) * r, y, Math.cos(a) * r]], 0.011, seg(d, 12, 6)), S);
  o.add('matte', lathe([[0, 0], [0.013, 0], [0.014, 0.03]], 12).at({ z: 0.3 }), HUE.ink);
  const ax = Math.sin(2.25) * 0.29;
  const az = Math.cos(2.25) * 0.29;
  o.add('metal', rod([-ax - 0.035, 0.08, az], [ax + 0.035, 0.08, az], 0.006, 8), S);
  for (const s of [-1, 1]) {
    const w = (q) => q.at({ rz: Q }).at({ x: s * (ax + 0.03), y: 0.08, z: az });
    o.add('matte', w(lathe([[0.06, -0.016], [0.078, -0.014], [0.08, 0], [0.078, 0.014], [0.06, 0.016]], n)), HUE.ink);
    o.add('paint', w(lathe([[0, -0.012], [0.06, -0.011], [0.06, 0.011], [0, 0.012]], n, { crease: 30 })), HUE.char);
    o.add('metal', w(lathe([[0.02, -0.018], [0.02, 0.018]], 14)), S);
  }
  const tri = legs.map(([a, r]) => [Math.sin(a) * (r - 0.045), 0.24, Math.cos(a) * (r - 0.045)]);
  o.add('metal', tube(tri, 0.005, 6, { closed: true }), S);
  for (let i = 1; i < seg(d, 9, 5); i++) { const t = i / seg(d, 9, 5); const z = lerp(tri[1][2], tri[0][2], t); const x = lerp(tri[1][0], 0, t); o.add('metal', rod([-x, 0.24, z], [x, 0.24, z], 0.0028, 4), S); }
  o.add('metal', lathe([[0.0, cy - 0.33], [0.11, cy - 0.33], [0.135, cy - 0.315], [0.14, cy - 0.3], [0.136, cy - 0.3], [0.13, cy - 0.312], [0, cy - 0.322]], n), S);
  o.add('metal', [0, 1, 2].map((i) => rod([Math.sin(i * 2.1) * 0.1, cy - 0.318, Math.cos(i * 2.1) * 0.1], [Math.sin(i * 2.1) * 0.1, cy - 0.2, Math.cos(i * 2.1) * 0.1], 0.004, 5)), S);
  // tongs hung on the leg's hook
  o.add('metal', [-1, 1].map((s) => tube(curve([[0.255, cy - 0.06, 0.12 + s * 0.004], [0.29, cy - 0.2, 0.13 + s * 0.012], [0.29, cy - 0.38, 0.13 + s * 0.02], [0.29, cy - 0.42, 0.13 + s * 0.006]], 3), 0.0045, 6)), S);
  return o.finish(d, lib, { reach: 0.2 });
}

/** The terrace's: a stone counter with a steel grill let into it, its hood up, a fridge and a sink. */
function grillOutdoor(d, lib) {
  const o = new Item('grill-outdoor');
  const [X, Z, top] = [1.24, 0.36, 0.9];
  const S = dim(HUE.steel, 0.6);
  const n = seg(d, 20, 9);
  const [g0, g1] = [-0.5, 0.34]; // the grill's run
  const [f0, f1] = [0.52, 1.08]; // the fridge's
  // the counter: dry stone under a slab of black marble
  // (a stone wall's courses lie level however narrow it is)
  o.add('stone', [[-X + 0.03, g0], [g1, f0], [f1, X - 0.03]].map(([a, b]) => boxMap(slab(a, b, 0.07, top - 0.035, -Z + 0.02, Z - 0.03, 0.004))));
  o.add('stone', [slab(g0, g1, 0.07, 0.56, -Z + 0.02, Z - 0.045, 0.002), slab(f0, f1, 0.07, top - 0.035, -Z + 0.02, -0.2, 0)]);
  o.add('matte', slab(-X + 0.05, X - 0.05, 0, 0.07, -Z + 0.04, Z - 0.07, 0), HUE.ink);
  o.add('nero', [slab(-X, g0, top - 0.035, top, -Z - 0.01, Z + 0.01, 0.004), slab(g1, X, top - 0.035, top, -Z - 0.01, Z + 0.01, 0.004), slab(g0, g1, top - 0.035, top, -Z - 0.01, -Z + 0.05, 0.004)]);
  // under the grill, two steel doors
  for (const s of [0, 1]) {
    const [a, b] = s ? [(g0 + g1) / 2 + 0.003, g1 - 0.006] : [g0 + 0.006, (g0 + g1) / 2 - 0.003];
    o.add('satin', slab(a, b, 0.09, 0.55, Z - 0.045, Z - 0.02, 0.003), S);
    o.add('metal', pull(0.26, { r: 0.007, out: 0.032, up: true, seg: seg(d, 10, 6) }).map((q) => q.at({ x: s ? a + 0.035 : b - 0.035, y: 0.36, z: Z - 0.02 })), HUE.chrome);
  }
  // the firebox: its panel of knobs, its sides, the pit
  o.add('satin', [slab(g0, g1, 0.57, 0.88, Z - 0.03, Z + 0.015, 0.006), slab(g0, g0 + 0.03, 0.62, 0.94, -Z + 0.05, Z - 0.03, 0.003), slab(g1 - 0.03, g1, 0.62, 0.94, -Z + 0.05, Z - 0.03, 0.003), slab(g0 + 0.03, g1 - 0.03, 0.62, 0.94, -Z + 0.05, -Z + 0.075, 0.002), slab(g0, g1, 0.88, 0.94, Z - 0.06, Z - 0.03, 0.004)], S);
  o.add('matte', [slab(g0 + 0.03, g1 - 0.03, 0.72, 0.73, -Z + 0.075, Z - 0.06, 0)], HUE.black);
  for (let i = 0; i < 5; i++) {
    const x = lerp(g0 + 0.1, g1 - 0.1, i / 4);
    o.add('metal', lathe([[0.034, 0], [0.034, 0.004], [0.026, 0.006], [0.0245, 0.03], [0.021, 0.034], [0, 0.034]], n, { crease: 35 }).at({ rx: Q }).at({ x, y: 0.73, z: Z + 0.015 }), HUE.chrome);
    o.add('matte', slab(x - 0.0015, x + 0.0015, 0.738, 0.75, Z + 0.049, Z + 0.0495, 0), linear('#d02020'));
    o.add('matte', ring(0.036, 0.0022, n, 4).at({ rx: Q }).at({ x, y: 0.73, z: Z + 0.016 }), linear('#ff7a2a'), 0.3);
  }
  // embers, flames, the grate, and dinner on it
  const rnd = rng(12);
  for (let i = 0; i < seg(d, 46, 16); i++) {
    const [x, z] = [lerp(g0 + 0.06, g1 - 0.06, rnd()), lerp(-Z + 0.11, Z - 0.1, rnd())];
    const c = seg(d, 7, 5);
    o.add('matte', ball(0.026 + rnd() * 0.012, c, 4, 0.7).map(([a, b, q]) => [a * (1 + 0.3 * noise(a * 50, i)), b, q * (1 + 0.3 * noise(q * 50, i, 3))]).at({ ry: rnd() * 6 }).at({ x, y: 0.745, z }), mixed(linear('#ff4a10'), HUE.ink, rnd() * 0.8), 0.26);
  }
  for (let i = 0; i < 4; i++) o.add('flame', flame(0.16, 0.17 + 0.03 * (i % 2), i).at({ x: lerp(g0 + 0.14, g1 - 0.14, i / 3), y: 0.755, z: -0.12 + (i % 2) * 0.16 }));
  const bars = seg(d, 30, 14);
  for (let i = 0; i < bars; i++) o.add('metal', rod([lerp(g0 + 0.045, g1 - 0.045, i / (bars - 1)), 0.905, -Z + 0.076], [lerp(g0 + 0.045, g1 - 0.045, i / (bars - 1)), 0.905, Z - 0.061], 0.0045, seg(d, 6, 4)), HUE.iron);
  for (const z of [-0.18, 0.12]) o.add('metal', rod([g0 + 0.03, 0.897, z], [g1 - 0.03, 0.897, z], 0.005, 5), HUE.iron);
  const steak = (x, z, ry, k) => {
    const m = seg(d, 24, 11);
    const plan = () => Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU; const r = 0.066 * (1 + 0.24 * Math.cos(a) + 0.1 * Math.sin(a * 2 + k)); return [Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.85]; });
    const s = loft(plan, [[0, 0], [0, 0.007], [0, 0.017], [0, 0.024]], { rings: seg(d, 4, 2), crease: 70 });
    s.paint(([a, b, c]) => { const bar = b > 0.02 ? smooth(0.35, 0.75, Math.sin((a + c) * 230)) : 0; return mixed(mixed(linear('#6a3420'), linear('#48200f'), 0.5 + 0.5 * noise(a * 60, c * 60, k)), linear('#120805'), bar * 0.85); });
    o.add('paint', s.at({ ry }).at({ x, y: 0.91, z }));
  };
  steak(-0.3, 0.08, 0.3, 1);
  steak(-0.1, 0.12, 1.9, 2);
  steak(-0.22, -0.13, -0.6, 3);
  for (let i = 0; i < 3; i++) {
    // corn, and skewers of peppers
    o.add('paint', tube([[0.05, 0.93, -0.16 + i * 0.056], [0.13, 0.932, -0.16 + i * 0.056], [0.2, 0.93, -0.165 + i * 0.058]], (t) => 0.021 * Math.sqrt(1 - (t * 2 - 1) ** 4 * 0.7), seg(d, 12, 6)).paint(([a, b, c]) => mixed(linear('#f0c030'), linear('#6a3a10'), smooth(0.2, 0.7, noise(a * 90, c * 90, i)))));
  }
  for (const [z, q] of [[0.1, 0], [0.17, 1]]) {
    o.add('metal', rod([0.02, 0.927, z], [0.29, 0.927, z], 0.0018, 4), S);
    ['#c0281c', '#e0a020', '#3a7a28', '#c0281c', '#e8d8b8', '#3a7a28', '#d06a20'].forEach((c, i) => o.add('paint', box(0.024, 0.03, 0.032, 0.006, d ? 2 : 1).at({ rx: i + q, ry: 0.3 }).at({ x: 0.05 + i * 0.029, y: 0.928, z }), linear(c)));
  }
  // the hood, up: a curved shell with a handle and a thermometer
  const hood = (u, v) => { const a = lerp(-0.25, 1.75, v); return [lerp(g0 + 0.004, g1 - 0.004, u), 0.985 + 0.27 * (1 - Math.cos(a)) * 0.95 + 0.02, -Z + 0.1 + 0.3 * Math.sin(a) - 0.03]; };
  const sh = grid(1, seg(d, 14, 6), hood);
  o.add('satin', [sh.outward(), grid(1, seg(d, 14, 6), (u, v) => { const p = hood(u, v); return [lerp(g0 + 0.012, g1 - 0.012, u), p[1] - 0.008, p[2] + 0.004]; }).outward().flip()], S);
  for (const s of [0, 1]) {
    const pts = steps(seg(d, 14, 6), (v) => hood(0, v)).map(([, y, z]) => [z, y]);
    o.add('satin', cutout(pts, 0.008, { ease: 0.001 }).outward().at({ ry: -Q }).at({ x: s ? g1 - 0.004 : g0 + 0.012 }), dim(S, 0.9));
  }
  const lip = hood(0, 1);
  o.add('metal', [rod([g0 + 0.1, lip[1] + 0.02, lip[2] + 0.045], [g1 - 0.1, lip[1] + 0.02, lip[2] + 0.045], 0.011, seg(d, 12, 6)), ...[g0 + 0.14, g1 - 0.14].map((x) => rod([x, lip[1] + 0.02, lip[2] + 0.045], [x, lip[1] - 0.004, lip[2] - 0.01], 0.007, 8))], HUE.chrome);
  // the fridge: a glass door, bottles lit behind it
  o.add('satin', [slab(f0, f1, 0.09, 0.125, Z - 0.05, Z - 0.018, 0.003), slab(f0, f1, 0.815, 0.85, Z - 0.05, Z - 0.018, 0.003), slab(f0, f0 + 0.04, 0.125, 0.815, Z - 0.05, Z - 0.018, 0.003), slab(f1 - 0.04, f1, 0.125, 0.815, Z - 0.05, Z - 0.018, 0.003)], S);
  o.add('glass', card(f0 + 0.04, f1 - 0.04, 0.125, 0.815, Z - 0.03), linear('#e6eef0'));
  o.add('matte', [slab(f0 + 0.01, f1 - 0.01, 0.09, 0.85, -0.2, -0.19, 0)], linear('#cfd4d8'));
  o.add('matte', slab(f0 + 0.06, f1 - 0.06, 0.835, 0.842, 0.1, 0.13, 0), HUE.white, 0.55);
  o.add('metal', pull(0.42, { r: 0.007, out: 0.03, up: true, seg: seg(d, 10, 6) }).map((q) => q.at({ x: f0 + 0.02, y: 0.5, z: Z - 0.018 })), HUE.chrome);
  for (const y of [0.13, 0.47]) {
    o.add('glass', slab(f0 + 0.02, f1 - 0.02, y - 0.006, y, -0.18, Z - 0.06, 0), linear('#dfeee8'));
    for (let i = 0; i < 5; i++) o.place(['bottle-white', 'bottle-tall', 'bottle-red', 'bottle-white', 'bottle-gin'][(i + (y > 0.3 ? 2 : 0)) % 5], { x: f0 + 0.09 + i * 0.095, y, z: 0.12 + (i % 2) * 0.05, s: 0.94 });
  }
  // the sink at the left, its tap; a board with what's next; a plate; tongs
  o.add('satin', basin(-1.1, -0.72, -0.18, 0.2, top + 0.0006, 0.14, { n: seg(d, 4, 2) }), S);
  o.add('metal', [lathe([[0.024, 0], [0.024, 0.006], [0.014, 0.012], [0.013, 0.05]], n).at({ x: -0.91, y: top, z: -0.24 }), tube(curve([[-0.91, top + 0.04, -0.24], [-0.91, top + 0.2, -0.24], [-0.91, top + 0.27, -0.2], [-0.91, top + 0.27, -0.12], [-0.91, top + 0.21, -0.08]], seg(d, 5, 2)), 0.0095, seg(d, 10, 6)), rod([-0.897, top + 0.035, -0.24], [-0.85, top + 0.05, -0.24], 0.005, 6)], HUE.chrome);
  o.add('oak', loft(rectPlan(0.34, 0.24, 0.025, seg(d, 4, 2), 1), [[0.003, 0], [0, 0.003], [0, 0.019], [0.003, 0.022]], { rings: 1 }).at({ x: 0.72, y: top + 0.001, z: 0.02, ry: 0.1 }), 0.85);
  steakRaw(o, d, 0.68, top + 0.023, 0.03);
  steakRaw(o, d, 0.79, top + 0.023, -0.01);
  o.add('metal', [-1, 1].map((s) => tube(curve([[1.0, top + 0.01, 0.16], [0.99 + s * 0.012, top + 0.012, 0.02], [0.985 + s * 0.02, top + 0.012, -0.14], [0.985 + s * 0.008, top + 0.01, -0.19]], 3), 0.005, 6)), S);
  o.place('bottle-red', { x: 1.12, y: top, z: -0.18, ry: 0.4 });
  o.place('glass-wine', { x: 1.14, y: top, z: 0.02 });
  return o.finish(d, lib, { reach: 0.25 });
}

/** A steak not yet on the fire, its rim of fat pale. */
function steakRaw(o, d, x, y, z) {
  const m = seg(d, 22, 10);
  const plan = () => Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU; const r = 0.058 * (1 + 0.24 * Math.cos(a) + 0.1 * Math.sin(a * 2)); return [Math.cos(a) * r, Math.sin(a) * r * 0.8]; });
  o.add('paint', loft(plan, [[0, 0], [0, 0.018], [0, 0.021]], { rings: seg(d, 4, 2) }).paint(([a, , c]) => mixed(linear('#a02a26'), linear('#efd8c4'), smooth(0.72, 0.9, Math.hypot(a, c / 0.8) / 0.062))).at({ x, y, z, ry: x * 9 }));
}

export const SHOW = {
  'bottle-rack': bottleRack,
  'bar-cart': barCart,
  'bar-wine': barWine,
  'safe-steel': safeSteel,
  'safe-vault': safeVault,
  'trophy-case': trophyCase,
  'sculpture-bronze': sculptureBronze,
  'sculpture-gold': sculptureGold,
  'neon-sign': neonSign,
  'telescope-brass': telescope,
  'grill-kettle': grillKettle,
  'grill-outdoor': grillOutdoor,
};
