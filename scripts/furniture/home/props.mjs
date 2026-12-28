// The small things that make a room lived in: books, bowls, candles, bottles, pots. Each is stored
// once and stood wherever a piece wants one (kit.mjs Item.place).

import { BOTTLES, GLASSES } from '../bar.mjs';
import { HUE, Item, Soup, TAU, ball, box, card, circle, curve, dim, disc, fbm, lathe, lerp, linear, loft, mixed, noise, rng, ring, rod, roundPlan, rectPlan, slab, steps, sweep, tube } from './kit.mjs';
import { cover, print, spine } from './prints.mjs';
import { scanned } from './scan.mjs';

/** What the bar's own bottles are made of, by the home pack's names. */
const BAR = { bottle: 'bottle', cap: 'paint', 'bottle-clear': 'glass', label: 'label', 'glass-clear': 'glass', drink: 'paint' };

/** One of the bar's bottles or glasses (../bar.mjs), dressed in this pack's materials. */
const fromBar = (make) => (d, lib, stage) => {
  const from = make(d, 'x');
  const o = new Item('x');
  for (const [mat, s] of from.parts) {
    const p = { ...s, a: new Array(s.p.length / 3).fill(0) };
    const to = BAR[mat];
    if (!o.parts.has(to)) o.parts.set(to, p);
    else for (const k of ['p', 'n', 't', 'c', 'a']) for (const v of p[k]) o.parts.get(to)[k].push(v);
  }
  return o;
};

/**
 * One book standing with its spine to +z at the origin's plane, its left side at x: `t` thick, `h`
 * tall, `dp` deep, wearing spine `k` of the sheet. `lean` tips it to the left.
 */
export function book(o, { x, y, z, t, h, dp, k, d, lean = 0, ry = 0 }) {
  const old = k < 42;
  const cloth = old ? [0.09, 0.05, 0.035] : null;
  const [u0, v0, u1, v1] = spine(k);
  const turn = (s) => s.at({ rz: lean }).at({ x, y, z, ry });
  // the spine: rounded on an old book, flat on a new one
  const bow = old ? 0.004 : 0.0015;
  const s = new Soup();
  const n = d ? 3 : 1;
  s.crease = 80;
  for (let i = 0; i < n; i++) {
    const [a, b] = [i / n, (i + 1) / n];
    const f = (q) => bow * Math.sin(q * Math.PI);
    s.quad([a * t, 0, f(a)], [b * t, 0, f(b)], [b * t, h, f(b)], [a * t, h, f(a)], [lerp(u0, u1, a), v1], [lerp(u0, u1, b), v1], [lerp(u0, u1, b), v0], [lerp(u0, u1, a), v0]);
  }
  // the boards take the colour of the spine's own edge: a sliver of it drawn over them
  const [uc, vc] = [lerp(u0, u1, 0.24), lerp(v0, v1, 0.1)];
  const board = (p) => s.quad(...p, [uc, vc], [uc, vc], [uc, vc], [uc, vc]);
  for (const [xx, f] of [[0, -1], [t, 1]]) {
    const p = [[xx, 0, 0], [xx, 0, -dp], [xx, h, -dp], [xx, h, 0]];
    board(f > 0 ? p : p.reverse());
  }
  o.add('sheet', turn(s));
  // the pages between them, a little lower than the boards
  const e = 0.0025;
  const page = new Soup();
  page.quad([e, h - 0.004, 0], [t - e, h - 0.004, 0], [t - e, h - 0.004, -dp + 0.003], [e, h - 0.004, -dp + 0.003]);
  o.add('matte', turn(page), old ? linear('#cbb88c') : linear('#e8dfca'));
  return cloth;
}

