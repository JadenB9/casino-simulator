// D1 access for accounts, profiles and login rate limits. Money movement lives in transfer.ts.

import { STARTING_BALANCE } from '../../shared/src/money.ts';
import { lookFromJson, type Look } from '../../shared/src/look.ts';
import { HOLD_MS, ORDER_LIFE_MS, ITEM_KINDS, wornItem } from '../../shared/src/items.ts';
import { featOf, titleOf } from '../../shared/src/feats.ts';
import type { GameId, } from '../../shared/src/engine.ts';
import type { GameStats, Profile } from '../../shared/src/protocol.ts';
import { CATALOG, isGameId } from '../../shared/src/games/catalog.ts';
import { bankSummary } from './bank.ts'; // v6 bank6

export interface AccountRow {
  id: number;
  name: string;
  balance: number;
  /** 2.2.5: whole blocks of $10 trillion beside the balance (fortune.ts) */
  blocks: number;
  in_play: number;
  rev: number;
  loans_taken: number;
  look: string;
  created_at: number;
  last_seen: number;
  /** "pbkdf2:<iterations>:<hex>", or null for an account from before passwords (migration 0003) */
  pass_hash: string | null;
  pass_salt: string | null;
}

/** An account by name. Names are case-insensitive through the column's NOCASE collation. */
export async function findAccount(db: D1Database, name: string): Promise<AccountRow | null> {
  return (await db.prepare(`SELECT * FROM casino_accounts WHERE name = ?1`).bind(name).first<AccountRow>()) ?? null;
}

/**
 * Create an account with its password, its starting bankroll and a ledger row recording the
 * grant. Null if the name turned out to be taken ("Ace" and "ace" are one name): the insert
 * then does nothing, and the caller treats the request as a login to that account.
 */
export async function createAccount(db: D1Database, name: string, pass: { hash: string; salt: string }, now: number): Promise<AccountRow | null> {
  const [, , found] = await db.batch([
    db
      .prepare(
        `INSERT INTO casino_accounts (name, balance, created_at, last_seen, pass_hash, pass_salt) VALUES (?1, ?2, ?3, ?3, ?4, ?5)
         ON CONFLICT (name) DO NOTHING`,
      )
      .bind(name, STARTING_BALANCE, now, pass.hash, pass.salt),
    // Record where the starting money came from, for the row this batch made (its salt is new,
    // so it picks out that row and no other). Guarded by NOT EXISTS rather than an
    // ignore-on-conflict clause, which this ledger never uses.
    db
      .prepare(
        `INSERT INTO casino_ledger (op_id, account_id, kind, amount, table_id, created_at)
         SELECT 'grant:' || id, id, 'grant', ?2, NULL, created_at FROM casino_accounts
          WHERE name = ?1 AND pass_salt = ?3
            AND NOT EXISTS (SELECT 1 FROM casino_ledger WHERE op_id = 'grant:' || casino_accounts.id)`,
      )
      .bind(name, STARTING_BALANCE, pass.salt),
    db.prepare(`SELECT * FROM casino_accounts WHERE name = ?1`).bind(name),
  ]);
  const account = (found!.results as unknown as AccountRow[])[0];
  return account && account.pass_salt === pass.salt ? account : null;
}

/**
 * Give an account from before passwords its first one, which claims the name. False if it
 * already has a password (someone claimed it first).
 */
export async function claimAccount(db: D1Database, id: number, pass: { hash: string; salt: string }, now: number): Promise<boolean> {
  const r = await db
    .prepare(`UPDATE casino_accounts SET pass_hash = ?2, pass_salt = ?3, last_seen = ?4 WHERE id = ?1 AND pass_hash IS NULL`)
    .bind(id, pass.hash, pass.salt, now)
    .run();
  return r.meta.changes === 1;
}

export async function touchAccount(db: D1Database, id: number, now: number): Promise<void> {
  await db.prepare(`UPDATE casino_accounts SET last_seen = ?2 WHERE id = ?1`).bind(id, now).run();
}

