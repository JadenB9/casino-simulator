// The stations that aren't gaming tables: the bingo hall's long tables, its caller's stage and
// podium, the video poker machine's cabinet, the online lounge's desks and the trays on the front of
// a pachinko machine. Each game puts its own screens, buttons, glass and balls on these, and every
// number a game measures from is the game's own (client/test/gaming-pack.test.ts).

import { band, fielded, lid } from './gaming.mjs';
import { Piece, Soup, TAU, box, clamp, grid, lathe, lerp, loft, rectPlan, rod, roundRect, smooth, sweep, tacks, tube } from './kit.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);

/** The games' own measurements. */
export const STATIONS = {
  bingo: { W: 4.6, H: 0.28, z0: -3.3, z1: -1.85, board: { y: 2.22, w: 3.6, h: 1.2, z: -3.16 }, blower: { x: -1.72, z: -2.25, r: 0.26, standH: 0.56, baseH: 0.3 }, podium: { x: 1.6, z: -2.35, w: 0.8, d: 0.46, h: 1.02 } },
  poker: { screen: { w: 0.44, h: 0.33, y: 1.06, z: 0.035, tilt: (24 * Math.PI) / 180 }, belly: { w: 0.5, h: 0.5, y: 0.45, z: 0.2005 }, sign: { w: 0.6, h: 0.176, y: 1.46, z: -0.0995 }, deck: { top: 0.86, front: 0.4 }, arm: { y: 0.85, z: 0.43, r: 0.04 } },
  desk: { top: 0.74, deskZ: -0.3, w: 1.2, deep: 0.7, screen: { w: 0.58, h: 0.3625, y: 1.06, z: -0.47 } },
  pachinko: { w: 0.56, y0: 0.76, knob: { x: 0.2, y: 0.86, z: 0.215 } },
};

/** A straight moulding w long, its section [z out, y] from the bottom up, facing +z. */
export function run(w, profile, crease = 38) {
  const s = new Soup();
  s.crease = crease;
  let v = 0;
  for (let j = 0; j + 1 < profile.length; j++) {
    const [z0, y0] = profile[j];
    const [z1, y1] = profile[j + 1];
    const v1 = v + Math.hypot(z1 - z0, y1 - y0);
    s.quad([-w / 2, y0, z0], [w / 2, y0, z0], [w / 2, y1, z1], [-w / 2, y1, z1], [0, v], [w, v], [w, v1], [0, v1]);
    v = v1;
  }
  return s;
}

/** A moulded frame round an opening w by h, facing +z: its section [out from the opening, z] from the inside out. */
const frame = (w, h, profile, { r = 0.004, n = 1, crease = 34 } = {}) =>
  band((o) => rectPlan(w + o * 2, h + o * 2, Math.max(0.001, r + o), n, 1)(0), [...profile].reverse(), crease).at({ rx: Math.PI / 2 });

/**
 * A cabinet by its levels from the floor up: each [y, back z, front z, width, corner r]. The rows are
 * joined by flat faces, so its side reads as one cut panel however the front leans.
 */
function stack(levels, n = 2, crease = 32) {
  const s = new Soup();
  s.crease = crease;
  const rows = levels.map(([y, z0, z1, w, r = 0.012]) => rectPlan(w, z1 - z0, r, n, 1)(0).map(([x, z]) => [x, y, z + (z0 + z1) / 2]));
  const m = rows[0].length;
  for (let j = 0; j + 1 < rows.length; j++) {
    for (let i = 0; i < m; i++) {
      const k = (i + 1) % m;
      const q = [rows[j][k], rows[j][i], rows[j + 1][i], rows[j + 1][k]];
      const side = Math.abs(q[0][0] - q[1][0]) < 1e-6;
      s.quad(...q, ...q.map((p) => (side ? [p[2], p[1]] : [p[0], p[1]])));
    }
  }
  const cap = (row, up) => lid(row.map(([x, , z]) => [x, z]), row[0][1], up);
  return [s, cap(rows[0], false), cap(rows[rows.length - 1], true)];
}

// --- the bingo hall ----------------------------------------------------------------------------------

