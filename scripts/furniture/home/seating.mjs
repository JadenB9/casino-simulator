// What the apartment sits and sleeps on: the four sofas with their low tables, the dining chairs,
// the bar stools and desk chairs, and the four beds. Each in its slot's own frame, front at +z, to
// the sizes its collider has in client/src/world/home/furnish.ts.

import { found } from '../found.mjs';
import { HUE, Item, TAU, buttoned, buttonsOn, circle, cloth, clamp, curtain, curve, cushion, dim, drape, front, grid, lathe, leg, lerp, linear, loft, mixed, noise, pillow, rectPlan, ring, rod, roundPlan, roundRect, shell, slab, smooth, steps, sweep, tube, turned, Soup, vec } from './kit.mjs';

/** A soft upholstered block by its corners, rounded `r`: a sofa's arm, its back, its base. */
function block(x0, x1, y0, y1, z0, z1, { r = 0.03, corner = 0.04, d = 1, amp = 0.002, seed = 1, crown = 0.004 } = {}) {
  return cushion(x1 - x0, z1 - z0, y1 - y0, { r, corner, crown, sag: 0, amp, seed, fine: d ? 0.75 : 0.34, bulge: 0.003 }).map((s) => s.at({ x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2 }));
}

/** A back cushion leaning on the sofa's back: w by h, t thick, its foot on y at z. */
const backCushion = (w, h, t, { x, y, z, lean = 0.2, d, seed = 1, welt = 0, crown = 0.045, sag = 0.006, corner = 0.06, r = 0.05, amp = 0.005 }) =>
  cushion(w, h, t, { r, corner, crown, sag, amp, size: 0.2, seed, fine: d ? 1 : 0.4, welt, bulge: 0.012 }).map((s) => s.at({ z: 0, y: 0, rx: Math.PI / 2 }).at({ x, y: y + (h / 2) * Math.cos(lean), z: z - (h / 2) * Math.sin(lean), rx: -lean }));

/** A scatter cushion leaning back at (x, y, z), its foot there. */
const scatter = (s, t, { x, y, z, lean = 0.35, ry = 0, rz = 0, d, seed = 1, h = s }) => pillow(s, h, t, { seed, n: d ? 12 : 6 }).map((p) => p.at({ rz }).at({ y: h / 2 - 0.01 }).at({ rx: -lean }).at({ x, y, z, ry }));

// --- the sofas -------------------------------------------------------------------------------------------

function sofaLinen(d, lib) {
  const o = new Item('sofa-linen');
  const W = 2.8;
  const cloth1 = HUE.oatmeal;
  for (const x of [-1.26, 0, 1.26]) for (const z of [-0.36, 0.35]) o.add('oak', leg(x, z, 0.19, { top: 0.05, foot: 0.032, dx: Math.sign(x) * 0.015, dz: Math.sign(z) * 0.015, round: true, seg: d ? 12 : 6 }));
  o.add('oak', slab(-1.34, 1.34, 0.17, 0.205, -0.41, 0.4, 0.004));
  o.add('linen', block(-W / 2, W / 2, 0.205, 0.33, -0.44, 0.43, { d, r: 0.022 }), dim(cloth1, 0.92));
  o.add('linen', block(-W / 2, W / 2, 0.3, 0.8, -0.45, -0.27, { d, r: 0.045, crown: 0.012, seed: 3 }), cloth1);
  for (const s of [-1, 1]) {
    o.add('linen', block(s < 0 ? -W / 2 : W / 2 - 0.19, s < 0 ? -W / 2 + 0.19 : W / 2, 0.3, 0.61, -0.44, 0.44, { d, r: 0.045, crown: 0.012, seed: 5 + s }), cloth1);
    if (d) o.add('linen', tube([[s * (W / 2 - 0.004), 0.33, 0.44], [s * (W / 2 - 0.004), 0.33, -0.44]], 0.004, 5), dim(cloth1, 0.85));
  }
  const cw = (W - 0.38) / 3;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * cw;
    o.add('linen', cushion(cw - 0.008, 0.71, 0.15, { seed: 11 + i, fine: d ? 1 : 0.4, crown: 0.035, sag: 0.016, welt: d ? 0.0035 : 0, amp: 0.004 }).map((s) => s.at({ x, y: 0.325, z: 0.085 })), cloth1);
    o.add('linen', backCushion(cw - 0.012, 0.47, 0.15, { x, y: 0.475, z: -0.19, lean: 0.2, d, seed: 21 + i, welt: d ? 0.0035 : 0 }), mixed(cloth1, HUE.linen, 0.1));
  }
  o.add('linen', scatter(0.46, 0.17, { x: -0.98, y: 0.5, z: 0.06, lean: 0.42, ry: 0.35, rz: 0.06, d, seed: 2 }), linear('#8e5a3c'));
  o.add('linen', scatter(0.42, 0.15, { x: -0.66, y: 0.5, z: 0.1, lean: 0.5, ry: 0.12, rz: -0.08, d, seed: 3 }), HUE.linen);
  o.add('linen', scatter(0.46, 0.17, { x: 0.98, y: 0.5, z: 0.05, lean: 0.42, ry: -0.3, d, seed: 4 }), linear('#5c6a5a'));
  // the low table: an oak slab on a frame, a shelf under it
  o.add('oak', loft(rectPlan(1.2, 0.6, 0.05, d ? 5 : 2, 2), [[0.006, 0.36], [0, 0.366], [0, 0.394], [0.006, 0.4]], { rings: 1, bottom: true }).at({ z: 1.25 }));
  for (const x of [-0.51, 0.51]) for (const z of [1.03, 1.47]) o.add('oak', leg(x, z, 0.365, { top: 0.046, foot: 0.03, dx: Math.sign(x) * 0.03, dz: Math.sign(z - 1.25) * 0.02, round: true, seg: d ? 12 : 6 }));
  o.add('oak', slab(-0.48, 0.48, 0.13, 0.148, 1.06, 1.44));
  o.place('bowl-fruit', { x: 0.24, y: 0.4, z: 1.22 });
  o.place('book-stack', { x: -0.28, y: 0.4, z: 1.28, ry: 0.3 });
  o.place('book-stack', { x: 0.2, y: 0.148, z: 1.25, ry: -1.4 });
  return o.finish(d, lib);
}

