// Tables, lamps, planters and the standing cabinets: the bar's high-tops, side and coffee tables,
// the lounges' floor lamps, the boutique's cases and plinths, the host stands, the directory's
// frame, the drinks machines and the Jade Room's sideboard. Sizes from furniture-spec.ts and
// layout.ts. `@name` materials are the floor's own (materials.ts): their UVs are 0..1 (pack.mjs).

import { Piece, Soup, TAU, box, circle, curve, lathe, lerp, loft, rectPlan, rng, rod, roundRect, sweep, tube } from './kit.mjs';
import { prop } from './found.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);
const done = (p, d, o = {}) => footed(p).shade({ reach: 0.3, rays: pick(d, 64, 40), skip: ['@glass', '@case-light', '@fire', '@vending-face', 'shade'], ...o });

/** Nothing under the floor (a splayed foot's lower corner). */
const footed = (p) => {
  for (const s of p.parts.values()) for (let i = 1; i < s.p.length; i += 3) s.p[i] = Math.max(0, s.p[i]);
  return p;
};

/** A round slab with a bullnose edge, its top at y. */
const roundTop = (r, y, thick, d) => {
  const q = thick / 2;
  const edge = d ? [[r - q * 0.9, y - thick], [r - q * 0.3, y - thick * 0.86], [r, y - q], [r - q * 0.3, y - thick * 0.14], [r - q * 0.9, y]] : [[r - 0.004, y - thick], [r, y - q], [r - 0.004, y]];
  const s = new Soup();
  s.n = [];
  // the top laid flat for its stone; the edge drawn from the same place in it
  const side = lathe(edge, pick(d, 40, 18), { crease: 60 });
  for (let i = 0; i < side.count; i++) {
    side.t[i * 2] = side.p[i * 3];
    side.t[i * 2 + 1] = side.p[i * 3 + 2];
  }
  const top = lathe([[r - (d ? q * 0.9 : 0.004), y], [0, y]], pick(d, 40, 18));
  const under = lathe([[0, y - thick], [r - (d ? q * 0.9 : 0.004), y - thick]], pick(d, 24, 12));
  for (const t of [top, under]) for (let i = 0; i < t.count; i++) {
    t.t[i * 2] = t.p[i * 3];
    t.t[i * 2 + 1] = t.p[i * 3 + 2];
  }
  return Soup.join(side, top, under);
};

/** The bar's high-top: black marble with a brass band on a turned brass column. */
export function hightop(name, spec, { d }) {
  const out = new Piece(name);
  const h = spec.h;
  const r = 0.358;
  out.add('marble', roundTop(r, h, 0.034, d));
  out.add('brass', lathe([[r - 0.05, h - 0.05], [r - 0.012, h - 0.05], [r - 0.008, h - 0.046], [r - 0.008, h - 0.034], [r - 0.05, h - 0.034]], pick(d, 40, 18)));
  const col = d
    ? [[0.1, h - 0.05], [0.098, h - 0.056], [0.06, h - 0.07], [0.036, h - 0.095], [0.03, h - 0.13], [0.03, h - 0.2], [0.036, h - 0.206], [0.036, h - 0.222], [0.028, h - 0.228], [0.027, 0.42], [0.036, 0.41], [0.036, 0.39], [0.028, 0.38], [0.029, 0.14], [0.04, 0.12], [0.044, 0.1], [0.05, 0.075], [0.09, 0.05], [0.16, 0.036]]
    : [[0.1, h - 0.05], [0.03, h - 0.12], [0.028, 0.14], [0.05, 0.075], [0.16, 0.036]];
  out.add('brass', lathe(col.reverse(), pick(d, 18, 8), { crease: 45 }));
  out.add('lacquer', lathe([[0.285, 0], [0.292, 0.004], [0.292, 0.012], [0.28, 0.022], [0.2, 0.033], [0.14, 0.037]], pick(d, 40, 18), { crease: 50 }));
  // the foot ring on four arms
  const ry = 0.4;
  out.add('brass', tube(circle(0.2, pick(d, 32, 12)).map(([x, z]) => [x, ry, z]), 0.009, pick(d, 7, 4), { closed: true }));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + 0.4;
    out.add('brass', rod([Math.cos(a) * 0.03, ry, Math.sin(a) * 0.03], [Math.cos(a) * 0.198, ry, Math.sin(a) * 0.198], 0.0065, pick(d, 6, 4), { caps: false }));
  }
  return done(out, d);
}

