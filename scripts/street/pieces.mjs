// The street's and the roof's furniture: scans from Poly Haven thinned to what a street needs, and
// the rest (parking meters, newspaper boxes, signals, bollards, bins, street trees, water tanks,
// the roof's loungers, sofas, fire tables and telescope) modelled here with the joiner's kit the
// casino's furniture is made with (scripts/furniture/kit.mjs). Metres, y up from the ground, a
// piece's front at +z; `d` 1 builds High, 0 Low.
//
// A part's material is a picture of its own (PICTURES, textures.mjs) or one of the plain surfaces
// client/src/world/city/street/pack.ts lists, coloured by the part's tint.

import { found } from '../furniture/found.mjs';
import { Piece, Soup, TAU, box, curve, grid, lathe, lerp, loft, rectPlan, rng, rod, smooth, tube } from '../furniture/kit.mjs';

/** The parts whose UVs are their picture's own. */
export const PICTURES = ['aircon', 'hydrant', 'util-a', 'util-b', 'manhole', 'cafe-chair', 'cafe-table', 'timber', 'leaf', 'bark'];

const IRON = [0.032, 0.034, 0.038];
const STEEL = [0.3, 0.31, 0.33];
const ZINC = [0.36, 0.37, 0.38];
const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

/** A soup moved so its box's middle stands at the origin and its foot on the ground (or at `y`). */
function stand(s, { y = 0, k = 1, turn = 0 } = {}) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.p.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], s.p[i]);
    hi[i % 3] = Math.max(hi[i % 3], s.p[i]);
  }
  return s.map(([a, b, c]) => [(a - (lo[0] + hi[0]) / 2) * k, (b - lo[1]) * k + y, (c - (lo[2] + hi[2]) / 2) * k], (n) => n).at({ ry: turn });
}

const scan = (id, part, opt, tris) => async (d, stage, name) => {
  const s = await found(stage, id, { ...opt, tris: d ? tris[0] : tris[1], seams: 0.25 });
  return new Piece(name).add(part, stand(s, opt)).shade({ reach: 0.25, rays: d ? 40 : 20, least: 0.4 });
};

/** A bench: the scanned slats on their steel frame. */
async function bench(d, stage, name) {
  const p = new Piece(name);
  const steel = await found(stage, 'modular_street_seating', { which: /^(crossbar|legs_double|legs_single|back_support_[rl]|arm_rest_0[12])$/, tris: d ? 1500 : 260, seams: 0.2 });
  const slats = await found(stage, 'modular_street_seating', { which: /^(seat|seat_back)$/, tris: d ? 584 : 90, seams: 0.6 });
  const all = Soup.join(steel, slats);
  const mid = [0, 2].map((k) => (Math.min(...all.p.filter((_, i) => i % 3 === k)) + Math.max(...all.p.filter((_, i) => i % 3 === k))) / 2);
  const to = (s) => s.map(([x, y, z]) => [x - mid[0], y, z - mid[1]], (n) => n);
  return p.add('iron', to(steel), IRON.map((v) => v * 1.6)).add('timber', to(slats)).shade({ reach: 0.3, rays: 40, least: 0.35 });
}

/**
 * A fire escape's storey, its platform's grating at y = 0 and against the wall at z = 0: the
 * platform on its brackets, its railing, and (a) the stair up to the next one 3.6 m above.
 */
async function escape(d, stage, name, stairs) {
  const p = new Piece(name);
  const get = async (which, tris) => found(stage, 'modular_fire_escape', { which, tris, seams: 0.05 });
  const box3 = (s) => [0, 1, 2].map((k) => {
    let a = Infinity;
    let b = -Infinity;
    for (let i = k; i < s.p.length; i += 3) [a, b] = [Math.min(a, s.p[i]), Math.max(b, s.p[i])];
    return [a, b];
  });
  const deck = await get(stairs ? /platform_middle/ : /platform_bottom/, d ? 420 : 120);
  const D = box3(deck);
  const put = (s, dx, y0, dz, sy = 1) => {
    const b = box3(s);
    return s.map(([x, y, z]) => [x - (D[0][0] + D[0][1]) / 2 + dx, (y - b[1][0]) * sy + y0, z - D[2][0] + dz], (n) => n);
  };
  p.add('iron', put(deck, 0, -0.7, 0), IRON);
  const rail = await get(stairs ? /railing_middle/ : /railing_bottom/, d ? 520 : 150);
  const R = box3(rail);
  p.add('iron', rail.map(([x, y, z]) => [x - (R[0][0] + R[0][1]) / 2, y - R[1][0] + 0.02, z - R[2][0]], (n) => n), IRON);
  if (stairs) {
    const st = await get(/_stairs$/, d ? 900 : 200);
    const S = box3(st);
    p.add('iron', st.map(([x, y, z]) => [x - (S[0][0] + S[0][1]) / 2, ((y - S[1][0]) * 3.9) / (S[1][1] - S[1][0]), (z - S[2][0]) * 0.8 + 0.12], (n) => n), IRON);
  }
  return p;
}