function sofaVelvet(d, lib) {
  const o = new Item('sofa-velvet');
  const W = 3.4;
  const g = HUE.emerald;
  const [x0, x1] = [-W / 2, W / 2];
  const cx = x1 - 0.9; // the chaise's inner edge
  // a recessed plinth, and slim brass feet
  o.add('paint', [slab(x0 + 0.05, x1 - 0.05, 0.1, 0.13, -0.41, 0.38), slab(cx + 0.05, x1 - 0.05, 0.1, 0.13, 0.36, 1.54)], HUE.ink);
  const feet = [[x0 + 0.1, -0.36], [x0 + 0.1, 0.33], [0, -0.36], [0, 0.33], [cx + 0.1, 1.48], [x1 - 0.1, 1.48], [x1 - 0.1, -0.36], [x1 - 0.1, 0.6]];
  for (const [x, z] of feet) o.add('metal', [lathe([[0.014, 0], [0.016, 0.004], [0.02, 0.1]], d ? 12 : 6)].map((s) => s.at({ x, z })), HUE.brass);
  o.add('velvet', block(x0, x1, 0.125, 0.27, -0.45, 0.44, { d, r: 0.03, seed: 2 }), g);
  o.add('velvet', block(cx, x1, 0.125, 0.27, 0.36, 1.6, { d, r: 0.03, seed: 4 }), g);
  // the back, channelled, turning the corner into a low arm at the left
  const ribs = (len, y0, y1, t) => {
    const n = Math.round(len / 0.13);
    return shell(d ? n * 6 : n * 2, d ? 6 : 2, (u, v) => {
      const c = Math.abs(Math.sin(u * n * Math.PI)) ** 0.5;
      const top = smooth(0.7, 1, v);
      return [(u - 0.5) * len, lerp(y0, y1, v) + (c - 1) * 0.008 * top, t * (0.55 + 0.45 * c) * Math.sqrt(1 - 0.75 * top * top)];
    }, t * 0.5 + 0.1, { crease: 75 });
  };
  o.add('velvet', ribs(W - 0.02, 0.25, 0.8, 0.045).map((s) => s.at({ z: -0.345 })), g);
  o.add('velvet', ribs(0.86, 0.25, 0.6, 0.04).map((s) => s.at({ x: x0 + 0.135, z: 0.0, ry: Math.PI / 2 })), g);
  const sw = (cx - x0 - 0.22) / 2;
  for (let i = 0; i < 2; i++) o.add('velvet', cushion(sw - 0.008, 0.72, 0.18, { seed: 31 + i, fine: d ? 1 : 0.4, crown: 0.035, sag: 0.015, amp: 0.004, r: 0.045 }).map((s) => s.at({ x: x0 + 0.22 + sw * (i + 0.5), y: 0.262, z: 0.09 })), g);
  o.add('velvet', cushion(0.89, 1.86, 0.18, { seed: 35, fine: d ? 1.1 : 0.42, crown: 0.035, sag: 0.02, amp: 0.005, r: 0.045 }).map((s) => s.at({ x: cx + 0.447, y: 0.262, z: 0.66 })), g);
  const bw = (W - 0.26) / 3;
  for (let i = 0; i < 3; i++) o.add('velvet', backCushion(bw - 0.02, 0.44, 0.16, { x: x0 + 0.24 + bw * (i + 0.5), y: 0.45, z: -0.15, lean: 0.24, d, seed: 41 + i, crown: 0.055 }), g);
  o.add('velvet', scatter(0.48, 0.18, { x: x0 + 0.52, y: 0.47, z: 0.08, lean: 0.45, ry: 0.4, d, seed: 5 }), linear('#b98a3a'));
  o.add('velvet', scatter(0.44, 0.16, { x: x0 + 0.86, y: 0.47, z: 0.12, lean: 0.55, ry: 0.1, rz: 0.1, d, seed: 6 }), HUE.ivory);
  o.add('velvet', scatter(0.48, 0.18, { x: x1 - 0.42, y: 0.47, z: 0.17, lean: 0.5, ry: -0.2, d, seed: 7 }), linear('#8a4a38'));
  // two round tables nested: a marble top over brass, a smaller one of brass tucked under its edge
  const round = (r, h, x, z, top) => {
    o.add(top, loft(roundPlan(r, d ? 40 : 18), [[0.004, h - 0.022], [0, h - 0.018], [0, h - 0.004], [0.004, h]], { rings: 1, bottom: true }).at({ x, z }), top === 'metal' ? HUE.brass : 1);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.4;
      o.add('metal', rod([x + Math.sin(a) * r * 0.86, 0, z + Math.cos(a) * r * 0.86], [x + Math.sin(a) * r * 0.8, h - 0.02, z + Math.cos(a) * r * 0.8], 0.008, d ? 8 : 5), HUE.brass);
    }
    o.add('metal', ring(r * 0.86, 0.006, d ? 36 : 14, d ? 6 : 4).at({ x, y: 0.02, z }), HUE.brass);
  };
  round(0.3, 0.4, -0.26, 1.25, 'marble');
  round(0.21, 0.31, 0.26, 1.34, 'metal');
  o.place('book-stack', { x: -0.3, y: 0.4, z: 1.2, ry: 0.5 });
  o.place('candle', { x: -0.14, y: 0.4, z: 1.38 });
  o.place('tumbler', { x: 0.27, y: 0.31, z: 1.33 });
  return o.finish(d, lib);
}

function sofaLeather(d, lib) {
  const o = new Item('sofa-leather');
  const W = 2.8;
  const c = HUE.cognac;
  // a black steel sled under it
  for (const x of [-1.2, 1.2]) o.add('satin', sweep([[x, 0.17, -0.4], [x, 0.008, -0.4], [x, 0.008, 0.38], [x, 0.17, 0.38]], () => roundRect(0.032, 0.012, 0.002, 1), { fixed: true, up: [1, 0, 0], crease: 30 }), HUE.iron);
  o.add('satin', [slab(-1.3, 1.3, 0.165, 0.19, -0.4, -0.36), slab(-1.3, 1.3, 0.165, 0.19, 0.34, 0.38)], HUE.iron);
  o.add('leather', block(-W / 2, W / 2, 0.19, 0.31, -0.44, 0.43, { d, r: 0.02 }), dim(c, 0.9));
  o.add('leather', block(-W / 2, W / 2, 0.29, 0.79, -0.45, -0.29, { d, r: 0.03, crown: 0.01, seed: 3 }), c);
  for (const s of [-1, 1]) o.add('leather', block(s < 0 ? -W / 2 : W / 2 - 0.15, s < 0 ? -W / 2 + 0.15 : W / 2, 0.29, 0.62, -0.44, 0.435, { d, r: 0.028, crown: 0.008, seed: 5 + s }), c);
  const cw = (W - 0.3) / 2;
  const thread = linear('#e6cfa4');
  const stitch = (pts) => {
    // a saddler's stitch: short raised threads along the seam
    if (!d) return;
    const line = curve(pts, 10);
    const out = [];
    let left = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]];
      const l = vec.len(vec.sub(b, a));
      for (let t = left; t < l; t += 0.017) out.push(rod(vec.add(a, vec.mul(vec.sub(b, a), t / l)), vec.add(a, vec.mul(vec.sub(b, a), Math.min(1, (t + 0.0095) / l))), 0.0013, 3, { caps: false }));
      left = (left - l) % 0.017;
      if (left < 0) left += 0.017;
    }
    o.add('matte', out, thread);
  };
  for (let i = 0; i < 2; i++) {
    const x = (i - 0.5) * cw;
    o.add('leather', cushion(cw - 0.008, 0.73, 0.16, { seed: 51 + i, fine: d ? 1.1 : 0.42, crown: 0.022, sag: 0.018, welt: d ? 0.004 : 0, amp: 0.004, size: 0.13, r: 0.03 }).map((s) => s.at({ x, y: 0.305, z: 0.075 })), c);
    o.add('leather', backCushion(cw - 0.012, 0.45, 0.14, { x, y: 0.46, z: -0.21, lean: 0.17, d, seed: 61 + i, welt: d ? 0.004 : 0, crown: 0.03, r: 0.035 }), c);
  }
  for (const s of [-1, 1]) stitch([[s * (W / 2 - 0.02), 0.6, 0.4375], [s * (W / 2 - 0.02), 0.45, 0.4375], [s * (W / 2 - 0.02), 0.31, 0.4365]]);
  for (const s of [-1, 1]) stitch([[s * (W / 2 - 0.13), 0.6, 0.4375], [s * (W / 2 - 0.13), 0.45, 0.4375], [s * (W / 2 - 0.13), 0.31, 0.4365]]);
  o.add('leather', scatter(0.44, 0.15, { x: 0.98, y: 0.47, z: 0.14, lean: 0.45, ry: -0.25, d, seed: 8 }), linear('#46352a'));
  // the low table: smoked glass over a walnut tray on steel
  o.add('smoke', slab(-0.6, 0.6, 0.388, 0.4, 0.95, 1.55, 0.004), linear('#2a2420'));
  o.add('walnut', slab(-0.56, 0.56, 0.16, 0.185, 0.99, 1.51));
  for (const x of [-0.56, 0.56]) o.add('satin', sweep([[x, 0.387, 0.99], [x, 0.008, 0.99], [x, 0.008, 1.51], [x, 0.387, 1.51]], () => roundRect(0.022, 0.014, 0.002, 1), { fixed: true, up: [1, 0, 0], crease: 30 }), HUE.iron);
  o.place('book-stack', { x: -0.22, y: 0.4, z: 1.25, ry: 0.2 });
  o.place('book-stack', { x: 0.25, y: 0.185, z: 1.22, ry: 1.2 });
  o.place('chess', { x: 0.28, y: 0.4, z: 1.26, ry: 0.35, s: 0.62 });
  return o.finish(d, lib);
}

