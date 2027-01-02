// The owner's easter egg: a private message by name (dm.to) to "hello" with an amount in it puts that
// much in the account of whoever sent it, as often as they like. The line itself goes nowhere.
//
// Each payment is a grant like the daily bonus (daily.ts), with a key of its own. Being a grant it is
// house money for the bank's rules: it can't be sent on to another player for three days. Amounts are
// bigints here: there's no end to what may be asked for, and every digit of it counts.

import type { ChatServerMsg } from '../../shared/src/protocol.ts';
import { MOST_BLOCKS, fortune, toBlocks } from '../../shared/src/money.ts';
import { grant } from './daily.ts';
import { moneyOnly, moneyOf } from './fortune.ts';

/** What an account can be brought up to: $90 octillion (money.ts), which is what "infinite" comes to. */
export const HELLO_MOST: bigint = fortune(0, MOST_BLOCKS);

/** How many zeros each word is worth. */
const ZEROS: Record<string, number> = {
  k: 3, thousand: 3, m: 6, million: 6, b: 9, billion: 9, t: 12, trillion: 12,
  qa: 15, quadrillion: 15, qi: 18, quintillion: 18, sx: 21, sextillion: 21, sp: 24, septillion: 24, oc: 27, octillion: 27,
};
const WORDS = Object.keys(ZEROS).sort((a, b) => b.length - a.length).join('|');
const AMOUNT = new RegExp(`^\\s*\\$?\\s*(\\d{1,3}(?:[, ]\\d{3})+|\\d+)?(?:\\.(\\d+))?\\s*(${WORDS})?\\s*(?:\\$|dollars?)?\\s*[.!]*\\s*$`, 'i');
const ENDLESS = /^\s*\$?\s*(?:∞|inf|infinit[ey]|infinity|unlimited|endless)\s*(?:money|dollars?|cash)?\s*[.!]*\s*$/i;

/** The amount said to "hello" in cents ("5000000", "$5,000,000", "2.5 million", "infinite"), or null when it isn't one. */
export function helloAmount(name: string, text: string): bigint | null {
  if (name.toLowerCase() !== 'hello') return null;
  if (ENDLESS.test(text)) return HELLO_MOST;
  const m = AMOUNT.exec(text);
  if (!m || (!m[1] && !m[2])) return null;
  // moved along by the word's zeros and two more for the cents; what's under a cent rounds
  const rest = m[2] ?? '';
  const places = (ZEROS[(m[3] ?? '').toLowerCase()] ?? 0) + 2;
  const whole = BigInt(`${(m[1] ?? '0').replace(/[, ]/g, '')}${rest.slice(0, places).padEnd(places, '0')}`);
  const cents = whole + ((rest[places] ?? '0') >= '5' ? 1n : 0n);
  return cents > 0n ? (cents > HELLO_MOST ? HELLO_MOST : cents) : null;
}

/** Pay it, up to the most an account can have; null when it has that already. */
export async function hello(db: D1Database, accountId: number, asked: bigint, now: number): Promise<Extract<ChatServerMsg, { t: 'egg' }> | null> {
  const has = await moneyOf(db, accountId);
  const room = HELLO_MOST - (has ? fortune(has.balance + has.in_play, has.blocks) : 0n);
  const give = asked < room ? asked : room;
  if (give <= 0n) return null;
  const { cents, blocks } = toBlocks(give);
  const paid = await grant(db, { opId: `egg:hello:${accountId}:${crypto.randomUUID()}`, accountId, amount: cents, blocks, now });
  if (paid.kind === 'dup') return null;
  return { t: 'egg', amount: cents, ...(blocks ? { amountBlocks: blocks } : {}), ...moneyOnly(paid) };
}
