// Small things: the prizes on the parlour's shelves (teddy bears, presents, tins of sweets), what
// stands on the bingo hall's snack bar (a popcorn machine, coffee urns, squeeze bottles, a napkin
// box), and the card shoe and the shuffler on the gaming tables. What's `dyed` takes its colour
// where it stands (client world/props.ts).

import { band, lid } from './gaming.mjs';
import { Piece, TAU, box, buttoned, buttonsOn, grid, lathe, lerp, loft, rectPlan, rng, rod, smooth, sweep, tube } from './kit.mjs';
import { run } from './stations.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);

/** An egg: half its size each way, `k` pulling it narrower at its top. */
const egg = (d, [a, b, c], k = 0) => {
  const big = Math.max(a, b, c) > 0.04;
  const s = grid(pick(d, big ? 14 : 9, big ? 9 : 6), pick(d, big ? 9 : 6, big ? 5 : 4), (u, v) => {
    const [t, p] = [u * TAU, (v - 0.5) * Math.PI];
    const r = Math.cos(p) * (1 - k * (Math.sin(p) + 1) * 0.5);
    return [Math.sin(t) * r * a, Math.sin(p) * b, Math.cos(t) * r * c];
  });
  s.crease = 80;
  return s.outward();
};

/** A sitting bear, 0.3 m to its ears, facing +z. */
export function teddy(name, { d }) {
  const out = new Piece(name);
  const put = (size, at, tint = 1, k = 0) => out.add('dyed', egg(d, size, k).at(at), tint);
  put([0.068, 0.084, 0.06], { y: 0.082 }, 1, 0.24);
  put([0.044, 0.052, 0.02], { y: 0.082, z: 0.045, rx: -0.1 }, 1.35);
  put([0.062, 0.056, 0.055], { y: 0.207, z: 0.006 });
  put([0.029, 0.023, 0.026], { y: 0.194, z: 0.05 }, 1.35);
  for (const e of [-1, 1]) {
    put([0.023, 0.023, 0.011], { x: e * 0.047, y: 0.256, z: 0.002, rz: -e * 0.5 });
    if (d) put([0.014, 0.014, 0.006], { x: e * 0.047, y: 0.255, z: 0.01, rz: -e * 0.5 }, 1.35);
    put([0.024, 0.052, 0.024], { x: e * 0.072, y: 0.118, z: 0.022, rz: e * 0.62, rx: -0.5 });
    put([0.03, 0.028, 0.055], { x: e * 0.05, y: 0.03, z: 0.062, ry: e * 0.35 });
    put([0.021, 0.023, 0.008], { x: e * 0.066, y: 0.034, z: 0.112, ry: e * 0.35 }, 1.35);
    out.add('plastic', egg(0, [0.0062, 0.0068, 0.004]).at({ x: e * 0.023, y: 0.221, z: 0.057 }), 0.3);
  }
  out.add('plastic', egg(0, [0.009, 0.0065, 0.006]).at({ y: 0.205, z: 0.074 }), 0.3);
  return out.shade({ rays: pick(d, 56, 32), reach: 0.1, least: 0.45, power: 0.9 });
}

/** A present, 0.2 m tall: a lidded box in paper, a ribbon both ways round it and a bow. */
export function gift(name, { d }) {
  const out = new Piece(name);
  const [w, deep, h] = [0.2, 0.16, 0.168];
  out.add('dyed', box(w - 0.01, h - 0.03, deep - 0.01, 0.003).at({ y: (h - 0.03) / 2 }));
  out.add('dyed', box(w, 0.036, deep, 0.004).at({ y: h - 0.018 }), 0.86);
  const r = 0.026;
  for (const [a, ry] of [[w, 0], [deep, Math.PI / 2]]) {
    // each ribbon: up one side, over the lid's edge, across and down
    const loop = [[-a / 2 + 0.0035, 0.0045], [-a / 2 + 0.0035, h - 0.036], [-a / 2 - 0.0015, h - 0.0345], [-a / 2 - 0.0015, h - 0.001], [-a / 2 + 0.002, h + 0.0015]];
    const path = [...loop, ...loop.map(([x, y]) => [-x, y]).reverse()].map(([x, y]) => [x, y, 0]);
    out.add('enamel', sweep(path, () => [[-r / 2, -0.0006], [r / 2, -0.0006], [r / 2, 0.0006], [-r / 2, 0.0006]], { fixed: true, up: [0, 0, 1], crease: 30 }).at({ ry }));
  }
  // the bow: four loops of ribbon standing out of a knot, and two tails
  for (let i = 0; i < 4; i++) {
    const ry = i * (TAU / 4) + 0.5;
    const n = pick(d, 9, 5);
    const path = Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * TAU; return [0.028 - Math.cos(a) * 0.028, h + 0.006 + Math.sin(a) * 0.017 + 0.014 * (0.5 - 0.5 * Math.cos(a)), 0]; });
    out.add('enamel', sweep(path, () => [[-0.0095, -0.0007], [0.0095, -0.0007], [0.0095, 0.0007], [-0.0095, 0.0007]], { fixed: true, up: [0, 0, 1], crease: 60 }).at({ ry }));
  }
  out.add('enamel', egg(d, [0.0115, 0.0095, 0.0115]).at({ y: h + 0.01 }), 0.9);
  return out.shade({ rays: pick(d, 56, 32), reach: 0.08, least: 0.5, power: 0.9 });
}

