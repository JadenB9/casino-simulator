// Hi-Lo as numbers (docs/rules/online-games.md §7). Every card is drawn uniformly from a full
// 52-card deck, with replacement, so only its rank matters: ace low (1) to king high (13), each
// 1 in 13. On any card from 2 to queen the two guesses are "higher or same" and "lower or same".
// On an ace nothing is lower, so the second guess is "same" and the first becomes strictly
// "higher"; on a king it's the other way round (Stake's Hi-Lo does the same, so neither button
// is ever a sure thing).
//
// The house's 1% comes off the bet once, not off every guess: after winning guesses with counts
// c1, c2, ... out of 13 the multiplier is 0.99 × (13 / c1) × (13 / c2) × ..., which is
// 0.99 / P(winning them all). A cash-out is worth that to the last digit (exact.ts pays the part
// of a cent left over as a fair draw), so any plan, one guess or twenty, returns exactly 99%.

import { type Rng, randInt } from '../../rng.ts';
import type { Cents } from '../../money.ts';
import { type Card, newDeck, rankNumber } from '../../cards.ts';
import { fairCents, type Worth } from '../exact.ts';

export type Guess = 'hi' | 'lo';

export const RANKS = 13;
/** Guesses beyond this would take the multiplier past 1,000,000×; cash out first. */
export const MAX_MULT = 100_000_000;
/** Skips allowed in one round. */
export const MAX_SKIPS = 52;

const DECK = newDeck();

/** A card drawn uniformly from 52. */
export function drawCard(rng: Rng): Card {
  return DECK[randInt(rng, 52)]!;
}

/** Ranks out of 13 that win guess `g` on a card of rank `r` (ace 1 ... king 13). */
export function winCount(r: number, g: Guess): number {
  if (g === 'hi') return r === 1 ? 12 : r === 13 ? 1 : 14 - r;
  return r === 1 ? 1 : r === 13 ? 12 : r;
}

/** Whether guess `g` on rank `r` wins when the next card has rank `next`. */
export function wins(r: number, g: Guess, next: number): boolean {
  if (g === 'hi') return r === 1 ? next > 1 : r === 13 ? next === 13 : next >= r;
  return r === 1 ? next === 1 : r === 13 ? next < 13 : next <= r;
}

/** What the button says for guess `g` on rank `r`. */
export function guessLabel(r: number, g: Guess): string {
  if (g === 'hi') return r === 1 ? 'Higher' : r === 13 ? 'Same' : 'Higher or same';
  return r === 1 ? 'Same' : r === 13 ? 'Lower' : 'Lower or same';
}

export function rankOfCard(card: Card): number {
  return rankNumber(card);
}

/**
 * The multiplier riding after winning guesses with these counts, as an exact fraction:
 * 99 × 13^n / (100 × Π counts).
 */
export function exact(counts: readonly number[]): { num: bigint; den: bigint } {
  let num = 99n;
  let den = 100n;
  for (const c of counts) {
    num *= 13n;
    den *= BigInt(c);
  }
  return { num, den };
}

/** What cashing out pays after these wins, in hundredths of the bet (0 before the first). */
export function payMult(counts: readonly number[]): number {
  if (counts.length === 0) return 0;
  const { num, den } = exact(counts);
  return Number(100n * num) / Number(den);
}

/** What cashing out a bet after these wins is worth: bet × the multiplier. */
export function worth(bet: Cents, counts: readonly number[]): Worth {
  const { num, den } = exact(counts);
  return { num: BigInt(bet) * num, den };
}

/** The same, paid in whole cents. */
export function payoutFor(bet: Cents, counts: readonly number[], rng: Rng): Cents {
  return counts.length === 0 ? 0 : fairCents(worth(bet, counts), rng);
}

/** Whether one more win at `count` would still be under the 1,000,000× ceiling. */
export function guessAllowed(counts: readonly number[], count: number): boolean {
  const { num, den } = exact([...counts, count]);
  return 100n * num <= BigInt(MAX_MULT) * den;
}

/** The guess that wins more often on a card of rank `r` (higher on a tie). */
export function likelierGuess(r: number): Guess {
  return winCount(r, 'hi') >= winCount(r, 'lo') ? 'hi' : 'lo';
}
