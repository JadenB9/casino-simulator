// Small shapes and cuts for the cars (assets-cars.mjs): triangle soups with a position and a normal
// per corner, as the script holds a source's, and cutting a material's triangles along a line so a
// stripe has an edge.

const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const soup = () => ({ p: [], n: [], t: [], node: [] });
function tri(s, a, b, c, na, nb = na, nc = na) {
  s.p.push(...a, ...b, ...c);
  s.n.push(...na, ...nb, ...nc);
  s.t.push(0, 0, 0, 0, 0, 0);
  s.node.push('');
}

/** A closed cylinder: its middle, its axis, radius, length, sides. */
export function cylinder(at, axis, r, len, sides = 16) {
  const s = soup();
  const w = norm(axis);
  const u = norm(cross(Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], w));
  const v = cross(w, u);
  const on = (i, h) => {
    const a = (i / sides) * Math.PI * 2;
    return at.map((x, k) => x + (u[k] * Math.cos(a) + v[k] * Math.sin(a)) * r + w[k] * h);
  };
  const out = (i) => {
    const a = (i / sides) * Math.PI * 2;
    return u.map((x, k) => x * Math.cos(a) + v[k] * Math.sin(a));
  };
  const [lo, hi] = [-len / 2, len / 2];
  const cap = (h) => at.map((x, k) => x + w[k] * h);
  for (let i = 0; i < sides; i++) {
    tri(s, on(i, lo), on(i + 1, lo), on(i + 1, hi), out(i), out(i + 1), out(i + 1));
    tri(s, on(i, lo), on(i + 1, hi), on(i, hi), out(i), out(i + 1), out(i));
    tri(s, cap(hi), on(i, hi), on(i + 1, hi), w);
    tri(s, cap(lo), on(i + 1, lo), on(i, lo), w.map((x) => -x));
  }
  return s;
}

/** A round bar along some points. */
export function tube(points, r, sides = 8) {
  const s = soup();
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const d = b.map((x, k) => x - a[k]);
    const c = cylinder(a.map((x, k) => (x + b[k]) / 2), d, r, Math.hypot(...d) + r, sides);
    s.p.push(...c.p);
    s.n.push(...c.n);
    s.t.push(...c.t);
    s.node.push(...c.node);
  }
  return s;
}

/** A box: its middle and its size. */
export function box(at, size) {
  const s = soup();
  for (let k = 0; k < 3; k++)
    for (const f of [-1, 1]) {
      const n = [0, 0, 0];
      n[k] = f;
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      const c = (a, b) => {
        const p = [...at];
        p[k] += (f * size[k]) / 2;
        p[i] += (a * size[i]) / 2;
        p[j] += (b * size[j]) / 2;
        return p;
      };
      const q = f > 0 ? [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)] : [c(-1, -1), c(-1, 1), c(1, 1), c(1, -1)];
      tri(s, q[0], q[1], q[2], n);
      tri(s, q[0], q[2], q[3], n);
    }
  return s;
}

// --- cutting ---------------------------------------------------------------------------------------------

/** A triangle's corners as [x, y, z, nx, ny, nz, u, v]. */
const corners = (g, i) => [0, 1, 2].map((k) => [...g.p.slice(i + k * 3, i + k * 3 + 3), ...g.n.slice(i + k * 3, i + k * 3 + 3), ...g.t.slice((i / 3 + k) * 2, (i / 3 + k) * 2 + 2)]);
const mix = (a, b, f) => a.map((x, k) => x + (b[k] - x) * f);

/** The part of a polygon where value(corner) >= at. */
function clip(poly, value, at, sign) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const [da, db] = [sign * (value(a) - at), sign * (value(b) - at)];
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) out.push(mix(a, b, da / (da - db)));
  }
  return out;
}
const empty = (g) => ({ ...g, p: [], n: [], t: [], node: [] });
function push(g, poly) {
  for (let i = 1; i + 1 < poly.length; i++) {
    for (const c of [poly[0], poly[i], poly[i + 1]]) {
      g.p.push(c[0], c[1], c[2]);
      const n = norm([c[3], c[4], c[5]]);
      g.n.push(...n);
      g.t.push(c[6], c[7]);
    }
    g.node.push('');
  }
}
/** Split a group by bands of a value: inside any [lo, hi] goes to the second. */
function bands(g, value, list, test) {
  const rest = empty(g);
  const on = empty(g);
  for (let i = 0; i < g.p.length; i += 9) {
    let poly = corners(g, i);
    const n = norm([0, 1, 2].map((k) => poly[0][3 + k] + poly[1][3 + k] + poly[2][3 + k]));
    const mid = [0, 1, 2].map((k) => (poly[0][k] + poly[1][k] + poly[2][k]) / 3);
    if (!test(mid, n)) {
      push(rest, poly);
      continue;
    }
    for (const [lo, hi] of list) {
      if (poly.length < 3) break;
      const low = clip(poly, value, lo, -1);
      if (low.length >= 3) push(rest, low);
      const above = clip(poly, value, lo, 1);
      const inside = clip(above, value, hi, -1);
      if (inside.length >= 3) push(on, inside);
      poly = clip(above, value, hi, 1);
    }
    if (poly.length >= 3) push(rest, poly);
  }
  return [rest, on];
}

export const cut = {
  /** Stripes along the car: bands of |x|. */
  stripes(g, list, colour, facing) {
    const all = [...list.map(([a, b]) => [-b, -a]).reverse(), ...list];
    const [rest, on] = bands(g, (c) => c[0], all, (_, n) => facing(n));
    return [[rest, null], [on, { kind: 'accent', colour }]];
  },
  /** A ring on a wheel's outer side (its own frame: the axle along x, outwards +). */
  ring(g, r0, r1, colour) {
    const [rest, on] = bands(g, (c) => Math.hypot(c[1], c[2]), [[r0, r1]], (_, n) => n[0] > 0.55);
    return [[rest, null], [on, { kind: 'trim', colour }]];
  },
  /** Planks along the car on the part that passes the test: boards and the dark lines between. */
  planks(g, test, width, wood, line) {
    const list = [];
    for (let i = -8; i <= 8; i++) list.push([(i - 0.5) * width + 0.006, (i + 0.5) * width - 0.006]);
    const inside = empty(g);
    const outside = empty(g);
    for (let i = 0; i < g.p.length; i += 9) {
      const c = corners(g, i);
      const n = norm([0, 1, 2].map((k) => c[0][3 + k] + c[1][3 + k] + c[2][3 + k]));
      push(test([0, 1, 2].map((k) => (c[0][k] + c[1][k] + c[2][k]) / 3), n) ? inside : outside, c);
    }
    const [lines, boards] = bands(inside, (c) => c[0], list, () => true);
    // (the seams a hair lower: the tail is two skins, one just under the other)
    for (let i = 0; i < lines.p.length; i++) lines.p[i] -= lines.n[i] * 0.004;
    return [[outside, null], [boards, { kind: 'leather', colour: wood }], [lines, { kind: 'trim', colour: line }]];
  },
};
