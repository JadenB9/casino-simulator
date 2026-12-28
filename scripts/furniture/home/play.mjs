// What a room is played in: the grand piano, the pool table, the air hockey table, the arcade
// cabinet, the pinball machine and the jukebox. Every name and picture on them is made up (prints.mjs).

import { HUE, Item, Soup, TAU, ball, box, card, curve, cushion, cutout, dim, disc, front, grid, knob, lathe, lerp, linear, loft, mixed, noise, plate, rectPlan, ring, rng, rod, roundRect, slab, smooth, steps, sweep, tube, turned, vec } from './kit.mjs';
import { print } from './prints.mjs';
import { APT } from './plan.mjs';

const H = APT.height;
const Q = Math.PI / 2;
const seg = (d, hi, lo) => (d ? hi : lo);
const { unit, sub } = vec;

/** An outline seen from above ([x, z]) drawn in by `e`. */
function inset(pts, e) {
  let area = 0;
  pts.forEach(([x, z], i) => { const [a, b] = pts[(i + 1) % pts.length]; area += x * b - a * z; });
  const s = area > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const [a, b] = [pts[(i + pts.length - 1) % pts.length], pts[(i + 1) % pts.length]];
    const [u, v] = [unit([p[0] - a[0], p[1] - a[1], 0]), unit([b[0] - p[0], b[1] - p[1], 0])];
    const n = unit([-(u[1] + v[1]) * s, (u[0] + v[0]) * s, 0]);
    const k = Math.min(3, 1 / Math.max(0.35, n[0] * -v[1] * s + n[1] * v[0] * s));
    return [p[0] + n[0] * e * k, p[1] + n[1] * e * k];
  });
}

/** A wall `t` thick standing on an outline from y0 to y1: its outer face, its top, its inner face. */
function wallOn(pts, y0, y1, t, ease = 0.006) {
  const rows = [[pts, y0], [pts, y1 - ease], [inset(pts, ease), y1], [inset(pts, t - ease), y1], [inset(pts, t), y1 - ease], [inset(pts, t), y0]];
  const s = new Soup();
  s.crease = 40;
  let run = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const step = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]);
    let up = 0;
    for (let k = 0; k + 1 < rows.length; k++) {
      const [[p, a], [q, b]] = [rows[k], rows[k + 1]];
      const next = up + Math.hypot(p[i][0] - q[i][0], b - a, p[i][1] - q[i][1]);
      s.quad([p[i][0], a, p[i][1]], [p[j][0], a, p[j][1]], [q[j][0], b, q[j][1]], [q[i][0], b, q[i][1]], [run, up], [run + step, up], [run + step, next], [run, next]);
      up = next;
    }
    run += step;
  }
  return s.outward();
}

// --- the piano ------------------------------------------------------------------------------------------------