/** The Chesterfield: the casino lounge's own (Poly Haven's sofa_02), a stretch of its middle let in to seat four. */
async function chesterfield(d, lib, stage) {
  const o = new Item('sofa-chesterfield');
  const s = await found(stage, 'sofa_02', { tris: d ? Infinity : 1500 });
  const S = { x: 0.9035, z0: -0.478, z1: 0.34, seat: 0.41, top: 0.71 };
  // between two of the back's buttons on either side of the middle: the slice from there to there again
  const cut = 0.4955;
  const k = 1.13;
  const W = 2.6;
  const mid = (W / 2) / k - (S.x - cut);
  const slice = (keep, f) => {
    const out = new Soup();
    out.n = [];
    for (let i = 0; i < s.count; i += 3) {
      let poly = [0, 1, 2].map((q) => ({ p: s.p.slice((i + q) * 3, (i + q) * 3 + 3), n: s.n.slice((i + q) * 3, (i + q) * 3 + 3), t: s.t.slice((i + q) * 2, (i + q) * 2 + 2) }));
      for (const [axis, at, sign] of keep) {
        const next = [];
        poly.forEach((a, q) => {
          const b = poly[(q + 1) % poly.length];
          const [ia, ib] = [(a.p[axis] - at) * sign >= 0, (b.p[axis] - at) * sign >= 0];
          if (ia) next.push(a);
          if (ia !== ib) {
            const t = (at - a.p[axis]) / (b.p[axis] - a.p[axis]);
            const mix = (u, v) => u.map((x, j) => lerp(x, v[j], t));
            next.push({ p: mix(a.p, b.p), n: mix(a.n, b.n), t: mix(a.t, b.t) });
          }
        });
        poly = next;
        if (!poly.length) break;
      }
      for (let q = 1; q + 1 < poly.length; q++) for (const v of [poly[0], poly[q], poly[q + 1]]) {
        out.p.push(...f(v.p));
        out.n.push(...v.n);
        out.t.push(...v.t);
      }
    }
    return out;
  };
  const fit = ([x, y, z]) => [x * k, y * 1.13, (z - (S.z0 + S.z1) / 2) * 1.12];
  const end = slice([[0, cut, 1]], ([x, y, z]) => fit([x - cut + mid, y, z]));
  const centre = slice([[0, -cut, 1], [0, cut, -1]], ([x, y, z]) => fit([(x / cut) * mid, y, z]));
  o.add('@furniture:sofa', [end, end.mirror(), centre], linear('#d8a49a'));
  // a walnut table with turned legs and a drawer
  o.add('walnut', loft(rectPlan(1.2, 0.6, 0.02, 3, 2), [[0.012, 0.378], [0.004, 0.386], [0, 0.396], [0, 0.41], [0.006, 0.42]], { rings: 1, bottom: true }).at({ z: 1.25 }));
  o.add('walnut', [slab(-0.54, 0.54, 0.3, 0.38, 1.02, 1.04), slab(-0.54, 0.54, 0.3, 0.38, 1.46, 1.48), slab(-0.54, -0.52, 0.3, 0.38, 1.03, 1.47), slab(0.52, 0.54, 0.3, 0.38, 1.03, 1.47)]);
  for (const x of [-0.53, 0.53]) for (const z of [1.03, 1.47]) o.add('walnut', turned([[0, 0.014], [0.06, 0.02], [0.12, 0.014], [0.18, 0.02], [0.5, 0.026], [0.7, 0.018], [0.74, 0.026], [0.78, 0.026], [0.8, 0.028], [1, 0.028]], 0.38, d ? 14 : 7).at({ x, z }));
  o.place('book-stack', { x: -0.3, y: 0.42, z: 1.27, ry: 0.15 });
  o.place('candlesticks', { x: 0.1, y: 0.42, z: 1.18, s: 0.3 });
  o.place('tumbler', { x: 0.36, y: 0.42, z: 1.32 });
  return o.finish(d, lib, { reach: 0.3 });
}

// --- chairs ------------------------------------------------------------------------------------------------

function chairOak(d, lib) {
  const o = new Item('chair-oak');
  const c = HUE.linen;
  for (const s of [-1, 1]) {
    o.add('oak', leg(s * 0.19, 0.19, 0.44, { top: 0.042, foot: 0.026, r: 0.008 }));
    // the back leg runs up into the back's post, bent at the seat
    o.add('oak', sweep(curve([[s * 0.185, 0, -0.235], [s * 0.19, 0.25, -0.2], [s * 0.19, 0.46, -0.19], [s * 0.185, 0.72, -0.215], [s * 0.175, 0.93, -0.255]], d ? 4 : 1), (t) => roundRect(lerp(0.026, 0.032, Math.sin(t * Math.PI)), lerp(0.03, 0.042, Math.sin(t * Math.PI)), 0.008, d ? 2 : 1), { fixed: true, up: [0, 0, 1], crease: 40 }));
    o.add('oak', slab(s * 0.19 - 0.011, s * 0.19 + 0.011, 0.385, 0.435, -0.185, 0.185));
  }
  o.add('oak', [slab(-0.185, 0.185, 0.385, 0.435, 0.178, 0.2), slab(-0.185, 0.185, 0.385, 0.435, -0.205, -0.183), slab(-0.185, 0.185, 0.17, 0.195, -0.215, -0.199)]);
  o.add('linen', cushion(0.45, 0.43, 0.065, { r: 0.022, corner: 0.05, crown: 0.022, sag: 0.006, fine: d ? 0.7 : 0.34, seed: 3, amp: 0.002 }).map((s) => s.at({ y: 0.432, z: 0.01 })), c);
  const pad = (u, v) => {
    const [x, y] = [(u - 0.5) * 0.4, lerp(0.6, 0.95, v)];
    const b = 0.012 * Math.sqrt(Math.max(0, (1 - (u * 2 - 1) ** 4) * (1 - (v * 2 - 1) ** 4)));
    return [x, y, -0.178 - smooth(0.46, 0.95, y) * 0.06 - 0.02 * (1 - (u * 2 - 1) ** 2) + b];
  };
  // (flat behind, whatever its front swells)
  o.add('linen', shell(d ? 14 : 5, d ? 9 : 4, pad, (u, v) => 0.026 + 0.012 * Math.sqrt(Math.max(0, (1 - (u * 2 - 1) ** 4) * (1 - (v * 2 - 1) ** 4))), { crease: 80 }), c);
  if (d) {
    const seam = Array.from({ length: 41 }, (_, i) => { const p = pad(0.03 + (i / 40) * 0.94, 0.985); return [p[0], p[1], p[2] - 0.002]; });
    o.add('linen', tube(seam, 0.003, 5), dim(c, 0.85));
  }
  return o.finish(d, lib, { reach: 0.3, cell: 0.045, dark: 0.6 });
}

function chairVelvet(d, lib) {
  const o = new Item('chair-velvet');
  const c = HUE.emerald;
  // a barrel back round a deep seat, on tapered brass legs
  const back = (u, v) => {
    const a = lerp(-1.95, 1.95, u);
    const h = lerp(0.37, lerp(0.95, 0.66, smooth(0.75, 1.9, Math.abs(a))), v);
    const R = 0.235 + 0.03 * v;
    const pad = 0.014 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 6)) * (0.75 + 0.25 * Math.abs(Math.cos(a * 4)));
    return [Math.sin(a) * (R - pad) * 0.98, h, -Math.cos(a) * (R - pad) * 0.92 - 0.005 - 0.03 * v];
  };
  o.add('velvet', shell(d ? 34 : 14, d ? 8 : 3, (u, v) => back(1 - u, v), 0.042, { crease: 80 }).map((s) => s), c);
  o.add('velvet', cushion(0.41, 0.4, 0.1, { r: 0.035, corner: 0.17, crown: 0.025, sag: 0.008, fine: d ? 0.8 : 0.36, seed: 5, amp: 0.002, welt: d ? 0.003 : 0 }).map((s) => s.at({ y: 0.395, z: 0.026 })), c);
  o.add('velvet', loft(roundPlan(0.185, d ? 28 : 12), [[0.02, 0.345], [0, 0.36], [0, 0.4]], { rings: 1, bottom: true }), dim(c, 0.8));
  for (const [x, z] of [[-0.15, 0.16], [0.15, 0.16], [-0.16, -0.16], [0.16, -0.16]]) {
    o.add('metal', sweep([[x * 1.28, 0, z * 1.28], [x, 0.35, z]], (t) => circle(lerp(0.0075, 0.014, t), d ? 10 : 6), { crease: 80 }), HUE.brass);
  }
  o.add('metal', ring(0.216, 0.006, d ? 32 : 12, d ? 6 : 4).at({ y: 0.395 }), HUE.brass);
  return o.finish(d, lib, { reach: 0.3, cell: 0.045, dark: 0.6 });
}

function chairChrome(d, lib) {
  const o = new Item('chair-chrome');
  const c = HUE.white;
  // the cantilever: one chrome tube bent from the floor up under the seat and on into the back
  for (const s of [-1, 1]) {
    const x = s * 0.205;
    o.add('metal', tube(curve([[x, 0.012, -0.2], [x, 0.012, 0], [x, 0.012, 0.17], [x, 0.045, 0.215], [x, 0.24, 0.215], [x, 0.4, 0.215], [x, 0.445, 0.185], [x, 0.447, 0], [x, 0.45, -0.16], [x, 0.49, -0.2], [x, 0.7, -0.215], [x, 0.93, -0.245]], d ? 5 : 2), 0.0115, d ? 10 : 5), HUE.chrome);
  }
  o.add('metal', rod([-0.205, 0.012, -0.2], [0.205, 0.012, -0.2], 0.0115, d ? 10 : 5), HUE.chrome);
  const ribs = (n, f, t) => shell(d ? 8 : 4, d ? n * 5 : n * 2, f, t, { crease: 70 });
  const roll = (v, n) => 0.007 * Math.abs(Math.sin(v * n * Math.PI)) ** 0.6;
  o.add('leather', ribs(7, (u, v) => [(u - 0.5) * 0.42, 0.482 + roll(v, 7) - 0.012 * (1 - (u * 2 - 1) ** 2) * Math.sin(v * Math.PI), lerp(0.215, -0.18, v)], 0.036), c);
  o.add('leather', ribs(6, (u, v) => [(u - 0.5) * 0.42, lerp(0.53, 0.96, v), -0.182 - 0.045 * v + roll(v, 6) - 0.016 * (1 - (u * 2 - 1) ** 2)], 0.034), c);
  return o.finish(d, lib, { reach: 0.3, cell: 0.045, dark: 0.6 });
}

