// Tower as numbers: nine rows to climb, one tile picked per row. The difficulty sets how many
// tiles a row has and how many of them hide the dragon; the rest hold an egg. The five
// difficulties are Stake's Dragon Tower ones (docs/rules/online-games.md §5).
//
// The multiplier after k safe rows is 0.99 / P(surviving k rows) = 0.99 × tiles^k / eggs^k, and
// that is what a cash-out is worth, to the last digit (exact.ts pays the part of a cent left over
// as a fair draw). So every row of every difficulty returns exactly 99% of the bet.

import { type Rng, randInt } from '../../rng.ts';
import type { Cents } from '../../money.ts';
import { fairCents, type Worth } from '../exact.ts';

export const LEVELS = 9;

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert', 'master'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface DifficultySpec {
  id: Difficulty;
  name: string;
  /** Tiles in a row. */
  tiles: number;
  /** Of those, how many hide the dragon. */
  bad: number;
}

export const SPECS: Record<Difficulty, DifficultySpec> = {
  easy: { id: 'easy', name: 'Easy', tiles: 4, bad: 1 },
  medium: { id: 'medium', name: 'Medium', tiles: 3, bad: 1 },
  hard: { id: 'hard', name: 'Hard', tiles: 2, bad: 1 },
  expert: { id: 'expert', name: 'Expert', tiles: 3, bad: 2 },
  master: { id: 'master', name: 'Master', tiles: 4, bad: 3 },
};

export function isDifficulty(x: unknown): x is Difficulty {
  return typeof x === 'string' && (DIFFICULTIES as readonly string[]).includes(x);
}

/** Safe tiles (eggs) in a row. */
export function eggs(d: Difficulty): number {
  return SPECS[d].tiles - SPECS[d].bad;
}

/** What k safe rows pay, in hundredths of the bet (132 = 1.32×, 148.5 = 1.485×). Row 0 pays nothing. */
export function multiplier(d: Difficulty, k: number): number {
  if (k < 1) return 0;
  return (99 * SPECS[d].tiles ** k) / eggs(d) ** k;
}

/** What cashing out a bet after k safe rows is worth: bet × 0.99 × (tiles / eggs)^k. */
export function worth(bet: Cents, d: Difficulty, k: number): Worth {
  return { num: BigInt(bet) * 99n * BigInt(SPECS[d].tiles) ** BigInt(k), den: 100n * BigInt(eggs(d)) ** BigInt(k) };
}

/** The same, paid in whole cents. */
export function payoutFor(bet: Cents, d: Difficulty, k: number, rng: Rng): Cents {
  return k < 1 ? 0 : fairCents(worth(bet, d, k), rng);
}

/** The whole ladder for a difficulty, rows 1 to 9. */
export function ladder(d: Difficulty): number[] {
  return Array.from({ length: LEVELS }, (_, i) => multiplier(d, i + 1));
}

/** The chance of k safe rows in a row. */
export function surviveChance(d: Difficulty, k: number): number {
  return (eggs(d) / SPECS[d].tiles) ** k;
}

/**
 * A fresh tower: for each row, bottom first, the tiles that hide the dragon (sorted). Each row
 * is an independent uniform choice of `bad` tiles out of `tiles` (a partial Fisher-Yates). The
 * engine always builds all nine; the Monte Carlo test builds only the rows a plan can reach.
 */
export function drawTower(rng: Rng, d: Difficulty, levels = LEVELS): number[][] {
  const { tiles, bad } = SPECS[d];
  const rows: number[][] = [];
  for (let r = 0; r < levels; r++) {
    const order: number[] = [];
    for (let i = 0; i < tiles; i++) order.push(i);
    for (let i = 0; i < bad; i++) {
      const j = i + randInt(rng, tiles - i);
      const t = order[i]!;
      order[i] = order[j]!;
      order[j] = t;
    }
    rows.push(order.slice(0, bad).sort((a, b) => a - b));
  }
  return rows;
}
