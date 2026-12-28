// Poly Haven's scanned and modelled pieces (CC0) brought into the home pack: thinned to what a room
// needs, and their pictures' colours taken into the corners themselves, so a dozen small things
// (a lemon, a copper pot, a marble bust) bring shapes to the download but no pictures.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { found } from '../found.mjs';

const pictures = new Map();

/** A model's picture as linear colours to look up. */
function picture(stage, id, file) {
  const path = join(stage, 'ph-models', id, 'textures', `${file}_1k.jpg`);
  if (!pictures.has(path)) {
    pictures.set(path, (async () => {
      if (!existsSync(path)) throw new Error(`no ${path}`);
      const { data, info } = await sharp(path).resize(512, 512).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
      return (u, v) => {
        const x = Math.min(info.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * info.width)));
        const y = Math.min(info.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * info.height)));
        // the mean of a few texels round it: one stray speck isn't the colour of a whole face
        let [r, g, b, n] = [0, 0, 0, 0];
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
          const o = (Math.min(info.height - 1, Math.max(0, y + j)) * info.width + Math.min(info.width - 1, Math.max(0, x + i))) * 3;
          r += lin[data[o]];
          g += lin[data[o + 1]];
          b += lin[data[o + 2]];
          n++;
        }
        return [r / n, g / n, b / n];
      };
    })());
  }
  return pictures.get(path);
}

/**
 * A model's nodes matching `which`, at `k` times its size, standing on the origin (its middle over
 * it) unless `raw`, thinned to `tris`. With `pic` its colours come from that picture, `gain` times.
 */
export async function scanned(stage, id, { which = /./, mat = /./, tris = Infinity, k = 1, raw = false, pic = `${id}_diff`, gain = 1, seams = 0.15 } = {}) {
  const s = await found(stage, id, { which, mat, tris, seams });
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.p.length; i++) {
    min[i % 3] = Math.min(min[i % 3], s.p[i]);
    max[i % 3] = Math.max(max[i % 3], s.p[i]);
  }
  const off = raw ? [0, 0, 0] : [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  for (let i = 0; i < s.p.length; i++) s.p[i] = (s.p[i] - off[i % 3]) * k;
  if (pic) {
    const at = await picture(stage, id, pic);
    s.c = [];
    for (let i = 0; i < s.count; i++) s.c.push(...at(s.t[i * 2], s.t[i * 2 + 1]).map((v) => Math.min(1, v * gain)));
  }
  s.size = max.map((v, i) => (v - min[i]) * k);
  return s;
}
