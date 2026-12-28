#!/usr/bin/env node
// Fills the staging folder scripts/assets-furniture.mjs and scripts/assets-home.mjs build from: the
// Poly Haven textures and models in sources.mjs (and with --home, home/sources.mjs) at 1k, and the
// home's two museum pictures. Files already there are kept.
//
//   node scripts/furniture/fetch.mjs <staging folder> [--home]

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { SOURCES } from './sources.mjs';
import { HOME_SOURCES } from './home/sources.mjs';

const stage = process.argv[2];
if (!stage) {
  console.error('usage: node scripts/furniture/fetch.mjs <staging folder> [--home]');
  process.exit(1);
}

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

for (const s of process.argv.includes('--home') ? HOME_SOURCES : SOURCES) {
  if (s.kind === 'cleveland') {
    const to = join(stage, 'cleveland', `${s.id}.jpg`);
    if (existsSync(to)) continue;
    const a = JSON.parse((await get(`https://openaccess-api.clevelandart.org/api/artworks/${s.id}`)).toString()).data;
    if (a.share_license_status !== 'CC0') throw new Error(`${s.id} is ${a.share_license_status}, not CC0`);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, await get(a.images.print.url));
    console.log(s.id, a.title);
    continue;
  }
  const dir = join(stage, s.kind === 'model' ? 'ph-models' : 'ph-textures', s.id);
  const files = JSON.parse((await get(`https://api.polyhaven.com/files/${s.id}`)).toString());
  const want = [];
  if (s.kind === 'model') {
    const g = files.gltf['1k'].gltf;
    want.push([g.url, `${s.id}.gltf`], ...Object.entries(g.include).map(([path, f]) => [f.url, path]));
  } else {
    for (const [map, name] of Object.entries(s.maps)) {
      if (!files[map]) throw new Error(`${s.id} has no ${map} map (it has ${Object.keys(files).join(', ')})`);
      want.push([files[map]['1k'].jpg.url, `${name}.jpg`]);
    }
  }
  let got = 0;
  for (const [url, path] of want) {
    const to = join(dir, path);
    // the paths come from the site: none may leave the piece's own folder
    if (relative(dir, to).startsWith('..')) throw new Error(`${s.id}: ${path} is outside its folder`);
    if (existsSync(to)) continue;
    mkdirSync(dirname(to), { recursive: true });
    const bytes = await get(url);
    writeFileSync(to, bytes);
    got += bytes.length;
  }
  console.log(`${s.id.padEnd(26)} ${want.length} files, ${Math.round(got / 1024)} KB fetched`);
}