/** An account by id; a deleted one (deleteAccount) is not found. */
export async function getAccount(db: D1Database, id: number): Promise<AccountRow | null> {
  return (await db.prepare(`SELECT * FROM casino_accounts WHERE id = ?1 AND pass_hash IS NOT '${DELETED}'`).bind(id).first<AccountRow>()) ?? null;
}

/** The pass_hash of a deleted account: not a hash, so no password opens it, and not null, so nobody can claim it. */
const DELETED = 'deleted';

/** Everything kept about one account besides its own row. */
const ACCOUNT_TABLES = [
  'casino_ledger', 'casino_loans', 'casino_stats', 'casino_items', 'casino_orders', 'casino_feats', 'casino_tally',
  'casino_jail', 'casino_bank', 'casino_savings', 'casino_deposits', 'casino_holdings', 'casino_fair', 'casino_checks',
] as const;

/** Whether this account can still be used: its row is there and it wasn't deleted. */
export async function accountLives(db: D1Database, id: number): Promise<boolean> {
  return (await db.prepare(`SELECT 1 AS x FROM casino_accounts WHERE id = ?1 AND pass_hash IS NOT '${DELETED}'`).bind(id).first()) !== null;
}

/**
 * Delete an account: its history goes and its name is free again. False, with nothing changed,
 * while it has chips on a table.
 *
 * The row itself stays, emptied. Ids are plain rowids, so SQLite gives a deleted newest id to
 * the next sign-up, and the tokens (30 days) and solo tables made for the old account carry only
 * the id: they would open the new player's. Transfers stay for the other player's statement,
 * without the note.
 */
export async function deleteAccount(db: D1Database, id: number): Promise<boolean> {
  const gone = `EXISTS (SELECT 1 FROM casino_accounts WHERE id = ?1 AND pass_hash = '${DELETED}')`;
  const [emptied] = await db.batch([
    // "#17" isn't a name anyone can sign up with (names.ts)
    db
      .prepare(
        `UPDATE casino_accounts
            SET name = '#' || id, balance = 0, blocks = 0, banked = 0, loans_taken = 0, rev = rev + 1, look = '{}',
                created_at = 0, last_seen = 0, pass_hash = '${DELETED}', pass_salt = ''
          WHERE id = ?1 AND in_play = 0 AND NOT EXISTS (SELECT 1 FROM casino_escrow WHERE account_id = ?1)`,
      )
      .bind(id),
    ...ACCOUNT_TABLES.map((t) => db.prepare(`DELETE FROM ${t} WHERE account_id = ?1 AND ${gone}`).bind(id)),
    db.prepare(`UPDATE casino_transfers SET note = NULL WHERE from_id = ?1 AND ${gone}`).bind(id),
  ]);
  return emptied!.meta.changes > 0;
}

/**
 * Store a look, keeping only what this account may wear (wornLook). A look wearing a shop item
 * the account doesn't own is refused whole: nothing is stored and the reason comes back.
 */
export async function setLook(db: D1Database, id: number, look: Look, now = Date.now()): Promise<{ look: Look } | { error: string }> {
  const worn = await wornLook(db, id, look, now);
  if ('look' in worn) await db.prepare(`UPDATE casino_accounts SET look = ?2 WHERE id = ?1`).bind(id, JSON.stringify(worn.look)).run();
  return worn;
}

/**
 * Check a look against what the account has paid for. Every shop item on it must be owned (an
 * error names the first that isn't). A held bar order stays only while it is this account's own
 * paid order, of that item, and still in hand; its end time comes from when the order was paid,
 * whatever the client says, and an order that has run out is simply dropped.
 */
