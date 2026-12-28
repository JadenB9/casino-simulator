// The furniture's textures from the staging folder, as WebP: a colour, a normal and a roughness map
// for each surface that repeats. The colours are taken off the leather, the velvet and the linen
// (their light and dark kept, their mean brought to one grey), so one hide is dyed red at the
// tables, black in the poker room and brown at the bar by its material's colour.

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { labelSheet } from './bar.mjs';
import { flameSheet } from './yard.mjs';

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

/**
 * The sofa's black hide dyed: what has no colour of its own (the leather) goes to the dye by its
 * light and dark, what has (the carved wood) stays, a little deeper.
 */
async function dyed(src, size, dye, gain) {
  const { data, info } = await sharp(src).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const max = Math.max(r, g, b);
    const sat = max ? (max - Math.min(r, g, b)) / max : 0;
    const wood = Math.max(0, Math.min(1, (sat - 0.35) / 0.2)) * Math.max(0, Math.min(1, (max - 22) / 25));
    const light = ((r + g + b) / 3 + 10) * gain;
    for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.round((light * dye[k] * (1 - wood) + [r, g, b][k] * 0.8 * wood)));
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
}

/** The steel drum's red gone over in a faded sea green, its warning signs painted out. */
async function drum(src, size) {
  const signs = [
    { from: [178, 262], to: [178, 62] },
    { from: [178, 368], to: [178, 532] },
  ];
  const flat = sharp(src).resize(1024, 1024).removeAlpha();
  const patches = await Promise.all(signs.map(async ({ from, to }) => ({ input: await flat.clone().extract({ left: from[0], top: from[1], width: 156, height: 148 }).toBuffer(), left: to[0], top: to[1] })));
  const { data, info } = await sharp(await flat.composite(patches).png().toBuffer()).resize(size, size).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const red = Math.max(0, Math.min(1, ((r - Math.max(g, b)) / (r + 1) - 0.45) / 0.25));
    const paint = [r * 0.36, r * 0.44, r * 0.4];
    for (let k = 0; k < 3; k++) data[i + k] = Math.round([r, g, b][k] * (1 - red) + paint[k] * red);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
}

/** A linen shade with the bulb behind it: the weave, brightest round the bulb, a hem at either edge. */
async function shade(src) {
  const [w, h] = [512, 128];
  const { data } = await sharp(src).resize(256, 256).greyscale().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = 1 - y / h;
    const weave = 0.72 + (0.42 * data[((y * 2) % 256) * 256 + ((x * 2) % 256)]) / 200;
    const lit = (0.42 + 0.58 * Math.exp(-(((v - 0.42) / 0.4) ** 2))) * weave * (v < 0.03 || v > 0.97 ? 0.55 : 1);
    [255, 206, 138].forEach((c, k) => (out[(y * w + x) * 3 + k] = Math.max(0, Math.min(255, Math.round(c * lit ** (k === 0 ? 0.8 : k === 1 ? 1 : 1.25))))));
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

export async function buildTextures(stage, dir) {
  mkdirSync(dir, { recursive: true });
  const src = (id, map) => join(stage, 'ph-textures', id, `${map}.jpg`);
  const save = async (img, file, quality = 82) => {
    const to = join(dir, file);
    await img.webp({ quality, smartSubsample: true, effort: 6 }).toFile(to);
    console.log(`  ${file.padEnd(28)} ${kb(to)}`);
  };
  const model = (id, file, size) => sharp(join(stage, 'ph-models', id, 'textures', `${file}_1k.jpg`)).resize(size, size);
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
    save(plain('palm_bark', 'diff', 256).modulate({ saturation: 0.5, brightness: 1.5 }), 'bark-c.webp', 72),
    save(plain('palm_bark', 'nor', 256), 'bark-n.webp', 80),
    save(plain('rough_wood', 'diff', 512), 'timber-c.webp', 76),
    save(plain('rough_wood', 'nor', 512), 'timber-n.webp', 78),
    save(plain('rusty_metal_04', 'diff', 512), 'rust-c.webp', 76),
    save(plain('rusty_metal_04', 'nor', 512), 'rust-n.webp', 78),
    save(plain('dirt', 'diff', 512).linear(1.5, -62).modulate({ saturation: 0.75 }), 'soil-c.webp', 74),
    save(plain('dirt', 'nor', 512), 'soil-n.webp', 74),
    shade(src('rough_linen', 'diff')).then((i) => save(i, 'shade-c.webp', 82)),
    save(labelSheet(), 'label-c.webp', 84),
    flameSheet(sharp).then((i) => save(i, 'flame-c.webp', 80)),
    // the found models': one picture each, laid once over the piece
    dyed(join(stage, 'ph-models/sofa_02/textures/sofa_02_diff_1k.jpg'), 1024, [1, 0.52, 0.3], 2.6).then((i) => save(i, 'sofa-c.webp', 80)),
    save(model('sofa_02', 'sofa_02_nor_gl', 1024), 'sofa-n.webp', 80),
    save(model('sofa_02', 'sofa_02_arm', 512).extractChannel(1), 'sofa-r.webp', 72),
    drum(join(stage, 'ph-models/Barrel_01/textures/Barrel_01_explosive_diff_1k.jpg'), 512).then((i) => save(i, 'barrel-c.webp', 80)),
    save(model('Barrel_01', 'Barrel_01_explosive_nor_gl', 512), 'barrel-n.webp', 78),
    save(model('old_tyre', 'old_tyre_diff', 512).modulate({ brightness: 1.3 }), 'tyre-c.webp', 74),
    save(model('old_tyre', 'old_tyre_nor_gl', 512), 'tyre-n.webp', 76),
    save(model('bench_vice_01', 'bench_vice_01_diff', 256), 'vice-c.webp', 78),
    save(model('antique_ceramic_vase_01', 'antique_ceramic_vase_01_diff', 512), 'vase-c.webp', 82),
    save(model('Chandelier_02', 'Chandelier_02_diff', 512), 'chandelier-c.webp', 80),
    save(model('Chandelier_02', 'Chandelier_02_nor_gl', 512), 'chandelier-n.webp', 78),
    save(model('Chandelier_02', 'Chandelier_02_arm', 512).extractChannel(1), 'chandelier-r.webp', 70),
    save(model('potted_plant_02', 'potted_plant_02_leaves_diff', 512), 'leaf-a-c.webp', 80),
    save(model('potted_plant_02', 'potted_plant_02_leaves_nor_gl', 512), 'leaf-a-n.webp', 78),
    save(model('anthurium_botany_01', 'anthurium_botany_01_diff', 512), 'leaf-b-c.webp', 80),
    save(model('anthurium_botany_01', 'anthurium_botany_01_nor_gl', 512), 'leaf-b-n.webp', 78),
  ]);
}
