// The pieces that come from Poly Haven's models (CC0) rather than from code: read from the staging
// folder, thinned to what a room needs, scaled to furniture-spec.ts's sizes and cut where a piece
// calls for it. Their textures are repacked by textures.mjs.

import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Piece, Soup, lathe, lerp } from './kit.mjs';

const cache = new Map();

/** A model's nodes as { name, positions, normals, uvs, index }, in the model's own metres. */
async function read(stage, id) {
  if (!cache.has(id)) {
    cache.set(
      id,
      (async () => {
        const doc = await new NodeIO().read(join(stage, 'ph-models', id, `${id}.gltf`));
        const out = [];
        for (const node of doc.getRoot().listNodes()) {
          const mesh = node.getMesh();
          if (!mesh) continue;
          const m = node.getWorldMatrix();
          const move = (p, w) => [0, 1, 2].map((k) => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + w * m[12 + k]);
          for (const prim of mesh.listPrimitives()) {
            const [P, N, T] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((s) => prim.getAttribute(s));
            const n = P.getCount();
            const p = new Float32Array(n * 3);
            const nr = new Float32Array(n * 3);
            const t = new Float32Array(n * 2);
            for (let i = 0; i < n; i++) {
              p.set(move(P.getElement(i, []), 1), i * 3);
              const d = move(N.getElement(i, []), 0);
              const l = Math.hypot(...d) || 1;
              nr.set(d.map((v) => v / l), i * 3);
              t.set(T.getElement(i, []), i * 2);
            }
            out.push({ name: node.getName(), mat: prim.getMaterial()?.getName() ?? '', p, n: nr, t, index: new Uint32Array(prim.getIndices().getArray()) });
          }
        }
        return out;
      })(),
    );
  }
  return cache.get(id);
}

/**
 * A model's nodes matching `which` as loose triangles, thinned to about `tris` of them (its
 * outline, creases and texture seams kept as far as that allows).
 */
export async function found(stage, id, { which = /./, mat = /./, tris = Infinity, seams = 0.4 } = {}) {
  await MeshoptSimplifier.ready;
  const parts = (await read(stage, id)).filter((x) => which.test(x.name) && mat.test(x.mat));
  const total = parts.reduce((n, x) => n + x.index.length / 3, 0);
  const s = new Soup();
  s.n = [];
  for (const x of parts) {
    let index = x.index;
    if (tris < total) {
      const n = x.p.length / 3;
      const extra = new Float32Array(n * 5);
      for (let i = 0; i < n; i++) extra.set([x.n[i * 3], x.n[i * 3 + 1], x.n[i * 3 + 2], x.t[i * 2], x.t[i * 2 + 1]], i * 5);
      const want = Math.max(3, Math.floor((index.length / 3) * (tris / total))) * 3;
      [index] = MeshoptSimplifier.simplifyWithAttributes(index, x.p, 3, extra, 5, [seams, seams, seams, 1, 1], null, want, 1);
      // what the careful way can't bring down far enough (leaves in hundreds of islands), the plain way does
      if (index.length > want * 1.25) [index] = MeshoptSimplifier.simplifySloppy(index, x.p, 3, null, want, 1);
    }
    for (const i of index) {
      s.p.push(x.p[i * 3], x.p[i * 3 + 1], x.p[i * 3 + 2]);
      s.n.push(x.n[i * 3], x.n[i * 3 + 1], x.n[i * 3 + 2]);
      s.t.push(x.t[i * 2], x.t[i * 2 + 1]);
    }
  }
  return s;
}

/** Points through `f`, the normals bent by the same scale (sx, sy, sz at the point). */
function stretch(s, f, scale) {
  const out = s.map(f);
  out.n = [];
  for (let i = 0; i < s.n.length; i += 3) {
    const k = scale([s.p[i], s.p[i + 1], s.p[i + 2]]);
    const n = [s.n[i] / k[0], s.n[i + 1] / k[1], s.n[i + 2] / k[2]];
    const l = Math.hypot(...n) || 1;
    out.n.push(...n.map((v) => v / l));
  }
  return out;
}

