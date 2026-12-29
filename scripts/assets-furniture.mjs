#!/usr/bin/env node
// The furniture, plants and bar props the floor draws, built into client/public/assets:
// models/furniture-high.bin and furniture-low.bin (every piece, scripts/furniture/) and the
// textures they wear (textures/furniture/). The chairs, stools, benches, lamps, palms, bottles and
// the rest are modelled here in code to the sizes in client/src/world/furniture-spec.ts; a few
// pieces and all the photographed surfaces come from Poly Haven (CC0), read from a staging folder:
//
//   node scripts/assets-furniture.mjs <staging folder>              # everything
//   node scripts/assets-furniture.mjs <staging folder> --only=chair,palm   # just the models, to a
//                                                                   # preview pack for dev-props.html
//   ... --no-textures --high, and beside it ... --no-textures --low  # the models alone, both at once
//
// The staging folder holds ph-textures/<id>/{diff,nor,rough,arm}.jpg and ph-models/<id>/<id>.gltf
// as Poly Haven serves them at 1k (`node scripts/furniture/fetch.mjs <staging folder>` fills it).
// Outputs are committed, so the game builds without it.

import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { FAR, PIECES, isBare, isPicture, isPolished } from './furniture/pieces.mjs';
import { writeShapes } from './furniture/shapes.mjs';
import { buildTextures } from './furniture/textures.mjs';

const args = process.argv.slice(2);
const stage = args.find((a) => !a.startsWith('--'));
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
if (!stage || !existsSync(stage)) {
  console.error('usage: node scripts/assets-furniture.mjs <staging folder> [--only=piece,piece] [--no-textures]');
  process.exit(1);
}
const MODELS = 'client/public/assets/models';
/** Positions to a tenth of a millimetre: an inlay stands half a one proud. */
const grain = (size) => Math.max(0.00002, Math.min(0.0001, size / 8000)) * Math.max(1, size / 2.6);
const kb = (f) => `${Math.round(statSync(f).size / 1024)} KB`;

if (!args.includes('--no-textures') && !only) await buildTextures(stage, 'client/public/assets/textures/furniture');
for (const [q, d] of [['high', 1], ['low', 0]].filter(([q]) => !args.includes(q === 'high' ? '--low' : '--high'))) {
  const pieces = [];
  for (const [name, make] of Object.entries(PIECES)) {
    if (only && !only.includes(name)) continue;
    const t0 = performance.now();
    const p = await make(d, stage, name);
    if (!p) continue;
    p.name = name;
    pieces.push(p);
    p.ms = performance.now() - t0;
  }
  // a table seen from across the floor is drawn from its Low shape on High too
  if (d) {
    for (const name of FAR) {
      if (only && !only.includes(name)) continue;
      const p = await PIECES[name](0, stage, name);
      p.name = `${name}~far`;
      p.ms = 0;
      pieces.push(p);
    }
  }
  const { bytes, report } = await writeShapes(pieces, { isBare, isPicture, isPolished, grain });
  const file = join(MODELS, `furniture-${q}${only ? '.preview' : ''}.bin`);
  mkdirSync(MODELS, { recursive: true });
  writeFileSync(file, bytes);
  console.log(`${file}  ${kb(file)}, ${Math.round(gzipSync(bytes, { level: 9 }).length / 1024)} KB gzipped`);
  report.forEach((r, i) => console.log(`  ${r.name.padEnd(16)} ${String(r.tris).padStart(6)} tris ${String(r.verts).padStart(6)} verts  ${r.min.map((v) => v.toFixed(3)).join(' ')} | ${r.max.map((v) => v.toFixed(3)).join(' ')}  ${r.parts.join(' ')}  ${Math.round(pieces[i].ms)} ms`));
}