/** Nine feet of concert grand, its keys toward +z: lid up, strings showing. */
const piano = (white) => (d, lib) => {
  const o = new Item('piano');
  const C = white ? linear('#f2efe8') : linear('#0b0a0b');
  const m = HUE.brass;
  // the case seen from above: straight down the bass side, round the tail, in at the bent side
  const n = seg(d, 6, 2);
  const back = curve([[-0.77, -1.5, 0], [-0.74, -1.78, 0], [-0.6, -1.94, 0], [-0.4, -1.985, 0], [-0.2, -1.94, 0], [-0.04, -1.76, 0], [0.08, -1.46, 0], [0.22, -1.1, 0], [0.43, -0.76, 0], [0.64, -0.5, 0], [0.75, -0.24, 0], [0.77, 0.05, 0]], n).map(([x, z]) => [x, z]);
  const whole = [[-0.77, 0.62], [-0.77, -0.6], ...back, [0.77, 0.62]];
  const body = [[-0.77, 0.14], [-0.77, -0.6], ...back, [0.77, 0.14]];
  // (the wall round it stops at the fallboard: the arms carry on from there down to the keys)
  const wall = wallOn([[-0.77, 0.34], [-0.77, -0.6], ...back, [0.77, 0.34]], 0.64, 0.985, 0.045);
  const kept = [];
  for (let i = 0; i < wall.p.length; i += 9) if (![2, 5, 8].every((k) => wall.p[i + k] > 0.28)) kept.push(i);
  wall.p = kept.flatMap((i) => wall.p.slice(i, i + 9));
  wall.t = kept.flatMap((i) => wall.t.slice((i / 3) * 2, (i / 3) * 2 + 6));
  o.add('lacquer', wall, C);
  o.add('lacquer', plate(inset(whole, 0.02), 0.615, 0.66, { ease: 0.004 }), C);
  o.add('lacquer', slab(-0.725, 0.725, 0.655, 0.705, 0.585, 0.62, 0.006), C);
  for (const s of [-1, 1]) {
    // the arms' ends, scrolled down to the keys, and the blocks beside the keys
    o.add('lacquer', cutout([[0.62, 0.64], [0.62, 0.8], ...steps(seg(d, 8, 3), (t) => [lerp(0.61, 0.42, t), lerp(0.82, 0.985, smooth(0, 1, t))]), [0.295, 0.985], [0.295, 0.64]], 0.045, { ease: 0.004 }).at({ ry: -Q }).at({ x: s > 0 ? 0.77 : -0.725 }), C);
    o.add('lacquer', slab(s > 0 ? 0.617 : -0.725, s > 0 ? 0.725 : -0.617, 0.66, 0.748, 0.4, 0.585, 0.008), C);
  }
  // fifty-two white keys and thirty-six black
  const kw = 1.23 / 52; // (from A: the whites with a black at their right are A, C, D, F and G)
    o.add('matte', slab(-0.617, 0.617, 0.66, 0.7, 0.4, 0.57, 0), HUE.ink);
  for (let i = 0; i < 52; i++) {
    const x = -0.615 + i * kw;
    o.add('paint', slab(x + 0.0005, x + kw - 0.0005, 0.7, 0.732, 0.42, 0.571, d ? 0.0012 : 0), linear('#f4f0e4'));
    if (i < 51 && [0, 2, 3, 5, 6].includes(i % 7)) o.add('paint', slab(x + kw - 0.0055, x + kw + 0.0055, 0.722, 0.7435, 0.42, 0.517, d ? 0.0022 : 0), HUE.ink);
  }
  o.add('felt', slab(-0.616, 0.616, 0.7325, 0.735, 0.412, 0.42, 0), HUE.crimson);
  // the fallboard standing behind them, a line of brass along it
  o.add('lacquer', slab(-0.725, 0.725, 0.0, 0.135, -0.012, 0.012, 0.006).at({ rx: -0.16 }).at({ y: 0.735, z: 0.4 }), C);
  o.add('metal', slab(-0.14, 0.14, 0.066, 0.0685, 0.0122, 0.0126, 0).at({ rx: -0.16 }).at({ y: 0.735, z: 0.4 }), m);
  o.add('lacquer', slab(-0.725, 0.725, 0.85, 0.983, 0.355, 0.373, 0.003), C);
  // inside: the soundboard, the gilt iron plate with its struts, the strings over their bridges
  const deep = inset(body, 0.047);
  o.add('oak', plate(deep, 0.74, 0.752, { ease: 0.001 }), linear('#e0bd86'));
  const plateGold = dim(HUE.gold, 0.8);
  o.add('satin', plate([[-0.72, 0.12], [-0.72, -0.28], [0.7, -0.12], [0.72, 0.12]], 0.82, 0.836, { ease: 0.003 }), plateGold);
  const rimPlate = wallOn(inset(body, 0.05), 0.79, 0.812, 0.075, 0.004);
  o.add('satin', rimPlate, plateGold);
  const tail = (x) => lerp(-1.86, -0.38, smooth(-0.35, 0.72, x) ** 0.8);
  for (const [xa, xb] of [[-0.69, -0.62], [-0.28, -0.18], [0.12, 0.2], [0.42, 0.46]]) o.add('satin', sweep([[xa, 0.835, 0.05], [xb, 0.86, lerp(0.05, tail(xb), 0.5)], [xb, 0.81, tail(xb) + 0.04]], () => roundRect(0.022, 0.03, 0.006, 1), { fixed: true }), plateGold);
  const wires = seg(d, 66, 18);
  for (let i = 0; i < wires; i++) {
    const t = i / (wires - 1);
    const bass = t < 0.26;
    const x = lerp(-0.66, 0.68, t);
    const far = bass ? [lerp(-0.42, -0.05, t / 0.26), 0.868, lerp(-1.78, -1.6, t / 0.26)] : [lerp(-0.62, 0.66, (t - 0.26) / 0.74), 0.852, Math.min(-0.3, tail(lerp(-0.62, 0.66, (t - 0.26) / 0.74)) + 0.1)];
    o.add('metal', tube([[x, bass ? 0.858 : 0.846, 0.03], far], bass ? 0.0016 : 0.0009, 3, { caps: false }), bass ? HUE.copper : HUE.steel);
    if (d) o.add('satin', lathe([[0.0035, 0], [0.0035, 0.026], [0, 0.027]], 5).at({ x, y: 0.834, z: 0.06 + (i % 3) * 0.018 }), HUE.steel);
    if (d ? i < 58 : i % 2 === 0) o.add('paint', slab(x - 0.007, x + 0.007, 0.864, 0.888, -0.1, -0.045, 0), HUE.ink);
  }
  o.add('oak', tube(curve([[-0.6, 0.838, -1.55], [-0.3, 0.838, -1.45], [0.1, 0.838, -0.95], [0.5, 0.838, -0.5], [0.68, 0.838, -0.27]], seg(d, 5, 2)), 0.014, seg(d, 7, 4)), 0.7);
  // the music desk, two pages open on it
  const tilt = { rx: -0.3 };
  const spot = { y: 0.99, z: 0.2 };
  o.add('lacquer', slab(-0.7, 0.7, 0.982, 0.994, 0.12, 0.4, 0.004), C);
  o.add('lacquer', slab(-0.36, 0.36, 0, 0.23, -0.008, 0.008, 0.005).at(tilt).at(spot), C);
  o.add('lacquer', slab(-0.36, 0.36, 0, 0.012, 0.008, 0.035, 0.003).at(tilt).at(spot), C);
  for (const s of [-1, 1]) {
    const page = grid(seg(d, 5, 2), 1, (u, v) => [s * lerp(s > 0 ? 0 : 0.2, s > 0 ? 0.2 : 0, u), lerp(0.013, 0.27, v), 0.0095 + 0.012 * Math.sin((s > 0 ? u : 1 - u) * Math.PI) ** 0.7]);
    o.add('matte', page.at(tilt).at(spot), HUE.white);
    if (d) for (let r = 0; r < 7; r++) for (let l = 0; l < 3; l++) {
      const y = 0.035 + r * 0.032 + l * 0.0034;
      o.add('matte', grid(4, 1, (u, v) => { const x = lerp(0.02, 0.18, u); return [s > 0 ? x : x - 0.2, y + v * 0.0007, 0.0101 + 0.012 * Math.sin((s > 0 ? x / 0.2 : 1 - x / 0.2) * Math.PI) ** 0.7 + 0.0002]; }).at(tilt).at(spot), linear('#5a5650'));
    }
  }
  // the lid, up on its prop, its front leaf folded back on it
  const open = 0.62;
  const lid = [[-0.79, 0.12], [-0.79, -0.6], ...inset(whole, -0.02).slice(2, -1), [0.79, 0.12]];
  const hinge = (s) => s.at({ x: 0.785 }).at({ rz: open }).at({ x: -0.785, y: 0.992 });
  o.add('lacquer', hinge(plate(lid, 0, 0.022, { ease: 0.005 })), C);
  o.add('lacquer', hinge(slab(-0.785, 0.785, 0.0235, 0.044, -0.2, 0.115, 0.005)), C);
  for (const z of [-1.2, -0.5, 0.0]) o.add('metal', rod([-0.785, 0.992, z - 0.05], [-0.785, 0.992, z + 0.05], 0.008, seg(d, 8, 5)), m);
  const reach = 1.27;
  o.add('lacquer', rod([0.71, 0.96, -0.2], [-0.785 + Math.cos(open) * reach, 0.99 + Math.sin(open) * reach, -0.3], 0.0095, seg(d, 8, 5)), C);
  // three legs on brass casters, and the lyre with its pedals
  for (const [x, z] of [[-0.6, 0.3], [0.6, 0.3], [-0.38, -1.52]]) {
    o.add('lacquer', [sweep([[x, 0.12, z], [x, 0.54, z], [x, 0.56, z], [x, 0.62, z]], (t) => roundRect(t < 0.5 ? lerp(0.062, 0.1, Math.min(1, t * 3)) : 0.12, t < 0.5 ? lerp(0.062, 0.1, Math.min(1, t * 3)) : 0.12, 0.01, seg(d, 2, 1)), { fixed: true, up: [0, 0, 1], crease: 40 })], C);
    o.add('metal', [lathe([[0.03, 0.085], [0.036, 0.09], [0.036, 0.125], [0.03, 0.13]], seg(d, 16, 8)).at({ x, z }), ...[-1, 1].map((s) => lathe([[0.02, -0.011], [0.036, -0.009], [0.036, 0.009], [0.02, 0.011]], seg(d, 18, 9)).at({ rz: Q }).at({ x: x + s * 0.018, y: 0.036, z })), rod([x - 0.02, 0.036, z], [x + 0.02, 0.036, z], 0.012, 8), rod([x, 0.036, z], [x, 0.09, z], 0.01, 8)], m);
  }
  for (const s of [-1, 1]) o.add('lacquer', tube(curve([[s * 0.05, 0.62, 0.22], [s * 0.095, 0.5, 0.22], [s * 0.05, 0.36, 0.22], [s * 0.085, 0.2, 0.22]], seg(d, 5, 2)), 0.014, seg(d, 9, 5)), C);
  o.add('lacquer', slab(-0.14, 0.14, 0.12, 0.2, 0.16, 0.28, 0.008), C);
  for (const x of [-0.065, 0, 0.065]) {
    o.add('metal', loft(rectPlan(0.026, 0.11, 0.012, seg(d, 4, 2), 1), [[0.002, 0.098], [0, 0.1], [0, 0.106], [0.003, 0.11]], { rings: 1, bottom: true }).at({ x, z: 0.33 }), m);
    o.add('metal', rod([x, 0.2, 0.24], [x, 0.62, 0.24], 0.0035, 5), m);
  }
  o.add('metal', [rod([-0.05, 0.16, 0.17], [-0.05, 0.6, -0.12], 0.006, 6), rod([0.05, 0.16, 0.17], [0.05, 0.6, -0.12], 0.006, 6)], m);
  // the bench: buttoned leather over a black frame
  const bz = 1.2;
  o.add('leather', cushion(0.78, 0.38, 0.075, { r: 0.022, corner: 0.02, crown: 0.012, sag: 0.004, fine: d ? 0.9 : 0.36, welt: d ? 0.0035 : 0, seed: 4, amp: 0.001 }).map((s) => s.map(([x, y, z]) => { let k = 0; for (let i = 0; i < 5; i++) for (const zz of [-0.09, 0.09]) k += Math.exp(-(((x - (i - 2) * 0.15) ** 2 + (z - zz) ** 2) / 0.0009)); return [x, y - (y > 0.05 ? 0.016 * k : 0), z]; }).at({ y: 0.442, z: bz })), white ? linear('#efe9dd') : HUE.ink);
  if (d) for (let i = 0; i < 5; i++) for (const zz of [-0.09, 0.09]) o.add('leather', ball(0.0085, 8, 5, 0.5).at({ x: (i - 2) * 0.15, y: 0.5155, z: bz + zz }), white ? linear('#e2dac9') : HUE.char);
  o.add('lacquer', slab(-0.385, 0.385, 0.375, 0.44, bz - 0.185, bz + 0.185, 0.005), C);
  for (const s of [-1, 1]) {
    for (const z of [-0.15, 0.15]) o.add('lacquer', sweep([[s * 0.35, 0, bz + z], [s * 0.35, 0.38, bz + z]], (t) => roundRect(lerp(0.028, 0.045, t), lerp(0.028, 0.045, t), 0.005, 1), { fixed: true, up: [0, 0, 1], crease: 35 }), C);
    o.add('metal', lathe([[0.022, -0.02], [0.027, -0.018], [0.027, 0.018], [0, 0.02]], seg(d, 18, 9)).at({ rz: -s * Q }).at({ x: s * 0.395, y: 0.41, z: bz }), m);
  }
  return o.finish(d, lib, { reach: 0.3 });
};

// --- pool ---------------------------------------------------------------------------------------------------------

