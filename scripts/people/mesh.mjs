// The people's meshes: corners welded into vertices, skinned to the game's bones, with a lighter
// set of triangles over the same vertices for further off, packed small into a GLB.

import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { THREE } from './fbx.mjs';
import { BONES, INDEX, boneFor } from './rig.mjs';

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

/** The bones a mouth opens by, and how much of each: the lower lip's share of a vertex. */
const OPENS = { MJaw: 1, MBottomLip: 1, LMouthBottom: 1, RMouthBottom: 1, LMouthCorner: 0.4, RMouthCorner: 0.4 };

/** Positions are stored as 16-bit fractions of this many metres. */
export const REACH = 2;

/**
 * One vertex list from parts (each { n, pos, nor, uv, joint, weight, bones }), corners alike
 * joined. `kindAt(u, v)` says what the piece is made of there (KIND, texture.mjs), kept with how far
 * the vertex goes with an opening mouth; `ranges`
 * is where each part's triangles are in the index.
 */
export function weld(parts, kindAt = () => 0) {
  const seen = new Map();
  const v = { pos: [], nor: [], uv: [], joint: [], weight: [], kind: [] };
  const tris = [];
  const ranges = [];
  for (const p of parts) {
    const index = [];
    const map = p.bones.map((b) => (typeof b === 'number' ? b : boneFor(b)));
    const opens = p.bones.map((b) => (typeof b === 'number' ? 0 : (OPENS[b.replace('Bip01_', '')] ?? 0)));
    for (let i = 0; i < p.n; i++) {
      const w = new Map();
      for (let e = 0; e < 4; e++) {
        const x = p.weight[i * 4 + e];
        if (x > 0) w.set(map[p.joint[i * 4 + e]], (w.get(map[p.joint[i * 4 + e]]) ?? 0) + x);
      }
      const four = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = four.reduce((s, x) => s + x[1], 0) || 1;
      const bytes = four.map((x) => Math.round((x[1] / sum) * 255));
      bytes[0] += 255 - bytes.reduce((s, x) => s + x, 0);
      while (four.length < 4) {
        four.push([0, 0]);
        bytes.push(0);
      }
      const pos = [0, 1, 2].map((e) => Math.round((p.pos[i * 3 + e] / REACH) * 32767));
      const nor = [0, 1, 2].map((e) => Math.round(p.nor[i * 3 + e] * 127));
      const uv = [0, 1].map((e) => Math.round(Math.min(1, Math.max(0, p.uv[i * 2 + e])) * 65535));
      const key = [...pos, ...nor, ...uv, ...four.map((x) => x[0]), ...bytes].join();
      let at = seen.get(key);
      if (at === undefined) {
        at = seen.size;
        seen.set(key, at);
        v.pos.push(...pos);
        v.nor.push(...nor);
        v.uv.push(...uv);
        v.joint.push(...four.map((x) => x[0]));
        v.weight.push(...bytes);
        // (a little in from the triangle's edge: a chart's own texel, not its neighbour's)
        const t = i - (i % 3);
        const mid = [0, 1].map((e) => (p.uv[t * 2 + e] + p.uv[t * 2 + 2 + e] + p.uv[t * 2 + 4 + e]) / 3);
        const open = [0, 1, 2, 3].reduce((s, e) => s + p.weight[i * 4 + e] * (p.weight[i * 4 + e] > 0 ? opens[p.joint[i * 4 + e]] : 0), 0);
        v.kind.push(kindAt(...[0, 1].map((e) => p.uv[i * 2 + e] + (mid[e] - p.uv[i * 2 + e]) * 0.15)), Math.round(Math.min(1, open) * 255));
      }
      index.push(at);
    }
    const from = tris.length;
    // drop triangles welded flat
    for (let k = 0; k < index.length; k += 3) if (index[k] !== index[k + 1] && index[k] !== index[k + 2] && index[k + 1] !== index[k + 2]) tris.push(index[k], index[k + 1], index[k + 2]);
    ranges.push([from, tris.length]);
  }
  return { count: seen.size, ranges, kind: Uint8Array.from(v.kind), pos: Int16Array.from(v.pos), nor: Int8Array.from(v.nor), uv: Uint16Array.from(v.uv), joint: Uint8Array.from(v.joint), weight: Uint8Array.from(v.weight), index: Uint32Array.from(tris) };
}

