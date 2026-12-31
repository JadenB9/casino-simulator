// The pieces that give the floor's rooms their purpose (client/public/assets/models/decor-*.bin,
// built by scripts/assets-decor.mjs): the concierge's desk, its key rack and the luggage cart in the
// lobby, the flowers in its middle, the bar's booths and its stage's microphone, the lounge's
// bookcases and long-case clock, brass posts and velvet ropes, the cashier's writing desk, the poker
// room's cup, the bingo hall's prizes and bunting, the parlour's lucky cat and capsule machines, the
// yard's stall and tyres, and the lamps on the walls. Sizes from furniture-spec.ts. `plain-*`
// materials take their colour from the corners (client world/pieces.ts FINISHES).

import { FURNITURE } from '../../client/src/world/furniture-spec.ts';
import { counterBay } from './fittings.mjs';
import { Piece, Soup, TAU, box, circle, clamp, curve, grid, lathe, lerp, rng, rod, roundRect, sweep, tube } from './kit.mjs';
import { run } from './stations.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);
const lin = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const LIT = ['shade', 'bulb-soft', 'glass-clear'];
const done = (p, d, o = {}) => p.shade({ reach: 0.3, rays: pick(d, 56, 36), skip: LIT, ...o });

/** A whole piece stood in another. */
function stand(out, p, at) {
  for (const [mat, s] of p.parts) {
    const q = new Soup();
    [q.p, q.t, q.n, q.c] = [s.p, s.t, s.n, s.c];
    out.add(mat, q.at(at));
  }
}

/** A ball, `nu` round and `nv` down it; `f` shapes it. */
const ball = (r, nu, nv, f = (p) => p) =>
  grid(nu, nv, (u, v) => {
    const [a, b] = [u * TAU, (v - 0.5) * Math.PI];
    return f([Math.sin(a) * Math.cos(b) * r, Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r]);
  });

// --- the lobby -------------------------------------------------------------------------------------------

/** The concierge's desk: the bank's panelled bays on three sides, a black marble top, a bell, a lamp and the book. */
export function concierge(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const [W, D, H] = [w - 0.1, deep - 0.1, h - 0.04];
  for (const e of [-1, 1]) stand(out, counterBay('bay', { w: W / 2, h: H }, { d }), { x: (e * W) / 4, z: D / 2 });
  for (const e of [-1, 1]) stand(out, counterBay('side', { w: D, h: H }, { d }), { x: (e * W) / 2, ry: (e * Math.PI) / 2 });
  out.add('mahogany', box(W, H - 0.02, 0.02, 0).at({ y: H / 2, z: -D / 2 + 0.03 }), 0.7);
  out.add('marble', box(w, 0.04, deep, 0.008).at({ y: h - 0.02 }));
  // the bell
  out.add('brass', lathe([[0.05, 0], [0.052, 0.004], [0.05, 0.012], [0.03, 0.014]], pick(d, 24, 12)).at({ x: 0.32, y: h, z: 0.12 }));
  out.add('chrome', lathe([[0.044, 0.016], [0.043, 0.026], [0.034, 0.042], [0.016, 0.051], [0, 0.053]], pick(d, 24, 12)).at({ x: 0.32, y: h, z: 0.12 }));
  out.add('brass', lathe([[0.005, 0.05], [0.005, 0.06], [0.0075, 0.064], [0, 0.068]], pick(d, 10, 6)).at({ x: 0.32, y: h, z: 0.12 }));
  // the book, open, a pen across it
  out.add('page', [-1, 1].map((e) => box(0.17, 0.014, 0.24, 0.003).at({ x: -0.2 + e * 0.086, y: h + 0.013, z: 0.05, rz: e * 0.05 })));
  out.add('leather-red', box(0.37, 0.007, 0.265, 0.002).at({ x: -0.2, y: h + 0.0035, z: 0.05 }));
  out.add('brass', rod([-0.16, h + 0.026, 0.12], [-0.06, h + 0.028, 0.0], 0.004, 5));
  bankerLamp(out, { x: -0.72, y: h, z: 0.02 }, d);
  // a little rack of leaflets
  for (let i = 0; i < 4; i++) out.add('plain-matte', box(0.1, 0.2, 0.008, 0).at({ x: 0.66 + (i - 1.5) * 0.115, y: h + 0.105, z: 0.02, rx: -0.2 }), lin(['#7d1f2b', '#1d3f63', '#1d5a46', '#b88a3a'][i]));
  out.add('mahogany', box(0.5, 0.035, 0.08, 0.004).at({ x: 0.66, y: h + 0.018, z: 0.03 }));
  return done(out, d);
}

