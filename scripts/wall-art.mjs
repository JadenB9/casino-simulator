#!/usr/bin/env node
// The pictures on the casino's walls, drawn here and photographed into one sheet:
//
//   node scripts/wall-art.mjs            → client/public/assets/textures/wall-art.webp (4096 x 2628)
//                                          and wall-art-low.webp (half the size each way)
//   node scripts/wall-art.mjs out.png    → a look at the sheet, nothing written
//
// Posters of what's played and poured here (their numbers are the games' own rules and the bar's own
// prices), prints, a board of what beats what at poker, tin signs for the yard. Every shape is drawn
// in this file; the letters are the game's fonts (client/public/fonts) and the cards its own faces
// (client/public/assets/cards). Where each picture sits: client/src/world/wall-art.ts.

import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { PICS, SHEET } from '../client/src/world/wall-art.ts';
import { BAR_MENU } from '../shared/src/items.ts';

const font = (file) => `data:font/woff2;base64,${readFileSync(`client/public/fonts/${file}`).toString('base64')}`;
const FONTS = [['Limelight', 'limelight/Limelight-Regular.full.woff2'], ['Cinzel', 'cinzel/Cinzelwght.latin.woff2'], ['Barlow', 'barlowcondensed/BarlowCondensed-SemiBold.latin.woff2'], ['Rubik', 'rubik/Rubik-wght.latin.woff2']];
const card = (id) => `data:image/svg+xml;base64,${readFileSync(`client/public/assets/cards/${id}.svg`).toString('base64')}`;

