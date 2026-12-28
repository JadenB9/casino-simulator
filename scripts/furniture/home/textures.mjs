// The apartments' textures (client/public/assets/textures/home/) from the staging folder: the woods,
// the cloth and the stones, the two museum pictures, and what's painted here (two rugs, the skyline
// print, the abstract). High's at full size, Low's colours at half in `low/`.

import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { rng } from '../kit.mjs';
import { fbm, noise } from './kit.mjs';
import { printSheet } from './prints.mjs';

const mixRgb = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A picture painted a pixel at a time: f(x, y) gives [r, g, b] in 0-255. */
function painted(w, h, f) {
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f(x, y).forEach((v, k) => (out[(y * w + x) * 3 + k] = Math.max(0, Math.min(255, Math.round(v)))));
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

/** A cloth's light and dark alone, its mean at `grey`. */
async function undyed(src, size, grey, contrast) {
  const { data, info } = await sharp(src).resize(size, size).greyscale().raw().toBuffer({ resolveWithObject: true });
  const m = data.reduce((a, b) => a + b, 0) / data.length;
  return sharp(Buffer.from(data.map((v) => Math.max(0, Math.min(255, grey + (v - m) * contrast * (grey / m))))), { raw: { width: info.width, height: info.height, channels: 1 } });
}

/** A wood's figure at a set brightness: its mean moved to `to`, its contrast kept. */
async function wood(src, size, to, contrast = 1) {
  const { data, info } = await sharp(src).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = [0, 0, 0];
  for (let i = 0; i < data.length; i++) m[i % 3] += data[i] / (data.length / 3);
  const t = hex(to);
  for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, t[i % 3] + (data[i] - m[i % 3]) * contrast));
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
}

/**
 * The museum's carpet, photographed hanging on a pale wall and never quite square: its own edges
 * found row by row and column by column, and what's between them drawn out to a rectangle. Turned to
 * lie lengthwise.
 */