/** A brass desk lamp under a green glass shade. */
function bankerLamp(out, at, d) {
  const { x, y, z } = at;
  out.add('brass', lathe([[0.075, 0], [0.078, 0.005], [0.07, 0.016], [0.03, 0.024], [0.011, 0.036], [0.009, 0.06], [0.009, 0.3]], pick(d, 22, 10), { crease: 45 }).at({ x, y, z }));
  const L = 0.28;
  const n = pick(d, 12, 6);
  const arc = (r) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(-1.45, 1.45, i / n); return [Math.sin(a) * r, Math.cos(a) * r * 0.72]; });
  const hood = new Soup();
  hood.crease = 60;
  const [o, i] = [arc(0.085), arc(0.081)];
  for (let k = 0; k < n; k++) {
    hood.quad([-L / 2, o[k][1], o[k][0]], [L / 2, o[k][1], o[k][0]], [L / 2, o[k + 1][1], o[k + 1][0]], [-L / 2, o[k + 1][1], o[k + 1][0]], [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  for (const e of [-1, 1]) for (let k = 0; k < n; k++) hood.tri([(e * L) / 2, 0, 0], [(e * L) / 2, o[k][1], o[k][0]], [(e * L) / 2, o[k + 1][1], o[k + 1][0]]);
  out.add('plain-paint', hood.outward().at({ x, y: y + 0.29, z }), lin('#0d6b46'));
  const under = new Soup();
  for (let k = 0; k < n; k++) under.quad([-L / 2, i[k + 1][1], i[k + 1][0]], [L / 2, i[k + 1][1], i[k + 1][0]], [L / 2, i[k][1], i[k][0]], [-L / 2, i[k][1], i[k][0]], [0, 0], [1, 0], [1, 1], [0, 1]);
  out.add('bulb-soft', under.at({ x, y: y + 0.29, z }));
  out.add('brass', rod([x, y + 0.29, z], [x, y + 0.362, z], 0.006, 6));
}

/** The rack behind it: pigeonholes, a key on its hook in most of them. Hung from its foot, its back on z = 0. */
export function keyRack(name, { d }) {
  const out = new Piece(name);
  const [w, h, deep] = [1.6, 1.0, 0.13];
  const [nx, ny] = [8, 4];
  out.add('mahogany', box(w, h, 0.012, 0).at({ y: h / 2, z: 0.006 }), 0.55);
  for (let i = 0; i <= nx; i++) out.add('mahogany', box(i % nx ? 0.012 : 0.03, h, deep, 0).at({ x: (i / nx - 0.5) * (w - 0.03), y: h / 2, z: deep / 2 }), 0.9);
  for (let j = 0; j <= ny; j++) out.add('mahogany', box(w, j % ny ? 0.012 : 0.03, deep, 0).at({ y: 0.015 + (j / ny) * (h - 0.03), z: deep / 2 }), 0.9);
  out.add('mahogany', run(w + 0.06, [[0, h], [deep + 0.01, h], [deep + 0.03, h + 0.03], [deep + 0.034, h + 0.05], [0, h + 0.05]]));
  out.add('gilt', box(w + 0.02, 0.01, 0.008, 0).at({ y: h - 0.002, z: deep + 0.004 }));
  const r = rng(77);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = ((i + 0.5) / nx - 0.5) * (w - 0.03);
    const y = 0.015 + ((j + 0.86) / ny) * (h - 0.03);
    out.add('brass', rod([x, y, 0.01], [x, y, 0.05], 0.003, 4));
    if (r() < 0.78) {
      const sway = (r() - 0.5) * 0.2;
      out.add('brass', [box(0.006, 0.075, 0.004, 0).at({ x: x + sway * 0.04, y: y - 0.045, z: 0.046, rz: sway }), box(0.022, 0.018, 0.004, 0).at({ x: x + sway * 0.07, y: y - 0.078, z: 0.046, rz: sway })]);
      out.add('plain-paint', box(0.032, 0.062, 0.007, 0.002).at({ x: x + 0.012 + sway * 0.05, y: y - 0.115, z: 0.05, rz: sway }), lin('#7a1420'));
    }
    if (r() < 0.24) out.add('page', box(0.11, 0.004, 0.09, 0).at({ x, y: 0.015 + (j / ny) * (h - 0.03) + (j ? 0.012 : 0.02), z: 0.07, ry: (r() - 0.5) * 0.3 }));
  }
  return done(out, d, { floor: false, reach: 0.18 });
}

/** A birdcage luggage cart, loaded. Long in x. */
export function luggageCart(name, spec, { d }) {
  const out = new Piece(name);
  const [w, deep] = [spec.w - 0.06, spec.d - 0.06];
  const y = 0.2;
  const seg = pick(d, 10, 6);
  out.add('brass', tube(roundRect(w, deep, 0.09, pick(d, 4, 2)).map(([a, b]) => [a, y, b]), 0.02, seg, { closed: true }));
  out.add('velvet-red', box(w - 0.03, 0.02, deep - 0.03, 0.004).at({ y: y + 0.004 }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [x, z] = [sx * (w / 2 - 0.07), sz * (deep / 2 - 0.06)];
    out.add('plastic', lathe([[0, -0.016], [0.066, -0.015], [0.072, -0.008], [0.072, 0.008], [0.066, 0.015], [0, 0.016]], pick(d, 20, 10)).at({ rx: Math.PI / 2, ry: 0.3 * sx, x, y: 0.072, z }));
    out.add('chrome', rod([x, 0.07, z], [x, y, z], 0.012, 6));
    // a post from its corner, bending in to the ball over the middle
    const p = [[x, y, z], [x, 0.9, z], [x, 1.3, z], [x * 0.82, 1.62, z * 0.82], [x * 0.4, 1.78, z * 0.4], [0, 1.82, 0]];
    out.add('brass', tube(curve(p, pick(d, 6, 2)), 0.0165, seg));
  }
  out.add('brass', ball(0.036, pick(d, 14, 8), pick(d, 10, 5)).at({ y: 1.85 }));
  for (const e of [-1, 1]) out.add('brass', rod([-(w / 2 - 0.07), 1.3, e * (deep / 2 - 0.06)], [w / 2 - 0.07, 1.3, e * (deep / 2 - 0.06)], 0.012, seg, { caps: false }));
  // the cases: hide with straps and corners
  const bag = (mat, x, y0, z, a, b, c, ry, tint = 1) => {
    out.add(mat, box(a, b, c, 0.022).at({ x, y: y0 + b / 2, z, ry }), tint);
    for (const e of [-1, 1]) out.add('leather-black', box(0.026, b + 0.006, c + 0.006, 0.002).at({ x: e * a * 0.27, ry: 0 }).at({ x, y: y0 + b / 2, z, ry }));
    out.add('brass', [-1, 1].map((e) => box(0.022, 0.03, 0.01, 0.002).at({ x: e * a * 0.27, y: b * 0.18, z: c / 2 + 0.004 }).at({ x, y: y0 + b / 2, z, ry })));
    out.add('leather-black', tube(curve([[-0.07, b / 2, 0], [-0.05, b / 2 + 0.035, 0], [0.05, b / 2 + 0.035, 0], [0.07, b / 2, 0]], 3), 0.008, 5).at({ x, y: y0 + b / 2, z, ry }));
  };
  const y1 = y + 0.015;
  bag('leather-brown', -0.2, y1, -0.03, 0.56, 0.4, 0.2, 0.06);
  bag('plain-leather', -0.19, y1 + 0.44, -0.02, 0.44, 0.28, 0.17, -0.12, lin('#6e5638'));
  bag('plain-leather', 0.3, y1, 0.02, 0.36, 0.56, 0.24, 1.45, lin('#23384a'));
  out.add('plain-leather', lathe([[0.15, 0], [0.155, 0.01], [0.155, 0.14], [0.158, 0.145], [0.158, 0.17], [0.15, 0.178], [0, 0.18]], pick(d, 26, 12)).at({ x: 0.3, y: y1 + 0.6, z: 0.02 }), lin('#8a2430'));
  return done(out, d);
}

/** The flowers in the lobby's middle: a dome of roses and hydrangea in a black urn on a round table. */
/**
 * A garden rose looking up +y: layers of cupped petals round a bud, each lapping the next, darker
 * down in the cup than at the rim.
 */
function rose(size, d, r) {
  const layers = d
    ? [[6, 1, -0.75, 0.42, 0.13], [5, 0.84, -0.2, 0.82, 0.1], [4, 0.64, 0.2, 1.12, 0.07]]
    : [[5, 1, -0.7, 0.45, 0.13], [4, 0.76, -0.1, 0.95, 0.1]];
  const [nu, nv] = d ? [3, 2] : [2, 1];
  const out = [];
  for (const [n, R, low, high, flare] of layers) {
    const turn = r() * TAU;
    for (let k = 0; k < n; k++) {
      const a0 = turn + (k / n) * TAU + (r() - 0.5) * 0.25;
      const half = (TAU / n) * lerp(0.62, 0.74, r());
      const lift = lerp(-0.08, 0.08, r());
      const leaf = grid(nu, nv, (u, v) => {
        const s = u * 2 - 1;
        // (a rounded rim; one edge out over the neighbour's, the other tucked under)
        const e = lerp(low, high + lift - 0.3 * s * s, v);
        const q = size * R * (1 + flare * v * v + 0.05 * s);
        const a = a0 + s * half;
        return [Math.sin(a) * Math.cos(e) * q, Math.sin(e) * q * 0.86, Math.cos(a) * Math.cos(e) * q];
      }, { uv: (u, v) => [u, v] });
      leaf.paint((_, [, v]) => lerp(0.62, 1, v));
      const [p, q, w] = [0, 3, 6].map((o) => leaf.p.slice(o, o + 3));
      const [e1, e2] = [q.map((x, i) => x - p[i]), w.map((x, i) => x - p[i])];
      const face = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      out.push(face[0] * p[0] + face[1] * p[1] + face[2] * p[2] < 0 ? leaf.flip() : leaf);
    }
  }
  const bud = ball(size * 0.56, pick(d, 9, 6), pick(d, 5, 4), ([x, y, z]) => [x, y * 1.05 + size * 0.1, z]);
  out.push(bud.paint(([, y]) => lerp(0.5, 0.86, clamp(y / (size * 0.6)))));
  for (const s of out) s.crease = 180;
  return out;
}

export function flowerTable(name, spec, { d }) {
  const out = new Piece(name);
  const h = 0.78;
  const R = spec.w / 2 - 0.02;
  const seg = pick(d, 56, 24);
  out.add('marble', lathe([[R - 0.02, h - 0.035], [R - 0.004, h - 0.03], [R, h - 0.018], [R - 0.004, h - 0.005], [R - 0.014, h], [0, h]], seg, { crease: 50 }));
  out.add('gilt', lathe([[R - 0.06, h - 0.07], [R - 0.03, h - 0.066], [R - 0.026, h - 0.05], [R - 0.02, h - 0.035], [R - 0.1, h - 0.035]], seg));
  out.add('mahogany', lathe(d
    ? [[0.36, 0], [0.37, 0.01], [0.37, 0.05], [0.35, 0.065], [0.27, 0.08], [0.2, 0.11], [0.15, 0.16], [0.12, 0.22], [0.13, 0.27], [0.17, 0.33], [0.18, 0.38], [0.15, 0.44], [0.1, 0.5], [0.09, 0.55], [0.12, 0.62], [0.24, 0.69], [R - 0.08, h - 0.06]]
    : [[0.37, 0], [0.37, 0.05], [0.2, 0.11], [0.12, 0.22], [0.18, 0.38], [0.09, 0.55], [0.24, 0.69], [R - 0.08, h - 0.06]], pick(d, 40, 16), { crease: 45 }));
  out.add('gilt', lathe([[0.121, 0.216], [0.128, 0.221], [0.128, 0.229], [0.122, 0.234]], pick(d, 30, 12)));
  out.add('glaze', lathe(d
    ? [[0.12, 0], [0.125, 0.012], [0.08, 0.03], [0.05, 0.055], [0.055, 0.075], [0.12, 0.12], [0.18, 0.19], [0.195, 0.26], [0.18, 0.31], [0.17, 0.33], [0.2, 0.36], [0.19, 0.362], [0.15, 0.33]]
    : [[0.12, 0], [0.05, 0.055], [0.18, 0.19], [0.19, 0.28], [0.2, 0.36], [0.15, 0.33]], pick(d, 36, 14), { crease: 50 }).at({ y: h }));
  out.add('gilt', lathe([[0.181, 0.3], [0.188, 0.306], [0.187, 0.314], [0.176, 0.32]], pick(d, 36, 14)).at({ y: h }));
  // the dome: heads on a sunflower spiral over it, greens between and under them
  const r = rng(4107);
  const n = pick(d, 74, 40);
  const cy = h + 0.62;
  const tones = ['#f1e9dc', '#f1e9dc', '#ead9cf', '#e7c9c4', '#b5475c', '#8a1f34', '#f3efe4'];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const y = 1 - t * 1.42;
    const q = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996;
    const at = [Math.sin(a) * q * 0.46, cy + y * 0.36, Math.cos(a) * q * 0.46].map((v, k) => v + (r() - 0.5) * (k === 1 ? 0.05 : 0.04));
    const size = lerp(0.066, 0.1, r()) * (d ? 1 : 1.16);
    const tint = lin(tones[Math.floor(r() * tones.length)]);
    // looking out of the dome, each a little its own way
    const tilt = Math.acos(clamp(y * 0.9 + 0.1, -1, 1)) * 0.92 + (r() - 0.5) * 0.35;
    const k = lerp(0.85, 1, r());
    out.add('plain-matte', rose(size, d, r).map((s) => s.at({ rx: tilt }).at({ ry: a, x: at[0], y: at[1], z: at[2] })), tint.map((v) => v * k));
  }
  for (let i = 0; i < pick(d, 110, 50); i++) {
    const a = r() * TAU;
    const y = lerp(-0.5, 0.9, r());
    const q = Math.sqrt(1 - y * y);
    const l = lerp(0.12, 0.2, r());
    const leaf = new Soup();
    leaf.quad([0, 0, 0], [l * 0.28, 0.012, l * 0.5], [0, 0, l], [-l * 0.28, 0.012, l * 0.5], [0, 0], [1, 0], [1, 1], [0, 1]);
    out.add('frond', leaf.at({ rx: lerp(-1.1, 0.35, r()), ry: a }).at({ x: Math.sin(a) * q * 0.46, y: cy + y * 0.37, z: Math.cos(a) * q * 0.46 }), lin(['#3c5a30', '#4c6d3a', '#2e4a2c', '#5d7a48'][i % 4]));
  }
  return done(out, d, { reach: 0.2 });
}

// --- posts and ropes -----------------------------------------------------------------------------------

/** A brass post, 0.98 m. */
export function stanchion(name, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 26, 12);
  out.add('brass', lathe(d
    ? [[0.158, 0], [0.16, 0.006], [0.156, 0.016], [0.13, 0.026], [0.07, 0.036], [0.034, 0.05], [0.026, 0.066], [0.0225, 0.09], [0.0225, 0.83], [0.03, 0.836], [0.032, 0.846], [0.03, 0.856], [0.023, 0.862], [0.023, 0.9], [0.032, 0.906], [0.034, 0.914], [0.026, 0.922], [0.014, 0.928]]
    : [[0.16, 0], [0.156, 0.016], [0.07, 0.036], [0.0225, 0.09], [0.0225, 0.83], [0.032, 0.846], [0.023, 0.9], [0.034, 0.914], [0.014, 0.928]], seg, { crease: 40 }));
  out.add('brass', ball(0.031, pick(d, 16, 8), pick(d, 10, 6)).at({ y: 0.953 }));
  return done(out, d, { reach: 0.12 });
}