/** A side table: the high-top's low cousin, a tripod under it. */
export function sideTable(name, spec, { d }) {
  const out = new Piece(name);
  const h = spec.h;
  const r = spec.w / 2 - 0.002;
  out.add('marble', roundTop(r, h, 0.024, d).shiftUv(0.3, 0.7));
  out.add('brass', lathe([[r - 0.03, h - 0.036], [r - 0.012, h - 0.036], [r - 0.009, h - 0.032], [r - 0.009, h - 0.024], [r - 0.03, h - 0.024]], pick(d, 36, 16)));
  out.add('brass', lathe((d ? [[0.09, h - 0.036], [0.05, h - 0.046], [0.022, h - 0.07], [0.018, h - 0.12], [0.024, h - 0.13], [0.024, h - 0.145], [0.017, h - 0.155], [0.021, 0.26], [0.032, 0.22], [0.034, 0.2], [0.026, 0.18], [0.02, 0.16], [0, 0.15]] : [[0.09, h - 0.036], [0.02, h - 0.09], [0.026, 0.2], [0, 0.15]]).reverse(), pick(d, 16, 7), { crease: 45 }));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.3;
    const at = (rad, y) => [Math.cos(a) * rad, y, Math.sin(a) * rad];
    out.add('brass', sweep(curve([at(0.015, 0.2), at(0.09, 0.175), at(0.16, 0.07), at(0.215, 0.012), at(0.235, 0.0075)], pick(d, 4, 1)), (t) => roundRect(lerp(0.02, 0.013, t), lerp(0.026, 0.014, t), 0.005, 1), { crease: 60 }));
  }
  return done(out, d);
}

/** The lounge's coffee table: a slab of black marble on a brass frame, a smoked shelf under it. */
export function coffeeTable(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const plan = rectPlan(w, deep, 0.03, pick(d, 4, 1), 1);
  const slab = loft(plan, d ? [[0.012, h - 0.036], [0.003, h - 0.033], [0, h - 0.026], [0, h - 0.01], [0.003, h - 0.003], [0.01, h]] : [[0, h - 0.036], [0, h]], { rings: 1, bottom: true, crease: 50 });
  out.add('marble', slab.shiftUv(0.47, 0.3));
  const [x, z] = [w / 2 - 0.09, deep / 2 - 0.08];
  const bar = (a, b, q = 0.024) => sweep([a, b], () => roundRect(q, q, 0.003, 1), { crease: 50, up: Math.abs(a[1] - b[1]) > 0.01 ? [0, 0, 1] : [0, 1, 0] });
  for (const e of [-1, 1]) {
    for (const f of [-1, 1]) out.add('brass', bar([e * x, 0.002, f * z], [e * x, h - 0.036, f * z]));
    out.add('brass', [bar([e * x, h - 0.05, -z], [e * x, h - 0.05, z]), bar([-x, h - 0.05, e * z], [x, h - 0.05, e * z]), bar([e * x, 0.11, -z], [e * x, 0.11, z], 0.018), bar([-x, 0.11, e * z], [x, 0.11, e * z], 0.018)]);
  }
  out.add('lacquer', box(2 * x, 0.012, 2 * z, 0.002).at({ y: 0.122 }));
  return done(out, d);
}

