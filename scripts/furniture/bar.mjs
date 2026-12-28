// What stands on the bar: eight bottles, each its own shape, glass and label, and the glasses.
// Real sizes in metres. The labels are drawn here too (made-up houses, no real brand).

import sharp from 'sharp';
import { Piece, Soup, lathe, lerp, loft, rectPlan } from './kit.mjs';
import { linear } from './green.mjs';

const pick = (d, hi, lo) => (d ? hi : lo);

/** The label sheet: 4 by 2 cells. */
const CELL = (k) => ({ u: (k % 4) / 4, v: Math.floor(k / 4) / 2, w: 1 / 4, h: 1 / 2 });

const LABELS = [
  { bg: '#efe6d0', ink: '#3a1418', trim: '#8a6a2a', top: 'GRAND VIN', name: 'Château', name2: 'Merlange', foot: '1998', art: 'house' },
  { bg: '#f4f1e6', ink: '#26402c', trim: '#a08a3a', top: 'BLANC DE BLANCS', name: 'Clos', name2: 'du Vallon', foot: 'WHITE WINE', art: 'leaf' },
  { bg: '#16365c', ink: '#eef4fa', trim: '#b9cfe4', top: 'TRIPLE DISTILLED', name: 'NORTH', name2: 'LIGHT', foot: 'VODKA', art: 'star' },
  { bg: '#1c1712', ink: '#e8cf94', trim: '#b98d3c', top: 'SMALL BATCH', name: 'Old', name2: 'Harbor', foot: 'STRAIGHT BOURBON', art: 'anchor' },
  { bg: '#6a1420', ink: '#f4e2b6', trim: '#d8b45a', top: 'V · S · O · P', name: 'St. Auber', name2: '', foot: 'COGNAC', art: 'crown' },
  { bg: '#dfeee9', ink: '#17464a', trim: '#5a9a96', top: 'BOTANICAL', name: 'Juniper', name2: '& Rye', foot: 'LONDON DRY GIN', art: 'leaf' },
  { bg: '#e6c24a', ink: '#3a2208', trim: '#7a4a12', top: 'LIQUORE', name: 'Villa', name2: 'Rosata', foot: 'AMARO DOLCE', art: 'sun' },
  { bg: '#e9dcc0', ink: '#1a1a1a', trim: '#a8231c', top: 'AGED 12 YEARS', name: 'BLACK', name2: 'HERON', foot: 'CARIBBEAN RUM', art: 'sun' },
];

const ART = {
  house: (c) => `<path d="M88 66h80v-22l-14-10v-10l-10 8-16-14-16 14-10-8v10l-14 10z M100 66v-12h10v12 M146 66v-12h10v12 M122 66v-16h12v16" fill="none" stroke="${c}" stroke-width="2.4"/>`,
  leaf: (c) => `<path d="M128 70c-26-8-30-32-22-50 20 4 30 26 22 50z M128 70c26-8 30-32 22-50-20 4-30 26-22 50z M128 72v-46" fill="none" stroke="${c}" stroke-width="2.6"/>`,
  star: (c) => `<path d="M128 14l6 21 21 6-21 6-6 21-6-21-21-6 21-6z" fill="${c}"/>`,
  anchor: (c) => `<path d="M128 20v48 M114 32h28 M102 50c2 14 12 20 26 20s24-6 26-20" fill="none" stroke="${c}" stroke-width="4"/><circle cx="128" cy="18" r="6" fill="none" stroke="${c}" stroke-width="3"/>`,
  crown: (c) => `<path d="M98 64l-8-34 20 14 18-26 18 26 20-14-8 34z" fill="${c}"/>`,
  sun: (c) => `<circle cx="128" cy="42" r="13" fill="${c}"/>${Array.from({ length: 12 }, (_, k) => `<path d="M128 22v-9" stroke="${c}" stroke-width="3" transform="rotate(${k * 30} 128 42)"/>`).join('')}`,
};

/** The sheet as an image, 1024 by 512. */
export function labelSheet() {
  const cells = LABELS.map((l, k) => {
    const c = CELL(k);
    const size = Math.max(l.name.length, l.name2.length) > 7 ? 40 : 48;
    const serif = 'font-family="Georgia, Times New Roman, serif"';
    return `<g transform="translate(${c.u * 1024} ${c.v * 512})">
      <rect width="256" height="256" fill="${l.bg}"/>
      <rect x="9" y="9" width="238" height="238" fill="none" stroke="${l.trim}" stroke-width="4"/>
      <rect x="16" y="16" width="224" height="224" fill="none" stroke="${l.trim}" stroke-width="1.2"/>
      <g transform="translate(0 14)">${ART[l.art](l.trim)}</g>
      <text x="128" y="106" ${serif} font-size="15" letter-spacing="3" text-anchor="middle" fill="${l.ink}">${l.top}</text>
      <text x="128" y="${l.name2 ? 148 : 166}" ${serif} font-size="${size}" font-weight="bold" text-anchor="middle" fill="${l.ink}">${l.name}</text>
      ${l.name2 ? `<text x="128" y="190" ${serif} font-size="${size}" font-weight="bold" text-anchor="middle" fill="${l.ink}">${l.name2.replace('&', '&amp;')}</text>` : ''}
      <path d="M56 206h144" stroke="${l.trim}" stroke-width="2"/>
      <text x="128" y="226" ${serif} font-size="15" letter-spacing="2" text-anchor="middle" fill="${l.ink}">${l.foot}</text>
    </g>`;
  });
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512">${cells.join('')}</svg>`));
}

