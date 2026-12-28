// The apartments' own furniture pack (assets/models/home-high.bin, home-low.bin: every piece of
// shared/src/estate.ts HOME_ITEMS and the flat's rooms, kitchens and bathrooms, built by
// scripts/assets-home.mjs), one file a quality, fetched the first time somebody goes to an apartment
// or comes near the store that shows them. A piece is a list of shapes standing in it: a dining set
// is its table once and one chair ten times.
//
// The file is JSON and five streams of delta-coded bytes (scripts/furniture/home/pack.mjs says
// how): half the download of the same shapes as a GLB, and no decoder but the loop below.

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import { modelBytes } from '../../render/model-bytes.ts';

/** A shape's part in one material. */
export interface HomePart {
  mat: string;
  pos: Float32Array;
  /** Four to a corner (the last is padding), so each starts on a word. */
  nrm: Int8Array;
  uv: Int16Array | Uint16Array | null;
  /** Its colour, and in the fourth how much light it gives of its own (or, for a shadow, how dark it is). */
  col: Uint8Array;
  idx: Uint16Array;
}

/** A shape standing in a piece. */
export interface HomePut {
  mesh: number;
  m: THREE.Matrix4;
  tint: THREE.Color | null;
}

export interface HomePack {
  quality: Quality;
  meshes: HomePart[][];
  pieces: Map<string, HomePut[]>;
}

/** The pack's version, in its address: a new one is never read from an old one's cache. */
const VERSION = '1';
const MODELS = `${import.meta.env.BASE_URL}assets/models/`;

const packs = new Map<Quality, Promise<HomePack>>();
const ready = new Map<Quality, HomePack>();

/** Fetch a quality's pack; at once the next time. */
export function loadHome(q: Quality): Promise<HomePack> {
  let p = packs.get(q);
  if (!p) {
    p = modelBytes(`${MODELS}home-${q}.bin`, VERSION).then((bytes) => {
      const pack = readHome(bytes, q);
      ready.set(q, pack);
      return pack;
    });
    // a pack that failed can be asked for again
    p.catch(() => packs.delete(q));
    packs.set(q, p);
  }
  return p;
}

/** The pack, if it has come. */
export const homePack = (q: Quality): HomePack | null => ready.get(q) ?? null;

interface Head {
  /** [name, 0 no UVs, 1 metres, 2 a picture's own]. */
  mats: [string, 0 | 1 | 2][];
  /** The scale, then [material, corners, triangles] a part. */
  meshes: number[][];
  /** A piece's shapes: [mesh] as it is, or with twelve numbers of a matrix, and perhaps a tint's three. */
  put: Record<string, number[][]>;
}

export function readHome(bytes: ArrayBuffer, quality: Quality): HomePack {
  const b = new Uint8Array(bytes);
  if (String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!) !== 'HOME') throw new Error('not a home pack');
  const size = new DataView(bytes).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + size))) as Head;
  // where each stream starts
  const total = [0, 0, 0, 0, 0];
  for (const [, ...p] of head.meshes) {
    for (let i = 0; i < p.length; i += 3) {
      const [v, t] = [p[i + 1]!, p[i + 2]!];
      total[0]! += v * 6;
      total[1]! += v * 3;
      if (head.mats[p[i]!]![1]) total[2]! += v * 4;
      total[3]! += v * 4;
      total[4]! += t * 6;
    }
  }
  const at: number[] = [];
  let run = 8 + size;
  for (const n of total) {
    at.push(run);
    run += n;
  }
  if (run !== b.length) throw new Error('a home pack cut short');
  /** One number of `k` to a corner from its low bytes and its high ones: each the difference from the last. */
  const wide = (stream: number, n: number, put: (i: number, v: number) => void) => {
    const o = at[stream]!;
    let v = 0;
    for (let i = 0; i < n; i++) {
      const z = b[o + i]! | (b[o + n + i]! << 8);
      v = (v + ((z >>> 1) ^ -(z & 1))) | 0;
      put(i, v);
    }
    at[stream]! += n * 2;
  };
  const narrow = (stream: number, n: number, out: Int8Array | Uint8Array, k: number, c: number) => {
    const o = at[stream]!;
    let v = 0;
    for (let i = 0; i < n; i++) {
      const z = b[o + i]!;
      v += (z >>> 1) ^ -(z & 1);
      out[i * k + c] = v;
    }
    at[stream]! += n;
  };
  const meshes = head.meshes.map(([scale, ...p]) => {
    const parts: HomePart[] = [];
    const s = scale! / 32767;
    for (let i = 0; i < p.length; i += 3) {
      const [name, kind] = head.mats[p[i]!]!;
      const [n, t] = [p[i + 1]!, p[i + 2]!];
      const pos = new Float32Array(n * 3);
      for (let c = 0; c < 3; c++) wide(0, n, (j, v) => (pos[j * 3 + c] = ((v << 16) >> 16) * s));
      const nrm = new Int8Array(n * 4);
      for (let c = 0; c < 3; c++) narrow(1, n, nrm, 4, c);
      const uv = kind === 0 ? null : kind === 1 ? new Int16Array(n * 2) : new Uint16Array(n * 2);
      if (uv) for (let c = 0; c < 2; c++) wide(2, n, (j, v) => (uv[j * 2 + c] = v));
      const col = new Uint8Array(n * 4);
      for (let c = 0; c < 4; c++) narrow(3, n, col, 4, c);
      const idx = new Uint16Array(t * 3);
      const o = at[4]!;
      let top = 0;
      for (let j = 0; j < t * 3; j++) {
        const d = b[o + j]! | (b[o + t * 3 + j]! << 8);
        idx[j] = top - d;
        if (d === 0) top++;
      }
      at[4]! += t * 6;
      parts.push({ mat: name, pos, nrm, uv, col, idx });
    }
    return parts;
  });
  const pieces = new Map<string, HomePut[]>();
  for (const [name, list] of Object.entries(head.put)) {
    pieces.set(
      name,
      list.map(([mesh, ...v]) => {
        const m = new THREE.Matrix4();
        if (v.length >= 12) m.set(v[0]!, v[3]!, v[6]!, v[9]!, v[1]!, v[4]!, v[7]!, v[10]!, v[2]!, v[5]!, v[8]!, v[11]!, 0, 0, 0, 1);
        return { mesh: mesh!, m, tint: v.length >= 15 ? new THREE.Color(v[12]!, v[13]!, v[14]!) : null };
      }),
    );
  }
  return { quality, meshes, pieces };
}

/** A part as three draws it. */
export function partGeometry(p: HomePart): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 4, true));
  if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
  g.setAttribute('color', new THREE.BufferAttribute(p.col, 4, true));
  g.setIndex(new THREE.BufferAttribute(p.idx, 1));
  return g;
}