/** The velvet rope between two of them, 1.4 m from post to post. */
export function rope(name, { d }) {
  const out = new Piece(name);
  const n = pick(d, 20, 9);
  const L = 1.4;
  const at = (t) => [(t - 0.5) * (L - 0.1), 0.845 - 0.24 * (1 - (t * 2 - 1) ** 2) - 0.012, 0];
  out.add('velvet-red', tube(Array.from({ length: n + 1 }, (_, i) => at(lerp(0.06, 0.94, i / n))), (t) => 0.0185 + 0.002 * Math.sin(t * 40), pick(d, 10, 6)));
  for (const e of [0, 1]) {
    out.add('brass', rod(at(e ? 0.955 : 0.045), at(e ? 0.92 : 0.08), 0.022, pick(d, 12, 6)));
    const [x, y] = at(e ? 0.97 : 0.03);
    out.add('brass', tube(circle(0.02, pick(d, 10, 6)).map(([a, b]) => [x + a, y + b, 0]), 0.004, 5, { closed: true }));
    out.add('brass', rod([x + (e ? 0.018 : -0.018), y + 0.004, 0], [(e - 0.5) * L - (e ? 1 : -1) * 0.024, 0.846, 0], 0.005, 5));
  }
  return done(out, d, { floor: false, reach: 0.06 });
}

// --- the bar ---------------------------------------------------------------------------------------------

/** A channelled pad, w wide (x), h high, bulging d out of z = 0. */
function channelled(w, h, deep, n, d) {
  const cell = d ? [0, 0.06, 0.2, 0.5, 0.8, 0.94] : [0, 0.5];
  const us = [...Array.from({ length: n }, (_, i) => cell.map((c) => (i + c) / n)).flat(), 1];
  const vs = d ? [0, 0.02, 0.06, 0.14, 0.5, 0.86, 0.94, 0.98, 1] : [0, 0.08, 0.92, 1];
  const s = grid(0, 0, (u, v) => {
    const c = (u * n) % 1;
    const flute = d ? 1 - 0.3 * Math.exp(-((Math.min(c, 1 - c) / 0.09) ** 2)) : c > 0.01 && c < 0.99 ? 1 : 0.82;
    const edge = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 9)), 0.4);
    return [(u - 0.5) * w, v * h, deep * edge * flute];
  }, { us, vs, uv: (u, v) => [u * w, v * h] });
  s.crease = 60;
  return s;
}

