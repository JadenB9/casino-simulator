// The rooms themselves at each of the three steps (planks and paint; marble, walnut panelling and lit
// coves; the same with gold), and what's built into them: the fireplace, the wet bar, the tablet by
// the elevator, the gun wall's board, the terrace with its rail, its pool, tub, fire pit and loungers.

import { HUE, Item, Soup, TAU, box, card, cloth, curtain, curve, cushion, dim, disc, flame, frustum, grid, lathe, lerp, linear, mixed, noise, pillow, rng, rod, slab, steps, sweep, tube } from './kit.mjs';
import { print } from './prints.mjs';
import { APT, BATH, BEDROOM, DOWNLIGHTS, LIFT, ROOMS, SOUTH_SOLID_TO, TERRACE } from './plan.mjs';

const H = APT.height;
const X = (x) => x - ROOMS.x;
const Z = (z) => z - ROOMS.z;
const CREAM = linear('#e9dfcc');
const WHITE = linear('#efece4');
/** The panelling's walnut, a shade quieter than the furniture's. */
const PANEL = [0.66, 0.6, 0.56];

/** A moulding of `profile` ([out, up] points, its back at out 0) along a wall's foot from s0 to s1 at height y. */
const mould = (profile, s0, s1, y) => sweep([[s0, y, 0], [s1, y, 0]], () => profile, { up: [0, 1, 0], fixed: true, crease: 35 });
const SKIRT = [[0, 0], [0.018, 0], [0.018, 0.085], [0.013, 0.1], [0.008, 0.108], [0.006, 0.12], [0, 0.12]];
const CORNICE = [[0, -0.13], [0.012, -0.13], [0.016, -0.112], [0.034, -0.098], [0.05, -0.066], [0.082, -0.036], [0.098, -0.03], [0.104, -0.012], [0.118, -0.008], [0.118, 0], [0, 0]];
const CASING = [[0, 0], [0.022, 0], [0.026, 0.01], [0.02, 0.022], [0.016, 0.05], [0.022, 0.066], [0.024, 0.085], [0.016, 0.09], [0, 0.09]];
const RAIL = [[0, 0], [0.012, 0], [0.02, 0.008], [0.02, 0.028], [0.034, 0.036], [0.036, 0.046], [0, 0.046]];

/** How far the casing reaches out from an opening: the wall and its panelling stop there. */
const CASED = 0.088;

/**
 * A stretch of wall `len` long: painted plaster (its foot in panelling from the second step), with
 * `holes` ([from, to, top] along it), laid out along x facing +z, then turned `ry` and stood at x, z.
 */
function wall(o, t, d, { x, z, ry = 0, len, holes = [], low = 0, high = H, rail = true, panel = true, crown = true }) {
  const at = { x: X(x), z: Z(z), ry };
  const put = (mat, soups, tint, glow) => o.add(mat, (Array.isArray(soups) ? soups : [soups]).flat().map((s) => s.at(at)), tint, glow);
  const dado = t >= 2 && panel && low === 0 ? 1.25 : low;
  // the runs between the holes, and the pieces over them
  const runs = [];
  let from = 0;
  for (const [a, b, top] of [...holes, [len, len, 9]]) {
    const w = top > 2.6 ? 0 : CASED;
    if (a - w > from + 0.01) runs.push([from, a - w]);
    from = b + w;
  }
  const paint = (s0, s1, y0, y1) => {
    const c = d ? 0.55 : 1.1;
    const s = grid(Math.max(1, Math.round((s1 - s0) / c)), Math.max(1, Math.round((y1 - y0) / c)), (u, v) => [lerp(s0, s1, u), lerp(y0, y1, v), 0]);
    put('plaster', s, CREAM);
  };
  for (const [a, b] of runs) {
    paint(a, b, dado, high);
    if (low > 0) continue;
    if (dado > 0) {
      // walnut to the dado: stiles and rails round fielded panels, a cap along the top
      const n = Math.max(1, Math.round((b - a) / 0.86));
      const w = (b - a) / n;
      const st = 0.1;
      for (let i = 0; i < n; i++) {
        const [p, q] = [a + i * w, a + (i + 1) * w];
        const pw = w - st;
        const mid = (p + q) / 2;
        const turn = (k) => k * 0.37 + i * 0.61 + x * 0.13;
        put('walnut', slab(p, p + st / 2, 0.14, 1.2, 0, 0.022, d ? 0.002 : 0).shiftUv(turn(1), turn(2)), PANEL);
        put('walnut', slab(q - st / 2, q, 0.14, 1.2, 0, 0.022, d ? 0.002 : 0).shiftUv(turn(3), turn(4)), PANEL);
        put('walnut', slab(mid - pw / 2, mid + pw / 2, 0.14, 0.24, 0, 0.022, d ? 0.002 : 0).shiftUv(turn(5), turn(6)), PANEL);
        put('walnut', slab(mid - pw / 2, mid + pw / 2, 1.1, 1.2, 0, 0.022, d ? 0.002 : 0).shiftUv(turn(7), turn(8)), PANEL);
        const [w0, h0] = [pw + 0.002, 0.862];
        const m = 0.045;
        put('walnut', frustum(w0, h0, w0 - 0.016, h0 - 0.016, 0.02, 0.006).at({ x: mid, y: 0.67 }), PANEL);
        if (d) put('walnut', frustum(w0 - 0.016, h0 - 0.016, w0 - 0.016 - m * 2, h0 - 0.016 - m * 2, 0.006, 0.017).at({ x: mid, y: 0.67 }).shiftUv(turn(9), turn(10)), PANEL);
      }
      put('walnut', mould(SKIRT.map(([p, q]) => [p + 0.012, q * 1.18]), a, b, 0), PANEL);
      put('walnut', mould(RAIL, a, b, 1.2), PANEL);
    } else if (panel) put('paint', mould(SKIRT, a, b, 0), WHITE);
  }
  for (const [a, b, top] of holes) {
    if (top > 2.6) {
      paint(a, b, top, high);
      continue;
    }
    paint(a - CASED, b + CASED, top + CASED, high);
    // the opening's casing, mitred at its corners
    const mat = t >= 2 ? 'walnut' : 'paint';
    const tint = t >= 2 ? PANEL : WHITE;
    const path = [[a, 0, 0], [a, top, 0], [b, top, 0], [b, 0, 0]];
    // (proud of the panelling where there is some, its inner edge over the lining's end)
    const proud = dado > 0 ? 0.02 : 0;
    const edge = CASING.map(([e, w]) => [e > 0 ? e + proud : 0, w - 0.002]);
    const s = new Soup();
    s.crease = 35;
    for (let i = 0; i < 3; i++) {
      const [p, q] = [path[i], path[i + 1]];
      // at each corner the profile leans half into the next side
      const dir = (k) => (k === 0 ? [-1, 0] : k === 1 ? [-1, 1] : k === 2 ? [1, 1] : [1, 0]);
      const at2 = (c, k) => edge.map(([e, w]) => [c[0] + dir(k)[0] * w, c[1] + dir(k)[1] * w, e]);
      const [r0, r1] = [at2(p, i), at2(q, i + 1)];
      for (let j = 0; j + 1 < CASING.length; j++) s.quad(r0[j], r1[j], r1[j + 1], r0[j + 1], [p[1] + p[0], CASING[j][1]], [q[1] + q[0], CASING[j][1]], [q[1] + q[0], CASING[j + 1][1]], [p[1] + p[0], CASING[j + 1][1]]);
    }
    put(mat, s, tint);
  }
  if (rail && t >= 2) {
    // the picture rail: brass, gold on the third step
    put('satin', mould([[0, 0], [0.012, 0], [0.018, 0.01], [0.018, 0.028], [0.01, 0.036], [0, 0.036]], 0, len, 2.62), t >= 3 ? HUE.gold : HUE.brass);
  }
  if (crown) put('plaster', mould(CORNICE.map(([a, b]) => [a * (t >= 2 ? 1 : 0.7), b * (t >= 2 ? 1 : 0.7)]), 0, len, t >= 2 && rail ? H - 0.16 : H), WHITE);
}

