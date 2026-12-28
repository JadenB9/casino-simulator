#!/usr/bin/env node
// Fills the staging folder scripts/assets-street.mjs builds from: the Poly Haven models and
// textures in sources.mjs, at 1k, each in a folder of its own. Files already there are kept.
//
//   node scripts/street/fetch.mjs <staging folder>

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { SOURCES } from './sources.mjs';

const stage = process.argv[2];
if (!stage) {
  console.error('usage: node scripts/street/fetch.mjs <staging folder>');
  process.exit(1);
}

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'asset-fetch/1.0' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

for (const s of SOURCES) {
  const files = JSON.parse((await get(`https://api.polyhaven.com/files/${s.id}`)).toString());
  const want = Object.entries(s.maps ?? s.also ?? {}).map(([map, name]) => {
    if (!files[map]) throw new Error(`${s.id} has no ${map} map (it has ${Object.keys(files).join(', ')})`);
    return [files[map]['1k'].jpg.url, `${name}.jpg`];
  });
  if (s.kind === 'model') {
    const g = files.gltf['1k'].gltf;
    want.push([g.url, `${s.id}.gltf`], ...Object.entries(g.include).map(([path, f]) => [f.url, path]));
  }
  const dir = join(stage, s.kind === 'model' ? 'ph-models' : 'ph-textures', s.id);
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
  console.log(`${s.id.padEnd(30)} ${want.length} files, ${Math.round(got / 1024)} KB fetched`);
}