/** A booth: two high channelled benches facing over a table, open at the front (+z), its back to a wall. */
export function booth(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const hide = lin('#0e4148');
  const zc = 0;
  for (const e of [-1, 1]) {
    // the back's frame, capped in wood and brass, buttoned hide on the sitters' side
    const x = e * (w / 2 - 0.045);
    out.add('wood', box(0.09, h - 0.02, deep, 0.008).at({ x, y: (h - 0.02) / 2, z: zc }));
    out.add('wood', box(0.12, 0.03, deep + 0.03, 0.01).at({ x, y: h - 0.01, z: zc }));
    out.add('brass', box(0.096, 0.008, deep + 0.006, 0).at({ x, y: h - 0.032, z: zc }));
    out.add('plain-leather', channelled(deep - 0.05, h - 0.5, 0.075, 8, d).at({ ry: -e * (Math.PI / 2) }).at({ x: e * (w / 2 - 0.09), y: 0.44, z: zc }), hide);
    // the seat on its box
    const sx = e * (w / 2 - 0.09 - 0.25);
    out.add('wood', box(0.46, 0.33, deep - 0.02, 0.004).at({ x: sx + e * 0.02, y: 0.165, z: zc }));
    out.add('lacquer', box(0.43, 0.07, deep + 0.002, 0).at({ x: sx + e * 0.025, y: 0.035, z: zc }));
    const plump = grid(pick(d, 10, 4), pick(d, 22, 5), (u, v) => {
      const [a, b] = [u * 2 - 1, v * 2 - 1];
      const f = Math.pow(Math.max(0, 1 - Math.abs(a) ** 8), 0.4) * Math.pow(Math.max(0, 1 - Math.abs(b) ** 14), 0.4);
      const seam = d ? 0.012 * Math.exp(-((Math.abs(b) / 0.02) ** 2)) : 0;
      return [a * 0.25, 0.335 + 0.125 * f - seam * f, -b * (deep / 2 - 0.012)];
    }, { uv: (u, v) => [u * 0.5, v * deep] });
    plump.crease = 70;
    out.add('plain-leather', plump.at({ x: sx, z: zc }), hide);
  }
  // the table on a brass column, a slip of lamplight and the menus on it
  out.add('marble', box(0.6, 0.032, deep - 0.12, 0.008).at({ y: 0.744, z: 0 }));
  out.add('brass', box(0.606, 0.016, deep - 0.114, 0.003).at({ y: 0.744, z: 0 }));
  out.add('brass', lathe([[0.2, 0], [0.205, 0.006], [0.19, 0.018], [0.06, 0.035], [0.036, 0.06], [0.034, 0.68], [0.09, 0.72], [0.1, 0.728]], pick(d, 26, 10), { crease: 45 }));
  const lz = -deep / 2 + 0.2;
  out.add('brass', lathe([[0.045, 0], [0.046, 0.006], [0.014, 0.014], [0.007, 0.03], [0.006, 0.17]], pick(d, 16, 8)).at({ y: 0.76, z: lz }));
  out.add('bulb-soft', lathe([[0.062, 0.115], [0.05, 0.19], [0.036, 0.205]], pick(d, 18, 8), { crease: 80 }).at({ y: 0.76, z: lz }));
  for (const e of [-1, 1]) out.add('plain-matte', box(0.16, 0.006, 0.23, 0).at({ x: e * 0.17, y: 0.764, z: 0.12, ry: e * 0.12 }), lin('#5a1420'));
  return done(out, d);
}

/** The stage's microphone on its stand. */
export function micStand(name, { d }) {
  const out = new Piece(name);
  out.add('plastic', lathe([[0.15, 0], [0.152, 0.006], [0.14, 0.02], [0.03, 0.03]], pick(d, 26, 12)));
  out.add('chrome', rod([0, 0.02, 0], [0, 1.02, 0], 0.011, pick(d, 10, 6)));
  out.add('chrome', rod([0, 1.0, 0], [0, 1.44, 0], 0.008, pick(d, 8, 5)));
  out.add('plastic', rod([0, 0.98, 0], [0, 1.03, 0], 0.018, pick(d, 10, 6)));
  // an old ribbon microphone: a slatted chrome head
  const s = grid(pick(d, 18, 8), pick(d, 12, 6), (u, v) => {
    const a = u * TAU;
    const t = v * 2 - 1;
    const k = Math.pow(Math.max(0, 1 - Math.abs(t) ** 5), 0.45);
    return [Math.sin(a) * 0.042 * k, 1.53 + t * 0.082, Math.cos(a) * 0.036 * k];
  });
  out.add('chrome', s);
  for (let i = 0; i < pick(d, 7, 4); i++) out.add('plastic', box(0.052, 0.006, 0.076, 0.002).at({ y: 1.48 + i * (d ? 0.0155 : 0.03) }));
  return done(out, d, { reach: 0.1 });
}

// --- the lounge ------------------------------------------------------------------------------------------

/** A bookcase, its back on z = -d/2: panelled foot, five shelves of leather spines, a moulded head. */
export function bookcase(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const foot = 0.62;
  out.add('mahogany', box(w, foot, deep, 0.006).at({ y: foot / 2 }), 0.9);
  stand(out, counterBay('foot', { w: w / 2 - 0.02, h: foot }, { d }), { x: -w / 4, z: deep / 2 - 0.02 });
  stand(out, counterBay('foot', { w: w / 2 - 0.02, h: foot }, { d }), { x: w / 4, z: deep / 2 - 0.02 });
  const D = deep - 0.07;
  const z0 = -deep / 2;
  out.add('mahogany', box(w, h - foot, 0.02, 0).at({ y: (h + foot) / 2, z: z0 + 0.01 }), 0.45);
  for (const x of [-1, 0, 1]) out.add('mahogany', box(0.045, h - foot, D, 0.004).at({ x: x * (w / 2 - 0.0225), y: (h + foot) / 2, z: z0 + D / 2 }));
  out.add('mahogany', run(w + 0.03, [[z0, h - 0.08], [z0 + D + 0.005, h - 0.08], [z0 + D + 0.02, h - 0.05], [z0 + D + 0.03, h - 0.01], [z0 + D + 0.03, h], [z0, h]]));
  out.add('mahogany', [-1, 1].map((e) => box(0.015, 0.08, D + 0.02, 0).at({ x: e * (w / 2 + 0.0075), y: h - 0.04, z: z0 + D / 2 })));
  out.add('gilt', box(w, 0.008, 0.006, 0).at({ y: h - 0.086, z: z0 + D + 0.003 }));
  const shelves = 5;
  const step = (h - 0.08 - foot) / shelves;
  const r = rng(1931);
  const hides = ['#5a1a1c', '#1f3a2c', '#1d2c48', '#6b4a24', '#3a2418', '#7a3a22', '#2a2a30', '#83652f', '#4a1f38'];
  const bw = w / 2 - 0.0675;
  for (let j = 0; j < shelves; j++) {
    const y = foot + j * step;
    out.add('mahogany', box(w - 0.05, 0.024, D - 0.01, 0.003).at({ y: y + 0.012, z: z0 + D / 2 }));
    for (const side of [-1, 1]) {
      const x0 = side * (bw / 2 + 0.0225) - bw / 2;
      let x = 0.006;
      const vase = j === 2 && side > 0;
      const stop = vase ? bw * 0.5 : bw - 0.04 - r() * 0.1;
      let set = Math.floor(r() * 9);
      let left = 0;
      let th = 0.03;
      let ht = 0.24;
      while (x < stop) {
        // books come in sets: a run of the same height and hide
        if (left-- <= 0) {
          left = 2 + Math.floor(r() * 7);
          set = Math.floor(r() * 9);
          th = lerp(0.022, 0.05, r()) * (d ? 1 : 1.5);
          ht = lerp(0.19, step - 0.06, r());
        }
        const dp = lerp(0.15, 0.2, (set % 4) / 3);
        const lean = left === 0 && r() < 0.2 ? 0.12 : 0;
        const col = lin(hides[set]).map((v) => v * lerp(0.8, 1.15, r()));
        const zf = z0 + D - 0.035 - r() * 0.012;
        const s = box(th - 0.002, ht, dp, d ? 0.003 : 0);
        out.add('plain-leather', s.at({ rz: lean }).at({ x: x0 + x + th / 2 + lean * 0.1, y: y + 0.024 + ht / 2, z: zf - dp / 2 }), col);
        if (d && set % 3 !== 1) for (const q of [0.16, 0.82]) out.add('gilt', box(th - 0.003, 0.006, 0.002, 0).at({ x: x0 + x + th / 2 + lean * 0.1, y: y + 0.024 + ht * q, z: zf + 0.0012 }));
        x += th + (lean ? 0.03 : 0);
      }
      if (vase) out.add('gilt', lathe([[0.05, 0], [0.055, 0.01], [0.03, 0.03], [0.075, 0.1], [0.08, 0.15], [0.05, 0.2], [0.03, 0.22], [0.045, 0.25]], pick(d, 24, 10)).at({ x: x0 + bw * 0.77, y: y + 0.024, z: z0 + D / 2 }));
    }
  }
  return done(out, d, { reach: 0.22 });
}