/** The part of a shape with x over `at`, cut cleanly through its faces. */
function cutBelow(s, at) {
  const out = new Soup();
  out.n = [];
  for (let i = 0; i < s.count; i += 3) {
    let poly = [0, 1, 2].map((k) => ({ p: s.p.slice((i + k) * 3, (i + k) * 3 + 3), n: s.n.slice((i + k) * 3, (i + k) * 3 + 3), t: s.t.slice((i + k) * 2, (i + k) * 2 + 2) }));
    const next = [];
    poly.forEach((a, k) => {
      const b = poly[(k + 1) % 3];
      const [ia, ib] = [a.p[0] >= at, b.p[0] >= at];
      if (ia) next.push(a);
      if (ia !== ib) {
        const t = (at - a.p[0]) / (b.p[0] - a.p[0]);
        const mix = (u, v) => u.map((x, j) => lerp(x, v[j], t));
        next.push({ p: mix(a.p, b.p), n: mix(a.n, b.n), t: mix(a.t, b.t) });
      }
    });
    poly = next;
    for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) {
      out.p.push(...v.p);
      out.n.push(...v.n);
      out.t.push(...v.t);
    }
  }
  return out;
}

const SOFA = { x: 0.9035, z0: -0.478, z1: 0.34, seat: 0.41, top: 0.71 };

/** The lounge's chesterfield: sofa_02 at the plan's length, its seat brought to the plan's height. */
export async function sofa(name, spec, { d, stage }) {
  const out = new Piece(name);
  const s = await found(stage, 'sofa_02', { tris: d ? Infinity : 700 });
  const top = 0.78;
  const k = [(spec.w / 2 - 0.004) / SOFA.x, spec.top / SOFA.seat, (spec.d - 0.01) / (SOFA.z1 - SOFA.z0)];
  const up = (top - spec.top) / (SOFA.top - SOFA.seat);
  const mid = (SOFA.z0 + SOFA.z1) / 2;
  out.add(
    'sofa',
    stretch(
      s,
      ([x, y, z]) => [x * k[0], y <= SOFA.seat ? y * k[1] : spec.top + (y - SOFA.seat) * up, (z - mid) * k[2]],
      ([, y]) => [k[0], y <= SOFA.seat ? k[1] : up, k[2]],
    ),
  );
  return out.shade({ reach: 0.35, rays: d ? 72 : 48, least: 0.35 });
}

/** Its club chair: the same sofa's two ends brought together. */
export async function clubChair(name, spec, { d, stage }) {
  const out = new Piece(name);
  const s = await found(stage, 'sofa_02', { tris: d ? Infinity : 1300 });
  // between two of the back's buttons, so the buttoning runs on across the join
  const cut = 0.4955;
  const k = [(spec.w / 2 - 0.004) / (SOFA.x - cut), spec.top / SOFA.seat, (spec.d - 0.01) / (SOFA.z1 - SOFA.z0)];
  const up = (spec.h - 0.01 - spec.top) / (SOFA.top - SOFA.seat);
  const mid = (SOFA.z0 + SOFA.z1) / 2;
  const half = stretch(
    cutBelow(s, cut),
    ([x, y, z]) => [(x - cut) * k[0], y <= SOFA.seat ? y * k[1] : spec.top + (y - SOFA.seat) * up, (z - mid) * k[2]],
    ([, y]) => [k[0], y <= SOFA.seat ? k[1] : up, k[2]],
  );
  out.add('sofa', [half, half.mirror()]);
  return out.shade({ reach: 0.35, rays: d ? 72 : 48, least: 0.35 });
}

/**
 * A leafy plant a metre tall over its soil, its spread kept inside what the plan allows it
 * (layout.ts LEAVES: `r` metres from its stem, nothing under `from`).
 */
