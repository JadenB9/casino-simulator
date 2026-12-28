// The two aquariums and what grows in them. The corals are each made once and stood about the rocks
// at their own sizes and turns; everything in the water glows a little of its own colour, as it does
// under a reef tank's blue lamps. The fish are the client's (client/src/world/home/fish.ts).

import { HUE, Item, TAU, ball, boxMap, card, carve, curve, dim, egg, fbm, front, grid, knob, lathe, lerp, linear, loft, melt, mixed, noise, rectPlan, rng, slab, smooth, tube } from './kit.mjs';
import { scanned } from './scan.mjs';

const seg = (d, hi, lo) => (d ? hi : lo);
/** How brightly the reef's own colours glow. */
const LIT = 0.17;

/** A lump of reef: a boulder eaten through with holes, crusted pink and violet. */
function reefRock(d, lib) {
  const o = new Item('reef-rock');
  const f = (p) => {
    let v = egg(p, [0, 0.14, 0], [0.3, 0.2, 0.15]);
    v = melt(v, egg(p, [0.16, 0.28, -0.01], [0.15, 0.13, 0.11]), 0.08);
    v = melt(v, egg(p, [-0.2, 0.1, 0.03], [0.16, 0.14, 0.13]), 0.08);
    v += 0.055 * fbm(p[0] * 5, p[1] * 5 + 3, p[2] * 5) + 0.016 * noise(p[0] * 19, p[1] * 19, p[2] * 19);
    for (const [x, y, z, r] of [[0.02, 0.17, 0.12, 0.055], [-0.19, 0.18, 0.1, 0.035], [0.2, 0.22, 0.08, 0.035], [0.09, 0.06, 0.14, 0.04]]) v = Math.max(v, r - Math.hypot(p[0] - x, p[1] - y, p[2] - z));
    return Math.max(v, -0.03 - p[1]);
  };
  const s = carve(f, [-0.46, -0.05, -0.27], [0.44, 0.48, 0.27], d ? 0.026 : 0.066);
  const [rock, pink, violet, moss] = [linear('#6a5a4c'), linear('#b0587c'), linear('#5e4a86'), linear('#5a7040')];
  s.paint(([x, y, z]) => mixed(mixed(mixed(rock, pink, smooth(0.0, 0.35, noise(x * 9, y * 9, z * 9 + 5))), violet, smooth(0.1, 0.4, noise(x * 7 + 9, y * 7, z * 7))), moss, smooth(0.15, 0.4, noise(x * 11, y * 11 + 7, z * 11)) * 0.7));
  // (the rug's own looped pile, close to, is just the crust that grows on live rock)
  o.add('pile', boxMap(s), 1, LIT);
  return o.finish(d, lib, { reach: 0.12, ground: false, floor: false });
}

/** Staghorn: branch from branch, each tip pale. White: whoever stands it says its colour. */
function coralStag(d, lib) {
  const o = new Item('coral-stag');
  const rnd = rng(5);
  const n = seg(d, 6, 4);
  const grow = (from, dir, l, r, left) => {
    const bend = [dir[0] + (rnd() - 0.5) * 0.3, dir[1] + 0.12, dir[2] + (rnd() - 0.5) * 0.3];
    const k = Math.hypot(...bend);
    const to = from.map((v, i) => v + (bend[i] / k) * l);
    const mid = from.map((v, i) => lerp(v, to[i], 0.5) + (rnd() - 0.5) * l * 0.12);
    o.add('matte', tube(d ? [from, mid, to] : [from, to], (t) => lerp(r, r * 0.72, t), n, { caps: true }).paint(([, y]) => mixed(0.62, 1.5, left ? 0.25 : smooth(to[1] - l * 0.9, to[1], y))), 1, LIT * 1.25);
    if (!left) return;
    const kids = left > 1 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const a = (i / kids) * TAU + rnd() * 1.5;
      grow(to, [bend[0] / k + Math.cos(a) * 0.62, bend[1] / k * 0.9, bend[2] / k + Math.sin(a) * 0.62], l * (0.72 + rnd() * 0.2), r * 0.74, left - 1);
    }
  };
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; grow([Math.cos(a) * 0.012, -0.02, Math.sin(a) * 0.012], [Math.cos(a) * 0.45, 0.9, Math.sin(a) * 0.45], 0.075, 0.014, d ? 3 : 2); }
  return o.finish(d, lib, { reach: 0.05, ground: false, floor: false });
}