/** A row of books from x0 to x1 on a shelf at y, spines out at z; a few lie down or lean at the end. */
export function books(o, rnd, { x0, x1, y, z, room, dp = 0.17, d, old = 0.5, fill = 1 }) {
  let x = x0 + 0.004;
  const end = x0 + (x1 - x0) * fill;
  // sets of the same binding run together
  while (x < end) {
    const isOld = rnd() < old;
    const run = rnd() < 0.4 ? 3 + Math.floor(rnd() * 5) : 1;
    let k = (isOld ? 0 : 42) + Math.floor(rnd() * 42);
    const h0 = Math.min(room - 0.02, lerp(0.18, 0.29, rnd()));
    const t0 = isOld ? lerp(0.026, 0.044, rnd()) : lerp(0.016, 0.042, rnd());
    for (let i = 0; i < run; i++) {
      const [t, h] = run > 1 ? [t0, h0] : [t0, h0];
      if (x + t > end) return x;
      book(o, { x, y, z: z - rnd() * 0.012, t, h, dp: Math.min(dp, h * 0.76), k, d });
      x += t + 0.0008;
      if (run > 1 && !isOld) k = 42 + ((k - 42 + 1) % 42);
    }
    if (rnd() < 0.09 && x + 0.16 < end) {
      // a gap closed by one leaning
      const lean = 0.16;
      book(o, { x: x + 0.045, y: y + 0.001, z: z - 0.006, t: 0.024, h: h0 * 0.94, dp: Math.min(dp, 0.16), k: 42 + Math.floor(rnd() * 42), d, lean });
      x += 0.08;
    }
  }
  return x;
}

/** Books lying in a pile, the biggest at the foot, spines to +z. */
function bookStack(d, lib) {
  const o = new Item('book-stack');
  let y = 0;
  [[47, 0.28, 0.21, 0.032, 0.06], [52, 0.25, 0.185, 0.026, -0.12], [60, 0.21, 0.15, 0.021, 0.2]].forEach(([k, l, w, t, ry], i) => {
    const [u0, v0, u1, v1] = spine(k);
    const s = new Soup();
    // the spine along x at +z; the covers above and below; the pages at the other three sides
    s.quad([-l / 2, 0, w / 2], [l / 2, 0, w / 2], [l / 2, t, w / 2], [-l / 2, t, w / 2], [u1, v0], [u1, v1], [u0, v1], [u0, v0]);
    const c = cover(i === 2 ? 2 : i);
    s.quad([-l / 2, t, w / 2], [l / 2, t, w / 2], [l / 2, t, -w / 2], [-l / 2, t, -w / 2], [c[0], c[1]], [c[0], c[3]], [c[2], c[3]], [c[2], c[1]]);
    o.add('sheet', s.at({ y, ry }));
    const e = 0.004;
    o.add('sheet', slabUv(-l / 2, l / 2, 0, 0.002, -w / 2, w / 2, [c[0] + 0.004, c[1] + 0.004]).at({ y, ry }));
    o.add('matte', slab(-l / 2 + e, l / 2 - e, 0.002, t - 0.0015, -w / 2 + e, w / 2 - 0.002, 0).at({ y, ry }), linear('#e6dcc6'));
    y += t;
  });
  return o.finish(d, lib, { reach: 0.08, ground: false });
}
const slabUv = (x0, x1, y0, y1, z0, z1, uv) => {
  const s = slab(x0, x1, y0, y1, z0, z1, 0);
  s.t = s.t.map((_, i) => uv[i % 2]);
  return s;
};

async function bowlFruit(d, lib, stage) {
  const o = new Item('bowl-fruit');
  o.add('matte', await scanned(stage, 'wooden_bowl_01', { tris: d ? 900 : 260, k: 1.05, gain: 1.3 }));
  const lemon = await scanned(stage, 'lemon', { tris: d ? 260 : 90, k: 0.95, gain: 1.2, raw: true });
  const apple = await scanned(stage, 'food_apple_01', { tris: d ? 260 : 90, k: 0.88, gain: 1.1 });
  for (const [x, y, z, rx, ry] of [[0.045, 0.062, 0.03, 1.4, 0.3], [-0.055, 0.06, 0.035, 1.5, 2.2], [0.02, 0.06, -0.06, 1.3, 4], [0.0, 0.105, 0.0, 1.2, 1.1]]) o.add('paint', lemon.at({ rx }).at({ x, y, z, ry }));
  for (const [x, y, z, rx, ry] of [[-0.05, 0.03, -0.04, 0.2, 0.3], [0.07, 0.03, -0.02, -0.3, 2.2]]) o.add('paint', apple.at({ rx }).at({ x, y, z, ry }));
  return o.finish(d, lib, { reach: 0.1, ground: false });
}