/** A tin of sweets, 0.18 m tall: a printed drum under a gilt lid with a knob. */
export function sweetTin(name, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 28, 12);
  out.add('dyed', lathe([[0.084, 0], [0.088, 0.003], [0.088, 0.142]], seg));
  out.add('enamel', lathe([[0.0883, 0.035], [0.0906, 0.0365], [0.0906, 0.1075], [0.0883, 0.109]], seg));
  for (const y of [0.031, 0.113]) out.add('gilt', lathe([[0.088, y - 0.004], [0.0922, y - 0.002], [0.0922, y + 0.002], [0.088, y + 0.004]], seg));
  out.add('gilt', lathe(d
    ? [[0.088, 0.138], [0.0925, 0.139], [0.0925, 0.156], [0.088, 0.161], [0.06, 0.166], [0.03, 0.168], [0.012, 0.169], [0.009, 0.173], [0.0145, 0.179], [0.012, 0.185], [0, 0.187]]
    : [[0.088, 0.138], [0.0925, 0.156], [0.05, 0.167], [0.01, 0.17], [0.013, 0.18], [0, 0.187]], seg, { crease: 50 }));
  return out.shade({ rays: pick(d, 56, 32), reach: 0.08, least: 0.5, power: 0.9 });
}

/** A popcorn machine (0.56 wide along x, 0.38 deep, 0.86 tall, open for the game's glass): red and gilt, a kettle over a heap. */
export function popcorn(name, { d }) {
  const out = new Piece(name);
  const [w, deep] = [0.56, 0.38];
  const plan = (o) => rectPlan(w + o * 2, deep + o * 2, Math.max(0.004, 0.02 + o), pick(d, 4, 1), 1)(0);
  out.add('lacquer-red', band(plan, [[-0.012, 0.012], [0, 0.018], [0, 0.112], [0.012, 0.122], [0.012, 0.138], [0.004, 0.146], [-0.03, 0.148]]));
  out.add('steel', lid(plan(-0.029), 0.148), 0.8);
  for (const y of [0.03, 0.13]) out.add('gilt', band(plan, y < 0.1 ? [[-0.0005, y - 0.005], [0.0025, y - 0.003], [0.0025, y + 0.003], [-0.0005, y + 0.005]] : [[0.0115, y - 0.004], [0.0142, y - 0.002], [0.0142, y + 0.002], [0.0115, y + 0.004]]));
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    out.add('plastic', lathe([[0.02, 0], [0.022, 0.004], [0.018, 0.014]], pick(d, 12, 6)).at({ x: e * (w / 2 - 0.05), z: f * (deep / 2 - 0.05) }));
    out.add('chrome', box(0.016, 0.54, 0.016, 0.003).at({ x: e * (w / 2 - 0.018), y: 0.416, z: f * (deep / 2 - 0.018) }));
  }
  // the canopy: a red box with a scalloped gilt valance and a domed top
  out.add('lacquer-red', band(plan, d ? [[-0.02, 0.682], [0.006, 0.684], [0.012, 0.69], [0.012, 0.756], [0.02, 0.764], [0.02, 0.774], [0.008, 0.784], [-0.04, 0.806], [-0.1, 0.822], [-0.16, 0.828]] : [[-0.02, 0.682], [0.012, 0.69], [0.012, 0.756], [0.02, 0.77], [-0.16, 0.828]], 45));
  out.add('lacquer-red', lid(plan(-0.159), 0.828));
  out.add('plastic', lid(plan(-0.019), 0.683, false), 0.6);
  out.add('gilt', band(plan, [[0.0195, 0.765], [0.0225, 0.767], [0.0225, 0.771], [0.0195, 0.773]]));
  for (const f of [-1, 1]) {
    const n = 14;
    const s = grid(d ? n * 4 : n * 2, 1, (u, v) => [(u - 0.5) * (w + 0.016), 0.7 - (1 - v) * (0.004 + 0.022 * Math.abs(Math.sin(u * n * Math.PI))), 0.0008]);
    out.add('gilt', s.at({ z: deep / 2 + 0.0138 }).at({ ry: f > 0 ? 0 : Math.PI }));
  }
  // the kettle on its arm, tipped, with its lid; the light over it
  out.add('chrome', rod([0, 0.683, 0], [0, 0.6, 0], 0.012, pick(d, 10, 5)));
  out.add('chrome', lathe(d ? [[0, -0.05], [0.05, -0.048], [0.066, -0.036], [0.074, 0], [0.076, 0.042], [0.08, 0.046], [0.078, 0.05], [0.04, 0.062], [0, 0.066]] : [[0, -0.05], [0.066, -0.036], [0.076, 0.046], [0, 0.066]], pick(d, 24, 10), { crease: 50 }).at({ rx: 0.22, y: 0.55 }));
  out.add('chrome', rod([-0.16, 0.565, 0], [0.16, 0.565, 0], 0.006, pick(d, 8, 4)));
  for (const e of [-1, 1]) out.add('bulb-soft', egg(d, [0.022, 0.016, 0.022]).at({ x: e * 0.15, y: 0.668 }));
  // the heap: a mound of popped corn, lumpy all over
  const rand = rng(4021);
  const nx = pick(d, 34, 12);
  const nz = pick(d, 22, 8);
  const lump = Array.from({ length: (nx + 1) * (nz + 1) }, () => rand());
  const heap = grid(nx, nz, (u, v) => {
    const [i, j] = [Math.round(u * nx), Math.round(v * nz)];
    const mound = (1 - (2 * u - 1) ** 2) ** 0.45 * (1 - (2 * v - 1) ** 2) ** 0.45;
    const y = 0.15 + 0.05 + 0.15 * mound * (0.8 + 0.2 * Math.sin(u * 5 + 1)) + (lump[j * (nx + 1) + i] - 0.5) * pick(d, 0.026, 0.03);
    return [(u - 0.5) * (w - 0.05), y, (0.5 - v) * (deep - 0.05)];
  }, { uv: (u, v) => [u, v] });
  heap.crease = 20;
  out.add('page', heap.paint(([, y]) => { const k = 0.9 + 0.35 * smooth(0.18, 0.36, y); return [1.12 * k, 0.98 * k, 0.62 * k]; }));
  return out.shade({ rays: pick(d, 56, 32), reach: 0.16, least: 0.45, power: 0.85, skip: ['bulb-soft'] });
}