/** One row's tables: three folding tables end to end, laminate in a moulded wooden edge, on steel legs. */
export function bingoTable(name, { w, d: deep, h }, { d }) {
  const out = new Piece(name);
  const one = w / 3;
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * one;
    const plan = (o) => rectPlan(one - 0.004 + o * 2, deep + o * 2, Math.max(0.004, 0.02 + o), pick(d, 4, 1), 1)(0);
    const put = (s) => s.at({ x });
    out.add('laminate', put(loft((i) => plan(-i), d ? [[0.0112, h - 0.0016], [0.0126, h - 0.0002], [0.014, h]] : [[0.012, h - 0.001], [0.013, h]], { rings: 1 }).shiftUv(k * 0.4, 0)));
    out.add('mahogany', put(band(plan, d
      ? [[-0.03, h - 0.036], [-0.006, h - 0.036], [-0.001, h - 0.033], [0, h - 0.028], [0, h - 0.012], [-0.002, h - 0.005], [-0.006, h - 0.001], [-0.0114, h - 0.0008]]
      : [[-0.03, h - 0.036], [0, h - 0.034], [0, h - 0.004], [-0.0118, h - 0.0008]])));
    // the apron under it, set back clear of the knees
    out.add('mahogany', put(band((o) => rectPlan(one - 0.12 + o * 2, deep - 0.14 + o * 2, 0.006, 1, 1)(0), [[0, h - 0.092], [0, h - 0.0355]])), 0.72);
    out.add('steel', put(lid(plan(-0.0302), h - 0.0365, false)), 0.5);
    for (const e of [-1, 1]) {
      const lx = x + e * (one / 2 - 0.12);
      const [z0, z1] = [-deep / 2 + 0.11, deep / 2 - 0.13];
      // a folding leg: a bent tube up one side and down the other, a brace between, its lock strut
      out.add('steel', tube(d
        ? [[lx, 0.012, z0], [lx, h - 0.14, z0], [lx, h - 0.1, z0 + 0.012], [lx, h - 0.082, z0 + 0.05], [lx, h - 0.082, z1 - 0.05], [lx, h - 0.1, z1 - 0.012], [lx, h - 0.14, z1], [lx, 0.012, z1]]
        : [[lx, 0.012, z0], [lx, h - 0.09, z0], [lx, h - 0.09, z1], [lx, 0.012, z1]], 0.0125, pick(d, 8, 4), { fixed: true, up: [1, 0, 0] }));
      out.add('steel', rod([lx, 0.17, z0], [lx, 0.17, z1], 0.009, pick(d, 6, 4)));
      if (d) out.add('steel', rod([lx, 0.36, (z0 + z1) / 2], [lx - e * 0.26, h - 0.06, (z0 + z1) / 2], 0.006, 6), 0.8);
      for (const z of [z0, z1]) out.add('plastic', lathe(d ? [[0.0155, 0], [0.018, 0.003], [0.018, 0.016], [0.0155, 0.022], [0.0128, 0.0225]] : [[0.017, 0], [0.016, 0.022]], pick(d, 10, 5)).at({ x: lx, z }));
    }
  }
  return out.shade({ rays: pick(d, 64, 36), reach: 0.25, least: 0.4, power: 0.85 });
}

/**
 * The caller's stage (the hall's own frame): its panelled front with a brass nosing, the podium, the
 * blower's cabinet with the cup its dome sits in, and the moulding round the flashboard.
 */