/** The lining of an opening through a wall: x0..x1, its top, the wall's two faces. */
function lining(o, t, x0, x1, top, z0, z1) {
  const mat = t >= 2 ? 'walnut' : 'paint';
  const tint = t >= 2 ? PANEL : WHITE;
  o.add(mat, slab(X(x0), X(x0) + 0.02, 0.0, top, Z(z0), Z(z1), 0.001), tint);
  o.add(mat, slab(X(x1) - 0.02, X(x1), 0.0, top, Z(z0), Z(z1), 0.001), tint);
  o.add(mat, slab(X(x0), X(x1), top - 0.02, top, Z(z0), Z(z1), 0.001), tint);
}

/** Boards or slabs over a rectangle: cells `w` by `l`, each other row pushed on by `shift`, cut at the edges. */
function laid(x0, x1, z0, z1, w, l, shift, gap, y, each) {
  let row = 0;
  for (let z = z0; z < z1 - 1e-6; z += w, row++) {
    const from = x0 - ((row * shift) % l);
    for (let x = from, i = 0; x < x1 - 1e-6; x += l, i++) {
      const [a, b, c, e] = [Math.max(x0, x), Math.min(x1, x + l), z, Math.min(z1, z + w)];
      if (b - a < 0.02) continue;
      each([a + gap, b - gap, c + gap, e - gap], [x, z], row, i, y);
    }
  }
}
const quadUp = ([a, b, c, e], y, uv) => {
  const s = new Soup();
  s.quad([a, y, e], [b, y, e], [b, y, c], [a, y, c], uv(a, e), uv(b, e), uv(b, c), uv(a, c));
  return s;
};

function floors(o, t, d) {
  const rnd = rng(311);
  const base = (x0, x1, z0, z1, c) => o.add('matte', quadUp([X(x0), X(x1), Z(z0), Z(z1)], 0.006, () => [0, 0]), c);
  const oak = (x0, x1, z0, z1) => {
    base(x0, x1, z0, z1, linear('#2a1a0e'));
    laid(X(x0), X(x1), Z(z0), Z(z1), 0.19, 2.1, 0.77, 0.0009, 0.01, (r, [ox, oz]) => {
      const [u, v] = [rnd() * 3, rnd() * 3];
      const k = 0.6 + rnd() * 0.24;
      o.add('oak', quadUp(r, 0.01, (x, z) => [x - ox + u, z - oz + v]), [k, k * (0.93 + rnd() * 0.05), k * (0.84 + rnd() * 0.1)]);
    });
  };
  if (t === 1) return oak(APT.x0, APT.x1, APT.z0, APT.z1);
  // marble, in slabs 1.2 m square, no two cut alike; the third step's has a black border let into it
  const slabs = (x0, x1, z0, z1) => {
    base(x0, x1, z0, z1, linear('#8f887c'));
    const s = 1.3;
    laid(X(x0), X(x1), Z(z0), Z(z1), s, s, 0, 0.0008, 0.01, (r, [ox, oz]) => {
      const [u, v, turn] = [rnd() * 3, rnd() * 3, Math.floor(rnd() * 4)];
      const k = 0.94 + rnd() * 0.08;
      const uv = (x, z) => {
        const [a, b] = [x - ox, z - oz];
        // (its veins drawn larger than on a table top: a floor is seen from further off)
        return [[a, b], [b, s - a], [s - a, s - b], [s - b, a]][turn].map((q, j) => q * 0.62 + (j ? v : u));
      };
      // (cut into quarters, for Low's light is worked out at its corners)
      const [xm, zm] = [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2];
      for (const [a, b] of [[r[0], xm], [xm, r[1]]]) for (const [c, e] of [[r[2], zm], [zm, r[3]]]) o.add('marble', quadUp([a, b, c, e], 0.01, uv), [k, k, k * 0.985]);
    });
  };
  slabs(BEDROOM.x1 + 0.12, APT.x1, APT.z0, BEDROOM.z1);
  slabs(APT.x0, APT.x1, BEDROOM.z1, APT.z1);
  if (t >= 3) {
    // a band of black marble a little in from the walls, a line of brass either side of it
    const [x0, x1, z0, z1] = [X(-142.1), X(-130.9), Z(66.7), Z(83)];
    // (a few millimetres up: any nearer the slabs and the two flicker across the length of the room)
    const [w, y] = [0.2, 0.0135];
    const band = (mat, e, wide, tint, h) => {
      for (const r of [[x0 + e, x1 - e, z0 + e, z0 + e + wide], [x0 + e, x1 - e, z1 - e - wide, z1 - e], [x0 + e, x0 + e + wide, z0 + e + wide, z1 - e - wide], [x1 - e - wide, x1 - e, z0 + e + wide, z1 - e - wide]]) {
        const n = Math.max(1, Math.round(Math.max(r[1] - r[0], r[3] - r[2]) / 1.4));
        for (let i = 0; i < n; i++) {
          const long = r[1] - r[0] > r[3] - r[2];
          const q = long ? [lerp(r[0], r[1], i / n), lerp(r[0], r[1], (i + 1) / n), r[2], r[3]] : [r[0], r[1], lerp(r[2], r[3], i / n), lerp(r[2], r[3], (i + 1) / n)];
          o.add(mat, quadUp(q, h, (x, z) => [x, z]), tint);
        }
      }
    };
    band('satin', 0, 0.012, HUE.gold, y);
    band('nero', 0.012, w, 1, y);
    band('satin', 0.012 + w, 0.012, HUE.gold, y);
  }
  // and a deep carpet in the bedroom, wall to wall
  base(APT.x0, BEDROOM.x1, APT.z0, BEDROOM.z1, linear('#7d7264'));
  const n = d ? [20, 14] : [9, 6];
  o.add('pile', grid(n[0], n[1], (u, v) => [lerp(X(APT.x0), X(BEDROOM.x1), u), 0.0115, lerp(Z(BEDROOM.z1 - 0.12), Z(APT.z0), v)]), linear('#b9aa94'));
}

