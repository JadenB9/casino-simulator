// The apartments' own furniture pack (assets/models/home-high.bin, home-low.bin: every piece of
// shared/src/estate.ts HOME_ITEMS and the flat's rooms, kitchens and bathrooms, built by
// scripts/assets-home.mjs), one file a quality, fetched the first time somebody goes to an apartment
// or comes near the store that shows them.

import type { Quality } from '../../render/engine3d.ts';
import { modelBytes } from '../../render/model-bytes.ts';
import { readShapes, type ShapePack } from '../../render/shape-pack.ts';

export type { ShapePart as HomePart, ShapePut as HomePut } from '../../render/shape-pack.ts';
export { partGeometry } from '../../render/shape-pack.ts';

export interface HomePack extends ShapePack {
  quality: Quality;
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

export const readHome = (bytes: ArrayBuffer, quality: Quality): HomePack => ({ quality, ...readShapes(bytes) });
