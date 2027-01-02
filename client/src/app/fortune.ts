// What you have, on this side (2.2.5). A balance past $20 trillion comes with whole blocks of $10
// trillion beside it (shared/src/money.ts). Everything that asks what you can afford reads the
// balance alone, which is enough for anything here; what shows your money adds the two (`wallet`).

import { fortune, type Cents } from '../../../shared/src/money.ts';
import type { Profile } from '../../../shared/src/protocol.ts';

/** Your money as a table, the bank or a purchase answers with it. */
export interface MoneyNow {
  balance: Cents;
  blocks?: number;
  inPlay: Cents;
  rev?: number;
}

/** A profile with the money an answer brought. */
export function withMoney(p: Profile, m: MoneyNow): Profile {
  const { blocks: _, ...rest } = p;
  return { ...rest, balance: m.balance, ...(m.blocks ? { blocks: m.blocks } : {}), inPlay: m.inPlay, rev: m.rev ?? p.rev };
}

/** The whole balance, to the cent: for showing it, not for working out what fits in it. */
export function wallet(p: { balance: Cents; blocks?: number } | null | undefined): bigint {
  return p ? fortune(p.balance, p.blocks) : 0n;
}