/** A brain: a dome run through with winding grooves. */
function coralBrain(d, lib) {
  const o = new Item('coral-brain');
  const wind = (x, y, z) => Math.abs(Math.sin(9 * fbm(x * 9, y * 9, z * 9) + x * 22));
  const s = ball(0.1, seg(d, 40, 14), seg(d, 22, 8), 0.78).map(([x, y, z]) => { const k = 1 - 0.055 * (1 - smooth(0.0, 0.6, wind(x, y, z))) + 0.1 * noise(x * 12, y * 12, z * 12); return [x * k, y * k, z * k]; });
  s.paint(([x, y, z]) => mixed(0.35, 1.25, smooth(0.05, 0.7, wind(x, y, z))));
  o.add('pile', boxMap(s), 1, LIT * 1.3);
  return o.finish(d, lib, { reach: 0.05, ground: false, floor: false });
}

/** Plates on a stalk, their tops bristling. */
function coralTable(d, lib) {
  const o = new Item('coral-table');
  o.add('matte', tube([[0, -0.03, 0], [0.01, 0.05, 0], [0, 0.1, 0]], (t) => lerp(0.03, 0.045, t), seg(d, 9, 5)), 0.5, LIT);
  for (const [r, y, x, z] of [[0.17, 0.1, 0, 0], [0.11, 0.165, 0.05, -0.03]]) {
    const edge = (a) => r * (1 + 0.1 * Math.sin(a * 5 + y * 60) + 0.07 * Math.sin(a * 11));
    const top = grid(seg(d, 34, 14), seg(d, 6, 3), (u, v) => { const a = -u * TAU; const q = edge(a) * (1 - v); return [x + Math.sin(a) * q, y + 0.03 * (q / r) ** 2 + (v < 1 && d ? 0.007 * Math.abs(noise(Math.sin(a) * q * 90, Math.cos(a) * q * 90)) : 0), z + Math.cos(a) * q]; });
    const under = grid(seg(d, 34, 14), 2, (u, v) => { const a = u * TAU; const q = edge(a) * (1 - v); return [x + Math.sin(a) * q, y - 0.004 + 0.03 * (q / r) ** 2 - 0.045 * v, z + Math.cos(a) * q]; });
    o.add('matte', top.paint(([a, , c]) => mixed(0.75, 1.55, smooth(r * 0.8, r, Math.hypot(a - x, c - z)))), 1, LIT * 1.25);
    o.add('matte', under, 0.4, LIT * 0.7);
  }
  return o.finish(d, lib, { reach: 0.05, ground: false, floor: false });
}

/** A sea fan: a flat tree of fine branches, facing +z. */
function coralFan(d, lib) {
  const o = new Item('coral-fan');
  const rnd = rng(8);
  const grow = (x, y, a, l, r, left) => {
    const [x1, y1] = [x + Math.sin(a) * l, y + Math.cos(a) * l];
    const z = 0.02 * Math.sin(x * 14) * y * 4;
    o.add('matte', tube([[x, y, z], [x1, y1, 0.02 * Math.sin(x1 * 14) * y1 * 4]], (t) => lerp(r, r * 0.75, t), seg(d, 4, 3), { caps: false }).paint(([, b]) => mixed(0.7, 1.35, smooth(0.1, 0.42, b))), 1, LIT * 1.3);
    if (!left) return;
    const spread = lerp(0.42, 0.3, left / 6);
    grow(x1, y1, a - spread * (0.6 + rnd() * 0.5), l * 0.86, r * 0.74, left - 1);
    grow(x1, y1, a + spread * (0.6 + rnd() * 0.5), l * 0.86, r * 0.74, left - 1);
  };
  grow(0, -0.02, 0, 0.09, 0.011, d ? 6 : 4);
  return o.finish(d, lib, { reach: 0.03, ground: false, floor: false });
}

