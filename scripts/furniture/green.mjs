// The palm: a feather palm of the kind that stands in lobbies, every leaflet its own folded blade
// on an arching frond, so it holds up from right under it. A metre tall as built (props.ts scales
// it), its fronds inside what the plan allows them (layout.ts LEAVES.palm).

import { Piece, Soup, curve, lerp, rng, sweep, circle, tube, vec, smooth } from './kit.mjs';

const { sub, add, mul, cross, unit } = vec;

/** An sRGB colour as the linear one vertex colours are kept in. */
export const linear = (hex) => [1, 3, 5].map((i) => ((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))(parseInt(hex.slice(i, i + 2), 16) / 255));

const R = 0.62;
const LOW = 0.4;

export function palm(name, { d }) {
  const out = new Piece(name);
  const rnd = rng(77);
  // the trunk: a slender grey stem, ringed where each old frond came away, leaning a hair
  const crown = [0.012, 0.6, -0.008];
  const line = curve([[0, -0.03, 0], [0.006, 0.12, 0.004], [-0.004, 0.32, 0.006], [0.004, 0.48, 0], crown], d ? 9 : 2);
  const rings = 24;
  const trunk = sweep(line, (t) => circle(lerp(0.027, 0.0165, Math.sqrt(t)) * (1 + (d ? 0.07 * (((t * rings) % 1) < 0.35 ? 1 : 0) : 0)) * (t < 0.06 ? 1.25 - t * 4 : 1), d ? 10 : 6), { crease: 60 });
  const grey = linear('#8d8069');
  const green = linear('#6d7a4a');
  out.add('bark', trunk.paint(([, y]) => grey.map((v, i) => lerp(v, green[i], smooth(0.4, 0.6, y)))));
  // the crownshaft: the young fronds' sheaths wrapped round each other
  out.add('frond', sweep(curve([[crown[0], 0.52, crown[2]], [crown[0], 0.57, crown[2]], [crown[0], 0.65, crown[2]], [crown[0], 0.7, crown[2]]], d ? 3 : 1), (t) => circle(lerp(0.024, 0.009, t ** 1.4) + 0.006 * Math.sin(t * Math.PI), d ? 9 : 5), { crease: 60 }).paint(() => linear('#647747')));

  const fronds = d ? 17 : 11;
  const pairs = d ? 25 : 13;
  const dark = linear('#23391d');
  const mid = linear('#46602f');
  const tip = linear('#8f8a4c');
  for (let f = 0; f < fronds; f++) {
    // older fronds hang low and wide, the young ones stand up out of the middle
    const age = f / (fronds - 1);
    const turn = f * 2.39996 + (rnd() - 0.5) * 0.7;
    const dir = [Math.sin(turn), 0, Math.cos(turn)];
    const reach = lerp(0.2, R - 0.035, smooth(-0.05, 0.75, age)) * lerp(0.72, 1, rnd());
    const peak = lerp(0.95, 0.72, age ** 1.1) - (rnd() - 0.3) * 0.09;
    const end = lerp(0.93, LOW + 0.045, age ** 1.25) + (rnd() - 0.4) * 0.12;
    // each hangs a little to one side of its own line
    const veer = (rnd() - 0.5) * 0.3;
    const yaw = [Math.cos(turn), 0, -Math.sin(turn)];
    const off = (k) => mul(yaw, veer * reach * k * k);
    const from = add(crown, [dir[0] * 0.008, lerp(0.09, 0.02, age), dir[2] * 0.008]);
    const path = curve([from, add([dir[0] * reach * 0.2, lerp(from[1], peak, 0.72), dir[2] * reach * 0.2], [crown[0], 0, crown[2]]), add([dir[0] * reach * 0.55, peak, dir[2] * reach * 0.55], off(0.55)), add([dir[0] * reach * 0.86, lerp(peak, end, 0.5), dir[2] * reach * 0.86], off(0.86)), add([dir[0] * reach * 0.98, end, dir[2] * reach * 0.98], off(1))], d ? 5 : 2);
    out.add('frond', tube(path, (t) => lerp(0.0062, 0.0011, t ** 0.7), d ? 5 : 3, { caps: false }).paint(([x, , z]) => { const k = Math.hypot(x, z) / R; return linear('#8a9a4c').map((v, i) => lerp(v, mid[i], k)); }));

    const run = [0];
    for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(...sub(path[i], path[i - 1])));
    const total = run[run.length - 1];
    const at = (t) => {
      const s = t * total;
      let i = 1;
      while (i < path.length - 1 && run[i] < s) i++;
      const k = (s - run[i - 1]) / (run[i] - run[i - 1]);
      return { p: path[i - 1].map((v, j) => lerp(v, path[i][j], k)), dir: unit(sub(path[i], path[i - 1])) };
    };
    const blade = new Soup();
    blade.crease = 30;
    blade.c = [];
    const shade = 0.7 + rnd() * 0.45;
    for (let k = 0; k < pairs; k++) {
      const t = lerp(0.2, 0.995, (k + 0.5) / pairs);
      for (const side of [-1, 1]) {
        const { p, dir: along } = at(Math.min(1, t + (side > 0 ? 0.012 : 0)));
        const flat = unit(cross(along, [0, 1, 0]));
        const over = unit(cross(flat, along));
        // longest a third of the way out, short at both ends; swept forward, more so near the tip
        const long = (0.235 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)) ** 0.8 + 0.025) * lerp(0.75, 1, reach / R) * (0.92 + rnd() * 0.16);
        const sweepF = lerp(0.35, 1.3, t ** 1.6) + (rnd() - 0.5) * 0.12;
        const lift = 0.28 + (rnd() - 0.5) * 0.25;
        const out1 = unit(add(add(mul(flat, side), mul(along, sweepF)), mul(over, lift)));
        const wide = (d ? 0.0092 : 0.017) * (0.85 + rnd() * 0.3) * lerp(1, 0.7, t);
        const steps = d ? [0, 0.3, 0.68, 1] : [0, 0.5, 1];
        // how far it droops by its own weight, most at the tip
        const droop = (0.3 + rnd() * 0.45 + 0.25 * age) * long;
        const mids = steps.map((s) => add(p, add(mul(out1, long * s), [0, -droop * s * s, 0])));
        const across = unit(cross(out1, over));
        const w = steps.map((s) => wide * (s === 0 ? 0.45 : s === 1 ? 0 : Math.sin(Math.PI * (0.28 + s * 0.62)) ** 0.7));
        const fold = steps.map((_, i) => w[i] * 0.55);
        const L = mids.map((m, i) => add(m, add(mul(across, w[i]), mul(over, fold[i]))));
        const Q = mids.map((m, i) => add(m, add(mul(across, -w[i]), mul(over, fold[i]))));
        const tone = shade * (0.8 + rnd() * 0.35);
        const col = (s, edge) => {
          const base = dark.map((v, i) => lerp(v, mid[i], edge ? 0.35 : 0.75));
          const dry = smooth(0.82, 1.02, s) * 0.6 * age;
          return base.map((v, i) => Math.min(1, lerp(v, tip[i], dry) * tone));
        };
        const put = (a, b, c, ca, cb, cc) => {
          const n0 = blade.p.length;
          blade.tri(a, b, c, [0, 0], [0, 0], [0, 0]);
          if (blade.p.length > n0) blade.c.push(...ca, ...cb, ...cc);
        };
        for (let i = 0; i + 1 < steps.length; i++) {
          const [s0, s1] = [steps[i], steps[i + 1]];
          for (const [E, e] of [[L, 1], [Q, -1]]) {
            const quad = [mids[i], E[i], E[i + 1], mids[i + 1]];
            const cs = [col(s0, 0), col(s0, 1), col(s1, 1), col(s1, 0)];
            const order = e > 0 ? [0, 1, 2, 3] : [0, 3, 2, 1];
            const [a, b, c, g] = order.map((o) => quad[o]);
            const [ca, cb, cc, cg] = order.map((o) => cs[o]);
            put(a, b, c, ca, cb, cc);
            put(a, c, g, ca, cc, cg);
          }
        }
      }
    }
    // every blade's lit side is its upper one
    if (blade.count) {
      const n = blade.normals();
      let up = 0;
      for (let i = 1; i < n.length; i += 3) up += n[i];
      if (up < 0) {
        blade.flip();
        blade.n = blade.n.map((v) => -v);
      }
    }
    // kept inside the plan's round, whatever the droop made of it
    out.add('frond', clampRound(blade));
  }
  return out.shade({ reach: 0.35, rays: d ? 40 : 24, least: 0.34, power: 0.9, floor: false });
}

function clampRound(s) {
  for (let i = 0; i < s.p.length; i += 3) {
    const r = Math.hypot(s.p[i], s.p[i + 2]);
    if (r > R) {
      s.p[i] *= R / r;
      s.p[i + 2] *= R / r;
    }
    s.p[i + 1] = Math.min(1, Math.max(LOW, s.p[i + 1]));
  }
  return s;
}