/** Three church candles on a brass dish, their wicks alight. */
function candle(d, lib) {
  const o = new Item('candle');
  const seg = d ? 20 : 9;
  o.add('metal', lathe([[0.04, 0], [0.062, 0.002], [0.066, 0.008], [0.063, 0.008], [0.058, 0.0045], [0, 0.004]], seg), HUE.brass);
  o.add('paint', lathe([[0.034, 0.004], [0.034, 0.088], [0.031, 0.092], [0.022, 0.086], [0, 0.084]], seg, { crease: 60 }), linear('#f0e6cf'), 0.12);
  o.add('matte', rod([0, 0.084, 0], [0.001, 0.097, 0], 0.0012, 4), HUE.black);
  o.add('matte', flameOf(d).at({ y: 0.093 }), linear('#ffc060'), 0.85);
  return o.finish(d, lib, { reach: 0.08, ground: false });
}
export const flameOf = (d, h = 0.028) => lathe([[0.0008, 0], [h * 0.16, h * 0.14], [h * 0.2, h * 0.32], [h * 0.12, h * 0.65], [0, h]], d ? 8 : 5, { crease: 90 });

async function candlesticks(d, lib, stage) {
  const o = new Item('candlesticks');
  o.add('metal', await scanned(stage, 'brass_candleholders', { which: /_03$/, mat: /_03$/, tris: d ? 3600 : 700, pic: null }), HUE.brass);
  return o.finish(d, lib, { reach: 0.1, ground: false });
}

async function chess(d, lib, stage) {
  const o = new Item('chess');
  o.add('matte', await scanned(stage, 'chess_set', { which: /^board$/, tris: d ? 500 : 120, raw: true, pic: null }), linear('#3a2416'));
  const sq = 0.0567;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) o.add('paint', slab((i - 4) * sq, (i - 3) * sq, 0.017, 0.0194, (j - 4) * sq, (j - 3) * sq, 0), (i + j) % 2 ? linear('#d8bc8c') : linear('#4a2a18'));
  for (const [side, c] of [['white', '#eadfc4'], ['black', '#2a1a14']]) o.add('paint', (await scanned(stage, 'chess_set', { which: new RegExp(`piece_.*${side}`), tris: d ? 3200 : 640, raw: true, pic: null })).at({ y: 0.002 }), linear(c));
  return o.finish(d, lib, { reach: 0.06, ground: false, rays: 24 });
}

/** A cut tumbler of whisky and ice. */
function tumbler(d, lib) {
  const o = fromBar(GLASSES['glass-rocks'])(d);
  if (d) o.add('glass', [box(0.024, 0.022, 0.024, 0.004).at({ x: 0.008, y: 0.04, z: 0.005, ry: 0.5, rx: 0.3 }), box(0.022, 0.024, 0.022, 0.004).at({ x: -0.012, y: 0.037, z: -0.006, ry: 1.2, rz: 0.3 })]);
  return o;
}

async function succulent(d, lib, stage) {
  const o = new Item('succulent');
  o.add('matte', await scanned(stage, 'potted_plant_04', { tris: d ? 2600 : 420, gain: 1.25, raw: true }));
  return o.finish(d, lib, { reach: 0.12, ground: false });
}

async function bust(d, lib, stage) {
  const o = new Item('bust');
  o.add('paint', await scanned(stage, 'marble_bust_01', { tris: d ? 3400 : 700, gain: 1.35 }));
  return o.finish(d, lib, { reach: 0.12, ground: false });
}
async function horse(d, lib, stage) {
  const o = new Item('horse');
  o.add('metal', await scanned(stage, 'horse_statue_01', { mat: /01$/, tris: d ? 2600 : 520, pic: null, k: 1.25 }), linear('#8a6a40'));
  return o.finish(d, lib, { reach: 0.08, ground: false });
}
async function clock(d, lib, stage) {
  const o = new Item('clock');
  o.add('paint', await scanned(stage, 'mantel_clock_01', { which: /01$/, tris: d ? 3600 : 700, gain: 1.4, raw: true }));
  return o.finish(d, lib, { reach: 0.08, ground: false });
}

