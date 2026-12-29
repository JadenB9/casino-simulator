// The panelled fronts of the house's counters: bays about a metre wide from the furniture pack
// (scripts/furniture/fittings.mjs, goods.mjs), stood side by side along the bar, the bank, the
// boutique, the prize counter and the snack bar.

import type { Decor, PropKind } from './decor.ts';

/** How high each kind of bay is built. */
export const BAY_H = { 'counter-bar': 1.03, 'counter-bank': 1.095, 'counter-diner': 1.02, 'counter-arcade': 0.88 } satisfies Partial<Record<PropKind, number>>;

/** Bays from `from` to `to` (seen from the front, left to right), as high as `h`, each stretched a little to come out even. */
export function panelled(out: Decor, kind: keyof typeof BAY_H, from: [number, number], to: [number, number], h: number, room: string): void {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const len = Math.hypot(dx, dz);
  const built = BAY_H[kind];
  const n = Math.max(1, Math.round((len / h) * built));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    out.props.push({ kind, x: from[0] + dx * t, y: 0, z: from[1] + dz * t, ry: Math.atan2(-dz, dx), size: h, wide: ((len / n) * built) / h, room });
  }
}
