#!/usr/bin/env node
// The cars, made from openly licensed models (scripts/cars/sources.mjs says which, by whom and how
// each is used; docs/CREDITS.md credits them). For every car this takes the source model apart,
// sorts its triangles into the game's car materials (client/src/world/cars/materials.ts), lifts off
// one wheel, turns it nose to +z at its real size with its tyres on the ground, and thins it out
// twice: the car you walk round, and a light one for car parks and traffic. The pictures the models
// need (lamps, dials, wheels) go into one sheet all of them share, so a street of cars still draws
// in a handful of calls.
//
//   node scripts/assets-cars.mjs <staging> [car...]     staging/<uid8>/model.glb per source
//
// Writes client/public/assets/models/cars/: <id>.bin (full), lite.bin and mini.bin (every light one, and
// every lightest), sheet.webp
// and sheet-pbr.webp (and half-size ones for Low). The files' layout is in client/src/world/cars/pack.ts, which reads them.
// (sharp comes with @gltf-transform/cli, meshoptimizer too.)

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CARS, INSIDE, KINDS } from './cars/sources.mjs';

const [staging, ...only] = process.argv.slice(2);
if (!staging) throw new Error('usage: node scripts/assets-cars.mjs <staging> [car...]');
const OUT = process.env.OUT ?? fileURLToPath(new URL('../client/public/assets/models/cars/', import.meta.url));
mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));

// --- the shared sheet --------------------------------------------------------------------------------
// Each picture once (the sources share many), at the size it's worth; packed in rows.

const PAD = 4;
class Sheet {
  tiles = new Map();
  add(bytes, pbr, size) {
    const key = createHash('sha1').update(bytes).digest('hex');
    let t = this.tiles.get(key);
    if (!t) this.tiles.set(key, (t = { key, bytes, pbr, size, flat: null }));
    else if (size > t.size) t.size = size;
    if (pbr && !t.pbr) t.pbr = pbr;
    return t;
  }
  /** Give each picture its place; the sheet's height is what they need. */
  async pack(width) {
    const list = [...this.tiles.values()];
    for (const t of list) {
      const m = await sharp(t.bytes).metadata();
      t.w = t.size;
      t.h = Math.max(8, Math.round((t.size * m.height) / m.width));
    }
    list.sort((a, b) => b.h - a.h || b.w - a.w || (a.key < b.key ? -1 : 1));
    let x = 0;
    let y = 0;
    let row = 0;
    for (const t of list) {
      if (x + t.w + 2 * PAD > width) {
        x = 0;
        y += row;
        row = 0;
      }
      t.x = x + PAD;
      t.y = y + PAD;
      x += t.w + 2 * PAD;
      row = Math.max(row, t.h + 2 * PAD);
    }
    this.width = width;
    this.height = Math.ceil((y + row) / 4) * 4;
    for (const t of list) t.rect = [t.x / width, t.y / this.height, t.w / width, t.h / this.height];
    return list;
  }
  async write(file, pbrFile) {
    const colour = [];
    const pbr = [];
    for (const t of this.tiles.values()) {
      const at = { left: t.x - PAD, top: t.y - PAD };
      const grown = (img) => img.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
      // (see-through parts of a lamp's picture are its dark surround)
      colour.push({ input: await grown(sharp(await sharp(t.bytes).flatten({ background: '#101113' }).resize(t.w, t.h, { fit: 'fill' }).removeAlpha().toColourspace('srgb').png().toBuffer())), ...at });
      const p = t.pbr ? sharp(await sharp(t.pbr).resize(t.w, t.h, { fit: 'fill' }).removeAlpha().png().toBuffer()) : sharp({ create: { width: t.w, height: t.h, channels: 3, background: { r: 255, g: Math.round((t.rough ?? 0.5) * 255), b: Math.round((t.metal ?? 0) * 255) } } }).png();
      pbr.push({ input: await grown(t.pbr ? p : sharp(await p.toBuffer())), ...at });
    }
    const blank = (background) => sharp({ create: { width: this.width, height: this.height, channels: 3, background }, limitInputPixels: false });
    await blank('#101113').composite(colour).webp({ quality: 80, effort: 6 }).toFile(file);
    const big = await blank({ r: 255, g: 128, b: 0 }).composite(pbr).png().toBuffer();
    await sharp(big).resize(this.width / 2, this.height / 2).webp({ quality: 72, effort: 6 }).toFile(pbrFile);
    // Low's: half the size each way
    await sharp(file).resize(this.width / 2, this.height / 2).webp({ quality: 78, effort: 6 }).toFile(file.replace('.webp', '-low.webp'));
    await sharp(big).resize(this.width / 4, this.height / 4).webp({ quality: 72, effort: 6 }).toFile(pbrFile.replace('.webp', '-low.webp'));
  }
}
const sheet = new Sheet();

/**
 * Plain materials as small tiles of the sheet: white, with how rough and how metal each is, so
 * rubber, chrome, leather and gold are all one material with the pictures (the colour's in the
 * vertices). [rough, metal]
 */
const PLAIN = { trim: [0.72, 0.02], leather: [0.5, 0], metal: [0.2, 1], satin: [0.42, 1], gloss: [0.16, 0.25], glass: [0.05, 0.85], gold: [0.27, 1], lamp: [0.3, 0] };
const plain = {};
for (const [k, [rough, metal]] of Object.entries(PLAIN)) {
  // (a speck of a different colour in each keeps them apart: the sheet keeps one of each picture)
  const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 255, g: 255, b: 255 } } }).withMetadata({ exif: { IFD0: { ImageDescription: k } } }).png().toBuffer();
  plain[k] = sheet.add(Buffer.concat([png, Buffer.from(k)]), null, 32);
  Object.assign(plain[k], { rough, metal, bytes: png });
}