async function carpet(src, w, h) {
  const { data, info } = await sharp(src).resize({ width: 1500 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [W, H] = [info.width, info.height];
  const px = (x, y) => (Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 3;
  const wall = (x, y) => {
    const o = px(x, y);
    return data[o] + data[o + 1] + data[o + 2] > 560 && Math.max(data[o], data[o + 1], data[o + 2]) - Math.min(data[o], data[o + 1], data[o + 2]) < 34;
  };
  const edge = (n, from, dir, at) => {
    const found = [];
    for (let i = 0; i < n; i++) {
      let k = from;
      // the first of a run of eight that's cloth
      for (let run = 0; run < 8 && k >= 0 && k < 1e4; k += dir) run = wall(...at(i, k)) ? 0 : run + 1;
      found.push(k - dir * 8 + dir * 7);
    }
    // steadied: the middle of its neighbours, so a loose thread isn't an edge
    return found.map((_, i) => {
      const s = found.slice(Math.max(0, i - 24), i + 25).sort((a, b) => a - b);
      return s[s.length >> 1];
    });
  };
  const left = edge(H, 0, 1, (i, k) => [k, i]);
  const right = edge(H, W - 1, -1, (i, k) => [k, i]);
  const top = edge(W, 0, 1, (i, k) => [i, k]);
  const bottom = edge(W, H - 1, -1, (i, k) => [i, k]);
  const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const [t0, b0, l0, r0] = [mid(top), mid(bottom), mid(left), mid(right)];
  // (u, v) over the carpet: v picks the row between the column's own top and bottom
  return painted(w, h, (px0, py0) => {
    const u = 1 - (py0 + 0.5) / h;
    const v = (px0 + 0.5) / w;
    const x0 = Math.round(l0 + (r0 - l0) * u);
    const y = top[x0] + (bottom[x0] - top[x0]) * v;
    const yi = Math.min(H - 1, Math.max(0, Math.round(Math.min(b0, Math.max(t0, y)))));
    const x = left[yi] + (right[yi] - left[yi]) * u;
    const [xf, yf] = [x - Math.floor(x), y - Math.floor(y)];
    const c = [0, 0, 0];
    for (const [dx, dy, k] of [[0, 0, (1 - xf) * (1 - yf)], [1, 0, xf * (1 - yf)], [0, 1, (1 - xf) * yf], [1, 1, xf * yf]]) {
      const o = px(Math.floor(x) + dx, Math.floor(y) + dy);
      for (let j = 0; j < 3; j++) c[j] += data[o + j] * k;
    }
    return c;
  });
}

/** The wool rug: hand-tufted charcoal and cream, big overlapping arcs cut a little unevenly. */
/** Noise that comes round again after `n` cells either way. */
function ringNoise(n, seed) {
  const rnd = rng(seed);
  const g = Array.from({ length: n * n }, () => { const a = rnd() * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
  return (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [fx, fy] = [x - i, y - j];
    const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const at = (a, b) => { const [p, q] = g[(((j + b) % n) + n) % n * n + (((i + a) % n) + n) % n]; return p * (fx - a) + q * (fy - b); };
    const [u, v] = [ease(fx), ease(fy)];
    const [t, b] = [at(0, 0) + (at(1, 0) - at(0, 0)) * u, at(0, 1) + (at(1, 1) - at(0, 1)) * u];
    return (t + (b - t) * v) * 1.5;
  };
}

/**
 * Calacatta: a warm white, long grey veins running aslant with ochre in their hearts, finer ones
 * between them, a cloud of grey either side of each. Drawn, and it tiles.
 */
const calacatta = (size) => {
  const N = [3, 5, 9, 17, 33, 67, 131].map((n, i) => [n, ringNoise(n, 70 + i)]);
  const at = (k, x, y) => N[k][1](x * N[k][0], y * N[k][0]);
  const sum = (from, to, x, y) => { let [s, a, t] = [0, 1, 0]; for (let k = from; k <= to; k++) { s += at(k, x, y) * a; t += a; a *= 0.55; } return s / t; };
  /** A vein where the field crosses nothing: how near, in its own widths. */
  const vein = (f, w) => Math.exp(-((Math.abs(f) / w) ** 1.15));
  return painted(size, size, (px, py) => {
    const [x, y] = [px / size, py / size];
    // everything is pushed about by slow noise, and leans: once across for twice down
    const [wx, wy] = [sum(0, 4, x + 0.31, y) * 0.17, sum(0, 4, x, y + 0.57) * 0.17];
    const [u, v] = [x + wx, y + wy];
    const crisp = sum(3, 6, x, y);
    const lean = (a, b, off) => Math.sin(Math.PI * 2 * (u * a + v * b + off)) * 0.5;
    // the great veins swell and thin along their way, and here and there give out
    const swell = 0.5 + 0.5 * at(1, x + 0.2, y + 0.4);
    const f1 = lean(2, 1, 0) + sum(1, 3, u, v) * 0.55 + crisp * 0.06;
    const big = vein(f1, 0.022 + 0.085 * swell ** 2.4) * step(0.12, 0.5, swell + 0.12);
    const f2 = lean(1, -2, 0.2) + sum(1, 4, v, u) * 0.9 + crisp * 0.05;
    const mid = vein(f2, 0.013) * step(0.42, 0.75, 0.5 + 0.6 * at(1, y, x));
    const f3 = sum(2, 5, u + 0.4, v + 0.1) + crisp * 0.03;
    const hair = vein(f3, 0.0075) * step(0.4, 0.8, 0.5 + 0.7 * at(2, x + 0.6, y));
    const cloud = vein(f1, 0.26) * 0.72 + (0.5 + 0.5 * sum(0, 3, x + 0.8, y + 0.3)) * 0.3;
    let c = mixRgb([243, 239, 231], [214, 211, 206], Math.min(1, cloud * 0.95));
    c = mixRgb(c, [176, 171, 164], hair * 0.55);
    c = mixRgb(c, [148, 143, 137], mid * 0.62);
    const heart = step(0.35, 0.75, 0.5 + 0.7 * at(2, x, y + 0.9));
    c = mixRgb(c, mixRgb([126, 122, 119], [176, 148, 108], heart * 0.8), big * (0.62 + 0.25 * crisp));
    const grit = 1 + crisp * 0.025;
    return c.map((q) => q * grit);
  });
};

const wool = (w, h) => {
  const [dark, cream, ash] = [hex('#3a3835'), hex('#e4dac6'), hex('#8b857b')];
  return painted(w, h, (x, y) => {
    const [X, Y] = [(x / w) * 3.4, (y / h) * 2.5];
    const wob = (noise(X * 7, Y * 7) * 0.5 + noise(X * 19, Y * 19) * 0.25) * 0.016;
    let c = cream;
    // arcs swung from the corners and the sides
    for (const [cx, cy, r0, n, gap, th] of [[0.2, 2.9, 0.5, 9, 0.24, 0.075], [3.5, -0.3, 0.4, 8, 0.24, 0.075], [3.0, 2.9, 0.3, 3, 0.2, 0.06]]) {
      const r = Math.hypot(X - cx, Y - cy) + wob;
      const k = (r - r0) / gap;
      if (k < -0.5) c = cx > 2 && cy < 0 ? ash : dark;
      else if (k < n && Math.abs(k - Math.round(k)) * gap < th * 0.5) c = dark;
      if (k >= -0.5 && k < n) break;
    }
    const edge = Math.min(X, Y, 3.4 - X, 2.5 - Y);
    if (edge < 0.045 + wob * 0.4) c = dark;
    const tuft = 0.88 + 0.13 * noise(x * 0.55, y * 0.55) + 0.07 * noise(X * 3, Y * 3) + 0.05 * noise(x * 1.7, y * 1.7);
    return c.map((v) => v * tuft);
  });
};

/** A quarter of the silk rug (mirrored both ways): midnight blue, a gold border of palmettes, an arabesque medallion. */
const silk = (w, h) => {
  const [blue, deep, gold, pale] = [hex('#16234e'), hex('#0c1532'), hex('#b8903f'), hex('#dcc488')];
  const [RW, RH] = [1.8, 1.3];
  const petal = (px, py, n, r, turn = 0) => {
    const a = Math.atan2(py, px) + turn;
    return Math.hypot(px, py) - r * (0.72 + 0.28 * Math.cos(a * n));
  };
  return painted(w, h, (x, y) => {
    // from the rug's middle out to its corner
    const [X, Y] = [(x / w) * RW, (y / h) * RH];
    const edge = Math.min(RW - X, RH - Y);
    let c = blue;
    let line = 1;
    const ink = (d, k = 0.006) => (line = Math.min(line, Math.abs(d) / k));
    const m = Math.hypot(X / 0.78, Y / 0.58);
    if (edge < 0.3) {
      c = edge < 0.03 || (edge > 0.255 && edge < 0.3) ? gold : deep;
      if (Math.abs(edge - 0.045) < 0.005 || Math.abs(edge - 0.24) < 0.005) c = pale;
      const along = RW - X < RH - Y ? Y : X;
      const k = ((along + 0.1) % 0.2) - 0.1;
      const e = edge - 0.143;
      if (petal(k, e, 8, 0.055) < 0) c = gold;
      if (petal(k, e, 8, 0.055) > -0.012 && petal(k, e, 8, 0.055) < 0) c = pale;
      if (petal(k, e, 5, 0.022, 0.6) < 0) c = deep;
      ink(e - 0.05 * Math.sin((along / 0.2) * Math.PI * 2 + Math.PI / 2), 0.0045);
    } else {
      // the corners' quarter medallions
      const q = Math.hypot((RW - 0.3 - X) / 0.62, (RH - 0.3 - Y) / 0.5);
      if (q < 1) {
        c = q > 0.95 ? gold : deep;
        ink(petal(RW - 0.3 - X, RH - 0.3 - Y, 6, 0.3), 0.007);
        ink(petal(RW - 0.3 - X, RH - 0.3 - Y, 10, 0.44, 0.3), 0.006);
      } else if (m < 1) {
        const s = petal(X / 1.34, Y, 8, 0.6);
        c = s < 0 ? deep : blue;
        ink(s, 0.008);
        ink(petal(X / 1.3, Y, 12, 0.42, 0.13), 0.006);
        ink(petal(X / 1.2, Y, 8, 0.28), 0.006);
        if (petal(X, Y, 6, 0.14) < 0) c = gold;
        if (petal(X, Y, 6, 0.09, 0.5) < 0) c = pale;
        if (Math.hypot(X, Y) < 0.03) c = deep;
      }
      // vines and small flowers over the open field
      const [gx, gy] = [((X + 0.11) % 0.22) - 0.11, ((Y + 0.11) % 0.22) - 0.11];
      if (m > 1.02 && q > 1.04) {
        if (petal(gx, gy, 5, 0.026) < 0) c = gold;
        if (Math.hypot(gx, gy) < 0.007) c = pale;
        ink(gx - 0.03 * Math.sin((Y / 0.22) * Math.PI * 2), 0.0028);
        ink(gy - 0.03 * Math.sin((X / 0.22) * Math.PI * 2), 0.0028);
      }
    }
    if (line < 1) c = mixRgb(gold, c, step(0.5, 1, line));
    const sheen = 0.93 + 0.09 * noise(x * 0.9, y * 0.35) + 0.06 * noise(X * 5, Y * 2);
    return c.map((v) => v * sheen);
  });
};

/** The abstract: ink thrown and dragged over a pale ground, gold leaf laid in torn squares. */
const abstract = (w, h) => {
  const rnd = rng(1964);
  const blots = Array.from({ length: 7 }, () => [rnd() * 2.4, 0.3 + rnd() * 1.0, 0.1 + rnd() * 0.26, rnd() * 6]);
  const spots = Array.from({ length: 170 }, () => [rnd() * 2.4, rnd() * 1.6, 0.002 + rnd() ** 4 * 0.022]);
  return painted(w, h, (x, y) => {
    const [X, Y] = [(x / w) * 2.4, (y / h) * 1.6];
    // a gessoed ground, scraped
    let c = mixRgb(hex('#e8e1d2'), hex('#c9bda6'), 0.5 + 0.5 * fbm(X * 2.2, Y * 5, 1) + 0.12 * noise(X * 60, Y * 9));
    // the gold: leaves 14 cm square, laid over one another, cracked and rubbed
    const [lx, ly] = [(X + 0.03 * Math.floor(Y / 0.14)) / 0.14, Y / 0.14];
    const [i, j] = [Math.floor(lx), Math.floor(ly)];
    const field = fbm(X * 1.1 + 4, Y * 1.4, 2) + 0.55 - Math.abs(X - 1.55) * 0.62;
    if (field + noise(i * 3.7, j * 5.1) * 0.35 > 0.24 && fbm(X * 9, Y * 9, 5) + 0.62 > 0.22) {
      const seam = Math.min(lx - i, 1 - (lx - i), ly - j, 1 - (ly - j));
      const tone = 0.86 + 0.16 * noise(i * 1.7, j * 2.3, 4) + 0.16 * noise(X * 11, Y * 11) + 0.1 * noise(X * 70, Y * 70);
      c = hex('#c79a3c').map((v) => v * tone * (seam < 0.035 ? 1.2 : 1));
    }
    // the ink: heavy sweeps with dry ends, pooled blots, a run down from each
    let ink = 0;
    for (const [ax, ay, bend, th, seed] of [[0.1, 1.15, 0.5, 0.17, 1], [0.35, 0.42, -0.35, 0.1, 5], [1.2, 1.32, 0.22, 0.05, 9]]) {
      const t = (X - ax) / 1.55;
      if (t < -0.05 || t > 1.05) continue;
      const line = ay - bend * Math.sin(t * Math.PI * 0.9) - 0.08 * noise(t * 3, seed);
      const wide = th * (0.35 + Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) ** 0.6) * (1 + 0.3 * noise(t * 8, seed));
      const d = Math.abs(Y - line) / wide;
      const dry = noise(t * 5 + seed, ((Y - line) / th) * 16) * 0.5 + 0.5;
      ink = Math.max(ink, step(1.02, 0.94, d + step(0.45, 1.05, t) * dry * 1.4 + 0.05 * noise(X * 40, Y * 40)));
    }
    for (const [bx, by, r, s] of blots) {
      const a = Math.atan2(Y - by, X - bx);
      ink = Math.max(ink, step(1.04, 0.98, Math.hypot(X - bx, Y - by) / (r * 0.42 * (1 + 0.35 * noise(Math.cos(a) * 2.4 + s, Math.sin(a) * 2.4) + 0.12 * noise(a * 9, s)))));
      if (Math.abs(X - bx - 0.006 * noise(Y * 9, s)) < 0.0045 && Y > by && Y < by + r * 2.4) ink = Math.max(ink, 0.9);
    }
    for (const [sx, sy, r] of spots) if (Math.abs(X - sx) < r && Math.hypot(X - sx, Y - sy) < r) ink = 1;
    const black = hex('#14130f').map((v) => v * (1 + 0.7 * noise(X * 30, Y * 30)));
    c = mixRgb(c, black, ink);
    // signed at the foot, a few quick strokes in ochre
    const [sx, sy] = [(X - 2.06) / 0.24, (Y - 1.49) / 0.05];
    if (sx > 0 && sx < 1 && Math.abs(sy - 0.5 * Math.sin(sx * 19) * (1 - sx * 0.75) + 0.22 * Math.sin(sx * 43)) < 0.11) c = hex('#a02c18');
    const weave = 1 + 0.045 * noise(x * 0.9, y * 0.9);
    return c.map((v) => v * weave);
  });
};

/** The framed print: the city's skyline over its reflection, three inks on cream paper. */
function skyline(w, h) {
  const rnd = rng(77);
  const towers = [];
  for (let x = 60; x < w - 60; ) {
    const tw = 18 + rnd() * 44;
    const m = Math.exp(-(((x - w * 0.52) / (w * 0.24)) ** 2));
    towers.push([x, tw, 40 + rnd() * 90 + m * h * 0.36 * (0.5 + rnd() * 0.6)]);
    x += tw + rnd() * 5;
  }
  const base = h * 0.64;
  const draw = (k, c, o) => towers.map(([x, tw, th], i) => {
    const y = base - th * k;
    const cap = i % 4 === 0 ? `<path d="M${x + tw / 2 - 1.4} ${y}v${-30 * k}h2.8v${30 * k}z"/>` : i % 4 === 1 ? `<path d="M${x} ${y}l${tw / 2} ${-22 * k}l${tw / 2} ${22 * k}z"/>` : i % 4 === 2 ? `<rect x="${x + tw * 0.2}" y="${y - 12}" width="${tw * 0.6}" height="13"/>` : '';
    return `<g fill="${c}" opacity="${o}"><rect x="${x}" y="${y}" width="${tw}" height="${th * k}"/>${cap}</g>`;
  }).join('');
  const lit = towers.flatMap(([x, tw, th]) => Array.from({ length: Math.floor((tw * th) / 420) }, () => `<rect x="${(x + 4 + rnd() * (tw - 10)).toFixed(1)}" y="${(base - 6 - rnd() * (th - 14)).toFixed(1)}" width="2.6" height="4" fill="#f0c86a"/>`)).join('');
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#f2ead9"/><svg x="60" y="60" width="${w - 120}" height="${h - 130}" viewBox="60 60 ${w - 120} ${h - 130}">
    <rect width="${w}" height="${h}" fill="#e7a06a"/><rect y="0" width="${w}" height="${h * 0.3}" fill="#d8784e" opacity=".55"/><circle cx="${w * 0.7}" cy="${h * 0.34}" r="${h * 0.12}" fill="#f7dfb0"/>
    <g transform="translate(-34 0)">${draw(1.18, '#a8513f', 0.8)}</g>${draw(1, '#1d2440', 1)}${lit}
    <rect y="${base}" width="${w}" height="${h}" fill="#c96a48"/><g transform="translate(0 ${base * 2}) scale(1 -1)" opacity=".75">${draw(0.62, '#1d2440', 0.85)}</g>
    ${Array.from({ length: 46 }, () => `<rect x="${(rnd() * w).toFixed(0)}" y="${(base + 6 + rnd() * h * 0.26).toFixed(0)}" width="${(30 + rnd() * 160).toFixed(0)}" height="${(1.2 + rnd() * 2.6).toFixed(1)}" fill="${rnd() < 0.6 ? '#e7a06a' : '#f7dfb0'}" opacity=".7"/>`).join('')}</svg>
    <text x="${w / 2}" y="${h - 28}" font-family="Georgia, serif" font-size="21" letter-spacing="9" fill="#1d2440" text-anchor="middle">THE CITY AT DUSK</text></svg>`));
}

export async function buildHomeTextures(stage, dir) {
  mkdirSync(join(dir, 'low'), { recursive: true });
  const sum = { high: 0, low: 0 };
  const src = (id, map) => join(stage, 'ph-textures', id, `${map}.jpg`);
  const model = (id, file) => sharp(join(stage, 'ph-models', id, 'textures', `${file}_1k.jpg`));
  /** `img` a picture; High's file, and with `low` a share of its size, Low's. */
  const save = async (img, name, quality, low = 0) => {
    const { data, info } = await img.png().toBuffer({ resolveWithObject: true });
    for (const [q, k, file] of [['high', 1, join(dir, `${name}.webp`)], ...(low ? [['low', low, join(dir, 'low', `${name}.webp`)]] : [])]) {
      await sharp(data).resize(Math.round(info.width * k), Math.round(info.height * k)).webp({ quality: q === 'high' ? quality : Math.max(60, quality - 6), smartSubsample: true, effort: 6 }).toFile(file);
      const size = statSync(file).size;
      sum[q] += size;
      console.log(`  ${file.slice(dir.length + 1).padEnd(24)} ${String(Math.round(size / 1024)).padStart(4)} KB`);
    }
  };
  const plain = (id, map, size) => sharp(src(id, map)).resize(size, size);
  // (turned, so its grain runs along u like the walnut's; the veneers' relief is too fine to show)
  await save(sharp(await (await wood(src('oak_veneer_01', 'diff'), 1024, '#b98f60', 1.25)).png().toBuffer()).rotate(90), 'oak-c', 74, 0.5);
  await save(await wood(src('walnut_veneer_02', 'diff'), 1024, '#6b452c', 1.15), 'walnut-c', 76, 0.5);
  await save(await undyed(src('rough_linen', 'diff'), 512, 204, 1.9), 'linen-c', 88, 0.5);
  await save(plain('rough_linen', 'nor', 512), 'linen-n', 92);
  await save(await undyed(src('waffle_pique_cotton', 'diff'), 512, 200, 1.6), 'waffle-c', 80, 0.5);
  await save(plain('waffle_pique_cotton', 'nor', 512), 'waffle-n', 82);
  await save(plain('terry_cloth', 'nor', 512), 'pile-n', 66);
  await save(await undyed(src('terry_cloth', 'diff'), 256, 196, 1.3), 'pile-c', 66, 1);
  await save(plain('stacked_stone_wall', 'diff', 1024).modulate({ saturation: 0.42, brightness: 1.5 }), 'stone-c', 72, 0.5);
  await save(plain('stacked_stone_wall', 'nor', 768), 'stone-n', 66);
  await save(calacatta(1024), 'calacatta-c', 80, 0.5);
  await save(sharp(join(stage, 'cleveland', '125093.jpg')).resize(1280, 928, { fit: 'cover' }).linear(1.25, 4), 'master-c', 80, 0.5);
  await save(await carpet(join(stage, 'cleveland', '154908.jpg'), 1536, 1096), 'persian-c', 76, 0.5);
  await save(wool(1024, 752), 'wool-c', 66, 0.5);
  await save(silk(768, 554), 'silk-c', 76, 0.5);
  await save(abstract(1152, 768), 'abstract-c', 76, 0.5);
  await save(skyline(1024, 716), 'print-c', 82, 0.5);
  await save(printSheet(2048), 'sheet-c', 80, 0.5);
  await save(model('gothic_statue', 'gothic_statue_nor_gl').resize(1024, 1024), 'statue-n', 76);
  await save(model('gothic_statue', 'gothic_statue_arm').resize(1024, 1024).extractChannel(0).linear(0.75, 60), 'statue-c', 70, 0.5);
  console.log(`  textures: High ${Math.round(sum.high / 1024)} KB, Low ${Math.round(sum.low / 1024)} KB`);
}
