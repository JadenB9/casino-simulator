#!/usr/bin/env node
// The street, its buildings' materials and the roof terrace's furniture, built into
// client/public/assets: models/street-high.glb and street-low.glb (scripts/street/pieces.mjs) and
// the pictures they and the walls and ground wear (textures/street/). Loaded only when somebody
// first goes to the ground floor or the roof. The scans and photographed surfaces come from Poly
// Haven (CC0), read from a staging folder:
//
//   node scripts/street/fetch.mjs <staging folder>      # once: downloads them
//   node scripts/assets-street.mjs <staging folder> [--no-textures] [--only=piece,piece]
//
// Outputs are committed, so the game builds without it.

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { writePack } from './furniture/pack.mjs';
import { PICTURES, PIECES } from './street/pieces.mjs';
import { streetCredits } from './street/sources.mjs';
import { buildTextures } from './street/textures.mjs';

const args = process.argv.slice(2);
const stage = args.find((a) => !a.startsWith('--'));
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
if (!stage || !existsSync(stage)) {
  console.error('usage: node scripts/assets-street.mjs <staging folder> [--no-textures] [--only=piece,piece]');
  process.exit(1);
}
const MODELS = 'client/public/assets/models';

if (!args.includes('--no-textures')) await buildTextures(stage, 'client/public/assets/textures/street');
for (const [q, d] of [['high', 1], ['low', 0]]) {
  const pieces = [];
  for (const [name, make] of Object.entries(PIECES)) if (!only || only.includes(name)) pieces.push(await make(d, stage, name));
  const { bytes, report } = await writePack(pieces, (mat) => PICTURES.includes(mat));
  for (const r of report) console.log(`  ${r.name.padEnd(14)} ${String(r.tris).padStart(6)} tris  ${r.min.map((v) => v.toFixed(2)).join(' ')} | ${r.max.map((v) => v.toFixed(2)).join(' ')}  ${r.parts.join(' ')}`);
  // (a few pieces alone are for looking at: they don't replace the pack)
  if (only) continue;
  const file = join(MODELS, `street-${q}.glb`);
  writeFileSync(file, bytes);
  console.log(`${file}  ${Math.round(statSync(file).size / 1024)} KB, ${Math.round(gzipSync(bytes).length / 1024)} KB gzipped`);
}

// the credits: this script's own lines replaced, everyone else's kept
const list = join(MODELS, 'credits.json');
const others = JSON.parse(readFileSync(list, 'utf8')).filter((c) => !c.what?.startsWith('Street: '));
writeFileSync(list, `${JSON.stringify([...others, ...streetCredits()], null, 1)}\n`);
