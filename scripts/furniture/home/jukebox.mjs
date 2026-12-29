// The jukebox. Its design and proportions were taken off a model made with TRELLIS.2 (Microsoft, MIT)
// from a picture made with Z-Image-Turbo (Tongyi-MAI, Apache 2.0); that model itself was too heavy and
// too soft to stand in a room, so every part here is built clean to its measurements.

import { HUE, Item, ball, card, curve, cutout, grid, lathe, lerp, linear, mixed, rng, slab, smooth, steps, tube } from './kit.mjs';
import { print } from './prints.mjs';

const seg = (d, hi, lo) => (d ? hi : lo);
/** The arch's middle; the window's radius in it; the light tubes' line round it, how thick they are, how far out they stand. */
const [CY, R] = [1.1, 0.247];
const [TR, TW, TZ] = [0.343, 0.052, 0.218];
/** The front board's face. */
const FZ = 0.262;

export function jukebox(d, lib) {
  const o = new Item('jukebox');
  const wood = [1, 0.74, 0.6];
  const n = seg(d, 30, 11);
  /**
   * Chrome: in a room of warm wood and plaster it mirrors only beige, so it carries the bands polished
   * chrome is known by: the bright ceiling on what looks up, a dark line at the horizon, the floor's
   * light back again underneath.
   */
  const dip = seg(d, 0.2, 0.45);
  const band = (y) => (y > -0.08 ? lerp(0.86, 1, smooth(0, 0.5, y)) : y > -0.34 ? lerp(0.86, dip, smooth(0.08, 0.34, -y)) : lerp(dip, 0.8, smooth(0.34, 0.8, -y)));
  const chrome = (...q) => {
    for (const m of q.flat()) {
      const nn = m.normals();
      m.n = nn;
      m.c = nn.map((_, i) => band(nn[i - (i % 3) + 1]));
      o.add('metal', m, HUE.chrome, seg(d, 0.05, 0.085));
    }
  };
  const both = (f) => [-1, 1].forEach(f);

  // --- the cabinet: sides and top in one sheet of veneer, a back, the front board round the window
  const hoop = (r, foot) => [[-r, foot], [-r, 0.55], ...steps(n, (t) => [-Math.cos(t * Math.PI) * r, CY + Math.sin(t * Math.PI) * r]), [r, 0.55], [r, foot]];
  const skin = hoop(0.385, 0.13);
  const run = skin.reduce((a, q, i) => [...a, i ? a[i - 1] + Math.hypot(q[0] - skin[i - 1][0], q[1] - skin[i - 1][1]) : 0], []);
  const side = grid(1, skin.length - 1, (u, v) => { const q = skin[Math.round(v * (skin.length - 1))]; return [q[0], q[1], lerp(-0.3, 0.215, u)]; }, { uv: (u, v) => [run[Math.round(v * (skin.length - 1))], lerp(-0.3, 0.215, u)] });
  o.add('walnut', side, wood);
  o.add('walnut', cutout(hoop(0.384, 0.13).reverse(), 0.012, { ease: 0 }).at({ z: -0.3 }), wood);
  o.add('walnut', slab(-0.3, 0.3, 0.15, CY + 0.012, 0.19, FZ, 0), wood);
  const ringOf = (r0, r1, z) => grid(n - 1, 1, (u, v) => { const a = (1 - u) * Math.PI; const r = lerp(r0, r1, v); return [Math.cos(a) * r, CY + 0.012 + Math.sin(a) * r, z]; }, { uv: (u, v) => { const a = (1 - u) * Math.PI; const r = lerp(r0, r1, v); return [Math.cos(a) * r, CY + Math.sin(a) * r]; } });
  o.add('walnut', ringOf(R, 0.302, FZ), wood);
  // chrome ribs along its sides, a bead round its back edge
  both((s) => { for (const y of [0.982, 1.02, 1.058]) chrome(slab(s < 0 ? -0.4 : 0.38, s < 0 ? -0.38 : 0.4, y - 0.013, y + 0.013, -0.3, 0.2, 0.006)); });
  chrome(tube(hoop(0.386, 0.13).map(([x, y]) => [x, y, -0.2905]), 0.0055, seg(d, 7, 4)));

  // --- the plinth and its feet
  chrome(slab(-0.405, 0.405, 0.1, 0.156, -0.302, 0.262, 0.009), ...[-1, 1].map((s) => lathe([[0.06, 0.1], [0.068, 0.106], [0.068, 0.15], [0.06, 0.156], [0, 0.156]], seg(d, 28, 12)).at({ x: s * TR, z: TZ })));
  for (const [x, z] of [[-0.33, 0.2], [0.33, 0.2], [-0.33, -0.24], [0.33, -0.24]]) o.add('paint', lathe([[0.03, 0], [0.034, 0.006], [0.034, 0.02], [0.02, 0.034], [0.024, 0.052], [0.044, 0.09], [0.046, 0.102]], seg(d, 20, 9)).at({ x, z }), HUE.ink);

  // --- the light tubes: rose at the foot, amber up the sides, gold over the top, brightest where they face you
  const [rose, amber, gold, red] = ['#ff1438', '#ff6a00', '#ff9a0c', '#e8000e'].map(linear);
  const lit = (path, w, hue, lo = 0.12, hi = 0.27) => {
    const q = tube(path, w, seg(d, 14, 7));
    const nn = q.normals();
    o.add('paint', q.paint(([x, y]) => hue(x, y).map((v) => v * 0.34)), 1, 0);
    const a = o.parts.get('paint').a;
    const from = a.length - nn.length / 3;
    for (let i = 0; i < nn.length / 3; i++) a[from + i] = lerp(lo, hi, smooth(0.05, 0.95, nn[i * 3 + 2]));
  };
  const rise = (x, y) => (y < 0.66 ? mixed(rose, amber, smooth(0.36, 0.66, y)) : mixed(amber, gold, smooth(0.85, 1.4, y)));
  const up = seg(d, 9, 4);
  both((s) => {
    lit(steps(up, (t) => [s * TR, lerp(0.32, 0.975, t), TZ]), TW, rise);
    lit(steps(seg(d, 18, 7), (t) => { const a = lerp(0, Math.PI / 2 - 0.13, t); return [s * Math.cos(a) * TR, CY + Math.sin(a) * TR, TZ]; }), TW, rise);
    lit([[s * TR, 0.97, TZ], [s * TR, 1.1, TZ]], TW - 0.002, () => red, 0.11, 0.24);
    // chrome rings round the red, a flared collar and a turned foot under the tube
    const at = { x: s * TR, z: TZ };
    const e = seg(d, 22, 10);
    chrome(...[0.975, 1.017, 1.059, 1.101].map((y) => lathe([[TW - 0.004, y - 0.011], [TW + 0.008, y - 0.009], [TW + 0.0125, y], [TW + 0.008, y + 0.009], [TW - 0.004, y + 0.011]], e, { crease: 60 }).at(at)));
    chrome(lathe([[TW + 0.006, 0.298], [TW + 0.014, 0.302], [TW + 0.014, 0.312], [TW + 0.003, 0.326], [TW + 0.003, 0.334], [TW - 0.004, 0.338]], e, { crease: 50 }).at(at));
    o.add('walnut', lathe([[TW + 0.007, 0.15], [TW + 0.007, 0.3]], e, { grain: 'long' }).at(at), wood);
  });
  // the crest: red glass between two pairs of chrome bands
  lit(steps(seg(d, 7, 4), (t) => { const a = Math.PI / 2 + lerp(-0.14, 0.14, t); return [Math.cos(a) * TR, CY + Math.sin(a) * TR, TZ]; }), TW + 0.0015, () => red, 0.11, 0.25);
  for (const a of [-0.225, -0.14, 0.14, 0.225]) chrome(lathe([[TW - 0.004, -0.011], [TW + 0.007, -0.0095], [TW + 0.0115, 0], [TW + 0.007, 0.0095], [TW - 0.004, 0.011]], seg(d, 22, 9), { crease: 60 }).at({ rz: Math.PI / 2 - a }).at({ x: Math.sin(a) * TR, y: CY + Math.cos(a) * TR, z: TZ }));
  chrome(ball(0.016, seg(d, 16, 8), seg(d, 8, 5)).at({ y: CY + 0.279, z: FZ }));
  if (d) {
    // bubbles rising in them
    const rnd = rng(11);
    const bead = (x, y, off) => o.add('matte', ball(0.002 + rnd() * 0.0024, 5, 3).at({ x, y, z: TZ + Math.sqrt(TW * TW - off * off) - 0.0012 }), linear('#ffdf9a'), 0.34);
    both((s) => { for (let q = 0; q < 24; q++) { const off = (rnd() - 0.5) * 0.052; bead(s * TR + off, 0.36 + rnd() * 0.58, off); } });
    for (let q = 0; q < 30; q++) {
      const [a, off] = [lerp(0.12, 1.3, rnd()), (rnd() - 0.5) * 0.052];
      bead((q % 2 ? 1 : -1) * Math.cos(a) * (TR + off), CY + Math.sin(a) * (TR + off), off);
    }
  }

  // --- behind the glass: a lit box, records in a rack, one on the turntable
  const arc = (r) => steps(n, (t) => [-Math.cos(t * Math.PI) * r, CY + 0.012 + Math.sin(t * Math.PI) * r]);
  const [z0, z1] = [-0.04, 0.242];
  const walls = linear('#5a1018');
  o.add('matte', cutout([...arc(R + 0.03)].reverse(), 0.002, { ease: 0 }).at({ z: z0 }), walls, 0.09);
  o.add('matte', grid(n - 1, 1, (u, v) => { const [x, y] = arc(R + 0.03)[Math.round(u * (n - 1))]; return [x, y, lerp(z1, z0, v)]; }), walls, 0.1);
  o.add('matte', grid(n - 1, 1, (u, v) => { const [x, y] = arc(R + 0.03)[Math.round((1 - u) * (n - 1))]; return [x, y, lerp(z1, z0, v)]; }), walls, 0.1);
  chrome(slab(-R - 0.02, R + 0.02, CY - 0.002, CY + 0.0136, z0, z1, 0.001));
  // (sunbeams on the back wall)
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI;
    o.add('satin', cutout([[Math.cos(a) * 0.05 - Math.sin(a) * 0.002, CY + 0.012 + Math.sin(a) * 0.05], [Math.cos(a) * 0.05 + Math.sin(a) * 0.002, CY + 0.012 + Math.sin(a) * 0.05], [Math.cos(a) * (R + 0.02) + Math.sin(a) * 0.005, CY + 0.012 + Math.sin(a) * (R + 0.02)], [Math.cos(a) * (R + 0.02) - Math.sin(a) * 0.005, CY + 0.012 + Math.sin(a) * (R + 0.02)]], 0.002, { ease: 0 }).at({ z: z0 + 0.002 }), HUE.gold, 0.12);
  }
  const LABELS = ['#d83020', '#e8a020', '#1f6aa8', '#e8dcc0', '#2f8a4a', '#c04a90'].map(linear);
  const r45 = 0.084;
  /** A 45 lying on the origin, put through each of `moves` in turn. */
  const record = (moves, k, vinyl = HUE.black) => {
    const [e, g] = [seg(d, 26, 11), seg(d, 14, 7)];
    const put = (q) => moves.reduce((m, at) => m.at(at), q);
    o.add('paint', put(lathe([[0, -0.0009], [r45, -0.0009], [r45, 0.0009], [0, 0.0009]], e, { crease: 30 })), vinyl);
    if (d && moves.length < 2) for (const r of [0.05, 0.062, 0.074]) o.add('paint', put(lathe([[r + 0.0008, 0.0008], [r, 0.0021], [r - 0.0008, 0.0008]], e)), HUE.char);
    o.add('matte', put(lathe([[0.037, 0.0008], [0.036, 0.0021], [0.008, 0.0022]], g, { crease: 30 })), LABELS[k % LABELS.length], 0.14);
  };
  // on their edges, turned a little toward you
  const VINYL = [HUE.black, linear('#b0101c'), HUE.black, linear('#c87808'), HUE.black, linear('#12509a'), HUE.black, linear('#1c7a3c')];
  const many = seg(d, 15, 8);
  for (let i = 0; i < many; i++) record([{ rz: -Math.PI / 2 }, { ry: lerp(-0.95, -0.5, i / (many - 1)) }, { x: lerp(-0.152, 0.125, i / (many - 1)), y: CY + 0.014 + r45, z: 0.05 }], i, VINYL[i % VINYL.length]);
  chrome(slab(-0.17, 0.17, CY + 0.012, CY + 0.024, 0.096, 0.102, 0.002));
  // the turntable, its record and the arm across it
  const deck = { x: 0, y: CY + 0.022, z: 0.166 };
  chrome(lathe([[0.07, -0.01], [0.072, -0.004], [0.072, 0.0], [0, 0.0]], seg(d, 32, 14)).at(deck));
  record([{ ...deck, y: deck.y + 0.0015 }], 1);
  chrome(lathe([[0.004, 0], [0.004, 0.012], [0, 0.014]], 10).at(deck));
  chrome(lathe([[0.014, 0], [0.014, 0.022], [0.01, 0.026], [0, 0.026]], seg(d, 16, 8)).at({ x: 0.112, y: CY + 0.012, z: 0.12 }), tube(curve([[0.112, CY + 0.036, 0.12], [0.1, CY + 0.038, 0.17], [0.05, CY + 0.031, 0.19]], seg(d, 4, 2)), 0.0032, seg(d, 8, 5)), slab(0.036, 0.054, CY + 0.026, CY + 0.034, 0.184, 0.196, 0.002));
  // a lamp under the arch, the glass, and its chrome edge
  o.add('matte', slab(-0.06, 0.06, CY + R - 0.012, CY + R - 0.004, 0.17, 0.2, 0.001), linear('#ffd090'), 0.4);
  o.add('glass', cutout([...arc(R + 0.004)].reverse(), 0.0006, { ease: 0 }).at({ z: 0.25 }), linear('#dfe6ea'));
  chrome(tube([[-R, CY + 0.012, FZ], ...arc(R).map(([x, y]) => [x, y, FZ]), [R, CY + 0.012, FZ]], 0.0042, seg(d, 8, 4)), slab(-R - 0.004, R + 0.004, CY + 0.005, CY + 0.016, 0.24, 0.268, 0.003));

  // --- the selector: a chrome frame, the titles in its two bays, lit, and the keys under them
  chrome(slab(-0.262, 0.262, 1.066, 1.088, FZ - 0.01, 0.314, 0.006), slab(-0.25, 0.25, 0.872, 0.888, FZ - 0.01, 0.3, 0.005));
  both((s) => chrome(slab(s < 0 ? -0.25 : 0.206, s < 0 ? -0.206 : 0.25, 0.886, 1.068, FZ - 0.01, 0.304, 0.012)));
  o.add('paint', slab(-0.017, 0.017, 0.886, 1.068, FZ - 0.01, 0.322, 0.01), HUE.ink);
  chrome(slab(-0.004, 0.004, 0.9, 1.055, 0.32, 0.325, 0.002));
  const col = (i) => { const [u0, v0, u1, v1] = print('titles'); return [lerp(u0, u1, (i * 170 + 2) / 512), v0, lerp(u0, u1, (i * 170 + 170) / 512), v1]; };
  both((s) => {
    const [a, b] = s < 0 ? [-0.206, -0.017] : [0.017, 0.206];
    o.add('paint', slab(a, b, 0.886, 1.068, 0.255, 0.2795, 0), HUE.char);
    for (const [i, k] of (s < 0 ? [0, 1] : [2, 0]).entries()) o.add('sheet', card(lerp(a, b, i / 2) + 0.004, lerp(a, b, (i + 1) / 2) - 0.004, 0.932, 1.06, 0.2812, col(k)), 1, 0.23);
    const m = seg(d, 10, 6);
    for (let i = 0; i < m; i++) o.add('paint', slab(lerp(a + 0.005, b - 0.005, i / m) + 0.0014, lerp(a + 0.005, b - 0.005, (i + 1) / m) - 0.0014, 0.896, 0.92, 0.279, 0.3, 0.003), i % 5 === 4 ? linear('#c01820') : HUE.ivory, 0.08);
  });
  // the badge in its frame, the coin slot and the reject button either side
  chrome(slab(-0.118, 0.118, 0.784, 0.866, FZ - 0.01, 0.292, 0.008));
  o.add('sheet', card(-0.104, 0.104, 0.795, 0.855, 0.2936, print('jukefront')), 1, 0.25);
  both((s) => {
    chrome(slab(s * 0.2 - 0.031, s * 0.2 + 0.031, 0.794, 0.856, FZ - 0.01, 0.272, 0.005));
    o.add('satin', slab(s * 0.2 - 0.023, s * 0.2 + 0.023, 0.802, 0.848, 0.27, 0.2735, 0.001), HUE.steel, 0.06);
  });
  o.add('paint', slab(0.1978, 0.2022, 0.811, 0.839, 0.27, 0.274, 0), HUE.black);
  o.add('paint', ball(0.012, seg(d, 16, 8), seg(d, 8, 5)).at({ x: -0.2, y: 0.825, z: 0.273 }), linear('#c01820'), 0.12);

  // --- below: speaker cloth behind chrome tracery, a tube of light round it, a red bull's-eye
  const below = seg(d, 18, 8);
  o.add('linen', cutout([[-0.124, 0.77], [-0.124, 0.4], ...steps(below, (t) => [-Math.cos(t * Math.PI) * 0.124, 0.4 - Math.sin(t * Math.PI) * 0.124]), [0.124, 0.4], [0.124, 0.77]], 0.002, { ease: 0 }).at({ z: FZ }), linear('#8a1624'));
  lit([[-0.165, 0.72, 0.245], [-0.165, 0.56, 0.245], ...steps(seg(d, 20, 9), (t) => [-Math.cos(t * Math.PI) * 0.165, 0.4 - Math.sin(t * Math.PI) * 0.165, 0.245]), [0.165, 0.56, 0.245], [0.165, 0.72, 0.245]], 0.04, (x, y) => mixed(amber, gold, smooth(0.25, 0.62, y)), 0.12, 0.26);
  both((s) => {
    const at = { x: s * 0.165, z: 0.245 };
    chrome(lathe([[0.038, 0.71], [0.05, 0.713], [0.053, 0.722], [0.05, 0.731], [0.03, 0.737], [0.012, 0.741], [0.013, 0.75], [0.009, 0.757], [0, 0.759]], seg(d, 24, 10), { crease: 50 }).at(at), lathe([[0.038, 0.396], [0.047, 0.398], [0.05, 0.405], [0.047, 0.412], [0.038, 0.414]], seg(d, 24, 10), { crease: 60 }).at(at));
  });
  const vine = (pts, r = 0.0046) => both((s) => chrome(tube(curve(pts.map(([x, y]) => [s * x, y, 0.274]), seg(d, 4, 1)), r, seg(d, 7, 3))));
  vine([[0, 0.742], [0.045, 0.738], [0.09, 0.7], [0.113, 0.63], [0.1, 0.56], [0.082, 0.5], [0.098, 0.44], [0.112, 0.39], [0.09, 0.335], [0.05, 0.3], [0, 0.286]], 0.0052);
  vine([[0, 0.69], [0.022, 0.65], [0.05, 0.6], [0.086, 0.55], [0.112, 0.5], [0.108, 0.45], [0.078, 0.415], [0.052, 0.39]]);
  vine([[0, 0.6], [0.018, 0.56], [0.045, 0.52], [0.06, 0.47], [0.052, 0.43], [0.03, 0.42]]);
  vine([[0, 0.6], [0.018, 0.64], [0.04, 0.69], [0.062, 0.72]]);
  if (d) vine([[0.112, 0.6], [0.09, 0.61], [0.08, 0.59], [0.09, 0.572], [0.103, 0.58]], 0.0032);
  chrome(lathe([[0, 0.012], [0.009, 0.009], [0.013, 0], [0.009, -0.004]], seg(d, 16, 8)).at({ rx: Math.PI / 2 }).at({ y: 0.6, z: 0.276 }), slab(-0.011, 0.011, 0.66, 0.765, 0.268, 0.286, 0.007));
  const eye = { y: 0.362, z: 0.268 };
  chrome(lathe([[0.044, 0], [0.056, 0.003], [0.058, 0.012], [0.05, 0.018], [0.045, 0.014]], seg(d, 30, 14), { crease: 60 }).at({ rx: Math.PI / 2 }).at(eye));
  o.add('paint', lathe([[0.047, 0.008], [0.042, 0.018], [0.03, 0.025], [0.015, 0.029], [0, 0.03]], seg(d, 26, 12), { crease: 80 }).at({ rx: Math.PI / 2 }).at(eye), red, 0.2);
  chrome(slab(-0.021, 0.021, 0.176, 0.285, 0.262, 0.296, 0.01));
  return o.finish(d, lib, { reach: 0.15 });
}