// --- reading a source --------------------------------------------------------------------------------

/** Every triangle of a model in its own space: per material, corners' positions, normals, uvs. */
async function read(file, drop) {
  const doc = await io.read(file);
  const groups = new Map();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const w = node.getWorldMatrix();
    // normals: the cofactor matrix (a mirrored node turns its triangles round)
    const c = [w[5] * w[10] - w[6] * w[9], w[6] * w[8] - w[4] * w[10], w[4] * w[9] - w[5] * w[8], w[2] * w[9] - w[1] * w[10], w[0] * w[10] - w[2] * w[8], w[1] * w[8] - w[0] * w[9], w[1] * w[6] - w[2] * w[5], w[2] * w[4] - w[0] * w[6], w[0] * w[5] - w[1] * w[4]];
    const det = w[0] * c[0] + w[1] * c[1] + w[2] * c[2];
    const flip = det < 0;
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const mat = prim.getMaterial();
      const name = mat?.getName() ?? '';
      if (drop && (drop.test(name) || drop.test(node.getName()))) continue;
      const pos = prim.getAttribute('POSITION');
      const nor = prim.getAttribute('NORMAL');
      const sg = mat?.getExtension('KHR_materials_pbrSpecularGlossiness');
      const tex = sg ? sg.getDiffuseTexture() : mat?.getBaseColorTexture();
      const uv = tex ? prim.getAttribute(`TEXCOORD_${(sg ? sg.getDiffuseTextureInfo() : mat.getBaseColorTextureInfo())?.getTexCoord() ?? 0}`) : null;
      const idx = prim.getIndices();
      const n = idx ? idx.getCount() : pos.getCount();
      let g = groups.get(name);
      if (!g) {
        const f = sg ? sg.getDiffuseFactor() : (mat?.getBaseColorFactor() ?? [1, 1, 1, 1]);
        groups.set(name, (g = { name, factor: f.slice(0, 3), alpha: f[3], tex: tex?.getImage() ?? null, pbr: sg ? null : (mat?.getMetallicRoughnessTexture()?.getImage() ?? null), rough: mat?.getRoughnessFactor() ?? 0.5, metal: mat?.getMetallicFactor() ?? 0, p: [], n: [], t: [], node: [] }));
      }
      const P = [0, 0, 0];
      const N = [0, 0, 1];
      const T = [0, 0];
      const tri = [[], [], []];
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) {
          const v = idx ? idx.getScalar(i + k) : i + k;
          pos.getElement(v, P);
          if (nor) nor.getElement(v, N);
          if (uv) uv.getElement(v, T);
          let nx = c[0] * N[0] + c[3] * N[1] + c[6] * N[2];
          let ny = c[1] * N[0] + c[4] * N[1] + c[7] * N[2];
          let nz = c[2] * N[0] + c[5] * N[1] + c[8] * N[2];
          const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
          nx /= l;
          ny /= l;
          nz /= l;
          tri[k] = [w[0] * P[0] + w[4] * P[1] + w[8] * P[2] + w[12], w[1] * P[0] + w[5] * P[1] + w[9] * P[2] + w[13], w[2] * P[0] + w[6] * P[1] + w[10] * P[2] + w[14], nx, ny, nz, T[0], T[1]];
        }
        if (flip) tri.reverse();
        // (a mirrored door saved inside out: its corners go round the way its normals say)
        const [A, B, C] = tri;
        const f = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
        if (nor && f[0] * (A[3] + B[3] + C[3]) + f[1] * (A[4] + B[4] + C[4]) + f[2] * (A[5] + B[5] + C[5]) < 0) tri.reverse();
        for (const v of tri) {
          g.p.push(v[0], v[1], v[2]);
          g.n.push(v[3], v[4], v[5]);
          g.t.push(v[6], v[7]);
        }
        g.node.push(node.getName());
      }
    }
  }
  return [...groups.values()];
}

const bounds = (groups, test = () => true) => {
  const a = [1e9, 1e9, 1e9];
  const b = [-1e9, -1e9, -1e9];
  for (const g of groups) if (test(g)) for (let i = 0; i < g.p.length; i += 3) for (let k = 0; k < 3; k++) {
    a[k] = Math.min(a[k], g.p[i + k]);
    b[k] = Math.max(b[k], g.p[i + k]);
  }
  return { a, b };
};

/** Apply [x', y', z'] = R(yaw) * scale * p + move to a model's triangles. */
function place(groups, yaw, scale, move) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const [sx, sy, sz] = Array.isArray(scale) ? scale : [scale, scale, scale];
  for (const g of groups)
    for (let i = 0; i < g.p.length; i += 3) {
      const [x, y, z] = [g.p[i], g.p[i + 1], g.p[i + 2]];
      g.p[i] = (c * x + s * z) * sx + move[0];
      g.p[i + 1] = y * sy + move[1];
      g.p[i + 2] = (-s * x + c * z) * sz + move[2];
      let [nx, nz] = [c * g.n[i] + s * g.n[i + 2], -s * g.n[i] + c * g.n[i + 2]];
      nx /= sx;
      nz /= sz;
      const ny = g.n[i + 1] / sy;
      const l = Math.hypot(nx, ny, nz) || 1;
      g.n[i] = nx / l;
      g.n[i + 1] = ny / l;
      g.n[i + 2] = nz / l;
    }
}