/** Tube sponges, open at the top. */
function coralTubes(d, lib) {
  const o = new Item('coral-tubes');
  const n = seg(d, 14, 7);
  for (const [x, z, h, r, lx, lz] of [[0, 0, 0.26, 0.032, 0.02, 0], [0.06, 0.02, 0.19, 0.028, 0.05, 0.02], [-0.055, 0.015, 0.21, 0.03, -0.045, 0.01], [0.015, 0.055, 0.13, 0.026, 0.01, 0.045], [-0.02, -0.05, 0.16, 0.027, -0.02, -0.04]]) {
    const s = lathe([[r * 0.7, -0.03], [r * 0.85, h * 0.3], [r, h * 0.8], [r * 1.12, h * 0.97], [r * 1.02, h], [r * 0.72, h * 0.96], [r * 0.6, h * 0.7], [0, h * 0.66]], n, { crease: 70 }).map(([a, b, c]) => { const k = 1 + 0.1 * noise(a * 40, b * 30, c * 40); const t = Math.max(0, b / h); return [a * k + x + lx * t * t, b, c * k + z + lz * t * t]; });
    s.paint(([a, b, c]) => (Math.hypot(a - x - lx, c - z - lz) < r * 0.75 && b > h * 0.6 && b < h * 0.95 ? 0.25 : mixed(0.6, 1.25, smooth(0, h, b))));
    o.add('matte', s, 1, LIT * 1.15);
  }
  return o.finish(d, lib, { reach: 0.05, ground: false, floor: false });
}

/** An anemone, the clownfish's: a crown of soft arms with bright tips. */
function anemone(d, lib) {
  const o = new Item('anemone');
  const rnd = rng(2);
  o.add('matte', lathe([[0.035, -0.03], [0.045, 0.03], [0.075, 0.05], [0.05, 0.06], [0, 0.055]], seg(d, 16, 8)), linear('#a86a8a'), LIT);
  const n = seg(d, 46, 18);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const q = Math.sqrt((i + 0.5) / n);
    const [x, z] = [Math.cos(a) * q * 0.068, Math.sin(a) * q * 0.068];
    const out = 0.35 + q * 0.9;
    const l = 0.075 + rnd() * 0.04;
    const w = rnd() * 6;
    const tip = [x + Math.cos(a) * out * l + Math.cos(w) * 0.016, 0.05 + l * (1.15 - q * 0.45), z + Math.sin(a) * out * l + Math.sin(w) * 0.016];
    const mid = [lerp(x, tip[0], 0.35), 0.05 + (tip[1] - 0.05) * 0.62, lerp(z, tip[2], 0.35)];
    const path = d ? curve([[x, 0.045, z], mid, tip], 2) : [[x, 0.045, z], mid, tip];
    o.add('matte', tube(path, (t) => lerp(0.0055, 0.0044, t), seg(d, 5, 3)).paint(([, b]) => mixed(linear('#c09a5a'), linear('#e9f7b0'), smooth(tip[1] - 0.03, tip[1], b))), 1, LIT * 1.35);
  }
  return o.finish(d, lib, { reach: 0.03, ground: false, floor: false });
}

/** A mat of button polyps lying on what's under it. */
function polyps(d, lib) {
  const o = new Item('polyps');
  const rnd = rng(6);
  for (let i = 0; i < seg(d, 26, 11); i++) {
    const a = i * 2.39996;
    const q = Math.sqrt(i / 26) * 0.09;
    const r = 0.009 + rnd() * 0.006;
    const at = { x: Math.cos(a) * q, y: 0.012 - q * q * 2.5 + rnd() * 0.006, z: Math.sin(a) * q };
    o.add('matte', lathe([[r * 0.5, -0.02], [r, 0.004], [r * 0.95, 0.007], [r * 0.4, 0.003]], seg(d, 9, 6)).at(at), 1, LIT * 1.4);
    o.add('matte', lathe([[r * 0.42, 0.0032], [0, 0.0055]], seg(d, 9, 6)).at(at), linear('#ffd04a'), LIT * 1.4);
  }
  return o.finish(d, lib, { reach: 0.03, ground: false, floor: false });
}