/** The plaza's cast-iron lamp, its lantern's glass and mantle apart so they can glow. */
async function lantern(d, stage, name) {
  const p = new Piece(name);
  const to = (s) => s.map(([x, y, z]) => [x, y * 1.06, z], (n) => n);
  p.add('iron', to(await found(stage, 'street_lamp_01', { mat: /^street_lamp_01$/, tris: d ? 2400 : 420, seams: 0.05 })), IRON);
  p.add('lamp-glass', to(await found(stage, 'street_lamp_01', { mat: /glass/, tris: d ? 160 : 60 })));
  return p.shade({ reach: 0.2, rays: 24, least: 0.5, skip: ['lamp-glass'] });
}

/** A single-head parking meter on its pipe. */
function meter(d, _s, name) {
  const p = new Piece(name);
  const n = d ? 14 : 7;
  p.add('steel', lathe([[0.07, 0], [0.07, 0.012], [0.034, 0.02], [0.03, 0.05], [0.03, 1.08], [0.042, 1.09], [0.042, 1.13]], n), STEEL);
  // the head: a rounded casing, its window and the coin plate
  const head = loft(rectPlan(0.17, 0.12, 0.05, d ? 4 : 2, 1), [[0.02, 1.12], [0, 1.16], [0, 1.36], [0.012, 1.41], [0.04, 1.445]], { rings: 2, crown: (k) => 0.012 * smooth(0, 1, k) });
  p.add('paint', head, hex('#5a6068'));
  p.add('screen', box(0.11, 0.075, 0.01, 0.003).at({ y: 1.355, z: 0.059 }), hex('#151b1c'));
  p.add('steel', box(0.09, 0.07, 0.012, 0.003).at({ y: 1.24, z: 0.06 }), STEEL);
  if (d) p.add('steel', [lathe([[0.012, 0], [0.012, 0.012], [0, 0.014]], 10).at({ y: 1.225, z: 0.066, rx: Math.PI / 2 })], ZINC);
  return p.shade({ reach: 0.12, rays: 32, least: 0.5 });
}

/** A newspaper box on its foot: a sloped top, the window with a paper in it, the handle. */
function newsbox(d, _s, name) {
  const p = new Piece(name);
  const c = name === 'newsbox-b' ? hex('#8a1d1d') : hex('#1d4a78');
  p.add('iron', [box(0.4, 0.03, 0.36, 0.006).at({ y: 0.015 }), box(0.1, 0.3, 0.1, 0.006).at({ y: 0.17 })], IRON);
  p.add('paint', box(0.48, 0.74, 0.4, 0.014).at({ y: 0.69 }), c);
  p.add('paint', box(0.48, 0.05, 0.42, 0.012).at({ y: 1.09, rx: 0.16 }), c);
  p.add('screen', box(0.37, 0.36, 0.012, 0.004).at({ y: 0.82, z: 0.2 }), hex('#1a1c1e'));
  p.add('paint', box(0.31, 0.3, 0.004, 0.001).at({ y: 0.82, z: 0.208 }), hex('#b9b4a6'));
  if (d) {
    for (let i = 0; i < 5; i++) p.add('paint', box(0.26 - (i % 3) * 0.05, 0.014, 0.002, 0.0005).at({ x: -0.01 - (i % 3) * 0.02, y: 0.93 - i * 0.05, z: 0.211 }), hex(i ? '#6a665e' : '#23211e'));
    p.add('steel', tube(curve([[-0.1, 0.6, 0.2], [-0.09, 0.6, 0.235], [0.09, 0.6, 0.235], [0.1, 0.6, 0.2]], 4), 0.008, 6), ZINC);
  }
  p.add('steel', box(0.1, 0.13, 0.03, 0.006).at({ x: 0.16, y: 0.49, z: 0.205 }), STEEL);
  return p.shade({ reach: 0.2, rays: 32, least: 0.45 });
}

/** A bollard: a tapered cast post, two rings, a domed cap. */
const bollard = (d, _s, name) =>
  new Piece(name)
    .add('iron', lathe([[0.11, 0], [0.11, 0.05], [0.085, 0.08], [0.075, 0.7], [0.09, 0.71], [0.09, 0.75], [0.075, 0.76], [0.072, 0.86], [0.05, 0.92], [0, 0.94]], d ? 18 : 9), IRON)
    .add('paint', lathe([[0.0785, 0.56], [0.0785, 0.64]], d ? 18 : 9), hex('#c9c6bd'))
    .shade({ reach: 0.12, rays: 24, least: 0.5 });

/** A litter bin: a slatted steel drum under a rain hood. */
function litter(d, _s, name) {
  const p = new Piece(name);
  const n = d ? 22 : 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    p.add('iron', box(d ? 0.05 : 0.1, 0.72, 0.008, d ? 0.002 : 0).at({ x: Math.sin(a) * 0.29, y: 0.47, z: Math.cos(a) * 0.29, ry: a }), IRON.map((v) => v * 1.4));
  }
  p.add('iron', [lathe([[0.3, 0.05], [0.31, 0.06], [0.31, 0.1], [0.3, 0.11]], n), lathe([[0.3, 0.82], [0.315, 0.83], [0.315, 0.87], [0.27, 0.88]], n), lathe([[0.2, 0], [0.2, 0.05], [0.3, 0.05]], n)], IRON.map((v) => v * 1.4));
  p.add('iron', lathe([[0.26, 0.08], [0.26, 0.8], [0.2, 0.8], [0.2, 0.3], [0, 0.3]], n), IRON.map((v) => v * 0.6));
  for (let i = 0; i < 4; i++) p.add('iron', rod([Math.sin((i / 4) * TAU + 0.78) * 0.28, 0.86, Math.cos((i / 4) * TAU + 0.78) * 0.28], [Math.sin((i / 4) * TAU + 0.78) * 0.26, 1.06, Math.cos((i / 4) * TAU + 0.78) * 0.26], 0.01, 5), IRON);
  p.add('iron', lathe([[0.3, 1.04], [0.31, 1.06], [0.24, 1.12], [0.1, 1.17], [0, 1.18]], n), IRON.map((v) => v * 1.4));
  return p.shade({ reach: 0.25, rays: 32, least: 0.3 });
}