export function bingoStage(name, L, { d }) {
  const out = new Piece(name);
  const { W, H, z0, z1, board, blower, podium: P } = L;
  // the stage's front, six panels between pilasters, under a nosing; its two ends
  const n = 6;
  const bay = W / n;
  const front = (len, count, at) => {
    const b = len / count;
    out.add('mahogany', at(run(len, [[0.022, 0], [0.022, 0.03], [0.012, 0.038], [0.002, 0.042]])));
    out.add('mahogany', at(run(len, [[0.002, 0.04], [0.002, H - 0.05]])), 0.8);
    out.add('mahogany', at(run(len, d ? [[0.002, H - 0.055], [0.008, H - 0.05], [0.01, H - 0.036], [0.02, H - 0.03], [0.02, H - 0.012]] : [[0.002, H - 0.055], [0.02, H - 0.03], [0.02, H - 0.012]])));
    for (let k = 0; k < count; k++) {
      const x = (k + 0.5) * b - len / 2;
      out.add('mahogany', at(fielded(b - 0.11, H - 0.12, d).shiftUv(k * 0.37, k * 0.21).at({ x, y: (H - 0.018) / 2 + 0.005, z: 0.003 })));
      if (d) out.add('mahogany', at(box(0.05, H - 0.095, 0.01, 0.003).at({ x: x - b / 2 + (k ? 0 : 0.026), y: (H - 0.018) / 2 + 0.005, z: 0.006 })), 0.86);
    }
  };
  const mid = (z0 + z1) / 2;
  front(W, n, (s) => s.at({ z: z1 }));
  for (const e of [-1, 1]) front(z1 - z0, 2, (s) => s.at({ ry: (e * Math.PI) / 2, x: (e * W) / 2, z: mid }));
  // the boards, and the brass nosing along three sides of them
  out.add('mahogany', lid([[-W / 2, z0], [W / 2, z0], [W / 2, z1], [-W / 2, z1]], H - 0.0016), 0.7);
  const nose = [[0.018, H - 0.013], [0.0235, H - 0.0115], [0.025, H - 0.005], [0.0225, H + 0.001], [0.01, H + 0.0015], [-0.03, H + 0.0012]];
  out.add('gilt', run(W + 0.04, nose).at({ z: z1 }));
  for (const e of [-1, 1]) out.add('gilt', run(z1 - z0 + 0.04, nose).at({ ry: (e * Math.PI) / 2, x: (e * W) / 2, z: mid }));

  // --- the podium: a panelled body on a plinth, a cornice, a top sloped toward the caller behind it, a hide let into it
  const at = (s) => s.at({ x: P.x, y: H, z: P.z });
  const plan = (o) => rectPlan(P.w + o * 2, P.d + o * 2, Math.max(0.003, 0.02 + o), pick(d, 3, 1), 1)(0);
  const h = P.h;
  out.add('mahogany', at(band(plan, d
    ? [[0.024, 0.002], [0.03, 0.006], [0.03, 0.07], [0.022, 0.082], [0.008, 0.088], [0, 0.098], [0, h - 0.12], [0.006, h - 0.108], [0.008, h - 0.09], [0.022, h - 0.072], [0.03, h - 0.05], [0.03, h - 0.012], [0.024, h]]
    : [[0.03, 0.002], [0.03, 0.07], [0, 0.098], [0, h - 0.12], [0.03, h - 0.05], [0.03, h]])));
  out.add('mahogany', at(lid(plan(0.026), h - 0.0005)));
  for (const y of [0.05, h - 0.03]) out.add('gilt', at(band(plan, [[0.0295, y - 0.004], [0.0331, y - 0.003], [0.0331, y + 0.003], [0.0295, y + 0.004]], 30)));
  for (const [ry, len, off] of [[0, P.w, P.d / 2], [Math.PI, P.w, P.d / 2], [Math.PI / 2, P.d, P.w / 2], [-Math.PI / 2, P.d, P.w / 2]]) {
    const face = (s) => at(s.at({ z: off + 0.0005 }).at({ ry }));
    out.add('mahogany', face(fielded(len - 0.17, h - 0.29, d).at({ y: h / 2 - 0.01 })));
    for (const e of [-1, 1]) {
      out.add('mahogany', face(box(0.05, h - 0.225, 0.014, 0.004).at({ x: e * (len / 2 - 0.044), y: h / 2 - 0.01, z: 0.004 })), 0.86);
      if (d) out.add('gilt', face(tacks([[e * (len / 2 - 0.044), 0.17, 0.0108], [e * (len / 2 - 0.044), h - 0.19, 0.0108]], 0.09, 0.006, () => [0, 0, 1], false, 8)));
    }
  }
  const desk = (s) => at(s.at({ rx: -0.25, y: h + 0.07, z: 0.02 }));
  out.add('mahogany', desk(box(P.w + 0.07, 0.036, P.d * 0.84, 0.008)));
  out.add('leather-rail', desk(loft(rectPlan(P.w - 0.06, P.d * 0.84 - 0.1, 0.012, pick(d, 3, 1), 2), [[0, 0.0182], [0.004, 0.0212]], { rings: 1 })));
  out.add('mahogany', desk(box(P.w + 0.02, 0.022, 0.016, 0.005).at({ y: 0.027, z: -P.d * 0.42 + 0.014 })), 0.9);
  // (the wedge between the body's top and the slope, high on the hall's side)
  const [wx, wz, y0, back, high] = [P.w / 2 - 0.012, P.d * 0.36, h - 0.001, h + 0.006, h + 0.09];
  const wedge = new Soup();
  const T = [[0, 0], [0.4, 0], [0.4, 0.09], [0, 0.09]];
  wedge.quad([-wx, y0, wz], [wx, y0, wz], [wx, high, wz], [-wx, high, wz], ...T);
  wedge.quad([wx, y0, wz], [wx, y0, -wz], [wx, back, -wz], [wx, high, wz], ...T);
  wedge.quad([-wx, y0, -wz], [-wx, y0, wz], [-wx, high, wz], [-wx, back, -wz], ...T);
  wedge.crease = 30;
  out.add('mahogany', at(wedge), 0.8);

  // --- the blower: a red cabinet on brass feet, a turned column, the cup round the dome's foot
  const B = (s) => s.at({ x: blower.x, y: H, z: blower.z });
  const bp = (o) => rectPlan(0.46 + o * 2, 0.4 + o * 2, Math.max(0.004, 0.035 + o), pick(d, 5, 2), 1)(0);
  const bh = blower.baseH;
  out.add('lacquer-red', B(band(bp, d ? [[-0.02, 0.016], [-0.004, 0.02], [0, 0.03], [0, bh - 0.03], [-0.004, bh - 0.012], [-0.014, bh - 0.003], [-0.03, bh]] : [[-0.01, 0.016], [0, 0.03], [0, bh - 0.02], [-0.02, bh]])));
  out.add('lacquer-red', B(lid(bp(-0.029), bh)));
  for (const y of [0.036, bh - 0.04]) out.add('gilt', B(band(bp, [[-0.001, y - 0.005], [0.003, y - 0.0035], [0.003, y + 0.0035], [-0.001, y + 0.005]], 30)));
  for (const e of [-1, 1]) for (const f of [-1, 1]) out.add('gilt', B(lathe([[0.018, 0], [0.026, 0.005], [0.024, 0.014], [0.016, 0.02]], pick(d, 12, 6)).at({ x: e * 0.18, z: f * 0.15 })));
  if (d) {
    // the vents in its front, and the switch beside them
    for (let i = 0; i < 6; i++) out.add('lacquer', B(box(0.2, 0.007, 0.005, 0.001).at({ x: -0.06, y: 0.09 + i * 0.022, z: 0.2003 })), 0.4);
    out.add('gilt', B(lathe([[0.03, 0], [0.032, 0.004], [0.028, 0.008], [0.02, 0.009], [0.018, 0.022], [0, 0.024]], 20).at({ rx: Math.PI / 2, x: 0.13, y: 0.15, z: 0.2 })));
  }
  const cy = blower.standH + blower.r;
  const lip = cy - blower.r * 0.68;
  const lr = blower.r * 0.72;
  out.add('gilt', B(lathe(d
    ? [[0.1, bh - 0.001], [0.1, bh + 0.008], [0.084, bh + 0.016], [0.058, bh + 0.024], [0.046, bh + 0.05], [0.042, bh + 0.1], [0.046, bh + 0.15], [0.062, bh + 0.176], [0.062, bh + 0.184], [0.05, bh + 0.19], [0.056, bh + 0.2], [0.09, bh + 0.222], [0.135, lip - 0.055], [lr + 0.004, lip - 0.022], [lr + 0.022, lip - 0.008], [lr + 0.026, lip], [lr + 0.02, lip + 0.009], [lr + 0.006, lip + 0.011], [lr - 0.004, lip + 0.004]]
    : [[0.1, bh - 0.001], [0.05, bh + 0.03], [0.044, bh + 0.12], [0.06, bh + 0.18], [0.135, lip - 0.055], [lr + 0.026, lip], [lr - 0.004, lip + 0.004]], pick(d, 36, 14), { crease: 45 })));

  // --- the flashboard's frame, a stepped moulding in gilt and mahogany
  const F = (s) => s.at({ y: board.y, z: board.z });
  out.add('gilt', F(frame(board.w + 0.03, board.h + 0.03, d ? [[-0.004, 0.01], [-0.002, 0.026], [0.004, 0.032], [0.012, 0.03], [0.016, 0.022]] : [[-0.004, 0.01], [0.004, 0.032], [0.016, 0.022]])));
  out.add('mahogany', F(frame(board.w + 0.058, board.h + 0.058, d ? [[0, 0.02], [0.006, 0.03], [0.02, 0.036], [0.044, 0.036], [0.056, 0.026], [0.062, 0.01], [0.062, -0.1]] : [[0, 0.02], [0.02, 0.036], [0.044, 0.036], [0.062, 0.01], [0.062, -0.1]])));
  return out.shade({ rays: pick(d, 64, 36), reach: 0.25, least: 0.42, power: 0.85, floor: true });
}

