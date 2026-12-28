// The women's staff waistcoat. No Rocketbox woman wears one over long sleeves, so it is cut from
// the shirt she does wear: the triangles inside the waistcoat's outline are lifted a few
// millimetres off the shirt, its edge turned in, and its cloth, seams, buttons and pockets drawn on
// the part of the shirt's texture it covers.

import { raster } from './raster.mjs';
import { REGION } from './texture.mjs';

const LIFT = 0.006;

/** How far inside the waistcoat's outline a point of the shirt is (metres; the body at rest). */
export function inside(x, y, front) {
  const a = Math.abs(x);
  // the armhole: narrow over the shoulder, out to the side seam under the arm
  const arm = y > 1.36 ? 0.128 : y > 1.25 ? 0.128 + ((1.36 - y) / 0.11) * 0.047 : 0.21;
  // the V at the front, and the back up to the collar
  const neck = front ? a - Math.max(-0.01, ((y - 1.215) / 0.2) * 0.088) : 1.418 - y;
  return Math.min(arm - a, neck);
}

/** Lift the waistcoat off the shirt: returns the part with it added (and what it hides taken out). */
export function cut(p, isl, island) {
  const out = { ...p, pos: [], nor: [], uv: [], joint: [], weight: [] };
  const vert = (i) => ({ pos: p.pos.slice(i * 3, i * 3 + 3), nor: p.nor.slice(i * 3, i * 3 + 3), uv: p.uv.slice(i * 2, i * 2 + 2), joint: p.joint.slice(i * 4, i * 4 + 4), weight: p.weight.slice(i * 4, i * 4 + 4) });
  const mix = (a, b, k) => {
    const l = (u, v) => u.map((x, e) => x + (v[e] - x) * k);
    // weights by bone, the strongest four
    const w = new Map();
    a.joint.forEach((j, e) => w.set(j, (w.get(j) ?? 0) + a.weight[e] * (1 - k)));
    b.joint.forEach((j, e) => w.set(j, (w.get(j) ?? 0) + b.weight[e] * k));
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4);
    while (top.length < 4) top.push([0, 0]);
    const sum = top.reduce((s, x) => s + x[1], 0) || 1;
    const nor = l(a.nor, b.nor);
    const len = Math.hypot(...nor) || 1;
    return { pos: l(a.pos, b.pos), nor: nor.map((x) => x / len), uv: l(a.uv, b.uv), joint: top.map((x) => x[0]), weight: top.map((x) => x[1] / sum) };
  };
  const emit = (v) => {
    out.pos.push(...v.pos);
    out.nor.push(...v.nor);
    out.uv.push(...v.uv);
    out.joint.push(...v.joint);
    out.weight.push(...v.weight);
  };
  const tri = (a, b, c) => [a, b, c].forEach(emit);
  const up = (v, d) => ({ ...v, pos: v.pos.map((x, e) => x + v.nor[e] * d) });
  const f = (v) => inside(v.pos[0], v.pos[1], v.nor[2] > -0.05 && v.pos[2] > -0.06);
  const lift = (v) => LIFT + Math.max(0, 1.04 - v.pos[1]) * 0.09;
  const split = (t, depth) => {
    const s = t.map(f);
    if (depth > 0 && Math.min(...s) < 0.02 && Math.max(...s) > -0.02) {
      const [a, b, c] = t;
      const ab = mix(a, b, 0.5);
      const bc = mix(b, c, 0.5);
      const ca = mix(c, a, 0.5);
      for (const q of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) split(q, depth - 1);
      return;
    }
    if (Math.max(...s) <= 0) return void tri(...t);
    if (Math.min(...s) < 0.014) tri(...t); // (the shirt goes a little way in under the edge)
    // the waistcoat's own part of the triangle
    const poly = [];
    const edge = [];
    for (let k = 0; k < 3; k++) {
      const a = t[k];
      const b = t[(k + 1) % 3];
      if (s[k] > 0) poly.push(a);
      if (s[k] > 0 !== s[(k + 1) % 3] > 0) {
        const m = mix(a, b, s[k] / (s[k] - s[(k + 1) % 3]));
        poly.push(m);
        edge.push([m, s[k] > 0]);
      }
    }
    const lifted = poly.map((v) => up(v, lift(v)));
    for (let k = 1; k + 1 < lifted.length; k++) tri(lifted[0], lifted[k], lifted[k + 1]);
    if (edge.length === 2) {
      // the turned edge: from the lifted outline back down onto the shirt
      const [a, b] = edge[0][1] ? [edge[0][0], edge[1][0]] : [edge[1][0], edge[0][0]];
      const [A, B] = [up(a, lift(a)), up(b, lift(b))];
      const [da, db] = [up(a, -0.002), up(b, -0.002)];
      tri(A, da, B);
      tri(B, da, db);
    }
  };
  for (let t = 0; t < p.n / 3; t++) {
    const v = [0, 1, 2].map((c) => vert(t * 3 + c));
    if (isl.of[t] === island) split(v, 2);
    else tri(...v);
  }
  out.n = out.pos.length / 3;
  return out;
}