/** The ceiling: from the second step a lowered border, and light laid along its edge washing the middle. */
function ceiling(o, t, d) {
  const [x0, x1, z0, z1] = [X(APT.x0), X(APT.x1), Z(APT.z0), Z(APT.z1)];
  const e = 0.62;
  const drop = 0.16;
  const n = d ? [18, 20] : [9, 10];
  const lit = t >= 2;
  const flat = (a, b, c, f, y, nu, nv, tint, glow = 0) => o.add('plaster', grid(nu, nv, (u, v) => [lerp(a, b, u), y, lerp(c, f, v)]), tint, glow);
  if (!lit) return flat(x0, x1, z0, z1, H, n[0], n[1], WHITE);
  flat(x0, x1, z0, z0 + e, H - drop, n[0], 1, WHITE);
  flat(x0, x1, z1 - e, z1, H - drop, n[0], 1, WHITE);
  flat(x0, x0 + e, z0 + e, z1 - e, H - drop, 1, n[1], WHITE);
  flat(x1 - e, x1, z0 + e, z1 - e, H - drop, 1, n[1], WHITE);
  // the middle, brightest by the border's edge
  const s = grid(d ? 30 : 14, d ? 32 : 15, (u, v) => {
    const b = (q) => 0.5 - 0.5 * Math.cos(q * Math.PI);
    return [lerp(x0 + e, x1 - e, b(u)), H, lerp(z0 + e, z1 - e, b(v))];
  });
  o.add('plaster', s, WHITE);
  const part = o.parts.get('plaster');
  const start = part.a.length - s.count;
  for (let i = 0; i < s.count; i++) {
    const [x, z] = [s.p[i * 3], s.p[i * 3 + 2]];
    const m = Math.min(x - x0 - e, x1 - e - x, z - z0 - e, z1 - e - z);
    part.a[start + i] = 0.36 * Math.exp(-m / 0.7);
  }
  // the border's upstand, lit along its top
  for (const [a, b] of [[[x0 + e, z0 + e], [x1 - e, z0 + e]], [[x1 - e, z0 + e], [x1 - e, z1 - e]], [[x1 - e, z1 - e], [x0 + e, z1 - e]], [[x0 + e, z1 - e], [x0 + e, z0 + e]]]) {
    const u = new Soup();
    u.quad([b[0], H - drop, b[1]], [b[0], H - 0.05, b[1]], [a[0], H - 0.05, a[1]], [a[0], H - drop, a[1]]);
    o.add('plaster', u, WHITE);
    const g = new Soup();
    g.quad([b[0], H - 0.05, b[1]], [b[0], H + 0.004, b[1]], [a[0], H + 0.004, a[1]], [a[0], H - 0.05, a[1]]);
    o.add('matte', g, HUE.lamp, 0.62);
  }
}

/** A lamp set flush in the ceiling: a white collar, a brushed ring catching the light, the lens. */
function downlight(d) {
  const o = new Item('downlight');
  const n = d ? 18 : 7;
  o.add('paint', lathe(d ? [[0.046, -0.0015], [0.049, -0.006], [0.058, -0.005], [0.064, 0]] : [[0.044, -0.003], [0.064, 0]], n), WHITE);
  if (d) o.add('matte', lathe([[0.034, -0.0016], [0.047, -0.0016]], n), linear('#d8b888'), 0.3);
  o.add('matte', lathe([[0, -0.002], [d ? 0.035 : 0.046, -0.002]], n), linear('#ffe2b8'), 0.72);
  return o;
}

/** A hanging of sheer linen drawn back in folds beside the glass, its foot on the floor. */
function drapes(d, w, seed) {
  return curtain(w, 0.03, H - 0.07, { folds: Math.round(w * 13), depth: 0.055, seg: d ? 7 : 4, rows: d ? 7 : 3, seed, gather: 0.86 });
}

const rooms = (t) => (d, lib) => {
  const o = new Item(`rooms-${t}`);
  floors(o, t, d);
  const q = Math.PI / 2;
  const off = 0.02;
  // the outer walls' inner faces: west either side of the elevator and over it, south to the glass
  wall(o, t, d, { x: APT.x0 + off, z: LIFT.z0, ry: q, len: LIFT.z0 - BEDROOM.z1 });
  wall(o, t, d, { x: APT.x0 + off, z: BEDROOM.z1 - 0.12, ry: q, len: BEDROOM.z1 - 0.12 - APT.z0 });
  wall(o, t, d, { x: APT.x0 + off, z: APT.z1, ry: q, len: APT.z1 - LIFT.z1 });
  wall(o, t, d, { x: APT.x0 + off, z: LIFT.z1, ry: q, len: LIFT.z1 - LIFT.z0, low: 3.0, rail: false });
  wall(o, t, d, { x: SOUTH_SOLID_TO, z: APT.z1 - off, ry: Math.PI, len: SOUTH_SOLID_TO - APT.x0 });
  // the bedroom's partitions, their faces to the hall and the kitchen, and into the bedroom
  const B = BEDROOM;
  const door = B.door;
  wall(o, t, d, { x: APT.x0, z: B.z1, len: B.x1 + 0.12 - APT.x0, holes: [[door.x0 - APT.x0, door.x1 - APT.x0, 2.2]] });
  wall(o, t, d, { x: B.x1 + 0.12, z: B.z1, ry: q, len: B.z1 - APT.z0 });
  wall(o, t, d, { x: BATH.x0 - BATH.wall, z: B.z1 - 0.12, ry: Math.PI, len: BATH.x0 - BATH.wall - APT.x0, holes: [[BATH.x0 - BATH.wall - door.x1, BATH.x0 - BATH.wall - door.x0, 2.2]] });
  wall(o, t, d, { x: B.x1, z: APT.z0, ry: -q, len: BATH.z0 - BATH.wall - APT.z0 });
  lining(o, t, door.x0, door.x1, 2.2, B.z1 - 0.12, B.z1);
  // the end of the partition by the glass
  o.add('plaster', slab(X(B.x1), X(B.x1 + 0.12), 0.012, H, Z(APT.z0) + 0.004, Z(APT.z0) + 0.02, 0), CREAM);
  // the bathroom's walls into the bedroom: west, and north with its door
  wall(o, t, d, { x: BATH.x0 - BATH.wall, z: BATH.z0 - BATH.wall, ry: -q, len: B.z1 - 0.12 - BATH.z0 + BATH.wall });
  wall(o, t, d, { x: B.x1, z: BATH.z0 - BATH.wall, ry: Math.PI, len: B.x1 - BATH.x0 + BATH.wall, holes: [[B.x1 - BATH.door.x1, B.x1 - BATH.door.x0, 2.2]] });
  lining(o, t, BATH.door.x0, BATH.door.x1, 2.2, BATH.z0 - BATH.wall, BATH.z0);
  // (and their other sides, inside the bathroom, above whatever tiles its fittings bring)
  const inBath = { rail: false, panel: false, crown: false };
  wall(o, 1, d, { x: BATH.x0, z: BATH.z1, ry: q, len: BATH.z1 - BATH.z0, ...inBath });
  wall(o, 1, d, { x: BATH.x1, z: BATH.z0, ry: -q, len: BATH.z1 - BATH.z0, ...inBath });
  wall(o, 1, d, { x: BATH.x1, z: BATH.z1, ry: Math.PI, len: BATH.x1 - BATH.x0, ...inBath });
  wall(o, 1, d, { x: BATH.x0, z: BATH.z0, len: BATH.x1 - BATH.x0, holes: [[BATH.door.x0 - BATH.x0, BATH.door.x1 - BATH.x0, 2.7]], ...inBath });
  o.add('plaster', slab(X(BATH.door.x0), X(BATH.door.x1), 2.2, 2.7, Z(BATH.z0) - 0.01, Z(BATH.z0), 0), CREAM);
  ceiling(o, t, d);
  const D = DOWNLIGHTS;
  for (let i = 0; i < D.nx; i++) for (let j = 0; j < D.nz; j++) {
    const [x, z] = [D.x0 + i * D.step, D.z0 + j * D.step];
    // (from the second step the ones near the edge would be in the border's drop)
    const edge = Math.min(x - APT.x0, APT.x1 - x, z - APT.z0, APT.z1 - z) < 0.62;
    o.place('downlight', { x: X(x), y: H - (t >= 2 && edge ? 0.16 : 0) - 0.0005, z: Z(z) });
  }
  // linen drawn back at the ends of the glass, on a rail along the ceiling
  const sheer = linear(t >= 2 ? '#d9cfbe' : '#e4ded2');
  const top = H - (t >= 2 ? 0.16 : 0);
  // (seen from the room and through the glass: a sheet has two sides)
  const hang = (x, z, ry, w, seed) => {
    for (const back of [false, true]) {
      const s = drapes(d, w, seed).map(([a, b, c]) => [a, b * (top - 0.02) / (H - 0.07), c]);
      o.add('linen', (back ? s.flip() : s).at({ x: X(x), z: Z(z), ry }), sheer);
    }
  };
  hang(APT.x0 + 0.42, APT.z0 + 0.17, 0, 0.7, 1);
  hang(B.x1 - 0.4, APT.z0 + 0.17, 0, 0.6, 2);
  hang(APT.x1 - 0.17, APT.z0 + 0.42, q, 0.6, 3);
  hang(APT.x1 - 0.17, APT.z1 - 0.42, q, 0.6, 4);
  hang(APT.x1 - 0.17, TERRACE.door.z0 - 0.5, q, 0.7, 5);
  hang(APT.x1 - 0.17, TERRACE.door.z1 + 0.5, q, 0.7, 6);
  hang(SOUTH_SOLID_TO + 0.45, APT.z1 - 0.17, 0, 0.7, 7);
  const railOf = (x0, x1, z0, z1) => o.add('satin', slab(X(x0), X(x1), top - 0.022, top - 0.002, Z(z0), Z(z1), 0.001), linear('#8b8780'));
  railOf(APT.x0 + 0.05, B.x1 - 0.05, APT.z0 + 0.155, APT.z0 + 0.185);
  railOf(APT.x1 - 0.185, APT.x1 - 0.155, APT.z0 + 0.1, APT.z1 - 0.1);
  railOf(SOUTH_SOLID_TO + 0.05, APT.x1 - 0.2, APT.z1 - 0.185, APT.z1 - 0.155);
  // switches by the doors
  const plate = (x, z, ry) => {
    const m = t >= 3 ? HUE.gold : t >= 2 ? HUE.brass : WHITE;
    o.add(t >= 2 ? 'satin' : 'paint', box(0.085, 0.085, 0.008, 0.002).at({ x: X(x), y: 1.36, z: Z(z), ry }), m);
    for (const e of [-0.018, 0.018]) o.add('paint', box(0.022, 0.044, 0.006, 0.0015).at({ x: e, z: 0.005 }).at({ x: X(x), y: 1.36, z: Z(z), ry }), t >= 2 ? HUE.ink : WHITE);
  };
  plate(door.x1 + 0.3, B.z1 + 0.004, 0);
  plate(APT.x0 + off + 0.004, LIFT.z1 + 0.35, q);
  return o.finish(d, lib, { reach: 0.75, rays: d ? 96 : 48, least: 0.3, power: 0.8, ground: false, floor: false });
};