/** A parcel locker-like mail box: a rounded blue steel box on four feet. No name on it. */
function mailbox(d, _s, name) {
  const p = new Piece(name);
  const blue = hex('#173a63');
  const plan = rectPlan(0.56, 0.52, 0.03, 2, 1);
  p.add('paint', loft(plan, [[0.004, 0.16], [0, 0.17], [0, 1.02]], { rings: 1 }), blue);
  // the barrel top
  p.add('paint', grid(1, d ? 12 : 6, (u, v) => [lerp(-0.28, 0.28, u), 1.02 + Math.sin(v * Math.PI) * 0.24, Math.cos(v * Math.PI) * 0.26]), blue);
  for (const x of [-1, 1]) {
    const s = new Soup();
    const m = d ? 12 : 6;
    for (let i = 0; i < m; i++) {
      const [a, b] = [(i / m) * Math.PI, ((i + 1) / m) * Math.PI];
      const P = (t) => [x * 0.28, 1.02 + Math.sin(t) * 0.24, Math.cos(t) * 0.26];
      if (x > 0) s.tri([x * 0.28, 1.02, 0], P(b), P(a));
      else s.tri([x * 0.28, 1.02, 0], P(a), P(b));
    }
    p.add('paint', s, blue);
  }
  for (const [x, z] of [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]]) p.add('iron', box(0.06, 0.17, 0.06, 0.004).at({ x, y: 0.085, z }), IRON);
  p.add('iron', box(0.4, 0.03, 0.02, 0.005).at({ y: 1.1, z: 0.252, rx: -0.3 }), IRON);
  p.add('paint', box(0.44, 0.34, 0.012, 0.004).at({ y: 0.5, z: 0.262 }), blue.map((v) => v * 0.85));
  p.add('steel', box(0.05, 0.06, 0.012, 0.003).at({ x: 0.16, y: 0.5, z: 0.27 }), STEEL);
  return p.shade({ reach: 0.2, rays: 32, least: 0.45 });
}