const TAU = Math.PI * 2;
const n = (v) => Number(v.toFixed(2));
const at = (cx, cy, r, a) => [n(cx + Math.cos(a) * r), n(cy + Math.sin(a) * r)];
function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const text = (s, x, y, size, fill, o = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${o.anchor ?? 'middle'}" font-family="${o.font ?? 'Limelight'}" font-weight="${o.weight ?? 400}" letter-spacing="${o.track ?? 1}" ${o.fit ? `textLength="${o.fit}" lengthAdjust="spacingAndGlyphs"` : ''} ${o.more ?? ''}>${s.replace(/&/g, '&amp;')}</text>`;
const rect = (x, y, w, h, fill, more = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${more}/>`;
const circle = (x, y, r, fill, more = '') => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" ${more}/>`;
/** A slice of a ring from angle a to b. */
function slice(cx, cy, r0, r1, a, b, fill, more = '') {
  const [p, q, r, s] = [at(cx, cy, r1, a), at(cx, cy, r1, b), at(cx, cy, r0, b), at(cx, cy, r0, a)];
  const big = b - a > Math.PI ? 1 : 0;
  return path(`M${p}A${r1} ${r1} 0 ${big} 1 ${q}L${r}A${r0} ${r0} 0 ${big} 0 ${s}Z`, fill, more);
}
const rays = (cx, cy, k, r, fill, turn = 0) => Array.from({ length: k }, (_, i) => slice(cx, cy, 0.1, r, turn + (i / k) * TAU, turn + ((i + 0.5) / k) * TAU, fill)).join('');

const CREAM = '#f0e4c8';
const INK = '#15171c';
const GOLD = '#d3a24a';

/** A poster's ground, its two rules and stepped corners, its title across the top and its line across the foot. */
function poster(ground, inner, title, foot, o = {}) {
  const [W, H] = [384, 576];
  const c = o.ink ?? CREAM;
  const step = (x, y, sx, sy) => line(`M${x} ${y + 34 * sy}V${y + 14 * sy}H${x + 14 * sx}V${y}H${x + 34 * sx}`, c, 1.6);
  return (
    rect(0, 0, W, H, ground) +
    inner +
    (o.head ? rect(0, 0, W, 104, ground) : '') +
    (o.base ? rect(0, H - 74, W, 74, ground) : '') +
    line(`M${46} 14H${W - 46}M46 ${H - 14}H${W - 46}M14 46V${H - 46}M${W - 14} 46V${H - 46}`, c, 1.6) +
    step(14, 14, 1, 1) + step(W - 14, 14, -1, 1) + step(14, H - 14, 1, -1) + step(W - 14, H - 14, -1, -1) +
    text(title, W / 2, o.ty ?? 82, o.size ?? 60, o.titleInk ?? c, { fit: o.fit, track: o.track ?? 2 }) +
    text(foot, W / 2, H - 34, o.footSize ?? 19, o.footInk ?? c, { font: 'Barlow', track: 3.2 })
  );
}
const cardAt = (id, x, y, w, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="${-w / 2 + 3}" y="${-w * 0.7 + 5}" width="${w}" height="${w * 1.4}" rx="${w * 0.06}" fill="#000" opacity=".28"/><rect x="${-w / 2}" y="${-w * 0.7}" width="${w}" height="${w * 1.4}" rx="${w * 0.06}" fill="#f7f0de"/><image href="${card(id)}" x="${-w / 2}" y="${-w * 0.7}" width="${w}" height="${w * 1.4}" preserveAspectRatio="none"/></g>`;

const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const EURO = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];

/** A die seen from above one corner: three faces, `pips` [top, left, right]. */
function die(x, y, s, turn, pips, tones) {
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
  const [h, v] = [0.866 * s, 0.5 * s];
  const m = [`matrix(${h / s} ${v / s} ${-h / s} ${v / s} 0 ${-v - s / 2 + v})`, `matrix(${h / s} ${v / s} 0 1 ${-h / 2} ${v / 2 + 0})`, `matrix(${h / s} ${-v / s} 0 1 ${h / 2} ${v / 2})`];
  const faces = pips.map((p, i) => `<g transform="${m[i]}"><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${s * 0.13}" fill="${tones[i]}"/>${P[p].map(([a, b]) => circle(a * s * 0.26, b * s * 0.26, s * 0.093, tones[3])).join('')}</g>`);
  return `<g transform="translate(${x} ${y}) rotate(${turn})">${path(`M0 ${-s}L${h} ${-v}V${v}L0 ${s}L${-h} ${v}V${-v}Z`, tones[1], `stroke="${tones[1]}" stroke-width="${s * 0.12}" stroke-linejoin="round" transform="scale(.93)"`)}${faces.join('')}</g>`;
}

const money = (cents) => `$${(cents / 100).toLocaleString('en-US')}`;
const price = (id) => money(BAR_MENU.find((i) => i.id === id).price);

const DRAW = {
  roulette() {
    const [cx, cy, R] = [192, 392, 236];
    let g = rays(cx, cy, 24, 640, '#1b3052');
    g += circle(cx, cy, R, '#5d2a16') + circle(cx, cy, R - 10, '#8a4524') + circle(cx, cy, R - 30, GOLD);
    EURO.forEach((v, i) => {
      const [a, b] = [((i - 0.5) / 37) * TAU - Math.PI / 2, ((i + 0.5) / 37) * TAU - Math.PI / 2];
      g += slice(cx, cy, 126, R - 34, a + 0.008, b - 0.008, v === 0 ? '#1f7a4d' : REDS.has(v) ? '#b3262b' : INK);
      const [x, y] = at(cx, cy, R - 49, (a + b) / 2);
      g += `<g transform="translate(${x} ${y}) rotate(${((a + b) / 2) * (180 / Math.PI) + 90})">${text(String(v), 0, 6, 17, CREAM, { font: 'Barlow', track: 0 })}</g>`;
    });
    g += circle(cx, cy, 158, 'none', `stroke="${GOLD}" stroke-width="3"`) + circle(cx, cy, 124, '#6d3219') + circle(cx, cy, 116, '#94502a');
    for (let i = 0; i < 8; i++) g += slice(cx, cy, 20, 112, (i / 8) * TAU, (i / 8 + 1 / 16) * TAU, '#7d3f20');
    for (let i = 0; i < 4; i++) {
      const [x, y] = at(cx, cy, 78, (i / 4) * TAU + 0.5);
      g += line(`M${cx} ${cy}L${x} ${y}`, GOLD, 9, 'stroke-linecap="round"') + circle(x, y, 11, '#e7c274');
    }
    g += circle(cx, cy, 26, GOLD) + circle(cx, cy, 15, '#f0d694');
    const b = at(cx, cy, 142, -1.12);
    g += circle(b[0] + 3, b[1] + 4, 12, '#000', 'opacity=".35"') + circle(b[0], b[1], 12, '#fbf5e6');
    return poster('#14243d', g, 'Roulette', '35 TO 1 ON A NUMBER', { size: 66, base: true, head: true });
  },
  blackjack() {
    return poster('#6a1820', rays(192, 330, 20, 640, '#7c222a', 0.08) + circle(192, 318, 150, GOLD) + circle(192, 318, 140, '#8d2a2f') + cardAt('js', 146, 330, 176, -13) + cardAt('ah', 246, 300, 176, 10), 'Blackjack', 'PAYS 3 TO 2', { size: 62, footSize: 24 });
  },
  craps() {
    const t = ['#f4ead2', '#d9c7a0', '#b89f74', '#17352b'];
    const arc = (r, w) => line(`M${40} ${470 - r}A${r + 200} ${r + 170} 0 0 1 ${330} ${470 - r * 0.5}`, '#2f7a5d', w);
    return poster('#17523d', circle(192, 330, 172, '#1f6a4f') + circle(192, 330, 132, '#17523d') + arc(20, 5) + arc(48, 3) + arc(70, 2) + die(134, 262, 86, -14, [5, 1, 3], t) + die(254, 384, 86, 17, [6, 2, 4], t), 'Craps', '7 OR 11 ON THE COME-OUT', { size: 82, ty: 92 });
  },
  baccarat() {
    let g = '';
    for (let i = 0; i < 11; i++) g += slice(192, 520, 60, 420, -Math.PI + 0.32 + i * 0.228, -Math.PI + 0.32 + (i + 0.94) * 0.228, i % 2 ? '#c0924a' : '#a77a34');
    g += circle(192, 520, 62, '#1c1712');
    return poster('#1c1712', g + cardAt('4s', 138, 336, 142, -11) + cardAt('5d', 246, 336, 142, 11), 'Baccarat', 'A NATURAL NINE', { size: 64, footSize: 24, base: true });
  },
  bigsix() {
    const [cx, cy] = [192, 322];
    const tone = ['#c23a34', CREAM, '#1c6a78', GOLD, '#1a2a44', CREAM];
    let g = path(`M150 420L118 560H266L234 420Z`, '#0c3a42') + circle(cx, cy, 168, '#0b2f36') + circle(cx, cy, 160, GOLD) + circle(cx, cy, 150, '#0b2f36');
    for (let i = 0; i < 24; i++) {
      g += slice(cx, cy, 44, 146, (i / 24) * TAU, ((i + 0.96) / 24) * TAU, tone[i % 6]);
      const [x, y] = at(cx, cy, 155, (i / 24) * TAU);
      g += circle(x, y, 4, '#fff3cf');
    }
    g += circle(cx, cy, 104, 'none', 'stroke="#0b2f36" stroke-width="3"') + circle(cx, cy, 46, GOLD) + circle(cx, cy, 36, '#7a1f24');
    g += path(`M170 334L164 306L180 318L192 300L204 318L220 306L214 334Z`, '#f3d891');
    g += path(`M180 138H204L192 178Z`, '#c23a34') + path(`M176 130H208V140H176Z`, CREAM);
    return poster('#14525e', rays(cx, cy, 28, 640, '#185e6b') + g, 'Big Six', '40 TO 1 ON THE CROWN', { size: 72, base: true, ty: 88 });
  },
  holdem() {
    const chip = (x, y, c) => `<ellipse cx="${x}" cy="${y + 11}" rx="46" ry="15" fill="#000" opacity=".25"/>` + path(`M${x - 46} ${y}V${y + 10}A46 15 0 0 0 ${x + 46} ${y + 10}V${y}Z`, c) + [-34, -12, 12, 34].map((k) => rect(x + k - 5, y + 6 + (Math.abs(k) < 20 ? 7 : 1), 10, 8, CREAM)).join('') + `<ellipse cx="${x}" cy="${y}" rx="46" ry="15" fill="${c}"/><ellipse cx="${x}" cy="${y}" rx="30" ry="9.5" fill="none" stroke="${CREAM}" stroke-width="2.4"/>`;
    let g = circle(192, 300, 176, '#d8a540') + cardAt('as', 142, 292, 168, -9) + cardAt('ah', 236, 284, 168, 9);
    for (let i = 0; i < 5; i++) g += chip(112, 486 - i * 12, i % 2 ? '#1a2a44' : '#8d2027');
    for (let i = 0; i < 8; i++) g += chip(214, 492 - i * 12, '#17181d');
    for (let i = 0; i < 3; i++) g += chip(300, 498 - i * 12, '#1c6a4a');
    return poster('#c08c2c', rays(192, 300, 18, 640, '#cb9835') + g, "Hold'em", 'IN THE POKER ROOM', { size: 70, ink: '#1d1610', ty: 88, base: true });
  },
  slots() {
    const seven = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${path('M-40 -52H44V-26C16 0 4 26 2 56H-34C-32 24 -16 -6 8 -24H-18V-12H-40Z', '#8c1420', 'transform="translate(4 5)"')}${path('M-40 -52H44V-26C16 0 4 26 2 56H-34C-32 24 -16 -6 8 -24H-18V-12H-40Z', '#d22a30', `stroke="${GOLD}" stroke-width="5"`)}</g>`;
    let g = rays(192, 320, 26, 640, '#36144a');
    g += rect(34, 178, 316, 268, GOLD, 'rx="26"') + rect(44, 188, 296, 248, '#7d1a22', 'rx="20"') + rect(58, 210, 268, 176, INK, 'rx="8"');
    for (const x of [104, 192, 280]) g += rect(x - 41, 216, 82, 164, '#f5ecd6', 'rx="4"') + rect(x - 41, 216, 82, 26, '#b7a984', 'opacity=".55"') + rect(x - 41, 354, 82, 26, '#b7a984', 'opacity=".55"') + seven(x, 298, 0.78);
    g += line('M50 298H66M318 298H334', '#ffe08a', 6) + rect(352, 262, 10, 92, '#c9c2b4') + circle(357, 254, 15, '#d22a30');
    for (let i = 0; i < 9; i++) g += circle(72 + i * 30, 410, 7, i % 2 ? '#fff0c0' : '#e8a73a');
    return poster('#2b0f3c', g, 'Slots', 'TWELVE ISLANDS', { size: 84, ty: 94, footSize: 22 });
  },
  pachinko() {
    const r = rng(9);
    const blossom = (x, y, s, t) => `<g transform="translate(${x} ${y}) rotate(${t})">${Array.from({ length: 5 }, (_, i) => `<g transform="rotate(${i * 72})">${path(`M0 0C${-s * 0.6} ${-s * 0.5} ${-s * 0.42} ${-s * 1.1} ${-s * 0.1} ${-s}L0 ${-s * 0.84}L${s * 0.1} ${-s}C${s * 0.42} ${-s * 1.1} ${s * 0.6} ${-s * 0.5} 0 0Z`, '#ffd4e4')}</g>`).join('')}${circle(0, 0, s * 0.16, '#d94f86')}</g>`;
    let g = circle(192, 330, 178, '#e2557f') + circle(192, 330, 150, '#c93a68');
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7 + (y % 2); x++) g += circle(78 + x * 38 - (y % 2) * 19, 214 + y * 38, 3.4, '#ffe3b0');
    for (let i = 0; i < 26; i++) {
      const [x, y, s] = [70 + r() * 244, 178 + r() ** 0.7 * 306, 9 + r() * 7];
      g += circle(x + 2, y + 3, s, '#5a1030', 'opacity=".4"') + circle(x, y, s, '#aeb6c2') + circle(x, y - s * 0.12, s * 0.82, '#d7dde6') + circle(x - s * 0.34, y - s * 0.38, s * 0.26, '#fff');
    }
    g += blossom(74, 178, 40, 12) + blossom(322, 214, 30, -20) + blossom(306, 470, 44, 30) + blossom(66, 446, 26, 50);
    return poster('#a8274f', g, 'Pachinko', 'PAST THE ONLINE LOUNGE', { size: 60, footSize: 18 });
  },
  bingo() {
    const ball = (x, y, r, c, l, v) => circle(x + 4, y + 6, r, '#000', 'opacity=".22"') + circle(x, y, r, c) + circle(x, y, r * 0.62, '#fdf8ea') + text(l, x, y - r * 0.16, r * 0.34, INK, { font: 'Rubik', weight: 800, track: 0 }) + text(v, x, y + r * 0.36, r * 0.56, INK, { font: 'Rubik', weight: 800, track: 0 });
    return poster('#efe0bd', rays(192, 330, 16, 640, '#f5ead0') + ball(108, 214, 58, '#2660a4', 'B', '7') + ball(262, 224, 66, '#c8332f', 'I', '22') + ball(98, 374, 64, '#e0a02e', 'N', '40') + ball(230, 356, 56, '#2a7d56', 'G', '53') + ball(290, 452, 54, '#6b3a86', 'O', '71') + ball(168, 474, 46, '#d3673a', 'O', '64'), 'Bingo', 'FORTY PLACES, ONE CALLER', { size: 84, ink: '#1f2a44', titleInk: '#b22a2c', ty: 94, footSize: 18 });
  },
  piano() {
    // the keys sweep up the sheet in a curve, out of the spotlight's pool
    let g = path('M250 96L40 576H430L300 96Z', '#26305c') + path('M264 96L110 576H380L288 96Z', '#33407a');
    const P = (t, o) => {
      const a = 2.62 - t * 2.05;
      const r = 250 - t * 40;
      const [x, y] = [206 + Math.cos(a) * r * 0.86, 226 + Math.sin(a) * r];
      return [n(x + Math.cos(a) * o * (1 - t * 0.35)), n(y + Math.sin(a) * o * (1 - t * 0.35))];
    };
    const N = 24;
    for (let i = 0; i < N; i++) {
      const [a, b] = [i / N, (i + 0.94) / N];
      g += path(`M${P(a, 0)}L${P(b, 0)}L${P(b, 88)}L${P(a, 88)}Z`, '#f6eed9');
    }
    for (let i = 1; i < N; i++) if (![0, 3].includes(i % 7)) g += path(`M${P((i - 0.3) / N, -2)}L${P((i + 0.26) / N, -2)}L${P((i + 0.26) / N, 54)}L${P((i - 0.3) / N, 54)}Z`, '#12141f');
    g += line(`M${Array.from({ length: 40 }, (_, i) => P(i / 39, -5)).join('L')}`, '#c8323a', 5);
    const note = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="13" ry="9.5" transform="rotate(-22)" fill="${GOLD}"/>${line('M11 -4V-58', GOLD, 4)}${path('M9 -60C30 -52 34 -36 26 -20C28 -36 20 -42 9 -44Z', GOLD)}</g>`;
    g += note(118, 210, 1.05) + note(182, 292, 0.8) + note(262, 176, 1.2);
    return poster('#171c3a', g, 'At the piano', 'IN THE BAR', { size: 47, footSize: 26, ty: 78, base: true });
  },
  martini() {
    let g = circle(236, 236, 118, '#e2b04e') + path('M0 430H384V576H0Z', '#0c3437');
    g += path('M78 176H306L192 330Z', '#e9f1ea', 'opacity=".26"') + path('M104 211H280L192 330Z', '#dfe7c8', 'opacity=".82"') + line('M76 175H308L192 332Z', CREAM, 5, 'stroke-linejoin="round"');
    g += line('M192 330V456', CREAM, 6) + path('M126 470C150 456 180 456 192 452C204 456 234 456 258 470Z', CREAM);
    g += line('M150 262L292 142', '#b98a3a', 4) + `<ellipse cx="184" cy="234" rx="20" ry="15" transform="rotate(-40 184 234)" fill="#6f8a34"/>` + circle(172, 244, 5, '#c33a2c') + `<ellipse cx="216" cy="207" rx="20" ry="15" transform="rotate(-40 216 207)" fill="#7e9a3e"/>` + circle(204, 217, 5, '#c33a2c');
    return poster('#0f4448', g, 'Dry Martini', 'STIRRED, WITH AN OLIVE', { size: 50, ty: 80, footSize: 18 });
  },
  whiskey() {
    let g = path('M0 396H384V576H0Z', '#4a1c10') + circle(126, 232, 96, '#e9a63a');
    g += path('M98 190H286L272 440H112Z', '#f3e2c0', 'opacity=".22"') + path('M106 300H278L271 428H113Z', '#c26a1c') + path('M106 300H278L275.6 344H108.4Z', '#db8527') + `<ellipse cx="192" cy="300" rx="86" ry="11" fill="#eaa547"/>`;
    for (let i = 0; i < 6; i++) g += path(`M${122 + i * 24} 366L${133 + i * 23.4} 350L${144 + i * 23} 366L${133 + i * 23} 424Z`, '#fff', 'opacity=".2"');
    g += line('M96 188L112 442H272L288 188', CREAM, 5, 'stroke-linejoin="round"') + `<ellipse cx="192" cy="188" rx="96" ry="13" fill="none" stroke="${CREAM}" stroke-width="5"/>` + path('M124 214L134 416', 'none', `stroke="#fff" stroke-width="5" opacity=".45" stroke-linecap="round"`);
    return poster('#7a2f16', g, 'Whiskey', 'SINGLE MALT, NEAT', { size: 68, ty: 88 });
  },
  champagne() {
    const r = rng(31);
    let g = rays(192, 240, 30, 640, '#1c4a37');
    g += path('M150 146C148 250 160 330 192 346C224 330 236 250 234 146Z', '#f3e7c4', 'opacity=".22"') + path('M150.5 196C151 268 164 330 192 344C220 330 233 268 233.5 196Z', '#e8bd55') + `<ellipse cx="192" cy="196" rx="41.5" ry="6" fill="#f7dc93"/>`;
    for (let i = 0; i < 46; i++) g += circle(192 + (r() - 0.5) * 60 * (1 - i / 80), 334 - r() * 250, 1.5 + r() * 3.4, '#fff6da', `opacity="${n(0.45 + r() * 0.5)}"`);
    g += line('M150 146C148 250 160 330 192 346C224 330 236 250 234 146', CREAM, 4.5) + `<ellipse cx="192" cy="146" rx="42" ry="6" fill="none" stroke="${CREAM}" stroke-width="4"/>` + line('M192 346V468', CREAM, 5) + path('M136 482C160 468 184 470 192 464C200 470 224 468 248 482Z', CREAM);
    return poster('#143a2b', g, 'Champagne', 'A GLASS OF BRUT', { size: 47, ty: 82, footSize: 22 });
  },
  jazz() {
    // a double bass, cut from coloured paper
    let g = circle(278, 214, 92, '#e5a13a') + rect(28, 300, 150, 206, '#1f5663') + rect(196, 356, 160, 150, '#8e2b23');
    g += `<g transform="translate(20 62) scale(.88) rotate(9 192 340)">${path('M192 246C226 244 252 262 250 296C249 316 236 322 236 342C236 360 270 372 270 424C270 478 232 502 192 502C152 502 114 478 114 424C114 372 148 360 148 342C148 322 135 316 134 296C132 262 158 244 192 246Z', '#c77a2c')}${path('M192 246C226 244 252 262 250 296C249 316 236 322 236 342C236 360 270 372 270 424C270 478 232 502 192 502Z', '#a86020')}${rect(183, 104, 18, 268, '#1a1512')}${path('M178 104C176 88 184 78 192 78C200 78 208 88 206 104Z', '#1a1512')}${[-6, -2, 2, 6].map((k) => line(`M${192 + k} 100V452`, '#f0e4c8', 1)).join('')}${path('M166 420H218L212 430H172Z', '#1a1512')}${line('M158 384C150 396 166 408 158 426M226 384C234 396 218 408 226 426', '#1a1512', 5)}${path('M184 446H200L204 486H180Z', '#1a1512')}</g>`;
    g += line('M86 432L320 344', '#f0e4c8', 5) + circle(86, 432, 8, '#f0e4c8');
    return poster('#d9c08c', g, 'Late set', 'TILL THE LAST TABLE CLOSES', { size: 64, ink: '#1a1512', ty: 82, footSize: 16.5 });
  },
  wave() {
    let g = rect(0, 0, 384, 576, '#ead9b4') + rect(0, 0, 384, 190, '#e3c79a') + circle(268, 168, 74, '#c8402e');
    const tones = ['#1d3a5f', '#2b557f', '#3d709a'];
    for (let j = 0; j < 11; j++) {
      const y = 262 + j * 32;
      for (let i = -1; i < 7; i++) {
        const x = i * 72 + (j % 2) * 36 + 10;
        const lift = j < 3 ? Math.sin(i * 1.7 + j) * 16 : 0;
        for (const [k, r] of [40, 31, 22, 13].entries()) g += circle(x, y + lift, r, k % 2 ? '#e9e2cc' : tones[(i + j + 6) % 3]);
      }
    }
    // the breaker over them, its foam in curls
    g += path('M-4 470C30 330 70 250 150 214C214 186 272 214 286 262C256 236 214 240 196 270C172 310 196 372 244 398C196 420 120 436 60 500L-4 560Z', '#1d3a5f') + path('M-4 500C40 380 84 292 158 252C130 304 140 372 190 398C130 412 70 440 20 512Z', '#3d709a');
    const r = rng(4);
    for (let i = 0; i < 40; i++) {
      const t = i / 39;
      const [x, y] = [n(118 + t * 172), n(224 - Math.sin(t * 2.4) * 36 + t * 44)];
      g += circle(x, y, 7 + r() * 8, '#f4eedb');
      if (i % 3 === 0) g += circle(x + r() * 24, y + 14 + r() * 30, 2 + r() * 3.4, '#f4eedb');
    }
    return g + rect(322, 30, 34, 78, '#c8402e') + line('M331 46H347M339 40V62M331 72H347M331 84H347M334 96H344', '#ead9b4', 3) + rect(0, 0, 384, 576, 'none', 'stroke="#ead9b4" stroke-width="22"');
  },
  mountain() {
    const r = rng(17);
    let g = `<defs><linearGradient id="mt" x2="0" y2="1"><stop offset="0" stop-color="#274b74"/><stop offset=".55" stop-color="#e8b58c"/><stop offset="1" stop-color="#f0dcb6"/></linearGradient></defs>` + rect(0, 0, 384, 576, 'url(#mt)');
    g += path('M-30 430C70 380 130 260 168 190L186 184L200 192L220 184C258 268 320 384 420 430Z', '#a1412f') + path('M130 262C146 236 158 210 168 190L186 184L200 192L220 184C230 206 242 232 258 260L240 252L228 274L212 250L198 282L180 252L164 276L152 252Z', '#f6f0e0');
    for (let i = 0; i < 5; i++) g += path(`M-10 ${436 + i * 22}Q96 ${418 + i * 22} 192 ${436 + i * 22}T394 ${436 + i * 22}V576H-10Z`, ['#33553f', '#284736', '#1f3a2f', '#183026', '#12261f'][i]);
    g += line('M384 60C320 76 270 70 214 112M306 74C290 104 262 116 246 146M344 68C336 96 344 112 330 134', '#3a2118', 7, 'stroke-linecap="round"');
    for (let i = 0; i < 46; i++) {
      const t = r();
      const [x, y] = [214 + t * 170 + (r() - 0.5) * 44, 104 - t * 40 + (r() - 0.35) * 62];
      g += [0, 1, 2, 3, 4].map((k) => circle(...at(x, y, 5.4, (k / 5) * TAU + t * 5), 4.8, i % 3 ? '#f7cfd6' : '#fbe6e6')).join('') + circle(x, y, 2, '#c4506c');
    }
    return g + rect(28, 34, 30, 66, '#b3372a') + line('M36 48H50M43 42V60M36 70H50M38 84H48', '#f0dcb6', 3) + rect(0, 0, 384, 576, 'none', 'stroke="#f0e4c8" stroke-width="22"');
  },
  palm() {
    let g = rect(0, 0, 384, 576, '#efe6cf');
    const c = [186, 262];
    for (let i = 0; i < 27; i++) {
      const a = -Math.PI * 1.27 + (i / 26) * Math.PI * 1.54;
      const len = 168 - Math.abs(i - 13) * 2.6 + ((i * 37) % 11);
      const [x, y] = at(c[0], c[1], len, a);
      const [p, q] = [at(c[0], c[1], len * 0.55, a - 0.062), at(c[0], c[1], len * 0.55, a + 0.062)];
      g += path(`M${c}Q${p} ${x} ${n(y + len * 0.06)}Q${q} ${c}Z`, ['#3c6b46', '#4d7f52', '#2f5a3d'][i % 3]) + line(`M${c}L${x} ${n(y + len * 0.05)}`, '#a9bf8a', 0.8);
    }
    g += line('M186 262C190 340 200 400 178 476', '#6d7a3d', 7, 'stroke-linecap="round"') + line('M188 268C191 340 201 400 180 474', '#a5ab62', 2);
    return g + text('Trachycarpus fortunei', 192, 522, 21, '#4b4030', { font: 'Cinzel', track: 0.6 }) + text('Windmill palm', 192, 544, 14, '#7a6c55', { font: 'Barlow', track: 2 }) + rect(20, 20, 344, 536, 'none', 'stroke="#b9a986" stroke-width="1.2"');
  },
  fern() {
    let g = rect(0, 0, 384, 576, '#efe6cf');
    const P = (t) => [n(118 + t * 128 + Math.sin(t * 2.6) * 34), n(486 - t * 408)];
    for (let i = 4; i < 46; i++) {
      const t = i / 47;
      const [x, y] = P(t);
      const [x2, y2] = P(t + 0.01);
      const dir = Math.atan2(y2 - y, x2 - x);
      const len = 118 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.86 + 0.32) ** 0.8;
      for (const s of [-1, 1]) {
        const a = dir + s * (1.22 - t * 0.35);
        const e = at(x, y, len, a);
        const m = at(x, y, len * 0.5, a - s * 0.16);
        const k = at(x, y, len * 0.45, a + s * 0.02);
        g += path(`M${x} ${y}Q${m} ${e}Q${k} ${x} ${y}Z`, ['#47774c', '#3a673f', '#5a8a58'][(i + (s > 0 ? 1 : 0)) % 3]);
      }
    }
    g += line(`M112 500L${Array.from({ length: 30 }, (_, i) => P(i / 29)).join('L')}`, '#5c5a2c', 3.4);
    return g + text('Nephrolepis exaltata', 192, 528, 21, '#4b4030', { font: 'Cinzel', track: 0.6 }) + text('Boston fern', 192, 548, 14, '#7a6c55', { font: 'Barlow', track: 2 }) + rect(20, 20, 344, 536, 'none', 'stroke="#b9a986" stroke-width="1.2"');
  },
  riviera() {
    let g = rect(0, 0, 384, 576, '#f2c77a') + rect(0, 0, 384, 150, '#efb45c') + circle(282, 196, 52, '#f7ead0');
    g += path('M-4 296L60 214L96 232L142 168L188 236L226 262L246 296Z', '#b5533a') + path('M-4 296L60 214L84 296Z', '#cf6f4b') + path('M142 168L188 236L150 296H112Z', '#cf6f4b');
    for (let i = 0; i < 7; i++) g += rect(26 + i * 28, 276 - ((i * 7) % 3) * 9, 22, 26, ['#f6ead1', '#efd6a8', '#f3e0bd'][i % 3]) + path(`M${24 + i * 28} ${276 - ((i * 7) % 3) * 9}H${50 + i * 28}L${37 + i * 28} ${266 - ((i * 7) % 3) * 9}Z`, '#a8432e');
    g += rect(0, 296, 384, 280, '#1f7f93');
    for (let i = 0; i < 9; i++) g += path(`M0 ${318 + i * 24}Q48 ${310 + i * 24} 96 ${318 + i * 24}T192 ${318 + i * 24}T288 ${318 + i * 24}T384 ${318 + i * 24}V${326 + i * 26}Q300 ${318 + i * 26} 192 ${326 + i * 26}T0 ${326 + i * 26}Z`, i % 2 ? '#1a6c80' : '#2b93a6');
    const boat = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">${path('M-4 -120L-4 -8H-62Z', '#f8f0dc') + path('M4 -132L4 -8H70Z', c) + path('M-60 0H66L48 22H-42Z', '#5d2417') + rect(-3, -136, 5, 138, '#3b1a10')}</g>`;
    g += boat(262, 372, 0.72, '#e2563a') + boat(128, 446, 1.12, '#f2c14e');
    return g + rect(0, 494, 384, 82, '#f4e6c6') + text('Riviera', 192, 552, 58, '#a8322a', { track: 3 }) + rect(0, 0, 384, 576, 'none', 'stroke="#f4e6c6" stroke-width="20"');
  },
  watch() {
    const c = '#e9dfc6';
    const [cx, cy, R] = [192, 262, 108];
    let g = rect(0, 0, 384, 576, '#17304a');
    for (let i = 1; i < 16; i++) g += line(`M${i * 24} 0V576M0 ${i * 38}H384`, '#23415f', 0.8);
    g += line('M148 40C146 100 140 140 128 168M236 40C238 100 244 140 256 168M148 484C146 424 140 384 128 356M236 484C238 424 244 384 256 356', c, 2) + [0, 1, 2, 3].map((i) => line(`M${148 - i} ${62 + i * 24}H${236 + i}M${148 - i} ${462 - i * 24}H${236 + i}`, c, 0.9)).join('');
    for (const [r, w] of [[R + 16, 2.4], [R + 6, 1], [R, 2], [R - 22, 0.8], [30, 0.8]]) g += circle(cx, cy, r, r === R + 16 ? '#17304a' : 'none', `stroke="${c}" stroke-width="${w}"`);
    for (let i = 0; i < 60; i++) g += line(`M${at(cx, cy, R - 4, (i / 60) * TAU)}L${at(cx, cy, i % 5 ? R - 11 : R - 21, (i / 60) * TAU)}`, c, i % 5 ? 0.9 : 3);
    g += circle(cx, cy + 46, 26, 'none', `stroke="${c}" stroke-width="1"`) + line(`M${cx} ${cy + 46}L${at(cx, cy + 46, 22, 0.6)}`, c, 1.6);
    g += line(`M${cx} ${cy}L${at(cx, cy, 58, -2.62)}`, '#e9b95c', 6, 'stroke-linecap="round"') + line(`M${cx} ${cy}L${at(cx, cy, 86, -0.52)}`, '#e9b95c', 4, 'stroke-linecap="round"') + circle(cx, cy, 6, '#e9b95c') + rect(cx + R + 16, cy - 10, 16, 20, 'none', `stroke="${c}" stroke-width="2"`);
    g += line(`M68 ${cy}H40M${cx + R + 40} ${cy}H352M${cx - R - 16} 508H${cx + R + 16}M${cx - R - 16} 500V516M${cx + R + 16} 500V516`, '#8fb0c9', 1) + text('41 mm', cx, 503, 15, '#8fb0c9', { font: 'Barlow', track: 1.5 });
    return g + text('Chronograph, drawing No. 7', cx, 545, 15, c, { font: 'Barlow', track: 2 });
  },
  diamond() {
    const c = '#2a2c33';
    let g = rect(0, 0, 384, 576, '#ece6da');
    const [cx, cy, R] = [192, 178, 112];
    const ring = (r, k, off) => Array.from({ length: k }, (_, i) => at(cx, cy, r, ((i + off) / k) * TAU));
    const [A, B, C, D] = [ring(R, 16, 0.5), ring(R * 0.8, 8, 0), ring(R * 0.55, 8, 0.5), ring(R * 0.55, 8, 0.5)];
    g += circle(cx, cy, R, '#dfe8ec', `stroke="${c}" stroke-width="1.6"`);
    for (let i = 0; i < 8; i++) {
      g += path(`M${B[i]}L${C[i]}L${C[(i + 7) % 8]}Z`, i % 2 ? '#c3d5dd' : '#f3f7f8', `stroke="${c}" stroke-width=".9"`);
      g += path(`M${C[i]}L${B[i]}L${A[2 * i]}L${A[(2 * i + 1) % 16]}L${B[(i + 1) % 8]}Z`, i % 2 ? '#eef3f4' : '#b4c9d3', `stroke="${c}" stroke-width=".9"`);
    }
    g += path(`M${D.join('L')}Z`, '#f8fbfb', `stroke="${c}" stroke-width="1.2"`);
    // from the side: the table, the crown, the girdle, the pavilion to its point
    const y = 356;
    const X = (k) => cx + k * R;
    g += path(`M${X(-0.55)} ${y}H${X(0.55)}L${X(1)} ${y + 36}V${y + 42}L${cx} ${y + 142}L${X(-1)} ${y + 42}V${y + 36}Z`, '#e6eef1', `stroke="${c}" stroke-width="1.6"`);
    for (const [a, b] of [[-0.55, -0.72], [-0.28, -0.3], [0, 0], [0.28, 0.3], [0.55, 0.72]]) g += line(`M${X(a)} ${y}L${X(b)} ${y + 36}M${X(b)} ${y + 42}L${cx} ${y + 142}`, c, 0.9);
    g += path(`M${X(-0.28)} ${y}L${X(0)} ${y + 36}L${X(0.28)} ${y}Z`, '#c3d5dd', `stroke="${c}" stroke-width=".9"`) + path(`M${X(-0.3)} ${y + 42}H${X(0.3)}L${cx} ${y + 142}Z`, '#b4c9d3', `stroke="${c}" stroke-width=".9"`) + line(`M${X(-1)} ${y + 36}H${X(1)}M${X(-1)} ${y + 42}H${X(1)}`, c, 1);
    return g + text('Brilliant cut, 57 facets', cx, 536, 17, c, { font: 'Barlow', track: 2 }) + rect(18, 18, 348, 540, 'none', `stroke="${c}" stroke-width="1"`);
  },
  hands() {
    const rows = [
      ['Royal Flush', 'As Ks Qs Js 10s'], ['Straight Flush', '9h 8h 7h 6h 5h'], ['Four of a Kind', 'Qs Qh Qd Qc 4h'], ['Full House', '10s 10h 10d 6c 6s'], ['Flush', 'Kd Jd 8d 5d 2d'],
      ['Straight', '8c 7d 6s 5h 4c'], ['Three of a Kind', '7h 7s 7c Kd 3s'], ['Two Pair', 'Jh Jc 4s 4d Ac'], ['One Pair', 'Ah Ad 9c 6s 2h'], ['High Card', 'Kc 10d 7h 5s 3c'],
    ];
    const suit = { s: ['♠', '#16181d'], c: ['♣', '#16181d'], h: ['♥', '#b8232a'], d: ['♦', '#b8232a'] };
    let g = rect(0, 0, 864, 576, '#12233f') + rect(16, 16, 832, 544, 'none', `stroke="${GOLD}" stroke-width="2.5"`) + rect(24, 24, 816, 528, 'none', `stroke="${GOLD}" stroke-width="1"`);
    g += text('What beats what', 432, 78, 46, CREAM, { track: 2 }) + line('M120 98H744', GOLD, 1.4);
    rows.forEach(([name, cards], i) => {
      const x = i < 5 ? 40 : 442;
      const y = 114 + (i % 5) * 86;
      g += circle(x + 15, y + 39, 15, GOLD) + text(String(i + 1), x + 15, y + 46, 20, '#12233f', { font: 'Barlow', track: 0 });
      cards.split(' ').forEach((c, k) => {
        const [s, tone] = suit[c.slice(-1)];
        const cx = x + 42 + k * 43;
        g += rect(cx + 1.5, y + 6.5, 39, 66, '#000', 'rx="4" opacity=".35"') + rect(cx, y + 5, 39, 66, '#f8f2e2', 'rx="4"') + text(c.slice(0, -1), cx + 19.5, y + 34, 28, tone, { font: 'Barlow', track: -1 }) + text(s, cx + 19.5, y + 64, 27, tone, { font: 'Arial', track: 0 });
      });
      g += text(name.split(' ').length > 2 ? name.replace(' of ', ' of ') : name, x + 268, y + 46, 21, CREAM, { font: 'Barlow', anchor: 'start', track: 0.3 });
    });
    return g;
  },
  desert() {
    const r = rng(23);
    let g = `<defs><linearGradient id="sky" x2="0" y2="1"><stop offset="0" stop-color="#243a63"/><stop offset=".45" stop-color="#8a5a7c"/><stop offset=".75" stop-color="#e08a5a"/><stop offset="1" stop-color="#f6c67c"/></linearGradient><filter id="dab" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".028 .05" numOctaves="3" seed="3"/><feDisplacementMap in="SourceGraphic" scale="16"/></filter></defs><g filter="url(#dab)">`;
    g += rect(-20, -20, 904, 420, 'url(#sky)');
    for (let i = 0; i < 26; i++) g += `<ellipse cx="${n(r() * 864)}" cy="${n(60 + r() * 220)}" rx="${n(70 + r() * 150)}" ry="${n(4 + r() * 9)}" fill="${['#f2a878', '#c06a78', '#f8d79a', '#5a4a78'][i % 4]}" opacity=".5"/>`;
    g += path('M-20 330L70 322L96 236L210 230L236 300L300 312L340 262L396 258L424 316L560 322L604 210L700 204L716 252L772 250L800 318L890 322V420H-20Z', '#6a3a52') + path('M96 236L210 230L236 300L180 296L150 262L120 300L70 322Z', '#a04e4c') + path('M604 210L700 204L716 252L690 244L660 276L630 250L590 320L560 322Z', '#a04e4c');
    g += path('M-20 356Q200 334 430 352T884 344V600H-20Z', '#b0643e') + path('M-20 404Q240 380 470 402T884 392V600H-20Z', '#8c4a34') + path('M-20 470Q260 440 520 470T884 456V600H-20Z', '#5f3230');
    // the town's lights along the foot of the mesas
    for (let i = 0; i < 60; i++) g += rect(430 + r() * 120, 336 + r() * 12, 2 + r() * 3, 2 + r() * 5, ['#ffe9a8', '#ff9c5c', '#ffd1e0', '#a8f0e0'][i % 4]);
    g += `<ellipse cx="490" cy="340" rx="120" ry="22" fill="#ffd890" opacity=".35"/>`;
    const joshua = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${line('M0 0C-4 -40 4 -70 -2 -104M-2 -56C-26 -66 -36 -86 -38 -112M0 -72C22 -80 34 -96 34 -128M-2 -100C-12 -118 -10 -134 -14 -150M34 -124C46 -134 50 -144 52 -160', '#2a1a22', 13, 'stroke-linecap="round"')}${[[-38, -118], [-14, -156], [34, -132], [54, -166], [-2, -112]].map(([a, b]) => Array.from({ length: 13 }, (_, i) => line(`M${a} ${b}L${at(a, b, 26, (i / 13) * TAU)}`, i % 2 ? '#33402f' : '#4b5a38', 5)).join('')).join('')}</g>`;
    g += joshua(168, 520, 1.5) + joshua(724, 480, 0.9) + joshua(330, 430, 0.5);
    for (let i = 0; i < 120; i++) g += `<ellipse cx="${n(r() * 864)}" cy="${n(400 + r() * 176)}" rx="${n(8 + r() * 26)}" ry="${n(2 + r() * 4)}" fill="${['#d08a50', '#6b3a34', '#46283a', '#c0713f'][i % 4]}" opacity=".55"/>`;
    return g + '</g>';
  },
  forms() {
    let g = rect(0, 0, 864, 576, '#e6dbc2') + rect(0, 0, 300, 576, '#1d4a3c') + rect(300, 0, 210, 330, '#c98f2f') + rect(510, 300, 354, 276, '#22262b');
    g += circle(300, 300, 156, '#e6dbc2') + path('M300 144A156 156 0 0 1 300 456Z', '#a63b28') + circle(640, 190, 118, '#1d4a3c') + path('M640 72A118 118 0 0 0 640 308Z', '#7fa08a');
    g += circle(640, 190, 44, '#e6dbc2') + path('M560 576A150 150 0 0 1 860 576Z', '#c98f2f') + rect(96, 60, 26, 456, '#c98f2f') + rect(140, 120, 10, 396, '#e6dbc2') + rect(780, 40, 14, 220, '#a63b28') + rect(804, 40, 14, 160, '#22262b');
    for (let i = 0; i < 6; i++) g += line(`M330 ${480 + i * 14}H500`, '#22262b', 4);
    return g + circle(208, 470, 34, '#a63b28') + circle(430, 86, 38, '#e6dbc2');
  },
  hills() {
    let g = `<defs><linearGradient id="hz" x2="0" y2="1"><stop offset="0" stop-color="#d7cfa8"/><stop offset="1" stop-color="#efe2bd"/></linearGradient><filter id="dab2" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".012 .06" numOctaves="3" seed="8"/><feDisplacementMap in="SourceGraphic" scale="13"/></filter></defs><g filter="url(#dab2)">` + rect(-20, -20, 904, 620, 'url(#hz)') + circle(612, 150, 62, '#f7efd6') + circle(612, 150, 62, '#e6b95c', 'opacity=".45"');
    const tones = ['#b9c1a4', '#97ab98', '#73958d', '#517a7a', '#365f66', '#24474f', '#183439'];
    tones.forEach((c, j) => {
      const y = 214 + j * 54;
      const p = [];
      for (let i = 0; i <= 24; i++) p.push(`${i * 38 - 20} ${n(y + Math.sin(i * (0.42 + j * 0.05) + j * 2.1) * (46 - j * 4) + Math.sin(i * 1.3 + j) * 9)}`);
      g += path(`M-20 600L${p.join('L')}L900 600Z`, c);
    });
    const r = rng(12);
    for (let i = 0; i < 34; i++) {
      const [x, h] = [r() * 864, 26 + r() * 44];
      const y = 560 - r() * 20;
      g += path(`M${n(x)} ${n(y - h * 1.7)}L${n(x + h * 0.32)} ${n(y)}H${n(x - h * 0.32)}Z`, i % 2 ? '#0f2529' : '#13303a');
    }
    return g + '</g>';
  },
  royal() {
    const ids = ['th', 'jh', 'qh', 'kh', 'ah'];
    const have = (id) => {
      try {
        return card(id) && id;
      } catch {
        return id.replace('t', '10');
      }
    };
    return rect(0, 0, 640, 300, '#ece2cc') + rect(22, 22, 596, 256, '#14281f', 'stroke="#b89a5c" stroke-width="2"') + ids.map((id, i) => cardAt(have(id), 128 + i * 96, 156 + Math.abs(i - 2) * 9, 128, (i - 2) * 6)).join('');
  },
  'tin-wheel'() {
    let g = rect(0, 0, 640, 300, '#c9b083') + rect(12, 12, 616, 276, '#9c2f22', 'rx="10"') + rect(22, 22, 596, 256, 'none', 'rx="6" stroke="#e8d6a8" stroke-width="4"');
    const tone = ['#e8d6a8', '#2f6f72', '#e2a43a', '#1e2a35'];
    for (let i = 0; i < 16; i++) g += slice(142, 150, 20, 92, (i / 16) * TAU, ((i + 1) / 16) * TAU, tone[i % 4]);
    g += circle(142, 150, 94, 'none', 'stroke="#e8d6a8" stroke-width="7"') + circle(142, 150, 22, '#e8d6a8') + path('M130 34H154L142 64Z', '#1e2a35');
    return g + text('SPIN THE', 430, 116, 48, '#e8d6a8', { font: 'Rubik', weight: 800, track: 3 }) + text('YARD WHEEL', 430, 180, 56, '#e8d6a8', { font: 'Rubik', weight: 900, fit: 350 }) + path('M300 218H510V204L556 230L510 256V242H300Z', '#e2a43a') + `<g data-rust="1"/>`;
  },
  'tin-scrap'() {
    return rect(0, 0, 640, 300, '#8a6a4a') + rect(12, 12, 616, 276, '#e0cfa4', 'rx="10"') + rect(24, 24, 592, 252, 'none', 'rx="6" stroke="#22303a" stroke-width="5"') + text('SCRAP & SALVAGE', 320, 124, 62, '#22303a', { font: 'Rubik', weight: 900, fit: 540 }) + rect(60, 148, 520, 6, '#a23a24') + text('IRON  ·  COPPER  ·  OLD SLOTS', 320, 204, 34, '#a23a24', { font: 'Rubik', weight: 700, fit: 500 }) + text('ASK AT THE STALL', 320, 250, 26, '#22303a', { font: 'Rubik', weight: 600, track: 5 });
  },
  chalk() {
    const c = '#e8e6da';
    return rect(0, 0, 640, 300, '#22292a') + `<filter id="ch"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.4 1.7"/><feComposite in="SourceGraphic" operator="in"/></filter><g filter="url(#ch)">` + text('Cold soda', 60, 92, 52, c, { anchor: 'start', track: 1 }) + text('Peanuts', 60, 164, 52, '#f0cf7a', { anchor: 'start', track: 1 }) + text('Hot coffee', 60, 236, 52, c, { anchor: 'start', track: 1 }) + line('M60 260H580', c, 3) + path('M470 74H556V170C556 196 530 206 513 206C496 206 470 196 470 170Z', 'none', `stroke="${c}" stroke-width="6"`) + line('M556 96C594 92 594 150 554 152M488 54C480 38 498 34 490 18M514 54C506 38 524 34 516 18M540 54C532 38 550 34 542 18', c, 5) + '</g>';
  },
  cocktails() {
    const list = [['Dry martini', 'cocktail'], ['Margarita', 'margarita'], ['Single malt', 'whiskey'], ['Napa cabernet', 'red-wine'], ['Glass of brut', 'champagne'], ['Espresso', 'espresso']];
    let g = rect(0, 0, 640, 300, '#15100d') + rect(14, 14, 612, 272, 'none', `stroke="${GOLD}" stroke-width="2"`) + text('The bar', 320, 68, 44, '#f0d79a', { track: 2 }) + line('M210 84H430', GOLD, 1.4);
    list.forEach(([name, id], i) => {
      const [x, y] = [i % 2 ? 340 : 42, 132 + Math.floor(i / 2) * 58];
      g += text(name, x, y, 31, CREAM, { font: 'Barlow', anchor: 'start', track: 0.6 }) + text(price(id), x + 258, y, 31, '#f0d79a', { font: 'Barlow', anchor: 'end', track: 0 });
    });
    return g;
  },
  lucky() {
    const ground = ['#e6b422', '#c32b3a', '#1c6f86'];
    let g = ground.map((c, i) => rect(i * 213.4, 0, 214, 300, c)).join('');
    g += rays(106, 150, 14, 230, '#efc43c') .replace(/<path/g, '<path clip-path="url(#c0)"') + `<clipPath id="c0"><rect width="213.4" height="300"/></clipPath>`;
    // cherries, a seven, a bell
    g += line('M70 176C78 120 104 86 148 64M136 190C138 140 140 98 148 64', '#2c5a2c', 7) + path('M148 64C172 40 198 48 204 66C186 82 162 82 148 64Z', '#3f8a3f') + circle(68, 206, 40, '#9e1626') + circle(66, 202, 38, '#d2263a') + circle(54, 188, 9, '#ff9aa4') + circle(138, 220, 40, '#9e1626') + circle(136, 216, 38, '#d2263a') + circle(124, 202, 9, '#ff9aa4');
    g += path('M250 62H392V106C346 148 324 192 322 246H262C266 188 292 142 330 108H288V128H250Z', '#5e0f1a', 'transform="translate(6 7)"') + path('M250 62H392V106C346 148 324 192 322 246H262C266 188 292 142 330 108H288V128H250Z', '#fff3d2', 'stroke="#e6b422" stroke-width="7"');
    g += path('M532 48C500 52 486 86 484 134C482 176 470 194 456 212H610C596 194 584 176 582 134C580 86 566 52 534 48Z', '#8a5a10', 'transform="translate(5 6)"') + path('M532 48C500 52 486 86 484 134C482 176 470 194 456 212H610C596 194 584 176 582 134C580 86 566 52 534 48Z', '#f0be3a') + rect(446, 208, 174, 16, '#d49a24', 'rx="8"') + circle(533, 238, 17, '#b67c18') + circle(533, 44, 10, '#d49a24') + path('M506 90C500 110 500 130 498 160', 'none', 'stroke="#fff0b8" stroke-width="9" stroke-linecap="round"');
    return g + rect(210, 0, 7, 300, INK) + rect(423, 0, 7, 300, INK);
  },
  // 2.2.1: what's on the other floors, by the lobby's elevator: each with its letter on the panel
  'floor-pool'() {
    let g = rect(0, 0, 384, 576, '#1d6f8a') + rect(0, 0, 384, 300, '#f4b266') + circle(286, 206, 62, '#fff0cf');
    g += path('M0 300V214H46V182H92V300ZM108 300V196H150V300ZM300 300V232H340V204H384V300Z', '#b9633f') + rect(0, 296, 384, 12, '#fbf1da');
    for (let i = 0; i < 11; i++) g += line(`M${-20 + (i % 2) * 34} ${330 + i * 24}q24 -13 48 0t48 0t48 0t48 0t48 0t48 0t48 0t48 0t48 0`, i % 2 ? '#2f8fae' : '#57b4cb', 4);
    // the slide, coming round into the water
    g += line('M52 132C196 138 214 226 130 252C56 276 92 352 214 372', '#8c2430', 44, 'stroke-linecap="round"') + line('M52 128C196 134 214 222 130 248C56 272 92 348 214 368', '#e2483c', 38, 'stroke-linecap="round"') + line('M52 121C190 127 205 216 126 242C52 266 92 340 214 360', '#ff8a6b', 9, 'stroke-linecap="round"');
    for (const [x, y, r] of [[226, 362, 13], [250, 346, 9], [246, 378, 10], [272, 368, 7], [232, 334, 7]]) g += circle(x, y, r, '#eaf8fb');
    // a ring on the water
    g += `<g transform="translate(262 452) scale(1 .46)">${circle(0, 12, 74, '#0f5066')}${circle(0, 0, 74, '#fbf1da')}${[0, 2, 4, 6].map((k) => slice(0, 0, 32, 74, (k / 8) * TAU, ((k + 1) / 8) * TAU, '#e2483c')).join('')}${circle(0, 0, 32, '#2a86a3')}</g>`;
    return poster('none', g, 'Pool Deck', 'FLOOR P  ·  SWIM, SLIDE, DIVE', { size: 54, titleInk: '#5c1f2a', ink: '#fbf1da' });
  },
  'floor-golf'() {
    let g = rect(0, 0, 384, 576, '#3a2352') + rect(0, 150, 384, 120, '#6d3462') + rect(0, 210, 384, 110, '#c2607a') + rect(0, 262, 384, 60, '#f0a273');
    g += path('M0 322V284L54 250L96 284L140 262L190 300H384V322Z', '#4a2a55');
    // the windmill
    g += path('M206 372L222 214H282L298 372Z', '#f3ead4') + path('M206 372L222 214H238L230 372Z', '#d9ccb0') + path('M212 216L252 172L292 216Z', '#d9503f') + path('M238 372V338A14 14 0 0 1 266 338V372Z', '#2a1c36');
    for (let i = 0; i < 4; i++) g += `<g transform="rotate(${20 + i * 90} 252 216)">${rect(249, 110, 6, 106, '#7b4a2c')}${rect(255, 114, 26, 78, '#fff6e0', 'stroke="#7b4a2c" stroke-width="2"')}</g>`;
    g += circle(252, 216, 9, '#7b4a2c');
    g += path('M0 372H384V576H0Z', '#2d8a4c') + path('M-10 452Q120 388 262 400T400 372V576H-10Z', '#37a05a') + path('M96 576Q150 470 250 372H258Q226 480 262 576Z', '#48b568');
    g += `<g transform="translate(120 470) scale(1 .42)">${circle(0, 0, 30, '#173f26')}</g>` + line('M120 470V330', '#f3ead4', 5) + path('M122 332L186 352L122 374Z', '#e2483c');
    g += circle(218, 487, 15, '#17472a', 'opacity=".5"') + circle(214, 478, 16, '#fbf7ea') + circle(209, 473, 5, '#fff');
    return poster('none', g, 'Lucky Links', 'FLOOR M  ·  NINE HOLES OF MINI GOLF', { size: 49, footSize: 18 });
  },
  'floor-lanes'() {
    let g = rect(0, 0, 384, 576, '#1a1440') + rays(192, 300, 22, 620, '#241b57', 0.07);
    g += path('M122 250H262L352 576H32Z', '#c98d4e') + [0, 1, 2, 3, 4, 5, 6].map((i) => line(`M${122 + i * 20} 250L${32 + i * 45.7} 576`, '#a9713a', 1.6)).join('');
    for (let i = -2; i <= 2; i++) g += path(`M${192 + i * 30} ${410 + Math.abs(i) * 16}l9 20h-18Z`, '#6a3f20');
    const pin = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${path('M-9 -92C-20 -78 -11 -60 -12 -46C-14 -30 -24 -20 -22 2C-21 20 -14 30 -11 34H11C14 30 21 20 22 2C24 -20 14 -30 12 -46C11 -60 20 -78 9 -92C4 -98 -4 -98 -9 -92Z', '#f7f1e2', 'stroke="#b9a98a" stroke-width="2"')}${rect(-12.4, -56, 24.8, 6, '#d8323c')}${rect(-12, -46, 24, 5, '#d8323c')}</g>`;
    g += pin(192, 206, 0.86) + pin(152, 216, 0.95) + pin(232, 216, 0.95) + pin(112, 230, 1.06) + pin(192, 230, 1.06) + pin(272, 230, 1.06);
    g += circle(252, 424, 62, '#0c0a22', 'opacity=".45"') + circle(244, 412, 62, '#6a3cd6') + path('M192 380A62 62 0 0 1 270 356A74 74 0 0 0 192 380Z', '#a98aff') + circle(226, 392, 9, '#1a1440') + circle(250, 386, 9, '#1a1440') + circle(242, 412, 10, '#1a1440');
    g += rect(0, 508, 384, 68, '#1a1440');
    return poster('none', g, 'Lucky Lanes', 'FLOOR L  ·  BOWLING, POOL, ARCADE', { size: 48, footSize: 19 });
  },
  'floor-karts'() {
    let g = rect(0, 0, 384, 576, '#15181d');
    g += path('M-10 300L394 176V250L-10 388Z', '#c8f23c') + path('M-10 404L394 266V300L-10 446Z', '#f26a2b');
    for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) g += rect(i * 32, 116 + k * 24, 32, 24, '#eeeeea');
    // the kart, head on
    g += `<g transform="translate(192 424)">${path('M-150 60Q0 88 150 60L140 78Q0 104 -140 78Z', '#000', 'opacity=".5"')}`;
    for (const s of [-1, 1]) g += rect(s * 122 - 30, -32, 60, 96, '#0a0b0d', 'rx="16"') + rect(s * 122 - 15, -18, 30, 68, '#c9ccd1', 'rx="9"');
    g += path('M-104 44L-78 -18H78L104 44Z', '#f26a2b') + path('M-92 62Q0 84 92 62V32Q0 54 -92 32Z', '#22262d') + path('M-58 -18L-38 -74H38L58 -18Z', '#22262d') + rect(-44, -24, 88, 56, '#f7f4ea', 'rx="6"') + text('7', 0, 22, 54, '#15181d', { font: 'Rubik', weight: 900, track: 0 });
    g += path('M-46 -70Q-50 -148 0 -152Q50 -148 46 -70Q0 -52 -46 -70Z', '#f7f4ea', 'stroke="#15181d" stroke-width="5"') + path('M-41 -96Q0 -116 41 -96L38 -72Q0 -60 -38 -72Z', '#11151b') + path('M-30 -96Q-8 -104 6 -104L-6 -72Q-22 -72 -30 -76Z', '#4d6a86') + path('M-7 -150H7V-112H-7Z', '#f26a2b') + '</g>';
    return poster('none', g, 'The Speedway', 'FLOOR B  ·  INDOOR KARTING', { size: 41, ty: 80, footSize: 20 });
  },
};

const svg = Object.entries(PICS).map(([name, [x, y, w, h]]) => {
  if (!DRAW[name]) throw new Error(`nobody draws "${name}"`);
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" overflow="hidden">${DRAW[name]()}</svg>`;
});
const html = `<style>${FONTS.map(([f, file]) => `@font-face{font-family:${f};src:url(${font(file)});font-weight:100 900}`).join('')}*{margin:0}body{background:#4a4236}</style>${FONTS.map(([f]) => `<i style="font-family:${f};position:absolute;opacity:0">Aa</i>`).join('')}<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.w}" height="${SHEET.h}" style="display:block">${svg.join('')}</svg>`;

const browser = await chromium.launch({ channel: process.env.CHANNEL ?? 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: SHEET.w, height: SHEET.h } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
const png = await page.screenshot({ type: 'png' });
await browser.close();

// printed on paper: a grain over all of it, and blacks no blacker than ink
const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const r = rng(77);
for (let i = 0; i < data.length; i += info.channels) {
  const g = (r() + r() - 1) * 7;
  for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, 10 + data[i + k] * 0.945 + g));
}
const sheet = () => sharp(data, { raw: info });
if (process.argv[2]) await sheet().png().toFile(process.argv[2]);
else {
  const OUT = 'client/public/assets/textures';
  for (const [file, w, q] of [['wall-art', SHEET.w, 78], ['wall-art-low', SHEET.w / 2, 72]]) {
    const { size } = await sheet().resize(w).webp({ quality: q, effort: 6, smartSubsample: true }).toFile(`${OUT}/${file}.webp`);
    console.log(`${file}.webp ${Math.round(size / 1024)} KB`);
  }
}
