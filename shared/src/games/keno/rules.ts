// Keno as data (docs/rules/online-games.md §4): a board of 40 numbers, 1 to 10 of them picked by
// the player, 10 drawn by the server. The pay depends on how many picks were drawn ("hits") and
// on the risk level, from four paytables: Classic, Low, Medium and High. Their shapes are Stake's; the
// pays are a hair off Stake's print (3.76× for 3.8×) so that every one of the 40 tables returns
// exactly 99%: Σ ways(h) · mult_h is 0.99 · C(40, 10) to the last digit.
//
// The draw is a partial Fisher-Yates shuffle of 1-40 that stops after ten numbers, so every ordered
// draw of ten is equally likely and the numbers come out in the order the page reveals them. With
// p picks, the chance of h hits is hypergeometric: C(p, h) · C(40 - p, 10 - h) / C(40, 10).

import { randInt, type Rng } from '../../rng.ts';
import type { Cents } from '../../money.ts';

export const NUMBERS = 40;
export const DRAWN = 10;
export const MAX_PICKS = 10;

export const RISKS = ['classic', 'low', 'medium', 'high'] as const;
export type Risk = (typeof RISKS)[number];

export const RISK_NAMES: Record<Risk, string> = { classic: 'Classic', low: 'Low', medium: 'Medium', high: 'High' };

/** Multipliers by picks (row 0 is one pick), indexed by hits. Every row returns exactly 99%. */
const PRINTED: Record<Risk, readonly (readonly number[])[]> = {
  classic: [
    [0, 3.96],
    [0, 1.89, 4.56],
    [0, 1, 3.08, 10.61],
    [0, 0.78, 1.84, 5, 22.81],
    [0, 0.24, 1.4, 4.14, 16.6, 36.46],
    [0, 0, 1, 3.68, 7, 16.7, 38.92],
    [0, 0, 0.46, 3.02, 4.5, 14.01, 31.1, 60.6],
    [0, 0, 0, 2.2, 4, 13, 21.8, 55.2, 69.87],
    [0, 0, 0, 1.56, 2.99, 7.95, 15, 44, 59.6, 85.68],
    [0, 0, 0, 1.4, 2.26, 4.46, 7.98, 17, 49.4, 79.2, 100.2],
  ],
  low: [
    [0.7, 1.86],
    [0, 2.01, 3.76],
    [0, 1.1, 1.38, 26.11],
    [0, 0, 2.2, 7.89, 90.51],
    [0, 0, 1.5, 4.21, 13, 300.46],
    [0, 0, 1.1, 2, 6.2, 100, 698.47],
    [0, 0, 1.1, 1.6, 3.51, 14.97, 226, 699],
    [0, 0, 1.1, 1.5, 1.99, 5.55, 39, 101, 790.67],
    [0, 0, 1.1, 1.3, 1.7, 2.47, 7.52, 50, 251.34, 1002],
    [0, 0, 1.09, 1.22, 1.3, 1.8, 3.47, 12.9, 50.3, 250, 1008.87],
  ],
  medium: [
    [0.4, 2.76],
    [0, 1.8, 5.16],
    [0, 0, 2.8, 50.01],
    [0, 0, 1.7, 10.04, 100.26],
    [0, 0, 1.4, 4, 14, 391.46],
    [0, 0, 0, 3, 9, 181, 704.22],
    [0, 0, 0, 2, 7, 30, 401, 806.87],
    [0, 0, 0, 2, 4, 11, 67.6, 401, 907.07],
    [0, 0, 0, 2, 2.5, 5.02, 15.02, 100, 502.48, 1002],
    [0, 0, 0, 1.6, 2.01, 3.99, 6.9, 25.8, 100.1, 503, 999.84],
  ],
  high: [
    [0, 3.96],
    [0, 0, 17.16],
    [0, 0, 0, 81.51],
    [0, 0, 0, 10, 259.41],
    [0, 0, 0, 4.49, 48, 454.96],
    [0, 0, 0, 0, 11, 350, 710.22],
    [0, 0, 0, 0, 7, 90, 401, 806.87],
    [0, 0, 0, 0, 5, 20, 270.2, 604, 907.07],
    [0, 0, 0, 0, 4, 11.02, 56.2, 496, 798, 1005],
    [0, 0, 0, 0, 3.5, 8.01, 13, 62, 503, 796, 1011.6],
  ],
};

/** The paytables in hundredths (3.96x is 396): whole-dollar bets are then paid in whole cents. */
export const PAYS = {} as Record<Risk, readonly (readonly number[])[]>;
for (const risk of RISKS) PAYS[risk] = PRINTED[risk].map((row) => row.map((m) => Math.round(m * 100)));

export function isRisk(x: unknown): x is Risk {
  return typeof x === 'string' && (RISKS as readonly string[]).includes(x);
}

/** 1 to 10 different numbers from 1 to 40. */
export function isPicks(x: unknown): x is number[] {
  if (!Array.isArray(x) || x.length < 1 || x.length > MAX_PICKS) return false;
  const seen = new Set<number>();
  for (const n of x) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > NUMBERS || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

/** Ten different numbers from 1 to 40, in the order they are drawn. */
export function drawNumbers(rng: Rng): number[] {
  const pool = Array.from({ length: NUMBERS }, (_, i) => i + 1);
  for (let i = 0; i < DRAWN; i++) {
    const j = i + randInt(rng, NUMBERS - i);
    const t = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = t;
  }
  return pool.slice(0, DRAWN);
}

export function countHits(picks: readonly number[], drawn: readonly number[]): number {
  let n = 0;
  for (const d of drawn) if (picks.includes(d)) n++;
  return n;
}

/** The multiplier (hundredths) for `hits` with `picks` numbers picked at this risk. */
export function multFor(risk: Risk, picks: number, hits: number): number {
  return PAYS[risk][picks - 1]![hits]!;
}

export function payoutFor(bet: Cents, risk: Risk, picks: number, hits: number): Cents {
  return (bet / 100) * multFor(risk, picks, hits);
}

/** C(n, k) exactly (every one here is below 2^53). */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Draws of ten (as sets) in which `picks` numbers score `hits`: C(p, h) · C(40 - p, 10 - h). */
export function hitWays(picks: number, hits: number): number {
  return choose(picks, hits) * choose(NUMBERS - picks, DRAWN - hits);
}

/** C(40, 10) = 847,660,528 sets of ten. */
export const DRAWS = choose(NUMBERS, DRAWN);

export function hitChance(picks: number, hits: number): number {
  return hitWays(picks, hits) / DRAWS;
}

/** A paytable's exact return as a fraction of the bet: Σ ways(h) · mult_h over C(40, 10) · 100. */
export function tableReturn(risk: Risk, picks: number): { num: number; den: number } {
  let num = 0;
  for (let h = 0; h <= picks; h++) num += hitWays(picks, h) * multFor(risk, picks, h);
  return { num, den: DRAWS * 100 };
}

export function tableRtp(risk: Risk, picks: number): number {
  const { num, den } = tableReturn(risk, picks);
  return num / den;
}