export async function wornLook(db: D1Database, accountId: number, look: Look, now: number): Promise<{ look: Look } | { error: string }> {
  const wearing = ITEM_KINDS.flatMap((k) => (look[k] ? [look[k]] : []));
  if (wearing.length === 0 && !look.held && !look.title) return { look };
  const [owned, order] = await Promise.all([
    ownedOf(db, accountId),
    db.prepare(`SELECT item, created_at FROM casino_orders WHERE op_id = ?1`).bind(orderKey(accountId, look.held?.order ?? '')).first<{ item: string; created_at: number }>(),
  ]);
  const missing = wearing.find((id) => !owned.items.has(id));
  if (missing) return { error: `You don't own the ${wornItem(missing)?.name ?? 'item'} yet.` };
  if (look.title && !owned.feats.has(look.title)) return { error: `You haven't earned the ${titleOf(look.title)?.reward.title ?? 'title'} title yet.` };
  if (!look.held) return { look };
  const { held, ...rest } = look;
  // (v7.4: five minutes from the hand-over, which the client says, held between five minutes
  // after it was paid and the end of the order's life whatever it says)
  const until = order ? Math.min(order.created_at + ORDER_LIFE_MS, Math.max(order.created_at + HOLD_MS, held.until)) : 0;
  if (!order || order.item !== held.item || until <= now) return { look: rest };
  return { look: { ...rest, held: { ...held, until } } };
}

export interface Owned {
  /** Worn items and emotes, bought (casino_items) or given by a feat. */
  items: Set<string>;
  /** Feats earned (casino_feats): a look's title must be one of these. */
  feats: Map<string, number>;
}

/** What an account has: its purchases, and the feats it earned with their rewards. */
export async function ownedOf(db: D1Database, accountId: number): Promise<Owned> {
  const [bought, earned] = await db.batch([
    db.prepare(`SELECT item FROM casino_items WHERE account_id = ?1`).bind(accountId),
    db.prepare(`SELECT feat, at FROM casino_feats WHERE account_id = ?1 ORDER BY at`).bind(accountId),
  ]);
  const items = new Set((bought!.results as { item: string }[]).map((r) => r.item));
  const feats = new Map<string, number>();
  for (const r of earned!.results as { feat: string; at: number }[]) {
    feats.set(r.feat, r.at);
    const reward = featOf(r.feat)?.reward;
    if (reward?.item) items.add(reward.item);
    if (reward?.emote) items.add(reward.emote);
  }
  return { items, feats };
}

/** Where a bar order is kept: the account is part of the key, so one player's op never matches another's. */
export function orderKey(accountId: number, op: string): string {
  return `bar:${accountId}:${op}`;
}

export interface EscrowRow {
  table_id: string;
  amount: number;
  opened_at: number;
  updated_at: number;
}

export async function escrowsOf(db: D1Database, id: number): Promise<EscrowRow[]> {
  const r = await db
    .prepare(`SELECT table_id, amount, opened_at, updated_at FROM casino_escrow WHERE account_id = ?1 ORDER BY opened_at`)
    .bind(id)
    .all<EscrowRow>();
  return r.results;
}

/** The game a table name belongs to ("bj-..." lobbies, "solo:blackjack:-:17" sessions). */
export function gameOfTable(tableId: string): GameId | null {
  if (tableId.startsWith('solo:')) {
    const g = tableId.split(':')[1];
    return isGameId(g) ? g : null;
  }
  // Lobby ids start with the game's catalog prefix, so every game (new ones included) maps here.
  const prefix = tableId.slice(0, 2);
  return Object.values(CATALOG).find((g) => g.prefix === prefix)?.id ?? null;
}