function stool(d, lib) {
  const o = new Item('stool');
  o.add('metal', lathe([[0.215, 0], [0.215, 0.027], [0.205, 0.032], [0.05, 0.038], [0.026, 0.06]], d ? 36 : 16), HUE.brass);
  o.add('metal', [lathe([[0.024, 0.04], [0.024, 0.44], [0.018, 0.442], [0.018, 0.68]], d ? 16 : 8), ring(0.15, 0.009, d ? 30 : 14, d ? 8 : 5).at({ y: 0.27 }), rod([0, 0.27, 0], [0, 0.27, 0.15], 0.007, 6), rod([0, 0.27, 0], [0.13, 0.27, -0.075], 0.007, 6), rod([0, 0.27, 0], [-0.13, 0.27, -0.075], 0.007, 6)], HUE.brass);
  o.add('satin', loft(roundPlan(0.13, d ? 20 : 10), [[0.02, 0.675], [0, 0.69], [0, 0.7]], { rings: 1, bottom: true }), HUE.iron);
  o.add('leather', cushion(0.4, 0.38, 0.075, { r: 0.028, corner: 0.15, crown: 0.012, sag: 0.012, fine: d ? 0.8 : 0.36, seed: 6, welt: d ? 0.0035 : 0, amp: 0.002 }).map((s) => s.at({ y: 0.7 })), HUE.cognac);
  const back = (u, v) => {
    const a = lerp(-1.25, 1.25, u);
    return [Math.sin(a) * 0.205, lerp(0.8, 0.965, v) - 0.05 * Math.abs(a) * v * 0.6, -Math.cos(a) * 0.19 - 0.02 * v + 0.01 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 4))];
  };
  o.add('leather', shell(d ? 18 : 8, d ? 5 : 2, (u, v) => back(1 - u, v), 0.032, { crease: 80 }), HUE.cognac);
  for (const s of [-1, 1]) o.add('metal', tube(curve([[s * 0.1, 0.69, -0.08], [s * 0.105, 0.71, -0.19], [s * 0.106, 0.76, -0.215], [s * 0.106, 0.86, -0.213]], d ? 4 : 1), 0.0065, 6), HUE.brass);
  return o.finish(d, lib, { reach: 0.3, cell: 0.05, dark: 0.55 });
}

function chairDesk(d, lib) {
  const o = new Item('chair-desk');
  // a walnut captain's chair with a leather seat: its middle at the origin, facing +z
  for (const [x, z, h] of [[-0.18, 0.18, 0.44], [0.18, 0.18, 0.44], [-0.17, -0.18, 0.44], [0.17, -0.18, 0.44]]) o.add('walnut', turned([[0, 0.012], [0.1, 0.017], [0.3, 0.02], [0.55, 0.024], [0.62, 0.018], [0.66, 0.024], [1, 0.019]], h, d ? 12 : 6).at({ rx: -z * 0.35, rz: x * 0.35 }).at({ x: x * 1.12, z: z * 1.12, y: 0 }));
  o.add('walnut', [rod([-0.17, 0.2, 0.17], [-0.165, 0.2, -0.17], 0.01, 8), rod([0.17, 0.2, 0.17], [0.165, 0.2, -0.17], 0.01, 8), rod([-0.168, 0.2, 0], [0.168, 0.2, 0], 0.01, 8)]);
  o.add('walnut', loft(rectPlan(0.47, 0.44, 0.09, d ? 5 : 2, 2), [[0.02, 0.43], [0, 0.445], [0, 0.46], [0.01, 0.468]], { rings: 1, bottom: true }));
  o.add('leather', cushion(0.41, 0.38, 0.032, { r: 0.014, corner: 0.09, crown: 0.022, sag: 0.008, fine: d ? 0.7 : 0.34, seed: 3, amp: 0.0015, welt: d ? 0.0028 : 0 }).map((s) => s.at({ y: 0.462 })), linear('#4a2414'));
  const arm = (a) => [Math.sin(a) * 0.245, 0.7 - 0.012 * Math.cos(a), -Math.cos(a) * 0.225 + 0.02];
  const rail = steps(d ? 25 : 11, (t) => arm(lerp(-2.15, 2.15, t)));
  o.add('walnut', sweep(rail, (t) => roundRect(lerp(0.05, 0.034, Math.sin(t * Math.PI)), 0.026, 0.01, d ? 2 : 1), { fixed: true, crease: 45 }));
  const n = d ? 9 : 7;
  for (let i = 0; i < n; i++) {
    const a = lerp(-1.75, 1.75, i / (n - 1));
    const p = arm(a);
    o.add('walnut', tube([[p[0] * 0.86, 0.465, (p[2] - 0.02) * 0.86], [p[0] * 0.95, 0.58, (p[2] - 0.02) * 0.95 + 0.01], [p[0], 0.69, p[2]]], (t) => 0.0065 + 0.0035 * Math.sin(t * Math.PI), d ? 8 : 5, { caps: false }));
  }
  o.add('walnut', shell(d ? 12 : 6, d ? 4 : 2, (u, v) => { const a = lerp(0.85, -0.85, u); return [Math.sin(a) * 0.243, lerp(0.7, 0.86 - 0.05 * a * a, v), -Math.cos(a) * 0.223 + 0.02 - 0.03 * v]; }, 0.016, { crease: 50 }));
  return o.finish(d, lib, { reach: 0.3, cell: 0.05, dark: 0.55 });
}

function chairExec(d, lib) {
  const o = new Item('chair-exec');
  const c = linear('#5a2d18');
  // five polished arms on casters
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    const dir = [Math.sin(a), Math.cos(a)];
    o.add('metal', sweep([[0, 0.13, 0], [dir[0] * 0.15, 0.115, dir[1] * 0.15], [dir[0] * 0.29, 0.075, dir[1] * 0.29]], (t) => roundRect(lerp(0.05, 0.026, t), lerp(0.034, 0.018, t), 0.006, d ? 2 : 1), { crease: 40 }), HUE.chrome);
    o.add('matte', [0.012, -0.012].map((e) => lathe([[0, -0.009], [0.028, -0.009], [0.028, 0.009], [0, 0.009]], d ? 14 : 8, { crease: 30 }).at({ rz: Math.PI / 2 }).at({ x: e, y: 0.028 }).at({ x: dir[0] * 0.29, z: dir[1] * 0.29, ry: a + 0.6 })), HUE.char);
    o.add('metal', rod([dir[0] * 0.29, 0.03, dir[1] * 0.29], [dir[0] * 0.29, 0.08, dir[1] * 0.29], 0.006, 6), HUE.chrome);
  }
  o.add('metal', lathe([[0.03, 0.1], [0.03, 0.25], [0.017, 0.255], [0.017, 0.4]], d ? 14 : 7), HUE.chrome);
  o.add('satin', slab(-0.11, 0.11, 0.39, 0.42, -0.12, 0.12, 0.008), HUE.iron);
  o.add('leather', cushion(0.52, 0.5, 0.1, { r: 0.045, corner: 0.09, crown: 0.02, sag: 0.018, fine: d ? 0.9 : 0.36, seed: 3, amp: 0.003, welt: d ? 0.0035 : 0 }).map((s) => s.at({ y: 0.415, z: 0.02 })), c);
  // the tall back: rolls of leather sewn across it, wings turned in a little, a head roll
  const n = 7;
  o.add('leather', shell(d ? 14 : 6, d ? n * 6 : n * 2, (u, v) => {
    const a = u * 2 - 1;
    const w = lerp(0.235, 0.27, Math.sin(Math.min(1, v * 1.4) * Math.PI * 0.5)) * (1 - 0.12 * smooth(0.8, 1, v));
    const roll = 0.016 * Math.abs(Math.sin(v * n * Math.PI)) ** 0.55 * (1 - a ** 6);
    return [a * w, lerp(0.5, 1.2, v), -0.2 - 0.12 * v + 0.045 * Math.sin(v * Math.PI) * -0.4 + 0.045 * a * a + roll];
  }, (u, v) => 0.055 - 0.015 * v, { crease: 75 }), c);
  o.add('satin', sweep(curve([[0, 0.4, -0.1], [0, 0.41, -0.26], [0, 0.5, -0.31], [0, 0.75, -0.335]], d ? 4 : 1), () => roundRect(0.07, 0.014, 0.004, 1), { fixed: true, up: [0, 0, 1], crease: 40 }), HUE.iron);
  for (const s of [-1, 1]) {
    o.add('metal', sweep(curve([[s * 0.2, 0.41, 0.0], [s * 0.3, 0.42, 0.01], [s * 0.315, 0.5, 0.02], [s * 0.315, 0.63, 0.03]], d ? 4 : 1), () => roundRect(0.04, 0.012, 0.003, 1), { up: [0, 0, 1], fixed: true, crease: 40 }), HUE.chrome);
    o.add('leather', cushion(0.07, 0.3, 0.036, { r: 0.016, corner: 0.03, crown: 0.006, sag: 0, fine: d ? 0.6 : 0.3, seed: 9, amp: 0.001 }).map((q) => q.at({ x: s * 0.315, y: 0.63, z: 0 })), c);
  }
  return o.finish(d, lib, { reach: 0.3, cell: 0.05, dark: 0.6 });
}