const take = (g, keep) => {
  const out = { ...g, p: [], n: [], t: [], node: [] };
  const rest = { ...g, p: [], n: [], t: [], node: [] };
  for (let i = 0, k = 0; i < g.p.length; i += 9, k++) {
    const o = keep(i, k) ? out : rest;
    for (let j = 0; j < 9; j++) {
      o.p.push(g.p[i + j]);
      o.n.push(g.n[i + j]);
    }
    for (let j = 0; j < 6; j++) o.t.push(g.t[(i / 3) * 2 + j]);
    o.node.push(g.node[k]);
  }
  return [out, rest];
};

// --- one car -----------------------------------------------------------------------------------------

/** The four tyres: where each one's middle is, how big, and which way its axle points. */
function findTyres(groups, tyre) {
  const q = [[], [], [], []];
  // (a spare on a wing stands clear of the ground: only what touches it counts)
  const low = new Map();
  for (const g of groups) if (tyre.test(g.name)) for (let i = 0; i < g.p.length; i += 9) low.set(g.node[i / 9], Math.min(low.get(g.node[i / 9]) ?? 1e9, g.p[i + 1], g.p[i + 4], g.p[i + 7]));
  for (const g of groups) if (tyre.test(g.name)) for (let i = 0; i < g.p.length; i += 9) {
    if (low.get(g.node[i / 9]) > 0.12) continue;
    const [x, z] = [(g.p[i] + g.p[i + 3] + g.p[i + 6]) / 3, (g.p[i + 2] + g.p[i + 5] + g.p[i + 8]) / 3];
    if (Math.abs(x) < 0.25) continue; // (a spare on the tailgate)
    q[(z < 0 ? 2 : 0) + (x < 0 ? 1 : 0)].push(i, g);
  }
  return q.map((list) => {
    let a = [1e9, 1e9, 1e9];
    let b = [-1e9, -1e9, -1e9];
    const pts = [];
    for (let k = 0; k < list.length; k += 2) for (let j = 0; j < 9; j += 3) {
      const g = list[k + 1];
      const v = [g.p[list[k] + j], g.p[list[k] + j + 1], g.p[list[k] + j + 2]];
      pts.push(v);
      a = a.map((x, i) => Math.min(x, v[i]));
      b = b.map((x, i) => Math.max(x, v[i]));
    }
    const mid = a.map((x, i) => (x + b[i]) / 2);
    // turned? the axle is the flattest direction seen from above
    let xx = 0;
    let xz = 0;
    let zz = 0;
    for (const v of pts) {
      const [x, z] = [v[0] - mid[0], v[2] - mid[2]];
      xx += x * x;
      xz += x * z;
      zz += z * z;
    }
    let steer = 0.5 * Math.atan2(2 * xz, xx - zz) + Math.PI / 2; // the long axis, less a quarter turn
    while (steer > Math.PI / 2) steer -= Math.PI;
    while (steer < -Math.PI / 2) steer += Math.PI;
    const r = (b[1] - a[1]) / 2;
    let half = 0;
    for (const v of pts) half = Math.max(half, Math.abs((v[0] - mid[0]) * Math.cos(steer) + (v[2] - mid[2]) * Math.sin(steer)));
    return { mid, r, half, steer, tris: list.length / 2 };
  });
}

/** Which of the game's materials a source's material is, and its colour. */
function kindOf(car, g) {
  for (const [re, kind, colour] of [...(car.map ?? []), ...KINDS]) if (re.test(g.name)) return { kind, colour };
  return g.tex ? { kind: 'skin' } : { kind: g.metal > 0.6 ? 'metal' : 'trim' };
}

/** Triangles joined into a mesh with shared corners. */
function weld(list) {
  const map = new Map();
  const v = [];
  const idx = [];
  for (const g of list)
    for (let i = 0, k = 0; i < g.p.length; i += 3, k += 2) {
      const row = [g.p[i], g.p[i + 1], g.p[i + 2], g.n[i], g.n[i + 1], g.n[i + 2], g.c[0], g.c[1], g.c[2], g.u ? g.u[k] : 0, g.u ? g.u[k + 1] : 0];
      const key = `${Math.round(row[0] * 5000)},${Math.round(row[1] * 5000)},${Math.round(row[2] * 5000)},${Math.round(row[3] * 24)},${Math.round(row[4] * 24)},${Math.round(row[5] * 24)},${Math.round(row[6] * 255)},${Math.round(row[7] * 255)},${Math.round(row[8] * 255)},${Math.round(row[9] * 8192)},${Math.round(row[10] * 8192)}`;
      let at = map.get(key);
      if (at === undefined) {
        map.set(key, (at = v.length / 11));
        v.push(...row);
      }
      idx.push(at);
    }
  const clean = [];
  for (let i = 0; i < idx.length; i += 3) if (idx[i] !== idx[i + 1] && idx[i + 1] !== idx[i + 2] && idx[i] !== idx[i + 2]) clean.push(idx[i], idx[i + 1], idx[i + 2]);
  return { v: new Float32Array(v), idx: new Uint32Array(clean) };
}

/** Fewer triangles, keeping the shape to within `error` metres. */
function thin(m, tris, error, whole = false) {
  if (m.idx.length / 3 <= tris) return m;
  const n = m.v.length / 11;
  const pos = new Float32Array(n * 3);
  const attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    pos.set(m.v.subarray(i * 11, i * 11 + 3), i * 3);
    attr.set([m.v[i * 11 + 3], m.v[i * 11 + 4], m.v[i * 11 + 5], m.v[i * 11 + 9], m.v[i * 11 + 10]], i * 5);
  }
  let [idx] = MeshoptSimplifier.simplifyWithAttributes(m.idx, pos, 3, attr, 5, [0.35, 0.35, 0.35, 0.4, 0.4], null, Math.floor(tris) * 3, error, ['ErrorAbsolute']);
  if (!whole && idx.length / 3 > tris * 1.6) {
    // a model of many loose pieces: let small ones go, by shape alone (never a full car's panels,
    // which this would tear)
    const [more] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, Math.floor(tris) * 3, error * 1.5);
    if (more.length > tris) idx = more;
  }
  return compact({ v: m.v, idx });
}
/** The same, giving up as much shape as it takes to come near `tris` (seen from a distance). */
function thinTo(m, tris, error) {
  let out = m;
  for (let e = error; e < 0.4; e *= 1.7) {
    out = thin(m, tris, e);
    if (out.idx.length / 3 <= tris * 1.35) break;
  }
  return out;
}

