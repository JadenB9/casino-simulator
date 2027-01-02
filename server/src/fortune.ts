// Moving a balance (2.2.5). A balance past $20 trillion keeps whole blocks of $10 trillion apart
// (shared/src/money.ts BLOCK, migration 0010), and every statement that moves one goes through
// `moved`, so that the two never come apart: what goes over two blocks is put away, and when the
// balance drops under one, blocks come back until it is over one again or there are none left.
//
// It is all in the one UPDATE, whose right-hand sides read the row as it was, so the RETURNING
// beside it gives the money as it now stands, and an overdraft is still balance_nonneg refusing.

import { BLOCK, type Cents } from '../../shared/src/money.ts';

/**
 * SQL for an UPDATE of casino_accounts: `balance` and `blocks` moved by `by` (an SQL amount in cents,
 * either sign, under 900 blocks) and, for a grant too large for that, by `blocks` whole blocks more.
 * (A bound number reaches SQLite as a float, and a float divided is not a whole number: so the CASTs.)
 */
export function moved(by: string, blocks = '0'): string {
  const now = `(balance + CAST(${by} AS INTEGER))`;
  const held = `(blocks + CAST(${blocks} AS INTEGER))`;
  const away = `(CASE WHEN ${now} >= ${2 * BLOCK} THEN ${now} / ${BLOCK} - 1
                      WHEN ${now} < ${BLOCK} THEN -MIN(${held}, (${2 * BLOCK - 1} - ${now}) / ${BLOCK})
                      ELSE 0 END)`;
  return `balance = ${now} - ${away} * ${BLOCK}, blocks = ${held} + ${away}`;
}

/** What every one of those statements hands back. */
export const MONEY_COLUMNS = 'balance, blocks, in_play, rev';

export interface MoneyRow {
  balance: number;
  blocks: number;
  in_play: number;
  rev: number;
}

/** An account's money as messages and answers carry it (`blocks` only when there are any). */
export interface Money {
  balance: Cents;
  blocks?: number;
  inPlay: Cents;
  rev: number;
}

export function moneyFrom(m: MoneyRow | null | undefined): Money {
  return { balance: m?.balance ?? 0, ...(m?.blocks ? { blocks: m.blocks } : {}), inPlay: m?.in_play ?? 0, rev: m?.rev ?? 0 };
}

/** The money out of an outcome that carries more. */
export function moneyOnly(m: Money): Money {
  return { balance: m.balance, ...(m.blocks ? { blocks: m.blocks } : {}), inPlay: m.inPlay, rev: m.rev };
}

export async function moneyOf(db: D1Database, accountId: number): Promise<MoneyRow | null> {
  return (await db.prepare(`SELECT ${MONEY_COLUMNS} FROM casino_accounts WHERE id = ?1`).bind(accountId).first<MoneyRow>()) ?? null;
}
