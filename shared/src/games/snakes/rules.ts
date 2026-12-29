// Snakes as numbers (docs/rules/online-games.md §15): two dice carry the counter from Start to one
// of eleven squares, 2 to 12. A snake there loses the bet; any other square multiplies what rides
// by the number printed on it, and the next roll starts from Start again, five rolls at most.
//
// The squares are priced so that a roll is a fair bet: over the 36 ways two dice fall,
// Σ ways(s) × factor(s) = 36 on every board. The house's 1% comes off the bet once, so stopping
// after any roll returns exactly 99%.

import { randInt, type Rng } from '../../rng.ts';
import type { Cents } from '../../money.ts';
import type { Worth } from '../exact.ts';

export const BOARDS = ['easy', 'medium', 'hard', 'expert', 'master'] as const;
export type Board = (typeof BOARDS)[number];
export const BOARD_NAMES: Record<Board, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert', master: 'Master' };

/** The most rolls in a round: the fifth pays on its own. */
export const MAX_ROLLS = 5;

export function isBoard(x: unknown): x is Board {
  return typeof x === 'string' && (BOARDS as readonly string[]).includes(x);
}

/** The squares two dice reach. */
export const SQUARES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Ways two dice make a sum, of 36. */
export const ways = (sum: number): number => 6 - Math.abs(7 - sum);

/** Each square's factor in hundredths, 2 to 12; 0 is a snake (1, 3, 5, 7 and 9 of them). */
export const FACTORS: Record<Board, readonly number[]> = {
  easy: [200, 140, 120, 115, 100, 0, 100, 115, 120, 140, 200],
  medium: [300, 200, 150, 0, 130, 0, 130, 0, 150, 200, 300],
  hard: [600, 300, 200, 0, 0, 0, 0, 0, 200, 300, 600],
  expert: [1000, 400, 0, 0, 0, 0, 0, 0, 0, 400, 1000],
  master: [1800, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1800],
};

export const factorOf = (b: Board, sum: number): number => FACTORS[b][sum - 2]!;
export const snakesOn = (b: Board): number => FACTORS[b].filter((f) => f === 0).length;

/** Chance a roll misses every snake. */
export const safeChance = (b: Board): number => SQUARES.reduce((sum, s) => sum + (factorOf(b, s) > 0 ? ways(s) : 0), 0) / 36;

/** A roll as the round keeps it: the two dice as one number, 11 to 66. */
export const markOf = (a: number, b: number): number => a * 10 + b;
export const diceOf = (mark: number): [number, number] => [Math.floor(mark / 10), mark % 10];
export const sumOf = (mark: number): number => Math.floor(mark / 10) + (mark % 10);

export function roll(rng: Rng): number {
  const a = randInt(rng, 6) + 1;
  return markOf(a, randInt(rng, 6) + 1);
}

/** What the rolls so far pay, hundredths: 0.99 times every square's factor. */
export function multiplier(b: Board, path: readonly number[]): number {
  if (path.length === 0) return 0;
  return path.reduce((m, mark) => (m * factorOf(b, sumOf(mark))) / 100, 99);
}

export function worth(bet: Cents, b: Board, path: readonly number[]): Worth {
  return { num: path.reduce((n, mark) => n * BigInt(factorOf(b, sumOf(mark))), BigInt(bet) * 99n), den: 100n * 100n ** BigInt(path.length) };
}