/**
 * For the lightest cars: thinned as one closed skin (its points joined whatever way they face, the
 * small loose pieces dropped), and the way each point faces worked out again from what's left. A
 * panel thinned with its old directions looks torn.
 */
function husk(m, tris, error) {
  const n = m.v.length / 11;
  const at = new Map();
  const to = new Uint32Array(n);
  const v = [];
  for (let i = 0; i < n; i++) {
    const r = m.v.subarray(i * 11, i * 11 + 11);
    const key = [r[0] * 400, r[1] * 400, r[2] * 400, r[6] * 64, r[7] * 64, r[8] * 64, r[9] * 512, r[10] * 512].map(Math.round).join();
    let k = at.get(key);
    if (k === undefined) {
      at.set(key, (k = v.length / 11));
      v.push(...r);
    }
    to[i] = k;
  }
  const idx = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [to[m.idx[i]], to[m.idx[i + 1]], to[m.idx[i + 2]]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  const pos = new Float32Array((v.length / 11) * 3);
  const attr = new Float32Array((v.length / 11) * 5);
  for (let i = 0; i < v.length / 11; i++) {
    pos.set(v.slice(i * 11, i * 11 + 3), i * 3);
    attr.set(v.slice(i * 11 + 6, i * 11 + 11), i * 5);
  }
  let out = new Uint32Array(idx);
  const from = out;
  for (let e = error; e < 0.5 && out.length / 3 > tris * 1.15; e *= 1.5)
    [out] = MeshoptSimplifier.simplifyWithAttributes(from, pos, 3, attr, 5, [0.2, 0.2, 0.2, 0.5, 0.5], null, Math.floor(tris) * 3, e, ['ErrorAbsolute', 'Prune', 'Permissive']);
  // (a body whose panels are all doubled won't thin that way: by shape alone, then)
  if (out.length / 3 > tris * 1.6) [out] = MeshoptSimplifier.simplifySloppy(from, pos, 3, null, Math.floor(tris * 1.25) * 3, 0.2, ['ErrorAbsolute']);
  // facing: each corner the average of the faces at its point that lie within 50 degrees of its own
  const faces = [];
  const round = new Map();
  for (let i = 0; i < out.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.subarray(out[i + k] * 3, out[i + k] * 3 + 3));
    const [e, f] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])];
    const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const size = Math.hypot(...x);
    if (size < 1e-9) continue;
    const face = { at: i, x, u: x.map((q) => q / size) };
    faces.push(face);
    for (const p of [a, b, c]) {
      const key = [...p].map((q) => Math.round(q * 400)).join();
      round.set(key, [...(round.get(key) ?? []), face]);
    }
  }
  const nv = [];
  const ni = [];
  const seen = new Map();
  for (const face of faces) for (let k = 0; k < 3; k++) {
    const o = out[face.at + k];
    const near = round.get([...pos.subarray(o * 3, o * 3 + 3)].map((q) => Math.round(q * 400)).join()).filter((g) => g.u.reduce((q, x, j) => q + x * face.u[j], 0) > 0.64);
    const sum = near.reduce((q, g) => q.map((x, j) => x + g.x[j]), [0, 0, 0]);
    const l = Math.hypot(...sum);
    const dir = sum.map((x) => x / l);
    const key = `${o},${dir.map((x) => Math.round(x * 40)).join()}`;
    let i = seen.get(key);
    if (i === undefined) {
      seen.set(key, (i = nv.length / 11));
      nv.push(...v.slice(o * 11, o * 11 + 3), ...dir, ...v.slice(o * 11 + 6, o * 11 + 11));
    }
    ni.push(i);
  }
  return { v: new Float32Array(nv), idx: new Uint32Array(ni) };
}

/** A thinned wheel, as big round as it was: its corners back out on its radius, so it meets the road. */
function round(wheel, r) {
  let far = 0;
  for (const g of wheel.values()) for (let i = 0; i < g.v.length; i += 11) far = Math.max(far, Math.hypot(g.v[i + 1], g.v[i + 2]));
  const k = (r * 1.012) / far;
  for (const g of wheel.values()) for (let i = 0; i < g.v.length; i += 11) {
    g.v[i + 1] *= k;
    g.v[i + 2] *= k;
  }
  return wheel;
}

/**
 * A wheel for the lightest cars: a tyre and a dished face in the colour of the real one's rim (axle
 * along x, its face to +x), 72 triangles.
 */
