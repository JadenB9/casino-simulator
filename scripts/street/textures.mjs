// The street's pictures from the staging folder, as WebP. Two families, each drawn from one texture
// array (client/src/world/city/street/surfaces.ts), so a family's pictures are all one size:
//   surfaces  walls and ground that repeat: colour (its ambient shade multiplied in) at 1024 and
//             512, and a "relief" map at 1024: the normal's x and y in red and green, the
//             roughness in blue
//   props     the scanned pieces' own pictures, the same two maps at 512 (Low: colour only, 256)

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { SURFACES, PROPS } from './sources.mjs';

const kb = (f) => Math.round(statSync(f).size / 1024);
const raw = (img, n, ch) => {
  const s = img.resize(n, n, { kernel: 'lanczos3' }).removeAlpha();
  return (ch === 1 ? s.greyscale() : s).toColourspace('srgb').raw().toBuffer();
};

/** Colour with its ambient occlusion in it, `mean` (sRGB 0-1) moving its brightness if given, `grey` taking its colour out by that share. */
async function colour(diff, ao, n, { mean, grey = 0, contrast = 1 } = {}) {
  const c = await raw(sharp(diff), n, 3);
  const a = ao ? await raw(sharp(ao), n, 1) : null;
  let sum = 0;
  for (let i = 0; i < c.length; i++) sum += c[i];
  const m = sum / c.length;
  const k = mean ? (mean * 255) / m : 1;
  for (let i = 0; i < n * n; i++) {
    const shade = a ? 0.35 + 0.65 * (a[i] / 255) : 1;
    const l = (c[i * 3] * 0.3 + c[i * 3 + 1] * 0.59 + c[i * 3 + 2] * 0.11);
    for (let j = 0; j < 3; j++) {
      const v = c[i * 3 + j] + (l - c[i * 3 + j]) * grey;
      c[i * 3 + j] = Math.max(0, Math.min(255, Math.round((m + (v - m) * contrast) * k * shade)));
    }
  }
  return sharp(c, { raw: { width: n, height: n, channels: 3 } });
}

/** The relief map: normal x, y and roughness. */
async function relief(nor, rough, n, channel = 0) {
  const a = await raw(sharp(nor), n, 3);
  const r = await raw(sharp(rough), n, 3);
  const out = Buffer.alloc(n * n * 3);
  for (let i = 0; i < n * n; i++) {
    out[i * 3] = a[i * 3];
    out[i * 3 + 1] = a[i * 3 + 1];
    out[i * 3 + 2] = r[i * 3 + channel];
  }
  return sharp(out, { raw: { width: n, height: n, channels: 3 } });
}

/**
 * Four sprays of leaves on one picture, laid leaf over leaf from the leaves on shrub_04's sheet:
 * each a bent stem's worth, darker underneath, its outline left open so a crown of them has air in it.
 */
async function sprays(stage, n) {
  const S = 1024;
  const dir = join(stage, 'ph-models', 'shrub_04', 'textures');
  const rgb = await raw(sharp(join(dir, 'shrub_04_diff_1k.jpg')), S, 3);
  const alpha = await raw(sharp(join(stage, 'ph-models', 'shrub_04', 'alpha.jpg')), S, 1);
  // the green leaves' boxes on the sheet, stem end down
  const LEAVES = [[128, 80, 108, 260], [535, 75, 105, 320], [230, 615, 115, 335], [380, 705, 118, 260], [558, 692, 105, 225]];
  const full = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) full.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], alpha[i]], i * 4);
  const sheet = sharp(full, { raw: { width: S, height: S, channels: 4 } });
  const cut = await Promise.all(LEAVES.map(([left, top, width, height]) => sheet.clone().extract({ left, top, width, height }).png().toBuffer()));
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const half = 512;
  const quads = [];
  for (let q = 0; q < 4; q++) {
    const layers = [];
    const count = 120;
    for (let i = 0; i < count; i++) {
      // from the back, dark and small, to the front, bright and larger; thinning toward the edge
      const t = i / count;
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 196;
      const h = Math.round(74 + rnd() * 38 + t * 12);
      const deg = (a * 180) / Math.PI + 90 + (rnd() - 0.5) * 80;
      const shade = 0.42 + 0.62 * t + (rnd() - 0.5) * 0.12;
      const img = await sharp(cut[Math.floor(rnd() * cut.length)])
        .resize({ height: h })
        .linear([shade * 0.86, shade * 1.04, shade * 0.72, 1], [0, 0, 0, 0])
        .rotate(deg, { background: '#0000' })
        .png()
        .toBuffer();
      const m = await sharp(img).metadata();
      const x = Math.round(half / 2 + Math.cos(a) * r - m.width / 2);
      const y = Math.round(half / 2 + Math.sin(a) * r - m.height / 2);
      layers.push({ input: img, left: Math.max(2, Math.min(half - m.width - 2, x)), top: Math.max(2, Math.min(half - m.height - 2, y)) });
    }
    quads.push(await sharp({ create: { width: half, height: half, channels: 4, background: '#2c3a1a00' } }).composite(layers).png().toBuffer());
  }
  const four = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#2c3a1a00' } })
    .composite(quads.map((input, i) => ({ input, left: (i % 2) * half, top: (i >> 1) * half })))
    .png()
    .toBuffer();
  const all = await sharp(four).resize(n, n).raw().toBuffer();
  // a green kept under the see-through part, so the leaves' edges don't go dark as they shrink
  for (let i = 0; i < n * n; i++) if (all[i * 4 + 3] < 12) all.set([52, 66, 32], i * 4);
  return sharp(all, { raw: { width: n, height: n, channels: 4 } });
}

export async function buildTextures(stage, dir) {
  mkdirSync(dir, { recursive: true });
  let [high, low] = [0, 0];
  const save = async (img, file, quality) => {
    const to = join(dir, file);
    await img.webp({ quality, alphaQuality: 80, smartSubsample: true, effort: 6 }).toFile(to);
    if (/-l\.webp$/.test(file)) low += kb(to);
    else high += kb(to);
    console.log(`  ${file.padEnd(26)} ${kb(to)} KB`);
  };
  for (const s of SURFACES) {
    const at = (m) => join(stage, 'ph-textures', s.id, `${m}.jpg`);
    await save(await colour(at('color'), at('ao'), 1024, s), `${s.name}-c.webp`, s.q ?? 74);
    await save(await relief(at('normal'), at('rough'), 1024), `${s.name}-n.webp`, s.qn ?? 72);
    await save(await colour(at('color'), at('ao'), 512, s), `${s.name}-l.webp`, 52);
  }
  for (const p of PROPS) {
    if (p.name === 'leaf') {
      await save(await sprays(stage, 512), 'leaf-c.webp', 70);
      await save(await sprays(stage, 256), 'leaf-l.webp', 60);
      continue;
    }
    const at = (m) => (p.texture ? join(stage, 'ph-textures', p.texture, `${m}.jpg`) : join(stage, 'ph-models', p.id, 'textures', `${p.file}_${{ color: 'diff', normal: 'nor_gl', arm: 'arm' }[m]}_1k.jpg`));
    await save(await colour(at('color'), null, 512, p), `${p.name}-c.webp`, 66);
    await save(await (p.texture ? relief(at('normal'), at('rough'), 512) : relief(at('normal'), at('arm'), 512, 1)), `${p.name}-n.webp`, 60);
    await save(await colour(at('color'), null, 256, p), `${p.name}-l.webp`, 56);
  }
  console.log(`  High ${high} KB, Low ${low} KB`);
}