const COLOURS = { stag: ['#7a5cff', '#28b0e8', '#ff6aa8', '#58d070'], brain: ['#48c060', '#d89030', '#50a8a0'], table: ['#3aa8d8', '#a070e0', '#e0a050'], fan: ['#b03ad0', '#e8503a', '#e0a030'], tubes: ['#ffb020', '#b050d8', '#ff6a4a'], polyps: ['#30d088', '#ff5a8a', '#50a0ff'] };

/** What both tanks are: sand, lit water behind and above, from x0 to x1, the glass's inner faces z0 to z1. */
function water(o, d, { x0, x1, y0, y1, z0, z1 }) {
  // sand, in low drifts
  const sand = grid(seg(d, Math.round((x1 - x0) * 14), Math.round((x1 - x0) * 5)), seg(d, 9, 4), (u, v) => [lerp(x0, x1, u), y0 + 0.055 + 0.03 * noise(u * (x1 - x0) * 1.7, v * 1.5) + 0.008 * noise(u * (x1 - x0) * 11, v * 7) + 0.05 * (1 - v) ** 2, lerp(z1, z0, v)]);
  o.add('matte', sand, linear('#e2cfa4'), LIT * 0.85);
  o.add('matte', grid(seg(d, 30, 12), 1, (u, v) => { const x = lerp(x0, x1, u); return [x, v ? y0 + 0.055 + 0.03 * noise(u * (x1 - x0) * 1.7, 0) + 0.008 * noise(u * (x1 - x0) * 11, 0) + 0.05 : y0, z1 - 0.0005]; }), linear('#b89f74'), LIT * 0.7);
  // behind: blue, bright under the lamps and going to dark in the depths
  const back = grid(seg(d, 26, 10), seg(d, 12, 6), (u, v) => [lerp(x0, x1, u), lerp(y0, y1, v), z0]);
  back.paint(([x, y]) => {
    const t = (y - y0) / (y1 - y0);
    const ray = 0.5 + 0.5 * noise(x * 2.1 + t * 0.9, 4);
    return mixed(linear('#031a48'), linear('#1f9ae8'), Math.min(1, t ** 1.5 * (0.6 + 0.55 * ray) + 0.05));
  });
  o.add('matte', back, 1, 0.24);
  for (const s of [0, 1]) o.add('matte', grid(1, seg(d, 8, 5), (u, v) => [s ? x1 : x0, lerp(y0, y1, v), lerp(s ? z1 : z0, s ? z0 : z1, u)]).paint(([, y]) => mixed(linear('#04163c'), linear('#1a7cc4'), ((y - y0) / (y1 - y0)) ** 1.6)), 1, 0.2);
  // the surface seen from below and above, the lamps over it
  o.add('water', [grid(1, 1, (u, v) => [lerp(x0, x1, u), y1 - 0.045, lerp(z1, z0, v)]), grid(1, 1, (u, v) => [lerp(x0, x1, u), y1 - 0.046, lerp(z0, z1, v)])], linear('#8ed4ff'));
}

/** Stand corals about: [kind, colour, x, y, z, size, turn]. */
function plantReef(o, list) {
  for (const [kind, c, x, y, z, s, ry = 0, rx = 0] of list) o.place(kind === 'anemone' ? kind : kind === 'polyps' ? 'polyps' : `coral-${kind}`, { x, y, z, s, ry, rx }, kind === 'anemone' ? null : linear(COLOURS[kind][c]));
}