// --- beds ----------------------------------------------------------------------------------------------------

/**
 * A duvet over a mattress `w` across from z0 (its turned-down head) to z1 (the foot): lying in low
 * folds on top at `y`, falling over three sides to `hem`. `f` puts any (x, z) out over the bed.
 */
function duvet(o, mat, tint, { w, z0, z1, y, hem, d, seed = 1, puff = 0.03, foot = true, over = 0.02, side = null }) {
  const drop = y - hem;
  const across = w + 2 * drop;
  const long = z1 - z0 + (foot ? drop : 0);
  const r = 0.055;
  // a run of cloth `s` past the edge of the mattress: round the edge, then down
  const fall = (s) => {
    if (s <= 0) return [0, 0];
    const q = (r * Math.PI) / 2;
    if (s < q) return [r * Math.sin(s / r), -r * (1 - Math.cos(s / r))];
    return [r, -r - (s - q)];
  };
  const f = (u, v) => {
    const sx = (u - 0.5) * across;
    const sz = v * long;
    const ax = Math.abs(sx) - (w / 2 - r + over);
    const az = foot ? sz - (z1 - z0 - r + over) : -1;
    const [ox, dx] = fall(ax);
    const [oz, dz] = fall(az);
    const flat = ax <= 0 && az <= 0;
    const hang = Math.max(0, -Math.min(dx, dz) / drop);
    // creases thrown across the top, deeper folds down the sides
    const lump = puff * (0.5 + 0.5 * noise(sx * 2.6 + seed, sz * 2.6)) + puff * 0.55 * noise(sx * 6 + seed * 3, sz * 4.5 + sx * 2);
    const ridge = puff * 0.55 * (1 - Math.abs(noise(sx * 3.1 + sz * 2.2 + seed * 2, sz * 1.5 - sx))) ** 5;
    let x = Math.sign(sx) * (Math.min(Math.abs(sx), w / 2 - r + over) + ox);
    let z = z0 + Math.min(sz, z1 - z0 - r + over) + oz;
    let py = y + Math.min(dx, dz) + (flat || hang < 0.3 ? (lump + ridge) * (1 - hang * 3) : 0);
    if (hang > 0) {
      const along = dx < dz ? sz : sx;
      const wave = (Math.sin(along * 13 + seed + noise(along * 3 + seed, 2) * 3) * 0.5 + 0.5) * 0.045 * hang;
      if (dx <= dz) x += Math.sign(sx) * wave;
      else z += wave;
      // at the corner the two falls meet in one fold
      if (dx < 0 && dz < 0) {
        const k = Math.min(1, Math.min(-dx, -dz) / drop);
        x += Math.sign(sx) * 0.02 * k;
        z += 0.02 * k;
      }
    }
    return [x, Math.max(hem - 0.02, py), z];
  };
  const nu = d ? 54 : 18;
  const nv = d ? 52 : 16;
  const top = grid(nu, nv, (u, v) => f(u, 1 - v), { uv: (u, v) => [u * across, (1 - v) * long] });
  top.crease = 80;
  o.add(mat, top, tint);
  // the hem all round, so the cloth has an edge
  const rim = [];
  for (let i = 0; i <= nv; i++) rim.push(f(0, i / nv));
  for (let i = 1; i <= nu; i++) rim.push(f(i / nu, 1));
  for (let i = nv - 1; i >= 0; i--) rim.push(f(1, i / nv));
  o.add(mat, tube(rim, 0.009, d ? 5 : 3, { caps: false }), dim(tint, 0.94));
  return f;
}

/** The head's turned-down edge: a roll of the sheet folded back over the duvet. */
function turndown(o, mat, tint, { w, z, y, depth, hem, d, seed = 3 }) {
  const drop = y - hem;
  const across = w + 2 * drop;
  const r = 0.06;
  const f = (u, v) => {
    const s = (u - 0.5) * across;
    const a = Math.abs(s) - (w / 2 - r + 0.03);
    const q = (r * Math.PI) / 2;
    let x = Math.min(Math.abs(s), w / 2 - r + 0.03);
    let py = 0;
    if (a > 0) [x, py] = a < q ? [x + r * Math.sin(a / r), -r * (1 - Math.cos(a / r))] : [x + r, -r - (a - q)];
    const t = v * 2 - 1;
    const fat = 0.02 * Math.sqrt(Math.max(0, 1 - t ** 4));
    const hang = Math.max(0, -py / drop);
    return [Math.sign(s) * (x + fat * hang + 0.012 * hang * Math.sin(v * 9)), y + py + fat * (1 - hang) + 0.008 * noise(s * 4 + seed, v * 3), z + v * depth + 0.012 * noise(s * 2.3, seed)];
  };
  const s = grid(d ? 48 : 16, d ? 7 : 3, (u, v) => f(u, 1 - v), { uv: (u, v) => [u * across, v * depth] });
  s.crease = 80;
  o.add(mat, s, tint);
}

/** Two pillows and a smaller pair leaning on the headboard at z, across `w`. */
function pillows(o, { w, y, z, d, tint = HUE.white, accent = null, mat = 'linen', rows = 2, h = 0.44, lean = 0.62 }) {
  const pw = Math.min(0.74, w / 2 - 0.04);
  for (let r = 0; r < rows; r++) {
    for (const s of [-1, 1]) {
      o.add(mat, pillow(pw, h, 0.2, { seed: 10 + r * 3 + s, n: d ? 14 : 6, amp: 0.009, pinch: 0.045 }).map((p) => p.at({ y: h / 2 - 0.02 }).at({ rx: -lean - r * 0.18, rz: s * 0.02 }).at({ x: s * (w / 4) + (r ? s * 0.015 : 0), y, z: z + 0.07 + r * 0.17 })), r ? tint : dim(tint, 0.97));
    }
  }
  if (accent) for (const [x, c, sz] of accent) o.add(c[1] ?? mat, pillow(sz, sz * 0.72, 0.15, { seed: 30 + x * 7, n: d ? 12 : 6 }).map((p) => p.at({ y: sz * 0.36 - 0.02 }).at({ rx: -0.95 }).at({ x, y: y + 0.015, z: z + 0.44 })), c[0]);
}

/** A lamp for a bedside: a turned base, a linen shade lit from inside. */
function lampSmall(d, lib) {
  const o = new Item('lamp-small');
  o.add('paint', lathe([[0.055, 0], [0.06, 0.008], [0.058, 0.02], [0.03, 0.03], [0.045, 0.07], [0.062, 0.12], [0.05, 0.17], [0.02, 0.2], [0.014, 0.215]], d ? 24 : 12), HUE.ivory);
  o.add('metal', lathe([[0.016, 0.212], [0.016, 0.23], [0.007, 0.234], [0.007, 0.27]], d ? 10 : 6), HUE.brass);
  shadeOn(o, { y0: 0.25, y1: 0.43, r0: 0.125, r1: 0.09, d });
  return o.finish(d, lib, { reach: 0.2, ground: false });
}