/** A long-case clock: a hood with its dial, a glazed trunk, a plinth. The dial and hands are the game's (clocks.ts). */
export function longcase(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  out.add('mahogany', box(w, 0.42, deep, 0.008).at({ y: 0.25 }));
  stand(out, counterBay('foot', { w: w - 0.01, h: 0.44 }, { d }), { z: deep / 2 - 0.02 });
  out.add('mahogany', box(w - 0.12, 1.0, deep - 0.06, 0.006).at({ y: 0.95, z: -0.02 }));
  out.add('mahogany', run(w, [[deep / 2 - 0.01, 0.44], [deep / 2 - 0.02, 0.47], [deep / 2 - 0.05, 0.5]]));
  // the trunk's door: a long glass, the pendulum behind it
  const zf = deep / 2 - 0.05;
  out.add('lacquer', box(w - 0.22, 0.78, 0.008, 0).at({ y: 0.95, z: zf + 0.001 }));
  for (const e of [-1, 1]) out.add('gilt', [box(0.012, 0.8, 0.01, 0.003).at({ x: e * (w / 2 - 0.108), y: 0.95, z: zf + 0.007 }), box(w - 0.204, 0.012, 0.01, 0.003).at({ y: 0.95 + e * 0.395, z: zf + 0.007 })]);
  out.add('brass', [rod([0, 0.78, zf + 0.008], [0, 1.32, zf + 0.008], 0.004, 5), lathe([[0, 0], [0.06, 0.002], [0.066, 0.006], [0.05, 0.011], [0, 0.014]], pick(d, 26, 12)).at({ rx: Math.PI / 2, y: 0.74, z: zf + 0.004 })]);
  // the hood
  out.add('mahogany', box(w - 0.02, 0.5, deep, 0.006).at({ y: 1.71 }));
  out.add('mahogany', run(w + 0.02, [[deep / 2 - 0.03, 1.43], [deep / 2 + 0.005, 1.455], [deep / 2 + 0.005, 1.47], [deep / 2 - 0.01, 1.48]]));
  out.add('gilt', lathe([[0.176, 0], [0.19, 0.004], [0.194, 0.012], [0.186, 0.02], [0.176, 0.022]], pick(d, 44, 20)).at({ rx: Math.PI / 2, y: 1.715, z: deep / 2 }));
  for (const e of [-1, 1]) {
    out.add('mahogany', lathe([[0.022, 1.48], [0.022, 1.5], [0.016, 1.51], [0.0175, 1.7], [0.015, 1.9], [0.022, 1.91], [0.022, 1.93]], pick(d, 14, 7), { grain: 'long' }).at({ x: e * (w / 2 - 0.02), z: deep / 2 - 0.004 }));
    // the swan-neck pediment
    const neck = [[e * (w / 2), 1.96, 0], [e * (w / 2 - 0.06), 1.985, 0], [e * 0.12, 2.06, 0], [e * 0.06, 2.12, 0], [e * 0.055, 2.09, 0]];
    out.add('mahogany', tube(curve(neck, pick(d, 5, 2)).map(([x, y]) => [x, y, deep / 2 - 0.02]), 0.021, pick(d, 9, 5)));
  }
  out.add('mahogany', run(w + 0.03, [[deep / 2 - 0.02, 1.93], [deep / 2 + 0.01, 1.94], [deep / 2 + 0.018, 1.965], [-deep / 2, 1.966]]));
  out.add('mahogany', box(w - 0.1, 0.08, 0.05, 0.004).at({ y: 2.0, z: deep / 2 - 0.05 }));
  out.add('gilt', lathe([[0.02, 0], [0.022, 0.01], [0.012, 0.022], [0.026, 0.045], [0.022, 0.07], [0.006, 0.1], [0, 0.115]], pick(d, 16, 8)).at({ y: 2.035, z: deep / 2 - 0.03 }));
  return done(out, d);
}

// --- the cashier -----------------------------------------------------------------------------------------

/** The writing desk in the middle of the cashier's hall: slips, pens on their chains, two green lamps. Used from both sides. */
export function slipDesk(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  out.add('marble', box(w, 0.036, deep, 0.008).at({ y: h - 0.018 }));
  out.add('mahogany', box(w - 0.06, 0.1, deep - 0.06, 0.006).at({ y: h - 0.086 }));
  out.add('gilt', box(w - 0.054, 0.01, deep - 0.054, 0.002).at({ y: h - 0.128 }));
  for (const e of [-1, 1]) {
    const x = e * (w / 2 - 0.24);
    for (const f of [-1, 1]) stand(out, counterBay('leg', { w: 0.34, h: h - 0.13 }, { d }), { x, z: f * (deep / 2 - 0.16), ry: f > 0 ? 0 : Math.PI });
    out.add('mahogany', [-1, 1].map((f) => box(0.016, h - 0.14, deep - 0.32, 0).at({ x: x + f * 0.162, y: (h - 0.14) / 2 })), 0.9);
  }
  out.add('brass', rod([-(w / 2 - 0.4), 0.14, 0], [w / 2 - 0.4, 0.14, 0], 0.016, pick(d, 12, 6)));
  // a low rail down the middle with the slips in it, the lamps at its ends
  out.add('mahogany', box(w - 0.62, 0.11, 0.1, 0.006).at({ y: h + 0.055 }));
  for (let i = 0; i < 6; i++) for (const f of [-1, 1]) out.add(i % 3 ? 'page' : 'plain-matte', box(0.12, 0.1, 0.012, 0).at({ x: (i - 2.5) * 0.165, y: h + 0.085, z: f * 0.058, rx: f * -0.18 }), i % 3 ? 0.95 : lin('#a9c4b4'));
  for (const e of [-1, 1]) bankerLamp(out, { x: e * (w / 2 - 0.17), y: h, z: 0 }, d);
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    out.add('leather-black', box(0.36, 0.005, 0.2, 0.002).at({ x: e * 0.3, y: h + 0.0025, z: f * (deep / 2 - 0.14) }));
    out.add('page', box(0.2, 0.003, 0.09, 0).at({ x: e * 0.27, y: h + 0.0066, z: f * (deep / 2 - 0.14), ry: 0.1 * e }));
    out.add('plastic', rod([e * 0.42, h + 0.01, f * (deep / 2 - 0.2)], [e * 0.45, h + 0.012, f * (deep / 2 - 0.07)], 0.0045, 5));
  }
  return done(out, d);
}

// --- the poker room --------------------------------------------------------------------------------------

