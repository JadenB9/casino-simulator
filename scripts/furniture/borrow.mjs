// Pieces the apartments' pack already has (client/public/assets/models/home-*.bin), taken out of it
// for the floor's own rooms: everything standing in a piece as one, in the floor's materials
// (client world/pieces.ts), so the bar's piano needs none of the apartments' files.

import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import * as THREE from 'three';
import { partGeometry, readShapes } from '../../client/src/render/shape-pack.ts';
import { UV_RANGE } from './pack.mjs';
import { Piece } from './kit.mjs';

/** The apartments' materials in the floor's. Null: left out (a contact shadow: the floor casts its own). */
const AS = {
  shadow: null,
  metal: 'plain-metal',
  satin: 'plain-satin',
  paint: 'plain-paint',
  lacquer: 'plain-paint',
  silk: 'plain-paint',
  sheet: 'plain-paint',
  matte: 'plain-matte',
  felt: 'plain-matte',
  linen: 'plain-matte',
  plaster: 'plain-matte',
  velvet: 'plain-matte',
  leather: 'plain-leather',
  walnut: 'wood',
  oak: 'wood',
  glass: 'glass-clear',
  crystal: 'glass-clear',
  nero: 'marble',
  marble: 'enamel',
  bottle: 'bottle',
  label: 'label',
  leaf: 'frond',
};
const line = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

const STILL = [0, 0, 0];
const packs = new Map();
const read = (q) => {
  if (!packs.has(q)) {
    const b = readFileSync(`client/public/assets/models/home-${q}.bin`);
    packs.set(q, readShapes(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
  }
  return packs.get(q);
};
let sheet = null;

/**
 * `from` out of the pack of quality `q`, moved by `by`; triangles for which `drop([x, y, z], material)`
 * holds are left out, and `nudge([x, y, z], material)` moves a corner by [dx, dy, dz] metres
 * (the apartments let two surfaces lie nearer than the floor does).
 */
export async function borrow(name, from, q, { by = [0, 0, 0], drop = () => false, nudge = () => STILL } = {}) {
  sheet ??= await sharp('client/public/assets/textures/home/sheet-c.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pack = read(q);
  const puts = pack.pieces.get(from);
  if (!puts) throw new Error(`the apartments have no "${from}"`);
  const out = new Piece(name);
  for (const put of puts) {
    for (const part of pack.meshes[put.mesh]) {
      const mat = AS[part.mat];
      if (mat === undefined) throw new Error(`${from}: no floor material for "${part.mat}"`);
      if (mat === null) continue;
      if (!out.parts.has(mat)) out.parts.set(mat, { p: [], n: [], t: [], c: [] });
      const to = out.parts.get(mat);
      const g = partGeometry(part);
      const [P, N, U, C] = ['position', 'normal', 'uv', 'color'].map((k) => g.getAttribute(k));
      // (the shape is shared by everything it stands in: read through the placing, never moved itself)
      const turn = new THREE.Matrix3().getNormalMatrix(put.m);
      const point = (i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(put.m);
      const normal = (i) => new THREE.Vector3().fromBufferAttribute(N, i).applyMatrix3(turn).normalize();
      const picture = part.uv instanceof Uint16Array;
      const colour = (i) => {
        // (its colours are stored as their roots; a sheet's picture is dabbed in at its corners)
        let c = [C.getX(i), C.getY(i), C.getZ(i)].map((v) => v * v);
        if (put.tint) c = [c[0] * put.tint.r, c[1] * put.tint.g, c[2] * put.tint.b];
        if (part.mat === 'sheet') {
          const { width, height, channels } = sheet.info;
          const x = Math.min(width - 1, Math.floor(U.getX(i) * width));
          const y = Math.min(height - 1, Math.floor(U.getY(i) * height));
          c = c.map((v, k) => v * line(sheet.data[(y * width + x) * channels + k] / 255));
        }
        return c;
      };
      for (let t = 0; t < part.idx.length; t += 3) {
        const tri = [part.idx[t], part.idx[t + 1], part.idx[t + 2]];
        const at = tri.map(point);
        const mid = ['x', 'y', 'z'].map((k) => (at[0][k] + at[1][k] + at[2][k]) / 3);
        if (drop(mid, part.mat)) continue;
        for (const [k, i] of tri.entries()) {
          const more = nudge(at[k].toArray(), part.mat);
          to.p.push(at[k].x + by[0] + more[0], at[k].y + by[1] + more[1], at[k].z + by[2] + more[2]);
          to.n.push(...normal(i).toArray());
          to.t.push(...(U ? [U.getX(i), U.getY(i)].map((v) => (picture ? v : v * UV_RANGE)) : [0, 0]));
          to.c.push(...colour(i));
        }
      }
    }
  }
  return out;
}