// --- the bar's video poker machine -------------------------------------------------------------------

/**
 * The upright a video poker screen sits in (the machine's own frame, before the game shifts it): one
 * cut side from the kick plate to the sign, chrome and light up its edges, the screen in a deep
 * frame, a padded rail along the deck, the belly glass in its door over a coin tray, and the candle.
 */
export function pokerUpright(name, { screen, belly, sign, deck, arm }, { d }) {
  const out = new Piece(name);
  const n = pick(d, 3, 1);
  const tilt = (s) => s.at({ rx: -screen.tilt, y: screen.y, z: screen.z });
  const put = (mat, list, tint) => { for (const s of list) out.add(mat, s, tint); };
  // the leaning face lies on the screen's plane; `lean(v)` is the point v up it
  const lean = (v) => [screen.y + v * Math.cos(screen.tilt), screen.z - v * Math.sin(screen.tilt)];
  const back = -0.36;
  const [ya, za] = lean(-0.23);
  const [yb, zb] = lean(0.27);
  put('plastic', stack([[0, back + 0.03, 0.13, 0.6, 0.01], [0.082, back + 0.03, 0.13, 0.6, 0.01]], 1));
  const bz = belly.z - 0.0045;
  put('lacquer', stack([[0.08, back, bz - 0.006, 0.628], [0.088, back, bz, 0.64], [0.7, back, bz, 0.64], [0.79, back, bz, 0.64]], n));
  put('lacquer', stack([[deck.top - 0.02, back, za, 0.64], [ya, back, za, 0.64], [yb, back, zb, 0.64], [yb + 0.022, back, zb - 0.006, 0.64], [yb + 0.036, back, sign.z - 0.004, 0.64], [sign.y + 0.1, back + 0.02, sign.z - 0.004, 0.64], [sign.y + 0.118, back + 0.03, sign.z - 0.014, 0.62]], n));
  // the deck: undercut to the body, an eased front under the padded rail
  put('lacquer', stack([[deck.top - 0.125, -0.1, bz - 0.01, 0.64], [deck.top - 0.06, -0.1, deck.front - 0.02, 0.66], [deck.top - 0.012, -0.1, deck.front, 0.664], [deck.top - 0.003, -0.1, deck.front - 0.002, 0.664], [deck.top, -0.1, deck.front - 0.006, 0.656]], n));
  // the padded rail, sewn in five, and the chrome bead behind it
  const seams = [-0.21, -0.07, 0.07, 0.21];
  const len = 0.35;
  const cuts = d ? [...Array.from({ length: 21 }, (_, i) => -len + (i / 20) * len * 2), ...seams.flatMap((s) => [s - 0.004, s - 0.0015, s, s + 0.0015, s + 0.004]), -len + 0.004, len - 0.004, -len + 0.012, len - 0.012].sort((a, b) => a - b) : [-len, -len + 0.012, len - 0.012, len];
  const fat = (x) => {
    const e = Math.min(1, (len - Math.abs(x)) / 0.02);
    let k = Math.sqrt(Math.max(0.0025, 1 - (1 - e) ** 2));
    for (const s of seams) k *= 1 - (d ? 0.1 : 0) * Math.exp(-(((x - s) / 0.0024) ** 2));
    return k;
  };
  const sec = Array.from({ length: pick(d, 18, 8) }, (_, k) => { const a = (k / pick(d, 18, 8)) * TAU; return [Math.cos(a) * arm.r, Math.sin(a) * arm.r * 0.92]; });
  out.add('leather-red', sweep(cuts.map((x) => [x, arm.y, arm.z]), (t) => { const k = fat(cuts[Math.round(t * (cuts.length - 1))]); return sec.map(([a, b]) => [a * k, b * k]); }, { fixed: true, crease: 70 }));
  out.add('chrome', rod([-0.33, deck.top + 0.001, deck.front - 0.012], [0.33, deck.top + 0.001, deck.front - 0.012], 0.0045, pick(d, 8, 4)));

  // chrome up both front corners with a line of light beside it, from the foot to the sign
  for (const e of [-1, 1]) {
    const x = e * 0.3145;
    const low = [[x, 0.095, bz + 0.002], [x, deck.top - 0.128, bz + 0.002]];
    const high = [[x, ya + 0.014, lean(-0.215)[1] + 0.002], [x, yb - 0.003, zb + 0.002], [x, yb + 0.024, zb - 0.005], [x, yb + 0.038, sign.z - 0.002], [x, sign.y + 0.1, sign.z - 0.002]];
    for (const path of [low, high]) {
      out.add('chrome', sweep(path, () => roundRect(0.011, 0.008, 0.003, pick(d, 2, 1)), { fixed: true, up: [0, 0, 1] }));
      out.add('bulb-soft', sweep(path.map(([, y, z]) => [e * 0.303, y, z - 0.0005]), () => roundRect(0.005, 0.005, 0.0015, 1), { fixed: true, up: [0, 0, 1] }));
    }
  }

  // --- the screen's frame: a deep black bevel in a chrome bead, and a gilt line under the sign
  const { w, h } = screen;
  out.add('plastic', tilt(frame(w, h, d ? [[-0.004, 0.0035], [0, 0.0045], [0.004, 0.011], [0.018, 0.016], [0.026, 0.016], [0.029, 0.013], [0.03, -0.002]] : [[-0.004, 0.0035], [0.004, 0.011], [0.026, 0.016], [0.03, -0.002]], { r: 0.006, n: pick(d, 3, 1) })), 0.75);
  out.add('plastic', tilt(loft(rectPlan(w + 0.004, h + 0.004, 0.004, 1, 1), [[0, 0]], { rings: 1 }).at({ rx: Math.PI / 2 }).at({ z: 0.0032 })), 0.35);
  out.add('chrome', tilt(frame(w + 0.06, h + 0.06, [[-0.001, 0.001], [0.0005, 0.006], [0.004, 0.0075], [0.0075, 0.006], [0.009, -0.001]], { r: 0.02, n: pick(d, 4, 2) })));
  // on the strip each side: a speaker's slots above, the bill validator's mouth (the card reader's) below
  for (const e of [-1, 1]) {
    const x = e * 0.283;
    if (d) for (let i = 0; i < 7; i++) out.add('chrome', tilt(box(0.026, 0.0035, 0.003, 0.001).at({ x, y: 0.14 - i * 0.011, z: 0.0012 })), 0.16);
    out.add('chrome', tilt(frame(0.03, 0.062, [[-0.001, 0.001], [0.001, 0.006], [0.004, 0.0065], [0.007, 0.001]], { r: 0.004, n: pick(d, 2, 1) }).at({ x, y: -0.055 })));
    out.add('lacquer', tilt(box(0.03, 0.062, 0.004, 0.001).at({ x, y: -0.055, z: 0.0005 })), 0.5);
  }

  // --- the belly door: its glass in a gilt moulding, the lock beside it, the coin tray below
  const by = belly.y;
  out.add('gilt', frame(belly.w - 0.012, belly.h - 0.012, d ? [[-0.001, 0.0005], [0, 0.008], [0.005, 0.012], [0.012, 0.01], [0.015, 0.005], [0.017, -0.005]] : [[-0.001, 0.0005], [0.004, 0.011], [0.017, -0.005]]).at({ y: by, z: belly.z }));
  out.add('chrome', lathe([[0.009, 0], [0.0095, 0.003], [0.007, 0.0045], [0.0025, 0.005], [0, 0.0042]], pick(d, 14, 6)).at({ rx: Math.PI / 2, x: 0.292, y: by + 0.06, z: bz }));
  const lipY = 0.152;
  out.add('chrome', stack([[lipY - 0.044, bz - 0.02, bz + 0.03, 0.3, 0.012], [lipY - 0.03, bz - 0.02, bz + 0.05, 0.33, 0.02], [lipY, bz - 0.02, bz + 0.058, 0.34, 0.024]], pick(d, 4, 2), 45)[0]);
  out.add('chrome', stack([[lipY - 0.024, bz - 0.02, bz + 0.046, 0.316, 0.016], [lipY, bz - 0.02, bz + 0.053, 0.33, 0.02]], pick(d, 4, 2), 45)[0].flip(), 0.6);
  out.add('chrome', lid(rectPlan(0.316, 0.066, 0.016, pick(d, 4, 2), 1)(0).map(([x, z]) => [x, z + bz + 0.013]), lipY - 0.024), 0.35);

  // --- the sign's frame, with a crown over it, and the candle
  out.add('gilt', frame(sign.w - 0.01, sign.h - 0.01, d ? [[-0.001, 0.0005], [0, 0.007], [0.004, 0.0105], [0.01, 0.009], [0.014, 0.0005], [0.015, -0.005]] : [[-0.001, 0.0005], [0.004, 0.0105], [0.015, -0.005]], { r: 0.01, n: pick(d, 3, 1) }).at({ y: sign.y, z: sign.z }));
  const topY = sign.y + 0.1175;
  out.add('chrome', lathe(d ? [[0.036, topY - 0.001], [0.036, topY + 0.005], [0.03, topY + 0.01], [0.027, topY + 0.018], [0.027, topY + 0.024], [0.024, topY + 0.026]] : [[0.036, topY - 0.001], [0.027, topY + 0.024]], pick(d, 24, 10)).at({ z: -0.21 }));
  const lens = (y, hh) => lathe(d ? [[0.0225, y], [0.0238, y + 0.003], ...Array.from({ length: 5 }, (_, i) => [[0.0246, y + 0.006 + (i * (hh - 0.012)) / 5], [0.0232, y + 0.006 + ((i + 0.6) * (hh - 0.012)) / 5]]).flat(), [0.0238, y + hh - 0.003], [0.0225, y + hh]] : [[0.0238, y], [0.0238, y + hh]], pick(d, 24, 10), { crease: 60 }).at({ z: -0.21 });
  out.add('bulb-red', lens(topY + 0.026, 0.044));
  out.add('chrome', lathe([[0.0235, topY + 0.07], [0.0262, topY + 0.071], [0.0262, topY + 0.075], [0.0235, topY + 0.076]], pick(d, 24, 10)).at({ z: -0.21 }));
  out.add('bulb-soft', lens(topY + 0.076, 0.044));
  out.add('chrome', lathe([[0.0262, topY + 0.12], [0.027, topY + 0.123], [0.022, topY + 0.13], [0.01, topY + 0.135], [0, topY + 0.136]], pick(d, 24, 10)).at({ z: -0.21 }));
  return out.shade({ rays: pick(d, 72, 40), reach: 0.22, least: 0.4, power: 0.85, skip: ['bulb-soft', 'bulb-red'] });
}