// --- what's built into them ---------------------------------------------------------------------------

/** A marble chimneypiece, 2.6 m along the mantel, a gas fire over logs in it. Its back at z = -0.28 (the wall's face). */
const fireplace = (gold) => (d, lib) => {
  const o = new Item('fireplace');
  const m = gold ? HUE.gold : HUE.brass;
  const b = d ? 0.006 : 0.004;
  const [bk, W, OW, OH] = [-0.27, 1.1, 0.72, 0.86];
  // the hearth, the legs with their sunk panels, the frieze, the mantel's steps
  o.add('nero', slab(-1.3, 1.3, 0.011, 0.05, bk, 0.55, b));
  for (const s of [-1, 1]) {
    const [x0, x1] = s > 0 ? [OW, W] : [-W, -OW];
    o.add('marble', slab(x0, x1, 0.05, 0.16, bk, 0.36, b));
    o.add('marble', slab(x0 + 0.02, x1 - 0.02, 0.16, 1.0, bk, 0.32, b).crossGrain());
    o.add('marble', slab(x0 + 0.07, x1 - 0.07, 0.24, 0.94, 0.32, 0.336, 0.007).crossGrain());
    o.add('marble', slab(x0, x1, 1.0, 1.05, bk, 0.35, b));
    // a corbel under the mantel
    const xm = (x0 + x1) / 2;
    o.add('marble', sweep([[xm - 0.09, 0, 0], [xm + 0.09, 0, 0]], () => [[0.3, 1.0], [0.36, 1.02], [0.385, 1.06], [0.37, 1.1], [0.4, 1.14], [0.42, 1.19], [0.3, 1.19]], { fixed: true, crease: 50 }));
  }
  o.add('marble', slab(-OW - 0.02, OW + 0.02, OH + 0.04, 1.05, bk, 0.31, b));
  o.add('marble', slab(-OW + 0.16, OW - 0.16, OH + 0.08, 1.02, 0.31, 0.322, 0.006));
  o.add('marble', slab(-W, W, 1.05, 1.19, bk, 0.32, b));
  o.add('marble', sweep([[-1.24, 1.19, 0], [1.24, 1.19, 0]], () => [[bk, 0], [0.34, 0], [0.36, 0.012], [0.38, 0.03], [0.415, 0.038], [0.42, 0.045], [bk, 0.045]], { fixed: true, crease: 35 }));
  o.add('marble', slab(-1.3, 1.3, 1.235, 1.28, bk, 0.45, 0.01));
  // the metal slip, the firebox lined with blackened brick, its back leaning forward
  for (const s of [-1, 1]) o.add('metal', slab(s > 0 ? OW - 0.03 : -OW, s > 0 ? OW : -OW + 0.03, 0.05, OH + 0.04, 0.27, 0.325, 0.003), m);
  o.add('metal', slab(-OW, OW, OH + 0.01, OH + 0.04, 0.27, 0.325, 0.003), m);
  const soot = linear('#171210');
  const in0 = -0.2;
  const rnd = rng(9);
  const bricks = (f, w, h) => {
    const [bw, bh] = [0.15, 0.062];
    for (let r = 0; r * bh < h - 0.01; r++) for (let x = -w / 2 - (r % 2 ? bw / 2 : 0); x < w / 2; x += bw) {
      const [a, e] = [Math.max(-w / 2, x + 0.003), Math.min(w / 2, x + bw - 0.003)];
      if (e - a < 0.02) continue;
      const k = 0.7 + rnd() * 0.7;
      const heat = 1 + 2.2 * Math.max(0, 1 - Math.hypot((a + e) / 2 / 0.5, (r * bh - 0.12) / 0.4));
      const [y0, y1] = [r * bh + 0.003, Math.min(h, (r + 1) * bh - 0.002)];
      o.add('matte', f(d ? slab(a, e, y0, y1, 0, 0.012, 0.002) : new Soup().quad([a, y0, 0.012], [e, y0, 0.012], [e, y1, 0.012], [a, y1, 0.012])), [soot[0] * k * heat * 1.4, soot[1] * k * heat, soot[2] * k * heat * 0.8]);
    }
  };
  o.add('matte', [slab(-OW, OW, 0.05, 0.9, in0 - 0.02, in0, 0), slab(-OW, OW, 0.05, 0.056, in0, 0.3, 0)], dim(soot, 0.5));
  bricks((s) => s.at({ y: 0.05, z: in0 }), OW * 2, 0.84);
  for (const s of [-1, 1]) bricks((q) => q.at({ ry: -s * Math.PI / 2 }).at({ x: s * (OW - 0.001), y: 0.05, z: 0.03 }), 0.48, 0.84);
  // a grate, logs across it, their undersides alight; flames standing among them
  const iron = HUE.iron;
  for (let i = -5; i <= 5; i++) o.add('matte', rod([i * 0.075, 0.13, -0.12], [i * 0.075, 0.13, 0.17], 0.008, d ? 6 : 4), iron);
  for (const z of [-0.12, 0.17]) o.add('matte', slab(-0.42, 0.42, 0.122, 0.138, z - 0.008, z + 0.008, 0.002), iron);
  for (const x of [-0.38, 0.38]) for (const z of [-0.1, 0.17]) o.add('matte', slab(x - 0.01, x + 0.01, 0.055, 0.13, z - 0.01, z + 0.01, 0.002), iron);
  for (const x of [-0.4, 0.4]) {
    o.add('metal', tube(curve([[x, 0.056, 0.24], [x, 0.2, 0.225], [x, 0.34, 0.225]], d ? 5 : 2), 0.011, d ? 8 : 5), m);
    o.add('metal', lathe([[0.012, 0], [0.024, 0.012], [0.028, 0.03], [0.018, 0.05], [0, 0.056]], d ? 14 : 7).at({ x, y: 0.335, z: 0.225 }), m);
  }
  const log = (x, y, z, ry, rz, l, r, seed) => {
    const s = tube(steps(d ? 9 : 4, (k) => [(k - 0.5) * l, noise(k * 3, seed) * r * 0.22, noise(k * 3, seed, 5) * r * 0.22]), (k) => r * (1 + 0.12 * noise(k * 5, seed, 3)), d ? 11 : 6);
    s.paint(([, py]) => mixed(linear('#6a4a30'), linear('#140c08'), Math.min(1, Math.max(0, 0.75 - py * 9 + noise(py * 40, seed) * 0.2))));
    return s.at({ ry, rz }).at({ x, y, z });
  };
  o.add('matte', [log(0, 0.185, -0.02, 0.06, 0.02, 0.78, 0.05, 1), log(-0.04, 0.18, 0.1, -0.12, -0.03, 0.66, 0.042, 2), log(0.05, 0.27, 0.04, 0.4, 0.1, 0.56, 0.04, 3)]);
  const ember = grid(d ? 24 : 10, d ? 7 : 3, (u, v) => [lerp(-0.42, 0.42, u), 0.066 + 0.02 * noise(u * 22, v * 8) + 0.012, lerp(0.19, -0.14, v)]);
  o.add('matte', ember.paint(([x, , z]) => mixed(linear('#1c0a05'), linear('#ff5a14'), Math.max(0, noise(x * 26, z * 26) * 0.9 + 0.25))), 1, 0.38);
  const fl = [[-0.27, 0.02, 0.3, 0.3], [-0.12, 0.09, 0.38, 0.42], [0.02, -0.03, 0.46, 0.55], [0.0, 0.13, 0.34, 0.36], [0.16, 0.06, 0.4, 0.46], [0.3, 0.02, 0.28, 0.28]];
  fl.forEach(([x, z, w, h], i) => o.add('flame', flame(w, h, i).at({ x, y: 0.14, z })));
  // the chimney breast over it up to the ceiling's border, panelled in plaster, a lamp either side
  const [bw, by, bz] = [1.16, 3.64, 0.0];
  o.add('plaster', slab(-bw, bw, 1.28, by, bk, bz, 0), CREAM);
  o.add('plaster', mould(CORNICE, -bw - 0.02, bw + 0.02, by).at({ z: bz }), WHITE);
  for (const s of [-1, 1]) o.add('plaster', mould(CORNICE, 0, -bk, by).at({ ry: s * Math.PI / 2 }).at({ x: s * bw, z: s > 0 ? bz : bk }), WHITE);
  const [mw, m0, m1] = [0.66, 1.52, 3.2];
  const step = [[0, 0], [0.02, 0], [0.024, 0.012], [0.012, 0.02], [0.012, 0.034], [0.02, 0.042], [0, 0.048]];
  for (const [x, y, len, rz] of [[0, m0, mw, 0], [mw, (m0 + m1) / 2, (m1 - m0) / 2, Math.PI / 2], [0, m1, mw, Math.PI], [-mw, (m0 + m1) / 2, (m1 - m0) / 2, -Math.PI / 2]]) o.add('plaster', mould(step, -len - 0.024, len + 0.024, -0.024).at({ rz }).at({ x, y, z: bz }), WHITE);
  for (const s of [-1, 1]) {
    const x = s * 0.9;
    o.add('metal', [lathe([[0.045, 0], [0.045, 0.008], [0.02, 0.018], [0, 0.02]], d ? 20 : 9).at({ rx: Math.PI / 2 }).at({ x, y: 2.12, z: bz }), tube(curve([[x, 2.12, bz + 0.01], [x, 2.09, bz + 0.08], [x, 2.15, bz + 0.1]], d ? 5 : 2), 0.007, 7), lathe([[0.008, 2.15], [0.03, 2.158], [0.032, 2.166], [0.01, 2.168]], d ? 16 : 8).at({ x, z: bz + 0.1 })], m);
    o.add('glass', lathe([[0.03, 2.166], [0.046, 2.22], [0.04, 2.3], [0.046, 2.34]], d ? 20 : 9).at({ x, z: bz + 0.1 }), linear('#ffe8c4'));
    o.add('matte', lathe([[0.006, 2.168], [0.018, 2.2], [0.014, 2.24], [0, 2.28]], d ? 10 : 6, { crease: 80 }).at({ x, z: bz + 0.1 }), HUE.lamp, 0.8);
  }
  // on the mantel: a clock, a pair of candlesticks
  o.place('clock', { x: 0, y: 1.28, z: 0.06 });
  o.place('candlesticks', { x: -0.86, y: 1.28, z: 0.05, s: 0.42 });
  o.place('candlesticks', { x: 0.86, y: 1.28, z: 0.05, s: 0.42 });
  return o.finish(d, lib, { reach: 0.35 });
};

