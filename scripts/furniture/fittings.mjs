// The house's fittings: the panelled fronts of its counters (a bay at a time, stood side by side along
// the bar, the bank and the shop: client world/decor.ts) and the fountain in the gaming hall.

import { fielded } from './gaming.mjs';
import { Piece, Soup, TAU, box, grid, lathe, lerp, smooth, tacks } from './kit.mjs';
import { run } from './stations.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);

/** A console bracket's half, `t` thick from x = 0 toward +x, `deep` out at its top, `h` high, hung from y = 0. */
function bracket(t, h, deep, d) {
  const n = pick(d, 12, 4);
  // an S from the wall at its foot out to the shelf it carries
  const line = Array.from({ length: n + 1 }, (_, i) => {
    const k = i / n;
    return [0.006 + (deep - 0.006) * (0.32 * Math.sin(k * Math.PI * 1.5 - 0.35) * (1 - k) + smooth(0.15, 1, k)), -h + h * k];
  }).map(([z, y]) => [Math.max(0.006, z), y]);
  const s = new Soup();
  s.crease = 40;
  for (let i = 0; i < n; i++) {
    const [[z0, y0], [z1, y1]] = [line[i], line[i + 1]];
    s.quad([0, y0, z0], [t, y0, z0], [t, y1, z1], [0, y1, z1], [y0, 0], [y0, t], [y1, t], [y1, 0]);
    // its cheek
    s.quad([t, y0, z0], [t, y0, 0], [t, y1, 0], [t, y1, z1], [y0, z0], [y0, 0], [y1, 0], [y1, z1]);
  }
  return s;
}

/**
 * One bay of a counter's front, w wide and h high, its back on z = 0 facing +z: a plinth, a raised and
 * fielded panel in its frame, half a pilaster down each side (the next bay brings the other half), a
 * cornice under the top; `corbel` > 0 hangs brackets that far out under a top that overhangs.
 */
export function counterBay(name, { w, h, corbel = 0, lip = 0.04 }, { d }) {
  const out = new Piece(name);
  out.add('mahogany', run(w, d
    ? [[0.03, 0], [0.034, 0.004], [0.034, 0.1], [0.028, 0.112], [0.018, 0.118], [0.014, 0.13], [0.004, 0.138]]
    : [[0.034, 0], [0.034, 0.1], [0.004, 0.138]]));
  out.add('gilt', run(w, [[0.0335, 0.05], [0.0366, 0.051], [0.0366, 0.06], [0.0335, 0.061]], 30));
  // the frame: rails above and below the panel, half a stile each side
  const [y0, y1] = [0.13, h - 0.09];
  const t = 0.052;
  out.add('mahogany', run(w, [[0.004, y1 - 0.055], [0.016, y1 - 0.052], [0.016, y1]]), 0.94);
  out.add('mahogany', run(w, [[0.016, y0], [0.016, y0 + 0.05], [0.004, y0 + 0.054]]), 0.94);
  for (const e of [-1, 1]) {
    out.add('mahogany', box(t, y1 - y0 + 0.004, 0.026, d ? 0.004 : 0).at({ x: e * (w / 2 - t / 2), y: (y0 + y1) / 2, z: 0.012 }).shiftUv(e * 0.2, 0.1), 0.88);
    if (d) out.add('gilt', tacks([[e * (w / 2 - 0.026), y0 + 0.07, 0.0246], [e * (w / 2 - 0.026), y1 - (corbel ? 0.25 : 0.07), 0.0246]], 0.085, 0.0058, () => [0, 0, 1], false, 7));
  }
  const pw = w - t * 2 - 0.018;
  const ph = y1 - y0 - 0.13;
  out.add('mahogany', grid(1, 1, (u, v) => [(u - 0.5) * (w - t * 2), lerp(y0 + 0.05, y1 - 0.05, v), 0.0042]), 0.8);
  out.add('mahogany', fielded(pw, ph, d).at({ y: (y0 + y1) / 2, z: 0.0055 }));
  // the cornice, a gilt bead in it
  out.add('mahogany', run(w, d
    ? [[0.016, y1 - 0.001], [0.022, y1 + 0.002], [0.022, y1 + 0.03], [0.026, y1 + 0.04], [lip * 0.8, y1 + 0.056], [lip, y1 + 0.07], [lip, h]]
    : [[0.022, y1], [0.022, y1 + 0.03], [lip, y1 + 0.07], [lip, h]]));
  out.add('gilt', run(w, [[0.0215, y1 + 0.012], [0.0246, y1 + 0.013], [0.0246, y1 + 0.02], [0.0215, y1 + 0.021]], 30));
  if (corbel) for (const e of [-1, 1]) {
    const half = bracket(0.034, 0.19, corbel, d);
    out.add('mahogany', (e < 0 ? half : half.mirror()).at({ x: (e * w) / 2, y: h, z: 0.016 }), 0.95);
  }
  return out.shade({ rays: pick(d, 72, 40), reach: 0.2, least: 0.4, power: 0.85, floor: true });
}