// --- the online lounge's desk ------------------------------------------------------------------------

/** A keyboard, `w` by `deep`, its keys in five rows, each cap dished and tapered; flat on y = 0. */
function keyboard(out, d, w, deep, at) {
  out.add('plastic', at(box(w, 0.013, deep, 0.004).at({ y: 0.0065 })), 0.9);
  const rows = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1],
    [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 1],
    [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25, 1],
    [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75, 1, 1],
    [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1],
  ];
  const unit = (w - 0.02) / 16;
  const pitch = (deep - 0.018) / 5;
  rows.forEach((row, j) => {
    const z = -deep / 2 + 0.009 + (j + 0.5) * pitch;
    if (!d) return out.add('plastic', at(box(w - 0.024, 0.008, pitch - 0.004, 0).at({ y: 0.0165, z })), 1.7);
    let x = -w / 2 + 0.01;
    for (const [i, k] of row.entries()) {
      const cx = x + (k * unit) / 2;
      const [a, b] = [(k * unit) / 2 - 0.0011, pitch / 2 - 0.0011];
      const [e, y0, y1] = [0.0022, 0.0128, 0.0208];
      const s = new Soup();
      const lo = [[-a, b], [a, b], [a, -b], [-a, -b]];
      const hi = [[-a + e, b - e], [a - e, b - e], [a - e, -b + e], [-a + e, -b + e]];
      const T = [[0, 0], [0.02, 0], [0.02, 0.01], [0, 0.01]];
      for (let q = 0; q < 4; q++) {
        const r = (q + 1) % 4;
        s.quad([cx + lo[q][0], y0, z + lo[q][1]], [cx + lo[r][0], y0, z + lo[r][1]], [cx + hi[r][0], y1, z + hi[r][1]], [cx + hi[q][0], y1, z + hi[q][1]], ...T);
      }
      s.quad(...hi.map(([p, q]) => [cx + p, y1, z + q]), ...T);
      s.crease = 20;
      // (the letters a shade lighter than the keys round them)
      out.add('plastic', at(s), k > 1 && k < 6 || i === row.length - 1 ? 1.35 : 2.1);
      x += k * unit;
    }
  });
}