/** The wet bar: a panelled counter 1.6 by 5.2 m (its length along z), its marble top, sink, bottles and stools' rail. */
const wetbar = (gold) => (d, lib) => {
  const o = new Item('wetbar');
  const m = gold ? HUE.gold : HUE.brass;
  const [w, l] = [0.78, 2.58];
  o.add('walnut', slab(-w + 0.03, w - 0.03, 0.012, 1.02, -l + 0.03, l - 0.03, 0.002).crossGrain());
  o.add('matte', slab(-w + 0.06, w - 0.06, 0.011, 0.1, -l + 0.02, l - 0.02, 0), HUE.black);
  // reeded walnut all round over a black plinth
  const reed = (x, z, ry, len) => {
    const n = Math.round(len / (d ? 0.036 : 0.08));
    const s = [];
    for (let i = 0; i < n; i++) {
      const r = len / n / 2;
      const g = new Soup();
      g.crease = 80;
      const k = d ? 4 : 2;
      for (let j = 0; j < k; j++) {
        const [a, b] = [(j / k) * Math.PI, ((j + 1) / k) * Math.PI];
        const p = (q) => [-Math.cos(q) * r, Math.sin(q) * r];
        const [p0, p1] = [p(a), p(b)];
        g.quad([p0[0], 0.12, p0[1]], [p1[0], 0.12, p1[1]], [p1[0], 1.0, p1[1]], [p0[0], 1.0, p0[1]], [0.12, p0[0]], [0.12, p1[0]], [1, p1[0]], [1, p0[0]]);
      }
      s.push(g.shiftUv(i * 0.31, i * 0.17).at({ x: -len / 2 + (i + 0.5) * r * 2 }));
    }
    o.add('walnut', Soup.join(...s).at({ x, z, ry }));
  };
  reed(-w + 0.03, 0, -Math.PI / 2, l * 2 - 0.06);
  reed(w - 0.03, 0, Math.PI / 2, l * 2 - 0.06);
  reed(0, l - 0.03, 0, w * 2 - 0.06);
  reed(0, -l + 0.03, Math.PI, w * 2 - 0.06);
  o.add('nero', slab(-0.9, 0.9, 1.02, 1.07, -2.7, 2.7, 0.008));
  // the foot rail on its brackets
  const x = -w - 0.13;
  o.add('metal', rod([x, 0.19, -2.4], [x, 0.19, 2.4], 0.022, d ? 14 : 7), m);
  for (const z of [-2.4, 2.4]) o.add('metal', lathe([[0.022, 0], [0.03, 0.006], [0.028, 0.03], [0, 0.036]], d ? 14 : 7).at({ rx: Math.sign(z) * Math.PI / 2 }).at({ x, y: 0.19, z }), m);
  for (const z of [-2, -0.7, 0.7, 2]) o.add('metal', [rod([x, 0.19, z], [-w + 0.03, 0.19, z], 0.011, d ? 10 : 5), rod([x, 0.19, z], [x, 0.012, z], 0.011, d ? 10 : 5), lathe([[0.03, 0.012], [0.03, 0.018], [0.012, 0.022]], d ? 12 : 6).at({ x, z })], m);
  // a round sink with a swan-necked tap
  o.add('satin', lathe([[0.17, 1.0705], [0.166, 1.0732], [0.152, 1.0726], [0.148, 1.0716]], d ? 28 : 12), m);
  o.add('satin', disc(0.15, 1.0718, d ? 28 : 12).paint(([a, , c]) => 0.25 + 0.5 * Math.hypot(a, c) / 0.15), HUE.steel);
  o.add('metal', tube(curve([[0.24, 1.07, 0], [0.24, 1.3, 0], [0.2, 1.4, 0], [0.11, 1.4, 0], [0.06, 1.33, 0]], d ? 7 : 3), 0.011, d ? 12 : 6), m);
  o.add('metal', [lathe([[0.026, 1.07], [0.026, 1.078], [0.015, 1.084]], d ? 16 : 8).at({ x: 0.24 }), rod([0.24, 1.14, 0], [0.24, 1.15, 0.07], 0.006, 6)], m);
  // the bottles on a tray at one end, glasses at the other
  const bs = ['bottle-whisky', 'bottle-cognac', 'bottle-tall', 'bottle-gin', 'bottle-rum', 'bottle-liqueur'];
  o.add('metal', [slab(-0.3, 0.3, 1.071, 1.079, 1.3, 1.95, 0.003)], m);
  bs.forEach((b, i) => o.place(b, { x: -0.17 + (i % 3) * 0.17, y: 1.079, z: 1.48 + Math.floor(i / 3) * 0.24, ry: -Math.PI / 2 + (i % 2) * 0.3 }));
  for (let i = 0; i < 6; i++) o.place(i < 3 ? 'glass-wine' : 'glass-cocktail', { x: 0.14 - (i % 3) * 0.13, y: 1.07, z: i < 3 ? -1.7 : -1.45 });
  o.place('tumbler', { x: -0.55, y: 1.07, z: 0.5 });
  o.place('bowl-fruit', { x: -0.1, y: 1.07, z: -0.75 });
  for (const z of [-1.5, -0.5, 0.5, 1.5]) o.place('stool', { x: -1.35, z, ry: Math.PI / 2 });
  // three glass pendants over it
  for (const z of [-1.7, 0, 1.7]) {
    o.add('satin', [rod([0, 2.16, z], [0, H - 0.01, z], 0.0035, 5), lathe([[0.05, H - 0.022], [0.05, H - 0.002]], 12).at({ z }), lathe([[0.022, 2.07], [0.026, 2.09], [0.022, 2.15], [0.006, 2.17]], d ? 14 : 7).at({ z })], m);
    o.add('glass', lathe([[0.024, 2.12], [0.075, 2.08], [0.115, 1.98], [0.12, 1.88], [0.105, 1.8]], d ? 26 : 12).at({ z }), linear('#ffe0b0'));
    o.add('matte', lathe([[0, 1.93], [0.022, 1.95], [0.03, 1.985], [0.02, 2.03], [0.012, 2.07]], d ? 12 : 7, { crease: 80 }).at({ z }), HUE.lamp, 0.78);
  }
  return o.finish(d, lib, { reach: 0.3 });
};