/** A cloth shade between y0 and y1, brightest round its bulb: the weave lit through. */
export function shadeOn(o, { y0, y1, r0, r1, d, x = 0, z = 0, tint = linear('#ffe2b4'), glow = 0.3 }) {
  const seg = d ? 32 : 14;
  const rows = d ? 6 : 3;
  const side = (k) => {
    const s = grid(seg, rows, (u, v) => {
      const a = u * TAU * k;
      const r = lerp(r0, r1, v) + (k < 0 ? -0.0025 : 0);
      return [Math.sin(a) * r, lerp(y0, y1, v), Math.cos(a) * r];
    });
    s.crease = 80;
    return s.at({ x, z });
  };
  // the light falls off from the bulb's height toward either rim
  for (const [k, g] of [[1, 1], [-1, 1.35]]) {
    const s = side(k);
    const mat = 'shade';
    o.add(mat, s, tint, 0);
    const part = o.parts.get(mat);
    for (let i = 0; i < s.count; i++) {
      const v = (s.p[i * 3 + 1] - y0) / (y1 - y0);
      part.a[part.a.length - s.count + i] = clamp(glow * g * (0.55 + 0.6 * Math.exp(-(((v - 0.45) / 0.38) ** 2))));
    }
  }
  for (const [y, r] of [[y0, r0], [y1, r1]]) o.add('linen', ring(r, 0.003, seg, 4).at({ x, y, z }), HUE.cream, 0.12);
}

/** A bedside table, 0.5 wide, its middle at the origin: a drawer over an open shelf, a lamp and what's by it. */
function nightstand(d, lib, { name, wood, handle }) {
  const o = new Item(name);
  const [w, dp] = [0.5, 0.45];
  o.add(wood, [slab(-w / 2, w / 2, 0.522, 0.55, -dp / 2, dp / 2, 0.005), slab(-w / 2 + 0.012, -w / 2 + 0.032, 0.14, 0.522, -dp / 2 + 0.01, dp / 2 - 0.012), slab(w / 2 - 0.032, w / 2 - 0.012, 0.14, 0.522, -dp / 2 + 0.01, dp / 2 - 0.012), slab(-w / 2 + 0.03, w / 2 - 0.03, 0.14, 0.16, -dp / 2 + 0.01, dp / 2 - 0.014), slab(-w / 2 + 0.03, w / 2 - 0.03, 0.34, 0.355, -dp / 2 + 0.01, dp / 2 - 0.03), slab(-w / 2 + 0.03, w / 2 - 0.03, 0.15, 0.525, -dp / 2 + 0.008, -dp / 2 + 0.018)]);
  o.add(wood, front(-w / 2 + 0.035, w / 2 - 0.035, 0.36, 0.517, {}).map((s) => s.at({ z: dp / 2 - 0.03 })));
  for (const s of [-1, 1]) for (const t of [-1, 1]) o.add(wood, leg(s * (w / 2 - 0.05), t * (dp / 2 - 0.05), 0.14, { top: 0.036, foot: 0.022, dx: s * 0.015, dz: t * 0.01, round: true, seg: d ? 10 : 6 }));
  o.add('metal', handle(d).map((s) => s.at({ y: 0.44, z: dp / 2 - 0.01 })), HUE.brass);
  o.place('lamp-small', { x: 0, y: 0.55, z: -0.05 });
  o.place('book-stack', { x: 0.02, y: 0.16, z: -0.02, ry: 0.1, s: 0.8 });
  return o.finish(d, lib, { reach: 0.3, cell: 0.05 });
}
const knobs = (d) => [lathe([[0.008, 0], [0.006, 0.01], [0.014, 0.018], [0.014, 0.024], [0, 0.028]], d ? 14 : 8).at({ rx: Math.PI / 2 })];
const bar = (d) => [tube([[-0.06, 0, 0.022], [0.06, 0, 0.022]], 0.004, d ? 8 : 5), ...[-0.045, 0.045].map((x) => rod([x, 0, 0], [x, 0, 0.022], 0.0035, 5))];

function mattress(o, w, y0, y1, z0, z1, d, tint = HUE.white) {
  o.add('linen', cushion(w, z1 - z0, y1 - y0, { r: 0.05, corner: 0.08, crown: 0.01, sag: 0, amp: 0.002, fine: d ? 0.8 : 0.36, welt: d ? 0.004 : 0 }).map((s) => s.at({ y: y0, z: (z0 + z1) / 2 })), dim(tint, 0.95));
}

function bedQueen(d, lib) {
  const o = new Item('bed-queen');
  const [W, L] = [1.6, 2.2];
  const c = linear('#c9b99c');
  for (const x of [-0.72, 0.72]) for (const z of [-0.95, 0.98]) o.add('oak', leg(x, z, 0.13, { top: 0.05, foot: 0.036, round: true, seg: d ? 12 : 6 }));
  o.add('linen', block(-W / 2 - 0.05, W / 2 + 0.05, 0.12, 0.32, -L / 2 + 0.02, L / 2, { d, r: 0.03, corner: 0.05 }), c);
  // the headboard: upright channels, a rounded top
  const n = 11;
  const H = 1.18;
  o.add('linen', shell(d ? n * 6 : n * 2, d ? 8 : 4, (u, v) => {
    const k = Math.abs(Math.sin(u * n * Math.PI)) ** 0.45;
    const top = smooth(0.82, 1, v);
    return [(u - 0.5) * (W + 0.1), lerp(0.14, H, v) - (1 - k) * 0.012 * top, -L / 2 + 0.01 + (0.018 + 0.03 * k) * Math.sqrt(1 - top * top * 0.8)];
  }, 0.085, { crease: 72 }), c);
  mattress(o, W, 0.3, 0.54, -L / 2 + 0.07, L / 2 - 0.03, d);
  const z0 = -0.42;
  duvet(o, 'linen', HUE.white, { w: W, z0, z1: L / 2 - 0.05, y: 0.575, hem: 0.2, d, seed: 2, over: 0.1 });
  turndown(o, 'linen', dim(HUE.white, 0.98), { w: W + 0.16, z: z0 - 0.06, y: 0.61, depth: 0.26, hem: 0.36, d });
  pillows(o, { w: W, y: 0.545, z: -L / 2 + 0.17, d, accent: [[0, [linear('#8a6a4a'), 'linen'], 0.52]] });
  throwOver(o, 'waffle', linear('#b9a684'), { w: W + 0.2, z0: 0.46, z1: 0.88, y: 0.625, hem: 0.19, d, seed: 5 });
  for (const s of [-1, 1]) o.place('nightstand-oak', { x: s * (W / 2 + 0.4), z: -0.82 });
  return o.finish(d, lib);
}

/** A throw across the bed's foot, falling down both sides. */
function throwOver(o, mat, tint, { w, z0, z1, y, hem, d, seed = 1 }) {
  const drop = y - hem;
  const across = w + 2 * drop;
  const r = 0.075;
  const f = (u, v) => {
    const s = (u - 0.5) * across;
    const e = w / 2 - r + 0.035;
    const a = Math.abs(s) - e;
    const q = (r * Math.PI) / 2;
    let [x, py] = [Math.min(Math.abs(s), e), 0];
    if (a > 0) [x, py] = a < q ? [e + r * Math.sin(a / r), -r * (1 - Math.cos(a / r))] : [e + r, -r - (a - q)];
    const hang = Math.max(0, -py / drop);
    const bump = 0.02 * (0.5 + 0.5 * noise(s * 2.6 + 2, (v * (z1 - z0) + z0 + 0.42) * 2.6)) + 0.006 * noise(s * 9 + seed, v * 4);
    return [Math.sign(s) * (x + 0.05 * hang + 0.018 * hang * Math.sin(v * 14 + seed)), y + py + bump * (1 - hang), lerp(z0, z1, v) + 0.03 * noise(s * 1.7, seed) + 0.02 * hang * (v - 0.5)];
  };
  o.add(mat, shell(d ? 48 : 16, d ? 10 : 4, (u, v) => f(u, 1 - v), 0.012, { crease: 80 }), tint);
}