/** A pool ball: number `k` (0 the cue ball) of the sheet round both its poles, turned as it came to rest. */
function poolBall(o, d, k, x, y, z, rnd) {
  const r = 0.0286;
  const [u0, v0, u1, v1] = print('balls', k, 16);
  const c = [(u0 + u1) / 2, (v0 + v1) / 2];
  const half = [(u1 - u0) / 2, (v1 - v0) / 2];
  const s = ball(r, seg(d, 20, 9), seg(d, 14, 6));
  const band = ['', '', '', '', '', '', '', '', '', '#e2a818', '#1c3f9e', '#c2181c', '#4a2070', '#de6414', '#0f6a38', '#6a1014'][k];
  s.t = [];
  for (let i = 0; i < s.p.length; i += 3) {
    const p = [s.p[i] / r, s.p[i + 1] / r, s.p[i + 2] / r];
    const a = Math.acos(Math.min(1, Math.abs(p[1]))) / (Math.PI / 4);
    const l = Math.hypot(p[0], p[2]) || 1;
    const q = Math.min(0.96, a);
    s.t.push(c[0] + (p[0] / l) * q * half[0], c[1] + (p[2] / l) * q * half[1] * Math.sign(p[1] || 1));
  }
  if (band) s.paint(([a, b]) => (Math.abs(b) / r < 0.8 && Math.abs(a) / r < 0.62 ? linear(band) : 1));
  const turn = { rx: (rnd() - 0.5) * 1.5, ry: rnd() * TAU, rz: (rnd() - 0.5) * 1.2 };
  o.add('sheet', s.at(turn).at({ x, y: y + r, z }));
}

/** A cue from tip to butt along +x, 1.45 m long. */
function cueStick(o, d, at) {
  const n = seg(d, 10, 5);
  const part = (x0, x1, r0, r1, mat, c) => o.add(mat, tube([[x0, 0, 0], [x1, 0, 0]], (t) => lerp(r0, r1, t), n).at(at), c);
  part(0, 0.004, 0.006, 0.0062, 'matte', linear('#4a78a8'));
  part(0.004, 0.024, 0.0062, 0.0063, 'paint', HUE.ivory);
  part(0.024, 0.74, 0.0063, 0.0108, 'oak', linear('#f6e2ba'));
  part(0.74, 0.755, 0.0112, 0.0112, 'metal', HUE.brass);
  part(0.755, 1.03, 0.011, 0.0128, 'walnut', 0.8);
  part(1.03, 1.3, 0.0129, 0.0145, 'linen', HUE.char);
  part(1.3, 1.44, 0.0145, 0.0152, 'paint', HUE.oxblood);
  part(1.44, 1.45, 0.0152, 0.012, 'matte', HUE.ink);
}

function gamesPool(d, lib) {
  const o = new Item('games-pool');
  const BAIZE = linear('#2a7a52');
  const [X, Z, top] = [1.35, 0.75, 0.84];
  const [bx, bz] = [1.18, 0.58]; // the cushions' noses
  const y = 0.795;
  o.add('felt', slab(-bx - 0.05, bx + 0.05, y - 0.03, y, -bz - 0.05, bz + 0.05, 0), BAIZE);
  // the spot and the head string
  o.add('paint', disc(0.006, 0, 10).at({ x: 0.6, y: y + 0.0006, z: 0 }), HUE.white);
  // six cushions, their ends cut away at the pockets: the longest at the rail, shorter at the nose
  const NOSE = [[0, 0], [0.012, 0.008], [0.016, 0.024], [0.01, 0.034], [-0.05, 0.041], [-0.05, 0]];
  const rail = (a, b, cutA, cutB, off, ry) => {
    const s = new Soup();
    s.crease = 45;
    const [r0, r1] = [NOSE.map(([out, up]) => [a + cutA * (0.05 + out), y + up, off - out]), NOSE.map(([out, up]) => [b - cutB * (0.05 + out), y + up, off - out])];
    NOSE.forEach((_, i) => {
      const j = (i + 1) % NOSE.length;
      s.quad(r0[i], r0[j], r1[j], r1[i], [r0[i][0], i * 0.02], [r0[j][0], i * 0.02 + 0.02], [r1[j][0], i * 0.02 + 0.02], [r1[i][0], i * 0.02]);
    });
    for (let i = 1; i + 1 < NOSE.length; i++) s.tri(r0[0], r0[i + 1], r0[i]).tri(r1[0], r1[i], r1[i + 1]);
    o.add('felt', s.outward().at({ ry }), BAIZE);
  };
  for (const ry of [0, Math.PI]) {
    rail(-bx - 0.02, -0.03, 1, 0.45, bz, ry);
    rail(0.03, bx + 0.02, 0.45, 1, bz, ry);
  }
  for (const ry of [Q, -Q]) rail(-bz - 0.02, bz + 0.02, 1, 1, bx, ry);
  // the walnut rails with their pearl sights, broken at the pockets
  const wood = (x0, x1, z0, z1, k) => o.add('walnut', slab(x0, x1, y - 0.005, top, z0, z1, 0.008).shiftUv(k * 0.7, k * 0.3), 0.92);
  const [rx, rz] = [bx + 0.05, bz + 0.05];
  const e = 0.095;
  for (const s of [-1, 1]) {
    wood(-X + e + 0.03, -0.075, s > 0 ? rz : -Z, s > 0 ? Z : -rz, 1 + s);
    wood(0.075, X - e - 0.03, s > 0 ? rz : -Z, s > 0 ? Z : -rz, 3 + s);
    wood(s > 0 ? rx : -X, s > 0 ? X : -rx, -Z + e + 0.03, Z - e - 0.03, 5 + s);
    const pearl = (x, z, ry) => o.add('paint', disc(0.0085, 0, 4).map(([a, b, c]) => [a, b, c * 1.7]).at({ ry }).at({ x, y: top + 0.0014, z }), HUE.white);
    for (let i = 1; i <= 7; i++) if (i !== 4) pearl(lerp(-bx, bx, i / 8), s * (Z - 0.05), 0);
    for (let i = 1; i <= 3; i++) pearl(s * (X - 0.05), lerp(-bz, bz, i / 4), Q);
  }
  // six leather pockets: a black drop, a rolled lip, a net bag below
  for (const [px, pz, a] of [[-1, -1, 1.25], [1, -1, 0.75], [-1, 1, 1.75], [1, 1, 0.25], [0, -1, 1], [0, 1, 0]]) {
    const cx = px * (X - 0.105);
    const cz = pz * (Z - (px ? 0.105 : 0.082));
    const r = px ? 0.07 : 0.062;
    const face = a * Math.PI;
    o.add('matte', disc(r - 0.006, 0, seg(d, 22, 10)).at({ x: cx, y: y + 0.0012, z: cz }), linear('#020202'));
    const sweepTo = px ? 2.15 : 1.75;
    const lip = steps(seg(d, 15, 7), (t) => { const q = face + lerp(-sweepTo, sweepTo, t); return [cx + Math.sin(q) * (r + 0.012), top - 0.012, cz + Math.cos(q) * (r + 0.012)]; });
    o.add('leather', tube(lip, 0.021, seg(d, 9, 5)), HUE.cognac);
    o.add('leather', lathe([[r * 0.45, 0.6], [r * 0.8, 0.62], [r + 0.012, 0.7], [r + 0.014, y + 0.02]], seg(d, 20, 9), { crease: 80 }).at({ x: cx, z: cz }), dim(HUE.cognac, 0.8));
    if (d) for (let i = 0; i < 5; i++) { const q = face + lerp(-1.3, 1.3, i / 4); o.add('metal', ball(0.006, 7, 4).at({ x: cx + Math.sin(q) * (r + 0.031), y: top - 0.012, z: cz + Math.cos(q) * (r + 0.031) }), HUE.brass); }
  }
  // the cabinet: a moulded apron, fielded panels, six turned legs
  o.add('walnut', loft(rectPlan(2.56, 1.36, 0.03, seg(d, 3, 1), 1), [[0.07, 0.5], [0.07, 0.52], [0.045, 0.545], [0.045, 0.72], [0.02, 0.755], [0.0, 0.79]], { rings: 1, bottom: true, crease: 35 }), 0.85);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) o.add('walnut', front(-1.12 + i * 0.75, -0.38 + i * 0.75, 0.555, 0.71, { style: 'raised', t: 0.012, rail: 0.03 }).map((q) => q.at({ ry: s > 0 ? 0 : Math.PI }).at({ z: s * 0.634 })), 0.95);
    o.add('walnut', front(-0.45, 0.45, 0.555, 0.71, { style: 'raised', t: 0.012, rail: 0.03 }).map((q) => q.at({ ry: s * Q }).at({ x: s * 1.234 })), 0.95);
  }
  for (const x of [-1.02, 0, 1.02]) for (const z of [-0.44, 0.44]) {
    o.add('walnut', turned([[0, 0.05], [0.02, 0.062], [0.06, 0.064], [0.09, 0.045], [0.13, 0.034], [0.2, 0.04], [0.5, 0.076], [0.72, 0.086], [0.82, 0.07], [0.86, 0.052], [0.9, 0.07], [0.94, 0.074], [1, 0.074]], 0.505, seg(d, 22, 10)).at({ x, z }), 0.9);
    o.add('metal', lathe([[0.052, 0], [0.054, 0.004], [0.052, 0.014]], seg(d, 20, 9)).at({ x, z }), HUE.brass);
  }
  // racked at the foot, the cue ball at the head, two cues laid across, the chalk
  const rnd = rng(21);
  const order = [1, 11, 5, 2, 8, 10, 9, 7, 14, 4, 6, 15, 13, 3, 12];
  let q = 0;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) poolBall(o, d, order[q++], 0.6 + row * 0.0496, y, (i - row / 2) * 0.0573, rnd);
  poolBall(o, d, 0, -0.62, y, 0.05, rnd);
  cueStick(o, d, { ry: 0.42, x: -1.12, y: y + 0.0535, z: 0.55, rz: -0.013 });
  cueStick(o, d, { ry: -2.9, x: 0.4, y: top + 0.0152, z: -0.62 });
  for (const [x, z] of [[-0.3, Z - 0.045], [0.98, -Z + 0.04]]) o.add('matte', box(0.022, 0.022, 0.022, 0.002).at({ x, y: top + 0.0112, z, ry: 0.4 }), linear('#2f62a8'));
  // the lamp over it: three green glass shades on a brass bar, hung by chains
  const ly = 2.3;
  o.add('metal', [rod([-0.92, ly, 0], [0.92, ly, 0], 0.014, seg(d, 12, 6)), ...[-1, 1].map((s) => lathe([[0.014, 0], [0.026, 0.008], [0.028, 0.026], [0, 0.044]], seg(d, 14, 7)).at({ rz: -s * Q }).at({ x: s * 0.92, y: ly }))], HUE.brass);
  for (const x of [-0.6, 0.6]) {
    o.add('metal', lathe([[0.045, H - 0.02], [0.045, H - 0.004]], seg(d, 16, 8)).at({ x }), HUE.brass);
    if (d) for (let i = 0; i < Math.floor((H - ly - 0.02) / 0.034); i++) o.add('metal', ring(0.0115, 0.0022, 8, 4).map(([a, b, c]) => [a * 0.62, b, c * 1.6]).at({ rx: Q, ry: i % 2 ? Q : 0 }).at({ x, y: ly + 0.028 + i * 0.034 }), HUE.brass);
    else o.add('metal', rod([x, ly, 0], [x, H - 0.01, 0], 0.004, 4), HUE.brass);
  }
  for (const x of [-0.62, 0, 0.62]) {
    const k = seg(d, 34, 14);
    o.add('metal', [rod([x, ly, 0], [x, ly - 0.05, 0], 0.012, seg(d, 10, 6)), lathe([[0.05, ly - 0.075], [0.046, ly - 0.055], [0.016, ly - 0.042]], k).at({ x })], HUE.brass);
    const shade = [[0.205, ly - 0.2], [0.207, ly - 0.196], [0.2, ly - 0.165], [0.15, ly - 0.105], [0.05, ly - 0.072]];
    o.add('paint', lathe(shade, k, { crease: 60 }).at({ x }), linear('#1c6b46'));
    o.add('matte', lathe(shade.map(([r, yy]) => [r - 0.003, yy - 0.001]), k, { crease: 60 }).flip().at({ x }), HUE.lamp, 0.42);
    o.add('metal', ring(0.206, 0.0035, k, 5).at({ x, y: ly - 0.2 }), HUE.brass);
    o.add('matte', ball(0.034, seg(d, 14, 7), seg(d, 9, 5)).at({ x, y: ly - 0.135 }), HUE.lamp, 0.9);
  }
  return o.finish(d, lib, { reach: 0.3, top: 1 });
}

