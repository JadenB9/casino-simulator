// The owner's easter egg: a private message by name (dm.to) to "hello" with an amount in it puts that
// much in the account of whoever sent it, as often as they like. The line itself goes nowhere.
//
// Each payment is a grant like the daily bonus (daily.ts), with a key of its own. Being a grant it is
// house money for the bank's rules: it can't be sent on to another player for three days.

import type { ChatServerMsg } from '../../shared/src/protocol.ts';
import { DOLLAR, type Cents } from '../../shared/src/money.ts';
import { grant } from './daily.ts';

/** What an account can be brought up to: far past every price, and far below where cents stop being exact. */
export const HELLO_MOST: Cents = 10_000_000_000_000 * DOLLAR;

const TIMES: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, billion: 1e9, t: 1e12, trillion: 1e12 };
const AMOUNT = /^\s*\$?\s*(\d{1,3}(?:[, ]\d{3})+|\d+)?(\.\d+)?\s*(k|m|b|t|thousand|million|billion|trillion)?\s*(?:\$|dollars?)?\s*[.!]*\s*$/i;

/** The amount said to "hello" ("5000000", "$5,000,000", "2.5 million"), or null when it isn't one. */
export function helloAmount(name: string, text: string): Cents | null {
  if (name.toLowerCase() !== 'hello') return null;
  const m = AMOUNT.exec(text);
  if (!m || (!m[1] && !m[2])) return null;
  const n = Number(`${(m[1] ?? '0').replace(/[, ]/g, '')}${m[2] ?? ''}`) * (TIMES[(m[3] ?? '').toLowerCase()] ?? 1);
  const cents = Math.min(HELLO_MOST, Math.round(n * DOLLAR));
  return cents > 0 ? cents : null;
}

/** Pay it, up to the most an account can have; null when it has that already. */
export async function hello(db: D1Database, accountId: number, asked: Cents, now: number): Promise<Extract<ChatServerMsg, { t: 'egg' }> | null> {
  const has = await db.prepare(`SELECT balance + in_play AS n FROM casino_accounts WHERE id = ?1`).bind(accountId).first<{ n: number }>();
  const amount = Math.min(asked, HELLO_MOST - (has?.n ?? 0));
  if (amount <= 0) return null;
  const paid = await grant(db, { opId: `egg:hello:${accountId}:${crypto.randomUUID()}`, accountId, amount, now });
  if (paid.kind === 'dup') return null;
  return { t: 'egg', amount, balance: paid.balance, inPlay: paid.inPlay, rev: paid.rev };
}