/** The champion's cup, on a lacquer plinth. */
export function trophy(name, spec, { d }) {
  const out = new Piece(name);
  const y = 0.98;
  const s = 0.5;
  out.add('lacquer', [box(s + 0.08, 0.08, s + 0.08, 0.006).at({ y: 0.04 }), box(s, y - 0.12, s, 0.006).at({ y: y / 2 }), box(s + 0.06, 0.05, s + 0.06, 0.008).at({ y: y - 0.025 })]);
  for (const k of [0.088, y - 0.056]) out.add('gilt', box(s + 0.012, 0.01, s + 0.012, 0.002).at({ y: k }));
  for (let k = 0; k < 4; k++) out.add('brass', box(0.24, 0.13, 0.006, 0.002).at({ y: 0.62, z: s / 2 + 0.003 }).at({ ry: (k * Math.PI) / 2 }));
  out.add('marble', lathe([[0.15, 0], [0.152, 0.006], [0.15, 0.05], [0.12, 0.056], [0.118, 0.09], [0.1, 0.096]], pick(d, 40, 18), { crease: 40 }).at({ y }));
  const cup = d
    ? [[0.085, 0], [0.088, 0.006], [0.08, 0.016], [0.04, 0.03], [0.022, 0.05], [0.018, 0.075], [0.032, 0.09], [0.036, 0.1], [0.03, 0.112], [0.018, 0.122], [0.024, 0.14], [0.07, 0.17], [0.115, 0.22], [0.138, 0.29], [0.143, 0.36], [0.142, 0.4], [0.158, 0.43], [0.162, 0.436], [0.156, 0.44], [0.136, 0.41], [0.12, 0.3], [0.05, 0.2], [0, 0.19]]
    : [[0.088, 0.004], [0.04, 0.03], [0.018, 0.075], [0.036, 0.1], [0.02, 0.13], [0.115, 0.22], [0.143, 0.36], [0.162, 0.436], [0.136, 0.41], [0.05, 0.2], [0, 0.19]];
  out.add('gilt', lathe(cup, pick(d, 48, 20), { crease: 40 }).at({ y: y + 0.096 }));
  for (const e of [-1, 1]) {
    const p = [[0.135, 0.39], [0.18, 0.43], [0.235, 0.4], [0.235, 0.32], [0.18, 0.25], [0.125, 0.235]].map(([a, b]) => [e * a, y + 0.096 + b, 0]);
    out.add('gilt', tube(curve(p, pick(d, 6, 2)), 0.0105, pick(d, 9, 5)));
  }
  return done(out, d, { reach: 0.16 });
}

// --- the north wing --------------------------------------------------------------------------------------

/** The stand the bingo hall's prizes are shown on: three velvet steps edged in gilt (what's on them is props.ts's). */
export function prizeStand(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep } = spec;
  for (const [i, y] of [0.34, 0.62, 0.9].entries()) {
    const z0 = -deep / 2;
    const dz = deep * (1 - i / 3);
    out.add('velvet-red', box(w - i * 0.08, y, dz, 0.01).at({ y: y / 2, z: z0 + dz / 2 }));
    out.add('gilt', box(w - i * 0.08 + 0.008, 0.02, 0.014, 0.004).at({ y: y - 0.012, z: z0 + dz + 0.002 }));
    for (const e of [-1, 1]) out.add('gilt', box(0.014, 0.02, dz, 0.004).at({ x: e * (w / 2 - i * 0.04 + 0.001), y: y - 0.012, z: z0 + dz / 2 }));
  }
  return done(out, d);
}

/** Bunting: five metres of cord with a flag every third of a metre, hung from its middle's height at both ends. */
export function bunting(name, { d }) {
  const out = new Piece(name);
  const L = 5;
  const sag = 0.34;
  const y = (x) => -sag * (1 - ((x * 2) / L) ** 2);
  const n = pick(d, 20, 10);
  out.add('plain-matte', tube(Array.from({ length: n + 1 }, (_, i) => { const x = (i / n - 0.5) * L; return [x, y(x), 0]; }), 0.006, 4), lin('#d8cfba'));
  const cols = ['#d8433a', '#f2b632', '#2f8f83', '#f4ead6', '#3b6fb4', '#e4783a'];
  const k = 15;
  const s = [];
  for (let i = 0; i < k; i++) {
    const x = ((i + 0.5) / k - 0.5) * L;
    const f = new Soup();
    const [a, b, c] = [[-0.12, y(x - 0.12) - y(x), 0], [0.12, y(x + 0.12) - y(x), 0], [0, -0.3, 0.02]];
    f.tri(a, c, b).tri(b, c, a);
    out.add('plain-matte', f.at({ x, y: y(x), ry: 0 }), lin(cols[i % cols.length]));
  }
  void s;
  return out;
}

/** The parlour's lucky cat, waving, on a red lacquer plinth. */
export function luckyCat(name, spec, { d }) {
  const out = new Piece(name);
  const P = 0.46;
  const s = spec.w - 0.1;
  out.add('lacquer-red', [box(s + 0.08, 0.07, s + 0.08, 0.008).at({ y: 0.035 }), box(s, P - 0.1, s, 0.008).at({ y: P / 2 }), box(s + 0.08, 0.06, s + 0.08, 0.012).at({ y: P - 0.03 })]);
  for (const k of [0.078, P - 0.066]) out.add('gilt', box(s + 0.014, 0.012, s + 0.014, 0.002).at({ y: k }));
  const [nu, nv] = d ? [36, 22] : [16, 10];
  const white = lin('#f4efe6');
  const gold = 'gilt';
  const paint = (soup, hex) => out.add('plain-paint', soup, typeof hex === 'string' ? lin(hex) : hex);
  const Y = P;
  // body, head, cheeks, haunches and feet
  paint(ball(0.3, nu, nv, ([x, y, z]) => [x * (1 - y * 0.28), y * 1.28, z * (0.94 - y * 0.2)]).at({ y: Y + 0.37 }), white);
  paint(ball(0.265, nu, nv, ([x, y, z]) => [x * 1.12, y * 0.92, z * 0.96]).at({ y: Y + 0.86 }), white);
  for (const e of [-1, 1]) {
    paint(ball(0.13, 20, 12, ([x, y, z]) => [x * 0.85, y * 0.75, z * 1.35]).at({ x: e * 0.17, y: Y + 0.1, z: 0.2 }), white);
    for (const t of [-1, 0, 1]) paint(rod([e * 0.17 + t * 0.035, Y + 0.1, 0.362], [e * 0.17 + t * 0.035, Y + 0.135, 0.35], 0.004, 4), '#4a3a34');
    // the ears
    const ear = lathe([[0.1, 0], [0.085, 0.05], [0.05, 0.12], [0.012, 0.168], [0, 0.17]], pick(d, 14, 8), { crease: 60 });
    paint(ear.at({ rz: -e * 0.28 }).at({ x: e * 0.165, y: Y + 1.02, z: 0 }), white);
    paint(lathe([[0.062, 0], [0.034, 0.075], [0, 0.115]], pick(d, 10, 6), { crease: 60 }).at({ rz: -e * 0.28 }).at({ x: e * 0.166, y: Y + 1.045, z: 0.045 }), '#e06a5c');
    // eyes, happily shut to a curve
    paint(tube(curve([[-0.045, -0.012, 0.003], [-0.02, 0.018, 0.012], [0.02, 0.018, 0.012], [0.045, -0.012, 0.003]], 4), 0.0085, 6).at({ x: e * 0.115, y: Y + 0.885, z: 0.238 }), '#181414');
    for (const t of [-1, 0, 1]) paint(rod([e * 0.15, Y + 0.81 + t * 0.012, 0.232], [e * 0.25, Y + 0.815 + t * 0.036, 0.175], 0.003, 4), '#181414');
  }
  paint(ball(0.02, 10, 7, ([x, y, z]) => [x * 1.3, y * 0.8, z]).at({ y: Y + 0.845, z: 0.258 }), '#c8463c');
  for (const e of [-1, 1]) paint(tube(curve([[0, 0, 0.01], [e * 0.018, -0.022, 0.008], [e * 0.045, -0.018, 0]], 4), 0.005, 5).at({ y: Y + 0.823, z: 0.25 }), '#181414');
  // the collar and its bell
  out.add('plain-paint', tube(circle(0.208, pick(d, 36, 18)).map(([x, z]) => [x, Y + 0.665 - z * 0.12, z * 0.92]), 0.024, pick(d, 9, 6), { closed: true }), lin('#c2201f'));
  out.add(gold, ball(0.05, 16, 10).at({ y: Y + 0.62, z: 0.215 }));
  paint(box(0.075, 0.007, 0.012, 0).at({ y: Y + 0.607, z: 0.262 }), '#2a1c10');
  // one arm up, waving; the other holds the coin
  paint(tube(curve([[0.2, Y + 0.5, 0.06], [0.31, Y + 0.66, 0.1], [0.335, Y + 0.86, 0.13], [0.315, Y + 1.03, 0.15]], pick(d, 5, 2)), (t) => lerp(0.082, 0.068, t), pick(d, 16, 8)), white);
  paint(ball(0.088, 18, 12, ([x, y, z]) => [x, y * 0.95, z * 0.9]).at({ x: 0.312, y: Y + 1.05, z: 0.158 }), white);
  for (const t of [-1, 0, 1]) paint(rod([0.312 + t * 0.03, Y + 1.09, 0.235], [0.312 + t * 0.03, Y + 1.055, 0.24], 0.0045, 4), '#d8857a');
  paint(tube(curve([[-0.2, Y + 0.5, 0.08], [-0.24, Y + 0.38, 0.2], [-0.12, Y + 0.34, 0.29]], pick(d, 5, 2)), (t) => lerp(0.08, 0.066, t), pick(d, 16, 8)), white);
  paint(ball(0.072, 16, 10).at({ x: -0.1, y: Y + 0.335, z: 0.3 }), white);
  const coin = grid(pick(d, 30, 14), 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * 0.1, Math.cos(a) * 0.165, (v - 0.5) * 0.028]; });
  coin.crease = 30;
  out.add(gold, coin.at({ x: 0.0, y: Y + 0.36, z: 0.325, rx: -0.14 }));
  for (const f of [-1, 1]) {
    const face = new Soup();
    const n = pick(d, 30, 14);
    for (let i = 0; i < n; i++) {
      const at = (k) => { const a = (k / n) * TAU; return [Math.sin(a) * 0.1, Math.cos(a) * 0.165, f * 0.014]; };
      if (f > 0) face.tri([0, 0, 0.014], at(i + 1), at(i)); else face.tri([0, 0, -0.014], at(i), at(i + 1));
    }
    out.add(gold, face.at({ x: 0, y: Y + 0.36, z: 0.325, rx: -0.14 }));
  }
  for (const y of [-0.05, 0, 0.05]) paint(box(0.075 - Math.abs(y) * 0.4, 0.009, 0.004, 0).at({ y, z: 0.0155 }).at({ x: 0, y: Y + 0.36, z: 0.325, rx: -0.14 }), '#5e3d10');
  paint(box(0.009, 0.16, 0.004, 0).at({ z: 0.0155 }).at({ x: 0, y: Y + 0.36, z: 0.325, rx: -0.14 }), '#5e3d10');
  return done(out, d, { reach: 0.2, least: 0.42 });
}