/** A rack of cues on the wall behind it (z = 0). */
function cueRack(d, lib) {
  const o = new Item('cue-rack');
  o.add('walnut', [...front(-0.36, 0.36, 0.5, 0.72, { style: 'raised', t: 0.022, rail: 0.05 }), slab(-0.36, 0.36, 0.5, 0.53, 0, 0.085, 0.004), slab(-0.36, 0.36, 1.52, 1.6, 0, 0.022, 0.004), slab(-0.36, 0.36, 1.545, 1.572, 0.022, 0.07, 0.004)]);
  for (let i = 0; i < 6; i++) {
    const x = -0.28 + i * 0.112;
    if (i !== 3) cueStick(o, d, { rz: -Q, x, y: 1.98, z: 0.052 });
    o.add('metal', ring(0.017, 0.003, seg(d, 14, 7), 5).at({ x, y: 1.573, z: 0.052 }), HUE.brass);
  }
  const rnd = rng(3);
  for (let i = 0; i < 5; i++) poolBall(o, d, i + 8, -0.2 + i * 0.075, 0.53, 0.048, rnd);
  return o.finish(d, lib, { reach: 0.1, ground: false, floor: false });
}

// --- air hockey -------------------------------------------------------------------------------------------------------

function gamesAir(d, lib) {
  const o = new Item('games-air');
  const [X, Z, top, y] = [0.6, 1.15, 0.86, 0.815];
  const [bx, bz] = [0.5, 1.04];
  const BODY = linear('#10141f');
  o.add('sheet', card(-bx, bx, -bz, bz, y, print('rink')).at({ rx: -Q }), 0.95, 0.1);
  // the rails: white, round at the corners, a line of light let into them all round
  const plan = (w, l, r) => rectPlan(w * 2, l * 2, r, seg(d, 8, 3), 2)(0);
  const outer = plan(X, Z, 0.13);
  const inner = plan(bx, bz, 0.1);
  const strip = (a, ya, b, yb, k) => {
    const s = new Soup();
    s.crease = 40;
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      s.quad([a[i][0], ya, a[i][1]], [b[i][0], yb, b[i][1]], [b[j][0], yb, b[j][1]], [a[j][0], ya, a[j][1]], [0, 0], [0, k], [0.1, k], [0.1, 0]);
    }
    return s;
  };
  const mid = outer.map((p, i) => [lerp(p[0], inner[i][0], 0.42), lerp(p[1], inner[i][1], 0.42)]);
  const mid2 = outer.map((p, i) => [lerp(p[0], inner[i][0], 0.58), lerp(p[1], inner[i][1], 0.58)]);
  const lip = outer.map((p, i) => [lerp(p[0], inner[i][0], 0.08), lerp(p[1], inner[i][1], 0.08)]);
  const lip2 = outer.map((p, i) => [lerp(p[0], inner[i][0], 0.94), lerp(p[1], inner[i][1], 0.94)]);
  const RAIL = linear('#e8ebf2');
  o.add('paint', [strip(outer, top - 0.09, outer, top - 0.01, 0.1), strip(outer, top - 0.01, lip, top, 0.01), strip(lip, top, mid, top, 0.04), strip(mid2, top, lip2, top, 0.04), strip(lip2, top, inner, top - 0.008, 0.01), strip(inner, top - 0.008, inner, y - 0.004, 0.04)], RAIL);
  o.add('matte', strip(mid, top - 0.0015, mid2, top - 0.0015, 0.02), linear('#3aa0ff'), 0.55);
  o.add('matte', strip(outer.map(([a, b]) => [a * 1.002, b * 1.002]), top - 0.108, outer.map(([a, b]) => [a * 1.002, b * 1.002]), top - 0.092, 0.02), linear('#3aa0ff'), 0.5);
  // the goals: a slot in each end, its mouth lit red
  for (const s of [-1, 1]) {
    o.add('matte', slab(-0.17, 0.17, y + 0.001, y + 0.026, s * bz - 0.0025, s * bz + 0.0025, 0), HUE.black);
    o.add('metal', [slab(-0.178, 0.178, y + 0.026, y + 0.031, s * bz - 0.004, s * bz + 0.004, 0.001), ...[-1, 1].map((q) => slab(q * 0.174 - 0.004, q * 0.174 + 0.004, y, y + 0.03, s * bz - 0.004, s * bz + 0.004, 0.001))], HUE.chrome);
    o.add('paint', slab(-0.2, 0.2, 0.56, 0.68, s * (Z - 0.03) - 0.03, s * (Z - 0.03) + 0.03, 0.01), HUE.ink);
    o.add('matte', slab(-0.17, 0.17, 0.6, 0.66, s * Z - 0.0015, s * Z + 0.0015, 0), HUE.black);
  }
  // the box under it, its long sides in stripes, on two broad feet
  o.add('paint', loft(rectPlan(X * 2 - 0.06, Z * 2 - 0.06, 0.12, seg(d, 7, 3), 2), [[0.09, 0.48], [0.0, 0.62], [0, top - 0.09]], { rings: 1, bottom: true, crease: 40 }), BODY);
  for (const s of [-1, 1]) for (const [y0, y1, c] of [[0.64, 0.655, '#e23a4a'], [0.67, 0.685, '#f0f2f6'], [0.7, 0.715, '#3aa0ff']]) o.add('paint', slab(s * (X - 0.03) - 0.0015, s * (X - 0.03) + 0.0015, y0, y1, -Z + 0.16, Z - 0.16, 0), linear(c));
  for (const s of [-1, 1]) {
    o.add('paint', [slab(-0.34, 0.34, 0.05, 0.5, s * 0.72 - 0.06, s * 0.72 + 0.06, 0.012), slab(-0.44, 0.44, 0.02, 0.08, s * 0.72 - 0.09, s * 0.72 + 0.09, 0.012)], BODY);
    for (const x of [-0.38, 0.38]) o.add('metal', lathe([[0.03, 0], [0.032, 0.006], [0.014, 0.022]], seg(d, 16, 8)).at({ x, z: s * 0.72 }), HUE.chrome);
  }
  // two mallets and the puck
  const n = seg(d, 30, 13);
  for (const [x, z, c] of [[0.08, 0.78, '#d42a36'], [-0.12, -0.74, '#2466d0']]) o.add('paint', lathe([[0.046, 0], [0.05, 0.003], [0.05, 0.016], [0.044, 0.024], [0.03, 0.021], [0.017, 0.028], [0.015, 0.05], [0.02, 0.066], [0.018, 0.076], [0, 0.081]], n, { crease: 50 }).at({ x, y: y + 0.0006, z }), linear(c));
  o.add('paint', lathe([[0.032, 0], [0.034, 0.0015], [0.034, 0.005], [0.031, 0.0065], [0, 0.0065]], n).at({ x: 0.14, y: y + 0.0006, z: 0.16 }), linear('#e4362c'));
  // the score on its post at one side
  o.add('paint', slab(X - 0.075, X - 0.02, top, top + 0.1, -0.16, 0.16, 0.008), HUE.ink);
  for (const [z, w] of [[-0.075, 3], [0.075, 5]]) seven(o, w, { x: X - 0.0757, y: top + 0.05, z, ry: -Q }, 0.055);
  return o.finish(d, lib, { reach: 0.3 });
}

