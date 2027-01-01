// The pictures on the casino's walls: where each one is in their sheet (assets/textures/wall-art.webp,
// and wall-art-low.webp at a quarter of the size), drawn by scripts/wall-art.mjs. Pixels of the
// full-size sheet: x, y, width, height.

export const SHEET = { w: 4096, h: 2628 };

const P = [384, 576] as const;
const L = [864, 576] as const;
const W = [640, 300] as const;
type Rect = readonly [number, number, number, number];
const row = <K extends string>(names: readonly K[], y: number, [w, h]: readonly [number, number], x0 = 0): Record<K, Rect> => Object.fromEntries(names.map((n, i) => [n, [x0 + i * (w + 4), y, w, h]])) as unknown as Record<K, Rect>;

export const PICS = {
  // posters of what's played here, and what's poured
  ...row(['roulette', 'blackjack', 'craps', 'baccarat', 'bigsix', 'holdem', 'slots', 'pachinko', 'bingo', 'piano'], 0, P),
  ...row(['martini', 'whiskey', 'champagne', 'jazz', 'wave', 'mountain', 'palm', 'fern', 'riviera', 'watch'], 580, P),
  // the big ones, and one more poster at the row's end
  ...row(['hands', 'desert', 'forms', 'hills'], 1160, L),
  ...row(['diamond'], 1160, P, 4 * 868),
  // signs and long pictures
  ...row(['royal', 'tin-wheel', 'chalk', 'cocktails', 'lucky', 'tin-scrap'], 1740, W),
  // 2.2.1: the floors the elevator goes to (by its doors in the lobby)
  ...row(['floor-pool', 'floor-golf', 'floor-lanes', 'floor-karts'], 2048, P),
} as const;

export type PicId = keyof typeof PICS;