/** The tablet by the elevator, on the wall behind it (z = -0.02), its screen lit. */
function tablet(d, lib) {
  const o = new Item('tablet');
  o.add('paint', slab(-0.2, 0.2, 1.2, 1.5, -0.004, 0.014, 0.004), HUE.ink);
  o.add('sheet', card(-0.185, 0.185, 1.215, 1.485, 0.0148, print('tablet')), 1, 0.36);
  // it stands off the hall's wall on a slim post
  o.add('satin', [slab(-0.03, 0.03, 0.012, 1.3, -0.03, -0.006, 0.004), slab(-0.14, 0.14, 0.012, 0.026, -0.12, 0.09, 0.005)], HUE.gun);
  return o.finish(d, lib, { reach: 0.2 });
}

/**
 * The gun wall's board: walnut frames round felt, a shelf, a strip of light. Hung on the wall, z = 0.
 * One for every size of a collection (`w` its half width): a whole wall of felt round one pistol
 * looked like a blackboard (client/src/world/home/furnish.ts GUN_BOARDS has the same numbers).
 */
const gunBoard = (name, w, y0, y1) => (d, lib) => {
  const o = new Item(name);
  o.add('felt', slab(-w + 0.06, w - 0.06, y0 + 0.06, y1 - 0.06, 0.004, 0.03, 0), linear('#a8977a'));
  const b = 0.004;
  o.add('walnut', [slab(-w, w, y0, y0 + 0.09, 0, 0.06, b), slab(-w, w, y1 - 0.09, y1, 0, 0.1, b), slab(-w, -w + 0.09, y0 + 0.09, y1 - 0.09, 0, 0.055, b), slab(w - 0.09, w, y0 + 0.09, y1 - 0.09, 0, 0.055, b)]);
  o.add('walnut', slab(-w - 0.02, w + 0.02, y0 - 0.03, y0, 0, 0.12, b));
  o.add('matte', slab(-w + 0.12, w - 0.12, y1 - 0.1, y1 - 0.092, 0.05, 0.085, 0), HUE.lamp, 0.7);
  return o.finish(d, lib, { reach: 0.2, ground: false, floor: false });
};

// --- outside ----------------------------------------------------------------------------------------------

const TEAK = linear('#d3a273');