/** Two thousand litres of reef: a walnut stand, the tank, a hood with its lamps. */
function reef(d, lib) {
  const o = new Item('aquarium-reef');
  const [X, y0, y1, Z0, Z1] = [1.6, 0.7, 2.2, -0.15, 0.47];
  o.add('walnut', [slab(-X - 0.05, X + 0.05, 0.08, 0.66, Z0, Z1 + 0.02, 0.003), slab(-X - 0.075, X + 0.075, 0.66, 0.7, Z0, Z1 + 0.055, 0.008), slab(-X - 0.02, X + 0.02, 0, 0.08, Z0, Z1 - 0.03, 0.002)]);
  for (let i = 0; i < 4; i++) {
    const [a, b] = [lerp(-X - 0.04, X + 0.04, i / 4) + 0.003, lerp(-X - 0.04, X + 0.04, (i + 1) / 4) - 0.003];
    o.add('walnut', front(a, b, 0.09, 0.65, { style: 'raised', t: 0.02, rail: 0.06 }).map((s) => s.at({ z: Z1 + 0.02 })));
    o.add('metal', knob(0.012, seg(d, 14, 8)).at({ x: i % 2 ? a + 0.03 : b - 0.03, y: 0.45, z: Z1 + 0.04 }), HUE.brass);
  }
  // the hood, moulded, a lit line under its edge
  o.add('walnut', [loft(rectPlan(X * 2 + 0.15, Z1 - Z0 + 0.06, 0.005, 1, 1), [[0.018, y1 - 0.05], [0.018, y1 + 0.0], [0.008, y1 + 0.012], [0.008, y1 + 0.05], [0, y1 + 0.062], [0, y1 + 0.075], [0.006, y1 + 0.082]], { rings: 1, crease: 30 }).at({ z: (Z0 + Z1) / 2 + 0.03 })]);
  o.add('matte', slab(-X + 0.04, X - 0.04, y1 - 0.052, y1 - 0.046, 0.0, 0.3, 0), linear('#bfe6ff'), 0.7);
  for (const s of [-1, 1]) o.add('metal', slab(s * X - 0.012, s * X + 0.012, y0, y1 - 0.05, Z1 - 0.02, Z1 + 0.004, 0.002), HUE.brass);
  const inside = { x0: -X + 0.012, x1: X - 0.012, y0, y1: y1 - 0.05, z0: Z0 + 0.03, z1: Z1 - 0.012 };
  water(o, d, inside);
  o.add('glass', [card(-X + 0.012, X - 0.012, y0, y1 - 0.05, Z1 - 0.006)], linear('#b8e4ff'));
  // two hills of rock and a bridge between them
  const rocks = [[-1.05, 0.72, 0.12, 1.25, 0.2], [-0.7, 0.72, 0.14, 1.0, 2.9], [-1.12, 1.02, 0.08, 0.8, 1.2], [0.75, 0.7, 0.12, 1.3, -0.2], [1.15, 0.72, 0.14, 1.1, 2.6], [0.92, 1.05, 0.08, 0.95, 0.6], [0.1, 0.7, 0.1, 0.62, 1.1]];
  for (const [x, y, z, s, ry] of rocks) o.place('reef-rock', { x, y, z, s, ry: ry > 1.5 ? Math.PI + (ry - 3) * 0.3 : ry * 0.5 });
  plantReef(o, [
    ['stag', 0, -1.22, 1.36, 0.1, 1.05, 0], ['stag', 2, -0.62, 1.06, 0.14, 1.1, 1.2], ['stag', 1, 0.98, 1.44, 0.08, 1.15, 2], ['stag', 3, 0.5, 1.02, 0.16, 0.95, 0.6], ['stag', 1, -0.92, 1.02, 0.26, 0.7, 4],
    ['table', 0, -0.98, 1.36, 0.12, 0.95, 0.4], ['table', 1, 1.28, 1.08, 0.18, 1.05, 1], ['table', 2, 0.72, 1.1, 0.24, 0.75, 2],
    ['brain', 0, -0.36, 0.8, 0.26, 1.05, 0], ['brain', 1, 0.36, 0.79, 0.3, 0.85, 1], ['brain', 2, 1.45, 0.8, 0.28, 0.9, 2],
    ['fan', 0, -1.3, 0.92, 0.06, 1.2, 0.2], ['fan', 1, 0.22, 0.86, 0.02, 1.1, -0.2], ['fan', 2, 1.33, 1.0, 0.0, 1.0, -0.25],
    ['tubes', 0, -0.14, 0.76, 0.12, 0.9, 0], ['tubes', 1, 1.08, 1.32, 0.12, 0.7, 1], ['tubes', 2, -1.38, 0.78, 0.3, 0.7, 2],
    ['polyps', 0, -0.82, 0.98, 0.3, 1, 0, 0.4], ['polyps', 1, 0.86, 0.97, 0.3, 1, 1, 0.5], ['polyps', 2, -1.12, 0.93, 0.33, 0.9, 1, 0.6], ['polyps', 0, 0.1, 0.86, 0.22, 0.8, 1, 0.3],
    ['anemone', 0, -0.05, 0.77, 0.24, 1.15, 0], ['anemone', 0, 0.6, 0.78, 0.3, 0.9, 1],
  ]);
  return o.finish(d, lib, { reach: 0.2 });
}