/** A turned shape whose radius swells and dips `n` times round it, by amp(v) at height share v. */
function lobed(profile, n, amp, per, { crease = 50, grain = 1 } = {}) {
  const run = [0];
  for (let j = 1; j < profile.length; j++) run.push(run[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  const total = run[run.length - 1];
  const vs = run.map((r) => r / total);
  const s = grid(1, 1, (u, v) => {
    let j = 1;
    while (j < vs.length - 1 && vs[j] < v - 1e-9) j++;
    const k = (v - vs[j - 1]) / (vs[j] - vs[j - 1] || 1);
    const r = lerp(profile[j - 1][0], profile[j][0], k);
    const a = u * TAU;
    const rr = r + amp(v) * (Math.abs(Math.sin((a * n) / 2)) * 2 - 1);
    return [Math.sin(a) * rr, lerp(profile[j - 1][1], profile[j][1], k), Math.cos(a) * rr];
  }, { us: Array.from({ length: n * per + 1 }, (_, i) => i / (n * per)), vs, uv: (u, v) => [u * TAU * grain, v * total] });
  s.crease = crease;
  return s;
}

/**
 * The fountain, its middle at the origin (the sizes are the layout's FOUNTAIN): a gadrooned basin with
 * a rolled rim, a reeded baluster, two scalloped bowls and a gilt pine cone. The water is the game's.
 */
export function fountain(name, F, { d }) {
  const out = new Piece(name);
  const { r: R, rim, mid, top, crown } = F;
  const seg = pick(d, 72, 32);
  const stone = 'stone';
  // the basin: a stepped foot, a belly of gadroons, the rolled rim, down inside to its floor
  out.add(stone, lathe(d
    ? [[R + 0.05, 0], [R + 0.06, 0.008], [R + 0.06, 0.05], [R + 0.052, 0.062], [R + 0.03, 0.068], [R + 0.026, 0.082], [R + 0.008, 0.094], [R - 0.05, 0.098]]
    : [[R + 0.06, 0], [R + 0.06, 0.05], [R + 0.008, 0.094], [R - 0.05, 0.098]], seg, { crease: 40 }));
  const belly = [[R - 0.03, 0.092], [R + 0.004, 0.13], [R + 0.016, 0.2], [R + 0.012, 0.28], [R - 0.012, 0.35], [R - 0.04, 0.392]];
  out.add(stone, lobed(belly, 40, (v) => (d ? 0.018 : 0.012) * Math.sin(Math.PI * Math.min(1, Math.max(0.02, v))) ** 0.5, pick(d, 5, 2)));
  out.add(stone, lathe(d
    ? [[R - 0.045, 0.388], [R - 0.02, 0.396], [R - 0.016, 0.41], [R + 0.004, 0.424], [R + 0.03, 0.434], [R + 0.044, 0.452], [R + 0.044, 0.472], [R + 0.03, 0.492], [R + 0.004, rim], [R - 0.1, rim], [R - 0.126, 0.492], [R - 0.14, 0.474], [R - 0.142, 0.12]]
    : [[R - 0.045, 0.388], [R + 0.03, 0.434], [R + 0.044, 0.462], [R + 0.004, rim], [R - 0.1, rim], [R - 0.14, 0.474], [R - 0.142, 0.12]], seg, { crease: 40 }));
  out.add('gilt', lathe([[R - 0.0165, 0.4], [R - 0.008, 0.403], [R - 0.008, 0.409], [R - 0.0165, 0.412]], seg, { crease: 30 }));
  // the baluster: reeded, a turned knop at its waist
  const col = pick(d, 36, 14);
  out.add(stone, lathe(d
    ? [[0.36, 0.118], [0.36, 0.15], [0.34, 0.17], [0.28, 0.18], [0.262, 0.2], [0.262, 0.215], [0.2, 0.25]]
    : [[0.36, 0.118], [0.34, 0.17], [0.2, 0.25]], col, { crease: 40 }));
  out.add(stone, lobed([[0.2, 0.248], [0.226, 0.3], [0.222, 0.38], [0.18, 0.48], [0.136, 0.57], [0.118, 0.64]], 14, (v) => 0.009 * Math.min(1, Math.min(v, 1 - v) * 9), pick(d, 5, 2)));
  out.add(stone, lathe(d
    ? [[0.116, 0.638], [0.15, 0.648], [0.164, 0.668], [0.15, 0.69], [0.122, 0.7], [0.118, 0.72], [0.13, 0.76], [0.17, 0.8], [0.19, 0.83]]
    : [[0.116, 0.638], [0.164, 0.668], [0.12, 0.7], [0.19, 0.83]], col, { crease: 40 }));
  // a bowl: gadroons underneath, a scalloped lip, the shallow inside
  const bowl = (B, foot, n) => {
    const { r, y } = B;
    const h = r * 0.36;
    const under = [[foot, y - h], [r * 0.5, y - h * 0.9], [r * 0.74, y - h * 0.68], [r * 0.9, y - h * 0.4], [r * 0.975, y - h * 0.14], [r * 1.02, y - 0.012]];
    const wave = r * 0.017;
    out.add(stone, lobed(under, n, (v) => wave * smooth(0.12, 0.9, v), pick(d, 5, 2)));
    out.add(stone, lobed([[r * 1.02, y - 0.013], [r * 1.026, y - 0.003], [r * 1.012, y + 0.003], [r - 0.05, y - 0.004], [r - 0.075, y - 0.03], [r - 0.09, y - 0.07]], n, (v) => wave * (1 - smooth(0.2, 1, v)), pick(d, 5, 2)));
    out.add(stone, lathe([[r - 0.088, y - 0.068], [r * 0.4, y - h * 0.62], [0, y - h * 0.68]], pick(d, 40, 16), { crease: 40 }), 0.75);
  };
  bowl(mid, 0.188, 24);
  out.add(stone, lathe(d
    ? [[0.15, mid.y - 0.14], [0.15, mid.y - 0.02], [0.13, mid.y + 0.01], [0.1, mid.y + 0.03], [0.092, mid.y + 0.06]]
    : [[0.15, mid.y - 0.14], [0.092, mid.y + 0.04]], col, { crease: 40 }));
  out.add(stone, lobed([[0.092, mid.y + 0.058], [0.112, mid.y + 0.12], [0.104, mid.y + 0.2], [0.078, mid.y + 0.29], [0.07, mid.y + 0.33]], 12, (v) => 0.005 * Math.min(1, Math.min(v, 1 - v) * 9), pick(d, 5, 2)));
  out.add(stone, lathe([[0.07, mid.y + 0.328], [0.092, mid.y + 0.34], [0.098, mid.y + 0.355], [0.08, mid.y + 0.37], [0.082, mid.y + 0.4], [0.1, top.y - 0.13]], col, { crease: 40 }));
  bowl(top, 0.098, 16);
  // the pine cone: scales in a spiral, on a gilt cup
  const y0 = top.y - 0.03;
  out.add('gilt', lathe(d
    ? [[0.05, y0], [0.05, y0 + 0.07], [0.034, y0 + 0.09], [0.03, y0 + 0.13], [0.06, y0 + 0.15], [0.074, y0 + 0.17], [0.066, y0 + 0.182], [0.05, y0 + 0.184]]
    : [[0.05, y0], [0.03, y0 + 0.12], [0.074, y0 + 0.17], [0.05, y0 + 0.184]], pick(d, 24, 10), { crease: 45 }));
  const [c0, c1] = [y0 + 0.182, crown];
  const rows = pick(d, 28, 10);
  const round = pick(d, 40, 16);
  const cone = grid(round, rows, (u, v) => {
    const a = u * TAU;
    const body = 0.098 * Math.sin(Math.PI * Math.min(1, 0.16 + v * 0.84)) ** 0.62;
    const scale = Math.abs(Math.sin((a * 10 + v * 24) / 2)) * Math.abs(Math.sin((a * 10 - v * 24) / 2));
    const k = Math.max(0, body * (0.86 + 0.2 * scale));
    return [Math.sin(a) * k, lerp(c0, c1, v), Math.cos(a) * k];
  });
  cone.crease = 60;
  out.add('brass', cone);
  return out.shade({ rays: pick(d, 72, 40), reach: 0.3, least: 0.34, power: 0.95 });
}