/**
 * A gaming desk with its computer (the station's frame, the player at +z): the game hangs its picture
 * on the monitor and its light under the edge, round the mat and inside the tower.
 */
export function onlineDesk(name, { top, deskZ, screen, w, deep }, { d }) {
  const out = new Piece(name);
  const at = (s) => s.at({ z: deskZ });
  // the top: a thick slab, its front edge falling away under the wrists
  const plan = (i) => rectPlan(w - i * 2, deep - i * 2, Math.max(0.006, 0.05 - i), pick(d, 5, 2), 1)(0);
  out.add('graphite', at(loft(plan, d
    ? [[0.03, top - 0.036], [0.006, top - 0.034], [0.001, top - 0.028], [0, top - 0.018], [0.003, top - 0.009], [0.012, top - 0.002], [0.026, top]]
    : [[0.02, top - 0.036], [0, top - 0.02], [0.02, top]], { rings: 1, bottom: true })));
  // sled legs: a foot, a leaning post, an arm under the top, with a gusset at each joint
  for (const e of [-1, 1]) {
    const x = e * (w / 2 - 0.085);
    const beam = (a, b, r = [0.05, 0.03]) => out.add('steel', at(sweep([a, b], () => roundRect(r[0], r[1], 0.006, pick(d, 2, 1)), { fixed: true, up: [1, 0, 0] })), 0.62);
    beam([x, 0.028, -deep / 2 + 0.04], [x, 0.028, deep / 2 - 0.09], [0.026, 0.05]);
    beam([x, 0.03, -0.02], [x, top - 0.05, -0.13], [0.075, 0.036]);
    beam([x, top - 0.052, -deep / 2 + 0.06], [x, top - 0.052, deep / 2 - 0.08], [0.028, 0.044]);
    for (const z of [-deep / 2 + 0.07, deep / 2 - 0.12]) out.add('plastic', at(lathe([[0.022, 0], [0.024, 0.004], [0.02, 0.016]], pick(d, 12, 6)).at({ x, z })));
  }
  // the modesty panel, folded steel with a row of slots, and the cable tray behind it
  out.add('steel', at(box(w - 0.22, 0.3, 0.012, 0.004).at({ y: top - 0.2, z: -deep / 2 + 0.09 })), 0.4);
  if (d) for (let i = 0; i < 3; i++) out.add('plastic', at(box(w - 0.42, 0.012, 0.003, 0.001).at({ y: top - 0.27 + i * 0.03, z: -deep / 2 + 0.0965 })), 0.4);

  // --- the monitor: a thin panel, a shallow hump behind it, a round neck on a swept foot
  const S = (s) => s.at({ y: screen.y, z: screen.z });
  const [sw, sh] = [screen.w, screen.h];
  const face = 0.0125;
  out.add('plastic', S(frame(sw, sh, d ? [[-0.006, face], [0, face], [0.001, face + 0.0052], [0.006, face + 0.0058], [0.009, face + 0.003], [0.0098, face - 0.003], [0.0098, -0.008], [0.006, -0.012]] : [[-0.006, face], [0.001, face + 0.0052], [0.0098, face], [0.0098, -0.01]], { r: 0.003, n: pick(d, 2, 1) })), 0.9);
  out.add('plastic', S(loft(rectPlan(sw + 0.012, sh + 0.012, 0.006, pick(d, 2, 1), 1), d ? [[0, 0.012], [0.03, 0.018], [0.1, 0.028], [0.104, 0.034]] : [[0, 0.012], [0.1, 0.03]], { rings: 1 }).at({ rx: -Math.PI / 2 })), 1.2);
  // (the picture's own back, so nothing shows through round it)
  out.add('plastic', S(loft(rectPlan(sw, sh, 0.003, 1, 1), [[0, 0]], { rings: 1 }).at({ rx: Math.PI / 2 }).at({ z: face })), 0.3);
  const nz = screen.z - 0.052;
  out.add('steel', rod([0, top + 0.012, nz], [0, screen.y - 0.02, nz], 0.019, pick(d, 16, 6)), 0.7);
  out.add('steel', rod([0, screen.y, nz - 0.004], [0, screen.y, screen.z - 0.032], 0.034, pick(d, 18, 8)), 0.55);
  for (const e of [-1, 1]) out.add('steel', sweep(d ? [[0, top + 0.009, nz], [e * 0.05, top + 0.0085, nz + 0.03], [e * 0.13, top + 0.007, nz + 0.1], [e * 0.17, top + 0.006, nz + 0.145]] : [[0, top + 0.009, nz], [e * 0.17, top + 0.006, nz + 0.145]], (t) => roundRect(lerp(0.05, 0.022, t), lerp(0.016, 0.009, t), 0.004, 1), { fixed: true, up: [0, 1, 0] }), 0.62);

  // --- the mat, keyboard, mouse, and a headset on its stand
  const mat = [0.02, 0.86, 0.29];
  out.add('plastic', loft(rectPlan(mat[1], mat[2], 0.014, pick(d, 4, 1), 1), [[0, top + 0.0005], [0, top + 0.0032], [0.001, top + 0.004]], { rings: 1 }).at({ x: mat[0], z: -0.115 }), 0.62);
  keyboard(out, d, 0.4, 0.132, (s) => s.at({ rx: 0.05, x: -0.08, y: top + 0.0075, z: -0.08 }));
  const mouse = grid(pick(d, 18, 8), pick(d, 9, 4), (u, v) => {
    const a = u * TAU;
    const b = v * Math.PI * 0.5;
    const r = Math.cos(b) ** 0.62;
    const [mx, mz] = [Math.sin(a) * 0.031 * r, Math.cos(a) * 0.056 * r];
    return [mx * (1 - 0.1 * smooth(-0.02, 0.05, -mz)), Math.sin(b) * (0.036 - 0.006 * smooth(0, 0.056, Math.abs(mz + 0.01))) , mz];
  });
  mouse.crease = 70;
  const M = (s) => s.at({ x: 0.31, y: top + 0.0042, z: -0.075 });
  out.add('plastic', M(mouse.outward()), 1.25);
  if (d) {
    out.add('plastic', M(box(0.0012, 0.004, 0.044, 0).at({ y: 0.0335, z: -0.026, rx: -0.13 })), 0.25);
    out.add('steel', M(lathe([[0.0085, -0.0035], [0.0095, -0.002], [0.0095, 0.002], [0.0085, 0.0035]], 14).at({ rz: Math.PI / 2, y: 0.0285, z: -0.027 })), 0.7);
    // the headset: a band over a post, a cup hung at each end of it
    const hx = -0.46;
    const hz = -0.4;
    out.add('steel', lathe([[0.05, 0], [0.052, 0.004], [0.046, 0.009], [0.012, 0.012], [0.008, 0.02], [0.008, 0.236], [0.012, 0.24], [0, 0.243]], 20).at({ x: hx, y: top, z: hz }), 0.62);
    const arc = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return [hx - Math.cos(a) * 0.075, top + 0.165 + Math.sin(a) * 0.09, hz]; });
    out.add('plastic', sweep(arc, () => roundRect(0.034, 0.012, 0.004, 1), { fixed: true, up: [0, 0, 1] }), 1.3);
    for (const e of [-1, 1]) {
      out.add('plastic', lathe([[0.036, 0], [0.042, 0.004], [0.042, 0.018], [0.036, 0.026], [0.02, 0.03], [0, 0.03]], 18).at({ rz: -e * Math.PI / 2, x: hx + e * 0.066, y: top + 0.135, z: hz }), 1.1);
      out.add('leather-black', lathe([[0.022, 0.004], [0.028, -0.008], [0.036, -0.012], [0.041, -0.006], [0.041, 0.002]], 18, { crease: 60 }).flip().outward().at({ rz: -e * Math.PI / 2, x: hx + e * 0.066, y: top + 0.135, z: hz }));
    }
  }

  // --- the tower under the desk: a steel case, a mesh front between two bars, vents on its top
  const T = (s) => s.at({ x: w / 2 - 0.25, z: deskZ - 0.03 });
  const [tw, th, td] = [0.19, 0.4, 0.38];
  out.add('graphite', T(box(tw, th, td, 0.006).at({ y: th / 2 + 0.018 })), 0.8);
  for (const z of [-0.14, 0.14]) out.add('plastic', T(box(tw - 0.03, 0.02, 0.03, 0.003).at({ y: 0.01, z })));
  if (d) {
    out.add('plastic', T(box(tw - 0.06, th - 0.05, 0.004, 0.001).at({ y: th / 2 + 0.018, z: td / 2 + 0.001 })), 0.5);
    for (let i = 0; i < 9; i++) out.add('plastic', T(box(tw - 0.066, 0.006, 0.005, 0.001).at({ y: 0.07 + i * 0.037, z: td / 2 + 0.004 })), 1.5);
  }
  return out.shade({ rays: pick(d, 60, 36), reach: 0.22, least: 0.4, power: 0.85 });
}

