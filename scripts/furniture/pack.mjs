// Writes pieces (kit.mjs) as one GLB: a node a piece, a primitive a material, every attribute
// quantized to what the eye can tell (positions to 0.05 mm, normals to a degree), so forty pieces
// of furniture are one download of a few hundred kilobytes. No Draco or meshopt compression: the
// client has no decoder for either (the site's CSP allows no wasm).

import { Document, NodeIO, VertexLayout } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';

/** UVs are stored as metres over this (client/src/world/pieces.ts multiplies it back). */
export const UV_RANGE = 8;

/**
 * One material's corners as an indexed, quantized vertex list. `unit`: its UVs are a picture's own
 * (0..1), not metres. `coarse`: normals, colours and metres kept to fewer steps (a smaller download);
 * `bare`: its material has no picture, so no UVs are kept. `s.a`, where a part has it, is the
 * colours' fourth number (255 without).
 */
export function indexed(s, scale, unit = false, { coarse = false, bare = false } = {}) {
  const near = (v, step, m) => (coarse ? Math.max(-m, Math.min(m, Math.round(v / step) * step)) : v);
  const n = s.p.length / 3;
  const pos = new Int16Array(n * 3);
  const nrm = new Int8Array(n * 3);
  const uv = unit ? new Uint16Array(n * 2) : new Int16Array(n * 2);
  const col = new Uint8Array(n * 4);
  const index = new Uint32Array(n);
  const seen = new Map();
  let out = 0;
  const q = (v, m) => Math.max(-m, Math.min(m, Math.round(v * m)));
  // (a texture that repeats can start anywhere: each part's metres are brought near its own origin)
  const from = [0, 0];
  if (!unit) for (let k = 0; k < 2; k++) from[k] = Math.round(mean(s.t, k));
  for (let i = 0; i < n; i++) {
    const v = [];
    for (let k = 0; k < 3; k++) v.push(q(s.p[i * 3 + k] / scale, 32767));
    for (let k = 0; k < 3; k++) v.push(near(q(s.n[i * 3 + k], 127), 3, 126));
    for (let k = 0; k < 2; k++) v.push(bare ? 0 : unit ? Math.max(0, Math.min(65535, Math.round(s.t[i * 2 + k] * 65535))) : near(q((s.t[i * 2 + k] - from[k]) / UV_RANGE, 32767), 2, 32766));
    for (let k = 0; k < 3; k++) v.push(near(Math.max(0, Math.min(255, Math.round(s.c[i * 3 + k] * 255))), 3, 255));
    v.push(s.a ? near(Math.max(0, Math.min(255, Math.round(s.a[i] * 255))), 3, 255) : 255);
    const key = v.join();
    let at = seen.get(key);
    if (at === undefined) {
      at = out++;
      seen.set(key, at);
      pos.set(v.slice(0, 3), at * 3);
      nrm.set(v.slice(3, 6), at * 3);
      uv.set(v.slice(6, 8), at * 2);
      col.set(v.slice(8, 12), at * 4);
    }
    index[i] = at;
  }
  // triangles whose corners fell together are gone; the rest in the order a graphics card's cache likes
  const keep = [];
  for (let i = 0; i < n; i += 3) if (index[i] !== index[i + 1] && index[i + 1] !== index[i + 2] && index[i] !== index[i + 2]) keep.push(index[i], index[i + 1], index[i + 2]);
  const idx = new Uint32Array(keep);
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, false);
  const move = (a, k) => {
    const o = new a.constructor(unique * k);
    for (let i = 0; i < out; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < k; c++) o[remap[i] * k + c] = a[i * k + c];
    return o;
  };
  return { pos: move(pos, 3), nrm: move(nrm, 3), uv: move(uv, 2), col: move(col, 4), idx: unique < 65536 ? new Uint16Array(idx) : idx, vertices: unique, triangles: idx.length / 3 };
}

function mean(a, k) {
  let min = Infinity;
  let max = -Infinity;
  for (let i = k; i < a.length; i += 2) {
    min = Math.min(min, a[i]);
    max = Math.max(max, a[i]);
  }
  return (min + max) / 2;
}

/** The pieces as a GLB's bytes. `unit(mat)`: that material's UVs are a picture's own. */
export async function writePack(pieces, unit) {
  await MeshoptEncoder.ready;
  const doc = new Document();
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  const buffer = doc.createBuffer();
  const scene = doc.createScene('furniture');
  const mats = new Map();
  const report = [];
  for (const piece of pieces) {
    const { min, max } = piece.bounds();
    const scale = Math.max(...min.map(Math.abs), ...max.map(Math.abs));
    const mesh = doc.createMesh(piece.name);
    let tris = 0;
    let verts = 0;
    for (const [name, s] of piece.parts) {
      const g = indexed(s, scale, unit(name));
      tris += g.triangles;
      verts += g.vertices;
      if (!mats.has(name)) mats.set(name, doc.createMaterial(name));
      const acc = (type, array, normalized) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
      mesh.addPrimitive(
        doc
          .createPrimitive()
          .setMaterial(mats.get(name))
          .setIndices(acc('SCALAR', g.idx, false))
          .setAttribute('POSITION', acc('VEC3', g.pos, true))
          .setAttribute('NORMAL', acc('VEC3', g.nrm, true))
          .setAttribute('TEXCOORD_0', acc('VEC2', g.uv, true))
          .setAttribute('COLOR_0', acc('VEC4', g.col, true)),
      );
    }
    scene.addChild(doc.createNode(piece.name).setMesh(mesh).setScale([scale, scale, scale]));
    report.push({ name: piece.name, tris, verts, parts: [...piece.parts.keys()], min, max });
  }
  const io = new NodeIO().registerExtensions([KHRMeshQuantization]).setVertexLayout(VertexLayout.SEPARATE);
  return { bytes: await io.writeBinary(doc), report };
}