/** A lit digit in seven strokes, `h` tall, facing +z before it's turned. */
function seven(o, n, at, h) {
  const on = [0b1110111, 0b0010010, 0b1011101, 0b1011011, 0b0111010, 0b1101011, 0b1101111, 0b1010010, 0b1111111, 0b1111011][n];
  const [w, t] = [h * 0.5, h * 0.09];
  const bars = [[0, h / 2, w, t], [-w / 2, h / 4, t, h / 2], [w / 2, h / 4, t, h / 2], [0, 0, w, t], [-w / 2, -h / 4, t, h / 2], [w / 2, -h / 4, t, h / 2], [0, -h / 2, w, t]];
  bars.forEach(([x, y, a, b], i) => { if ((on >> (6 - i)) & 1) o.add('matte', box(a * 0.9, b * 0.9, 0.001, 0).at({ x, y }).at(at), linear('#ff3020'), 0.6); });
}

// --- the cabinets ----------------------------------------------------------------------------------------------------------

/** A picture of the sheet over a flat outline ([z, y]) at x, seen from outside (`s` its side), `box` the part of the wall it spans. */
function sideArt(o, outline, x, s, name, [z0, z1, y0, y1], crop = [0, 1]) {
  const [u0, v0, u1, v1] = print(name);
  const flat = cutout(s > 0 ? outline.map(([z, y]) => [-z, y]).reverse() : outline, 0.0012, { ease: 0 });
  // (its face alone)
  const q = new Soup();
  for (let i = 0; i < flat.p.length; i += 9) {
    if (flat.p[i + 2] < 0.001 || flat.p[i + 5] < 0.001 || flat.p[i + 8] < 0.001) continue;
    const P = [0, 3, 6].map((k) => [flat.p[i + k], flat.p[i + k + 1], 0]);
    const T = P.map(([a, y]) => { const z = s > 0 ? -a : a; const t = (z - z0) / (z1 - z0); return [lerp(u0, u1, lerp(crop[0], crop[1], s > 0 ? 1 - t : t)), lerp(v1, v0, (y - y0) / (y1 - y0))]; });
    q.tri(...P, ...T);
  }
  o.add('sheet', q.at({ ry: s * Q }).at({ x }), 0.95);
}

