// Paying exactly 99%. Every online game's multiplier is 0.99 / P(winning), and for most stops that
// isn't a whole number of cents on the bet: three gems with three mines pay 1.4785...×, so $1 is
// worth $1.4785.... Rounding down would keep the rest every time, and small bets would return less
// than big ones (98.0% at worst on a $1 roll). Instead the part of a cent left over is itself paid
// as a fair bet: a payout of 147.85... cents is 148 cents 85.4...% of the time and 147 cents the
// rest, so what a stop pays is worth its exact multiplier to the last digit, at any bet.
//
// The draw is exact too: a uniform U in (0, 1), read 32 bits at a time, is compared with the
// fraction, and more digits are read only while the ones so far can't tell the two apart.

import type { Rng } from '../rng.ts';
import type { Cents } from '../money.ts';

const WORD = 32n;

/** True with probability exactly num / den (0 ≤ num < den). */
export function chance(rng: Rng, num: bigint, den: bigint): boolean {
  let rest = num;
  while (rest > 0n) {
    const shifted = rest << WORD;
    const digit = shifted / den;
    const drawn = BigInt(rng.next32());
    if (drawn !== digit) return drawn < digit;
    rest = shifted % den;
  }
  return false;
}

/** What a win is worth, in cents, as an exact fraction. */
export interface Worth {
  num: bigint;
  den: bigint;
}

/** num / den cents, paid in whole cents that are worth exactly that much on average. */
export function fairCents({ num, den }: Worth, rng: Rng): Cents {
  const whole = num / den;
  const rest = num % den;
  return Number(rest > 0n && chance(rng, rest, den) ? whole + 1n : whole);
}