/** A globe on a walnut foot, its seas and lands the sheet's no map: painted by noise in old colours. */
function globe(d, lib) {
  const o = new Item('globe');
  const R = 0.13;
  const sea = linear('#8a9a86');
  const s = ball(R, d ? 40 : 16, d ? 26 : 9).paint(([x, y, z]) => {
    const [a, b, c] = [x / R, y / R, z / R];
    const land = fbm(a * 1.6 + 3, b * 1.6, c * 1.6 + 1, 4) + 0.12 * (Math.abs(b) < 0.8 ? 1 : 2.4);
    return land > 0.12 ? mixed(linear('#b08a4a'), linear('#7a8a4a'), 0.5 + 0.5 * noise(a * 4, b * 4, c * 4)) : dim(sea, 0.9 + 0.2 * noise(a * 3, b * 3, c * 3));
  });
  o.add('paint', s.at({ rz: 0.41 }).at({ y: 0.19 }));
  const mer = steps(d ? 30 : 14, (t) => [Math.sin(t * Math.PI) * (R + 0.012), Math.cos(t * Math.PI) * (R + 0.012), 0]);
  o.add('metal', sweep(mer, () => [[-0.005, -0.0012], [0.005, -0.0012], [0.005, 0.0012], [-0.005, 0.0012]], { crease: 30 }).at({ rz: 0.41 }).at({ y: 0.19 }), HUE.brass);
  o.add('walnut', lathe([[0.075, 0], [0.078, 0.008], [0.06, 0.018], [0.02, 0.026], [0.014, 0.04], [0.02, 0.048], [0, 0.05]], d ? 24 : 10));
  return o.finish(d, lib, { reach: 0.1, ground: false });
}

/** A ceramic vase of dried stems. */
function vase(d, lib) {
  const o = new Item('vase');
  o.add('matte', lathe([[0.04, 0], [0.055, 0.004], [0.085, 0.07], [0.092, 0.13], [0.07, 0.2], [0.034, 0.235], [0.03, 0.255], [0.038, 0.272], [0.032, 0.272], [0.024, 0.25], [0, 0.24]], d ? 28 : 12), linear('#d9cdb8'));
  const rnd = rng(19);
  const n = d ? 17 : 8;
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU;
    const r = 0.06 + rnd() * 0.16;
    const h = 0.42 + rnd() * 0.24;
    const tip = [Math.sin(a) * r, 0.24 + h, Math.cos(a) * r];
    const line = curve([[Math.sin(a) * 0.01, 0.2, Math.cos(a) * 0.01], [tip[0] * 0.35, 0.24 + h * 0.5, tip[2] * 0.35], tip], d ? 5 : 2);
    o.add('matte', tube(line, (t) => lerp(0.0016, 0.0008, t), 4, { caps: false }), linear('#a08a5c'));
    // the plume: soft tufts up the last third
    const from = line[Math.floor(line.length * 0.6)];
    o.add('matte', tube(curve([from, mixed(from, tip, 0.5), [tip[0] * 1.08, tip[1] + 0.03, tip[2] * 1.08]], d ? 5 : 2), (t) => 0.002 + 0.011 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 0.7 * (1 + 0.25 * Math.sin(t * 40)), d ? 6 : 4), mixed(linear('#d8c094'), linear('#b89a68'), rnd()));
  }
  return o.finish(d, lib, { reach: 0.12, ground: false });
}

/** A coffee cup on its saucer. */
function mug(d, lib) {
  const o = new Item('mug');
  const seg = d ? 22 : 10;
  const china = linear('#f1ede4');
  o.add('paint', lathe([[0.026, 0], [0.03, 0.002], [0.058, 0.009], [0.06, 0.011], [0.03, 0.005], [0, 0.0045]], seg), china);
  o.add('paint', lathe([[0.02, 0.005], [0.024, 0.008], [0.036, 0.03], [0.039, 0.056], [0.0365, 0.056], [0.033, 0.032], [0.026, 0.016]], seg, { crease: 50 }), china);
  o.add('paint', disc(0.0355, 0.047, seg), linear('#2a150a'));
  o.add('paint', tube(curve([[0.037, 0.046, 0], [0.056, 0.047, 0], [0.057, 0.028, 0], [0.034, 0.02, 0]], d ? 4 : 1), 0.0034, d ? 7 : 4), china);
  return o.finish(d, lib, { reach: 0.03, ground: false });
}