/** Traffic lights: a yellow-black housing of three lamps with their visors, hung or on a post's side. */
function signal(d, _s, name) {
  const p = new Piece(name);
  p.add('paint', box(0.34, 1.02, 0.2, 0.02).at({ y: 0.51 }), hex('#1a1a18'));
  p.add('paint', box(0.52, 1.2, 0.012, 0.004).at({ y: 0.51, z: -0.02 }), hex('#0c0c0b'));
  for (const y of [0.18, 0.51, 0.84]) {
    const n = d ? 14 : 7;
    const s = new Soup();
    for (let i = 0; i < n; i++) {
      // a visor: a tube cut away underneath
      const [a, b] = [i, i + 1].map((k) => -0.35 + (k / n) * (Math.PI + 0.7));
      const P = (t, z) => [Math.cos(t) * 0.125, y + Math.sin(t) * 0.125, z];
      const z1 = 0.1 + 0.2;
      s.quad(P(a, 0.1), P(b, 0.1), P(b, z1), P(a, z1), [0, 0], [1, 0], [1, 1], [0, 1]);
      s.quad(P(a, 0.1), P(a, z1), P(b, z1), P(b, 0.1), [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    p.add('paint', s, hex('#141413'));
  }
  return p.shade({ reach: 0.2, rays: 32, least: 0.35, floor: false });
}

/** A street sign's post with nothing on it: a perforated square tube. */
const signpost = (d, _s, name) => new Piece(name).add('steel', [box(0.05, 2.9, 0.05, 0.004).at({ y: 1.45 }), box(0.09, 0.5, 0.09, 0.004).at({ y: 0.1 })], ZINC);

/** A hoop to lock a bicycle to. */
const hoop = (d, _s, name) =>
  new Piece(name)
    .add('steel', tube(curve([[-0.36, 0, 0], [-0.36, 0.55, 0], [-0.24, 0.82, 0], [0.24, 0.82, 0], [0.36, 0.55, 0], [0.36, 0, 0]], d ? 6 : 3), 0.025, d ? 9 : 5), STEEL)
    .add('steel', [-0.36, 0.36].map((x) => lathe([[0.07, 0], [0.07, 0.01], [0.03, 0.016]], 10).at({ x })), STEEL)
    .shade({ reach: 0.1, rays: 24, least: 0.6 });

/**
 * A street tree: a leaning trunk dividing into limbs, its crown a few score sprays of leaves
 * (leaf-cluster cards) set round the limbs' ends, shaded from the crown's own middle so it reads as
 * one round mass.
 */
function tree(d, _s, name) {
  const p = new Piece(name);
  const rnd = rng({ 'tree-a': 11, 'tree-b': 29, 'tree-c': 47 }[name] ?? 5);
  const H = 3.1 + rnd() * 0.5;
  const lean = [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5];
  const seg = d ? 9 : 5;
  const trunk = curve([[0, -0.05, 0], [lean[0] * 0.1, H * 0.35, lean[1] * 0.2], [lean[0] * 0.55, H * 0.7, lean[1] * 0.5], [lean[0], H, lean[1]]], d ? 4 : 2);
  const bark = (s) => {
    const out = s.map((v) => v, (n) => n);
    out.t = out.t.map((v, i) => (i % 2 ? v * 0.55 : v * 2.2));
    return out;
  };
  p.add('bark', bark(tube(trunk, (t) => 0.115 - 0.045 * t + 0.05 * Math.exp(-t * 14), seg)));
  const tips = [];
  const limbs = d ? 7 : 4;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * TAU + rnd() * 0.7;
    const y0 = H * (0.72 + 0.28 * (i / limbs));
    const r = 1.0 + rnd() * 0.7;
    const up = 0.9 + rnd() * 1.4;
    const k = y0 / H;
    const from = [lean[0] * k, y0, lean[1] * k];
    const mid = [from[0] + Math.cos(a) * r * 0.45, y0 + up * 0.55, from[2] + Math.sin(a) * r * 0.45];
    const to = [from[0] + Math.cos(a) * r, y0 + up, from[2] + Math.sin(a) * r];
    p.add('bark', bark(tube(curve([from, mid, to], d ? 3 : 1), (t) => 0.05 - 0.034 * t, d ? 6 : 4)));
    tips.push(mid, to, [lerp(mid[0], to[0], 0.5), lerp(mid[1], to[1], 0.5) + 0.2, lerp(mid[2], to[2], 0.5)]);
  }
  tips.push([lean[0], H + 1.9, lean[1]]);
  const C = [lean[0], H + 0.95, lean[1]];
  const cards = d ? 130 : 34;
  const size = d ? 1.05 : 1.75;
  const leaves = new Soup();
  leaves.n = [];
  leaves.c = [];
  for (let i = 0; i < cards; i++) {
    const t = tips[i % tips.length];
    const at = [t[0] + (rnd() - 0.5) * 1.3, t[1] + (rnd() - 0.45) * 1.0, t[2] + (rnd() - 0.5) * 1.3];
    const out = [at[0] - C[0], (at[1] - C[1]) * 1.2, at[2] - C[2]];
    const l = Math.hypot(...out) || 1;
    const s = size * (0.75 + rnd() * 0.5);
    // a card turned any way, but more often lying out along the crown than edge on to it
    const yaw = rnd() * TAU;
    const tilt = (rnd() - 0.5) * 1.5;
    const [cy, sy, ct, st] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tilt), Math.sin(tilt)];
    const U = [cy, 0, -sy];
    const V = [sy * st, ct, cy * st];
    const P = (u, v) => [0, 1, 2].map((k) => at[k] + (U[k] * u + V[k] * v) * s);
    const q = [P(-0.5, -0.5), P(0.5, -0.5), P(0.5, 0.5), P(-0.5, 0.5)];
    const N = q.map((c) => {
      const n = [c[0] - C[0], (c[1] - C[1]) * 0.9 + 0.35, c[2] - C[2]];
      const m = Math.hypot(...n) || 1;
      return n.map((v) => v / m);
    });
    // one of the four sprays in the picture
    const [u0, v0] = [(i % 2) * 0.5, ((i >> 1) % 2) * 0.5];
    const T = [[u0 + 0.004, v0 + 0.496], [u0 + 0.496, v0 + 0.496], [u0 + 0.496, v0 + 0.004], [u0 + 0.004, v0 + 0.004]];
    leaves.quad(...q, ...T, N);
    const shade = lerp(0.42, 1, smooth(0.3, 1.7, l)) * (0.8 + rnd() * 0.35);
    const warm = rnd() * 0.16;
    for (let c = 0; c < 6; c++) leaves.c.push(shade * (1 + warm), shade, shade * (1 - warm));
  }
  return p.add('leaf', leaves);
}