/** A coffee urn, 0.44 m tall: a steel drum with a black base and lid, a tap and a sight glass in front. */
export function urn(name, { d }) {
  const out = new Piece(name);
  const seg = pick(d, 32, 14);
  out.add('plastic', lathe([[0.1, 0], [0.104, 0.004], [0.104, 0.03], [0.096, 0.036]], seg));
  out.add('chrome', lathe(d ? [[0.095, 0.034], [0.098, 0.04], [0.098, 0.33], [0.102, 0.334], [0.102, 0.342], [0.096, 0.347]] : [[0.095, 0.034], [0.098, 0.33], [0.102, 0.338], [0.096, 0.347]], seg));
  out.add('plastic', lathe(d ? [[0.1, 0.345], [0.099, 0.355], [0.08, 0.378], [0.05, 0.392], [0.022, 0.397], [0.014, 0.402], [0.013, 0.412], [0.023, 0.42], [0.021, 0.431], [0, 0.435]] : [[0.1, 0.345], [0.07, 0.385], [0.014, 0.4], [0.022, 0.42], [0, 0.435]], seg, { crease: 50 }));
  for (const e of [-1, 1]) out.add('plastic', tube([[e * 0.096, 0.25, 0], [e * 0.128, 0.254, 0], [e * 0.13, 0.29, 0], [e * 0.096, 0.294, 0]], 0.007, pick(d, 8, 4)));
  out.add('chrome', rod([0, 0.082, 0.09], [0, 0.082, 0.135], 0.011, pick(d, 10, 5)));
  out.add('chrome', rod([0, 0.09, 0.13], [0, 0.056, 0.13], 0.009, pick(d, 10, 5)));
  out.add('plastic', box(0.012, 0.045, 0.012, 0.003).at({ y: 0.112, z: 0.13 }), 0.7);
  if (d) {
    out.add('chrome', rod([0, 0.13, 0.106], [0, 0.31, 0.106], 0.007, 8), 0.45);
    for (const y of [0.128, 0.31]) out.add('chrome', box(0.022, 0.012, 0.024, 0.003).at({ y, z: 0.1 }));
  }
  return out.shade({ rays: pick(d, 56, 32), reach: 0.14, least: 0.45, power: 0.85 });
}