function plainWheel(wheel, r, half) {
  const rim = [0, 0, 0, 0];
  for (const [kind, g] of wheel) {
    if (kind === 'trim') continue;
    for (const i of g.idx) {
      const o = i * 11;
      if (g.v[o + 3] < 0.3) continue;
      for (let k = 0; k < 3; k++) rim[k] += g.v[o + 6 + k];
      rim[3]++;
    }
  }
  const metal = rim[3] ? rim.slice(0, 3).map((c) => (c / rim[3]) * 0.8) : hex('#9a9ea4');
  const N = 12;
  const make = () => ({ v: [], idx: [] });
  const [tyre, face] = [make(), make()];
  const ring = (to, color, x0, r0, x1, r1, nx, nr) => {
    const base = to.v.length / 11;
    for (let i = 0; i <= N; i++) {
      const [c, s] = [Math.cos((i / N) * Math.PI * 2), Math.sin((i / N) * Math.PI * 2)];
      for (const [x, q] of [[x0, r0], [x1, r1]]) to.v.push(x, c * q, s * q, nx, c * nr, s * nr, ...color, 0, 0);
      if (i < N) to.idx.push(base + i * 2, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 3);
    }
  };
  ring(tyre, hex('#17181a'), -half, r, half * 0.86, r, 0, 1);
  ring(tyre, hex('#1b1c1f'), half * 0.86, r, half, r * 0.7, 0.9, 0.44);
  ring(face, metal, half * 0.96, r * 0.7, half * 0.45, 0, 0.85, -0.5);
  const done = (g) => ({ v: new Float32Array(g.v), idx: new Uint32Array(g.idx) });
  return new Map([['trim', done(tyre)], ['satin', done(face)]]);
}
function compact(m) {
  const to = new Map();
  const v = [];
  const idx = new Uint32Array(m.idx.length);
  m.idx.forEach((old, i) => {
    let at = to.get(old);
    if (at === undefined) {
      to.set(old, (at = to.size));
      v.push(...m.v.subarray(old * 11, old * 11 + 11));
    }
    idx[i] = at;
  });
  return { v: new Float32Array(v), idx };
}

async function build(id, car) {
  let groups = await read(`${staging}/${car.from}/model.glb`, car.drop);
  // nose to +z, at its real length, in the middle, on the ground
  place(groups, ((car.turn ?? 0) * Math.PI) / 180, 1, [0, 0, 0]);
  let box = bounds(groups);
  const k = car.length / (box.b[2] - box.a[2]);
  const mid = box.a.map((x, i) => (x + box.b[i]) / 2);
  place(groups, 0, k, [-mid[0] * k, 0, -mid[2] * k]);
  place(groups, 0, 1, [0, -bounds(groups, (g) => (car.ground ?? car.tyre).test(g.name)).a[1], 0]);
  await car.shape?.(groups, { read, place, take, bounds, staging });
  // materials lying in another's plane, set back a little so the two never flicker
  for (const [re, by] of car.sink ?? []) for (const g of groups) if (re.test(g.name)) for (let i = 0; i < g.p.length; i++) g.p[i] -= g.n[i] * by;
  if (car.stretch) for (const g of groups) for (let i = 2; i < g.p.length; i += 3) g.p[i] += g.p[i] > car.stretch.at ? car.stretch.by / 2 : g.p[i] < car.stretch.at - car.stretch.over ? -car.stretch.by / 2 : ((g.p[i] - car.stretch.at) / car.stretch.over + 0.5) * car.stretch.by;

  // the wheels: everything inside a tyre's cylinder that isn't the body's own
  const tyres = findTyres(groups, car.tyre);
  const wheelOf = car.wheel ?? 0; // which one is lifted off and used for all four
  const inWheel = (g, i, t) => {
    for (let j = 0; j < 9; j += 3) {
      const [x, y, z] = [g.p[i + j] - t.mid[0], g.p[i + j + 1] - t.mid[1], g.p[i + j + 2] - t.mid[2]];
      const along = x * Math.cos(t.steer) + z * Math.sin(t.steer);
      const across = Math.hypot(y, -x * Math.sin(t.steer) + z * Math.cos(t.steer));
      if (across > t.r * 1.01 || Math.abs(along) > t.half * 1.12) return false;
    }
    return true;
  };
  const wheel = [];
  const body = [];
  for (const g of groups) {
    const kind = kindOf(car, g).kind;
    const own = kind === 'paint' || kind === 'accent' || kind === 'window' || (car.still && car.still.test(g.name));
    if (own && !car.tyre.test(g.name)) {
      body.push(g);
      continue;
    }
    let rest = g;
    tyres.forEach((t, n) => {
      const [on, off] = take(rest, (i) => inWheel(rest, i, t));
      rest = off;
      if (n === wheelOf) wheel.push(on);
    });
    body.push(rest);
  }
  const t = tyres[wheelOf];
  // the lifted wheel: middle at 0, axle along x, its face towards +x
  for (const g of wheel)
    for (let i = 0; i < g.p.length; i += 3) {
      const [c, s] = [Math.cos(t.steer), Math.sin(t.steer)];
      const [x, y, z] = [g.p[i] - t.mid[0], g.p[i + 1] - t.mid[1], g.p[i + 2] - t.mid[2]];
      const f = t.mid[0] < 0 ? -1 : 1;
      g.p[i] = f * (c * x + s * z);
      g.p[i + 1] = y;
      g.p[i + 2] = f * (-s * x + c * z);
      const [nx, nz] = [g.n[i], g.n[i + 2]];
      g.n[i] = f * (c * nx + s * nz);
      g.n[i + 2] = f * (-s * nx + c * nz);
    }
  const sorted = { body: new Map(), wheel: new Map() };
  for (const [which, list] of [['body', body], ['wheel', wheel]])
    for (const g of list) {
      if (g.p.length === 0) continue;
      const parts = car.split ? car.split(g, which, { take }) : [[g, null]];
      for (const [part, forced] of parts) {
        if (part.p.length === 0) continue;
        const { kind, colour } = forced ?? kindOf(car, g);
        if (kind === 'drop') continue;
        const tint = colour ? hex(colour) : null;
        part.inside = INSIDE.test(g.name);
        if (kind === 'plate') {
          ownPlate(part);
          const got = sorted[which].get('skin') ?? [];
          got.push(part);
          sorted[which].set('skin', got);
          continue;
        }
        if ((kind === 'skin' || kind === 'lens') && g.tex) {
          // into the shared sheet (its place is only known once every car is read)
          const tile = sheet.add(g.tex, g.pbr, car.pictures?.[g.name] ?? 512);
          tile.rough ??= g.rough;
          tile.metal ??= g.metal;
          part.c = tint ?? g.factor.map((x) => Math.min(1, x));
          part.tile = tile;
          const got = sorted[which].get(kind) ?? [];
          got.push(part);
          sorted[which].set(kind, got);
        } else {
          part.c = tint ?? (kind === 'paint' ? [1, 1, 1] : kind === 'gold' ? hex('#c99a36') : kind === 'glass' ? hex('#0b1016') : g.factor.map((x) => Math.min(1, x)));
          part.tile = null;
          const at = kind === 'skin' ? 'trim' : kind;
          const got = sorted[which].get(at) ?? [];
          got.push(part);
          sorted[which].set(at, got);
        }
      }
    }
  box = bounds(body);
  const out = { id, car, sorted, tyres, wheel: t, box };
  /** A piece of our own on the body. */
  out.add = (kind, colour, s) => {
    const got = sorted.body.get(kind) ?? [];
    got.push({ ...s, c: hex(colour), tile: null });
    sorted.body.set(kind, got);
  };
  return out;
}

