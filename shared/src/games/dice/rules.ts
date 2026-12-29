// Dice as data (docs/rules/online-games.md §2). The roll is one of 10,000 numbers, 0.00 to 99.99,
// all equally likely; the server draws it as an integer 0-9999 (hundredths). The player picks a
// target and a side: Roll Over T wins on a roll above T, Roll Under T wins on a roll below T. A roll
// equal to the target loses either way.
//
// The multiplier is 99% of fair: with c winning rolls out of 10,000 it is 9,900 / c (2.0000x at
// 4,950), and a win is worth the bet times that to the last digit (exact.ts pays the part of a cent
// left over as a fair draw). So every chance returns exactly 99% at every bet. Chances run from
// 0.01% (9,900x) to 98% (1.0102x).

import { randInt, type Rng } from '../../rng.ts';
import type { Cents } from '../../money.ts';
import { fairCents, type Worth } from '../exact.ts';

/** Rolls 0.00 to 99.99, as hundredths. */
export const GRID = 10_000;
/** Fewest and most winning rolls a bet may have: 0.01% to 98.00%. */
export const MIN_CHANCE = 1;
export const MAX_CHANCE = 9_800;
/** 99% of the 10,000 rolls: the multiplier is RETURN_ROLLS / chance. */
export const RETURN_ROLLS = 9_900;

export function drawRoll(rng: Rng): number {
  return randInt(rng, GRID);
}

/** How many of the 10,000 rolls win: above T for Roll Over, below T for Roll Under. */
export function winCount(target: number, over: boolean): number {
  return over ? GRID - 1 - target : target;
}

/** The target that gives `chance` winning rolls on this side. */
export function targetFor(chance: number, over: boolean): number {
  return over ? GRID - 1 - chance : chance;
}

export function isTarget(target: unknown, over: boolean): target is number {
  if (typeof target !== 'number' || !Number.isInteger(target)) return false;
  const c = winCount(target, over);
  return c >= MIN_CHANCE && c <= MAX_CHANCE;
}

export function wins(roll: number, target: number, over: boolean): boolean {
  return over ? roll > target : roll < target;
}

/** What a winning bet is worth (stake included): bet · 9900 / chance. */
export function worth(bet: Cents, chance: number): Worth {
  return { num: BigInt(bet) * BigInt(RETURN_ROLLS), den: BigInt(chance) };
}

/** The same, paid in whole cents. */
export function winPayout(bet: Cents, chance: number, rng: Rng): Cents {
  return fairCents(worth(bet, chance), rng);
}

/** The multiplier: 9900 / chance. */
export function multiplierOf(chance: number): number {
  return RETURN_ROLLS / chance;
}
