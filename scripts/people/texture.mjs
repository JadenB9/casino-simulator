// The people's textures.
//
// Each piece (a body, a head) ships three images: its colour, its normals with the roughness in
// blue, and a mask saying which of the Look's colours tints each texel. Where a colour tints, the
// colour image holds only the cloth's (or the skin's) own detail, 0.5 being its average: the shader
// multiplies that by twice the Look's colour, so folds, weave, seams and pores stay as they were
// photographed whatever the colour.

import { createRequire } from 'node:module';
import { EYE, IRIS, eyeAt } from './face.mjs';
import { LIN, blur, lum, nearest, raster, toLinear, toSrgb } from './raster.mjs';

const sharp = createRequire(import.meta.url)('sharp');

export const REGION = { fixed: 0, top: 1, bottom: 2, shoes: 3, skin: 4, hair: 5, white: 6, paint: 7 };
/** What a vertex is made of, as the pieces' meshes carry it (people/pieces.ts reads these). */
// (hair is what is painted on the scalp, locks what stands off it: cards, a bun)
export const KIND = { fixed: 0, top: 1, bottom: 2, shoes: 3, skin: 4, hair: 5, eye: 6, lash: 7, locks: 8 };
/** Mask colours chosen so a filtered edge between any two never reads as a third. */
const CODE = [[0, 0, 0], [255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
/** How rough each region is before the avatar's own gloss map has its say. */
const ROUGH = [0.75, 0.88, 0.88, 0.5, 0.56, 0.58, 0.82, 0.5];
const WHITE = [toLinear(0xe6), toLinear(0xe3), toLinear(0xdb)];

export async function resized(t, size) {
  if (!t) return null;
  const { data } = await sharp(t.data, { raw: { width: t.w, height: t.h, channels: t.ch } }).resize(size, size, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  return { w: size, h: size, ch: t.ch, data };
}

const hex = (h) => [1, 3, 5].map((i) => toLinear(parseInt(h.slice(i, i + 2), 16)));

function median(list) {
  list.sort((a, b) => a - b);
  return list.length ? list[list.length >> 1] : 0;
}

/**
 * Detail over an average: the texel's linear colour over `mean`, `chroma` of the way from its
 * brightness alone to its own hue, pulled toward 1 by `flat`.
 */
function detail(r, g, b, mean, chroma, out) {
  const e = 0.0035;
  const l = (lum(r, g, b) + e) / (lum(...mean) + e);
  out[0] = l + ((r + e) / (mean[0] + e) - l) * chroma;
  out[1] = l + ((g + e) / (mean[1] + e) - l) * chroma;
  out[2] = l + ((b + e) / (mean[2] + e) - l) * chroma;
  return out;
}

/** Normals (the avatar's own, tangent space) and roughness in one image. */
function relief(normal, gloss, region, size, gain) {
  const out = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    const n = i * normal.ch;
    let x = normal.data[n] / 127.5 - 1;
    let y = normal.data[n + 1] / 127.5 - 1;
    x *= gain;
    y *= gain;
    const l = Math.hypot(x, y);
    if (l > 0.95) {
      x *= 0.95 / l;
      y *= 0.95 / l;
    }
    const s = gloss ? lum(gloss.data[i * gloss.ch], gloss.data[i * gloss.ch + 1], gloss.data[i * gloss.ch + 2]) / 255 : 0;
    const rough = typeof region === 'function' ? region(i, s) : ROUGH[region[i]] * (1 - 0.45 * s);
    out[i * 3] = Math.round((x * 0.5 + 0.5) * 255);
    out[i * 3 + 1] = Math.round((y * 0.5 + 0.5) * 255);
    out[i * 3 + 2] = Math.round(Math.min(1, Math.max(0.04, rough)) * 255);
  }
  return out;
}

/** A free square of `n` texels (nothing drawn there), for the staff's brass and silk. */
function freeSquare(covered, size, n) {
  for (let y = size - n; y >= 0; y -= 8) {
    for (let x = 0; x <= size - n; x += 8) {
      let ok = true;
      for (let k = 0; ok && k < n; k += 2) for (let j = 0; j < n; j += 2) if (covered[(y + k) * size + x + j]) { ok = false; break; }
      if (ok) return [x, y];
    }
  }
  throw new Error('no free square in the texture');
}

/** A body's three images, and where on them the staff's silk and brass are. */
export async function bodyTextures(recipe, part, isl, avatar, size, paintOver = null) {
  const color = await resized(avatar.texture('body', 'color'), size);
  const normal = await resized(avatar.texture('body', 'normal'), size);
  const gloss = await resized(avatar.texture('body', 'specular'), size);
  const of = new Uint8Array(isl.boxes.length);
  const paints = [];
  for (const [name, code] of Object.entries(REGION)) for (const k of recipe[name] ?? []) if (name !== 'paint') of[k] = code;
  for (const p of recipe.paint ?? []) {
    paints.push({ color: hex(p.color), keep: p.keep ?? 1 });
    for (const k of p.islands) of[k] = REGION.paint + paints.length - 1;
  }
  const n = size * size;
  const covered = new Uint8Array(n);
  const region = new Uint8Array(n);
  raster(part.uv, part.n, size, (t, i) => {
    covered[i] = 1;
    region[i] = of[isl.of[t]];
  });
  const L = new Float32Array(n);
  const rgb = [0, 1, 2].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    for (let e = 0; e < 3; e++) rgb[e][i] = LIN[color.data[i * color.ch + e]];
    L[i] = lum(rgb[0][i], rgb[1][i], rgb[2][i]);
  }
  const med = (r) => {
    const v = [];
    for (let i = 0; i < n; i += 3) if (covered[i] && region[i] === r) v.push(L[i]);
    return median(v);
  };
  if (recipe.soles) {
    // the rubber of a trainer keeps its own white
    const m = med(REGION.shoes);
    for (let i = 0; i < n; i++) if (region[i] === REGION.shoes && L[i] > Math.max(0.22, m * 2.5)) region[i] = REGION.fixed;
  }
  if (recipe.straps) {
    const m = med(REGION.skin);
    const on = new Set(recipe.straps);
    raster(part.uv, part.n, size, (t, i) => {
      if (on.has(isl.of[t]) && L[i] < m * 0.3) region[i] = REGION.shoes;
    });
  }
  if (paintOver) paintOver({ region, covered, rgb, L, normal, gloss, size });
  const fill = nearest(covered, size);
  for (let i = 0; i < n; i++) if (!covered[i]) region[i] = region[fill[i]];
  // each region's average
  const mean = [];
  for (let r = 0; r < REGION.paint + paints.length; r++) {
    const v = [[], [], []];
    for (let i = 0; i < n; i += 2) if (covered[i] && region[i] === r) for (let e = 0; e < 3; e++) v[e].push(rgb[e][i]);
    const mid = r === REGION.skin;
    mean[r] = v.map((x) => (!x.length ? 1 : mid ? median(x) : x.reduce((a, b) => a + b, 0) / x.length));
  }
  let level = null;
  if (recipe.even) {
    const on = Uint8Array.from(region, (r, i) => (covered[i] && r === REGION.skin ? 1 : 0));
    level = blur(L, on, size, 26);
  }
  const img = Buffer.alloc(n * 3);
  const mask = Buffer.alloc(n * 3);
  const d = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const r = region[i];
    let c = [rgb[0][i], rgb[1][i], rgb[2][i]];
    if (r === REGION.fixed) {
      for (let e = 0; e < 3; e++) img[i * 3 + e] = toSrgb(c[e]);
    } else {
      if (level && r === REGION.skin) {
        const k = (lum(...mean[r]) / Math.max(1e-3, level[i])) ** recipe.even;
        c = c.map((x) => x * k);
      }
      detail(...c, mean[r], r === REGION.skin ? 0.85 : r === REGION.white || r >= REGION.paint ? 0 : 0.3, d);
      // (white cotton passes light on into its own folds: the drawn creases are too dark for it)
      if (r === REGION.white) for (let e = 0; e < 3; e++) img[i * 3 + e] = toSrgb(Math.min(0.92, WHITE[e] * Math.min(1.12, d[e] ** 0.5)));
      else if (r >= REGION.paint) for (let e = 0; e < 3; e++) img[i * 3 + e] = toSrgb(paints[r - REGION.paint].color[e] * (1 + (d[e] - 1) * paints[r - REGION.paint].keep));
      else for (let e = 0; e < 3; e++) img[i * 3 + e] = toSrgb(d[e] * 0.5);
    }
    const code = r <= REGION.skin ? CODE[r] : CODE[0];
    for (let e = 0; e < 3; e++) mask[i * 3 + e] = code[e];
  }
  const rough = Uint8Array.from(region, (r) => Math.min(r, REGION.paint));
  const nor = relief(normal, gloss, (i, s) => (recipe.rough?.[['fixed', 'top', 'bottom', 'shoes', 'skin'][rough[i]]] ?? ROUGH[rough[i]]) * (1 - 0.45 * s), size, 1);
  // black silk and brushed brass for the staff's bow tie and badge
  const patch = 24;
  const [px, py] = freeSquare(covered, size, patch * 2);
  const swatch = (x0, col, ro) => {
    for (let y = py; y < py + patch * 2; y++) {
      for (let x = x0; x < x0 + patch; x++) {
        const i = y * size + x;
        const grain = 1 + 0.12 * Math.sin(y * 2.1) * Math.sin(x * 0.7);
        for (let e = 0; e < 3; e++) {
          img[i * 3 + e] = toSrgb(col[e] * grain);
          mask[i * 3 + e] = 0;
        }
        nor[i * 3] = nor[i * 3 + 1] = 128;
        nor[i * 3 + 2] = Math.round(ro * 255);
        covered[i] = 1;
      }
    }
  };
  swatch(px, hex('#17171b'), 0.38);
  swatch(px + patch, hex('#c79a45'), 0.3);
  const uvAt = (x) => [(x + patch / 2) / size, (py + patch) / size];
  const kindAt = (u, v) => {
    const r = region[Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size))];
    return r <= REGION.skin ? r : KIND.fixed;
  };
  return { size, color: img, normal: nor, mask, kindAt, silk: uvAt(px), brass: uvAt(px + patch) };
}

