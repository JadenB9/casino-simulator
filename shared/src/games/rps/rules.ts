// Rock Paper Scissors as numbers (docs/rules/online-games.md §16). The house throws one of the
// three at random. Beat it and what rides doubles, match it and nothing changes, lose to it and the
// bet is gone, each with chance 1/3, so a throw is a fair bet: ⅓ × 2 + ⅓ × 1 = 1. The house's 1%
// comes off the bet once: after w wins a cash-out pays 0.99 × 2^w, exactly 99% wherever you stop.

import type { Cents } from '../../money.ts';
import type { Worth } from '../exact.ts';

export const HANDS = ['rock', 'paper', 'scissors'] as const;
export type Hand = 0 | 1 | 2;
export const HAND_NAMES = ['Rock', 'Paper', 'Scissors'] as const;

/** The most hands won in a round: twenty pay 1,038,090.24× on their own. */
export const MAX_WINS = 20;
/** And the most throws, draws included, so a round always ends. */
export const MAX_THROWS = 200;

export function isHand(x: unknown): x is Hand {
  return x === 0 || x === 1 || x === 2;
}

/** 1 a win, 0 a draw, -1 a loss: paper beats rock, scissors paper, rock scissors. */
export function beats(you: number, house: number): 1 | 0 | -1 {
  const d = (3 + you - house) % 3;
  return d === 0 ? 0 : d === 1 ? 1 : -1;
}

/** A throw as the round keeps it: your hand and the house's as one number. */
export const markOf = (you: number, house: number): number => you * 10 + house;
export const handsOf = (mark: number): [Hand, Hand] => [Math.floor(mark / 10) as Hand, (mark % 10) as Hand];

/** Hands won along a round. */
export const winsIn = (path: readonly number[]): number => path.reduce((n, mark) => n + (beats(...handsOf(mark)) === 1 ? 1 : 0), 0);

/** What w wins pay, hundredths: 99 × 2^w, a whole number. */
export const multOf = (wins: number): number => 99 * 2 ** wins;

export function worth(bet: Cents, wins: number): Worth {
  return { num: BigInt(bet) * BigInt(multOf(wins)), den: 100n };
}