function arcadeCab(d, lib) {
  const o = new Item('arcade-cab');
  const side = [[-0.34, 0.03], [0.32, 0.03], [0.32, 0.74], [0.48, 0.86], [0.485, 0.93], [0.2, 1.02], [0.09, 1.1], [-0.01, 1.52], [0.2, 1.6], [0.23, 1.83], [-0.24, 1.84], [-0.34, 1.76]];
  const TRIM = linear('#ff4fa0');
  const [W, t] = [0.345, 0.02];
  for (const s of [-1, 1]) {
    o.add('paint', cutout(side, t, { ease: 0.001 }).outward().at({ ry: -Q }).at({ x: s > 0 ? W : -W + t }), HUE.ink);
    sideArt(o, side.map(([z, y]) => [lerp(z, 0.05, 0.008), lerp(y, 0.9, 0.006)]), s * (W + 0.0015), s, 'cabside', [-0.34, 0.49, 0.03, 1.84], [0.2, 0.86]);
    // the T-moulding round its edge
    o.add('paint', tube(side.map(([z, y]) => [s * (W - t / 2), y, z]), 0.0085, seg(d, 8, 5), { closed: true }), TRIM);
  }
  const span = (z0, y0, z1, y1, mat, c, w = W - t) => { const l = Math.hypot(z1 - z0, y1 - y0); o.add(mat, box(w * 2, 0.012, l, 0.001).at({ rx: Math.atan2(-(y1 - y0), z1 - z0) }).at({ y: (y0 + y1) / 2, z: (z0 + z1) / 2 }), c); };
  span(-0.33, 0.04, -0.33, 1.76, 'paint', HUE.ink);
  span(-0.33, 1.76, -0.24, 1.828, 'paint', HUE.ink);
  span(-0.24, 1.828, 0.21, 1.822, 'paint', HUE.ink);
  span(0.31, 0.04, 0.31, 0.735, 'paint', HUE.ink);
  span(0.31, 0.735, 0.468, 0.855, 'paint', HUE.ink);
  o.add('matte', slab(-0.32, 0.32, 0, 0.04, -0.3, 0.28, 0), HUE.black);
  // the deck: two sticks, six buttons each, one and two player starts
  const deck = { rx: Math.atan2(0.09, 0.285) };
  const D = (s, x, z) => s.at({ x, z }).at(deck).at({ y: 0.978, z: 0.34 });
  o.add('paint', D(slab(-W + t, W - t, -0.012, 0, -0.15, 0.148, 0.002), 0, 0), linear('#1a0f38'));
  o.add('paint', D(slab(-W + t, W - t, 0.0004, 0.0012, -0.128, -0.12, 0), 0, 0), TRIM);
  const n = seg(d, 18, 8);
  const button = (x, z, c, r = 0.0145) => { o.add('paint', D(lathe([[r * 1.35, 0], [r * 1.35, 0.003], [r * 1.05, 0.005]], n), x, z), HUE.ink); o.add('paint', D(lathe([[r, 0.003], [r, 0.009], [r * 0.8, 0.0105], [0, 0.009]], n), x, z), linear(c), 0.15); };
  for (const [s, c] of [[-1, '#e8323c'], [1, '#2e7af0']]) {
    const x = s < 0 ? -0.24 : 0.07;
    o.add('metal', D(lathe([[0.03, 0], [0.028, 0.003], [0.008, 0.005], [0.006, 0.07]], n), x, 0.01), HUE.chrome);
    o.add('paint', D(ball(0.0175, n, seg(d, 11, 6)).at({ y: 0.08 }), x, 0.01), linear(c));
    for (let i = 0; i < 6; i++) button(x + 0.075 + (i % 3) * 0.044, 0.035 - Math.floor(i / 3) * 0.047 - (i % 3) * 0.008, i % 2 ? '#f4d03a' : c);
  }
  button(-0.045, -0.1, '#f2f2f2', 0.0115);
  button(0.045, -0.1, '#f2f2f2', 0.0115);
  // the screen sunk in its black surround, slightly bowed, its picture lit
  span(0.2, 1.012, 0.095, 1.095, 'paint', HUE.black);
  const lean = { rx: -Math.atan2(0.1, 0.42) };
  const S = (s) => s.at(lean).at({ y: 1.31, z: 0.0 });
  o.add('paint', S(slab(-W + t, W - t, -0.225, 0.225, -0.03, -0.012, 0)), HUE.black);
  o.add('sheet', S(grid(seg(d, 10, 4), seg(d, 8, 3), (u, v) => { const [a, b] = [u * 2 - 1, v * 2 - 1]; return [a * 0.255, b * 0.19, -0.008 + 0.014 * (1 - a * a * 0.5 - b * b * 0.5)]; }, { uv: (u, v) => { const [u0, v0, u1, v1] = print('screen'); return [lerp(u0, u1, u), lerp(v1, v0, v)]; } })), 1, 0.4);
  for (const [a, b, c, e] of [[-0.325, -0.25, -0.225, 0.225], [0.25, 0.325, -0.225, 0.225], [-0.25, 0.25, 0.186, 0.225], [-0.25, 0.25, -0.225, -0.186]]) o.add('paint', S(slab(a, b, c, e, -0.012, 0.018, 0.004)), linear('#0c0818'));
  // speakers over it, the marquee
  span(-0.012, 1.522, 0.19, 1.6, 'paint', HUE.black);
  for (const s of [-1, 1]) for (let r = 0; r < seg(d, 3, 2); r++) for (let i = 0; i < 6 + r * 6; i++) { const a = (i / (6 + r * 6)) * TAU; o.add('matte', disc(0.0045, 0, 6).flip().at({ x: s * 0.2 + Math.sin(a) * (0.014 + r * 0.014), z: Math.cos(a) * (0.014 + r * 0.014), y: -0.0075 }).at({ rx: Math.atan2(-0.078, 0.202) }).at({ y: 1.561, z: 0.089 }), HUE.char); }
  o.add('sheet', card(-W + t + 0.004, W - t - 0.004, -0.096, 0.096, 0, print('marquee')).at({ rx: Math.atan2(-0.03, 0.23) }).at({ y: 1.715, z: 0.209 }), 1, 0.42);
  o.add('metal', [slab(-W + t, W - t, 1.6, 1.612, 0.185, 0.212, 0.002), slab(-W + t, W - t, 1.812, 1.824, 0.21, 0.236, 0.002)], HUE.chrome);
  // the coin door
  o.add('satin', slab(-0.13, 0.13, 0.3, 0.62, 0.316, 0.324, 0.002), HUE.gun);
  o.add('satin', slab(-0.115, 0.115, 0.315, 0.605, 0.324, 0.33, 0.003), HUE.iron);
  for (const s of [-1, 1]) {
    o.add('metal', slab(s * 0.05 - 0.02, s * 0.05 + 0.02, 0.51, 0.57, 0.33, 0.338, 0.002), HUE.chrome);
    o.add('matte', slab(s * 0.05 - 0.0015, s * 0.05 + 0.0015, 0.525, 0.558, 0.338, 0.3384, 0), HUE.black);
    o.add('matte', slab(s * 0.05 - 0.013, s * 0.05 + 0.013, 0.46, 0.49, 0.33, 0.335, 0.001), linear('#ff3a2a'), 0.45);
    o.add('matte', slab(s * 0.05 - 0.022, s * 0.05 + 0.022, 0.35, 0.4, 0.33, 0.3305, 0), HUE.black);
  }
  o.add('metal', knob(0.009, n).at({ x: 0.095, y: 0.44, z: 0.33 }), HUE.chrome);
  return o.finish(d, lib, { reach: 0.25 });
}