function bedCanopy(d, lib) {
  const o = new Item('bed-canopy');
  const [W, L, H] = [2.0, 2.2, 2.3];
  const [px, pz] = [W / 2 + 0.0, L / 2 - 0.03];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    o.add('walnut', turned([[0, 0.034], [0.02, 0.04], [0.045, 0.03], [0.06, 0.036], [0.09, 0.036]], H, d ? 16 : 8).at({ x: sx * px, z: sz * pz }));
    o.add('walnut', slab(-0.042, 0.042, 0.2, 0.52, -0.042, 0.042, 0.006).at({ x: sx * px, z: sz * pz }));
    o.add('walnut', turned([[0.226, 0.036], [0.235, 0.044], [0.25, 0.03], [0.27, 0.04], [0.29, 0.03], [0.36, 0.04], [0.5, 0.034], [0.75, 0.026], [0.86, 0.022], [0.87, 0.032], [0.885, 0.022], [0.9, 0.03], [0.965, 0.03]], H, d ? 18 : 8).at({ x: sx * px, z: sz * pz }));
    o.add('walnut', lathe([[0.03, 0], [0.036, 0.01], [0.018, 0.025], [0.03, 0.05], [0.026, 0.075], [0, 0.092]], d ? 16 : 8).at({ x: sx * px, y: H - 0.045, z: sz * pz }));
  }
  for (const s of [-1, 1]) o.add('walnut', [slab(-px, px, H - 0.1, H - 0.06, s * pz - 0.02, s * pz + 0.02), slab(s * px - 0.02, s * px + 0.02, H - 0.1, H - 0.06, -pz, pz), slab(s * px - 0.022, s * px + 0.022, 0.24, 0.42, -pz, pz, 0.005)]);
  o.add('walnut', slab(-px, px, 0.24, 0.42, pz - 0.022, pz + 0.022, 0.005));
  // the headboard: three fielded panels under a shaped crest
  const crest = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = lerp(px, -px, t);
    crest.push([x, 1.22 + 0.14 * Math.cos((x / px) * Math.PI * 0.5) ** 0.7 + 0.02 * Math.cos((x / px) * Math.PI * 3)]);
  }
  o.add('walnut', cutoutFrom([[-px, 0.25], [px, 0.25], ...crest]).at({ z: -pz - 0.015 }));
  for (let i = 0; i < 3; i++) o.add('walnut', front(-0.93 + i * 0.63, -0.33 + i * 0.63, 0.55, 1.2, { style: 'raised', t: 0.022, rail: 0.06 }).map((s) => s.at({ z: -pz + 0.014 })));
  mattress(o, W - 0.17, 0.34, 0.58, -pz + 0.05, pz - 0.11, d);
  duvet(o, 'linen', HUE.white, { w: W - 0.2, z0: -0.4, z1: pz - 0.13, y: 0.62, hem: 0.44, d, seed: 4, over: 0.05 });
  turndown(o, 'linen', dim(HUE.white, 0.98), { w: W - 0.1, z: -0.47, y: 0.655, depth: 0.28, hem: 0.46, d });
  pillows(o, { w: W - 0.1, y: 0.585, z: -pz + 0.07, d, accent: [[-0.32, [HUE.emerald, 'velvet'], 0.46], [0.32, [HUE.emerald, 'velvet'], 0.46]] });
  throwOver(o, 'velvet', HUE.emerald, { w: W - 0.07, z0: 0.42, z1: 0.86, y: 0.672, hem: 0.45, d, seed: 8 });
  // the canopy: linen swagged over the frame, and drawn back to each post
  const sag = (x, z) => H - 0.055 - 0.07 * Math.sin((x / (2 * px) + 0.5) * Math.PI) * Math.sin(((z + pz) / (2 * pz)) * Math.PI * 3) ** 2;
  o.add('linen', shell(d ? 14 : 6, d ? 30 : 12, (u, v) => { const [x, z] = [lerp(-px - 0.03, px + 0.03, u), lerp(pz + 0.03, -pz - 0.03, v)]; return [x, sag(x, z) + 0.004 * noise(x * 7, z * 7), z]; }, 0.005, { crease: 80 }), HUE.linen);
  for (const s of [-1, 1]) {
    o.add('linen', shell(d ? 40 : 14, 2, (u, v) => { const x = lerp(-px, px, u); return [x, H - 0.05 - (1 - v) * (0.13 + 0.03 * Math.abs(Math.sin(u * 7 * Math.PI))), s * (pz + 0.032) + s * 0.006 * Math.sin(u * 90)]; }, 0.004, { crease: 80 }), HUE.linen);
    for (const sz of [-1, 1]) {
      // a curtain gathered in by a cord at waist height
      const tie = (y) => 1 - 0.62 * Math.exp(-(((y - 1.02) / 0.3) ** 2)) - 0.2 * smooth(0.9, 0.2, y);
      const C = curtain(0.36, 0.03, H - 0.1, { folds: d ? 6 : 4, depth: 0.028, seg: d ? 7 : 4, rows: d ? 16 : 6, seed: s * 3 + sz });
      const fit = C.map(([x, y, z]) => [x * tie(y), y, z * (0.6 + 0.4 * tie(y))]);
      fit.crease = 80;
      o.add('shade', fit.at({ ry: (s * Math.PI) / 2 }).at({ x: s * (px + 0.045), z: sz * (pz - 0.17) }), HUE.linen);
      o.add('metal', ring(0.075, 0.006, d ? 18 : 8, 5).at({ rx: 0.35 }).map(([x, y, z]) => [x * 0.62, y, z]).at({ x: s * (px + 0.045), y: 1.02, z: sz * (pz - 0.17) }), HUE.brass);
    }
  }
  for (const s of [-1, 1]) o.place('nightstand-walnut', { x: s * (W / 2 + 0.4), z: -0.82 });
  return o.finish(d, lib);
}
const cutoutFrom = (pts) => {
  const s = shell(24, 4, (u, v) => {
    const x = lerp(pts[0][0], pts[1][0], u);
    const crest = pts.slice(2);
    const i = Math.min(crest.length - 1, Math.round((1 - u) * (crest.length - 1)));
    return [x, lerp(pts[0][1], crest[i][1], v), 0.03];
  }, 0.03, { crease: 35 });
  return Soup.join(...s);
};