/** A capsule machine: a drum of coloured capsules over a red cabinet with its dial and chute. */
export function capsules(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const [a, b] = [w - 0.02, deep - 0.02];
  const red = lin('#c9252b');
  out.add('plain-paint', box(a, 0.62, b, 0.02).at({ y: 0.37 }), red);
  out.add('plastic', box(a - 0.05, 0.06, b - 0.05, 0).at({ y: 0.03 }));
  out.add('plain-paint', box(a, 0.05, b, 0.016).at({ y: h - 0.025 }), red);
  out.add('plain-paint', box(a - 0.05, 0.34, 0.012, 0.004).at({ y: 0.42, z: b / 2 + 0.002 }), lin('#f3ecdf'));
  out.add('chrome', lathe([[0.072, 0], [0.074, 0.006], [0.066, 0.014], [0.05, 0.018], [0, 0.02]], pick(d, 26, 12)).at({ rx: Math.PI / 2, y: 0.47, z: b / 2 + 0.008 }));
  out.add('chrome', box(0.1, 0.022, 0.03, 0.006).at({ y: 0.47, z: b / 2 + 0.036, rz: 0.6 }));
  out.add('plastic', box(0.17, 0.12, 0.028, 0.006).at({ y: 0.315, z: b / 2 + 0.002 }));
  out.add('chrome', [-1, 1].map((e) => box(0.008, 0.13, 0.012, 0).at({ x: e * 0.09, y: 0.315, z: b / 2 + 0.012 })));
  const [y0, y1] = [0.68, h - 0.05];
  const r = rng(99);
  const cols = ['#ff5a8a', '#37b6ff', '#ffd23a', '#57d08a', '#ff8a3a', '#a77bff', '#f7f3ea'];
  const cr = 0.044;
  for (let j = 0; j < pick(d, 5, 4); j++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) {
    if (i > 0 && i < 3 && k > 0 && k < 3 && j < pick(d, 4, 3)) continue; // (nobody sees the ones in the middle)
    const x = (i - 1.5) * (a - 0.13) / 3 + (r() - 0.5) * 0.02;
    const z = (k - 1.5) * (b - 0.13) / 3 + (r() - 0.5) * 0.02;
    const y = y0 + cr + j * 0.072 + (r() - 0.5) * 0.014;
    if (y > y1 - 0.08) continue;
    const c = lin(cols[Math.floor(r() * cols.length)]);
    const s = ball(cr, pick(d, 10, 6), pick(d, 7, 4));
    s.c = Array.from({ length: s.p.length }, (_, q) => (s.p[q - (q % 3) + 1] > 0 ? 0.86 : c[q % 3]));
    out.add('plain-paint', s.at({ x, y, z, rx: r() * 6, rz: r() * 6 }));
  }
  const pane = (x, z, wd, ry) => out.add('glass-clear', grid(1, 1, (u, v) => [(u - 0.5) * wd, lerp(y0, y1, v), 0]).at({ x, z, ry }));
  pane(0, b / 2 - 0.012, a - 0.02, 0);
  pane(a / 2 - 0.012, 0, b - 0.02, Math.PI / 2);
  pane(-a / 2 + 0.012, 0, b - 0.02, -Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add('chrome', box(0.018, y1 - y0 + 0.02, 0.018, 0.004).at({ x: sx * (a / 2 - 0.01), y: (y0 + y1) / 2, z: sz * (b / 2 - 0.01) }));
  out.add('plain-paint', box(a - 0.03, y1 - y0, 0.006, 0).at({ y: (y0 + y1) / 2, z: -b / 2 + 0.01 }), lin('#e9e2d6'));
  return done(out, d, { reach: 0.16 });
}

// --- the yard --------------------------------------------------------------------------------------------

/** A market stall knocked together from timber, a striped sheet over it, its goods in crates. */
export function stall(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const [W, D] = [w - 0.1, deep - 0.1];
  const r = rng(515);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add('timber', box(0.07, sz > 0 ? h - 0.42 : h - 0.06, 0.07, 0.006).at({ x: sx * (W / 2 - 0.035), y: (sz > 0 ? h - 0.42 : h - 0.06) / 2, z: sz * (D / 2 - 0.035), ry: (r() - 0.5) * 0.06 }));
  const top = 0.86;
  for (let i = 0; i < 5; i++) out.add('timber', box(W + 0.06, 0.028, D / 5 - 0.008, 0.004).at({ y: top + (r() - 0.5) * 0.006, z: (i - 2) * (D / 5), ry: (r() - 0.5) * 0.006 }).shiftUv(i * 0.37, i * 0.21), lerp(0.8, 1, r()));
  for (const y of [0.24, 0.42, 0.6]) out.add('timber', box(W + 0.02, 0.13, 0.022, 0.004).at({ y, z: D / 2 - 0.01, rz: (r() - 0.5) * 0.012 }).shiftUv(y * 3, y), lerp(0.75, 1, r()));
  out.add('timber', box(W, 0.06, 0.05, 0.004).at({ y: h - 0.45, z: D / 2 - 0.035 }));
  out.add('timber', box(W, 0.06, 0.05, 0.004).at({ y: h - 0.09, z: -D / 2 + 0.035 }));
  // the sheet: stripes, sagging between its rails, a scalloped fall in front
  const stripes = 9;
  const [zb, zf] = [-D / 2 - 0.04, D / 2 + 0.22];
  const y = (t, u) => lerp(h - 0.03, h - 0.47, t) - 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.6 + 0.4 * Math.abs(Math.sin(u * Math.PI)));
  for (let i = 0; i < stripes; i++) {
    const [u0, u1] = [i / stripes, (i + 1) / stripes];
    const tint = lin(i % 2 ? '#b9ad94' : '#8f2f26');
    const cloth = (o) => grid(pick(d, 3, 1), pick(d, 8, 4), (a, t) => { const u = lerp(u0, u1, a); return [(u - 0.5) * (W + 0.2), y(t, u) + o, lerp(zb, zf, t)]; });
    out.add('plain-matte', cloth(0).outward(), tint);
    out.add('plain-matte', cloth(-0.004).flip(), tint.map((v) => v * 0.55));
    const fall = grid(pick(d, 6, 3), 1, (a, v) => { const u = lerp(u0, u1, a); return [(u - 0.5) * (W + 0.2), y(1, u) - v * (0.1 + 0.06 * Math.sin(a * Math.PI)), zf + 0.002]; });
    out.add('plain-matte', [fall, fall.flip()], tint.map((v) => v * 0.92));
  }
  // goods: a crate of bottles, tins, coils
  for (const [x, z, c] of [[-0.62, -0.05, '#3d5a34'], [0.58, -0.08, '#7a5a26']]) {
    for (const e of [-1, 1]) out.add('timber', [box(0.42, 0.14, 0.014, 0.002).at({ x, y: top + 0.085, z: z + e * 0.15 }), box(0.014, 0.14, 0.3, 0.002).at({ x: x + e * 0.2, y: top + 0.085, z })]);
    for (let i = 0; i < 8; i++) out.add('plain-paint', lathe([[0.034, 0], [0.036, 0.01], [0.036, 0.14], [0.014, 0.19], [0.013, 0.24], [0, 0.242]], pick(d, 10, 6)).at({ x: x + ((i % 4) - 1.5) * 0.092, y: top + 0.016, z: z + (i < 4 ? -0.07 : 0.07) }), lin(c).map((v) => v * lerp(0.6, 1.2, r())));
  }
  for (let i = 0; i < 5; i++) out.add('plain-paint', lathe([[0.055, 0], [0.055, 0.13], [0.05, 0.133], [0, 0.133]], pick(d, 16, 8)).at({ x: -0.18 + (i % 3) * 0.12, y: top + 0.015 + (i > 2 ? 0.134 : 0), z: 0.05 + (i > 2 ? 0 : 0.02) }), lin(['#a8442e', '#3f6d74', '#c29a3c'][i % 3]));
  out.add('plain-matte', [0, 1, 2].map((k) => tube(circle(0.1 - k * 0.006, pick(d, 20, 10)).map(([a, b]) => [a + 0.2, top + 0.03 + k * 0.026, b - 0.18]), 0.014, 6, { closed: true })), lin('#8a7a58'));
  return done(out, d);
}

