#!/usr/bin/env node
// The apartments' furniture, built into client/public/assets: models/home-high.bin and home-low.bin
// (every piece in shared/src/estate.ts HOME_ITEMS and the flat's own kitchen, bathroom, fireplace,
// bar and terrace; scripts/furniture/home/) and the textures they wear (textures/home/).
//
//   node scripts/furniture/fetch.mjs <staging folder> --home       # once, fills the staging folder
//   node scripts/assets-home.mjs <staging folder>                  # everything
//   node scripts/assets-home.mjs <staging folder> --no-textures    # the models alone
//   node scripts/assets-home.mjs <staging folder> --only=sofa,bed  # these remade, the rest as last made
//   node scripts/assets-home.mjs --patch=rooms,gun-board           # these remade inside the packs as they stand
//                                                                  # (no staging folder: only what needs no scan)
//
// Outputs are committed, so the game builds without it.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { Item } from './furniture/home/kit.mjs';
import { writeHome } from './furniture/home/pack.mjs';
import { splice } from './furniture/splice.mjs';
import { HOME_PIECES } from './furniture/home/pieces.mjs';
import { homeCredits } from './furniture/home/sources.mjs';
import { buildHomeTextures } from './furniture/home/textures.mjs';

const args = process.argv.slice(2);
const stage = args.find((a) => !a.startsWith('--'));
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const patch = args.find((a) => a.startsWith('--patch='))?.slice(8).split(',');
const levels = args.includes('--high') ? [['high', 1]] : [['high', 1], ['low', 0]];
if (patch) {
  for (const [q, d] of levels) {
    const lib = new Map();
    const made = Object.keys(HOME_PIECES).filter((n) => patch.some((o) => n.startsWith(o)));
    // what stands in them is made too, only to be found again in the pack
    const make = async (name) => {
      if (lib.has(name)) return;
      if (name.startsWith('rooms-')) await make('downlight');
      const p = await HOME_PIECES[name](d, lib, null);
      p.name = name;
      lib.set(name, p);
    };
    for (const name of made) await make(name);
    const { bytes, report } = await writeHome([...lib.values()]);
    const file = `client/public/assets/models/home-${q}.bin`;
    const before = readFileSync(file);
    const after = splice(before, bytes, new Set(made));
    writeFileSync(file, after);
    console.log(`${file}  ${Math.round(before.length / 1024)} KB -> ${Math.round(after.length / 1024)} KB`);
    for (const r of report) if (made.includes(r.name)) console.log(`  ${r.name.padEnd(22)} ${String(r.tris).padStart(6)} tris ${String(r.verts).padStart(6)} verts  ${r.parts.join(' ')}`);
  }
  process.exit(0);
}
if (!stage || !existsSync(stage)) {
  console.error('usage: node scripts/assets-home.mjs <staging folder> [--only=piece,piece] [--no-textures] [--high]');
  process.exit(1);
}
const MODELS = 'client/public/assets/models';
mkdirSync(MODELS, { recursive: true });
if (!args.includes('--no-textures') && !only) await buildHomeTextures(stage, 'client/public/assets/textures/home');
for (const [q, d] of levels) {
  // what was last made is kept in the staging folder, so one piece can be remade in seconds
  const cache = join(stage, `made-${q}.json`);
  const kept = only && existsSync(cache) ? JSON.parse(readFileSync(cache, 'utf8')) : {};
  const lib = new Map();
  for (const [name, make] of Object.entries(HOME_PIECES)) {
    const t0 = performance.now();
    let p;
    if (only && kept[name] && !only.some((o) => name.startsWith(o))) {
      p = new Item(name);
      p.kids = kept[name].kids;
      p.parts = new Map(kept[name].parts);
    } else {
      p = await make(d, lib, stage);
      p.name = name;
      if (only) console.log(`  ${name} remade, ${Math.round(p.triangles)} tris, ${Math.round(performance.now() - t0)} ms`);
    }
    lib.set(name, p);
  }
  const round = (a) => a && Array.from(a, (v) => Math.round(v * 1e5) / 1e5);
  writeFileSync(cache, JSON.stringify(Object.fromEntries([...lib].map(([n, p]) => [n, { kids: p.kids, parts: [...p.parts].map(([m, s]) => [m, { p: round(s.p), n: round(s.n), t: round(s.t), c: round(s.c), a: round(s.a) }]) }]))));
  const { bytes, report, all } = await writeHome([...lib.values()]);
  const file = join(MODELS, `home-${q}.bin`);
  writeFileSync(file, bytes);
  const sum = report.reduce((n, r) => [n[0] + r.tris, n[1] + r.verts], [0, 0]);
  console.log(`${file}  ${Math.round(statSync(file).size / 1024)} KB, ${Math.round(gzipSync(bytes, { level: 9 }).length / 1024)} KB gzipped, ${sum[0]} tris, ${sum[1]} verts, ${report.length} pieces`);
  if (!only) for (const r of report) console.log(`  ${r.name.padEnd(22)} ${String(r.tris).padStart(6)} tris ${String(r.verts).padStart(6)} verts  ${r.kids ? `+${r.kids} placed, ${all(r.name)} tris in all  ` : ''}${r.parts.join(' ')}`);
}

// the credits: this script's own lines replaced, everyone else's kept
const list = join(MODELS, 'credits.json');
const others = JSON.parse(readFileSync(list, 'utf8')).filter((c) => !c.what?.startsWith('Apartment: '));
writeFileSync(list, `${JSON.stringify([...others, ...homeCredits()], null, 1)}\n`);