/** A clipped hedge's metre: sprays standing out of a dark core, for planters and beds. */
function hedge(d, _s, name) {
  const p = new Piece(name);
  const rnd = rng(71);
  const [w, h, dp] = [1, 0.62, 0.62];
  const s = new Soup();
  s.n = [];
  s.c = [];
  const cards = d ? 46 : 14;
  for (let i = 0; i < cards; i++) {
    const face = i % 5;
    const [a, b] = [rnd(), rnd()];
    const n = [[0, 1, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [rnd() < 0.5 ? 1 : -1, 0.2, 0]][face];
    const at = face === 0 || face === 3 ? [(a - 0.5) * w, h - 0.05, (b - 0.5) * dp * 0.8] : face === 4 ? [n[0] * w * 0.46, h * (0.2 + 0.7 * a), (b - 0.5) * dp] : [(a - 0.5) * w, h * (0.15 + 0.75 * b), n[2] * dp * 0.44];
    const size = (d ? 0.34 : 0.62) * (0.8 + rnd() * 0.5);
    const j = n.map((v) => v + (rnd() - 0.5) * 0.9);
    const l = Math.hypot(...j);
    const N = j.map((v) => v / l);
    const up = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const U0 = [up[1] * N[2] - up[2] * N[1], up[2] * N[0] - up[0] * N[2], up[0] * N[1] - up[1] * N[0]];
    const ul = Math.hypot(...U0);
    const U = U0.map((v) => v / ul);
    const V = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]];
    const P = (u, v) => [0, 1, 2].map((k) => at[k] + (U[k] * u + V[k] * v) * size);
    const [u0, v0] = [(i % 2) * 0.5, ((i >> 1) % 2) * 0.5];
    s.quad(P(-0.5, -0.5), P(0.5, -0.5), P(0.5, 0.5), P(-0.5, 0.5), [u0 + 0.004, v0 + 0.496], [u0 + 0.496, v0 + 0.496], [u0 + 0.496, v0 + 0.004], [u0 + 0.004, v0 + 0.004], [n, n, n, n]);
    const k = lerp(0.5, 1, at[1] / h) * (0.8 + rnd() * 0.35);
    for (let c = 0; c < 6; c++) s.c.push(k, k, k);
  }
  p.add('leaf', s);
  p.add('soil', box(w, h - 0.1, dp - 0.12, 0.02).at({ y: (h - 0.1) / 2 }), [0.012, 0.018, 0.008]);
  return p;
}

/** A rooftop water tank: cedar staves in iron hoops under a shingled cone, on a steel stand. */
function tank(d, _s, name) {
  const p = new Piece(name);
  const n = d ? 20 : 10;
  const [r, y0, y1] = [1.35, 2.0, 4.7];
  p.add('wood', lathe([[r * 0.98, y0], [r, y0 + 0.02], [r * 0.95, y1]], n, { grain: 'up' }), hex('#5c4632'));
  p.add('wood', lathe([[r * 1.06, y1 - 0.02], [r * 1.08, y1 + 0.04], [0.12, y1 + 0.95], [0, y1 + 1.0]], n), hex('#3a342e'));
  for (let i = 0; i < (d ? 6 : 3); i++) {
    const y = y0 + 0.2 + i * (d ? 0.42 : 0.9);
    p.add('iron', lathe([[r * 1.0, y - 0.02], [r * 1.012, y], [r * 1.0, y + 0.02]], n), IRON);
  }
  const L = r * 0.72;
  for (const [x, z] of [[-L, -L], [L, -L], [L, L], [-L, L]]) p.add('iron', box(0.12, y0, 0.12, 0).at({ x, y: y0 / 2, z }), IRON);
  for (const s of [-1, 1]) p.add('iron', [box(L * 2.4, 0.16, 0.1, 0).at({ y: y0 - 0.08, z: s * L }), box(0.1, 0.16, L * 2.4, 0).at({ y: y0 - 0.1, x: s * L }), rod([-L, 0.1, s * L], [L, y0 - 0.2, s * L], 0.02, 4), rod([L, 0.1, s * L], [-L, y0 - 0.2, s * L], 0.02, 4)], IRON);
  return p.shade({ reach: 0.8, rays: 24, least: 0.35 });
}

/** A rooftop air handler: a sheet-metal box, its louvres, two fans on top. */
function hvac(d, _s, name) {
  const p = new Piece(name);
  p.add('steel', [box(2.6, 1.3, 1.5, 0.02).at({ y: 0.95 }), box(2.7, 0.08, 1.6, 0.01).at({ y: 1.62 })], ZINC);
  p.add('iron', [-1.1, 1.1].map((x) => box(0.12, 0.3, 1.5, 0).at({ x, y: 0.15 })), IRON);
  if (d) for (let i = 0; i < 9; i++) p.add('iron', box(1.1, 0.06, 0.03, 0).at({ x: -0.6, y: 0.5 + i * 0.1, z: 0.755, rx: 0.5 }), IRON.map((v) => v * 3));
  for (const x of [-0.65, 0.65]) p.add('iron', lathe([[0.5, 1.66], [0.5, 1.86], [0.46, 1.86], [0.44, 1.72], [0.08, 1.74], [0, 1.78]], d ? 18 : 9).at({ x }), IRON.map((v) => v * 2));
  return p.shade({ reach: 0.5, rays: 24, least: 0.4 });
}

/** A roof's mushroom vent. */
const vent = (d, _s, name) => new Piece(name).add('steel', lathe([[0.2, 0], [0.2, 0.55], [0.38, 0.6], [0.4, 0.66], [0.22, 0.82], [0, 0.86]], d ? 14 : 7), ZINC);

// --- the terrace ------------------------------------------------------------------------------------

const TEAK = hex('#a8784c');
const CANVAS = hex('#d9d2c3');

/** A cushion: a boxed pad w by d by h, crowned, its seams piped. */
function pad(w, dp, h, d, { r = 0.05, crown = 0.018 } = {}) {
  const plan = rectPlan(w, dp, r, d ? 4 : 2, d ? 4 : 2);
  const top = loft(plan, [[0.012, 0.004], [0.002, h * 0.22], [0, h * 0.5], [0.004, h * 0.8], [0.02, h - 0.006]], { rings: d ? 5 : 2, crown: (k) => crown * smooth(0, 0.8, k) + 0.004, bottom: true, crease: 70 });
  return top;
}
const cord = (w, dp, y, d) => (d ? tube(rectPlan(w, dp, 0.05, 4, 1)(0.004).map(([x, z]) => [x, y, z]), 0.006, 5, { closed: true }) : null);

