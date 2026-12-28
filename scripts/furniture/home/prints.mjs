// Everything printed in the apartments on one sheet, 2048 square: the spines of eighty-four books,
// the pinball's playfield and backglass, the arcade cabinet's art, the air hockey rink, the
// jukebox's titles, monitors, dials and pool balls' numbers. All drawn here; every name on it is
// made up.

import sharp from 'sharp';
import { rng } from '../kit.mjs';

export const SHEET = 2048;
const S = SHEET;

const BOX = {
  playfield: [0, 640, 512, 1024],
  rink: [512, 640, 512, 1024],
  backglass: [1024, 640, 512, 512],
  marquee: [1536, 640, 512, 160],
  screen: [1536, 800, 512, 384],
  cabside: [1024, 1152, 512, 512],
  pinside: [1536, 1184, 512, 240],
  titles: [1536, 1424, 512, 240],
  mon0: [0, 1664, 320, 192],
  mon1: [320, 1664, 320, 192],
  mon2: [640, 1664, 320, 192],
  dial: [960, 1664, 192, 192],
  gauge: [1152, 1664, 192, 192],
  keys: [1344, 1664, 480, 160],
  oven: [1344, 1824, 240, 64],
  plaque: [1584, 1824, 240, 64],
  hob: [640, 1856, 320, 192],
  balls: [960, 1888, 768, 48],
  jukefront: [960, 1936, 384, 112],
  cards: [1344, 1936, 384, 112],
  tablet: [1824, 1664, 224, 144],
  clock: [1728, 1888, 112, 112],
  signature: [1824, 1808, 224, 64],
};
/** A cell of the sheet as [u0, v0, u1, v1] (v down), a hair inside its edges. */
export const print = (name, i = 0, n = 1) => {
  const [x, y, w, h] = BOX[name];
  const e = 1.5;
  return [(x + (w / n) * i + e) / S, (y + e) / S, (x + (w / n) * (i + 1) - e) / S, (y + h - e) / S];
};
export const SPINES = 84;
/** Book `k`'s spine (0-41 old leather, 42-83 cloth and paper). */
export const spine = (k) => {
  const [x, y] = [(k % 42) * 48, Math.floor(k / 42) * 320];
  return [(x + 1.5) / S, (y + 2) / S, (x + 46.5) / S, (y + 318) / S];
};
/** The front of cloth book `k` (0-4). */
export const cover = (k) => [(k * 128 + 2) / S, 1858 / S, (k * 128 + 126) / S, 2046 / S];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const serif = 'font-family="Georgia, Times New Roman, serif"';
const sans = 'font-family="Bahnschrift, Arial, sans-serif"';
const heavy = 'font-family="Impact, Arial Black, sans-serif"';

const OLD = ['HOMER', 'VIRGIL', 'DANTE', 'MILTON', 'POPE', 'SWIFT', 'STERNE', 'KEATS', 'BYRON', 'SHELLEY', 'GIBBON', 'HUME', 'OVID', 'PLATO', 'LIVY', 'TACITUS', 'BURNS', 'DONNE', 'BLAKE', 'MARVELL', 'COWPER'];
const NEW = ['The Long Count', 'Night Harbor', 'Dealer’s Choice', 'Salt & Iron', 'A House of Rain', 'The Ninth Card', 'Winter Light', 'Modern Rooms', 'Desert Gardens', 'The Quiet Table', 'Blue Hour', 'Probability', 'Small Fires', 'Atlas of Coasts', 'The Glass Orchard', 'Odds & Ends', 'High Water', 'Marble', 'On Colour', 'The Last Ferry', 'Paper Moons'];