/** A squeeze bottle, 0.2 m tall, its colour given where it stands. */
export function squeeze(name, { d }) {
  const out = new Piece(name);
  out.add('dyed', lathe(d
    ? [[0.026, 0], [0.029, 0.003], [0.029, 0.03], [0.0265, 0.06], [0.0275, 0.105], [0.029, 0.13], [0.024, 0.14], [0.0245, 0.143], [0.0245, 0.155], [0.02, 0.159], [0.008, 0.17], [0.0035, 0.2], [0, 0.2]]
    : [[0.029, 0], [0.028, 0.13], [0.024, 0.15], [0.008, 0.17], [0, 0.2]], pick(d, 18, 8), { crease: 40 }));
  return out.shade({ rays: 32, reach: 0.06, least: 0.55, power: 0.9 });
}

/** A napkin box, 0.14 m tall, chrome, a napkin showing at either side. */
export function napkins(name, { d }) {
  const out = new Piece(name);
  out.add('chrome', box(0.1, 0.14, 0.12, 0.008).at({ y: 0.07 }));
  for (const f of [0, Math.PI]) {
    out.add('lacquer', box(0.07, 0.1, 0.002, 0).at({ y: 0.07, z: 0.0602 }).at({ ry: f }), 0.5);
    out.add('page', box(0.062, 0.05, 0.004, 0.001).at({ y: 0.074, z: 0.0622, rx: 0.06 }).at({ ry: f }), 1.1);
  }
  return out.shade({ rays: 32, reach: 0.05, least: 0.6, power: 0.9 });
}

// --- on the gaming tables ----------------------------------------------------------------------------

/**
 * A dealing shoe, 0.24 long, its mouth at x = 0 facing -x and the cards sloping down to it at
 * rad 0.36, 0.104 across: black acrylic cheeks, a steel floor and finger rest, a hinged lid. The
 * game lays the next card on the slope.
 */
export function cardShoe(name, { d }) {
  const out = new Piece(name);
  const L = 0.24;
  // a cheek's outline, x along and y up
  const cheek = [[0.0, 0.0035], [L, 0.0035], [L, 0.098], [L - 0.006, 0.104], [0.1, 0.0925], [0.07, 0.088], [0.05, 0.079], [0.014, 0.041], [0.003, 0.033], [0, 0.027]];
  const t = 0.0075;
  for (const e of [-1, 1]) {
    const z = e * (0.052 - t / 2);
    // (a flat panel standing up: its outline in x and y, `t` thick across z)
    const flat = (o) => {
      const c = [0.13, 0.05];
      return cheek.map(([x, y]) => { const l = Math.hypot(x - c[0], y - c[1]); return [x + ((x - c[0]) / l) * o, -(y + ((y - c[1]) / l) * o)]; });
    };
    const side = band(flat, [[-0.0012, -t / 2], [0, -t / 2 + 0.0012], [0, t / 2 - 0.0012], [-0.0012, t / 2]], 60);
    out.add('lacquer', side.at({ rx: Math.PI / 2 }).at({ z }));
    out.add('lacquer', lid(flat(-0.0012), t / 2).at({ rx: Math.PI / 2 }).at({ z }));
    out.add('lacquer', lid(flat(-0.0012), -t / 2, false).at({ rx: Math.PI / 2 }).at({ z }));
  }
  const inner = 0.104 - t * 2;
  const slab = (x0, y0, x1, y1, thick, mat, wide = inner, tint = 1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    out.add(mat, box(len, thick, wide, 0.0012).at({ rz: Math.atan2(y1 - y0, x1 - x0), x: (x0 + x1) / 2, y: (y0 + y1) / 2 }), tint);
  };
  // the floor, the back, the lid over the cards with its rail, the lip at the mouth and the plate a finger draws over
  slab(0.002, 0.0055, L - 0.002, 0.0055, 0.004, 'lacquer');
  slab(L - 0.004, 0.006, L - 0.004, 0.098, 0.006, 'lacquer');
  slab(0.094, 0.0905, L - 0.005, 0.1015, 0.005, 'lacquer', inner - 0.001);
  slab(0.092, 0.094, 0.1, 0.0948, 0.007, 'steel', inner - 0.004);
  slab(0.001, 0.005, 0.001, 0.026, 0.004, 'steel');
  slab(-0.0115, 0.0075, 0.001, 0.0095, 0.0025, 'steel', inner);
  // the weight that pushes the cards down, seen under the lid; a steel hinge; rubber feet
  slab(0.082, 0.062, 0.1, 0.0885, 0.006, 'steel', inner - 0.006, 0.6);
  if (d) {
    out.add('steel', rod([L - 0.004, 0.1045, -0.032], [L - 0.004, 0.1045, 0.032], 0.0032, 10));
    out.add('gilt', box(0.05, 0.0006, 0.026, 0).at({ x: 0.16, y: 0.1008, rz: Math.atan2(0.011, 0.141) }));
    for (const x of [0.02, L - 0.02]) for (const e of [-1, 1]) out.add('plastic', lathe([[0.006, 0], [0.0062, 0.0036]], 10).at({ x, z: e * 0.04 }));
  }
  return out.shade({ rays: pick(d, 56, 32), reach: 0.06, least: 0.45, power: 0.85 });
}