/** A teak lounger with a buttoned pad, its back raised; the head at +x (the plan's), 2 m long, the seat at 0.42. */
function lounger(d, _s, name) {
  const p = new Piece(name);
  for (const z of [-0.35, 0.35]) p.add('wood', [box(2.0, 0.09, 0.045, 0.008).at({ y: 0.25, z }), ...[-0.86, 0.72].map((x) => box(0.06, 0.25, 0.05, 0.008).at({ x, y: 0.125, z }))], TEAK);
  p.add('wood', [-0.98, 0.98].map((x) => box(0.045, 0.08, 0.7, 0.008).at({ x, y: 0.25 })), TEAK);
  const slats = d ? 15 : 4;
  for (let i = 0; i < slats; i++) p.add('wood', box(d ? 0.062 : 0.26, 0.018, 0.66, 0.004).at({ x: lerp(-0.9, 0.36, i / (slats - 1)), y: 0.3 }), TEAK);
  // two wheels at the head, brass-hubbed
  for (const z of [-0.41, 0.41]) p.add('wood', lathe([[0, -0.018], [0.1, -0.018], [0.108, 0], [0.1, 0.018], [0, 0.018]], d ? 16 : 8).at({ x: 0.8, y: 0.108, z, rx: Math.PI / 2 }), TEAK);
  // the raised back: its frame and slats on a hinge at x = 0.42
  const back = (s) => s.at({ x: 0.42, y: 0.31, rz: 0.72 });
  p.add('wood', [-0.3, 0.3].map((z) => back(box(0.8, 0.03, 0.045, 0.006).at({ x: 0.4, z }))), TEAK);
  for (let i = 0; i < (d ? 9 : 3); i++) p.add('wood', back(box(d ? 0.062 : 0.2, 0.016, 0.62, 0.003).at({ x: lerp(0.06, 0.76, i / (d ? 8 : 2)), y: 0.02 })), TEAK);
  p.add('steel', rod([0.86, 0.29, -0.28], [0.72, 0.56, -0.28], 0.009, 5), ZINC).add('steel', rod([0.86, 0.29, 0.28], [0.72, 0.56, 0.28], 0.009, 5), ZINC);
  p.add('cloth', pad(1.36, 0.66, 0.105, d).at({ x: -0.27, y: 0.31 }), CANVAS);
  p.add('cloth', cord(1.36, 0.66, 0.08, d)?.at({ x: -0.27, y: 0.31 }), CANVAS.map((v) => v * 0.75));
  p.add('cloth', back(pad(0.78, 0.66, 0.1, d).at({ x: 0.42, y: 0.03 })), CANVAS);
  p.add('cloth', back(pad(0.2, 0.46, 0.09, d, { r: 0.04, crown: 0.03 }).at({ x: 0.68, y: 0.115 })), hex('#a8492f'));
  // a folded towel over the foot
  if (d) p.add('cloth', pad(0.34, 0.5, 0.05, d, { r: 0.02, crown: 0.004 }).at({ x: -0.72, y: 0.415 }), hex('#e8e6e0'));
  return p.shade({ reach: 0.3, rays: d ? 48 : 24, least: 0.35 });
}

/** The terrace's sofa, the lounge sofa's size (furniture-spec.ts): deep cushions in a teak frame. */
function terraceSofa(d, _s, name) {
  const p = new Piece(name);
  const [w, dp, top] = [2.2, 0.8, 0.375];
  for (const x of [-1, 1]) {
    p.add('wood', [box(0.07, 0.6, 0.07, 0.012).at({ x: x * (w / 2 - 0.04), y: 0.3, z: dp / 2 - 0.05 }), box(0.07, 0.74, 0.07, 0.012).at({ x: x * (w / 2 - 0.04), y: 0.37, z: -dp / 2 + 0.05 }), box(0.1, 0.035, dp, 0.012).at({ x: x * (w / 2 - 0.05), y: 0.615 })], TEAK);
    for (let i = 0; i < (d ? 5 : 2); i++) p.add('wood', box(0.02, 0.36, 0.045, 0.004).at({ x: x * (w / 2 - 0.045), y: 0.42, z: lerp(-0.26, 0.26, i / (d ? 4 : 1)) }), TEAK);
  }
  p.add('wood', [box(w - 0.08, 0.09, 0.035, 0.008).at({ y: 0.2, z: dp / 2 - 0.04 }), box(w - 0.08, 0.09, 0.035, 0.008).at({ y: 0.2, z: -dp / 2 + 0.04 }), box(w - 0.08, 0.06, 0.035, 0.008).at({ y: 0.7, z: -dp / 2 + 0.04 }), box(w - 0.1, 0.02, dp - 0.1, 0.002).at({ y: 0.215 })], TEAK);
  for (let i = 0; i < (d ? 18 : 5); i++) p.add('wood', box(0.045, 0.44, 0.018, 0.003).at({ x: lerp(-0.98, 0.98, i / (d ? 17 : 4)), y: 0.46, z: -dp / 2 + 0.04 }), TEAK);
  const grey = hex('#8f8d86');
  for (const x of [-0.655, 0, 0.655]) {
    p.add('cloth', pad(0.645, 0.64, top - 0.228, d, { crown: 0.02 }).at({ x, y: 0.228, z: 0.05 }), grey);
    p.add('cloth', cord(0.645, 0.64, top - 0.25, d)?.at({ x, y: 0.228, z: 0.05 }), grey.map((v) => v * 0.7));
    p.add('cloth', pad(0.64, 0.42, 0.16, d, { crown: 0.035 }).at({ x, y: 0.6, z: -0.3, rx: Math.PI / 2 - 0.2 }).map((v) => v), grey);
  }
  for (const [x, c, r] of [[-0.8, '#a8492f', 0.3], [0.78, '#2f4a56', -0.25], [0.45, '#c9a25e', 0.12]]) p.add('cloth', pad(0.4, 0.4, 0.12, d, { r: 0.05, crown: 0.045 }).at({ x, y: 0.56, z: -0.12, rx: Math.PI / 2 - 0.35, rz: r }), hex(c));
  return p.shade({ reach: 0.32, rays: d ? 56 : 24, least: 0.3 });
}

