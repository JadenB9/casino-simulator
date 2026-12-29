// Plinko as data: boards of 8 to 16 rows of pegs, three risk levels, and the multiplier printed on
// each bin (docs/rules/online-games.md §1). The shapes are Stake's boards; a bin or two on each is
// a hair off Stake's print (5.62× for 5.6×) so that every one of the 27 returns exactly 99%:
// Σ C(rows, k) · mult_k is 0.99 · 2^rows to the last digit.
//
// A drop is `rows` bounces, each left or right with probability 1/2, and the bin is the number of
// rights. The server draws the whole path as one integer below 2^rows (bit i is row i's bounce),
// so every path is equally likely and bin k comes up with probability C(rows, k) / 2^rows. The
// ball on the screen follows that path peg by peg; nothing about it is physics.

import { randInt, type Rng } from '../../rng.ts';
import type { Cents } from '../../money.ts';

export const ROWS = [8, 9, 10, 11, 12, 13, 14, 15, 16] as const;
export type Rows = (typeof ROWS)[number];

export const RISKS = ['low', 'medium', 'high'] as const;
export type Risk = (typeof RISKS)[number];

export const RISK_NAMES: Record<Risk, string> = { low: 'Low', medium: 'Medium', high: 'High' };

/** Multipliers, left bin to right. Every table is symmetric and returns exactly 99%. */
const PRINTED: Record<Rows, Record<Risk, readonly number[]>> = {
  8: {
    low: [5.62, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.62],
    medium: [13, 2.98, 1.31, 0.7, 0.4, 0.7, 1.31, 2.98, 13],
    high: [29, 3.99, 1.5, 0.3, 0.2, 0.3, 1.5, 3.99, 29],
  },
  9: {
    low: [5.64, 2, 1.6, 1, 0.7, 0.7, 1, 1.6, 2, 5.64],
    medium: [18, 4, 1.69, 0.9, 0.5, 0.5, 0.9, 1.69, 4, 18],
    high: [42, 7, 2, 0.61, 0.2, 0.2, 0.61, 2, 7, 42],
  },
  10: {
    low: [8.88, 3, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 3, 8.88],
    medium: [22.03, 5, 2.01, 1.4, 0.6, 0.4, 0.6, 1.4, 2.01, 5, 22.03],
    high: [75.98, 9.97, 3, 0.9, 0.3, 0.2, 0.3, 0.9, 3, 9.97, 75.98],
  },
  11: {
    low: [8.36, 3, 1.9, 1.3, 1, 0.7, 0.7, 1, 1.3, 1.9, 3, 8.36],
    medium: [24.2, 5.96, 3, 1.8, 0.7, 0.5, 0.5, 0.7, 1.8, 3, 5.96, 24.2],
    high: [121, 14, 5.32, 1.4, 0.4, 0.18, 0.18, 0.4, 1.4, 5.32, 14, 121],
  },
  12: {
    low: [10, 2.98, 1.61, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.61, 2.98, 10],
    medium: [33, 11, 3.97, 2.01, 1.1, 0.6, 0.3, 0.6, 1.1, 2.01, 3.97, 11, 33],
    high: [163, 24, 8.17, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.17, 24, 163],
  },
  13: {
    low: [8.14, 4, 3, 1.9, 1.2, 0.9, 0.7, 0.7, 0.9, 1.2, 1.9, 3, 4, 8.14],
    medium: [43.5, 13.1, 5.98, 3, 1.3, 0.7, 0.4, 0.4, 0.7, 1.3, 3, 5.98, 13.1, 43.5],
    high: [258, 37.1, 11, 3.99, 1, 0.2, 0.2, 0.2, 0.2, 1, 3.99, 11, 37.1, 258],
  },
  14: {
    low: [7.08, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5, 1, 1.1, 1.3, 1.4, 1.9, 4, 7.08],
    medium: [57.5, 15.2, 6.98, 4, 1.9, 1, 0.5, 0.2, 0.5, 1, 1.9, 4, 6.98, 15.2, 57.5],
    high: [425, 57.2, 18, 5, 1.88, 0.3, 0.2, 0.2, 0.2, 0.3, 1.88, 5, 18, 57.2, 425],
  },
  15: {
    low: [15.01, 7.99, 3, 2, 1.5, 1.1, 1, 0.7, 0.7, 1, 1.1, 1.5, 2, 3, 7.99, 15.01],
    medium: [88, 18, 11, 5.01, 3, 1.32, 0.5, 0.29, 0.29, 0.5, 1.32, 3, 5.01, 11, 18, 88],
    high: [620, 83, 26.3, 8.02, 3, 0.52, 0.2, 0.2, 0.2, 0.2, 0.52, 3, 8.02, 26.3, 83, 620],
  },
  16: {
    low: [16.1, 9.02, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9.02, 16.1],
    medium: [109.9, 41.02, 10.03, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10.03, 41.02, 109.9],
    high: [1000, 129.8, 26, 9, 4.03, 1.99, 0.2, 0.2, 0.2, 0.2, 0.2, 1.99, 4.03, 9, 26, 129.8, 1000],
  },
};

/**
 * The same tables in hundredths (5.6x is 560), which is what the engine pays with: a whole-dollar
 * bet times a whole number of hundredths is a whole number of cents, so no payout is ever rounded.
 */
export const MULTS = {} as Record<Rows, Record<Risk, readonly number[]>>;
for (const rows of ROWS) {
  const hundredths = (risk: Risk) => PRINTED[rows][risk].map((m) => Math.round(m * 100));
  MULTS[rows] = { low: hundredths('low'), medium: hundredths('medium'), high: hundredths('high') };
}

export function isRows(x: unknown): x is Rows {
  return typeof x === 'number' && (ROWS as readonly number[]).includes(x);
}

export function isRisk(x: unknown): x is Risk {
  return typeof x === 'string' && (RISKS as readonly string[]).includes(x);
}

/** One drop's path as an integer below 2^rows: bit i set means row i bounced the ball right. */
export function drawBits(rng: Rng, rows: number): number {
  return randInt(rng, 2 ** rows);
}

export function pathOf(bits: number, rows: number): number[] {
  return Array.from({ length: rows }, (_, i) => (bits >>> i) & 1);
}

/** The bin a path ends in: how many times it went right. */
export function binOf(bits: number): number {
  let n = 0;
  for (let b = bits; b; b &= b - 1) n++;
  return n;
}

/** What a bet comes back as in `bin` (0 counts: the lowest bins pay back less than the bet). */
export function payoutFor(bet: Cents, rows: Rows, risk: Risk, bin: number): Cents {
  return (bet / 100) * MULTS[rows][risk][bin]!;
}

/** C(n, k), exact for the small n here. */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** The chance of landing in `bin`: C(rows, bin) / 2^rows. */
export function binChance(rows: number, bin: number): number {
  return choose(rows, bin) / 2 ** rows;
}

/**
 * A board's exact return as a fraction of the bet: Σ C(rows, k) · mult_k over 2^rows (the
 * multipliers in hundredths, so the denominator carries the 100).
 */
export function boardReturn(rows: Rows, risk: Risk): { num: number; den: number } {
  const m = MULTS[rows][risk];
  let num = 0;
  for (let k = 0; k <= rows; k++) num += choose(rows, k) * m[k]!;
  return { num, den: 2 ** rows * 100 };
}

/** The board's return as a number: 0.99 for every one. */
export function boardRtp(rows: Rows, risk: Risk): number {
  const { num, den } = boardReturn(rows, risk);
  return num / den;
}