// --- heads -----------------------------------------------------------------------------------------

const CELL = 8;
/** How far inside an outline a point is (outside: negative), on the map. */
function within(line, x, y) {
  let inside = false;
  let d = 1;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, ay] = line[j];
    const [bx, by] = line[i];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
    const l = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = l ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l)) : 0;
    d = Math.min(d, Math.hypot(x - ax - k * (bx - ax), y - ay - k * (by - ay)));
  }
  return inside ? d : -d;
}
/** How much redder cheeks, nose and ears are than the rest of a face. */
const BLUSH = 0.09;
/** An eye's share of the sheet, over its share of the avatar's: it is what one looks at. */
const EYE_SCALE = 1.7;
/** And a lash's over its share of the cards': each hair of it is there or not, texel by texel. */
const LASH_SCALE = 1.35;

/** A line given by points [x, y] in x order, at x. */
function lineAt(points, x) {
  for (let k = 1; k < points.length; k++) {
    const [x0, y0] = points[k - 1];
    const [x1, y1] = points[k];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/** Where each chart goes on a head's sheet: masks of 8-texel cells, each dropped in the first gap it fits. */
function pack(charts, size) {
  const N = size / CELL;
  const used = new Uint8Array(N * N);
  for (const c of charts) {
    let done = false;
    for (let y = 0; !done && y + c.h <= N; y++) {
      for (let x = 0; !done && x + c.w <= N; x++) {
        let ok = true;
        for (let k = 0; ok && k < c.cells.length; k += 2) if (used[(y + c.cells[k + 1]) * N + x + c.cells[k]]) ok = false;
        if (!ok) continue;
        for (let k = 0; k < c.cells.length; k += 2) used[(y + c.cells[k + 1]) * N + x + c.cells[k]] = 1;
        c.at = [x * CELL, y * CELL];
        done = true;
      }
    }
    if (!done) return false;
  }
  return true;
}

/** A chart's cells at `scale`: every cell its triangles touch, and one more round it. */
function chartOf(p, tris, scale, size) {
  const px = size * scale;
  const cells = new Set();
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  const uv = [];
  for (const t of tris) for (let c = 0; c < 3; c++) uv.push(p.uv[(t * 3 + c) * 2], p.uv[(t * 3 + c) * 2 + 1]);
  const span = Math.ceil(px);
  const hit = new Uint8Array(span * span);
  raster(uv, tris.length * 3, span, (_, i) => (hit[i] = 1));
  const touch = (x, y) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0) return;
    cells.add(cy * 4096 + cx);
    x0 = Math.min(x0, cx);
    x1 = Math.max(x1, cx);
    y0 = Math.min(y0, cy);
    y1 = Math.max(y1, cy);
  };
  const pad = 4;
  for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) if (hit[y * span + x]) for (const dy of [-pad, pad]) for (const dx of [-pad, pad]) touch(Math.min(span - 1, Math.max(0, x + dx)), Math.min(span - 1, Math.max(0, y + dy)));
  const list = [];
  for (const c of cells) list.push((c % 4096) - x0, Math.floor(c / 4096) - y0);
  return { tris, scale, span, x0: x0 * CELL, y0: y0 * CELL, w: x1 - x0 + 1, h: y1 - y0 + 1, cells: list };
}