function bedRound(d, lib) {
  const o = new Item('bed-round');
  const [R, cz] = [1.45, 0.3];
  const c = HUE.crimson;
  const seg = d ? 84 : 36;
  // the drum: buttoned crimson between two gold rails, on a black plinth
  o.add('paint', loft(roundPlan(R - 0.12, seg / 2), [[0, 0], [0, 0.07]], { rings: 1 }).at({ z: cz }), HUE.ink);
  o.add('metal', [lathe([[R - 0.04, 0.06], [R - 0.005, 0.063], [R, 0.075], [R, 0.1], [R - 0.012, 0.108]], seg), lathe([[R - 0.02, 0.352], [R + 0.004, 0.358], [R + 0.006, 0.378], [R - 0.012, 0.388], [R - 0.05, 0.388]], seg)].map((s) => s.at({ z: cz })), HUE.gold);
  const N = 30;
  const [a, b] = [(TAU * R) / N, 0.085];
  const pad = buttoned(a, b, 0.045, {});
  o.add('velvet', grid(d ? N * 8 : N * 2, d ? 12 : 3, (u, v) => {
    const t = u * TAU;
    const y = lerp(0.105, 0.355, v);
    const r = R - 0.045 + pad(t * R, y - 0.23) * Math.sin(v * Math.PI) ** 0.3;
    return [Math.sin(t) * r, y, Math.cos(t) * r + cz];
  }), c);
  if (d) {
    const spots = [];
    for (let i = 0; i < N; i++) for (const j of [-1, 0, 1]) { const t = ((i + (j ? 0.5 : 0)) * a) / R; spots.push(lathe([[0.012, 0], [0.009, 0.005], [0, 0.007]], 8).at({ rx: Math.PI / 2 }).at({ ry: t, x: Math.sin(t) * (R - 0.044), y: 0.23 + j * b, z: Math.cos(t) * (R - 0.044) + cz })); }
    o.add('metal', spots, HUE.gold);
  }
  // the mattress in ivory silk, a crimson coverlet over the foot half, its edge turned back. Both are
  // the one surface: at (r, t) from the bed's middle, `up` off the mattress, falling over its rim.
  const RIM = 0.09;
  const skin = (r, t, up, seed) => {
    const top = R - 0.07 - RIM;
    const [x, z] = [Math.sin(t) * r, Math.cos(t) * r];
    const flat = Math.min(1, Math.max(0, (R - 0.02 - r) / 0.3));
    const fold = 0.014 * noise(x * 2.6 + 4, z * 2.6) + 0.014 * (1 - Math.abs(noise(x * 1.9 + z * 1.6 + 7, z * 2.4))) ** 5 + (seed ? 0.006 * noise(x * 7 + seed, z * 6) : 0);
    const q = (RIM * Math.PI) / 2;
    const past = r - top;
    let [rr, y] = [Math.min(r, top), 0];
    if (past > 0) [rr, y] = past < q ? [top + RIM * Math.sin(past / RIM), -RIM * (1 - Math.cos(past / RIM))] : [top + RIM, -RIM - (past - q)];
    const hang = Math.min(1, Math.max(0, -y / 0.16));
    rr += up * hang + (seed ? 0.013 : 0.004) * hang * (1 + Math.sin(t * 31 + Math.sin(t * 7) * 2));
    return [Math.sin(t) * rr, 0.585 + y + fold * flat + up * (1 - hang), Math.cos(t) * rr + cz];
  };
  // (Low's few rings lie where the rim turns, the same for both, or the sheet shows through the coverlet)
  const rings = [0, 0.4, 0.8, 1.1, 1.29, 1.325, 1.36, 1.395, 1.431];
  const drape = (tint, up, seed, t0, t1, r1) => {
    const f = (u, v) => skin(Math.max(0.001, d ? v * r1 : (rings[Math.round(v * 9)] ?? r1)), lerp(t0, t1, u), up, seed);
    const s = grid(d ? 92 : 30, d ? 24 : 9, (u, v) => f(u, 1 - v), { uv: (u, v) => [u * 8, v * r1] });
    s.crease = 85;
    o.add('silk', s, tint);
    return f;
  };
  drape(HUE.ivory, 0, 0, 0, TAU, 1.52);
  const cov = drape(HUE.crimson, 0.022, 6, -Math.PI / 2 + 0.03, Math.PI / 2 - 0.03, 1.57);
  o.add('silk', tube(steps(d ? 80 : 26, (k) => cov(k, 1)), 0.008, d ? 5 : 3), dim(HUE.crimson, 0.9));
  const band = (u, v) => {
    const s = (0.5 - u) * 2;
    const r = Math.abs(s) * 1.5;
    const [x, y] = skin(r, s < 0 ? -Math.PI / 2 : Math.PI / 2, 0.036, 6);
    const near = Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 4));
    return [x, y + 0.02 * near, cz + 0.06 - 0.3 * v + 0.018 * Math.sin(s * 5)];
  };
  const turned = grid(d ? 64 : 22, d ? 7 : 3, (u, v) => band(1 - u, v), { uv: (u, v) => [u * 3, v * 0.3] });
  turned.crease = 80;
  o.add('silk', turned, dim(HUE.ivory, 0.97));
  // the headboard: a tall buttoned fan curved round the head, edged in gold
  const HB = (u, v) => {
    const t = lerp(-0.86, 0.86, u);
    const top = 1.3 - 0.34 * Math.abs(t / 0.86) ** 2.4;
    return { t, y: lerp(0.3, top, v) };
  };
  const [ba, bb] = [0.2, 0.13];
  const pad2 = buttoned(ba, bb, 0.055, {});
  const on = (t, y, r) => [Math.sin(t) * r, y, cz - Math.cos(t) * r * 0.96];
  const fan = grid(d ? 84 : 24, d ? 36 : 10, (u, v) => {
    const { t, y } = HB(u, v);
    const e = Math.min(1, Math.min(u, 1 - u) * 16, (1 - v) * 10) ** 0.5;
    return on(t, y, R + 0.02 - pad2(t * R, y - 0.7) * e);
  });
  fan.crease = 75;
  o.add('velvet', fan, c);
  o.add('velvet', grid(d ? 30 : 12, 1, (u, v) => { const { t, y } = HB(1 - u, v); return on(t, y, R + 0.045); }), dim(c, 0.6));
  if (d) for (const [x, y] of buttonsOn(ba, bb, 1.62 * R, 1.1)) {
    const t = x / R;
    if (y + 0.7 > 1.22 - 0.34 * Math.abs(t / 0.86) ** 2.4 || y + 0.7 < 0.55) continue;
    o.add('metal', lathe([[0.013, 0], [0.01, 0.006], [0, 0.008]], 8).at({ rx: Math.PI / 2 }).at({ ry: -t }).at({ x: on(t, 0, R + 0.018)[0], y: y + 0.7, z: on(t, 0, R + 0.018)[2] }), HUE.gold);
  }
  const edge = steps(d ? 60 : 22, (k) => { const { t, y } = HB(k, 1); return on(t, y + 0.006, R + 0.03); });
  o.add('metal', tube([[edge[0][0], 0.1, edge[0][2]], ...edge, [edge[edge.length - 1][0], 0.1, edge[edge.length - 1][2]]], 0.021, d ? 9 : 5), HUE.gold);
  // pillows fanned along it
  for (const [t, col, s, back] of [[-0.42, HUE.ivory, 0.66, 0], [0.42, HUE.ivory, 0.66, 0], [-0.24, HUE.crimson, 0.5, 0.2], [0.26, HUE.crimson, 0.5, 0.2], [0, linear('#c9983e'), 0.4, 0.38]]) {
    const r = R - 0.42 - back;
    o.add('silk', pillow(s, s * 0.66, 0.19, { seed: 40 + t * 10, n: d ? 13 : 6, amp: 0.008 }).map((p) => p.at({ y: s * 0.31 }).at({ rx: -0.72 - back }).at({ x: Math.sin(t) * r, y: 0.6, z: cz - Math.cos(t) * r, ry: -t })), col);
  }
  return o.finish(d, lib);
}

function bedPlatform(d, lib) {
  const o = new Item('bed-platform');
  const c = HUE.grey;
  // a wide oak deck floating on a set-back foot
  o.add('oak', loft(rectPlan(2.4, 2.36, 0.03, 3, 3), [[0.01, 0.14], [0, 0.148], [0, 0.232], [0.006, 0.24]], { rings: 1, bottom: true }));
  o.add('paint', slab(-1.02, 1.02, 0, 0.14, -1.0, 1.0), HUE.ink);
  if (d) o.add('matte', slab(-1.16, 1.16, 0.236, 0.2415, 0.62, 0.624), linear('#6a4a2c'));
  mattress(o, 1.8, 0.24, 0.47, -1.06, 1.0, d);
  duvet(o, 'linen', dim(HUE.grey, 1.15), { w: 1.8, z0: -0.4, z1: 1.0, y: 0.505, hem: 0.27, d, seed: 7, puff: 0.034, over: 0.05 });
  turndown(o, 'linen', HUE.white, { w: 1.88, z: -0.48, y: 0.54, depth: 0.28, hem: 0.3, d });
  // the padded headboard: two rows of soft panels
  o.add('oak', slab(-1.2, 1.2, 0.24, 1.13, -1.2, -1.165, 0.004));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) o.add('linen', cushion(0.592, 0.4, 0.05, { r: 0.02, corner: 0.02, crown: 0.02, sag: 0, amp: 0.002, fine: d ? 0.7 : 0.34, seed: i * 2 + j, bulge: 0.001 }).map((s) => s.at({ rx: Math.PI / 2 }).at({ x: -0.9 + i * 0.6, y: 0.53 + j * 0.405, z: -1.167 })), dim(c, 0.62));
  pillows(o, { w: 1.8, y: 0.475, z: -1.1, d, tint: HUE.white, accent: [[0.1, [linear('#b4693c'), 'linen'], 0.5]] });
  throwOver(o, 'waffle', linear('#6a5a4a'), { w: 1.92, z0: 0.42, z1: 0.8, y: 0.56, hem: 0.27, d, seed: 9 });
  for (const s of [-1, 1]) {
    o.add('oak', [slab(s * 1.4 - 0.25, s * 1.4 + 0.25, 0.4, 0.425, -1.2, -0.8), slab(s * 1.4 - 0.25, s * 1.4 + 0.25, 0.42, 0.46, -1.2, -1.18), slab(s * 1.4 - 0.25, s * 1.4 + 0.25, 0.32, 0.4, -1.2, -1.18)]);
    o.place('lamp-small', { x: s * 1.42, y: 0.425, z: -1.02 });
    if (s > 0) o.place('book-stack', { x: 1.27, y: 0.425, z: -0.92, ry: 0.4, s: 0.7 });
  }
  return o.finish(d, lib);
}

export const SEATING = {
  'chair-oak': chairOak,
  'chair-velvet': chairVelvet,
  'chair-chrome': chairChrome,
  stool,
  'chair-desk': chairDesk,
  'chair-exec': chairExec,
  'lamp-small': lampSmall,
  'nightstand-oak': (d, lib) => nightstand(d, lib, { name: 'nightstand-oak', wood: 'oak', handle: bar }),
  'nightstand-walnut': (d, lib) => nightstand(d, lib, { name: 'nightstand-walnut', wood: 'walnut', handle: knobs }),
  'sofa-linen': sofaLinen,
  'sofa-velvet': sofaVelvet,
  'sofa-leather': sofaLeather,
  'sofa-chesterfield': chesterfield,
  'bed-queen': bedQueen,
  'bed-canopy': bedCanopy,
  'bed-round': bedRound,
  'bed-platform': bedPlatform,
};
