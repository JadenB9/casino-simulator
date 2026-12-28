// Every piece in the furniture packs by name, and how each is made at a detail (1 high, 0 low).
// The sizes are the floor plan's own (client/src/world/furniture-spec.ts); the chairs at the tables
// are built at one seat height each and stretched to their game's by furniture.ts (BUILT_TOP).

import { BAR_STOOL, FURNITURE } from '../../client/src/world/furniture-spec.ts';
import { banquette, barStool, bench, parlourStool, plushChair, stackingChair, swivelStool, tableChair, tubChair } from './seats.mjs';

/** Materials whose UVs are a picture's own (0..1), not metres: the found models and the atlases. */
export const isPicture = (mat) => /^(sofa|barrel|tyre|vice|vase|plant|label|leaf|frond)/.test(mat);

export const PIECES = {
  chair: (d, _s, n) => tableChair(n, { top: 0.58, d, leather: 'leather-red' }),
  'poker-chair': (d, _s, n) => tableChair(n, { top: 0.48, d, leather: 'leather-black', w: 0.46, rail: 0.17 }),
  plush: (d, _s, n) => plushChair(n, { top: 0.55, d }),
  stool: (d, _s, n) => swivelStool(n, { top: 0.62, d, cover: 'leather-red', metal: 'chrome' }),
  'velvet-stool': (d, _s, n) => swivelStool(n, { top: 0.62, d, cover: 'velvet-green', metal: 'brass' }),
  folding: (d, _s, n) => stackingChair(n, { top: 0.48, d }),
  'parlour-stool': (d, _s, n) => parlourStool(n, { top: 0.6, d }),
  'bar-stool': (d, _s, n) => barStool(n, BAR_STOOL, { d }),
  tub: (d, _s, n) => tubChair(n, FURNITURE.tub, { d }),
  bench: (d, _s, n) => bench(n, FURNITURE.bench, { d }),
  banquette: (d, _s, n) => banquette(n, FURNITURE.banquette, { d }),
};
