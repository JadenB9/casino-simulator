#!/usr/bin/env node
// The floor's third-party models and textures, built from the local staging folder into
// client/public/assets/{models,textures}. Everything here is CC0 (see models/credits.json). The
// people are not made here: scripts/assets-people.mjs.
//
//   node scripts/assets-world.mjs [staging folder]
//
// Every model goes through `gltf-transform optimize --compress quantize` (never meshopt or draco:
// the client has no decoder for them).
// Props: Quaternius's double door. The people are scripts/assets-people.mjs's, and the furniture and
// the rest that stands in the rooms scripts/assets-furniture.mjs's.
// Textures: the carpets' weave and the velvet, resized and re-encoded to WebP. The stone, wood,
// metal and leather are scripts/textures/build.py's.
//
// Outputs are committed, so the game builds without the staging folder.

import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync, statSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
// The gltf-transform libraries and sharp come with @gltf-transform/cli (a dev dependency).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { furnitureCredits } from './furniture/sources.mjs';
import { homeCredits } from './furniture/home/sources.mjs';
import { streetCredits } from './street/sources.mjs';
import { surfaceCredits } from './textures/sources.mjs';

const stage = process.argv[2] ?? join(process.env.HOME ?? '', 'Projects/casino-simulator/.planning/research/assets');
if (!existsSync(stage)) {
  console.error('usage: node scripts/assets-world.mjs <staging folder>');
  process.exit(1);
}
const MODELS = 'client/public/assets/models';
const TEXTURES = 'client/public/assets/textures';
mkdirSync(MODELS, { recursive: true });
mkdirSync(TEXTURES, { recursive: true });
const tmp = join(tmpdir(), `casino-world-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const cli = 'node_modules/.bin/gltf-transform';
const credits = [];
const kb = (f) => Math.round(statSync(f).size / 1024);

function optimize(src, dst, extra = []) {
  execFileSync(cli, ['optimize', src, dst, '--compress', 'quantize', '--simplify', 'false', ...extra], { stdio: ['ignore', 'ignore', 'inherit'] });
}

const Q = join(stage, 'quaternius-polypizza');

// --- props ----------------------------------------------------------------------------------
// (the furniture, plants, bottles and chandeliers are scripts/assets-furniture.mjs's)
const HI = join(Q, 'house-interior');
const PROPS = [
  { file: 'door.glb', src: join(HI, 'DoorDouble__blrNJIEdns.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/blrNJIEdns' },
];
for (const p of PROPS) {
  const src = join(tmp, basename(p.file));
  await io.write(src, await io.read(p.src));
  optimize(src, join(MODELS, p.file), ['--texture-compress', 'webp', '--texture-size', '1024']);
  credits.push({ file: p.file, from: p.src.slice(stage.length + 1), author: p.author, license: 'CC0 1.0', url: p.url });
  console.log(`  ${p.file.padEnd(28)} ${kb(join(MODELS, p.file))} KB`);
}

// --- textures -------------------------------------------------------------------------------
const MAPS = [
  { file: 'velvet.webp', src: 'polyhaven-textures/velour_velvet/velour_velvet_diff_1k.jpg', size: 256, author: 'Poly Haven', url: 'https://polyhaven.com/a/velour_velvet' },
  { file: 'carpet-normal.webp', src: 'ambientcg/Carpet013/Carpet013_1K-JPG_NormalGL.jpg', size: 512, author: 'ambientCG', url: 'https://ambientcg.com/view?id=Carpet013', quality: 90 },
];
for (const t of MAPS) {
  const out = join(TEXTURES, t.file);
  await sharp(join(stage, t.src)).resize(t.size, t.size).webp({ quality: t.quality ?? 80 }).toFile(out);
  credits.push({ file: `../textures/${t.file}`, from: t.src, author: t.author, license: 'CC0 1.0', url: t.url });
  console.log(`  ${t.file.padEnd(28)} ${kb(out)} KB`);
}

credits.push(...surfaceCredits(), ...furnitureCredits(), ...homeCredits(), ...streetCredits());
// (the people's own lines stay)
const list = join(MODELS, 'credits.json');
const people = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')).filter((c) => c.file.startsWith('person-')) : [];
writeFileSync(list, JSON.stringify([...people, ...credits], null, 1) + '\n');
rmSync(tmp, { recursive: true, force: true });
const total = [...readdirSync(MODELS).map((f) => join(MODELS, f)), ...readdirSync(TEXTURES).map((f) => join(TEXTURES, f))].reduce((s, f) => s + statSync(f).size, 0);
console.log(`world assets: ${credits.length} files, ${Math.round(total / 1024)} KB`);