function spines() {
  const rnd = rng(88);
  const out = [];
  const hides = ['#4a1a14', '#26331f', '#1e2a44', '#3b2412', '#5a2c14', '#2a1a1c', '#6a3a1a', '#14302c', '#402038'];
  for (let k = 0; k < 42; k++) {
    const x = k * 48;
    const c = hides[Math.floor(rnd() * hides.length)];
    const gold = rnd() < 0.8 ? '#c79a4a' : '#d8c08a';
    const bands = [48, 104, 160, 216, 272];
    const label = hides[Math.floor(rnd() * hides.length)];
    const name = OLD[k % OLD.length];
    out.push(`<g transform="translate(${x} 0)"><rect width="48" height="320" fill="${c}"/>`);
    for (let i = 0; i < 60; i++) out.push(`<rect x="${(rnd() * 48).toFixed(1)}" y="${(rnd() * 320).toFixed(1)}" width="${(1 + rnd() * 5).toFixed(1)}" height="${(1 + rnd() * 7).toFixed(1)}" fill="${rnd() < 0.6 ? '#000' : '#e0b080'}" opacity="${(0.05 + rnd() * 0.1).toFixed(2)}"/>`);
    for (const b of bands) out.push(`<rect y="${b - 4}" width="48" height="8" fill="#fff" opacity=".12"/><rect y="${b + 3}" width="48" height="3" fill="#000" opacity=".35"/><rect y="${b - 6}" width="48" height="1.4" fill="${gold}"/><rect y="${b + 7}" width="48" height="1.4" fill="${gold}"/>`);
    out.push(`<rect y="58" width="48" height="38" fill="${label}"/><text x="24" y="81" ${serif} font-size="${name.length > 6 ? 9 : 11}" fill="${gold}" text-anchor="middle" font-weight="bold">${name}</text>`);
    out.push(`<text x="24" y="138" ${serif} font-size="12" fill="${gold}" text-anchor="middle">${['I', 'II', 'III', 'IV', 'V', 'VI'][k % 6]}</text>`);
    for (const y of [188, 244, 298]) out.push(rnd() < 0.5 ? `<path d="M24 ${y - 11}l7 11-7 11-7-11z M12 ${y}h-5 M36 ${y}h5" fill="none" stroke="${gold}" stroke-width="1.5"/>` : `<circle cx="24" cy="${y}" r="7" fill="none" stroke="${gold}" stroke-width="1.5"/><circle cx="24" cy="${y}" r="2.4" fill="${gold}"/><path d="M8 ${y - 10}l5 5M40 ${y - 10}l-5 5M8 ${y + 10}l5-5M40 ${y + 10}l-5-5" stroke="${gold}" stroke-width="1.3"/>`);
    out.push(`<rect y="6" width="48" height="1.6" fill="${gold}"/><rect y="312" width="48" height="1.6" fill="${gold}"/><rect width="7" height="320" fill="#000" opacity=".28"/><rect x="41" width="7" height="320" fill="#000" opacity=".28"/></g>`);
  }
  const jackets = ['#d8cfbc', '#b8452c', '#1f3a4a', '#e6e2d8', '#3a4a34', '#c79a3a', '#15161a', '#7a8a94', '#a63a4a', '#e0b8a0', '#2c5a5a', '#f0ead8'];
  for (let k = 0; k < 42; k++) {
    const c = jackets[Math.floor(rnd() * jackets.length)];
    const light = parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) > 300;
    const ink = light ? '#1c1a18' : '#f0e8d8';
    const t = NEW[k % NEW.length];
    out.push(`<g transform="translate(${k * 48} 320)"><rect width="48" height="320" fill="${c}"/>${rnd() < 0.4 ? `<rect y="${rnd() < 0.5 ? 0 : 250}" width="48" height="70" fill="${jackets[Math.floor(rnd() * jackets.length)]}"/>` : ''}
      <g transform="translate(24 ${150}) rotate(90)"><text ${k % 3 ? sans : serif} font-size="${t.length > 13 ? 20 : 24}" ${k % 2 ? 'font-weight="bold"' : ''} fill="${ink}" text-anchor="middle" dominant-baseline="central">${esc(t)}</text></g>
      <rect x="18" y="286" width="12" height="12" fill="none" stroke="${ink}" stroke-width="1.6"/><rect width="5" height="320" fill="#000" opacity=".16"/><rect x="43" width="5" height="320" fill="#000" opacity=".16"/></g>`);
  }
  for (let k = 0; k < 5; k++) {
    const c = ['#d8cfbc', '#1f3a4a', '#b8452c', '#15161a', '#3a4a34'][k];
    const ink = k ? '#f0e8d8' : '#1c1a18';
    out.push(`<g transform="translate(${k * 128} 1856)"><rect width="128" height="192" fill="${c}"/><rect x="0" width="5" height="192" fill="#000" opacity=".25"/>${[`<circle cx="66" cy="112" r="34" fill="#b8452c"/>`, `<path d="M14 150l30-46 22 28 18-20 32 38z" fill="#d8b070"/>`, `<rect x="24" y="80" width="82" height="82" fill="none" stroke="#f0e8d8" stroke-width="3"/><path d="M24 162L106 80" stroke="#f0e8d8" stroke-width="3"/>`, `<path d="M64 78l12 30 32 2-25 20 8 31-27-17-27 17 8-31-25-20 32-2z" fill="#c79a4a"/>`, `<path d="M20 120q22-30 44 0t44 0M20 140q22-30 44 0t44 0" fill="none" stroke="#e6e2d8" stroke-width="4"/>`][k]}
      <text x="66" y="44" ${serif} font-size="14" font-weight="bold" fill="${ink}" text-anchor="middle">${esc(NEW[k + 3])}</text></g>`);
  }
  return out.join('');
}

