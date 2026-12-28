// Writes the home pack (client/public/assets/models/home-*.bin; client/src/world/home/pack.ts reads
// it): every piece's shape quantized like the furniture's (../pack.mjs), each stored once however
// many places it stands in, and a list of what stands where in every piece.
//
// A format of its own because a GLB of the same shapes gzips to twice the size: here every number is
// kept as its difference from the vertex before, low bytes and high bytes apart, the way the baked
// light is (client/src/world/light/load.ts), and undoing that is a loop, with no decoder to load.
//
//   'HOME', the head's length (both uint32), the head as JSON, then five streams, each a part after
//   another: positions (x, y, z), normals, UVs, colours, corners.

import { MeshoptEncoder } from 'meshoptimizer';
import { indexed } from '../pack.mjs';

/** Materials with no picture: their corners keep no UVs. */
export const isBare = (mat) => /^(metal|satin|paint|matte|glass|crystal|smoke|shadow|silk|water|mirror|leaf|bottle|plaster|sky)$/.test(mat);
/** Materials whose UVs are a picture's own (0..1), not metres. */
export const isPicture = (mat) => /^(@|sheet|statue|master|abstract|print|wool|persian|silkrug|label|leaf-a|leaf-b|shade-c)/.test(mat);
/** Polished: their normals are kept as fine as they come, or a highlight steps across them. */
const isPolished = (mat) => /^(metal|satin|paint|mirror|glass|smoke|statue|silk)/.test(mat);

/** Positions to the nearest third of a millimetre, finer on small things, coarser on the rooms. */
const grain = (size) => (size > 9 ? size / 30000 : Math.min(0.00032, Math.max(0.00004, size / 6000)));

const zig = (v) => (v << 1) ^ (v >> 31);

/** A run of numbers, `k` to a vertex, as differences: a plane of low bytes and (for 16 bits) one of high bytes a component. */
function planes(a, k, wide) {
  const n = a.length / k;
  const out = [];
  for (let c = 0; c < k; c++) {
    const lo = Buffer.alloc(n);
    const hi = Buffer.alloc(wide ? n : 0);
    let was = 0;
    for (let i = 0; i < n; i++) {
      const v = a[i * k + c];
      const z = zig(wide ? ((v - was) << 16) >> 16 : ((v - was) << 24) >> 24);
      was = v;
      lo[i] = z & 255;
      if (wide) hi[i] = (z >> 8) & 255;
    }
    out.push(lo, hi);
  }
  return out;
}

/** Triangles' corners, each as how far back it is from the newest vertex seen. */
function corners(idx) {
  const lo = Buffer.alloc(idx.length);
  const hi = Buffer.alloc(idx.length);
  let top = 0;
  for (let i = 0; i < idx.length; i++) {
    const d = top - idx[i];
    if (d < 0) throw new Error('corners out of order');
    lo[i] = d & 255;
    hi[i] = d >> 8;
    if (d === 0) top++;
  }
  return [lo, hi];
}

export async function writeHome(pieces) {
  await MeshoptEncoder.ready;
  const names = [];
  const matId = (m) => (names.includes(m) ? names.indexOf(m) : names.push(m) - 1);
  const meshes = [];
  const meshOf = new Map();
  const put = {};
  const report = [];
  const streams = [[], [], [], [], []];
  const by = new Map(pieces.map((p) => [p.name, p]));
  for (const piece of pieces) {
    let [tris, verts] = [0, 0];
    if (piece.parts.size) {
      const { min, max } = piece.bounds();
      const scale = grain(Math.max(...max.map((v, i) => v - min[i]))) * 32767;
      const far = Math.max(...min.map(Math.abs), ...max.map(Math.abs));
      if (far > scale) throw new Error(`${piece.name} reaches ${far.toFixed(2)} m, over the ${scale.toFixed(2)} m its steps allow`);
      const parts = [];
      for (const [name, s] of piece.parts) {
        const bare = isBare(name);
        // (colours go as their square roots: a dark wood has as many steps as a pale one)
        const g = indexed({ ...s, c: s.c.map((v) => Math.sqrt(Math.max(0, Math.min(1, v)))) }, scale, isPicture(name), { coarse: !isPolished(name), bare });
        if (g.vertices > 65535) throw new Error(`${piece.name}'s ${name} has ${g.vertices} corners, over 65535`);
        tris += g.triangles;
        verts += g.vertices;
        parts.push(matId(name), g.vertices, g.triangles);
        streams[0].push(...planes(g.pos, 3, true));
        streams[1].push(...planes(g.nrm, 3, false));
        if (!bare) streams[2].push(...planes(g.uv, 2, true));
        streams[3].push(...planes(g.col, 4, false));
        streams[4].push(...corners(g.idx));
      }
      meshOf.set(piece.name, meshes.length);
      meshes.push([Math.round(scale * 1e6) / 1e6, ...parts]);
    }
    // what stands in it, and in that, all in one list
    const list = meshOf.has(piece.name) ? [[meshOf.get(piece.name)]] : [];
    const stand = (kids, m0, tint0) => {
      for (const k of kids) {
        const m = mul(m0, trs(k));
        const tint = k.tint ?? tint0;
        if (meshOf.has(k.name)) list.push([meshOf.get(k.name), ...m.filter((_, i) => i % 4 < 3).map((v) => Math.round(v * 1e4) / 1e4), ...(tint ? tint.map((v) => Math.round(v * 1e3) / 1e3) : [])]);
        stand(by.get(k.name).kids, m, tint);
      }
    };
    stand(piece.kids, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], null);
    put[piece.name] = list;
    report.push({ name: piece.name, tris, verts, kids: list.length - 1, parts: [...piece.parts.keys()] });
  }
  const head = JSON.stringify({ mats: names.map((n) => [n, isBare(n) ? 0 : isPicture(n) ? 2 : 1]), meshes, put });
  const json = Buffer.from(head.padEnd(Math.ceil(head.length / 4) * 4));
  const start = Buffer.alloc(8);
  start.write('HOME', 0, 'latin1');
  start.writeUInt32LE(json.length, 4);
  return { bytes: Buffer.concat([start, json, ...streams.flat()]), report, all: (name) => put[name].reduce((n, [i]) => n + meshes[i].reduce((t, v, q) => t + (q && q % 3 === 0 ? v : 0), 0), 0) };
}

/** A placement as a column-major matrix (three's YXZ turn). */
export function trs({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1 }) {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  return [
    (c * e + d * b * f) * s, a * f * s, (c * b * f - d * e) * s, 0,
    (d * b * e - c * f) * s, a * e * s, (d * f + c * b * e) * s, 0,
    a * d * s, -b * s, a * c * s, 0,
    x, y, z, 1,
  ];
}
export function mul(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}