/** The floor lamp: a weighted foot, a turned brass stem, a drum of linen with the light in it. */
export function floorLamp(name, h, { d }) {
  const out = new Piece(name);
  const y0 = h - 0.325;
  const stem = d
    ? [[0.012, 0.03], [0.02, 0.045], [0.024, 0.06], [0.018, 0.075], [0.0115, 0.09], [0.0105, 0.4], [0.0165, 0.41], [0.019, 0.425], [0.0165, 0.44], [0.0105, 0.45], [0.0098, y0 - 0.14], [0.016, y0 - 0.13], [0.02, y0 - 0.115], [0.013, y0 - 0.1], [0.011, y0 - 0.05], [0.017, y0 - 0.045], [0.017, y0 + 0.02]]
    : [[0.02, 0.03], [0.0105, 0.09], [0.0105, y0]];
  out.add('brass', lathe(stem, pick(d, 12, 6), { crease: 45 }));
  out.add('brass', lathe(d ? [[0.148, 0], [0.152, 0.003], [0.152, 0.012], [0.146, 0.018], [0.1, 0.024], [0.05, 0.032], [0.022, 0.04], [0.012, 0.045]] : [[0.152, 0], [0.146, 0.018], [0.012, 0.045]], pick(d, 32, 14), { crease: 50 }));
  // the shade: outside and in, a rolled hem top and bottom, the picture's bottom at its foot
  const [r0, r1] = [0.232, 0.178];
  const seg = pick(d, 36, 14);
  const wall = (off, inside) => {
    const s = new Soup();
    s.crease = 80;
    for (let i = 0; i < seg; i++) {
      const at = (k, t) => {
        const a = (k / seg) * TAU;
        const r = lerp(r0, r1, t) + off;
        return [Math.sin(a) * r, y0 + t * 0.32, Math.cos(a) * r];
      };
      const uv = (k, t) => [k / seg, 1 - t];
      s.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), uv(i, 0), uv(i + 1, 0), uv(i + 1, 1), uv(i, 1));
    }
    return inside ? s.flip() : s;
  };
  out.add('shade', [wall(0, false), wall(-0.0025, true)]);
  if (d) {
    for (const [r, y] of [[r0, y0 + 0.002], [r1, y0 + 0.318]]) out.add('brass', tube(circle(r - 0.001, seg).map(([x, z]) => [x, y, z]), 0.0035, 5, { closed: true }));
    // the spider that holds it, the finial over it
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      out.add('brass', rod([0, y0 + 0.292, 0], [Math.cos(a) * (r1 - 0.002), y0 + 0.31, Math.sin(a) * (r1 - 0.002)], 0.0022, 4, { caps: false }));
    }
    out.add('brass', lathe([[0.003, y0 + 0.02], [0.003, y0 + 0.29], [0.009, y0 + 0.296], [0.006, y0 + 0.305], [0.01, y0 + 0.314], [0.006, y0 + 0.323], [0, y0 + 0.325]], 8));
  }
  return done(out, d);
}

/** The drum over the bar's counter: a linen shade in brass hoops, its light through the disc under it. Its foot at y = 0. */
export function barPendant(name, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 36, 14);
  const h = 0.26;
  const [r0, r1] = [0.205, 0.19];
  const wall = (off, flip) => {
    const s = new Soup();
    s.crease = 80;
    for (let i = 0; i < seg; i++) {
      const at = (k, t) => [Math.sin((k / seg) * TAU) * (lerp(r0, r1, t) + off), t * h, Math.cos((k / seg) * TAU) * (lerp(r0, r1, t) + off)];
      s.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), [i / seg, 1], [(i + 1) / seg, 1], [(i + 1) / seg, 0], [i / seg, 0]);
    }
    return flip ? s.flip() : s;
  };
  out.add('shade', [wall(0, false), wall(-0.0025, true)]);
  for (const [r, y] of [[r0, 0.004], [r1, h - 0.004]]) out.add('brass', tube(circle(r, seg).map(([x, z]) => [x, y, z]), 0.005, pick(d, 6, 4), { closed: true }));
  // the frosted disc over the bulbs, a finger up inside the hoop
  out.add('bulb-soft', lathe([[0, 0.012], [r0 - 0.004, 0.012]], seg).flip());
  // its spider and the cap the rod comes down to
  if (d) for (let k = 0; k < 3; k++) out.add('brass', rod([0, h - 0.012, 0], [Math.cos((k / 3) * TAU) * (r1 - 0.003), h - 0.006, Math.sin((k / 3) * TAU) * (r1 - 0.003)], 0.0028, 5, { caps: false }));
  out.add('brass', lathe([[0.026, h - 0.022], [0.028, h - 0.016], [0.028, h + 0.004], [0.014, h + 0.012], [0.007, h + 0.03]], pick(d, 14, 8)));
  return out.shade({ reach: 0.2, rays: pick(d, 32, 24), floor: false, skip: ['shade', 'bulb-soft'] });
}