/** Floor to ceiling: a wall of water with two sharks in it. */
async function sharkTank(d, lib, stage) {
  const o = new Item('aquarium-shark');
  const [X, y0, y1, Z0, Z1] = [3.2, 0.05, 3.65, -0.15, 0.5];
  // a plinth of black marble, bronze posts between three panes, a deep black head
  o.add('nero', [slab(-X - 0.08, X + 0.08, 0, y0 + 0.07, Z0, Z1 + 0.05, 0.006), slab(-X - 0.08, X + 0.08, y1 - 0.08, 3.795, Z0, Z1 + 0.05, 0.005)]);
  for (const s of [-1, 1]) o.add('satin', slab(s > 0 ? X - 0.02 : -X - 0.08, s > 0 ? X + 0.08 : -X + 0.02, y0 + 0.07, y1 - 0.08, Z0, Z1 + 0.03, 0.004), dim(HUE.bronze, 0.4));
  for (const x of [-X / 3 + 0.02, X / 3 - 0.02]) o.add('satin', slab(x - 0.009, x + 0.009, y0 + 0.07, y1 - 0.08, Z1 - 0.014, Z1 + 0.012, 0.002), dim(HUE.bronze, 0.4));
  o.add('metal', [slab(-X, X, y0 + 0.07, y0 + 0.082, Z1 + 0.012, Z1 + 0.024, 0.002), slab(-X, X, y1 - 0.092, y1 - 0.08, Z1 + 0.012, Z1 + 0.024, 0.002)], HUE.brass);
  const inside = { x0: -X + 0.02, x1: X - 0.02, y0: y0 + 0.07, y1: y1 - 0.08, z0: Z0 + 0.03, z1: Z1 - 0.01 };
  water(o, d, inside);
  o.add('matte', slab(-X + 0.1, X - 0.1, y1 - 0.084, y1 - 0.079, 0.0, 0.3, 0), linear('#a8dcff'), 0.7);
  o.add('glass', card(-X + 0.02, X - 0.02, y0 + 0.07, y1 - 0.08, Z1), linear('#a4d8ff'));
  // a cliff at the left with a ledge, an arch at the right, boulders between
  const rocks = [[-2.42, 0.1, 0.12, 1.9, 0.1], [-2.6, 0.72, 0.08, 1.6, 3.0], [-2.68, 1.28, 0.06, 1.25, 0.4], [-2.05, 0.1, 0.12, 1.35, 3.2], [-1.2, 0.08, 0.1, 0.85, 0.3], [0.1, 0.08, 0.06, 1.0, 3.0], [1.45, 0.1, 0.1, 1.5, 0.2], [2.35, 0.1, 0.12, 1.8, 3.1], [2.66, 0.72, 0.08, 1.45, 0.3], [2.35, 1.12, 0.06, 1.15, 2.9]];
  for (const [x, y, z, s, ry] of rocks) o.place('reef-rock', { x, y, z, s, ry: ry > 1.5 ? Math.PI + (ry - 3) * 0.3 : ry * 0.5 });
  plantReef(o, [
    ['stag', 0, -2.5, 1.02, 0.18, 1.8, 0], ['stag', 1, -2.78, 1.78, 0.1, 1.6, 1.1], ['stag', 2, -1.75, 0.6, 0.16, 1.5, 2], ['stag', 3, 0.35, 0.4, 0.14, 1.5, 0.4], ['stag', 1, 1.75, 0.68, 0.14, 1.7, 2.2], ['stag', 2, 2.5, 1.58, 0.1, 1.6, 0.9], ['stag', 0, 2.95, 1.3, 0.14, 1.5, 3],
    ['table', 1, -2.36, 1.42, 0.16, 1.5, 0], ['table', 0, 2.05, 1.05, 0.15, 1.7, 1], ['table', 2, -0.02, 0.44, 0.1, 1.2, 2], ['table', 2, -2.15, 0.62, 0.22, 1.2, 1],
    ['brain', 0, -0.62, 0.2, 0.25, 1.7, 0], ['brain', 2, 0.85, 0.2, 0.26, 1.5, 1], ['brain', 1, -1.6, 0.18, 0.34, 1.2, 2], ['brain', 0, 2.9, 0.2, 0.36, 1.2, 1],
    ['fan', 0, -1.4, 0.3, 0.02, 2.2, 0.1], ['fan', 1, 1.1, 0.3, 0.0, 2.0, -0.1], ['fan', 2, -0.35, 0.2, -0.02, 1.7, 0.1], ['fan', 0, 2.8, 1.15, 0.02, 1.5, -0.2],
    ['tubes', 0, -0.95, 0.2, 0.18, 1.5, 0], ['tubes', 1, 0.62, 0.2, 0.12, 1.6, 1], ['tubes', 2, 1.9, 0.6, 0.3, 1.1, 2], ['tubes', 1, -2.95, 1.0, 0.24, 1.2, 0],
    ['polyps', 0, -2.4, 0.5, 0.38, 1.6, 0, 0.9], ['polyps', 1, 1.4, 0.55, 0.3, 1.5, 0, 0.6], ['polyps', 2, 2.5, 0.58, 0.35, 1.5, 1, 0.9], ['polyps', 0, 0.08, 0.36, 0.24, 1.3, 1, 0.6],
    ['anemone', 0, -0.2, 0.18, 0.2, 1.5, 0], ['anemone', 0, 1.15, 0.18, 0.25, 1.3, 1],
  ]);
  // a shell and a starfish on the sand
  o.add('paint', (await scanned(stage, 'lambis_shell', { tris: d ? 900 : 240, gain: 1.2 })).at({ x: 0.42, y: 0.18, z: 0.4, ry: 0.6 }), 1, LIT);
  const star = lathe([[0.075, 0], [0.07, 0.008], [0.04, 0.016], [0, 0.02]], 20).map(([x, y, z]) => { const k = 0.3 + 0.7 * Math.abs(Math.cos(Math.atan2(x, z) * 2.5)) ** 1.6; return [x * k, y, z * k]; });
  o.add('matte', star.at({ x: -0.72, y: 0.185, z: 0.42 }), linear('#e8642a'), LIT);
  return o.finish(d, lib, { reach: 0.2 });
}

export const SEA = {
  'reef-rock': reefRock,
  'coral-stag': coralStag,
  'coral-brain': coralBrain,
  'coral-table': coralTable,
  'coral-fan': coralFan,
  'coral-tubes': coralTubes,
  anemone,
  polyps,
  'aquarium-reef': reef,
  'aquarium-shark': sharkTank,
};