/** A table-top card shuffler, 0.105 by 0.12 and 0.094 tall: a charcoal case, the feed well in its steel top, the lit tray in front (+z). */
export function shuffler(name, { d }) {
  const out = new Piece(name);
  const [w, deep, h] = [0.105, 0.12, 0.086];
  const plan = (o) => rectPlan(w + o * 2, deep + o * 2, Math.max(0.002, 0.012 + o), pick(d, 5, 1), 1)(0);
  out.add('plastic', band(plan, [[-0.004, 0], [-0.002, 0.003], [-0.0005, 0.004], [0, 0.006], [0, h - 0.01], [-0.002, h - 0.004], [-0.006, h]]), 1.6);
  out.add('steel', band(plan, [[-0.0058, h - 0.0004], [-0.007, h + 0.0014], [-0.02, h + 0.0018]]));
  // the well the cards go in, and its sloping floor
  out.add('steel', lid(plan(-0.0199), h + 0.0018));
  out.add('steel', loft((i) => rectPlan(0.075 - i * 2, 0.098 - i * 2, 0.003, 1, 1)(0), [[0, h + 0.0016], [0.0005, h + 0.0044], [0.003, h + 0.0046]], { rings: 1 }).at({ z: -0.002 }), 1.15);
  out.add('lacquer', box(0.066, 0.001, 0.09, 0).at({ y: h + 0.0053, z: -0.002 }), 0.5);
  // the front: a dark window over the tray, a line of light in it, two buttons
  out.add('lacquer', box(w - 0.026, 0.026, 0.002, 0.0008).at({ y: 0.062, z: deep / 2 + 0.0004 }), 0.7);
  out.add('steel', loft((i) => rectPlan(0.08 - i * 2, 0.036 - i * 2, 0.005, pick(d, 3, 1), 1)(0), [[0, 0.002], [0, 0.017], [0.002, 0.019]], { rings: 1 }).at({ z: deep / 2 + 0.012 }));
  out.add('lacquer', box(0.068, 0.001, 0.028, 0).at({ y: 0.0196, z: deep / 2 + 0.0135 }), 0.6);
  out.add('bulb-soft', box(0.06, 0.0025, 0.002, 0).at({ y: 0.034, z: deep / 2 + 0.0008 }));
  if (d) for (const x of [-0.03, -0.018]) out.add('steel', lathe([[0.0042, 0], [0.0042, 0.0016], [0, 0.002]], 10).at({ rx: Math.PI / 2, x, y: 0.062, z: deep / 2 + 0.0013 }));
  return out.shade({ rays: pick(d, 56, 32), reach: 0.06, least: 0.5, power: 0.85, skip: ['bulb-soft'] });
}

// --- counter fronts, a bay at a time (see fittings.mjs) ----------------------------------------------