function arcadePinball(d, lib) {
  const o = new Item('arcade-pinball');
  const W = 0.3;
  const n = seg(d, 20, 9);
  // the cabinet: deeper at the back, the playfield sloping under glass
  const side = [[-0.6, 0.5], [0.6, 0.42], [0.6, 0.84], [-0.6, 0.98]];
  for (const s of [-1, 1]) {
    o.add('paint', cutout(side, 0.02, { ease: 0.0015 }).outward().at({ ry: -Q }).at({ x: s > 0 ? W : -W + 0.02 }), HUE.oxblood);
    sideArt(o, side.map(([z, y]) => [z * 0.985, lerp(y, 0.69, 0.03)]), s * (W + 0.0015), s, 'pinside', [-0.6, 0.6, 0.42, 0.98]);
    o.add('metal', sweep([[s * (W - 0.008), 0.987, -0.6], [s * (W - 0.008), 0.847, 0.6]], () => roundRect(0.03, 0.016, 0.004, 1), { fixed: true }), HUE.chrome);
  }
  o.add('paint', [slab(-W + 0.02, W - 0.02, 0.42, 0.84, 0.58, 0.6, 0.002), slab(-W + 0.02, W - 0.02, 0.5, 0.98, -0.6, -0.58, 0.002)], HUE.oxblood);
  o.add('paint', box(W * 2 - 0.04, 0.012, 1.2, 0).at({ rx: Math.atan2(0.08, 1.2) }).at({ y: 0.462 }), HUE.ink);
  for (const s of [-1, 1]) for (const z of [-0.52, 0.55]) {
    o.add('metal', sweep([[s * (W + 0.004), z > 0 ? 0.68 : 0.8, z], [s * (W + 0.03), 0.06, z + Math.sign(z) * 0.05]], () => [[0, 0], [0.045, 0], [0.045, 0.006], [0.006, 0.006], [0.006, 0.045], [0, 0.045]].map(([a, b]) => [a - 0.022, b - 0.022]), { fixed: true, up: [0, 0, 1], crease: 30 }), HUE.chrome);
    o.add('metal', [lathe([[0.022, 0], [0.023, 0.006], [0.01, 0.016], [0.008, 0.07]], n).at({ x: s * (W + 0.03), z: z + Math.sign(z) * 0.05 })], HUE.chrome);
  }
  // the playfield, laid in its own plane: x across, up the table in t
  const slope = Math.atan2(0.128, 1.12);
  const at = (s) => s.at({ rx: slope }).at({ y: 0.835, z: -0.005 });
  const [PW, PL] = [W - 0.024, 0.565];
  const P = (u, v) => [lerp(-PW, PW, u), lerp(-PL, PL, v)];
  o.add('sheet', at(card(-PW, PW, -PL, PL, 0, print('playfield')).at({ rx: -Q })), 0.95, 0.2);
  o.add('oak', [-1, 1].map((s) => at(slab(s > 0 ? PW - 0.003 : -PW - 0.004, s > 0 ? PW + 0.004 : -PW + 0.003, 0, 0.055, -PL, PL, 0))), 0.8);
  // three bumpers with lit caps
  for (const [u, v] of [[0.234, 0.224], [0.498, 0.166], [0.766, 0.224]]) {
    const [x, z] = P(u, v);
    o.add('paint', at(lathe([[0.03, 0], [0.03, 0.006], [0.022, 0.01], [0.022, 0.034]], n).at({ x, z })), HUE.white);
    o.add('metal', at(ring(0.032, 0.0028, n, 5).at({ x, y: 0.02, z })), HUE.chrome);
    o.add('paint', at(lathe([[0.037, 0.034], [0.04, 0.038], [0.032, 0.046], [0, 0.05]], n).at({ x, z })), linear('#e0282c'), 0.4);
    o.add('paint', at(disc(0.016, 0.0502, n).at({ x, z })), HUE.lamp, 0.6);
  }
  // slings and lane guides under rubber, posts, a bank of targets, the flippers
  const RUB = HUE.white;
  const post = (x, z, c = '#f0c030') => { o.add('paint', at(lathe([[0.0075, 0], [0.0075, 0.02], [0.005, 0.024], [0, 0.025]], seg(d, 10, 5)).at({ x, z })), linear(c)); };
  for (const s of [-1, 1]) {
    const tri = [[s * 0.2, 0.2], [s * 0.2, 0.33], [s * 0.125, 0.385]];
    o.add('paint', at(plate(tri, 0.001, 0.017, { ease: 0.001 })), linear('#d8262a'));
    o.add('matte', at(tube(tri.map(([x, z]) => [x, 0.012, z]), 0.0042, 5, { closed: true })), RUB);
    tri.forEach(([x, z]) => post(x, z));
    o.add('metal', at(tube(curve([[s * 0.245, 0.02, 0.12], [s * 0.247, 0.02, 0.3], [s * 0.2, 0.02, 0.42], [s * 0.115, 0.02, 0.468]], seg(d, 5, 2)), 0.003, 5)), HUE.chrome);
    // a flipper: a red-ringed bat at rest
    const bat = loft((k) => { const pts = []; const [r0, r1, l] = [0.0125 - k, 0.0068 - k, 0.076]; const m = seg(d, 7, 3); for (let i = 0; i <= m; i++) { const a = Q + (i / m) * Math.PI; pts.push([Math.cos(a) * r0, Math.sin(a) * r0]); } for (let i = 0; i <= m; i++) { const a = -Q + (i / m) * Math.PI; pts.push([l + Math.cos(a) * r1, Math.sin(a) * r1]); } return pts; }, [[0, 0.004], [0, 0.024], [0.002, 0.026]], { rings: 1 });
    o.add('paint', at(bat.at({ ry: s > 0 ? Math.PI + 0.5 : -0.5 }).at({ x: s * 0.105, z: 0.475 })), HUE.white);
    o.add('matte', at(tube(steps(seg(d, 16, 8), (t) => { const a = t * TAU; const far = Math.cos(a) > 0; const r = far ? 0.0078 : 0.0134; return [(far ? 0.076 : 0) + Math.cos(a) * r, 0.014, Math.sin(a) * r]; }).slice(0, -1), 0.0036, 5, { closed: true }).at({ ry: s > 0 ? Math.PI + 0.5 : -0.5 }).at({ x: s * 0.105, z: 0.475 })), linear('#c81e24'));
    for (let i = 0; i < 3; i++) o.add('paint', at(slab(-0.004, 0.004, 0.002, 0.034, -0.014, 0.014, 0.001).at({ x: s * 0.24, z: -0.06 + i * 0.034 })), linear(i % 2 ? '#f4d03a' : '#36b0ff'), 0.25);
  }
  for (const [u, v] of [[0.35, 0.09], [0.5, 0.09], [0.65, 0.09], [0.1, 0.36], [0.9, 0.34], [0.36, 0.5], [0.64, 0.5]]) post(...P(u, v), u === 0.5 ? '#36b0ff' : '#f0c030');
  // two wire ramps sweeping round the back and down the sides, a clear one up the middle
  const wire = (pts) => { for (const [dx, dy] of [[-0.011, 0], [0.011, 0], [0, -0.007]]) o.add('metal', at(tube(curve(pts, seg(d, 6, 2)).map(([x, y, z]) => [x + dx, y + dy, z]), 0.0017, 4)), HUE.chrome); };
  wire([[-0.1, 0.03, -0.05], [-0.16, 0.055, -0.3], [-0.09, 0.066, -0.47], [0.08, 0.066, -0.5], [0.21, 0.062, -0.38], [0.236, 0.05, -0.1], [0.236, 0.03, 0.12]]);
  wire([[0.1, 0.03, -0.02], [0.13, 0.05, -0.2], [0.05, 0.06, -0.33], [-0.12, 0.06, -0.38], [-0.225, 0.054, -0.24], [-0.24, 0.03, 0.1]]);
  o.add('glass', at(grid(seg(d, 5, 2), seg(d, 10, 4), (u, v) => [lerp(-0.04, 0.04, u), 0.004 + 0.046 * smooth(0, 1, v) + 0.018 * (u * 2 - 1) ** 4, lerp(0.06, -0.27, v)])), linear('#ff8a5a'));
  o.add('metal', at(ball(0.0135, seg(d, 16, 8), seg(d, 11, 6)).at({ x: 0.06, y: 0.0136, z: 0.24 })), HUE.chrome);
  // glass over it, the lockdown bar, buttons, plunger, coin door
  o.add('glass', card(-W + 0.015, W - 0.015, -0.585, 0.585, 0).at({ rx: Math.atan2(0.14, 1.2) - Q }).at({ y: 0.909, z: -0.01 }), linear('#8c9698'));
  o.add('metal', slab(-W - 0.004, W + 0.004, 0.832, 0.862, 0.555, 0.622, 0.01), HUE.chrome);
  for (const s of [-1, 1]) for (const z of [0.52]) o.add('paint', lathe([[0.015, 0], [0.015, 0.006], [0.011, 0.01], [0, 0.011]], n).at({ rz: -s * Q }).at({ x: s * W, y: 0.77, z }), linear('#f4d03a'));
  o.add('metal', [rod([0.225, 0.72, 0.6], [0.225, 0.72, 0.655], 0.006, seg(d, 10, 6)), lathe([[0.012, 0], [0.017, 0.008], [0.016, 0.02], [0, 0.026]], n).at({ rx: Q }).at({ x: 0.225, y: 0.72, z: 0.65 }), lathe([[0.02, 0], [0.018, 0.006]], n).at({ rx: Q }).at({ x: 0.225, y: 0.72, z: 0.6 })], HUE.chrome);
  o.add('satin', slab(-0.11, 0.11, 0.47, 0.7, 0.599, 0.606, 0.002), HUE.iron);
  for (const s of [-1, 0, 1]) { o.add('metal', slab(s * 0.05 - 0.015, s * 0.05 + 0.015, 0.6, 0.65, 0.606, 0.612, 0.002), HUE.chrome); o.add('matte', slab(s * 0.05 - 0.011, s * 0.05 + 0.011, 0.55, 0.575, 0.606, 0.61, 0.001), linear('#ff5a2a'), 0.45); }
  // the backbox and its glass
  const [bw, by0, by1] = [0.345, 1.04, 1.8];
  o.add('paint', [slab(-0.25, 0.25, 0.95, 1.06, -0.69, -0.54, 0.004), slab(-bw, bw, by0, by1, -0.72, -0.5, 0.006)], HUE.oxblood);
  o.add('sheet', card(-bw + 0.03, bw - 0.03, by0 + 0.06, by1 - 0.03, -0.4985, print('backglass')), 1, 0.3);
  o.add('metal', [[-bw + 0.018, bw - 0.018, by0 + 0.048, by0 + 0.06], [-bw + 0.018, bw - 0.018, by1 - 0.03, by1 - 0.018], [-bw + 0.018, -bw + 0.03, by0 + 0.048, by1 - 0.018], [bw - 0.03, bw - 0.018, by0 + 0.048, by1 - 0.018]].map(([a, b, c, e]) => slab(a, b, c, e, -0.502, -0.493, 0.002)), HUE.chrome);
  for (const s of [-1, 1]) o.add('sheet', card(-0.1, 0.1, by0 + 0.02, by1 - 0.02, 0, print('pinside')).at({ ry: s * Q }).at({ x: s * (bw + 0.0014), z: -0.61 }), 0.9);
  return o.finish(d, lib, { reach: 0.2 });
}

// --- the jukebox -----------------------------------------------------------------------------------------------------------------