/** A fire table: a cast-concrete trough 1.9 by 0.72, a black steel burner pan of lava glass, glass guards. */
function fireTable(d, _s, name) {
  const p = new Piece(name);
  const warm = hex('#8d8579');
  p.add('stone', loft(rectPlan(1.8, 0.64, 0.02, 2, 2), [[0.02, 0], [0, 0.012], [0, 0.34]], { rings: 1 }), warm);
  // the slab: a frame round the pan
  for (const z of [-1, 1]) p.add('stone', box(1.94, 0.07, 0.2, 0.008).at({ y: 0.385, z: z * 0.28 }), warm);
  for (const x of [-1, 1]) p.add('stone', box(0.2, 0.07, 0.36, 0.008).at({ x: x * 0.87, y: 0.385 }), warm);
  p.add('iron', box(1.54, 0.02, 0.36, 0).at({ y: 0.36 }), IRON);
  const rnd = rng(5);
  const m = d ? 150 : 24;
  for (let i = 0; i < m; i++) {
    const s = (d ? 0.022 : 0.05) * (0.7 + rnd() * 0.9);
    p.add('stone', lathe([[0, -s], [s, 0], [0, s]], 4).at({ x: (rnd() - 0.5) * 1.46, y: 0.378 + rnd() * 0.012, z: (rnd() - 0.5) * 0.3, rx: rnd() * 3, ry: rnd() * 3 }), hex(rnd() < 0.4 ? '#2a1c14' : '#17181a'));
  }
  for (const z of [-0.2, 0.2]) p.add('steel', [-0.76, 0.76].map((x) => lathe([[0.012, 0.42], [0.012, 0.6], [0, 0.605]], 8).at({ x, z })), ZINC);
  return p.shade({ reach: 0.2, rays: d ? 40 : 20, least: 0.35 });
}

/** A pier telescope: a cast column, a yoke and a fat brass-trimmed barrel, looking out to -x. */
function telescope(d, _s, name) {
  const p = new Piece(name);
  const n = d ? 22 : 10;
  const green = hex('#26362f');
  const brass = hex('#a8823f');
  p.add('paint', lathe([[0.23, 0], [0.23, 0.03], [0.2, 0.05], [0.12, 0.09], [0.075, 0.18], [0.065, 0.86], [0.09, 0.9], [0.1, 0.96], [0.06, 1.0], [0.05, 1.06]], n), green);
  p.add('metal', lathe([[0.079, 0.5], [0.082, 0.52], [0.079, 0.54]], n), brass);
  // the coin box on the column
  p.add('paint', box(0.13, 0.2, 0.12, 0.012).at({ x: 0.03, y: 0.76, z: 0.09 }), green);
  p.add('metal', [box(0.05, 0.004, 0.012, 0).at({ x: 0.03, y: 0.83, z: 0.152 }), box(0.08, 0.05, 0.006, 0.002).at({ x: 0.03, y: 0.73, z: 0.152 })], brass);
  for (const z of [-0.15, 0.15]) p.add('paint', box(0.06, 0.3, 0.02, 0.008).at({ y: 1.18, z }), green);
  p.add('paint', box(0.06, 0.03, 0.32, 0.008).at({ y: 1.05 }), green);
  const barrel = (s) => s.at({ y: 1.26, rz: Math.PI / 2 - 0.1 });
  p.add('paint', barrel(lathe([[0.0, -0.36], [0.07, -0.36], [0.085, -0.32], [0.11, -0.12], [0.118, 0.0], [0.118, 0.3], [0.128, 0.31], [0.128, 0.4], [0.112, 0.4], [0.108, 0.34], [0, 0.34]], n)), green);
  p.add('metal', [lathe([[0.121, 0.285], [0.131, 0.29], [0.131, 0.31], [0.121, 0.315]], n), lathe([[0.112, -0.13], [0.118, -0.12], [0.112, -0.1]], n), lathe([[0.03, -0.46], [0.045, -0.45], [0.045, -0.36], [0, -0.36]], n), lathe([[0.02, -0.02], [0.02, 0.02], [0, 0.03]], 10).at({ z: 0.17, rx: Math.PI / 2 }), lathe([[0.02, -0.02], [0.02, 0.02], [0, 0.03]], 10).at({ z: -0.17, rx: -Math.PI / 2 })].map((s, i) => (i < 3 ? barrel(s) : s.at({ y: 1.26 }))), brass);
  p.add('screen', barrel(lathe([[0.106, 0.35], [0, 0.352]], n)), hex('#0c1418'));
  return p.shade({ reach: 0.2, rays: d ? 40 : 20, least: 0.4 });
}