/** A planter: glazed black, fluted round its belly, a brass band under its lip; earth in it. */
export function planter(name, r, h, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 120, 20);
  const prof = d
    ? [[0.7, 0], [0.72, 0.012], [0.715, 0.05], [0.74, 0.075], [0.8, 0.3], [0.87, 0.6], [0.92, 0.8], [0.93, 0.83], [0.985, 0.875], [1, 0.9], [1, 0.965], [0.985, 0.99], [0.96, 1], [0.93, 0.985], [0.915, 0.93], [0.9, 0.86]]
    : [[0.71, 0], [0.74, 0.08], [0.92, 0.82], [1, 0.9], [1, 0.98], [0.94, 1], [0.91, 0.88]];
  const body = lathe(prof.map(([a, b]) => [a * r, b * h]), seg, { crease: 35 });
  // the flutes: pressed into the belly, dying out toward the foot and the lip
  const flutes = 30;
  out.add('glaze', d ? body.map(([x, y, z]) => {
    const t = y / h;
    const on = Math.max(0, Math.min(1, (t - 0.1) / 0.06)) * Math.max(0, Math.min(1, (0.8 - t) / 0.05));
    const k = 1 - 0.034 * on * (0.5 + 0.5 * Math.cos(Math.atan2(x, z) * flutes));
    return [x * k, y, z * k];
  }) : body);
  out.add('brass', lathe([[0.925 * r, 0.822 * h], [0.945 * r, 0.826 * h], [0.95 * r, 0.838 * h], [0.945 * r, 0.85 * h], [0.93 * r, 0.854 * h]], pick(d, 48, 20), { crease: 60 }));
  // the earth, heaped a little round the stem
  const rnd = rng(5);
  const rings = pick(d, 6, 2);
  const n = pick(d, 28, 12);
  const bump = Array.from({ length: (rings + 1) * n }, () => rnd());
  const top = 0.905 * h;
  const at = (i, k) => {
    const t = k / rings;
    const a = (i / n) * TAU;
    const rough = d && k > 0 && k < rings ? (bump[k * n + (i % n)] - 0.5) * 0.014 : 0;
    return [Math.sin(a) * t * 0.92 * r, top + 0.045 * h * (1 - t * t) + rough, Math.cos(a) * t * 0.92 * r];
  };
  const soil = new Soup();
  soil.crease = 70;
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) {
    const q = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
    soil.quad(...q, ...q.map((p) => [p[0], p[2]]));
  }
  out.add('soil', soil);
  return done(out, d);
}

/** The mannequin's plinth: a drum of black marble between two brass bands. */
export function mannequinPlinth(name, { d }) {
  const out = new Piece(name);
  out.add('marble', roundTop(0.4, 0.12, 0.05, d).shiftUv(0.4, 0.6));
  out.add('brass', lathe([[0.384, 0.05], [0.394, 0.053], [0.394, 0.067], [0.384, 0.07]], pick(d, 48, 20)));
  out.add('lacquer', lathe([[0.41, 0], [0.414, 0.004], [0.414, 0.03], [0.404, 0.044], [0.384, 0.052]], pick(d, 48, 20), { crease: 50 }));
  return done(out, d);
}

/** A panelled face on a cabinet: a raised moulding round a sunk field, facing +z at z. */
function panel(w, h, z, rail = 0.012) {
  const b = (ww, hh, x, y) => box(ww, hh, rail, 0.0035).at({ x, y, z: z + rail / 2 - 0.002 });
  return [b(w, 0.02, 0, h / 2 - 0.01), b(w, 0.02, 0, -h / 2 + 0.01), b(0.02, h - 0.04, -w / 2 + 0.01, 0), b(0.02, h - 0.04, w / 2 - 0.01, 0)];
}