// --- the pachinko machine's trays --------------------------------------------------------------------

/** The front below a pachinko board: the ball tray with its rolled chrome lip, the button, the lower tray, the speakers and the handle's housing. */
export function pachinkoTrays(name, { w, y0, knob }, { d }) {
  const out = new Piece(name);
  // the apron they hang on
  out.add('pearl', loft((i) => rectPlan(w - i * 2, 0.19 - i * 2, Math.max(0.004, 0.02 - i), pick(d, 3, 1), 1)(0), d ? [[0.012, 0.004], [0.003, 0.007], [0, 0.014], [0, 0.112], [0.004, 0.12], [0.014, 0.124]] : [[0.006, 0.004], [0, 0.014], [0, 0.112], [0.012, 0.124]], { rings: 1 }).at({ rx: Math.PI / 2 }).at({ y: y0 + 0.083, z: -0.012 }));
  const front = 0.1125;
  // a dish hung on the apron: its plan bows out in front, and it's open at the top
  const dish = (dw, reach, cx, rim, deep, tint) => {
    const zb = front - 0.012;
    const plan = (o) => rectPlan(dw + o * 2, reach + 0.012 + o * 2, Math.max(0.004, 0.034 + o), pick(d, 6, 2), pick(d, 6, 2))(0).map(([x, z]) => {
      const k = clamp((z + (reach + 0.012) / 2) / (reach + 0.012));
      return [cx + x, zb + (reach + 0.012) / 2 + z + k * 0.014 * Math.cos((x / dw) * Math.PI * 0.94)];
    });
    out.add('pearl', band(plan, d
      ? [[-0.05, rim - deep], [-0.026, rim - deep + 0.004], [-0.01, rim - deep + 0.014], [-0.002, rim - deep + 0.028], [0, rim - 0.02], [-0.001, rim - 0.009]]
      : [[-0.05, rim - deep], [-0.012, rim - deep + 0.012], [0, rim - 0.02], [-0.001, rim - 0.009]], 50), tint);
    out.add('pearl', lid(plan(-0.049), rim - deep + 0.0002, false), 0.7);
    out.add('chrome', band(plan, d ? [[-0.002, rim - 0.0092], [0.0024, rim - 0.008], [0.0034, rim - 0.004], [0.001, rim - 0.0006], [-0.004, rim], [-0.0085, rim - 0.001], [-0.01, rim - 0.004]] : [[-0.002, rim - 0.0092], [0.003, rim - 0.004], [-0.0085, rim - 0.001], [-0.01, rim - 0.004]], 60));
    out.add('pearl', band(plan, [[-0.0095, rim - 0.0035], [-0.012, rim - Math.min(deep - 0.012, 0.0155)]], 60), 0.8);
    out.add('pearl', lid(plan(-0.0118), rim - Math.min(deep - 0.012, 0.0155)), 0.72);
  };
  dish(w - 0.03, 0.098, 0, y0 + 0.2505, 0.064, 1);
  dish(0.36, 0.088, -0.08, y0 + 0.098, 0.05, 1);
  // speakers between the two trays, either side of the push button
  for (const x of [-0.2, 0.0]) {
    const at = (s) => s.at({ rx: Math.PI / 2, x, y: y0 + 0.145, z: front - 0.0005 });
    out.add('chrome', at(lathe([[0.034, 0], [0.035, 0.003], [0.032, 0.0045], [0.029, 0.0026]], pick(d, 24, 10))));
    out.add('plastic', at(lathe([[0.0295, 0.0027], [0, 0.0027]], pick(d, 24, 10))), 0.6);
    if (d) for (let r = 0.006; r < 0.028; r += 0.0072) out.add('plastic', at(lathe([[r, 0.0027], [r + 0.001, 0.0045], [r + 0.003, 0.0045], [r + 0.004, 0.0027]], 20)), 1.6);
  }
  const push = (s) => s.at({ rx: Math.PI / 2, x: -0.1, y: y0 + 0.145, z: front - 0.0005 });
  out.add('chrome', push(lathe([[0.03, 0], [0.032, 0.004], [0.03, 0.009], [0.026, 0.01]], pick(d, 24, 10))));
  out.add('lacquer-red', push(lathe(d ? [[0.026, 0.008], [0.026, 0.014], [0.022, 0.019], [0.012, 0.022], [0, 0.0228]] : [[0.026, 0.008], [0.022, 0.019], [0, 0.0228]], pick(d, 24, 10), { crease: 60 })));
  // the handle's housing, a turned boss out to the plate the knob sits on
  out.add('pearl', lathe(d ? [[0.062, 0], [0.06, 0.012], [0.05, 0.03], [0.044, 0.05], [0.043, 0.074], [0.04, 0.0775]] : [[0.062, 0], [0.045, 0.045], [0.04, 0.0775]], pick(d, 28, 12)).at({ rx: Math.PI / 2, x: knob.x, y: knob.y, z: front - 0.0005 }));
  out.add('chrome', lathe([[0.0405, 0], [0.044, 0.002], [0.044, 0.0085], [0.041, 0.0115], [0.03, 0.012], [0, 0.012]], pick(d, 28, 12)).at({ rx: Math.PI / 2, x: knob.x, y: knob.y, z: knob.z - 0.027 }));
  return out.shade({ rays: pick(d, 64, 36), reach: 0.16, least: 0.45, power: 0.85, floor: false });
}