/** The terrace every owner has: teak boards, a glass rail with a steel cap, a string of lamps on poles, two chairs. */
function terrace(d, lib) {
  const o = new Item('terrace');
  const T = TERRACE;
  const rnd = rng(58);
  const [x0, x1, z0, z1] = [X(T.x0) + 0.14, X(T.x1), Z(T.z0), Z(T.z1)];
  o.add('matte', quadUp([x0 - 0.12, x1, z0, z1], 0.002, () => [0, 0]), HUE.black);
  // boards along z, a groove between each two
  laid(z0, z1, x0 - 0.12, x1, 0.14, 2.6, 0.93, 0, 0, (r, [oz]) => {
    const [u, v, k] = [rnd() * 3, rnd() * 3, 0.7 + rnd() * 0.32];
    const s = new Soup();
    const [za, zb, xa, xb] = [r[0] + 0.001, r[1] - 0.001, r[2] + 0.003, r[3] - 0.003];
    s.quad([xa, 0.01, zb], [xb, 0.01, zb], [xb, 0.01, za], [xa, 0.01, za], [zb - oz + u, xa + v], [zb - oz + u, xb + v], [za - oz + u, xb + v], [za - oz + u, xa + v]);
    o.add('oak', s, dim(TEAK, k));
  });
  // the rail: panes 1.4 m wide on steel shoes, a round cap over them
  const pane = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.round(len / 1.4);
    const ry = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [(i / n) * len + 0.012, ((i + 1) / n) * len - 0.012];
      o.add('glass', slab(s0, s1, 0.08, 1.08, -0.006, 0.006, 0).at({ ry, x: ax, z: az }), linear('#cfe6e0'));
      for (const s of [s0 + 0.12, s1 - 0.12]) o.add('satin', slab(s - 0.03, s + 0.03, 0.012, 0.16, -0.022, 0.022, 0.003).at({ ry, x: ax, z: az }), HUE.steel);
    }
    o.add('metal', rod([ax, 1.1, az], [bx, 1.1, bz], 0.022, d ? 12 : 6), HUE.steel);
  };
  pane(x1 - 0.03, z0 + 0.03, x1 - 0.03, z1 - 0.03);
  pane(x0, z0 + 0.03, x1 - 0.03, z0 + 0.03);
  pane(x0, z1 - 0.03, x1 - 0.03, z1 - 0.03);
  // four slim poles and a string of warm lamps swagged between them
  const xm = X(-125.6);
  const at = [z0 + 0.25, Z(67.4), Z(74.6), z1 - 0.25];
  const wire = [];
  at.slice(0, -1).forEach((a, i) => {
    const b = at[i + 1];
    const n = 5;
    for (let k = 0; k < n * 2; k++) {
      const t = k / (n * 2);
      wire.push([xm, 3.02 - 0.34 * 4 * t * (1 - t), lerp(a, b, t)]);
      if (k % 2) {
        const p = wire.at(-1);
        o.add('matte', lathe([[0.012, 0], [0.012, -0.03], [0.008, -0.034]], 7).outward().at({ x: p[0], y: p[1], z: p[2] }), HUE.black);
        o.add('matte', lathe([[0, -0.105], [0.016, -0.1], [0.027, -0.08], [0.024, -0.055], [0.011, -0.03]], d ? 12 : 6, { crease: 80 }).at({ x: p[0], y: p[1], z: p[2] }), HUE.lamp, 0.8);
      }
    }
  });
  wire.push([xm, 3.02, at[3]]);
  o.add('matte', tube(wire, 0.005, 4), HUE.black);
  for (const z of [at[0], at[3]]) o.add('satin', [rod([xm, 0.01, z], [xm, 3.05, z], 0.022, d ? 10 : 6), lathe([[0.07, 0.01], [0.07, 0.022], [0.026, 0.03]], d ? 16 : 8).at({ x: xm, z })], HUE.iron);
  // planters of box along the flat's glass
  for (const z of [Z(62.2), Z(80.3)]) planterBox(o, d, X(-129.45), z, 1.5);
  return o.finish(d, lib, { reach: 0.4 });
}

/** A long planter of clipped green. */
function planterBox(o, d, x, z, l) {
  o.add('stone', slab(x - 0.2, x + 0.2, 0.012, 0.48, z - l / 2, z + l / 2, 0.006), linear('#7d7468'));
  o.add('soil', slab(x - 0.17, x + 0.17, 0.4, 0.465, z - l / 2 + 0.03, z + l / 2 - 0.03, 0), linear('#8a7a6a'));
  const rnd = rng(Math.round(z * 100) + 900);
  const n = d ? 620 : 170;
  const k = d ? 1 : 1.9;
  const s = new Soup();
  const c = [];
  for (let i = 0; i < n; i++) {
    const [u, v] = [rnd() * 2 - 1, rnd() * 2 - 1];
    const r = 0.8 + 0.2 * rnd();
    const y = 0.47 + (0.3 + 0.05 * noise(v * 5, z)) * Math.sqrt(Math.max(0, 1 - (u * r) ** 4)) * (0.35 + 0.65 * rnd() ** 0.5);
    const p = [x + u * r * 0.2, y, z + v * (l / 2 - 0.02)];
    const [a, tilt] = [rnd() * TAU, rnd() * 1.2 - 0.2];
    const w = 0.02 * k;
    const h = 0.034 * k;
    const dir = [Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)];
    const side = [-Math.sin(a), 0, Math.cos(a)];
    s.quad(p, p.map((q, j) => q + dir[j] * h * 0.5 + side[j] * w * 0.5), p.map((q, j) => q + dir[j] * h), p.map((q, j) => q + dir[j] * h * 0.5 - side[j] * w * 0.5), [0, 0], [0, 0], [0, 0], [0, 0]);
    const g = dim(mixed(linear('#38602a'), linear('#6f9444'), rnd()), 0.35 + 0.65 * Math.min(1, Math.max(0, (y - 0.46) / 0.3)));
    for (let j = 0; j < 6; j++) c.push(...g);
  }
  s.c = c.slice(0, s.p.length);
  o.add('leaf', s);
}

function lounger(d, lib) {
  const o = new Item('lounger');
  const b = d ? 0.004 : 0.002;
  // a teak frame, head to the flat (-x), slats under a deep cushion with a raised back
  for (const z of [-0.33, 0.33]) o.add('oak', slab(-0.44, 0.44, 0.16, 0.225, z - 0.02, z + 0.02, b), dim(TEAK, 0.85));
  for (const x of [-0.42, 0.42]) {
    o.add('oak', slab(x - 0.02, x + 0.02, 0.16, 0.225, -0.31, 0.31, b), dim(TEAK, 0.8));
    for (const z of [-0.32, 0.32]) o.add('oak', slab(x - 0.025, x + 0.025, 0.012, 0.18, z - 0.025, z + 0.025, b), dim(TEAK, 0.8));
  }
  for (let i = 0; i < 9; i++) o.add('oak', slab(-0.4 + i * 0.093, -0.4 + i * 0.093 + 0.06, 0.222, 0.238, -0.31, 0.31, 0.002).crossGrain(), dim(TEAK, 0.9));
  o.add('linen', cushion(0.84, 0.64, 0.12, { r: 0.04, crown: 0.018, sag: 0.008, fine: d ? 0.9 : 0.4, seed: 8, welt: d ? 0.005 : 0 }).map((s) => s.at({ y: 0.238 })), linear('#dcd6c8'));
  o.add('linen', pillow(0.5, 0.2, 0.12, { seed: 4, n: d ? 10 : 5 }).map((s) => s.at({ rx: -Math.PI / 2 + 0.15 }).at({ ry: Math.PI / 2 }).at({ x: -0.29, y: 0.4 })), linear('#3f7f86'));
  // a towel over the foot of it
  o.add('pile', cloth(0.16, 0.36, -0.35, 0.35, d ? 4 : 2, d ? 16 : 6, (x, z) => [x + noise(z * 6, 3) * 0.01, Math.min(0.375, 0.375 - Math.max(0, Math.abs(z) - 0.32) * 5) + 0.004 * noise(x * 30, z * 12), Math.max(-0.35, Math.min(0.35, z))], { thick: 0.004 }), HUE.white);
  return o.finish(d, lib, { reach: 0.25 });
}