function jukebox(d, lib) {
  const o = new Item('jukebox');
  const [W, sh] = [0.44, 0.8]; // half its width, and where the arch springs
  const k = seg(d, 24, 11);
  const arch = (r, foot = 0) => [[-r, foot], ...steps(k, (t) => [-Math.cos(t * Math.PI) * r, sh + Math.sin(t * Math.PI) * r])].concat([[r, foot]]);
  const solid = (r, foot, z0, z1, mat, c, ease = 0.008) => o.add(mat, cutout(arch(r, foot).reverse(), z1 - z0, { ease, crease: 50 }).at({ z: z0 }), c);
  solid(W, 0.06, -0.28, 0.2, 'walnut', 0.85);
  o.add('nero', slab(-W - 0.02, W + 0.02, 0, 0.065, -0.28, 0.25, 0.006));
  solid(W - 0.035, 0.09, 0.2, 0.235, 'paint', linear('#4a0d14'));
  const along = (r, z, foot = 0.1) => arch(r, foot).map(([x, y]) => [x, y, z]);
  // chrome beads either side of the bubble tubes
  for (const [r, z, w] of [[W - 0.008, 0.222, 0.011], [W - 0.098, 0.238, 0.0085], [W - 0.2, 0.238, 0.0085]]) o.add('metal', tube(along(r, z), w, seg(d, 9, 5)), HUE.chrome);
  // the tubes: amber turning to rose and green up the arch, light in them, bubbles rising
  const glow = [['#ff7a00', W - 0.053, 0.026], ['#ff1446', W - 0.149, 0.03]];
  for (const [i, [c, r, w]] of glow.entries()) {
    const path = curve(along(r, 0.236, 0.13), seg(d, 2, 1));
    const lit = tube(path, w * (d ? 0.78 : 0.73), seg(d, 10, 6)).paint(([x, y]) => mixed(linear(c), i ? linear('#0ac860') : linear('#ffb400'), smooth(0.35, 1.15, y + 0.06 * noise(x * 6, y * 6))));
    o.add('matte', lit, 1, 0.3);
    o.add('glass', tube(path, w, seg(d, 12, 7)), linear('#a87a4a'));
    if (d) {
      const rnd = rng(9 + i);
      for (let q = 0; q < 34; q++) {
        const p = path[Math.floor(rnd() * path.length)];
        o.add('matte', ball(0.003 + rnd() * 0.003, 6, 4).at({ x: p[0] + (rnd() - 0.5) * w * 0.9, y: p[1] + (rnd() - 0.5) * 0.03, z: 0.236 + w * 0.8 }), linear('#ffe8b0'), 0.5);
      }
    }
  }
  for (const s of [-1, 1]) for (const r of [W - 0.053, W - 0.149]) o.add('metal', [lathe([[0.03, 0.105], [0.034, 0.112], [0.034, 0.135], [0.028, 0.142]], seg(d, 18, 9)).at({ x: s * r, z: 0.236 }), ...[0.4, 0.72].map((y) => lathe([[0.031, y], [0.034, y + 0.005], [0.031, y + 0.01]], seg(d, 18, 9)).at({ x: s * r, z: 0.236 }))], HUE.chrome);
  // the window: a hundred records on their edges, one on the turntable, the arm across it
  const R = W - 0.212;
  const win = [[-R, 0.72], ...steps(k, (t) => [-Math.cos(t * Math.PI) * R, sh + Math.sin(t * Math.PI) * R]), [R, 0.72]].reverse();
  o.add('matte', cutout(win, 0.002, { ease: 0 }).at({ z: 0.236 }), linear('#1a0c10'));
  const m = seg(d, 34, 14);
  for (let i = 0; i < m; i++) {
    const x = lerp(-0.17, 0.17, i / (m - 1));
    o.add('paint', lathe([[0, -0.0009], [0.044, -0.0009], [0.044, 0.0009], [0, 0.0009]], seg(d, 14, 8), { crease: 30 }).at({ rz: Q, rx: 0.2 }).at({ x, y: 0.9, z: 0.247 }), i % 5 === 0 ? linear('#a01a2a') : HUE.char, 0.12);
  }
  o.add('metal', [slab(-0.185, 0.185, 0.848, 0.856, 0.237, 0.262, 0.001), slab(-0.185, 0.185, 0.944, 0.95, 0.237, 0.245, 0.001)], HUE.chrome);
  const disk = (r0, r1, y, mat, c) => o.add(mat, lathe([[r1, y], [r1, y + 0.0015], [r0, y + 0.002]], seg(d, 30, 12)).at({ rx: 1.15 }).at({ y: 0.79, z: 0.25 }), c);
  disk(0.02, 0.066, 0, 'paint', HUE.ink);
  disk(0, 0.022, 0.0022, 'paint', linear('#d8902a'));
  o.add('metal', tube(curve([[0.1, 0.8, 0.255], [0.085, 0.835, 0.268], [0.035, 0.815, 0.27]], seg(d, 4, 2)), 0.0035, 6), HUE.chrome);
  o.add('matte', cutout(win.map(([x, y]) => [x * 0.985, lerp(y, 0.85, 0.02)]).slice(1, -1), 0.0004, { ease: 0 }).at({ z: 0.2372 }), linear('#ffb060'), 0.13);
  // the title strips on their slope, lit; the keys under them
  const desk = { rx: -0.5 };
  const T = (s) => s.at(desk).at({ y: 0.645, z: 0.262 });
  o.add('metal', T(slab(-R - 0.012, R + 0.012, -0.078, 0.078, -0.03, 0, 0.004)), HUE.chrome);
  o.add('sheet', T(card(-R + 0.002, R - 0.002, -0.066, 0.066, 0.0018, print('titles'))), 1, 0.3);
  const keys = seg(d, 16, 10);
  o.add('metal', slab(-R - 0.012, R + 0.012, 0.52, 0.572, 0.235, 0.3, 0.006), HUE.chrome);
  for (let i = 0; i < keys; i++) o.add('paint', slab(lerp(-R + 0.004, R - 0.004, i / keys) + 0.0015, lerp(-R + 0.004, R - 0.004, (i + 1) / keys) - 0.0015, 0.53, 0.562, 0.3, 0.312, 0.003), i % 4 === 3 ? linear('#d42a30') : HUE.ivory, 0.12);
  // the grille: a sunburst of chrome over red cloth, the name lit in the middle
  o.add('felt', slab(-R - 0.005, R + 0.005, 0.11, 0.515, 0.234, 0.238, 0), linear('#8a1a20'));
  const rays = seg(d, 15, 9);
  for (let i = 0; i <= rays; i++) {
    const a = lerp(-1.25, 1.25, i / rays);
    const reach = Math.min(0.4, (R - 0.004) / Math.max(0.001, Math.abs(Math.sin(a))), 0.385 / Math.cos(a));
    o.add('metal', rod([Math.sin(a) * 0.05, 0.125 + Math.cos(a) * 0.05 * 0.9, 0.245], [Math.sin(a) * reach, 0.125 + Math.cos(a) * reach, 0.245], 0.0038, seg(d, 6, 4)), HUE.chrome);
  }
  for (const r of [0.13, 0.25, 0.36]) o.add('metal', tube(steps(seg(d, 21, 9), (t) => { const a = lerp(-1.25, 1.25, t); const q = Math.min(r, (R - 0.004) / Math.max(0.001, Math.abs(Math.sin(a)))); return [Math.sin(a) * q, 0.125 + Math.cos(a) * q, 0.248]; }), 0.0035, seg(d, 6, 4)), HUE.chrome);
  o.add('metal', slab(-0.128, 0.128, 0.262, 0.342, 0.245, 0.262, 0.006), HUE.chrome);
  o.add('sheet', card(-0.12, 0.12, 0.268, 0.336, 0.2636, print('jukefront')), 1, 0.42);
  o.add('metal', slab(-R - 0.005, R + 0.005, 0.095, 0.115, 0.232, 0.256, 0.004), HUE.chrome);
  // the coin slot, a crest on top, chrome fins down its shoulders
  o.add('metal', slab(0.3, 0.33, 0.6, 0.66, 0.232, 0.27, 0.003), HUE.chrome);
  o.add('matte', slab(0.3135, 0.3165, 0.615, 0.645, 0.27, 0.2704, 0), HUE.black);
  o.add('metal', [lathe([[0.034, 0], [0.03, 0.012], [0.012, 0.018], [0.016, 0.026], [0, 0.034]], seg(d, 18, 9)).at({ y: sh + W - 0.003, z: -0.02 }), ...[-0.13, 0.09].map((z) => tube(arch(W + 0.003, 0.09).map(([x, y]) => [x, y, z]), 0.006, seg(d, 7, 4)))], HUE.chrome);
  return o.finish(d, lib, { reach: 0.15 });
}

export const PLAY = {
  'piano-ebony': piano(false),
  'piano-white': piano(true),
  'games-pool': gamesPool,
  'cue-rack': cueRack,
  'games-air': gamesAir,
  'arcade-cab': arcadeCab,
  'arcade-pinball': arcadePinball,
  jukebox,
};
