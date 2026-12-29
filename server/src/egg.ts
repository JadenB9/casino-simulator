// "Hello 1000000": the owner's easter egg. Said anywhere there is chat (the floor's, a table's, a
// private message), it puts $1,000,000 in the account of whoever said it, once per account. The
// line itself goes nowhere, so nobody learns it from someone else's chat.
//
// The payment is a grant like the daily bonus (daily.ts), keyed egg:hello:<account>: the ledger's
// primary key refuses a second one, from however many tabs, tables or tries. Being a grant it is
// also house money for the bank's rules: it can't be sent on to another player for three days, so
// a row of new accounts isn't a money printer for one old one.

import type { ChatServerMsg } from '../../shared/src/protocol.ts';
import { DOLLAR } from '../../shared/src/money.ts';
import { grant } from './daily.ts';

export const HELLO_PAYS = 1_000_000 * DOLLAR;

/** "Hello 1000000", however it's capitalised, with or without the commas. */
export function isHello(text: string): boolean {
  return /^\s*hello[\s,!]*\$?1[,. ]?000[,. ]?000\s*[.!]*\s*$/i.test(text);
}

/** Accounts known to have had it, so asking again doesn't reach the database. */
const had = new Set<number>();
const HAD_KEPT = 5_000;

/** Pay it, or say it has been paid: the one message to send back. */
export async function hello(db: D1Database, accountId: number, now: number): Promise<ChatServerMsg> {
  const again: ChatServerMsg = { t: 'chat.no', code: 'BAD_REQUEST', msg: 'Hello again! The million only comes once.', now };
  if (had.has(accountId)) return again;
  const paid = await grant(db, { opId: `egg:hello:${accountId}`, accountId, amount: HELLO_PAYS, now });
  if (had.size >= HAD_KEPT) had.clear();
  had.add(accountId);
  if (paid.kind === 'dup') return again;
  return { t: 'egg', amount: HELLO_PAYS, balance: paid.balance, inPlay: paid.inPlay, rev: paid.rev };
}