/**
 * Fewer triangles over the same vertices, about `share` of them. `keep(x, y, z)` says which of them
 * (at rest, metres) stay as they are.
 */
export function lighter(m, share, error = 0.02, [from, to] = [0, m.index.length], keep = null) {
  const pos = Float32Array.from(m.pos, (x) => (x / 32767) * REACH);
  const attr = new Float32Array(m.count * 5);
  for (let i = 0; i < m.count; i++) {
    for (let e = 0; e < 3; e++) attr[i * 5 + e] = m.nor[i * 3 + e] / 127;
    for (let e = 0; e < 2; e++) attr[i * 5 + 3 + e] = m.uv[i * 2 + e] / 65535;
  }
  const lock = keep && Uint8Array.from({ length: m.count }, (_, i) => (keep(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) ? 1 : 0));
  const all = m.index.slice(from, to);
  const target = Math.floor((all.length * share) / 3) * 3;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(all, pos, 3, attr, 5, [0.25, 0.25, 0.25, 1, 1], lock, target, error);
  return index;
}

/** Only the vertices `index` uses, in the order it uses them (with any other index lists carried along). */
export function compact(m, index, others = []) {
  const all = Uint32Array.from([...index]);
  const [remap, unique] = MeshoptEncoder.reorderMesh(all, true, true);
  const out = { count: unique, index: all, others: others.map((o) => Uint32Array.from(o, (i) => remap[i])) };
  for (const [k, w] of [['pos', 3], ['nor', 3], ['uv', 2], ['joint', 4], ['weight', 4], ['kind', 2]]) {
    const a = new m[k].constructor(unique * w);
    for (let i = 0; i < m.count; i++) if (remap[i] !== 0xffffffff) for (let e = 0; e < w; e++) a[remap[i] * w + e] = m[k][i * w + e];
    out[k] = a;
  }
  return out;
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

/**
 * A piece's GLB: one mesh whose primitives share their vertices (`lods`: near first), an optional
 * primitive of its own (the badge), and the images on its material: base colour, normal, and the
 * mask in the occlusion slot.
 */
export async function writePiece(m, lods, images, extra = null, extras = {}) {
  const doc = new Document();
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const buf = doc.createBuffer();
  const tex = (name, bytes) => doc.createTexture(name).setMimeType('image/webp').setImage(bytes);
  const mat = doc.createMaterial('person').setBaseColorTexture(tex('color', images.color)).setOcclusionTexture(tex('mask', images.mask));
  if (images.normal) mat.setNormalTexture(tex('normal', images.normal));
  const mesh = doc.createMesh('piece').setExtras(extras);
  const acc = (type, array, norm) => doc.createAccessor().setType(type).setArray(array).setNormalized(norm).setBuffer(buf);
  const add = (name, g, indices) => {
    const a = { POSITION: acc('VEC3', g.pos, true), NORMAL: acc('VEC3', g.nor, true), TEXCOORD_0: acc('VEC2', g.uv, true), JOINTS_0: acc('VEC4', g.joint, false), WEIGHTS_0: acc('VEC4', g.weight, true), _KIND: acc('VEC2', g.kind, false) };
    for (const [k, index] of Object.entries(indices)) {
      const p = doc.createPrimitive().setName(k).setMaterial(mat).setIndices(acc('SCALAR', g.count < 65536 ? Uint16Array.from(index) : index, false));
      p.setExtras({ part: k });
      for (const [s, x] of Object.entries(a)) p.setAttribute(s, x);
      mesh.addPrimitive(p);
    }
  };
  add('piece', m, Object.fromEntries(lods.map((l, i) => [`lod${i}`, l])));
  if (extra) add('badge', extra, { badge: extra.index });
  doc.createScene().addChild(doc.createNode('piece').setMesh(mesh).setScale([REACH, REACH, REACH]));
  return Buffer.from(await io.writeBinary(doc));
}

/** A rig's GLB: its bones as they stand in the bind pose, and its clips. */
export async function writeRig(local, clips) {
  const doc = new Document();
  const buf = doc.createBuffer();
  const nodes = BONES.map((b, i) => doc.createNode(b.name).setTranslation(local[i].p.toArray()).setRotation(local[i].q.toArray()));
  const scene = doc.createScene();
  BONES.forEach((b, i) => (b.parent ? nodes[INDEX.get(b.parent)].addChild(nodes[i]) : scene.addChild(nodes[i])));
  for (const c of clips) {
    const anim = doc.createAnimation(c.name);
    // how far a walk or a run went in its cycle: the client keeps the feet planted by it
    if (c.stride) anim.setExtras({ stride: +c.stride.toFixed(4) });
    const times = new Map();
    for (const t of c.tracks) {
      const key = t.times.join();
      if (!times.has(key)) times.set(key, doc.createAccessor().setType('SCALAR').setArray(Float32Array.from(t.times)).setBuffer(buf));
      const rot = t.path === 'rotation';
      const values = doc.createAccessor().setType(rot ? 'VEC4' : 'VEC3').setBuffer(buf).setNormalized(rot).setArray(rot ? Int16Array.from(t.values.flat(), (x) => Math.round(x * 32767)) : Float32Array.from(t.values.flat()));
      const s = doc.createAnimationSampler().setInput(times.get(key)).setOutput(values).setInterpolation('LINEAR');
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes[INDEX.get(t.bone)]).setTargetPath(t.path).setSampler(s));
    }
  }
  return Buffer.from(await io.writeBinary(doc));
}