/** A loving cup on a plinth, engraved. */
function cup(d, lib) {
  const o = new Item('cup');
  const seg = d ? 28 : 10;
  o.add('paint', [box(0.13, 0.05, 0.13, 0.004).at({ y: 0.025 }), box(0.1, 0.022, 0.1, 0.003).at({ y: 0.061 })], HUE.ink);
  o.add('sheet', card(-0.045, 0.045, 0.012, 0.038, 0.0665, print('plaque')));
  const bowl = d ? [[0.04, 0.072], [0.042, 0.078], [0.016, 0.09], [0.01, 0.108], [0.017, 0.118], [0.011, 0.126], [0.03, 0.146], [0.056, 0.18], [0.066, 0.225], [0.068, 0.275], [0.073, 0.292], [0.069, 0.293], [0.063, 0.278], [0.06, 0.225], [0.04, 0.172], [0, 0.16]] : [[0.042, 0.073], [0.016, 0.09], [0.012, 0.122], [0.05, 0.17], [0.067, 0.24], [0.072, 0.293], [0.06, 0.24], [0, 0.17]];
  o.add('metal', lathe(bowl, seg), HUE.gold);
  for (const s of [-1, 1]) o.add('metal', tube(curve([[s * 0.064, 0.272, 0], [s * 0.1, 0.29, 0], [s * 0.118, 0.255, 0], [s * 0.1, 0.205, 0], [s * 0.052, 0.178, 0]], d ? 6 : 2), (t) => 0.0052 - 0.0014 * Math.abs(t - 0.5), d ? 8 : 5), HUE.gold);
  return o.finish(d, lib, { reach: 0.08, ground: false });
}

/** Casino chips in four leaning-true piles. */
function chips(d, lib) {
  const o = new Item('chips');
  const rnd = rng(5);
  const hue = ['#a81a1c', '#1c4ea8', '#141416', '#1a6a3a'].map(linear);
  [[0, 0, 9], [0.043, 0.012, 6], [0.02, 0.05, 11], [-0.028, 0.04, 4]].forEach(([x, z, n], k) => {
    for (let i = 0; i < n; i++) {
      const [ox, oz] = [(rnd() - 0.5) * 0.002, (rnd() - 0.5) * 0.002];
      const seg = d ? 24 : 12;
      // (on Low only a pile's top chip has a face)
      const chip = lathe(d ? [[0.0195, 0.0002], [0.0195, 0.0031], [0.0135, 0.0033], [0, 0.0033]] : i === n - 1 ? [[0.0195, 0], [0.0195, 0.0031], [0, 0.0033]] : [[0.0195, 0], [0.0195, 0.0034]], seg, { crease: 30 });
      const turn = rnd() * TAU;
      chip.paint(([px, py, pz]) => (Math.hypot(px, pz) > 0.0136 && Math.floor(((Math.atan2(px, pz) + TAU) / TAU) * 12 + 1e-6) % 2 ? HUE.ivory : hue[k]));
      o.add('paint', chip.at({ x: x + ox, y: i * 0.0034, z: z + oz, ry: turn }));
    }
  });
  return o.finish(d, lib, { reach: 0.04, ground: false });
}

const pot = (id, k, name) => async (d, lib, stage) => {
  const o = new Item(name);
  o.add('metal', await scanned(stage, id, { tris: d ? 1500 : 320, k, pic: null }), HUE.copper);
  return o.finish(d, lib, { reach: 0.1, ground: false });
};

/** A bottle lying in a rack, its foot to +z: glass and capsule alone. */
function bottleLying(d, lib) {
  const o = new Item('bottle-lying');
  const seg = d ? 12 : 6;
  o.add('bottle', lathe([[0, 0.018], [0.024, 0.004], [0.034, 0], [0.0375, 0.006], [0.0375, 0.19], [0.0155, 0.23], [0.0145, 0.262]], seg, { crease: 45 }).at({ rx: -Math.PI / 2 }), linear('#0e1a0b'));
  o.add('paint', lathe([[0.0155, 0.24], [0.0158, 0.3], [0, 0.3]], Math.max(6, seg - 4), { crease: 40 }).at({ rx: -Math.PI / 2 }), linear('#6a1220'));
  return o.finish(d, lib, { reach: 0.03, ground: false, floor: false });
}

export const PROPS = {
  'book-stack': bookStack,
  'bowl-fruit': bowlFruit,
  candle,
  candlesticks,
  chess,
  tumbler,
  succulent,
  bust,
  horse,
  clock,
  globe,
  vase,
  cup,
  mug,
  chips,
  'pan-copper': pot('brass_pan_01', 1, 'pan-copper'),
  'pot-copper': pot('brass_pot_02', 0.8, 'pot-copper'),
  'bottle-lying': bottleLying,
  ...Object.fromEntries(Object.entries(BOTTLES).map(([k, make]) => [k, fromBar(make)])),
  'glass-cocktail': fromBar(GLASSES['glass-cocktail']),
  'glass-wine': fromBar(GLASSES['glass-wine']),
};
