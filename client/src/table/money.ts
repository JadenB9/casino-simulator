// Money at a table. Everywhere else an amount is shown to the cent; on a phone the trays, the
// buttons and the readouts of a table have no room for "$1,000,000,000,000", which ran out of them
// and over each other. From a billion on, a phone says "$1T" or "$2.345B" there (to the nearest;
// what's bet and paid is exact either way, and the bank's statement has every cent of it).

import { DOLLAR, formatCompact, formatMoney as exact, type Cents } from '../../../shared/src/money.ts';

const LONG = 1_000_000_000 * DOLLAR;

const small = typeof matchMedia === 'function' ? matchMedia('(max-width: 560px), (max-height: 480px)') : null;

export function formatMoney(amount: Cents | bigint, opts: { sign?: boolean } = {}): string {
  return tableMoney(amount, small?.matches ?? false, opts);
}

export function tableMoney(amount: Cents | bigint, tight: boolean, opts: { sign?: boolean } = {}): string {
  const n = Number(amount);
  if (!tight || Math.abs(n) < LONG) return exact(amount, opts);
  return `${opts.sign && n > 0 ? '+' : ''}${formatCompact(amount, 3)}`;
}