/** The boutique's case: walnut and brass, a lit glass top over velvet, chains and watches on it. */
export function displayCase(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep, h } = spec;
  const base = h - 0.2;
  out.add('lacquer', box(w - 0.08, 0.08, deep - 0.08, 0.004).at({ y: 0.04 }));
  out.add('wood', box(w - 0.02, base - 0.08, deep - 0.02, 0.004).at({ y: 0.08 + (base - 0.08) / 2 }));
  out.add('wood', box(w, 0.03, deep, 0.008).at({ y: 0.095 }).shiftUv(0.3, 0.2));
  if (d) {
    const n = 3;
    const pw = (w - 0.12) / n;
    for (const f of [0, Math.PI]) for (let k = 0; k < n; k++) out.add('wood', panel(pw - 0.05, base - 0.24, 0).map((s, i) => s.shiftUv(k * 0.27, i * 0.13).at({ x: -w / 2 + 0.06 + (k + 0.5) * pw, y: 0.11 + (base - 0.14) / 2, z: deep / 2 - 0.01 }).at({ ry: f })), 0.95);
    for (const f of [1, -1]) out.add('wood', panel(deep - 0.14, base - 0.24, 0).map((s) => s.at({ y: 0.11 + (base - 0.14) / 2, z: w / 2 - 0.01 }).at({ ry: (f * Math.PI) / 2 })), 0.95);
  }
  out.add('brass', box(w + 0.012, 0.024, deep + 0.012, 0.006).at({ y: base }));
  const y0 = base + 0.012;
  out.add('velvet-red', box(w - 0.05, 0.02, deep - 0.05, 0.006).at({ y: y0 + 0.01 }));
  // the glass and its brass edges, a line of light along the back
  out.add('@glass', unitBox(box(w - 0.03, 0.165, deep - 0.03, 0).at({ y: y0 + 0.0835 })));
  out.add('@case-light', unitBox(box(w - 0.1, 0.008, 0.014, 0).at({ y: h - 0.026, z: -deep / 2 + 0.045 })));
  const [ex, ez, yt] = [w / 2 - 0.014, deep / 2 - 0.014, h - 0.012];
  const edge = (a, b) => sweep([a, b], () => roundRect(0.013, 0.013, 0.002, 1), { crease: 50, up: Math.abs(a[1] - b[1]) > 0.01 ? [0, 0, 1] : [0, 1, 0] });
  for (const e of [-1, 1]) {
    for (const f of [-1, 1]) out.add('brass', edge([e * ex, y0, f * ez], [e * ex, yt, f * ez]));
    out.add('brass', [edge([e * ex, yt, -ez], [e * ex, yt, ez]), edge([-ex, yt, e * ez], [ex, yt, e * ez])]);
  }
  // what's for sale: chains on small velvet busts, watches on their cuffs, rings in a tray
  const y = y0 + 0.02;
  const nSpots = 5;
  for (let k = 0; k < nSpots; k++) {
    const x = -w / 2 + 0.2 + (k * (w - 0.4)) / (nSpots - 1);
    if (k % 2 === 0) {
      if (d) out.add('velvet-red', loft(rectPlan(0.13, 0.05, 0.0245, 5, 2), [[0.004, 0], [0, 0.005], [0.002, 0.03], [0.007, 0.055], [0.0125, 0.075], [0.0175, 0.088], [0.0215, 0.094]], { crown: (t) => t * 0.002, rings: 1 }).at({ x, y, z: -0.09, rx: -0.12 }), 0.55);
      out.add('brass', tube(circle(0.05, pick(d, 24, 10)).map(([a, b]) => [x + a * 0.9, y + 0.052 + b * 0.62, -0.056 - (b < 0 ? 0 : b * 0.35)]), pick(d, 0.0042, 0.006), pick(d, 6, 4), { closed: true }));
      if (d) out.add('brass', box(0.034, 0.03, 0.008, 0.003).at({ x, y: y + 0.024, z: -0.052 }));
      for (let i = 0; i < 3; i++) out.add(i === 1 ? 'chrome' : 'brass', tube(circle(0.0115, pick(d, 12, 6)).map(([a, b]) => [x + (i - 1) * 0.045 + a, y + 0.013 + b, 0.12]), 0.0024, pick(d, 5, 3), { closed: true, up: [0, 0, 1] }));
    } else {
      const strap = curve([[0, 0.006, 0.05], [0, 0.03, 0.038], [0, 0.042, 0], [0, 0.03, -0.038], [0, 0.006, -0.05]], pick(d, 4, 1));
      if (d) out.add('velvet-red', loft(rectPlan(0.075, 0.09, 0.03, 3, 1), [[0, 0], [0.004, 0.022], [0.018, 0.034]], { crown: (t) => t * 0.005, rings: 2 }).at({ x, y, z: 0.0 }), 0.55);
      out.add(k === 1 ? 'chrome' : 'brass', sweep(strap.map(([a, b, c]) => [x + a, y + b, c]), () => roundRect(0.022, 0.004, 0.0015, 1), { crease: 50, up: [0, 1, 0] }));
      out.add(k === 1 ? 'chrome' : 'brass', lathe([[0.019, 0], [0.02, 0.002], [0.02, 0.006], [0.017, 0.009], [0.0155, 0.0085]], pick(d, 20, 8)).at({ x, y: y + 0.043 }));
      out.add('lacquer', lathe([[0.0155, 0.0085], [0, 0.0085]], pick(d, 20, 8)).at({ x, y: y + 0.043 }));
    }
  }
  return done(out, d);
}