/** The snack bar's front, a metre of it, 1.02 to its top: red vinyl buttoned in diamonds between chrome ribs, the counter's ribbed edge over it. */
export function dinerBay(name, { h, lip }, { d }) {
  const out = new Piece(name);
  const w = 1;
  out.add('steel', run(w, [[-0.03, 0], [-0.03, 0.09], [0.004, 0.094]]), 0.7);
  const ribs = (y0, n) => {
    const p = [];
    for (let i = 0; i < n; i++) p.push(...(d ? [[0.004, y0 + i * 0.016], [0.011, y0 + i * 0.016 + 0.003], [0.013, y0 + i * 0.016 + 0.008], [0.011, y0 + i * 0.016 + 0.013]] : [[0.004, y0 + i * 0.016], [0.013, y0 + i * 0.016 + 0.008]]));
    p.push([0.004, y0 + n * 0.016]);
    return p;
  };
  out.add('chrome', run(w, ribs(0.094, 3), 50));
  out.add('chrome', run(w, ribs(h - 0.17, 3), 50));
  const [y0, y1] = [0.142, h - 0.17];
  // the lattice comes out even over a bay, so the diamonds run on into the next one
  const [a, b, ym, ph] = [0.2, 0.118, (y0 + y1) / 2, y1 - y0];
  const lift = buttoned(a, b, 0.03, { pleat: 0.4 });
  const per = pick(d, 8, 4);
  const [nx, ny] = [Math.round(w / (a / per)), Math.round(ph / (b / pick(d, 4, 2)))];
  const s = grid(nx, ny, (u, v) => {
    const [x, y] = [(u - 0.5) * w, (v - 0.5) * ph];
    return [x, ym + y, 0.004 + lift(x, y) * smooth(0, 0.028, ph / 2 - Math.abs(y))];
  }, { uv: (u, v) => [u * w, v * ph] });
  s.crease = 70;
  s.paint(([, , z]) => lerp(0.36, 1, smooth(0.004, 0.026, z)));
  out.add('leather-red', s);
  if (d) out.add('chrome', buttonsOn(a, b, w + 0.01, ph - 0.05).filter(([x]) => x < w / 2 - 0.01).map(([x, y]) => lathe([[0.011, 0], [0.0095, 0.005], [0, 0.0078]], 8, { crease: 80 }).at({ rx: Math.PI / 2, x, y: ym + y, z: 0.004 })));
  // the top's edge
  const e0 = h - 0.095;
  out.add('chrome', run(w, d
    ? [[0.0, e0 - 0.004], [lip, e0], ...Array.from({ length: 4 }, (_, i) => [[lip + 0.001, e0 + 0.004 + i * 0.021], [lip + 0.006, e0 + 0.008 + i * 0.021], [lip + 0.006, e0 + 0.019 + i * 0.021], [lip + 0.001, e0 + 0.023 + i * 0.021]]).flat(), [lip, h - 0.003], [lip - 0.006, h]]
    : [[0.0, e0 - 0.004], [lip, e0], [lip + 0.005, e0 + 0.01], [lip + 0.005, h - 0.01], [lip - 0.006, h]], 50));
  return out.shade({ rays: pick(d, 56, 32), reach: 0.16, least: 0.45, power: 0.85, floor: true });
}

/** The prize counter's front, a metre of it, `h` tall: a fluted pearl panel in rose between lacquer rails and chrome. */
export function arcadeBay(name, { h }, { d }) {
  const out = new Piece(name);
  const w = 1;
  out.add('lacquer', run(w, [[0.012, 0], [0.012, 0.1], [0.004, 0.106]]));
  out.add('chrome', run(w, [[0.004, 0.105], [0.016, 0.108], [0.018, 0.114], [0.016, 0.12], [0.002, 0.123]], 60));
  const flutes = 20;
  const per = pick(d, 6, 2);
  const s = grid(flutes * per, 1, (u, v) => [(u - 0.5) * w, lerp(0.122, h - 0.12, v), 0.003 + 0.013 * Math.abs(Math.sin(u * flutes * Math.PI))]);
  s.crease = 60;
  out.add('pearl', s, [1, 0.36, 0.58]);
  out.add('chrome', run(w, [[0.002, h - 0.123], [0.016, h - 0.12], [0.018, h - 0.114], [0.016, h - 0.108], [0.004, h - 0.105]], 60));
  out.add('lacquer', run(w, [[0.004, h - 0.106], [0.014, h - 0.1], [0.014, h - 0.02], [0.022, h - 0.012], [0.022, h]]));
  return out.shade({ rays: pick(d, 56, 32), reach: 0.16, least: 0.45, power: 0.85, floor: true });
}
