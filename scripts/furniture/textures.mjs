// The furniture's textures from the staging folder, as WebP: a colour, a normal and a roughness map
// for each surface that repeats. The colours are taken off the leather, the velvet and the linen
// (their light and dark kept, their mean brought to one grey), so one hide is dyed red at the
// tables, black in the poker room and brown at the bar by its material's colour.

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const kb = (f) => `${Math.round(statSync(f).size / 1024)} KB`;

/** A surface's light and dark without its colour, its mean moved to `grey` (sRGB 0-255). */
async function undyed(src, size, grey, contrast = 1) {
  const { data, info } = await sharp(src).resize(size, size).greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  for (const v of data) sum += v;
  const m = sum / data.length;
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(grey + (data[i] - m) * contrast * (grey / m))));
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 1 } });
}

export async function buildTextures(stage, dir) {
  mkdirSync(dir, { recursive: true });
  const src = (id, map) => join(stage, 'ph-textures', id, `${map}.jpg`);
  const save = async (img, file, quality = 82) => {
    const to = join(dir, file);
    await img.webp({ quality, smartSubsample: true, effort: 6 }).toFile(to);
    console.log(`  ${file.padEnd(28)} ${kb(to)}`);
  };
  const plain = (id, map, size) => sharp(src(id, map)).resize(size, size);
  await Promise.all([
    undyed(src('leather_red_02', 'coll2'), 512, 214, 1.1).then((i) => save(i, 'leather-c.webp', 74)),
    save(plain('leather_red_02', 'nor', 1024), 'leather-n.webp', 80),
    save(plain('leather_red_02', 'rough', 512).greyscale(), 'leather-r.webp', 70),
    undyed(src('velour_velvet', 'diff'), 512, 208, 1.3).then((i) => save(i, 'velvet-c.webp', 70)),
    save(plain('velour_velvet', 'nor', 512), 'velvet-n.webp', 82),
    save(plain('dark_wood', 'diff', 1024), 'wood-c.webp', 78),
    save(plain('dark_wood', 'nor', 512), 'wood-n.webp', 80),
    save(plain('dark_wood', 'rough', 512).greyscale(), 'wood-r.webp', 70),
  ]);
}