/** Every face of a box laid over the whole picture, for the floor's plain materials. */
function unitBox(s) {
  for (let i = 0; i < s.t.length; i += 2) {
    s.t[i] = clamp01(s.t[i] + 0.5);
    s.t[i + 1] = clamp01(s.t[i + 1] + 0.5);
  }
  return s;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** A host stand: panelled walnut under a sloped black top, a brass lamp over the book. */
export function podium(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep } = spec;
  const top = 1.16;
  out.add('lacquer', box(w - 0.1, 0.07, deep - 0.1, 0.004).at({ y: 0.035 }));
  out.add('wood', box(w - 0.04, 0.045, deep - 0.04, 0.01).at({ y: 0.0915 }).shiftUv(0.2, 0.6));
  out.add('wood', box(w - 0.08, top - 0.19, deep - 0.08, 0.005).at({ y: 0.11 + (top - 0.19) / 2 }));
  if (d) {
    for (const x of [-1, 1]) out.add('wood', panel((w - 0.2) / 2, top - 0.36, 0).map((s, i) => s.shiftUv(x * 0.2, i * 0.2).at({ x: (x * (w - 0.12)) / 4, y: 0.11 + (top - 0.19) / 2, z: deep / 2 - 0.042 })), 0.95);
    for (const f of [1, -1]) out.add('wood', panel(deep - 0.18, top - 0.36, 0).map((s) => s.at({ y: 0.11 + (top - 0.19) / 2, z: w / 2 - 0.042 }).at({ ry: (f * Math.PI) / 2 })), 0.95);
  }
  out.add('brass', box(w - 0.066, 0.016, deep - 0.066, 0.004).at({ y: 0.122 }));
  // the top: a moulded cornice, a sloped stone in a brass lip
  out.add('wood', box(w - 0.02, 0.04, deep - 0.02, 0.012).at({ y: top - 0.075 }).shiftUv(0.5, 0.1));
  const slab = box(w - 0.03, 0.03, deep - 0.02, 0.006);
  out.add('marble', slab.shiftUv(0.5, 0.4).at({ y: top - 0.024, rx: 0.1 }));
  out.add('brass', box(w - 0.03, 0.02, 0.012, 0.004).at({ y: top - 0.024 - Math.sin(0.1) * (deep / 2 - 0.02) + 0.016, z: deep / 2 - 0.03, rx: 0.1 }));
  // the book lies open on it
  out.add('page', [-1, 1].map((e) => box(0.15, 0.012, 0.21, 0.003).at({ x: e * 0.076, y: top - 0.0005, z: 0.02, rx: 0.1, rz: e * 0.05 })));
  out.add('leather-black', box(0.33, 0.006, 0.235, 0.002).at({ y: top - 0.0085, z: 0.021, rx: 0.1 }));
  // the lamp
  const lx = w / 2 - 0.13;
  const lz = -deep / 2 + 0.12;
  const ly = top - 0.002;
  out.add('brass', lathe([[0.05, 0], [0.052, 0.004], [0.046, 0.012], [0.02, 0.018], [0.007, 0.028], [0.0058, 0.05], [0.0058, 0.24]], pick(d, 20, 9), { crease: 50 }).at({ x: lx, y: ly, z: lz }));
  const seg = pick(d, 20, 10);
  const hood = new Soup();
  hood.crease = 80;
  for (let i = 0; i < seg; i++) {
    const at = (k, t, o = 0) => { const a = (k / seg) * TAU; const r = lerp(0.092, 0.058, t) - o; return [lx + Math.sin(a) * r, ly + 0.235 + t * 0.085, lz + Math.cos(a) * r]; };
    const uv = (k, t) => [k / seg, 1 - t];
    hood.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), uv(i, 0), uv(i + 1, 0), uv(i + 1, 1), uv(i, 1));
    hood.quad(at(i + 1, 0, 0.002), at(i, 0, 0.002), at(i, 1, 0.002), at(i + 1, 1, 0.002), uv(i + 1, 0), uv(i, 0), uv(i, 1), uv(i + 1, 1));
  }
  out.add('shade', hood);
  if (d) out.add('brass', lathe([[0.0058, 0.24], [0.004, 0.325], [0.008, 0.33], [0.006, 0.34], [0, 0.343]], 8).at({ x: lx, y: ly, z: lz }));
  return done(out, d);
}

