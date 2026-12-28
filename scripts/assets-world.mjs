#!/usr/bin/env node
// The floor's third-party models and textures, built from the local staging folder into
// client/public/assets/{models,textures}. Everything here is CC0 (see models/credits.json). The
// people are not made here: scripts/assets-people.mjs.
//
//   node scripts/assets-world.mjs [staging folder]
//
// Every model goes through `gltf-transform optimize --compress quantize` (never meshopt or draco:
// the client has no decoder for them).
// Props: Quaternius, Kenney and Poly Haven pieces, recoloured where the palette needs it.
// Textures: ambientCG and Poly Haven maps, resized and re-encoded to WebP.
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

/** `simplify`: how far (a share of the model's size) simplifying may move its surface; off by default. */
function optimize(src, dst, extra = [], simplify = 0) {
  const simp = simplify ? ['--simplify', 'true', '--simplify-ratio', '0.25', '--simplify-error', String(simplify)] : ['--simplify', 'false'];
  execFileSync(cli, ['optimize', src, dst, '--compress', 'quantize', ...simp, ...extra], { stdio: ['ignore', 'ignore', 'inherit'] });
}

const Q = join(stage, 'quaternius-polypizza');

// --- props ----------------------------------------------------------------------------------
const PP = join(stage, 'polypizza-props');
const HI = join(Q, 'house-interior');
const KF = join(stage, 'kenney-food-kit/Models/GLB format');
const PH = join(stage, 'polyhaven-models');
const PROPS = [
  { file: 'palm.glb', src: join(PP, 'PalmTree__Quaternius__A6cKJYFsIb.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/A6cKJYFsIb' },
  { file: 'plant-a.glb', src: join(HI, 'Houseplant__IBLX2Jz90O.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/IBLX2Jz90O' },
  { file: 'plant-b.glb', src: join(PP, 'Houseplant__Quaternius__bfLOqIV5uP.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/bfLOqIV5uP' },
  // walnut frame, oxblood leather seat
  { file: 'stool.glb', src: join(HI, 'Stool__TvaOenUAni.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/TvaOenUAni', recolor: { Wood: '#2e1a10', Cushin: '#4a0d12' } },
  { file: 'couch.glb', src: join(HI, 'CouchLarge__6MoOyPtetL.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/6MoOyPtetL' },
  { file: 'lamp-floor.glb', src: join(HI, 'LightFloor__sRBBvofo58.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/sRBBvofo58' },
  { file: 'door.glb', src: join(HI, 'DoorDouble__blrNJIEdns.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/blrNJIEdns' },
  { file: 'chandelier-low.glb', src: join(PP, 'LightChandelier__Quaternius__q3k8I8YYX9.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/q3k8I8YYX9' },
  { file: 'bottle-tall.glb', src: join(PP, 'Bottle__Quaternius__FAHsHFXfTf.glb'), author: 'Quaternius', url: 'https://poly.pizza/m/FAHsHFXfTf' },
  { file: 'bottle-red.glb', src: join(KF, 'wine-red.glb'), author: 'Kenney', url: 'https://kenney.nl/assets/food-kit' },
  { file: 'bottle-white.glb', src: join(KF, 'wine-white.glb'), author: 'Kenney', url: 'https://kenney.nl/assets/food-kit' },
  { file: 'glass-cocktail.glb', src: join(KF, 'cocktail.glb'), author: 'Kenney', url: 'https://kenney.nl/assets/food-kit' },
  // High setting only: a hero chandelier (no transmission materials), simplified from 21k
  // triangles to 6k (its arms' turned profiles lose facets nobody sees from under it)
  { file: 'chandelier-high.glb', src: join(PH, 'Chandelier_02/Chandelier_02_1k.gltf'), author: 'Poly Haven', url: 'https://polyhaven.com/a/Chandelier_02', size: 512, simplify: 0.002 },
];
for (const p of PROPS) {
  const doc = await io.read(p.src);
  for (const m of doc.getRoot().listMaterials()) {
    const hex = p.recolor?.[m.getName()];
    if (hex) m.setBaseColorFactor([...srgbToLinear(hex), 1]);
  }
  const src = join(tmp, basename(p.file));
  await io.write(src, doc);
  optimize(src, join(MODELS, p.file), ['--texture-compress', 'webp', '--texture-size', String(p.size ?? 1024)], p.simplify);
  credits.push({ file: p.file, from: p.src.slice(stage.length + 1), author: p.author, license: 'CC0 1.0', url: p.url });
  console.log(`  ${p.file.padEnd(28)} ${kb(join(MODELS, p.file))} KB`);
}

// --- textures -------------------------------------------------------------------------------
const MAPS = [
  { file: 'marble-tiles.webp', src: 'polyhaven-textures/marble_01/marble_01_diff_1k.jpg', size: 1024, author: 'Poly Haven', url: 'https://polyhaven.com/a/marble_01' },
  { file: 'marble-black.webp', src: 'ambientcg/Marble006/Marble006_1K-JPG_Color.jpg', size: 512, author: 'ambientCG', url: 'https://ambientcg.com/view?id=Marble006' },
  { file: 'wood-dark.webp', src: 'polyhaven-textures/dark_wood/dark_wood_diff_1k.jpg', size: 512, author: 'Poly Haven', url: 'https://polyhaven.com/a/dark_wood' },
  { file: 'wood-panel.webp', src: 'polyhaven-textures/dark_paneled_wood/dark_paneled_wood_diff_1k.jpg', size: 1024, author: 'Poly Haven', url: 'https://polyhaven.com/a/dark_paneled_wood' },
  { file: 'velvet.webp', src: 'polyhaven-textures/velour_velvet/velour_velvet_diff_1k.jpg', size: 256, author: 'Poly Haven', url: 'https://polyhaven.com/a/velour_velvet' },
  { file: 'carpet-normal.webp', src: 'ambientcg/Carpet013/Carpet013_1K-JPG_NormalGL.jpg', size: 512, author: 'ambientCG', url: 'https://ambientcg.com/view?id=Carpet013', quality: 90 },
];
for (const t of MAPS) {
  const out = join(TEXTURES, t.file);
  await sharp(join(stage, t.src)).resize(t.size, t.size).webp({ quality: t.quality ?? 80 }).toFile(out);
  credits.push({ file: `../textures/${t.file}`, from: t.src, author: t.author, license: 'CC0 1.0', url: t.url });
  console.log(`  ${t.file.padEnd(28)} ${kb(out)} KB`);
}

// (the people's own lines stay)
const list = join(MODELS, 'credits.json');
const people = existsSync(list) ? JSON.parse(readFileSync(list, 'utf8')).filter((c) => c.file.startsWith('person-')) : [];
writeFileSync(list, JSON.stringify([...people, ...credits], null, 1) + '\n');
rmSync(tmp, { recursive: true, force: true });
const total = [...readdirSync(MODELS).map((f) => join(MODELS, f)), ...readdirSync(TEXTURES).map((f) => join(TEXTURES, f))].reduce((s, f) => s + statSync(f).size, 0);
console.log(`world assets: ${credits.length} files, ${Math.round(total / 1024)} KB`);

function srgbToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}
