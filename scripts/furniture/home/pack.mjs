// What the apartments' furniture is made of, for its pack (client/public/assets/models/home-*.bin;
// ../shapes.mjs writes it, client/src/world/home/pack.ts reads it).

import { writeShapes } from '../shapes.mjs';

/** Materials with no picture: their corners keep no UVs. */
export const isBare = (mat) => /^(metal|satin|paint|matte|glass|crystal|smoke|shadow|silk|water|mirror|leaf|bottle|plaster|sky)$/.test(mat);
/** Materials whose UVs are a picture's own (0..1), not metres. */
export const isPicture = (mat) => /^(@|sheet|statue|master|abstract|print|wool|persian|silkrug|label|leaf-a|leaf-b|shade-c)/.test(mat);
/** Polished: their normals are kept as fine as they come, or a highlight steps across them. */
const isPolished = (mat) => /^(metal|satin|paint|mirror|glass|smoke|statue|silk)/.test(mat);

/** Positions to the nearest third of a millimetre, finer on small things, coarser on the rooms. */
const grain = (size) => (size > 9 ? size / 30000 : Math.min(0.00032, Math.max(0.00004, size / 6000)));

export const writeHome = (pieces) => writeShapes(pieces, { isBare, isPicture, isPolished, grain, roots: true });