/** Draw the waistcoat's cloth over the shirt's texture, inside the same outline. */
export function paint(part, isl, island) {
  return ({ region, rgb, normal, gloss, size }) => {
    raster(part.uv, part.n, size, (t, i, a, b, c) => {
      if (isl.of[t] !== island) return;
      const at = (arr, w, e) => arr[(t * 3) * w + e] * a + arr[(t * 3 + 1) * w + e] * b + arr[(t * 3 + 2) * w + e] * c;
      const x = at(part.pos, 3, 0);
      const y = at(part.pos, 3, 1);
      const z = at(part.pos, 3, 2);
      const front = at(part.nor, 3, 2) > -0.05 && z > -0.06;
      const d = inside(x, y, front);
      if (d <= -0.004) return;
      region[i] = REGION.top;
      const px = i % size;
      const py = (i / size) | 0;
      // the shirt's folds carry through, softened; a fine twill over them
      const fold = Math.min(1.2, rgb[0][i] / 0.75) ** 1.6;
      let v = 0.2 * fold * (1 + 0.1 * Math.sin((px + py) * 1.9) + 0.05 * Math.sin((px - py * 2) * 2.3));
      let nx = (normal.data[i * normal.ch] / 127.5 - 1) * 0.35;
      let ny = (normal.data[i * normal.ch + 1] / 127.5 - 1) * 0.35;
      const line = (dist, w) => Math.max(0, 1 - Math.abs(dist) / w);
      // stitched edges
      v *= 1 - 0.45 * line(d - 0.0065, 0.0016) - 0.25 * line(d, 0.003);
      if (front) {
        // the front's overlap, buttons down it and two welt pockets
        if (y < 1.215) v *= 1 - 0.65 * line(x + 0.009, 0.0016);
        const w = y - 1.075 - (Math.abs(x) - 0.08) * 0.18;
        if (Math.abs(x) > 0.05 && Math.abs(x) < 0.115) {
          v *= 1 - 0.6 * line(w, 0.0015) - 0.35 * line(w + 0.013, 0.0012);
          if (w < 0 && w > -0.012) v *= 1.12;
        }
        for (const by of [1.19, 1.145, 1.1, 1.055, 1.015]) {
          const r = Math.hypot(x, y - by);
          if (r < 0.0062) {
            region[i] = REGION.fixed;
            v = r > 0.0048 ? 0.05 : 0.018 + 0.03 * line(r - 0.0014, 0.0009);
            nx = (x / 0.0062) * 0.4;
            ny = ((y - by) / 0.0062) * 0.4;
          } else if (r < 0.0085) v *= 0.7;
        }
      } else if (y < 1.2) v *= 1 - 0.4 * line(x, 0.0014); // the back's seam
      for (let e = 0; e < 3; e++) rgb[e][i] = v;
      normal.data[i * normal.ch] = Math.round((nx * 0.5 + 0.5) * 255);
      normal.data[i * normal.ch + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      if (gloss) for (let e = 0; e < 3; e++) gloss.data[i * gloss.ch + e] = 20;
    });
  };
}
