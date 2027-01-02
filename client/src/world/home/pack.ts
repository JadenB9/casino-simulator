// The apartments' own furniture pack (assets/models/home-high.bin, home-low.bin: every piece of
// shared/src/estate.ts HOME_ITEMS and the flat's rooms, kitchens and bathrooms, built by
// scripts/assets-home.mjs), one file a quality, fetched the first time somebody goes to an apartment
// or comes near the store that shows them.

import * as THREE from 'three';
import type { Quality } from '../../render/engine3d.ts';
import { modelBytes } from '../../render/model-bytes.ts';
import { readShapes, type ShapePack, type ShapePart } from '../../render/shape-pack.ts';

export type { ShapePart as HomePart, ShapePut as HomePut } from '../../render/shape-pack.ts';
export { partGeometry } from '../../render/shape-pack.ts';

export interface HomePack extends ShapePack {
  quality: Quality;
}

/** The pack's version, in its address: a new one is never read from an old one's cache. */
const VERSION = '3';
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

export function readHome(bytes: ArrayBuffer, quality: Quality): HomePack {
  const pack = { quality, ...readShapes(bytes) };
  // 2.2: the lamp over the billiard table on its own: in the flats the table itself is the one the
  // game is played on (world/play/billiards)
  const table = pack.pieces.get('games-pool');
  if (table) pack.pieces.set('pool-lamp', table.map((p) => ({ ...p, mesh: pack.meshes.push(pack.meshes[p.mesh]!.flatMap((part) => above(part, p.m, 1.2) ?? [])) - 1 })));
  return pack;
}

/** What of a shape is higher than `y` (m), standing as `m` has it; null for nothing. */
function above(p: ShapePart, m: THREE.Matrix4, y: number): ShapePart | null {
  const v = new THREE.Vector3();
  const high = (i: number) => v.fromArray(p.pos, i * 3).applyMatrix4(m).y > y;
  const to = new Map<number, number>();
  const idx: number[] = [];
  for (let i = 0; i < p.idx.length; i += 3) {
    const t = [p.idx[i]!, p.idx[i + 1]!, p.idx[i + 2]!];
    if (!t.every(high)) continue;
    for (const k of t) {
      if (!to.has(k)) to.set(k, to.size);
      idx.push(to.get(k)!);
    }
  }
  if (!idx.length) return null;
  const from = [...to.keys()];
  const take = <A extends Float32Array | Int8Array | Uint8Array | Int16Array | Uint16Array>(a: A, n: number): A => {
    const out = new (a.constructor as new (n: number) => A)(from.length * n);
    from.forEach((k, i) => out.set(a.subarray(k * n, (k + 1) * n), i * n));
    return out;
  };
  return { mat: p.mat, pos: take(p.pos, 3), nrm: take(p.nrm, 4), uv: p.uv && take(p.uv, 2), col: take(p.col, 4), idx: new Uint16Array(idx) };
}