/**
 * The dark inside a mouth, a strip behind the lips (`line`: points along where they meet): the head is
 * hollow, and a white collar behind the neck showed through at the corners. It lies behind what a
 * grill puts there, and reaches as far down as the lips part over one.
 */
export function lining(line, head) {
  const g = new THREE.BufferGeometry();
  const mid = line[(line.length - 1) / 2];
  const at = line.map(([x, y, z], i) => {
    const in01 = 1 - Math.abs(i / (line.length - 1) - 0.5) * 2;
    const at = mid[0] + (x - mid[0]) * 1.1;
    const tall = 0.004 + 0.0065 * in01;
    // (behind the skin all the way up and down it, wherever the lips curve back to)
    const low = tall + 0.0075;
    const ups = [-low - 0.001, -low * 0.66, -low * 0.33, 0, tall * 0.65, tall * 1.3];
    const skin = ups.flatMap((up) => [-0.002, 0, 0.002].map((d) => frontAt([head], at + d, y + up))).filter((d) => d > mid[2] - 0.05);
    return [at, y, Math.min(z, mid[2], ...skin) - 0.0022 - 0.02 * Math.min(1, in01 * 2), tall, low];
  });
  const pos = [];
  for (let i = 1; i < at.length; i++) {
    const [a, b] = at[i - 1][0] < at[i][0] ? [at[i - 1], at[i]] : [at[i], at[i - 1]];
    const p = (q, s) => [q[0], q[1] + (s > 0 ? q[3] : -q[4]), q[2]];
    pos.push(...p(a, -1), ...p(b, -1), ...p(b, 1), ...p(a, -1), ...p(b, 1), ...p(a, 1));
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: pos.length }, (_, i) => (i % 3 === 1 ? -1 : 0)), 3));
  return g;
}

/** A few triangles of our own as a part, all following one bone, every corner on one texel. */
export function solid(geo, bone, uv) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.getAttribute('position').count;
  const p = { n, pos: [...g.getAttribute('position').array], nor: [...g.getAttribute('normal').array], uv: [], joint: [], weight: [], bones: [INDEX.get(bone)] };
  for (let i = 0; i < n; i++) {
    p.uv.push(...uv);
    p.joint.push(0, 0, 0, 0);
    p.weight.push(1, 0, 0, 0);
  }
  return p;
}

