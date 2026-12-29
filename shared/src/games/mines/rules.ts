// Mines as numbers: a 5 × 5 board with 1 to 24 mines on it, placed uniformly at random. Every
// safe tile turned over is a gem. After k gems with m mines on the board the multiplier is
//
//   0.99 × C(25, k) / C(25 − m, k)        (0.99 / P(the first k tiles turned are all safe))
//
// and a cash-out is worth that to the last digit (exact.ts pays the part of a cent left over as a
// fair draw), so any number of gems with any number of mines returns exactly 99% of the bet
// (docs/rules/online-games.md §6).

import { type Rng, randInt } from '../../rng.ts';
import type { Cents } from '../../money.ts';
import { fairCents, type Worth } from '../exact.ts';

export const TILES = 25;
export const MIN_MINES = 1;
export const MAX_MINES = 24;

/** C(n, k); exact for the board's sizes (C(25, 12) = 5,200,300 is the largest). */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let c = 1;
  // c × (n − i) / (i + 1) stays a whole number at every step
  for (let i = 0; i < Math.min(k, n - k); i++) c = (c * (n - i)) / (i + 1);
  return c;
}

/** Gems there are to find with `mines` on the board. */
export function gemsOf(mines: number): number {
  return TILES - mines;
}

/** What k gems pay with `mines` mines, in hundredths of the bet. No gems yet pays nothing. */
export function multiplier(mines: number, k: number): number {
  if (k < 1) return 0;
  return (99 * choose(TILES, k)) / choose(TILES - mines, k);
}

/** What cashing out a bet after k gems is worth: bet × 0.99 × C(25, k) / C(25 − mines, k). */
export function worth(bet: Cents, mines: number, k: number): Worth {
  return { num: BigInt(bet) * 99n * BigInt(choose(TILES, k)), den: 100n * BigInt(choose(TILES - mines, k)) };
}

/** The same, paid in whole cents. */
export function payoutFor(bet: Cents, mines: number, k: number, rng: Rng): Cents {
  return k < 1 ? 0 : fairCents(worth(bet, mines, k), rng);
}

/** The chance that the first k tiles turned are all gems. */
export function gemsChance(mines: number, k: number): number {
  return choose(TILES - mines, k) / choose(TILES, k);
}

/** Where the mines are: a uniform choice of `mines` tiles out of 25 (partial Fisher-Yates), sorted. */
export function drawField(rng: Rng, mines: number): number[] {
  const order: number[] = [];
  for (let i = 0; i < TILES; i++) order.push(i);
  for (let i = 0; i < mines; i++) {
    const j = i + randInt(rng, TILES - i);
    const t = order[i]!;
    order[i] = order[j]!;
    order[j] = t;
  }
  return order.slice(0, mines).sort((a, b) => a - b);
}