/** A paper label round a bottle's front: `round` radians of it at radius r, from y0 to y1. */
function label(k, r, y0, y1, round, seg) {
  const c = CELL(k);
  const s = new Soup();
  s.crease = 80;
  const at = (i, y) => {
    const a = (i / seg - 0.5) * round;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const inset = 0.004;
  const uv = (i, v) => [c.u + inset + (i / seg) * (c.w - 2 * inset), c.v + inset * 2 + (1 - v) * (c.h - 4 * inset)];
  for (let i = 0; i < seg; i++) s.quad(at(i, y0), at(i + 1, y0), at(i + 1, y1), at(i, y1), uv(i, 0), uv(i + 1, 0), uv(i + 1, 1), uv(i, 1));
  return s;
}

const smoothSide = { crease: 60 };

/**
 * A round bottle: `body` its profile in glass, `cap` the capsule or stopper's, `glass` its colour
 * filled. A clear one is a see-through shell with its drink inside, up to `fill`.
 */
function round(name, d, { glass, clear = null, body, low, cap, capColor, fill = 0, tag }) {
  const out = new Piece(name);
  const seg = pick(d, 16, 7);
  const shape = lathe(d ? body : low, seg, smoothSide);
  if (clear) {
    out.add('bottle-clear', shape.paint(() => linear(clear)));
    if (d && fill) {
      const inner = body.filter(([, y]) => y < fill).map(([r, y]) => [Math.max(0, r - 0.0035), y + 0.004]);
      const last = inner[inner.length - 1];
      out.add('drink', lathe([...inner, [last[0], fill], [0, fill]], 12, smoothSide).paint(() => linear(glass)));
    }
  } else {
    // darker where the wine is deepest, the empty neck lighter
    const [a, b] = [linear(glass), linear(glass).map((v) => Math.min(1, v * 2.4 + 0.004))];
    const top = body[body.length - 1][1];
    out.add('bottle', shape.paint(([, y]) => a.map((v, i) => lerp(v, b[i], y > top * 0.72 ? 1 : 0.15))));
  }
  // (on Low the cap goes with the glass: a draw call less)
  out.add(d ? 'cap' : 'bottle', lathe(cap, pick(d, 16, 6), { crease: 50 }).paint(() => linear(capColor)));
  if (tag) out.add('label', label(tag.k, tag.r + 0.0006, tag.y0, tag.y1, tag.round ?? 2.7, pick(d, 9, 4)));
  return out.shade({ reach: 0.06, rays: pick(d, 40, 24), least: 0.55, floor: true, skip: ['bottle-clear', 'drink'] });
}

const cork = (y, r, h, brim = 0) => [[r - 0.001, y - 0.004], [r, y - 0.003], [r + brim, y], [r + brim, y + h - 0.002], [r + brim - 0.002, y + h], [0, y + h]];

export const BOTTLES = {
  'bottle-red': (d, n) => round(n, d, {
    glass: '#0b1409',
    body: [[0.03, 0], [0.036, 0.002], [0.0375, 0.006], [0.0375, 0.182], [0.036, 0.194], [0.031, 0.205], [0.0225, 0.216], [0.0162, 0.228], [0.0145, 0.242], [0.014, 0.27]],
    low: [[0.036, 0], [0.0375, 0.19], [0.0155, 0.228], [0.014, 0.27]],
    cap: [[0.0148, 0.236], [0.0153, 0.238], [0.0153, 0.284], [0.0165, 0.285], [0.0165, 0.297], [0.0145, 0.3], [0, 0.3]], capColor: '#5a0d18',
    tag: { k: 0, r: 0.0375, y0: 0.06, y1: 0.15, round: 2.5 },
  }),
  'bottle-white': (d, n) => round(n, d, {
    glass: '#4b5518',
    body: [[0.032, 0], [0.039, 0.002], [0.0405, 0.007], [0.0405, 0.142], [0.038, 0.165], [0.031, 0.19], [0.0225, 0.212], [0.0165, 0.232], [0.0145, 0.25], [0.014, 0.27]],
    low: [[0.039, 0], [0.0405, 0.145], [0.0165, 0.232], [0.014, 0.27]],
    cap: [[0.0148, 0.244], [0.0153, 0.246], [0.0153, 0.284], [0.0165, 0.285], [0.0165, 0.297], [0.0145, 0.3], [0, 0.3]], capColor: '#b8923e',
    tag: { k: 1, r: 0.0405, y0: 0.045, y1: 0.128, round: 2.3 },
  }),
  'bottle-tall': (d, n) => round(n, d, {
    glass: '#dfeaf2', clear: '#dcecf6', fill: 0,
    body: [[0.028, 0], [0.034, 0.002], [0.0355, 0.008], [0.0345, 0.12], [0.0355, 0.245], [0.034, 0.258], [0.026, 0.268], [0.0165, 0.276], [0.0145, 0.288], [0.0145, 0.312]],
    low: [[0.034, 0], [0.0355, 0.25], [0.0145, 0.278], [0.0145, 0.312]],
    cap: cork(0.312, 0.0155, 0.028, 0.0015), capColor: '#c8ccd2',
    tag: { k: 2, r: 0.0352, y0: 0.075, y1: 0.185, round: 2.9 },
  }),
  'bottle-gin': (d, n) => round(n, d, {
    glass: '#8fc6c0', clear: '#a9dcd6', fill: 0,
    body: [[0.036, 0], [0.043, 0.003], [0.045, 0.01], [0.045, 0.13], [0.044, 0.146], [0.036, 0.16], [0.022, 0.17], [0.017, 0.178], [0.0165, 0.205], [0.019, 0.207], [0.019, 0.214]],
    low: [[0.043, 0], [0.045, 0.14], [0.017, 0.176], [0.0165, 0.214]],
    cap: cork(0.214, 0.0165, 0.034, 0.005), capColor: '#6b4426',
    tag: { k: 5, r: 0.045, y0: 0.03, y1: 0.122, round: 2.2 },
  }),
  'bottle-cognac': (d, n) => round(n, d, {
    glass: '#4c1e0a',
    body: [[0.036, 0], [0.052, 0.003], [0.061, 0.016], [0.0635, 0.036], [0.06, 0.062], [0.049, 0.088], [0.034, 0.108], [0.0225, 0.124], [0.017, 0.142], [0.0155, 0.176]],
    low: [[0.05, 0], [0.0635, 0.036], [0.034, 0.108], [0.0155, 0.176]],
    cap: [[0.0165, 0.168], [0.0175, 0.17], [0.0175, 0.182], [0.0215, 0.184], [0.024, 0.194], [0.0225, 0.206], [0.013, 0.214], [0, 0.216]], capColor: '#7d5a1c',
    tag: { k: 4, r: 0.0628, y0: 0.022, y1: 0.05, round: 1.15 },
  }),
  'bottle-liqueur': (d, n) => round(n, d, {
    glass: '#5e2408',
    body: [[0.03, 0], [0.036, 0.003], [0.0375, 0.01], [0.036, 0.09], [0.0315, 0.15], [0.0255, 0.196], [0.018, 0.232], [0.0145, 0.256], [0.014, 0.28], [0.0165, 0.283], [0.0165, 0.291]],
    low: [[0.036, 0], [0.036, 0.09], [0.0255, 0.196], [0.0145, 0.28]],
    cap: cork(0.29, 0.015, 0.022, 0.003), capColor: '#8f1a14',
    tag: { k: 6, r: 0.0368, y0: 0.04, y1: 0.112, round: 2.4 },
  }),
  'bottle-rum': (d, n) => round(n, d, {
    glass: '#2a0f05',
    body: [[0.034, 0], [0.041, 0.003], [0.0425, 0.009], [0.0425, 0.14], [0.041, 0.155], [0.034, 0.168], [0.024, 0.176], [0.018, 0.186], [0.0185, 0.215], [0.0165, 0.235], [0.0155, 0.25]],
    low: [[0.041, 0], [0.0425, 0.148], [0.018, 0.182], [0.0155, 0.25]],
    cap: cork(0.248, 0.0168, 0.027, 0.0015), capColor: '#1a1512',
    tag: { k: 7, r: 0.0425, y0: 0.032, y1: 0.126, round: 2.4 },
  }),
  'bottle-whisky': (d, n) => {
    // a square decanter of a bottle: eased corners, its label on the flat of its front
    const out = new Piece(n);
    const plan = rectPlan(0.078, 0.078, 0.014, pick(d, 3, 1), 1);
    const amber = linear('#7a3208');
    const pale = linear('#c07a34');
    out.add('bottle', loft(plan, d ? [[0.004, 0], [0, 0.005], [0, 0.142], [0.004, 0.153], [0.015, 0.163]] : [[0, 0], [0, 0.146], [0.015, 0.163]], { crown: (k) => k * 0.008, rings: 1, crease: 38 }).paint(([, y]) => amber.map((v, i) => lerp(v, pale[i], y > 0.14 ? 0.6 : 0.1))));
    out.add('bottle', lathe([[0.024, 0.164], [0.0185, 0.172], [0.0165, 0.18], [0.0165, 0.204]], pick(d, 12, 6), smoothSide).paint(() => pale));
    out.add(d ? 'cap' : 'bottle', lathe(cork(0.204, 0.0165, 0.032, 0.0035), pick(d, 12, 6)).paint(() => linear('#17120e')));
    const c = CELL(3);
    const [w, y0, y1, z] = [0.031, 0.022, 0.125, 0.0396];
    out.add('label', new Soup().quad([-w, y0, z], [w, y0, z], [w, y1, z], [-w, y1, z], [c.u + 0.002, c.v + c.h - 0.004], [c.u + c.w - 0.002, c.v + c.h - 0.004], [c.u + c.w - 0.002, c.v + 0.004], [c.u + 0.002, c.v + 0.004]));
    return out.shade({ reach: 0.06, rays: pick(d, 40, 24), least: 0.55 });
  },
};

// --- glasses ---------------------------------------------------------------------------------------

/** A stemmed or straight glass: one see-through skin, outside and in, and the drink in it. */
function glass(name, d, { skin, low, drink, color, extra }) {
  const out = new Piece(name);
  const seg = pick(d, 20, 9);
  out.add('glass-clear', lathe(d ? skin : low, seg, { crease: 50 }));
  out.add('drink', lathe(drink, seg, { crease: 40 }).paint(() => linear(color)));
  if (extra && d) extra(out);
  return out;
}

const ball = (r, x, y, z, seg = 8) => lathe(Array.from({ length: 7 }, (_, k) => [Math.sin((k / 6) * Math.PI) * r, -Math.cos((k / 6) * Math.PI) * r]), seg, { crease: 80 }).at({ x, y, z });

export const GLASSES = {
  /** A martini glass, rose pink, a cherry on its pick. */
  'glass-cocktail': (d, n) => glass(n, d, {
    skin: [[0.036, 0], [0.0365, 0.0015], [0.028, 0.004], [0.01, 0.0065], [0.0042, 0.012], [0.0034, 0.03], [0.0034, 0.085], [0.0055, 0.095], [0.03, 0.128], [0.0555, 0.1685], [0.0565, 0.17], [0.0545, 0.169], [0.029, 0.1295], [0.003, 0.097]],
    low: [[0.036, 0], [0.01, 0.0065], [0.0036, 0.02], [0.0036, 0.09], [0.0555, 0.17]],
    drink: [[0, 0.0985], [0.0285, 0.131], [0.0465, 0.158], [0, 0.158]], color: '#d8506a',
    extra: (o) => o.add('drink', ball(0.0085, 0.021, 0.153, 0.006).paint(() => linear('#7a0612'))).add('drink', lathe([[0.0009, -0.05], [0.0009, 0.05]], 4).at({ x: 0.031, y: 0.158, z: 0.009, rz: -0.95 }).paint(() => linear('#c8b080'))),
  }),
  /** Whisky over ice in a cut tumbler. */
  'glass-rocks': (d, n) => glass(n, d, {
    skin: [[0.03, 0], [0.036, 0.0015], [0.0375, 0.005], [0.041, 0.09], [0.0395, 0.0905], [0.0365, 0.014], [0, 0.012]],
    low: [[0.036, 0], [0.041, 0.09]],
    drink: [[0, 0.013], [0.0355, 0.014], [0.0375, 0.045], [0, 0.045]], color: '#b0600f',
  }),
  /** A glass of red. */
  'glass-wine': (d, n) => glass(n, d, {
    skin: [[0.034, 0], [0.0345, 0.0015], [0.026, 0.0035], [0.008, 0.006], [0.0038, 0.012], [0.0034, 0.03], [0.0034, 0.075], [0.007, 0.083], [0.027, 0.099], [0.0385, 0.122], [0.0395, 0.142], [0.035, 0.172], [0.0305, 0.195], [0.0297, 0.195], [0.034, 0.172], [0.0385, 0.142], [0.0375, 0.122], [0.026, 0.1005], [0, 0.0865]],
    low: [[0.034, 0], [0.0036, 0.012], [0.0036, 0.078], [0.036, 0.115], [0.0395, 0.142], [0.0305, 0.195]],
    drink: [[0, 0.088], [0.0255, 0.102], [0.0368, 0.123], [0.0375, 0.131], [0, 0.131]], color: '#4a0410',
  }),
};