/** Everything the profile screen shows: one batch of reads, and what the account owns beside it. */
export async function loadProfile(db: D1Database, id: number, liveStacks: Map<string, number> = new Map()): Promise<Profile | null> {
  const [[acct, stats, loans, escrows, grants], owned] = await Promise.all([
    db.batch([
      db.prepare(`SELECT * FROM casino_accounts WHERE id = ?1`).bind(id),
      db.prepare(`SELECT game, rounds, wagered, net, biggest_win FROM casino_stats WHERE account_id = ?1`).bind(id),
      db.prepare(`SELECT amount, created_at FROM casino_loans WHERE account_id = ?1 ORDER BY created_at DESC LIMIT 100`).bind(id),
      db.prepare(`SELECT table_id, amount FROM casino_escrow WHERE account_id = ?1 ORDER BY opened_at`).bind(id),
      // v6: what each feat paid (its grant, if it had cash)
      db.prepare(`SELECT op_id, amount FROM casino_ledger WHERE account_id = ?1 AND kind = 'grant' AND op_id LIKE 'feat:%'`).bind(id),
    ]),
    // v6: what the account has (bought or earned) and the feats it earned, oldest first
    ownedOf(db, id),
  ]);
  const a = (acct!.results as unknown as AccountRow[])[0];
  if (!a) return null;
  const paidFor = new Map((grants!.results as { op_id: string; amount: number }[]).map((g) => [g.op_id, g.amount]));
  const games: Partial<Record<GameId, GameStats>> = {};
  const total: GameStats = { rounds: 0, wagered: 0, net: 0, biggestWin: 0 };
  for (const r of stats!.results as { game: string; rounds: number; wagered: number; net: number; biggest_win: number }[]) {
    if (!isGameId(r.game)) continue;
    games[r.game] = { rounds: r.rounds, wagered: r.wagered, net: r.net, biggestWin: r.biggest_win };
    total.rounds += r.rounds;
    total.wagered += r.wagered;
    total.net += r.net;
    total.biggestWin = Math.max(total.biggestWin, r.biggest_win);
  }
  return {
    id: a.id,
    name: a.name,
    look: lookFromJson(a.look),
    createdAt: a.created_at,
    balance: a.balance,
    ...(a.blocks ? { blocks: a.blocks } : {}),
    inPlay: a.in_play,
    rev: a.rev,
    tables: (escrows!.results as { table_id: string; amount: number }[]).map((e) => {
      const stack = liveStacks.get(e.table_id);
      return { tableId: e.table_id, game: gameOfTable(e.table_id), escrow: e.amount, ...(stack !== undefined ? { stack } : {}) };
    }),
    loansTaken: a.loans_taken,
    loans: (loans!.results as { amount: number; created_at: number }[]).map((l) => ({ amount: l.amount, at: l.created_at })),
    stats: { total, games },
    owned: [...owned.items],
    feats: [...owned.feats].filter(([feat]) => featOf(feat)).map(([feat, at]) => {
      // a feat with cash listed that paid none (earned on a tiny stake) has no grant row: 0
      const paid = paidFor.get(`feat:${id}:${feat}`) ?? (featOf(feat)?.reward.cash ? 0 : undefined);
      return paid !== undefined ? { feat, at, paid } : { feat, at };
    }),
    bank: await bankSummary(db, a.id, a.balance, a.in_play), // v6 bank6
  };
}

/**
 * Count an attempt against a window (per IP, or per name for wrong passwords) and say whether it
 * is still allowed. One statement reads, increments and resets the window, so concurrent
 * requests can't all read the same count.
 */
export async function bumpRate(db: D1Database, gate: string, key: string, limit: number, windowMs: number, now: number): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO casino_rate (k, n, expires_at) VALUES (?1, 1, ?2)
       ON CONFLICT (k) DO UPDATE SET
         n = CASE WHEN casino_rate.expires_at <= ?3 THEN 1 ELSE casino_rate.n + 1 END,
         expires_at = CASE WHEN casino_rate.expires_at <= ?3 THEN ?2 ELSE casino_rate.expires_at END
       RETURNING n`,
    )
    .bind(`${gate}:${key}`, now + windowMs, now)
    .first<{ n: number }>();
  return (row?.n ?? 1) <= limit;
}

/**
 * Whether any of these counters has already reached its limit in its current window. Read-only
 * (bumpRate moves them), so a locked-out login is refused before any password work is done.
 */
export async function rateReached(db: D1Database, checks: { gate: string; key: string; limit: number }[], now: number): Promise<boolean> {
  const rows = await db.batch<{ n: number }>(
    checks.map((c) => db.prepare(`SELECT n FROM casino_rate WHERE k = ?1 AND expires_at > ?2`).bind(`${c.gate}:${c.key}`, now)),
  );
  return rows.some((r, i) => (r.results[0]?.n ?? 0) >= checks[i]!.limit);
}