/** The directory's (and the notice board's) stand: a lacquer board in a brass frame on two posts. */
export function boardStand(name, spec, { d }) {
  const out = new Piece(name);
  const { w, d: deep } = spec;
  // (the board's own face stands at z = 0.05: wayfinding.ts and bulletin.ts lay theirs 2 mm over it)
  out.add('lacquer', box(w, 1.62, 0.1, 0.003).at({ y: 1.46 }));
  for (const e of [-1, 1]) {
    out.add('brass', box(0.03, 1.66, 0.116, 0.007).at({ x: e * (w / 2 + 0.004), y: 1.46 }));
    out.add('brass', box(w + 0.05, 0.034, 0.122, 0.008).at({ y: 1.46 + e * 0.822 }));
  }
  if (d) out.add('brass', box(w - 0.1, 0.018, 0.1, 0.006).at({ y: 2.307 }));
  for (const e of [-1, 1]) {
    const x = e * (w / 2 - 0.14);
    out.add('brass', lathe(d ? [[0.034, 0.05], [0.036, 0.06], [0.026, 0.08], [0.021, 0.1], [0.021, 0.52], [0.027, 0.535], [0.03, 0.555], [0.026, 0.575], [0.022, 0.59], [0.022, 0.64]] : [[0.034, 0.05], [0.021, 0.1], [0.021, 0.64]], pick(d, 16, 8), { crease: 45 }).at({ x }));
    out.add('lacquer', loft(rectPlan(0.3, deep, 0.03, pick(d, 4, 1), 1), d ? [[0.006, 0], [0, 0.005], [0, 0.03], [0.008, 0.042]] : [[0, 0], [0, 0.042]], { crown: (t) => t * 0.01, rings: 2, crease: 50 }).at({ x }));
  }
  out.add('brass', rod([-(w / 2 - 0.14), 0.3, 0], [w / 2 - 0.14, 0.3, 0], 0.011, pick(d, 10, 5), { caps: false }));
  return done(out, d);
}

/** A drinks machine: a rounded enamel cabinet, the lit window of cans, its buttons, slot and drop. */
export function vending(name, spec, { d }) {
  const out = new Piece(name);
  const w = spec.w - 0.004;
  const h = spec.h;
  const deep = spec.d - 0.06;
  const f = deep / 2;
  const plan = rectPlan(w, deep, 0.045, pick(d, 5, 1), 1);
  out.add('enamel', loft(plan, d ? [[0.004, 0.07], [0, 0.074], [0, h - 0.03], [0.006, h - 0.012], [0.02, h - 0.002]] : [[0, 0.07], [0, h - 0.02], [0.02, h - 0.002]], { crown: (t) => t * 0.002, rings: 1, crease: 38 }));
  out.add('lacquer', box(w - 0.06, 0.07, deep - 0.06, 0.004).at({ y: 0.035 }));
  // the window: its picture, a deep chrome frame, the glass's own lip
  const face = new Soup();
  const [fw, y0, y1] = [(spec.w - 0.2) / 2, 0.69, 1.75];
  face.quad([-fw, y0, f + 0.013], [fw, y0, f + 0.013], [fw, y1, f + 0.013], [-fw, y1, f + 0.013], [0, 1], [1, 1], [1, 0], [0, 0]);
  out.add('@vending-face', face);
  const bar = (a, b, q = 0.026) => sweep([a, b], () => roundRect(q, q, 0.006, pick(d, 2, 1)), { crease: 50, up: Math.abs(a[1] - b[1]) > 0.01 ? [0, 0, 1] : [0, 1, 0] });
  for (const e of [-1, 1]) out.add('chrome', [bar([e * (fw + 0.011), y0 - 0.02, f + 0.008], [e * (fw + 0.011), y1 + 0.02, f + 0.008]), bar([-fw - 0.02, e > 0 ? y1 + 0.011 : y0 - 0.011, f + 0.008], [fw + 0.02, e > 0 ? y1 + 0.011 : y0 - 0.011, f + 0.008])]);
  // the coin panel down the right, the drop at the foot with its flap
  out.add('chrome', box(0.15, 0.46, 0.014, 0.005).at({ x: w / 2 - 0.115, y: 0.42, z: f + 0.004 }));
  if (d) {
    for (let k = 0; k < 4; k++) for (const e of [-1, 1]) out.add('lacquer', box(0.034, 0.022, 0.012, 0.004).at({ x: w / 2 - 0.115 + e * 0.03, y: 0.6 - k * 0.042, z: f + 0.012 }));
    out.add('lacquer', box(0.006, 0.036, 0.006, 0.001).at({ x: w / 2 - 0.085, y: 0.36, z: f + 0.011 }));
    out.add('lacquer', box(0.07, 0.012, 0.006, 0.002).at({ x: w / 2 - 0.125, y: 0.3, z: f + 0.011 }));
    out.add('brass', lathe([[0.014, 0], [0.014, 0.008], [0.011, 0.01], [0, 0.01]], 14).at({ x: w / 2 - 0.145, y: 0.36, z: f + 0.01, rx: Math.PI / 2 }));
  }
  out.add('@case-light', unitBox(box(0.05, 0.022, 0.006, 0).at({ x: w / 2 - 0.115, y: 0.232, z: f + 0.012 })));
  out.add('lacquer', box(spec.w - 0.42, 0.17, 0.016, 0.004).at({ x: -0.1, y: 0.25, z: f + 0.002 }));
  out.add('chrome', [box(spec.w - 0.36, 0.016, 0.03, 0.005).at({ x: -0.1, y: 0.345, z: f + 0.01 }), box(spec.w - 0.36, 0.016, 0.03, 0.005).at({ x: -0.1, y: 0.155, z: f + 0.01 })]);
  out.add('steel', box(spec.w - 0.46, 0.13, 0.008, 0.003).at({ x: -0.1, y: 0.262, z: f + 0.012, rx: 0.06 }));
  return done(out, d);
}

