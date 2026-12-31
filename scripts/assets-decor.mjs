#!/usr/bin/env node
// The pieces that dress the floor's rooms (scripts/furniture/decor.mjs, and a few out of the
// apartments' pack, scripts/furniture/borrow.mjs), built into client/public/assets/models as
// decor-high.bin and decor-low.bin; client world/pieces.ts reads them beside the furniture.
//
//   node scripts/assets-decor.mjs                 # everything (about a minute)
//   node scripts/assets-decor.mjs --only=booth    # those alone, to decor-*.preview.bin for dev-props.html
//
// Outputs are committed, so the game builds without it.

import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { borrow } from './furniture/borrow.mjs';
import { DECOR } from './furniture/decor.mjs';
import { isBare, isPicture, isPolished } from './furniture/pieces.mjs';
import { writeShapes } from './furniture/shapes.mjs';

/** The apartments' materials that come out as the floor's plain paint and plain matte (borrow.mjs). */
const AS_PAINT = new Set(['paint', 'lacquer', 'silk', 'sheet']);
const AS_MATTE = new Set(['matte', 'felt', 'linen', 'plaster', 'velvet']);

/** From the apartments: [their piece, the pack a High one is taken from, where it's moved, what's left out]. */
const BORROWED = {
  piano: ['piano-ebony', 'high', { by: [0, 0, 0.09] }],
  // (without the lamp over it, which hangs from the apartment's ceiling)
  pool: ['games-pool', 'low', { drop: ([, y]) => y > 1.3, nudge: ([, y], mat) => [0, y > 0.79 && AS_PAINT.has(mat) ? 0.002 : 0, 0] }],
  'cue-rack': ['cue-rack', 'low', {}],
  'trophy-case': ['trophy-case', 'low', { nudge: ([x, y], mat) => [mat === 'glass' && Math.abs(x) > 0.679 ? Math.sign(x) * 0.0025 : 0, y > 1.8 && y < 1.9 && AS_MATTE.has(mat) ? -0.0015 : 0, 0] }],
  globe: ['globe', 'high', {}],
  bust: ['bust', 'high', {}],
  horse: ['horse', 'high', {}],
  'mantel-clock': ['clock', 'low', {}],
  bouquet: ['flowers', 'low', {}],
};

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const MODELS = 'client/public/assets/models';
const grain = (size) => Math.max(0.00002, Math.min(0.0001, size / 8000)) * Math.max(1, size / 2.6);
mkdirSync(MODELS, { recursive: true });
for (const [q, d] of [['high', 1], ['low', 0]]) {
  const pieces = [];
  const add = async (name, make) => {
    if (only && !only.includes(name)) return;
    const p = await make();
    p.name = name;
    pieces.push(p);
  };
  for (const [name, make] of Object.entries(DECOR)) await add(name, () => make(d, name));
  for (const [name, [from, high, o]] of Object.entries(BORROWED)) await add(name, () => borrow(name, from, d ? high : 'low', o));
  const { bytes, report } = await writeShapes(pieces, { isBare, isPicture, isPolished, grain });
  const file = join(MODELS, `decor-${q}${only ? '.preview' : ''}.bin`);
  writeFileSync(file, bytes);
  console.log(`${file}  ${Math.round(statSync(file).size / 1024)} KB, ${Math.round(gzipSync(bytes, { level: 9 }).length / 1024)} KB gzipped`);
  for (const r of report) console.log(`  ${r.name.padEnd(14)} ${String(r.tris).padStart(6)} tris  ${r.min.map((v) => v.toFixed(2)).join(' ')} | ${r.max.map((v) => v.toFixed(2)).join(' ')}  ${r.parts.join(' ')}`);
}