/** Old tyres: a stack of four and one leaning on it. */
export function tyres(name, spec, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 36, 16);
  const tyre = () => lathe(d
    ? [[0.2, 0.03], [0.21, 0.012], [0.25, 0.004], [0.3, 0.012], [0.322, 0.035], [0.328, 0.06], [0.328, 0.135], [0.322, 0.16], [0.3, 0.183], [0.25, 0.191], [0.21, 0.183], [0.2, 0.165], [0.225, 0.1], [0.2, 0.03]]
    : [[0.2, 0.03], [0.25, 0.004], [0.322, 0.035], [0.328, 0.1], [0.322, 0.16], [0.25, 0.191], [0.2, 0.165], [0.2, 0.03]], seg, { crease: 34 });
  const r = rng(12);
  for (let i = 0; i < 4; i++) out.add('plain-matte', tyre().at({ x: -0.14 + (r() - 0.5) * 0.06, y: i * 0.19, z: (r() - 0.5) * 0.06 }), lin('#1c1b1b').map((v) => v * lerp(0.9, 1.5, r())));
  out.add('plain-matte', tyre().at({ rx: 0, rz: 1.32 }).at({ x: 0.5, y: 0.315, z: 0.04 }), lin('#232120'));
  for (const p of out.parts.values()) for (let i = 1; i < p.p.length; i += 3) p.p[i] = Math.max(0, p.p[i]);
  void spec;
  return done(out, d);
}

// --- on the walls ----------------------------------------------------------------------------------------

/** A wall lamp: a brass plate and two frosted tubes. Its middle at the origin, its back on z = 0. */
export function sconce(name, { d }) {
  const out = new Piece(name);
  out.add('brass', box(0.09, 0.42, 0.018, 0.006).at({ z: 0.009 }));
  out.add('brass', box(0.05, 0.48, 0.026, 0.006).at({ z: 0.013 }));
  out.add('brass', box(0.15, 0.03, 0.1, 0.006).at({ z: 0.06 }));
  const seg = pick(d, 16, 8);
  for (const e of [-1, 1]) {
    const x = e * 0.044;
    out.add('bulb-soft', lathe([[0.027, -0.165], [0.027, 0.165]], seg, { crease: 80 }).at({ x, z: 0.078 }));
    for (const f of [-1, 1]) out.add('brass', lathe([[0, -0.012], [0.029, -0.01], [0.031, 0], [0.029, 0.01], [0, 0.012]], seg).at({ x, y: f * 0.172, z: 0.078 }));
  }
  return done(out, d, { floor: false, reach: 0.08 });
}

/** A picture light, half a metre long: its arm's foot at the origin, on the frame's top edge. */
export function pictureLight(name, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 12, 6);
  out.add('brass', tube(curve([[0, -0.02, 0], [0, 0.05, 0.01], [0, 0.085, 0.07], [0, 0.075, 0.13]], pick(d, 5, 2)), 0.007, seg));
  const n = pick(d, 10, 5);
  const hood = new Soup();
  hood.crease = 60;
  const at = (i, r) => { const a = lerp(-1.75, 1.55, i / n); return [0.075 + Math.cos(a) * r - 0.012, 0.145 + Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) {
    const [[y0, z0], [y1, z1]] = [at(i, 0.026), at(i + 1, 0.026)];
    hood.quad([-0.25, y0, z0], [0.25, y0, z0], [0.25, y1, z1], [-0.25, y1, z1], [0, 0], [1, 0], [1, 1], [0, 1]);
  }
  out.add('brass', hood.outward());
  out.add('bulb-soft', grid(1, 1, (u, v) => [(0.5 - u) * 0.48, 0.055, 0.128 + v * 0.03]).at({}).flip());
  return done(out, d, { floor: false, reach: 0.05 });
}

/** The room pieces by name (a detail, 1 high or 0 low, to a Piece). */
export const DECOR = {
  concierge: (d, n) => concierge(n, FURNITURE.concierge, { d }),
  'key-rack': (d, n) => keyRack(n, { d }),
  'luggage-cart': (d, n) => luggageCart(n, FURNITURE['luggage-cart'], { d }),
  'flower-table': (d, n) => flowerTable(n, FURNITURE['flower-table'], { d }),
  stanchion: (d, n) => stanchion(n, { d }),
  rope: (d, n) => rope(n, { d }),
  booth: (d, n) => booth(n, FURNITURE.booth, { d }),
  'mic-stand': (d, n) => micStand(n, { d }),
  bookcase: (d, n) => bookcase(n, FURNITURE.bookcase, { d }),
  longcase: (d, n) => longcase(n, FURNITURE.longcase, { d }),
  'slip-desk': (d, n) => slipDesk(n, FURNITURE['slip-desk'], { d }),
  trophy: (d, n) => trophy(n, FURNITURE.trophy, { d }),
  'prize-stand': (d, n) => prizeStand(n, FURNITURE['prize-stand'], { d }),
  bunting: (d, n) => bunting(n, { d }),
  'lucky-cat': (d, n) => luckyCat(n, FURNITURE['lucky-cat'], { d }),
  capsules: (d, n) => capsules(n, FURNITURE.capsules, { d }),
  stall: (d, n) => stall(n, FURNITURE.stall, { d }),
  tyres: (d, n) => tyres(n, FURNITURE.tyres, { d }),
  sconce: (d, n) => sconce(n, { d }),
  'picture-light': (d, n) => pictureLight(n, { d }),
};
