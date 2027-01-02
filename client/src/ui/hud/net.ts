// The HUD's session net: what the player has won or lost at play since the HUD came up. Worth
// now (balance, chips on tables, the live stack here) less worth then, less the bank's top-ups
// since (money handed over, not won), plus what went on the boutique and the bar since (money
// spent, not lost): a $250,000 chain isn't a $250,000 loss at the tables. The cash an achievement
// pays is handed over too (v6 feats: shared/src/feats.ts), not won at play. v6 bank6: money in the
// bank counts at what went in (the fund at cost), and what the bank made or took since (interest,
// the fund's gains and losses, transfers from and to other players) isn't play either.

import { fortune, type Cents } from '../../../../shared/src/money.ts';
import type { Profile } from '../../../../shared/src/protocol.ts';
import { featOf } from '../../../../shared/src/feats.ts';

export interface NetStart {
  /** Balance (blocks and all) plus chips on tables and the bank when the HUD came up. */
  worth: bigint;
  /** loansTaken then. */
  loans: number;
  /** What the session had spent in the boutique and at the bar then. */
  spent: bigint;
  /** The feats earned by then (their cash since is a reward, not winnings). */
  feats?: ReadonlySet<string>;
  /** v6 bank6: the bank's gain then (Profile.bank.gain). */
  bankGain?: Cents;
}

/** v6 bank6: savings, open deposits and the fund at cost. */
function banked(p: Profile): Cents {
  return p.bank ? p.bank.savings + p.bank.deposits + p.bank.fundCost : 0;
}

export function netStart(p: Profile | null, spent: Cents | bigint): NetStart {
  return { worth: p ? fortune(p.balance + p.inPlay + banked(p), p.blocks) : 0n, loans: p?.loansTaken ?? 0, spent: BigInt(spent), feats: new Set((p?.feats ?? []).map((f) => f.feat)), bankGain: p?.bank?.gain ?? 0 };
}

/**
 * Chips at the current table count at their live stack, other tables at what went in. The bank
 * tops up by whatever reaches $50,000, so each loan since counts at its own amount (the profile
 * lists them newest first).
 */
export function sessionNet(p: Profile, start: NetStart, seat: { stack: Cents; escrow: Cents } | null, spent: Cents | bigint): Cents {
  const worth = fortune(p.balance + p.inPlay + banked(p) + (seat ? seat.stack - seat.escrow : 0), p.blocks);
  const lent = p.loans.slice(0, Math.max(0, p.loansTaken - start.loans)).reduce((sum, l) => sum + l.amount, 0);
  let rewards = 0;
  // what each paid (it scales with the stake that earned it), else its listed cash
  for (const f of p.feats ?? []) if (!start.feats?.has(f.feat)) rewards += f.paid ?? featOf(f.feat)?.reward.cash ?? 0;
  const bank = (p.bank?.gain ?? 0) - (start.bankGain ?? 0);
  // (bigints all the way: a fortune handed over is on both sides of this, and has to cancel out to the cent)
  return Number(worth - start.worth - BigInt(lent + rewards + bank) + (BigInt(spent) - start.spent));
}