/** The Penthouse's: an infinity pool to the terrace's edge, a round hot tub, a fire bowl, four loungers. */
function terracePool(d, lib) {
  const o = new Item('terrace-pool');
  const P = { x0: X(-128.2), x1: X(-122.6), z0: Z(63.6), z1: Z(78.4) };
  const b = d ? 0.008 : 0.004;
  const mosaic = linear('#2f9fc0');
  const wash = (s) => s.paint(([, y]) => 0.55 + 0.45 * Math.min(1, Math.max(0, (y + 0.1) / 0.4)));
  const cell = (nx, nz, f) => grid(nx, nz, f);
  // the basin's floor and sides in small tiles (the terrace gives it no depth: the light does)
  o.add('tile', cell(d ? 12 : 5, d ? 30 : 12, (u, v) => [lerp(P.x0, P.x1, u), 0.02, lerp(P.z1, P.z0, v)]), mosaic, 0.13);
  const T = { x0: P.x0 + 0.003, x1: P.x1, z0: P.z0 + 0.003, z1: P.z1 - 0.003 };
  for (const [a, c] of [[[T.x0, T.z1], [T.x0, T.z0]], [[T.x0, T.z0], [T.x1, T.z0]], [[T.x1, T.z1], [T.x0, T.z1]]]) o.add('tile', wash(cell(d ? 16 : 6, 1, (u, v) => [lerp(a[0], c[0], u), lerp(0.02, 0.33, v), lerp(a[1], c[1], u)])), mosaic, 0.12);
  // coping of pale stone round three sides, each a stone long
  const cope = (x0, x1, z0, z1, along) => {
    const len = along ? z1 - z0 : x1 - x0;
    const n = Math.round(len / 0.9);
    for (let i = 0; i < n; i++) {
      const [p, q] = [(i / n) * len + 0.002, ((i + 1) / n) * len - 0.002];
      const s = along ? slab(x0, x1, 0.012, 0.34, z0 + p, z0 + q, b) : slab(x0 + p, x0 + q, 0.012, 0.34, z0, z1, b);
      o.add('marble', s.shiftUv(i * 0.7, i * 0.43), dim(linear('#d9ccb6'), 0.93 + 0.1 * noise(i * 3.1, z0)));
    }
  };
  cope(P.x0 - 0.3, P.x0, P.z0, P.z1, true);
  cope(P.x0 - 0.3, P.x1, P.z0 - 0.3, P.z0, false);
  cope(P.x0 - 0.3, P.x1, P.z1, P.z1 + 0.3, false);
  // the far edge: a sheet of glass, the water level with its top
  o.add('glass', slab(P.x1, P.x1 + 0.03, 0.012, 0.3, P.z0 - 0.3, P.z1 + 0.3, 0), linear('#bfe6ea'));
  o.add('water', cell(d ? 8 : 4, d ? 20 : 8, (u, v) => [lerp(P.x0, P.x1, u), 0.29, lerp(P.z1, P.z0, v)]), linear('#1583a8'));
  // steps down at one corner and a ladder of steel
  for (const z of [P.z1 - 1.0, P.z1 - 1.5]) o.add('metal', tube(curve([[P.x0 + 0.22, 0.05, z], [P.x0 + 0.2, 0.5, z], [P.x0 + 0.05, 0.78, z], [P.x0 - 0.12, 0.72, z], [P.x0 - 0.16, 0.35, z]], d ? 7 : 3), 0.019, d ? 10 : 6), HUE.steel);
  // lamps under the water along the inner side
  for (const z of [66, 69, 72, 75]) o.add('matte', lathe([[0, 0], [0.07, 0]], 14).at({ rz: -Math.PI / 2 }).at({ x: P.x0 + 0.004, y: 0.17, z: Z(z) }), linear('#c8f4ff'), 0.85);
  // --- the hot tub: slatted cedar under a stone rim, a bench inside, the water moving
  const [tx, tz] = [X(-125.4), Z(80.6)];
  const seg = d ? 48 : 22;
  const staves = d ? 56 : 28;
  for (let i = 0; i < staves; i++) {
    const a = (i / staves) * TAU;
    const w = (TAU / staves) * 1.22 - 0.006;
    o.add('oak', box(w, 0.53, 0.03, 0.003).at({ x: 0, y: 0.277, z: 1.205 }).at({ ry: a, x: tx, z: tz }), dim(TEAK, 0.6 + 0.22 * noise(i * 2.7, 4)));
  }
  o.add('marble', lathe([[1.0, 0.54], [1.25, 0.54], [1.262, 0.552], [1.262, 0.608], [1.25, 0.62], [1.02, 0.62], [1.005, 0.605], [1.0, 0.5]], seg).at({ x: tx, z: tz }), linear('#d9ccb6'));
  o.add('tile', lathe([[1.0, 0.5], [1.0, 0.36], [0.7, 0.35], [0.7, 0.05], [0, 0.05]], seg).flip().outward().flip().at({ x: tx, z: tz }), mosaic, 0.22);
  o.add('water', lathe([[1.0, 0.565], [0.6, 0.566], [0.25, 0.566], [0, 0.566]], seg).at({ x: tx, z: tz }), linear('#2fc0dc'));
  o.add('metal', [-0.3, 0.3].map((q) => tube(curve([[0.98, 0.45, q * 0.8], [1.1, 0.85, q * 0.8], [1.3, 0.85, q * 0.8], [1.4, 0.4, q * 0.8], [1.4, 0.02, q * 0.8]], d ? 7 : 3), 0.018, d ? 10 : 6).at({ ry: Math.PI * 0.75, x: tx, z: tz })), HUE.steel);
  // --- the fire pit: a stone drum, a copper bowl of dark pebbles, flames among them
  const [fx, fz] = [X(-125.4), Z(61.6)];
  o.add('stone', lathe([[0.7, 0.012], [0.72, 0.03], [0.72, 0.34]], seg).at({ x: fx, z: fz }), linear('#a59a8c'));
  o.add('nero', lathe([[0.72, 0.34], [0.75, 0.345], [0.758, 0.36], [0.758, 0.405], [0.745, 0.42], [0.5, 0.42], [0.48, 0.41], [0.46, 0.38]], seg).at({ x: fx, z: fz }));
  o.add('metal', lathe([[0.48, 0.412], [0.46, 0.4], [0.3, 0.37], [0, 0.36]], seg).at({ x: fx, z: fz }), HUE.copper);
  const rnd = rng(66);
  for (let i = 0; i < (d ? 90 : 30); i++) {
    const [r, a] = [Math.sqrt(rnd()) * 0.42, rnd() * TAU];
    const k = (d ? 0.026 : 0.044) + rnd() * 0.02;
    o.add('paint', lathe([[0, -k * 0.6], [k * 0.8, -k * 0.3], [k, 0], [k * 0.7, k * 0.42], [0, k * 0.6]], d ? 7 : 5, { crease: 80 }).at({ ry: rnd() * 6, rx: rnd() * 0.5, x: fx + Math.sin(a) * r, y: 0.39 + rnd() * 0.02, z: fz + Math.cos(a) * r }), dim(HUE.char, 0.5 + rnd()));
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const r = i ? 0.17 : 0;
    for (const t of [0, Math.PI / 2]) o.add('flame', flame(0.5, i ? 0.52 : 0.75, i).at({ ry: a + t }).at({ x: fx + Math.sin(a) * r, y: 0.38, z: fz + Math.cos(a) * r }));
  }
  for (const z of [65.2, 68.2, 71.2, 74.2]) o.place('lounger', { x: X(-129.15), z: Z(z) });
  return o.finish(d, lib, { reach: 0.4 });
}

export const ROOM_PIECES = {
  downlight,
  lounger,
  'rooms-1': rooms(1),
  'rooms-2': rooms(2),
  'rooms-3': rooms(3),
  fireplace: fireplace(false),
  'fireplace-gold': fireplace(true),
  wetbar: wetbar(false),
  'wetbar-gold': wetbar(true),
  tablet,
  'gun-board': gunBoard('gun-board', 2.65, 0.95, 2.75),
  'gun-board-1': gunBoard('gun-board-1', 0.62, 1.66, 2.36),
  'gun-board-2': gunBoard('gun-board-2', 0.68, 1.4, 2.6),
  'gun-board-3': gunBoard('gun-board-3', 0.7, 0.95, 2.75),
  'gun-board-6': gunBoard('gun-board-6', 1.32, 0.95, 2.75),
  'gun-board-9': gunBoard('gun-board-9', 1.95, 0.95, 2.75),
  terrace,
  'terrace-pool': terracePool,
};