/** Islands drawn over the same texels (both eyes, doubled cards) go together. */
function grouped(p, isl) {
  const size = 256;
  const at = new Int32Array(size * size).fill(-1);
  const up = isl.boxes.map((_, i) => i);
  const find = (i) => (up[i] === i ? i : (up[i] = find(up[i])));
  raster(p.uv, p.n, size, (t, i) => {
    const k = isl.of[t];
    if (at[i] >= 0 && find(at[i]) !== find(k)) up[find(k)] = find(at[i]);
    at[i] = k;
  });
  const out = new Map();
  for (let t = 0; t < p.n / 3; t++) {
    const g = find(isl.of[t]);
    if (!out.has(g)) out.set(g, []);
    out.get(g).push(t);
  }
  return [...out.values()];
}

/**
 * A head's three images: its face, eyes and hair repacked with its hair cards onto one sheet, the
 * colour's alpha being the cards' cut-out. `head` and `cards` are parts (cards may be null); their
 * uvs are moved to the new sheet. Mask: red skin, green hair, blue an eye (all of it its iris, half its white).
 */
export async function headTextures(recipe, head, headIsl, cards, cardIsl, avatar, size) {
  const src = { color: avatar.texture('head', 'color'), normal: avatar.texture('head', 'normal'), gloss: avatar.texture('head', 'specular'), cards: cards ? avatar.texture('opacity', 'color') : null };
  const groups = grouped(head, headIsl);
  const centre = (p, tris) => {
    let x = 0;
    let y = 0;
    for (const t of tris) for (let c = 0; c < 3; c++) {
      x += p.uv[(t * 3 + c) * 2];
      y += p.uv[(t * 3 + c) * 2 + 1];
    }
    return [x / tris.length / 3, y / tris.length / 3];
  };
  const kinds = groups.map((tris) => {
    if (tris.length > 1500) return 'face';
    const [x, y] = centre(head, tris);
    if (Math.abs(x - EYE.x) < 0.02 && Math.abs(y - EYE.y) < 0.02) return 'eye';
    return 'extra';
  });
  const cardGroups = cards ? grouped(cards, cardIsl) : [];
  // lashes (all of them at an eye) and earrings (small, under an ear) keep their own colours
  const own = cardGroups.map((tris) => {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (const t of tris) {
      for (let c = 0; c < 3; c++) {
        for (let e = 0; e < 3; e++) {
          const x = e ? cards.pos[(t * 3 + c) * 3 + e] : Math.abs(cards.pos[(t * 3 + c) * 3]);
          lo[e] = Math.min(lo[e], x);
          hi[e] = Math.max(hi[e], x);
        }
      }
    }
    const [ex, ey, ez] = recipe.eye;
    if (lo[0] > ex - 0.028 && hi[0] < ex + 0.034 && lo[1] > ey - 0.022 && hi[1] < ey + 0.022 && lo[2] > ez - 0.02) return 'lash';
    return lo[0] > 0.05 && hi[1] < ey - 0.03 && hi[0] - lo[0] < 0.035 && hi[1] - lo[1] < (recipe.hoops ?? 0.06) && hi[2] - lo[2] < (recipe.hoops ?? 0.045) && lo[1] > ey - 0.12 - (recipe.hoops ?? 0);
  });
  let charts = null;
  for (const [face, extra, card] of [[1, 0.8, 0.62], [1, 0.7, 0.55], [0.98, 0.62, 0.5], [0.96, 0.55, 0.45], [0.94, 0.5, 0.4], [0.92, 0.45, 0.36], [0.9, 0.4, 0.32], [0.86, 0.4, 0.3]]) {
    const all = [
      ...groups.map((tris, i) => ({ part: head, kind: kinds[i], ...chartOf(head, tris, kinds[i] === 'face' ? face : kinds[i] === 'eye' ? EYE_SCALE : extra, size) })),
      ...cardGroups.map((tris, i) => ({ part: cards, kind: own[i] ? 'own' : 'card', ...chartOf(cards, tris, own[i] === 'lash' ? LASH_SCALE : card, size) })),
    ].sort((a, b) => b.cells.length - a.cells.length);
    if (pack(all, size)) {
      charts = all;
      break;
    }
  }
  if (!charts) throw new Error(`${avatar.name}: the head doesn't fit its sheet`);
  const n = size * size;
  const col = Buffer.alloc(n * 4);
  const nor = Buffer.alloc(n * 3);
  const glo = new Float32Array(n);
  const kindAt = new Uint8Array(n); // 0 none, 1 face, 2 eye, 3 hair pieces, 4 cards, 5 lashes and earrings
  const home = new Float32Array(n * 2); // a face texel's place on the avatar's own map
  const cache = new Map();
  const get = async (key, t, s) => {
    if (!t) return null;
    const k = `${key}${s}`;
    if (!cache.has(k)) cache.set(k, await resized(t, s));
    return cache.get(k);
  };
  for (const c of charts) {
    const s = c.span;
    const card = c.kind === 'card' || c.kind === 'own';
    const C = await get(card ? 'k' : 'c', card ? src.cards : src.color, s);
    const N = card ? null : await get('n', src.normal, s);
    const G = card ? null : await get('g', src.gloss, s);
    const code = { face: 1, eye: 2, extra: 3, card: 4, own: 5 }[c.kind];
    for (let k = 0; k < c.cells.length; k += 2) {
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const sx = Math.min(s - 1, c.x0 + c.cells[k] * CELL + x);
          const sy = Math.min(s - 1, c.y0 + c.cells[k + 1] * CELL + y);
          const i = (c.at[1] + c.cells[k + 1] * CELL + y) * size + c.at[0] + c.cells[k] * CELL + x;
          const j = sy * s + sx;
          for (let e = 0; e < 3; e++) col[i * 4 + e] = C.data[j * C.ch + e];
          // (fine strands thin out as the sheet shrinks: fatten them a little)
          col[i * 4 + 3] = card ? Math.min(255, C.data[j * C.ch + 3] * 1.45) : 255;
          // (an eye is round and wet: the relief drawn on the scans' would break its glint)
          for (let e = 0; e < 3; e++) nor[i * 3 + e] = N && code !== 2 ? N.data[j * N.ch + e] : e === 2 ? 255 : 128;
          glo[i] = G ? lum(G.data[j * G.ch], G.data[j * G.ch + 1], G.data[j * G.ch + 2]) / 255 : 0.2;
          kindAt[i] = code;
          home[i * 2] = sx / s;
          home[i * 2 + 1] = sy / s;
        }
      }
    }
    // move the triangles' uvs with their chart
    for (const t of c.tris) {
      for (let q = 0; q < 3; q++) {
        const u = (t * 3 + q) * 2;
        c.part.uv[u] = (c.part.uv[u] * s - c.x0 + c.at[0]) / size;
        c.part.uv[u + 1] = (c.part.uv[u + 1] * s - c.y0 + c.at[1]) / size;
      }
    }
  }
  // the cards' colour under their clear parts: the nearest strand's, so an edge doesn't darken
  const solid = Uint8Array.from(kindAt, (k, i) => (k === 0 ? 0 : k >= 4 ? (col[i * 4 + 3] > 150 ? 1 : 0) : 1));
  const fill = nearest(solid, size);
  for (let i = 0; i < n; i++) {
    if (solid[i]) continue;
    for (let e = 0; e < 3; e++) col[i * 4 + e] = col[fill[i] * 4 + e];
    if (!kindAt[i]) {
      kindAt[i] = kindAt[fill[i]];
      col[i * 4 + 3] = kindAt[i] >= 4 ? 0 : 255;
      for (let e = 0; e < 3; e++) nor[i * 3 + e] = nor[fill[i] * 3 + e];
      glo[i] = glo[fill[i]];
      home[i * 2] = home[fill[i] * 2];
      home[i * 2 + 1] = home[fill[i] * 2 + 1];
    }
  }
  // hair or skin: how far each texel is from the cheeks' colour toward the crown's
  const pick = (boxes) => {
    const v = [[], [], []];
    for (let i = 0; i < n; i++) {
      if (kindAt[i] !== 1) continue;
      const x = home[i * 2];
      const y = home[i * 2 + 1];
      if (boxes.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)) for (let e = 0; e < 3; e++) v[e].push(col[i * 4 + e]);
    }
    return v.map(median);
  };
  const skin = pick([[0.37, 0.35, 0.44, 0.42], [0.56, 0.35, 0.63, 0.42]]);
  const crown = pick([[0.12, 0.05, 0.34, 0.16], [0.66, 0.05, 0.88, 0.16]]);
  const axis = crown.map((x, e) => x - skin[e]);
  const len2 = axis.reduce((a, x) => a + x * x, 0);
  const raw = new Float32Array(n);
  const face = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (kindAt[i] !== 1) continue;
    face[i] = 1;
    raw[i] = recipe.bald ? 0 : axis.reduce((a, x, e) => a + x * (col[i * 4 + e] - skin[e]), 0) / len2;
  }
  const soft = blur(raw, face, size, 2);
  const step = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const hair = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = kindAt[i];
    if (k === 3 || k === 4) hair[i] = 1;
    if (k !== 1) continue;
    const x = home[i * 2];
    const y = home[i * 2 + 1];
    const side = Math.abs(x - 0.5);
    let h = recipe.hairline ? step(-0.014, 0.014, lineAt(recipe.hairline, side) - y + (raw[i] - 0.5) * 0.004) : step(0.3, 0.8, soft[i] * 0.6 + raw[i] * 0.4);
    // the features (brows, eyes, lips, beard) stay part of the skin's detail, and so does the neck
    const feature = Math.max(step(0.205, 0.235, y) * (1 - step(0.125, 0.155, side)), step(0.25, 0.3, y) * (1 - step(0.14, 0.17, side)), step(0.36, 0.44, y) * (1 - step(0.24, 0.28, side)), step(0.5, 0.56, y));
    // the ear's own shadows
    let ear = (1 - step(0.8, 1.05, Math.hypot((side - 0.255) / 0.05, (y - 0.345) / 0.08)));
    // (under a fringe and hanging hair none of that shows: what is dark there is hair)
    const shown = recipe.open ? step(-0.008, 0.008, within(recipe.open, x, y)) : 1;
    ear *= shown;
    h *= 1 - feature * shown;
    // (a strand in the light is as fair as a forehead: above here it is hair all the same)
    if (recipe.crown) h = Math.max(h, 1 - step(recipe.crown - 0.012, recipe.crown + 0.012, y));
    // (the hair over an ear is darker than any shadow in it)
    h = h * (1 - ear) + ear * (recipe.hairline ? 0 : step(0.82, 0.95, soft[i]) * (1 - step(0.31, 0.35, y)));
    hair[i] = h;
  }
  // where it is hair all round: at the hairline a strand's shine is only skin showing between
  const deep = blur(hair, Uint8Array.from(kindAt, (k) => (k === 1 ? 1 : 0)), size, 9);
  if (recipe.necklace) {
    // a painted necklace: the neck's own skin over it (the game's chains are worn there)
    const chans = [0, 1, 2].map((e) => Float32Array.from({ length: n }, (_, i) => col[i * 4 + e]));
    const near = chans.map((ch) => blur(ch, face, size, 14));
    const odd = new Float32Array(n);
    for (let i = 0; i < n; i++) if (face[i] && home[i * 2 + 1] > 0.52 && hair[i] < 0.1 && chans.some((ch, e) => Math.abs(ch[i] - near[e][i]) > 5)) odd[i] = 1;
    const wide = blur(odd, face, size, 3);
    const clean = Uint8Array.from(face, (x, i) => (x && wide[i] < 0.04 ? 1 : 0));
    const next = nearest(clean, size);
    chans.forEach((ch, e) => {
      const over = blur(Float32Array.from(next, (k, i) => (clean[i] ? ch[i] : ch[k])), face, size, 8);
      for (let i = 0; i < n; i++) if (face[i] && !clean[i] && home[i * 2 + 1] > 0.52) col[i * 4 + e] = over[i];
    });
  }
  // averages: the skin's from the face, the hair's from wherever it is hair alone
  const avg = (on) => {
    const v = [[], [], []];
    for (let i = 0; i < n; i += 2) if (on(i)) for (let e = 0; e < 3; e++) v[e].push(LIN[col[i * 4 + e]]);
    return v;
  };
  // (the cheeks are a face's rosiest place: measured by them alone, the rest of it came out grey)
  const plainSkin = pick([[0.43, 0.3, 0.47, 0.335], [0.53, 0.3, 0.57, 0.335], [0.46, 0.43, 0.54, 0.455], [0.48, 0.25, 0.52, 0.3]]);
  const skinMean = skin.map((x, e) => LIN[Math.round(x)] * 0.35 + LIN[Math.round(plainSkin[e])] * 0.65);
  const rosy = (x, y) => {
    const side = Math.abs(x - 0.5);
    return Math.max(Math.exp(-(((side - 0.1) / 0.045) ** 2) - ((y - 0.335) / 0.035) ** 2), 0.7 * Math.exp(-((side / 0.022) ** 2) - ((y - 0.338) / 0.02) ** 2), 0.8 * Math.exp(-(((side - 0.255) / 0.035) ** 2) - ((y - 0.345) / 0.06) ** 2));
  };
  const hv = avg((i) => solid[i] && hair[i] > 0.95);
  const hairMean = hv.map((x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0.03));
  const img = Buffer.alloc(n * 4);
  const mask = Buffer.alloc(n * 3);
  const a = [0, 0, 0];
  const b = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const r = LIN[col[i * 4]];
    const g = LIN[col[i * 4 + 1]];
    const l = LIN[col[i * 4 + 2]];
    img[i * 4 + 3] = col[i * 4 + 3];
    if (kindAt[i] === 2) {
      const iris = eyeAt(home[i * 2], home[i * 2 + 1], IRIS[recipe.eyes ?? 'brown'], a);
      for (let e = 0; e < 3; e++) img[i * 4 + e] = toSrgb(a[e]);
      mask[i * 3 + 2] = Math.round(128 + 127 * iris);
      continue;
    }
    if (kindAt[i] === 5) {
      [r, g, l].forEach((x, e) => (img[i * 4 + e] = toSrgb(x)));
      continue;
    }
    const h = hair[i];
    detail(r, g, l, skinMean, 0.85, a);
    if (kindAt[i] === 1) {
      const blood = BLUSH * rosy(home[i * 2], home[i * 2 + 1]);
      a[1] *= 1 - blood;
      a[2] *= 1 - blood * 0.9;
    }
    detail(r, g, l, hairMean, 0.3, b);
    const inner = kindAt[i] === 1 ? step(0.72, 0.95, deep[i]) : 1;
    // (hair thins out into the shade of its own roots)
    const root = 1 - 1.5 * h * (1 - h);
    for (let e = 0; e < 3; e++) {
      const strand = Math.min(2, b[e]);
      a[e] = a[e] * (1 - step(0.1, 0.5, h)) + step(0.1, 0.5, h);
      img[i * 4 + e] = toSrgb((a[e] * (1 - h) + (strand * inner + Math.min(0.85, strand) * (1 - inner)) * h) * root * 0.5);
    }
    mask[i * 3] = Math.round((1 - h) * 255);
    mask[i * 3 + 1] = Math.round(h * 255);
  }
  const relieved = relief({ ch: 3, data: nor }, null, (i) => {
    if (kindAt[i] === 2) return 0.16;
    const s = glo[i];
    return (ROUGH[REGION.skin] * (1 - 0.4 * s)) * (1 - hair[i]) + 0.55 * hair[i];
  }, size, 1);
  const kindOf = (u, v) => {
    const i = Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size));
    return kindAt[i] === 2 ? KIND.eye : kindAt[i] === 5 ? KIND.lash : kindAt[i] >= 3 ? KIND.locks : hair[i] > 0.5 ? KIND.hair : KIND.skin;
  };
  const lash = new Uint8Array(cards ? cards.n / 3 : 0);
  cardGroups.forEach((tris, i) => own[i] && tris.forEach((t) => (lash[t] = 1)));
  // the darkest place on the sheet: the middle of a pupil
  let dark = null;
  for (let i = 0; i < n && !dark; i++) if (kindAt[i] === 2 && Math.hypot(home[i * 2] - EYE.x, home[i * 2 + 1] - EYE.y) < EYE.r * 0.06) dark = [((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size];
  const ball = new Uint8Array(head.n / 3);
  groups.forEach((tris, i) => kinds[i] === 'eye' && tris.forEach((t) => (ball[t] = 1)));
  return { size, color: img, normal: relieved, mask, kindAt: kindOf, lash, ball, dark };
}

/** The images as WebP, the mask at half size without loss (its colours are codes); `relief`: the normals' size (0 for none). */
export async function encode(t, { size = t.size, color = 80, normal = 76, relief: keep = size } = {}) {
  const ch = t.color.length / (t.size * t.size);
  const raw = (data, channels) => sharp(data, { raw: { width: t.size, height: t.size, channels } });
  const out = {
    color: await raw(t.color, ch).resize(size, size).webp({ quality: color, alphaQuality: 80, smartSubsample: true, effort: 6 }).toBuffer(),
    mask: await raw(t.mask, 3).resize(size / 2, size / 2, { kernel: 'cubic' }).webp({ lossless: true, nearLossless: true, quality: 60, effort: 6 }).toBuffer(),
  };
  if (keep) out.normal = await raw(t.normal, 3).resize(keep, keep).webp({ quality: normal, smartSubsample: true, effort: 6 }).toBuffer();
  return out;
}