// --- the number plate: the house's own, on every car that carries one ------------------------------------

const PLATE = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="256"><rect width="512" height="256" rx="26" fill="#f3f1ea"/><rect x="9" y="9" width="494" height="238" rx="20" fill="none" stroke="#1d3a7a" stroke-width="6"/><text x="256" y="62" font-family="Arial" font-weight="700" font-size="42" letter-spacing="10" text-anchor="middle" fill="#1d3a7a">LAS VEGAS</text><text x="256" y="186" font-family="Arial" font-weight="700" font-size="132" letter-spacing="6" text-anchor="middle" fill="#16181d">CASINO</text><text x="256" y="232" font-family="Arial" font-weight="700" font-size="30" letter-spacing="6" text-anchor="middle" fill="#1d3a7a">PLAY MONEY</text></svg>`,
);
const platePng = await sharp(PLATE).png().toBuffer();
/** A plate's triangles, front and back, given the picture straight on. */
function ownPlate(part) {
  part.tile = sheet.add(platePng, null, 256);
  part.tile.rough = 0.4;
  part.c = [1, 1, 1];
  for (const end of [-1, 1]) {
    const at = [];
    for (let i = 0; i < part.p.length; i += 9) if (Math.sign(part.p[i + 2]) === end) at.push(i);
    if (at.length === 0) continue;
    const xs = at.flatMap((i) => [part.p[i], part.p[i + 3], part.p[i + 6]]);
    const ys = at.flatMap((i) => [part.p[i + 1], part.p[i + 4], part.p[i + 7]]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (const i of at) for (let k = 0; k < 3; k++) {
      const u = (part.p[i + k * 3] - x0) / (x1 - x0);
      part.t[(i / 3 + k) * 2] = end > 0 ? u : 1 - u;
      part.t[(i / 3 + k) * 2 + 1] = 1 - (part.p[i + k * 3 + 1] - y0) / (y1 - y0);
    }
  }
}

/** A part's uvs moved to its picture's place in the sheet. */
function toSheet(part) {
  const [x, y, w, h] = part.tile.rect;
  part.u = [];
  for (let i = 0; i < part.t.length; i += 6) {
    // a repeating picture: this triangle's own repeat (one that spans several is squeezed into one)
    for (let k = 0; k < 2; k++) {
      const v = [part.t[i + k], part.t[i + 2 + k], part.t[i + 4 + k]];
      const base = Math.floor(Math.min(...v) + 1e-4);
      const span = Math.max(...v) - base;
      const s = span > 1.001 ? 1 / span : 1;
      for (let j = 0; j < 3; j++) v[j] = Math.min(1, Math.max(0, (v[j] - base) * s));
      for (let j = 0; j < 3; j++) part.u[i + j * 2 + k] = (k ? y : x) + v[j] * (k ? h : w);
    }
  }
}

// --- the files -----------------------------------------------------------------------------------------
// gzip of: u32 header length, header JSON, then each part's arrays one after another (byte planes
// and differences, which gzip packs far better): see client/src/world/cars/pack.ts.

const planes = (a) => {
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const s = a.BYTES_PER_ELEMENT;
  const out = new Uint8Array(bytes.length);
  for (let b = 0, o = 0; b < s; b++) for (let i = b; i < bytes.length; i += s) out[o++] = bytes[i];
  return out;
};
const delta = (list, stride, T) => {
  const out = new T(list.length);
  for (let i = 0; i < list.length; i++) out[i] = list[i] - (i >= stride ? list[i - stride] : 0);
  return out;
};

function encode(kits) {
  const blobs = [];
  let at = 0;
  const put = (a) => {
    const b = planes(a);
    blobs.push(b);
    const from = at;
    at += b.length;
    return [from, a.length];
  };
  const part = (m, uv) => {
    const n = m.v.length / 11;
    // corners in the order the triangles meet them, so differences stay small
    const [remap, unique] = MeshoptReorder(m.idx, n);
    const v = new Float32Array(unique * 11);
    for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) v.set(m.v.subarray(i * 11, i * 11 + 11), remap[i] * 11);
    const idx = m.idx.map((i) => remap[i]);
    const a = [1e9, 1e9, 1e9];
    const b = [-1e9, -1e9, -1e9];
    for (let i = 0; i < unique; i++) for (let k = 0; k < 3; k++) {
      a[k] = Math.min(a[k], v[i * 11 + k]);
      b[k] = Math.max(b[k], v[i * 11 + k]);
    }
    const size = b.map((x, k) => x - a[k] || 1);
    const p = [];
    const nor = [];
    const col = [];
    const t = [];
    const srgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
    for (let i = 0; i < unique; i++) {
      const o = i * 11;
      for (let k = 0; k < 3; k++) {
        p.push(Math.round(((v[o + k] - a[k]) / size[k]) * 16383));
        nor.push(Math.round(v[o + 3 + k] * 127));
        col.push(srgb(Math.min(1, Math.max(0, v[o + 6 + k]))));
      }
      t.push(Math.round(v[o + 9] * 65535), Math.round(v[o + 10] * 65535));
    }
    const zig = new Uint32Array(idx.length);
    let last = 0;
    idx.forEach((x, i) => {
      const d = x - last;
      zig[i] = d < 0 ? -d * 2 - 1 : d * 2;
      last = x;
    });
    const big = zig.some((x) => x > 65535);
    const flat = col.every((c, i) => c === col[i % 3]);
    return {
      min: a.map((x) => +x.toFixed(5)),
      size: size.map((x) => +x.toFixed(5)),
      p: put(delta(p, 3, Int16Array)),
      n: put(delta(nor, 3, Int8Array)),
      ...(flat ? { flat: col.slice(0, 3) } : { c: put(delta(col, 3, Uint8Array)) }),
      ...(uv ? { t: put(delta(t, 2, Uint16Array)) } : {}),
      i: put(big ? zig : Uint16Array.from(zig)),
      ...(big ? { big: true } : {}),
    };
  };
  const head = { kits: kits.map((k) => ({ ...k.meta, body: Object.fromEntries([...k.body].map(([m, g]) => [m, part(g, m === 'skin' || m === 'lens')])), wheel: Object.fromEntries([...k.wheel].map(([m, g]) => [m, part(g, true)])) })) };
  const json = Buffer.from(JSON.stringify(head));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(json.length);
  return gzipSync(Buffer.concat([len, json, ...blobs]), { level: 9 });
}
/**
 * The kinds sorted into what's drawn: the car's own paint, painted parts that keep their colour,
 * glass you see through, lamps, and everything else (skin). The light cars see through nothing,
 * and their stripes are only glossy.
 */
function fold(map, light) {
  const out = new Map();
  for (const [kind, m] of map) {
    let to = kind;
    let tile = null;
    if (kind === 'lamp') [to, tile] = ['lens', plain.lamp];
    else if (light && kind === 'accent') [to, tile] = ['skin', plain.gloss];
    else if (light && kind === 'window') [to, tile] = ['skin', plain.glass];
    // (a full car's dark glass is a part of its own, so its driver can be shown the road)
    else if (!light && kind === 'glass') to = 'tint';
    else if (plain[kind]) [to, tile] = ['skin', plain[kind]];
    const v = new Float32Array(m.v);
    if (tile) for (let i = 0; i < v.length; i += 11) {
      v[i + 9] = tile.rect[0] + tile.rect[2] / 2;
      v[i + 10] = tile.rect[1] + tile.rect[3] / 2;
      if (kind === 'glass' || kind === 'window') v.set(hex('#0b1016'), i + 6);
    }
    const had = out.get(to);
    if (!had) out.set(to, { v, idx: m.idx });
    else {
      const base = had.v.length / 11;
      const nv = new Float32Array(had.v.length + v.length);
      nv.set(had.v);
      nv.set(v, had.v.length);
      const ni = new Uint32Array(had.idx.length + m.idx.length);
      ni.set(had.idx);
      m.idx.forEach((x, i) => (ni[had.idx.length + i] = x + base));
      out.set(to, { v: nv, idx: ni });
    }
  }
  return out;
}

function MeshoptReorder(idx, n) {
  const remap = new Uint32Array(n).fill(0xffffffff);
  let next = 0;
  for (const i of idx) if (remap[i] === 0xffffffff) remap[i] = next++;
  return [remap, next];
}

// --- all of them ---------------------------------------------------------------------------------------

const list = Object.entries(CARS).filter(([id]) => only.length === 0 || only.includes(id));
const built = [];
for (const [id, car] of list) built.push(await build(id, car));
for (const b of built) if (b.car.extra) {
  b.car.extra(b);
  b.box = bounds([...b.sorted.body.values()].flat());
}
await sheet.pack(Number(process.env.SHEET ?? 4096));
const lites = [];
const minis = [];
for (const b of built) {
  const mesh = { body: new Map(), wheel: new Map() };
  // the light car: nothing you'd only see through a window, and its windows dark
  const shell = new Map();
  for (const which of ['body', 'wheel']) for (const [kind, parts] of b.sorted[which]) {
    for (const p of parts) if (p.tile) toSheet(p);
    mesh[which].set(kind, weld(parts));
    if (which === 'body') {
      const at = kind === 'window' ? 'glass' : kind;
      shell.set(at, [...(shell.get(at) ?? []), ...parts.filter((p) => !p.inside)]);
    }
  }
  const outside = new Map([...shell].filter(([, p]) => p.length > 0).map(([kind, p]) => [kind, weld(p)]));
  const total = (m) => [...m.values()].reduce((s, g) => s + g.idx.length / 3, 0);
  const share = (m, budget, error, weights = {}, how = thin) => {
    // each material's part of the budget by its size, the paint's counting for more
    const w = [...m].map(([kind, g]) => [kind, g, (g.idx.length / 3) * (weights[kind] ?? 1)]);
    const sum = w.reduce((s, x) => s + x[2], 0);
    return new Map(w.map(([kind, g, x]) => [kind, how(g, Math.max(40, (budget * x) / sum), error, budget > 6000 && (kind === 'paint' || kind === 'accent'))]).filter(([, g]) => g.idx.length > 0));
  };
  const f = b.tyres[0];
  const meta = {
    id: b.id,
    // (the mirrors stick out: the width is the body's)
    length: +(b.box.b[2] - b.box.a[2]).toFixed(3),
    width: +(b.car.width ?? Math.min(b.box.b[0] - b.box.a[0], (Math.max(...b.tyres.map((t) => Math.abs(t.mid[0]) + t.half)) + 0.02) * 2)).toFixed(3),
    height: +b.box.b[1].toFixed(3),
    // each wheel's middle, and how the one wheel is scaled for it (its radius and its width)
    // (an axle's pair alike, and every tyre standing on the ground)
    wheels: b.tyres.map((t, i) => {
      const o = b.tyres[i ^ 1];
      const r = (t.r + o.r) / 2;
      return [((i % 2 ? -1 : 1) * (Math.abs(t.mid[0]) + Math.abs(o.mid[0]))) / 2, r, (t.mid[2] + o.mid[2]) / 2, r / b.wheel.r, (t.half + o.half) / 2 / b.wheel.half].map((x) => +x.toFixed(4));
    }),
    radius: +f.r.toFixed(4),
  };
  const full = { meta, body: share(mesh.body, b.car.tris ?? 26000, b.car.error ?? 0.004, { paint: 1.4, skin: 0.8 }), wheel: share(mesh.wheel, b.car.wheelTris ?? 1600, 0.003) };
  // (a wheel is one piece: its paint, if any, only glossy)
  const drawn = { meta, body: fold(full.body, false), wheel: fold(full.wheel, true) };
  const gz = encode([drawn]);
  writeFileSync(`${OUT}/${b.id}.bin`, gz);
  const lite = { meta, body: share(outside, b.car.liteTris ?? 3600, 0.03, { paint: 2.4, accent: 2, window: 2, lens: 2, skin: 0.45, trim: 0.6, leather: 0.25 }), wheel: round(share(mesh.wheel, 300, 0.008, {}, thinTo), b.wheel.r) };
  lites.push({ meta, body: fold(lite.body, true), wheel: fold(lite.wheel, true) });
  // and lighter still, for a phone's car park and traffic
  const mini = { meta, body: share(outside, 1150, 0.02, { paint: 2.6, accent: 2, window: 2, glass: 2, lens: 1.6, skin: 0.4, trim: 0.5, leather: 0.2 }, husk), wheel: plainWheel(mesh.wheel, b.wheel.r, b.wheel.half) };
  // (`fine`: one that falls to pieces that small, and is never one of a crowd)
  minis.push({ meta, body: fold(b.car.fine ? lite.body : mini.body, true), wheel: fold(mini.wheel, true) });
  console.log(`${b.id.padEnd(20)} ${meta.length} x ${meta.width} x ${meta.height}  source ${total(mesh.body) | 0} + ${total(mesh.wheel) | 0}, full ${total(full.body) | 0} + ${total(full.wheel) | 0} (${(gz.length / 1024) | 0} KB), light ${total(lite.body) | 0} + ${total(lite.wheel) | 0}, lightest ${total(mini.body) | 0} + ${total(mini.wheel) | 0}; wheels r ${b.tyres.map((t) => t.r.toFixed(3)).join(' ')} turned ${b.tyres.map((t) => ((t.steer * 180) / Math.PI).toFixed(0)).join(' ')}; ${[...full.body].map(([m, g]) => `${m} ${(g.idx.length / 3) | 0}`).join(', ')}`);
}
if (only.length === 0 || process.env.LITE) {
  for (const [name, cars] of [['lite', lites], ['mini', minis]]) {
    const gz = encode(cars);
    writeFileSync(`${OUT}/${name}.bin`, gz);
    console.log(`${name}.bin ${(gz.length / 1024) | 0} KB, ${cars.length} cars`);
  }
  if (only.length === 0) {
    // the sizes, which the game knows before any model is in (collisions, handling, the garage's bays)
    const rows = lites.map(({ meta: { id, length, width, height, wheels } }) => `  '${id}': { length: ${length}, width: ${width}, height: ${height}, wheels: [${wheels.map((w) => `[${w.join(', ')}]`).join(', ')}] },`);
    writeFileSync(process.env.SIZES ?? fileURLToPath(new URL('../client/src/world/cars/sizes.ts', import.meta.url)), `// Written by scripts/assets-cars.mjs with the models: every car's size (metres), and its wheels'\n// middles, each with how the one wheel is scaled for it ([x, y, z, round, wide]): front left, front\n// right, rear left, rear right (+x is the car's left, +z its nose).\n\nexport interface CarSize {\n  length: number;\n  width: number;\n  height: number;\n  wheels: readonly (readonly [x: number, y: number, z: number, round: number, wide: number])[];\n}\n\nexport const CAR_SIZES: Readonly<Record<string, CarSize>> = {\n${rows.join('\n')}\n};\n`);
  }
}
await sheet.write(`${OUT}/sheet.webp`, `${OUT}/sheet-pbr.webp`);
console.log(`sheet ${sheet.width} x ${sheet.height}, ${sheet.tiles.size} pictures, ${['sheet.webp', 'sheet-pbr.webp'].map((f) => `${(readFileSync(`${OUT}/${f}`).length / 1024) | 0} KB`).join(' + ')}`);
if (!existsSync(`${OUT}/lite.bin`)) console.log('(no lite.bin: run it for every car)');