export async function plant(name, { id, which, mat, tris, y0, y1, r, from = 0.02, stem = [0, 0] }, { d, stage }) {
  const out = new Piece(name);
  const s = await found(stage, id, { which, tris: d ? tris[0] : tris[1], seams: 0.15 });
  const k = 1 / (y1 - y0);
  let far = 0;
  for (let i = 0; i < s.p.length; i += 3) far = Math.max(far, Math.hypot(s.p[i] - stem[0], s.p[i + 2] - stem[1]));
  const kx = Math.min(k, (r - 0.01) / far);
  out.add(
    mat,
    stretch(
      s,
      ([x, y, z]) => {
        const h = (y - y0) * k;
        const [px, pz] = [(x - stem[0]) * kx, (z - stem[1]) * kx];
        // a leaf that hangs below the soil is lifted to lie over the planter's rim
        return [px, h < from ? from + (h - from) * (Math.hypot(px, pz) > 0.16 ? 0.02 : 0.15) : h, pz];
      },
      () => [kx, k, kx],
    ),
  );
  // what it grows from, sunk in the planter's soil, wearing the bit of leaf at the plant's own foot
  let foot = 0;
  for (let i = 1; i < s.count; i++) if (Math.hypot(s.p[i * 3] - stem[0], s.p[i * 3 + 1] - y0, s.p[i * 3 + 2] - stem[1]) < Math.hypot(s.p[foot * 3] - stem[0], s.p[foot * 3 + 1] - y0, s.p[foot * 3 + 2] - stem[1])) foot = i;
  const crown = lathe([[0.012, -0.1], [0.022, -0.03], [0.02, 0.012], [0, 0.02]], d ? 9 : 5);
  crown.t = crown.t.map((_, i) => s.t[foot * 2 + (i % 2)]);
  out.add(mat, crown);
  return out.shade({ reach: 0.5, rays: d ? 48 : 32, least: 0.3, floor: true });
}

/**
 * The chandelier, a metre from its ceiling plate (y = 0) down to its drop: Chandelier_02 with its
 * linen shades and its glass bowl taken out to a material of their own, lit from inside.
 */
export async function chandelier(name, { d, stage }) {
  const out = new Piece(name);
  const [y0, y1] = [0.0597, 0.9078];
  const k = 1 / (y1 - y0);
  const hang = (s) => stretch(s, ([x, y, z]) => [x * k, (y - y1) * k, z * k], () => [1, 1, 1]);
  const s = await found(stage, 'Chandelier_02', { mat: /02$/, tris: d ? 8500 : 1500, seams: 0.25 });
  const lit = new Soup();
  const body = new Soup();
  lit.n = [];
  body.n = [];
  for (let i = 0; i < s.count; i += 3) {
    const u = (s.t[i * 2] + s.t[i * 2 + 2] + s.t[i * 2 + 4]) / 3;
    const v = (s.t[i * 2 + 1] + s.t[i * 2 + 3] + s.t[i * 2 + 5]) / 3;
    // where the shades' linen and the bowl lie in its picture
    const to = (u > 0.671 && v < 0.63) || Math.hypot(u - 0.508, v - 0.754) < 0.2 ? lit : body;
    to.p.push(...s.p.slice(i * 3, i * 3 + 9));
    to.n.push(...s.n.slice(i * 3, i * 3 + 9));
    to.t.push(...s.t.slice(i * 2, i * 2 + 6));
  }
  out.add('chandelier', hang(body)).add('chandelier-lit', hang(lit));
  // the bulbs drawn in a hair, so a socket's rim never lies on the glass in it (zfight.ts)
  const bulbs = await found(stage, 'Chandelier_02', { mat: /bulb$/, tris: d ? 420 : 90 });
  bulbs.p = bulbs.p.map((v, i) => v - bulbs.n[i] * 0.0008);
  out.add('bulb', hang(bulbs));
  return out.shade({ reach: 0.2, rays: d ? 40 : 24, least: 0.45, floor: false, skip: ['chandelier-lit', 'bulb'] });
}

/** A found model set at the origin at its own size times `k`, for a piece that takes it in. */
export async function prop(stage, id, { tris, k = 1, which } = {}) {
  const s = await found(stage, id, { tris, which });
  return stretch(s, (p) => p.map((v) => v * k), () => [1, 1, 1]);
}