/** A side table: a teak round on a turned steel stem. */
const sideTable = (d, _s, name) =>
  new Piece(name)
    .add('wood', lathe([[0.2, 0.45], [0.258, 0.455], [0.262, 0.47], [0.255, 0.48], [0, 0.48]], d ? 22 : 10), TEAK)
    .add('steel', lathe([[0.17, 0], [0.17, 0.012], [0.03, 0.025], [0.018, 0.06], [0.018, 0.42], [0.06, 0.45]], d ? 16 : 8), ZINC)
    .shade({ reach: 0.15, rays: 24, least: 0.5 });

/** A round terrazzo pot, 1 m across at the lip and 1 m tall (the plan scales it). */
const pot = (d, _s, name) =>
  new Piece(name).add('stone', lathe([[0.36, 0], [0.38, 0.02], [0.47, 0.5], [0.5, 0.94], [0.5, 0.985], [0.485, 1], [0.44, 1], [0.43, 0.95], [0.42, 0.9]], d ? 32 : 14), hex('#b8ad9c')).add('soil', lathe([[0.425, 0.92], [0, 0.94]], d ? 20 : 10), [0.02, 0.014, 0.01]).shade({ reach: 0.2, rays: 24, least: 0.5 });

/** A parasol, open: eight canvas panels on ribs, a teak pole in a stone foot. */
function parasol(d, _s, name) {
  const p = new Piece(name);
  const n = 8;
  const [r, y0, y1] = [1.5, 2.12, 2.66];
  const s = new Soup();
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const m = d ? 5 : 2;
    const P = (t, u) => {
      const [x0, z0, x1, z1] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
      const rr = r * t;
      const sag = 0.1 * Math.sin(u * Math.PI) * t;
      return [lerp(x0, x1, u) * rr, lerp(y1, y0, t ** 1.15) - sag * 0.8, lerp(z0, z1, u) * rr];
    };
    for (let j = 0; j < m; j++) for (let k = 0; k < 2; k++) {
      const q = [P((j + 1) / m, k / 2), P((j + 1) / m, (k + 1) / 2), P(j / m, (k + 1) / 2), P(j / m, k / 2)];
      const T = q.map((v) => [v[0], v[2]]);
      s.quad(...q, ...T);
      s.quad(...[...q].reverse(), ...[...T].reverse());
    }
  }
  s.crease = 60;
  p.add('cloth', s, CANVAS);
  p.add('wood', lathe([[0.026, 0.05], [0.026, 2.7], [0.03, 2.72], [0, 2.78]], 10), TEAK);
  if (d) for (let i = 0; i < n; i++) p.add('wood', rod([0, 2.2, 0], [Math.sin((i / n) * TAU) * 0.85, 2.36, Math.cos((i / n) * TAU) * 0.85], 0.008, 4), TEAK);
  p.add('stone', lathe([[0.3, 0], [0.3, 0.06], [0.27, 0.08], [0.05, 0.09]], d ? 20 : 10), hex('#77716a'));
  return p.shade({ reach: 0.5, rays: 24, least: 0.55 });
}

const cafe = async (d, stage, name) => {
  const p = new Piece(name);
  const chair = name === 'cafe-chair';
  const s = await found(stage, 'outdoor_table_chair_set_01', { which: chair ? /chair_01$/ : /table$/, tris: d ? (chair ? 800 : 620) : chair ? 170 : 130, seams: 0.3 });
  return p.add(chair ? 'cafe-chair' : 'cafe-table', stand(s)).shade({ reach: 0.2, rays: 32, least: 0.4 });
};

export const PIECES = {
  aircon: scan('exterior_aircon_unit', 'aircon', { which: /^exterior_aircon_unit$/, mat: /_01$/ }, [620, 90]),
  hydrant: scan('fire_hydrant', 'hydrant', { which: /aged$/ }, [1500, 240]),
  'util-a': scan('utility_box_01', 'util-a', {}, [560, 120]),
  'util-b': scan('utility_box_02', 'util-b', {}, [640, 130]),
  // (its frame lies flush: the cover's face a hair over the road)
  manhole: scan('water_manhole_cover', 'manhole', {}, [700, 90]),
  bench,
  'escape-a': (d, stage, name) => escape(d, stage, name, true),
  'escape-b': (d, stage, name) => escape(d, stage, name, false),
  lantern,
  meter,
  'newsbox-a': newsbox,
  'newsbox-b': newsbox,
  bollard,
  litter,
  mailbox,
  signal,
  signpost,
  hoop,
  'tree-a': tree,
  'tree-b': tree,
  'tree-c': tree,
  hedge,
  tank,
  hvac,
  vent,
  'cafe-chair': cafe,
  'cafe-table': cafe,
  lounger,
  'terrace-sofa': terraceSofa,
  'fire-table': fireTable,
  telescope,
  'side-table': sideTable,
  pot,
  parasol,
};