/** The front of the body at (x, y): how far out its skin or cloth is, looking back along z. */
export function frontAt(parts, x, y) {
  let z = -Infinity;
  for (const p of parts) {
    for (let t = 0; t < p.n; t += 3) {
      const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((c) => [p.pos[(t + c) * 3], p.pos[(t + c) * 3 + 1]]);
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-12) continue;
      const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
      const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      if (a < 0 || b < 0 || 1 - a - b < 0) continue;
      z = Math.max(z, a * p.pos[t * 3 + 2] + b * p.pos[(t + 1) * 3 + 2] + (1 - a - b) * p.pos[(t + 2) * 3 + 2]);
    }
  }
  return z;
}

/** A bow tie: two pinched, puffed wings and a knot, `at` its middle, facing +z. */
export function bowTie(at) {
  const parts = [];
  for (const side of [-1, 1]) {
    const w = new THREE.SphereGeometry(1, 14, 10);
    const pos = w.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getX(i) * side + 1) / 2; // 0 at the knot, 1 at the wing's end
      const h = 0.0085 + 0.0125 * Math.pow(u, 0.7) - 0.004 * Math.max(0, u - 0.9) * 10;
      const crease = 1 - 0.3 * Math.exp(-((pos.getY(i) / 0.25) ** 2)) * (1 - u);
      pos.setXYZ(i, side * (0.004 + 0.041 * u), pos.getY(i) * h, pos.getZ(i) * (0.0045 + 0.004 * (1 - Math.abs(u - 0.45))) * crease - 0.012 * u * u);
    }
    if (side < 0) {
      // (mirrored in x: turn the faces back out)
    }
    w.computeVertexNormals();
    parts.push(w);
  }
  const knot = new THREE.SphereGeometry(1, 10, 8);
  knot.scale(0.0075, 0.0095, 0.0075);
  knot.translate(0, 0, 0.0015);
  knot.computeVertexNormals();
  parts.push(knot);
  return parts.map((g) => g.translate(...at));
}

/** A brass name bar, its corners softened, lying on the chest at `at` and tilted with it. */
export function badge(at, tilt) {
  const s = new THREE.Shape();
  const [w, h, r] = [0.03, 0.0085, 0.003];
  s.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.0018, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0009, bevelSegments: 2, curveSegments: 3 });
  g.rotateX(tilt[0]).rotateY(tilt[1]).translate(...at);
  return g;
}

/**
 * The bottom edge of a head's neck carried on down inside whatever collar it is put in: heads and
 * bodies are cut at different heights, and one from elsewhere would show a gap. `parts` as weld()
 * takes them.
 */
export function neckSkirt(p, below, drop = 0.055, tuck = 0.86) {
  const key = (c) => [0, 1, 2].map((e) => Math.round(p.pos[c * 3 + e] * 1e4)).join();
  const edges = new Map();
  for (let t = 0; t < p.n; t += 3) {
    for (let q = 0; q < 3; q++) {
      const a = t + q;
      const b = t + ((q + 1) % 3);
      const back = `${key(b)}|${key(a)}`;
      if (edges.has(back)) edges.delete(back);
      else edges.set(`${key(a)}|${key(b)}`, [a, b]);
    }
  }
  const out = { ...p, pos: [], nor: [], uv: [], joint: [], weight: [] };
  const rim = [...edges.values()].filter((e) => e.every((c) => p.pos[c * 3 + 1] < below));
  let [x, z] = [0, 0];
  for (const [a] of rim) {
    x += p.pos[a * 3] / rim.length;
    z += p.pos[a * 3 + 2] / rim.length;
  }
  const put = (c, down) => {
    const [px, py, pz] = [0, 1, 2].map((e) => p.pos[c * 3 + e]);
    out.pos.push(...(down ? [x + (px - x) * tuck, py - drop, z + (pz - z) * tuck] : [px, py, pz]));
    out.nor.push(...p.nor.slice(c * 3, c * 3 + 3));
    out.uv.push(...p.uv.slice(c * 2, c * 2 + 2));
    out.joint.push(...p.joint.slice(c * 4, c * 4 + 4));
    out.weight.push(...p.weight.slice(c * 4, c * 4 + 4));
  };
  for (const [a, b] of rim) for (const [c, d] of [[b, 0], [a, 0], [a, 1], [b, 0], [a, 1], [b, 1]]) put(c, d);
  out.n = out.pos.length / 3;
  return out;
}
