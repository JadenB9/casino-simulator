// Reading a Rocketbox avatar in Node: its FBX (three's own loader) and its TGA textures.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// the loader only wants a DOM for textures, which are read here instead
globalThis.window ??= globalThis;
globalThis.self ??= globalThis;
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
export const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');

export function loadFbx(file) {
  const b = readFileSync(file);
  const warn = console.warn;
  console.warn = () => {}; // (missing textures, more than four weights: both expected)
  try {
    return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  } finally {
    console.warn = warn;
  }
}

/** A TGA (plain or run-length, 24 or 32 bits) as { w, h, ch, data }, top row first, RGB(A). */
export function readTga(file) {
  const b = readFileSync(file);
  const type = b[2];
  const w = b.readUInt16LE(12);
  const h = b.readUInt16LE(14);
  const ch = b[16] / 8;
  const n = w * h;
  let at = 18 + b[0];
  let src;
  if (type === 2) src = b.subarray(at, at + n * ch);
  else if (type === 10) {
    src = Buffer.alloc(n * ch);
    for (let p = 0; p < n; ) {
      const c = b[at++];
      const run = (c & 127) + 1;
      if (c & 128) {
        for (let i = 0; i < run; i++) b.copy(src, (p + i) * ch, at, at + ch);
        at += ch;
      } else {
        b.copy(src, p * ch, at, at + run * ch);
        at += run * ch;
      }
      p += run;
    }
  } else throw new Error(`${file}: TGA type ${type}`);
  const out = Buffer.alloc(n * ch);
  const top = (b[17] & 0x20) !== 0;
  for (let y = 0; y < h; y++) {
    const from = (top ? y : h - 1 - y) * w * ch;
    for (let x = 0, d = y * w * ch, s = from; x < w; x++, d += ch, s += ch) {
      out[d] = src[s + 2];
      out[d + 1] = src[s + 1];
      out[d + 2] = src[s];
      if (ch === 4) out[d + 3] = src[s + 3];
    }
  }
  return { w, h, ch, data: out };
}

/** One avatar: its skinned mesh, its bones by name, and a reader for its textures ('body', 'color'). */
export function readAvatar(dir, name) {
  const root = loadFbx(join(dir, name, `${name}.fbx`));
  root.updateMatrixWorld(true);
  let mesh = null;
  root.traverse((o) => {
    if (o.isSkinnedMesh) mesh ??= o;
  });
  if (!mesh) throw new Error(`${name}: no skinned mesh`);
  const files = readdirSync(join(dir, name));
  const texture = (part, kind) => {
    const f = files.find((x) => x.endsWith(`_${part}_${kind}.tga`));
    return f && existsSync(join(dir, name, f)) ? readTga(join(dir, name, f)) : null;
  };
  const parts = [].concat(mesh.material).map((m) => m.name.split('_').slice(1).join('_'));
  return { name, root, mesh, parts, texture };
}

/**
 * The triangles of one part (a texture's worth) as flat arrays: positions in metres, normals, uvs
 * (v down, as the textures are stored), and the skinning by bone name.
 */
export function partOf(avatar, part) {
  const g = avatar.mesh.geometry;
  const mi = avatar.parts.indexOf(part);
  const P = g.getAttribute('position');
  const N = g.getAttribute('normal');
  const U = g.getAttribute('uv');
  const J = g.getAttribute('skinIndex');
  const W = g.getAttribute('skinWeight');
  const m = avatar.mesh.matrixWorld;
  const nm = new THREE.Matrix3().getNormalMatrix(m);
  const v = new THREE.Vector3();
  const pos = [];
  const nor = [];
  const uv = [];
  const joint = [];
  const weight = [];
  for (const grp of g.groups) {
    if (grp.materialIndex !== mi) continue;
    for (let i = grp.start; i < grp.start + grp.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m).multiplyScalar(0.01);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      nor.push(v.x, v.y, v.z);
      uv.push(U.getX(i), 1 - U.getY(i));
      joint.push(J.getX(i), J.getY(i), J.getZ(i), J.getW(i));
      weight.push(W.getX(i), W.getY(i), W.getZ(i), W.getW(i));
    }
  }
  return { n: pos.length / 3, pos, nor, uv, joint, weight, bones: avatar.mesh.skeleton.bones.map((b) => b.name) };
}

/** Which island of the UV map each triangle is on (islands joined where triangles share a corner). */
export function islands(p) {
  const tris = p.n / 3;
  const up = new Int32Array(tris).map((_, i) => i);
  const find = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const seen = new Map();
  for (let c = 0; c < p.n; c++) {
    const key = `${Math.round(p.uv[c * 2] * 8192)},${Math.round(p.uv[c * 2 + 1] * 8192)}`;
    const t = (c / 3) | 0;
    const o = seen.get(key);
    if (o === undefined) seen.set(key, t);
    else up[find(t)] = find(o);
  }
  const ids = new Map();
  const of = new Int32Array(tris);
  for (let t = 0; t < tris; t++) {
    const r = find(t);
    if (!ids.has(r)) ids.set(r, ids.size);
    of[t] = ids.get(r);
  }
  // biggest first, so an island's number doesn't move when a crumb does
  const box = [...ids.keys()].map(() => ({ x0: 9, y0: 9, x1: -9, y1: -9, tris: 0, y: 0 }));
  for (let c = 0; c < p.n; c++) {
    const b = box[of[(c / 3) | 0]];
    b.x0 = Math.min(b.x0, p.uv[c * 2]);
    b.x1 = Math.max(b.x1, p.uv[c * 2]);
    b.y0 = Math.min(b.y0, p.uv[c * 2 + 1]);
    b.y1 = Math.max(b.y1, p.uv[c * 2 + 1]);
    if (c % 3 === 0) b.tris++;
    b.y += p.pos[c * 3 + 1] / 3;
  }
  const order = box.map((b, i) => ({ ...b, i })).sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
  const rank = [];
  order.forEach((b, r) => (rank[b.i] = r));
  for (let t = 0; t < tris; t++) of[t] = rank[of[t]];
  return { of, boxes: order.map((b) => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, tris: b.tris, y: b.y / b.tris })) };
}