const at = (name, body, extra = '') => {
  const [x, y, w, h] = BOX[name];
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${extra}>${body(w, h)}</svg>`;
};

const bulb = (x, y, c, r = 9) => `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="${c}" opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.35}" fill="#fff" opacity=".85"/>`;
const insert = (x, y, c, r = 13) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#fff" stroke-width="2.4"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="#fff" opacity=".45"/>`;
const arrow = (x, y, c, a = 0) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0-20l13 20h-6v18h-14v-18h-6z" fill="${c}" stroke="#fff" stroke-width="2"/>`;

function playfield(w, h) {
  const rays = Array.from({ length: 24 }, (_, i) => `<path d="M256 640L${256 + Math.sin((i / 24) * 6.283) * 900} ${640 + Math.cos((i / 24) * 6.283) * 900}L${256 + Math.sin(((i + 0.5) / 24) * 6.283) * 900} ${640 + Math.cos(((i + 0.5) / 24) * 6.283) * 900}z" fill="#e2571c" opacity=".55"/>`).join('');
  const skyline = `<path d="M0 420v-60h30v-70h36v40h20v-120h34v60h26v-90h14v-40h8v40h14v130h30v-70h40v90h24v-150h36v80h30v-40h34v70h40v-60h30v80h36v-40h30v150z" fill="#1a0a34"/>`;
  const windows = Array.from({ length: 120 }, (_, i) => `<rect x="${(i * 53) % 500 + 6}" y="${300 + ((i * 37) % 110)}" width="4" height="5" fill="${i % 3 ? '#ffd76a' : '#ff6ab0'}"/>`).join('');
  return `<rect width="${w}" height="${h}" fill="#f08a24"/>${rays}
    <rect width="${w}" height="430" fill="#2a1158"/><circle cx="256" cy="420" r="150" fill="#ff5a3c"/><circle cx="256" cy="420" r="150" fill="none" stroke="#ffd24a" stroke-width="6"/>
    ${skyline}${windows}
    <path d="M0 430h512v14H0z" fill="#ffd24a"/>
    <g ${heavy} text-anchor="middle"><text x="256" y="520" font-size="74" fill="#fff6d8" stroke="#8a1020" stroke-width="10" paint-order="stroke">LUCKY</text><text x="256" y="590" font-size="74" fill="#fff6d8" stroke="#8a1020" stroke-width="10" paint-order="stroke">STRIP</text></g>
    <g transform="translate(256 720)"><circle r="96" fill="#111"/><circle r="92" fill="#8a1020"/>${Array.from({ length: 18 }, (_, i) => `<path d="M0 0L${Math.sin((i / 18) * 6.283) * 88} ${Math.cos((i / 18) * 6.283) * 88}A88 88 0 0 0 ${Math.sin(((i + 1) / 18) * 6.283) * 88} ${Math.cos(((i + 1) / 18) * 6.283) * 88}z" fill="${i === 0 ? '#1e8a3a' : i % 2 ? '#c0141e' : '#141414'}"/>`).join('')}<circle r="46" fill="#d9a53a"/><circle r="38" fill="#6a3a14"/><path d="M-34 0h68M0-34v68" stroke="#ffe08a" stroke-width="7"/></g>
    ${['#ff3a4a', '#ffd24a', '#35c0ff', '#5ae06a', '#ff62c0'].map((c, i) => insert(110 + i * 73, 846, c, 15)).join('')}
    ${[[120, 230], [256, 170], [392, 230]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="56" fill="#ffd24a"/><circle cx="${x}" cy="${y}" r="48" fill="#c0141e"/><circle cx="${x}" cy="${y}" r="30" fill="#fff"/>`).join('')}
    ${arrow(60, 560, '#35c0ff', -16)}${arrow(452, 560, '#35c0ff', 16)}${arrow(110, 640, '#ffd24a', -10)}${arrow(402, 640, '#ffd24a', 10)}
    ${[70, 100, 130].map((y, i) => insert(180 + i * 76, 88, ['#ff62c0', '#ffd24a', '#35c0ff'][i], 14)).join('')}
    <path d="M40 880l130 90M472 880l-130 90" stroke="#fff6d8" stroke-width="7"/><path d="M26 760v110M486 760v110" stroke="#fff6d8" stroke-width="7"/>
    <g ${sans} font-weight="bold" font-size="20" fill="#fff" text-anchor="middle"><text x="256" y="905">SHOOT AGAIN</text><text x="62" y="520" font-size="16">DOUBLE</text><text x="450" y="520" font-size="16">JACKPOT</text></g>
    ${insert(256, 940, '#5ae06a', 20)}`;
}

function rink(w, h) {
  const red = '#c8202c';
  const blue = '#1c4ea8';
  const dots = Array.from({ length: 17 * 34 }, (_, i) => `<circle cx="${16 + (i % 17) * 30}" cy="${17 + Math.floor(i / 17) * 30}" r="1.6" fill="#6a7480"/>`).join('');
  return `<rect width="${w}" height="${h}" fill="#eef4f8"/>
    <path d="M0 512h512" stroke="${red}" stroke-width="10"/><path d="M0 344h512M0 680h512" stroke="${blue}" stroke-width="9"/>
    <circle cx="256" cy="512" r="92" fill="none" stroke="${blue}" stroke-width="6"/><circle cx="256" cy="512" r="11" fill="${red}"/>
    <g transform="translate(256 512)" fill="${blue}" opacity=".9"><path d="M0-58l14 38 40 2-31 25 11 39L0 24l-34 22 11-39-31-25 40-2z"/></g>
    ${[[128, 200], [384, 200], [128, 824], [384, 824]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="56" fill="none" stroke="${red}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="9" fill="${red}"/>`).join('')}
    <path d="M150 0a106 106 0 0 0 212 0z" fill="#cfe4f6" stroke="${red}" stroke-width="5"/><path d="M150 1024a106 106 0 0 1 212 0z" fill="#cfe4f6" stroke="${red}" stroke-width="5"/>
    <path d="M0 78h512M0 946h512" stroke="${red}" stroke-width="4"/>${dots}`;
}

function backglass(w, h) {
  return `<defs><radialGradient id="g" cx="50%" cy="58%" r="70%"><stop offset="0" stop-color="#ffb43a"/><stop offset=".4" stop-color="#e0384a"/><stop offset="1" stop-color="#1a0838"/></radialGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/>
    ${Array.from({ length: 20 }, (_, i) => `<path d="M256 330L${256 + Math.sin((i / 20) * 6.283) * 500} ${330 + Math.cos((i / 20) * 6.283) * 500}L${256 + Math.sin(((i + 0.4) / 20) * 6.283) * 500} ${330 + Math.cos(((i + 0.4) / 20) * 6.283) * 500}z" fill="#ffe08a" opacity=".16"/>`).join('')}
    <path d="M0 420v-90h34v-50h40v70h26v-140h34v60h20v-34h10v-34h6v34h12v90h22v110h100v-150h34v-40h40v100h26v-60h44v70h34v90z" fill="#12062a"/>
    ${Array.from({ length: 90 }, (_, i) => `<rect x="${(i * 61) % 506}" y="${318 + ((i * 29) % 96)}" width="4" height="5" fill="${['#ffd76a', '#6ae0ff', '#ff7ac0'][i % 3]}"/>`).join('')}
    <g transform="translate(256 356)"><rect x="-118" y="-56" width="236" height="112" rx="12" fill="#d9a53a"/><rect x="-108" y="-46" width="216" height="92" rx="6" fill="#fff8e8"/>${[-72, 0, 72].map((x) => `<text x="${x}" y="32" ${heavy} font-size="86" fill="#c0141e" text-anchor="middle">7</text>`).join('')}<path d="M-36-46v92M36-46v92" stroke="#b8a888" stroke-width="4"/></g>
    <g ${heavy} text-anchor="middle"><text x="256" y="120" font-size="112" fill="#ffe66a" stroke="#6a0a2a" stroke-width="16" paint-order="stroke" transform="rotate(-4 256 120)">LUCKY</text><text x="270" y="222" font-size="112" fill="#fff" stroke="#c0141e" stroke-width="16" paint-order="stroke" transform="rotate(-4 270 222)">STRIP</text></g>
    ${Array.from({ length: 21 }, (_, i) => bulb(16 + i * 24, 16, i % 2 ? '#ffe08a' : '#fff6d8', 5)).join('')}
    <rect y="430" width="512" height="82" fill="#0a0612"/>${[0, 1, 2, 3].map((i) => `<rect x="${14 + i * 124}" y="444" width="112" height="44" rx="4" fill="#1a0a06"/><text x="${70 + i * 124}" y="479" font-family="Consolas, monospace" font-weight="bold" font-size="25" fill="#ff7a2a" text-anchor="middle">${['0777210', '1250000', '0098430', '0000000'][i]}</text>`).join('')}<text x="256" y="506" ${sans} font-size="14" fill="#ffd24a" text-anchor="middle">1 TO 4 CAN PLAY</text>`;
}

function marquee(w, h) {
  return `<defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a0a6a"/><stop offset=".5" stop-color="#c01a8a"/><stop offset="1" stop-color="#ff7a2a"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#m)"/>
    ${Array.from({ length: 50 }, (_, i) => `<circle cx="${(i * 97) % 512}" cy="${(i * 41) % 160}" r="${1 + (i % 3)}" fill="#fff" opacity=".8"/>`).join('')}
    <path d="M0 160L200 92h112l200 68z" fill="#10041e"/><path d="M256 92v68M225 92l-110 68M287 92l110 68" stroke="#4af0ff" stroke-width="3"/>
    <text x="256" y="104" ${heavy} font-size="92" fill="#fff36a" stroke="#160430" stroke-width="14" paint-order="stroke" text-anchor="middle" transform="skewX(-10) translate(18 0)">VOID RACER</text>`;
}
function screen(w, h) {
  return `<rect width="${w}" height="${h}" fill="#050214"/><rect width="${w}" height="190" fill="#1c0a4a"/><circle cx="256" cy="180" r="92" fill="#ff6a3a"/>${[120, 138, 154, 168, 180].map((y, i) => `<rect y="${y}" width="${w}" height="${2 + i * 1.4}" fill="#1c0a4a"/>`).join('')}
    <path d="M0 190l70-50 40 30 60-60 50 80zM512 190l-60-66-50 40-50-30-60 56z" fill="#2c1470"/><rect y="188" width="${w}" height="200" fill="#0a0428"/>
    ${Array.from({ length: 13 }, (_, i) => `<path d="M${256 + (i - 6) * 16} 188L${256 + (i - 6) * 130} 384" stroke="#d02ac0" stroke-width="2"/>`).join('')}${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${190 + 194 * (i / 9) ** 2}h512" stroke="#d02ac0" stroke-width="2"/>`).join('')}
    <g transform="translate(256 318)"><path d="M-64 26l14-34h100l14 34z" fill="#1ad0ff"/><path d="M-40-8l12-26h56l12 26z" fill="#0a3a6a"/><rect x="-60" y="4" width="26" height="10" fill="#ff3a4a"/><rect x="34" y="4" width="26" height="10" fill="#ff3a4a"/><rect x="-58" y="26" width="24" height="12" fill="#111"/><rect x="34" y="26" width="24" height="12" fill="#111"/></g>
    <g font-family="Consolas, monospace" font-weight="bold" font-size="26" fill="#fff36a"><text x="16" y="34">1UP 048200</text><text x="496" y="34" text-anchor="end" fill="#4af0ff">HI 999750</text></g><text x="256" y="250" ${heavy} font-size="34" fill="#fff" text-anchor="middle">INSERT COIN</text>`;
}
function cabside(w, h) {
  return `<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0648"/><stop offset=".55" stop-color="#7a1a8a"/><stop offset="1" stop-color="#ff6a2a"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#c)"/>
    ${Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 83) % 512}" cy="${(i * 47) % 300}" r="${1 + (i % 3)}" fill="#fff" opacity=".8"/>`).join('')}
    <circle cx="256" cy="230" r="120" fill="#ffb43a"/><path d="M0 330h512v182H0z" fill="#12042a"/>${Array.from({ length: 11 }, (_, i) => `<path d="M256 330L${(i - 5) * 190 + 256} 512" stroke="#4af0ff" stroke-width="4"/>`).join('')}${[340, 362, 394, 440].map((y) => `<path d="M0 ${y}h512" stroke="#4af0ff" stroke-width="4"/>`).join('')}
    <path d="M120 400l40-70 150-34 90 50 20 54z" fill="#e01a5a"/><path d="M180 328l120-26 54 36z" fill="#bff6ff"/><circle cx="180" cy="404" r="30" fill="#0a0a0a"/><circle cx="360" cy="404" r="30" fill="#0a0a0a"/><circle cx="180" cy="404" r="13" fill="#c8ccd2"/><circle cx="360" cy="404" r="13" fill="#c8ccd2"/><path d="M0 398h118M0 376h90M0 420h100" stroke="#fff36a" stroke-width="7"/>`;
}
const pinside = (w, h) => `<rect width="${w}" height="${h}" fill="#7a0a1e"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${i * 60 - 80} ${h}L${i * 60 + 40} 0h26L${i * 60 - 54} ${h}z" fill="#e0a02a" opacity=".5"/>`).join('')}<text x="256" y="150" ${heavy} font-size="92" fill="#ffe66a" stroke="#2a0410" stroke-width="16" paint-order="stroke" text-anchor="middle">LUCKY STRIP</text><path d="M0 14h512M0 226h512" stroke="#ffe08a" stroke-width="6"/>`;

function titles(w, h) {
  const T = [['Neon Avenue', 'The Marquees'], ['Two A.M. Blues', 'Ada Lark'], ['Lucky Number', 'Reno & the Rockets'], ['Desert Rose Radio', 'Pearl Dixon'], ['Chrome Heart', 'The Sidecars'], ['Slow Dance City', 'Johnny Vale'], ['Midnight Buffet', 'The High Rollers'], ['Satellite Girl', 'Teddy Moon'], ['Ice in the Glass', 'Marlowe'], ['Roll It Again', 'Dot & the Dice'], ['Sunset Motel', 'The Palms'], ['One More Quarter', 'Benny Cole']];
  return `<rect width="${w}" height="${h}" fill="#f0e2b8"/>${T.map(([a, b], i) => { const [x, y] = [(i % 3) * 170 + 4, Math.floor(i / 3) * 59 + 4]; return `<rect x="${x}" y="${y}" width="164" height="53" fill="#fffaf0" stroke="#b01a22" stroke-width="3"/><rect x="${x}" y="${y + 21}" width="164" height="11" fill="#b01a22"/><text x="${x + 82}" y="${y + 16}" ${sans} font-size="14" font-weight="bold" fill="#1a1a1a" text-anchor="middle">${esc(a)}</text><text x="${x + 82}" y="${y + 46}" ${sans} font-size="12" fill="#1a1a1a" text-anchor="middle">${esc(b)}</text><text x="${x + 14}" y="${y + 30}" ${sans} font-size="10" fill="#fff" text-anchor="middle">${'ABCD'[i % 4]}${(i % 9) + 1}</text>`; }).join('')}`;
}

function monitor(k, w, h) {
  const rnd = rng(40 + k);
  if (k === 1) {
    let y = 120;
    const bars = [];
    for (let i = 0; i < 44; i++) {
      const o = y;
      y = Math.max(40, Math.min(160, y + (rnd() - 0.52) * 18));
      const [a, b] = [Math.min(o, y), Math.max(o, y)];
      bars.push(`<path d="M${22 + i * 6.6} ${a - rnd() * 7}V${b + rnd() * 7}" stroke="${y < o ? '#3ae08a' : '#ff5a5a'}"/><rect x="${20 + i * 6.6}" y="${a}" width="4.4" height="${Math.max(1.5, b - a)}" fill="${y < o ? '#3ae08a' : '#ff5a5a'}"/>`);
    }
    return `<rect width="${w}" height="${h}" fill="#0a1018"/>${[40, 70, 100, 130, 160].map((v) => `<path d="M14 ${v}h292" stroke="#1c2a3a"/>`).join('')}${bars.join('')}<text x="14" y="24" ${sans} font-size="14" fill="#c8d8e8">HOUSE EDGE HOLDINGS</text><text x="306" y="24" ${sans} font-size="14" fill="#3ae08a" text-anchor="end">+2.41%</text>`;
  }
  if (k === 0) return `<rect width="${w}" height="${h}" fill="#12161e"/><rect width="70" height="${h}" fill="#1c222e"/>${Array.from({ length: 9 }, (_, i) => `<rect x="10" y="${14 + i * 18}" width="${30 + rnd() * 20}" height="6" rx="3" fill="#4a5a70"/>`).join('')}${Array.from({ length: 13 }, (_, i) => `<rect x="${84 + (i % 4) * 8}" y="${14 + i * 13}" width="${50 + rnd() * 130}" height="5" rx="2.5" fill="${['#7ab8ff', '#c8d0dc', '#ffb86a', '#8ae0a0'][i % 4]}" opacity=".85"/>`).join('')}`;
  return `<rect width="${w}" height="${h}" fill="#f0f2f4"/><rect width="${w}" height="22" fill="#20303c"/><g ${sans} font-size="11" fill="#20303c"><text x="14" y="42">Penthouse guests</text></g>${Array.from({ length: 7 }, (_, i) => `<circle cx="24" cy="${60 + i * 18}" r="6" fill="${['#c8804a', '#4a80c8', '#50a070'][i % 3]}"/><rect x="38" y="${56 + i * 18}" width="${70 + rnd() * 60}" height="6" fill="#8a96a2"/>`).join('')}<rect x="196" y="36" width="110" height="70" fill="#c8d8e4"/><path d="M196 106l34-36 24 22 20-14 32 28z" fill="#5a84a0"/>${Array.from({ length: 5 }, (_, i) => `<rect x="${200 + i * 21}" y="${180 - 20 - rnd() * 36}" width="14" height="60" fill="#e08a3a"/>`).join('')}<rect x="190" y="180" width="130" height="12" fill="#f0f2f4"/>`;
}

const ticks = (n, r0, r1, c, w, from = 0, span = 360) => Array.from({ length: n }, (_, i) => `<path d="M0 ${-r0}V${-r1}" stroke="${c}" stroke-width="${w}" transform="rotate(${from + (i / n) * span})"/>`).join('');
const dialFace = (w) => `<g transform="translate(${w / 2} ${w / 2})"><circle r="96" fill="#0c0c0e"/><circle r="92" fill="#17171a"/>${ticks(100, 88, 78, '#e8e8e8', 1.4)}${ticks(20, 88, 72, '#fff', 2.6)}${Array.from({ length: 10 }, (_, i) => `<g transform="rotate(${i * 36})"><text y="-52" font-family="Arial" font-size="19" font-weight="bold" fill="#f2f2f2" text-anchor="middle">${i * 10}</text></g>`).join('')}<circle r="38" fill="#232327"/></g>`;
const gaugeFace = (w) => `<g transform="translate(${w / 2} ${w / 2})"><circle r="96" fill="#d8d8d8"/><circle r="90" fill="#fbfaf4"/><path d="M-52 52A74 74 0 0 1 -74 0" stroke="#5ab06a" stroke-width="9" fill="none"/><path d="M60 43A74 74 0 0 1 43 60" stroke="#c8202c" stroke-width="9" fill="none"/>${ticks(28, 82, 72, '#222', 2, -135, 280)}${ticks(7, 82, 64, '#111', 4, -135, 280)}<text y="42" font-family="Arial" font-size="17" fill="#333" text-anchor="middle">bar</text><path d="M-4 14L-2-62h4L4 14z" fill="#b01a22" transform="rotate(-38)"/><circle r="9" fill="#222"/></g>`;

function keys(w, h) {
  const rows = [[14, 0], [14, 0], [13, 10], [12, 18], [8, 8]];
  return `<rect width="${w}" height="${h}" fill="#1a1b1e"/>${rows.map(([n, off], r) => Array.from({ length: n }, (_, i) => { const wide = r === 4 && i === 3; const kw = (w - 20) / 14.4; const x = 8 + off + i * kw + (r === 4 && i > 3 ? kw * 4.6 : 0); return `<rect x="${x.toFixed(1)}" y="${8 + r * 30}" width="${(wide ? kw * 5.4 : kw - 3).toFixed(1)}" height="26" rx="4" fill="#2c2e33"/><text x="${(x + kw / 2 - 1).toFixed(1)}" y="${25 + r * 30}" font-family="Arial" font-size="11" fill="#c8ccd4" text-anchor="middle">${wide ? '' : '`1234567890-=⌫QWERTYUIOP[]\\ASDFGHJKL;\'↵⇧ZXCVBNM,./⇧'[(r * 14 + i) % 52]?.replace('&', '') ?? ''}</text>`; }).join('')).join('')}`;
}

export function printSheet(size = SHEET) {
  const ballHue = ['#f4f0e4', '#e8b81a', '#1a3a9a', '#c8181e', '#4a1a6a', '#e0641a', '#0f6a3a', '#6a1016', '#111111', '#e8b81a', '#1a3a9a', '#c8181e', '#4a1a6a', '#e0641a', '#0f6a3a', '#6a1016'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><rect width="${S}" height="${S}" fill="#777"/>
    ${spines()}
    ${at('playfield', playfield)}${at('rink', rink)}${at('backglass', backglass)}${at('marquee', marquee)}${at('screen', screen)}${at('cabside', cabside)}${at('pinside', pinside)}${at('titles', titles)}
    ${[0, 1, 2].map((k) => at(`mon${k}`, (w, h) => monitor(k, w, h))).join('')}
    ${at('dial', dialFace)}${at('gauge', gaugeFace)}${at('keys', keys)}
    ${at('oven', (w, h) => `<rect width="${w}" height="${h}" fill="#07080a"/><text x="120" y="45" font-family="Consolas, monospace" font-weight="bold" font-size="40" fill="#8ad8ff" text-anchor="middle">20:45</text><g fill="#5a6a74"><circle cx="24" cy="32" r="7"/><circle cx="216" cy="32" r="7"/></g>`)}
    ${at('plaque', (w, h) => `<rect width="${w}" height="${h}" fill="#b88a3a"/><rect x="4" y="4" width="${w - 8}" height="${h - 8}" fill="none" stroke="#5a3a10" stroke-width="2"/><text x="120" y="29" ${serif} font-size="20" font-weight="bold" fill="#3a2208" text-anchor="middle">CHAMPION</text><text x="120" y="50" ${serif} font-size="14" fill="#3a2208" text-anchor="middle">High Stakes Invitational</text>`)}
    ${at('hob', (w, h) => `<rect width="${w}" height="${h}" fill="#08090b"/><g fill="none" stroke="#8a9098" stroke-width="2"><circle cx="82" cy="58" r="42"/><circle cx="238" cy="58" r="42"/><circle cx="82" cy="138" r="34"/><circle cx="238" cy="138" r="42"/><circle cx="160" cy="98" r="22"/></g><g fill="#8a9098">${Array.from({ length: 11 }, (_, i) => `<circle cx="${70 + i * 18}" cy="183" r="2.2"/>`).join('')}</g><text x="160" y="187" ${sans} font-size="0"></text>`)}
    ${at('balls', () => ballHue.map((c, i) => `<g transform="translate(${i * 48} 0)"><rect width="48" height="48" fill="${i > 8 ? '#f4f0e4' : c}"/>${i ? `<circle cx="24" cy="24" r="15" fill="#f8f5ea"/><text x="24" y="31" font-family="Arial" font-size="19" font-weight="bold" fill="#111" text-anchor="middle">${i}</text>` : ''}</g>`).join(''))}
    ${at('jukefront', (w, h) => `<rect width="${w}" height="${h}" fill="#8a1020"/>${Array.from({ length: 13 }, (_, i) => `<path d="M192 130L${192 + (i - 6) * 46} -10h20L200 130z" fill="#e8b83a" opacity=".8"/>`).join('')}<text x="192" y="74" ${heavy} font-size="58" fill="#fff" stroke="#3a0410" stroke-width="9" paint-order="stroke" text-anchor="middle">STARLITE</text>`)}
    ${at('cards', (w, h) => ['A♠', 'K♥', 'Q♠', 'J♥', '10♠'].map((c, i) => `<g transform="translate(${i * 76.8} 0)"><rect width="76.8" height="${h}" fill="#fbfaf6"/><text x="38" y="66" ${serif} font-size="36" font-weight="bold" text-anchor="middle" fill="${c.includes('♥') ? '#b8141e' : '#141414'}">${c}</text></g>`).join(''))}
    ${at('tablet', (w, h) => `<defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10304a"/><stop offset="1" stop-color="#3a1a4a"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#t)"/><text x="14" y="36" ${sans} font-size="26" fill="#fff">Home</text><text x="210" y="34" ${sans} font-size="18" fill="#c8dcf0" text-anchor="end">21°</text>${Array.from({ length: 8 }, (_, i) => `<rect x="${14 + (i % 4) * 50}" y="${50 + Math.floor(i / 4) * 44}" width="44" height="38" rx="8" fill="#fff" opacity="${i % 3 ? 0.18 : 0.75}"/>`).join('')}`)}
    ${at('clock', (w) => `<g transform="translate(${w / 2} ${w / 2})"><circle r="56" fill="#f6f0dc"/>${ticks(12, 50, 40, '#1a1a1a', 3.4)}<path d="M0 4V-26" stroke="#111" stroke-width="4" transform="rotate(300)"/><path d="M0 6V-40" stroke="#111" stroke-width="2.6" transform="rotate(48)"/><circle r="4" fill="#111"/></g>`)}
    ${at('signature', (w, h) => `<rect width="${w}" height="${h}" fill="#777"/>`)}
  </svg>`;
  return sharp(Buffer.from(svg)).resize(size, size, { kernel: 'lanczos3' }).removeAlpha();
}