/** The Jade Room's sideboard: red lacquer, moon brasses on its doors, porcelain and jade on top. */
export async function sideboard(name, spec, { d, stage }) {
  const out = new Piece(name);
  const { w, d: deep } = spec;
  const top = 0.86;
  const f = deep / 2 - 0.02;
  out.add('lacquer-red', box(w - 0.04, top - 0.16, deep - 0.04, 0.006).at({ y: 0.16 + (top - 0.16) / 2 }));
  out.add('lacquer', box(w, 0.036, deep, 0.012).at({ y: top + 0.018 }));
  out.add('lacquer', box(w - 0.03, 0.03, deep - 0.03, 0.008).at({ y: 0.16 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.add('lacquer', sweep(curve([[x * (w / 2 - 0.07), 0.16, z * (deep / 2 - 0.07)], [x * (w / 2 - 0.058), 0.09, z * (deep / 2 - 0.058)], [x * (w / 2 - 0.07), 0.03, z * (deep / 2 - 0.07)], [x * (w / 2 - 0.05), 0.003, z * (deep / 2 - 0.05)]], pick(d, 3, 1)), (t) => roundRect(lerp(0.06, 0.045, t), lerp(0.06, 0.045, t), 0.012, pick(d, 2, 1)), { up: [0, 0, 1], crease: 45 }));
  const doors = 4;
  const dw = (w - 0.1) / doors;
  for (let k = 0; k < doors; k++) {
    const x = -w / 2 + 0.05 + (k + 0.5) * dw;
    if (d) out.add('lacquer-red', panel(dw - 0.02, top - 0.24, 0, 0.014).map((s) => s.at({ x, y: 0.19 + (top - 0.2) / 2, z: f - 0.001 })), 0.9);
    out.add('brass', box(0.004, top - 0.22, 0.004, 0.001).at({ x: x + dw / 2, y: 0.19 + (top - 0.2) / 2, z: f + 0.001 }));
  }
  // round brasses across each pair of doors, a ring pull on either leaf
  for (const x of [-dw, dw]) {
    out.add('brass', lathe([[0.078, 0], [0.08, 0.003], [0.076, 0.006], [0.02, 0.008], [0, 0.0085]], pick(d, 32, 12), { crease: 50 }).at({ x, y: 0.55, z: f + 0.012, rx: Math.PI / 2 }));
    if (d) for (const e of [-1, 1]) out.add('brass', tube(circle(0.02, 14).map(([a, b]) => [x + e * 0.032 + a, 0.532 + b, f + 0.027]), 0.003, 6, { closed: true, up: [0, 0, 1] }));
  }
  const y = top + 0.036;
  const vase = await prop(stage, 'antique_ceramic_vase_01', { tris: pick(d, 1500, 320) });
  out.add('vase', [vase.at({ x: -0.56, y }), vase.at({ x: 0.55, y, s: 0.8, ry: 2 })]);
  // a carved jade ball on a stand, and a covered bowl
  out.add('wood', lathe([[0.075, 0], [0.078, 0.004], [0.06, 0.012], [0.055, 0.03], [0.068, 0.036], [0.066, 0.042], [0.03, 0.04]], pick(d, 20, 9)).at({ x: 0.06, y }), 0.5);
  out.add('jade', lathe(Array.from({ length: pick(d, 14, 7) }, (_, k, n = pick(d, 13, 6)) => [Math.sin(((k / n) * 0.96 + 0.04) * Math.PI) * 0.078, 0.112 - Math.cos(((k / n) * 0.96 + 0.04) * Math.PI) * 0.078]), pick(d, 24, 10), { crease: 80 }).at({ x: 0.06, y }));
  out.add('jade', lathe([[0.03, 0], [0.034, 0.004], [0.03, 0.012], [0.05, 0.03], [0.058, 0.055], [0.06, 0.058], [0.052, 0.07], [0.025, 0.084], [0.008, 0.088], [0.012, 0.098], [0.007, 0.108], [0, 0.11]], pick(d, 22, 9), { crease: 50 }).at({ x: -0.18, y }));
  return done(out, d);
}
