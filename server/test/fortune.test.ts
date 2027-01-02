// Fortunes (2.2.5: shared/src/money.ts BLOCK, server/src/fortune.ts, migration 0010). A balance past
// $20 trillion keeps whole blocks of $10 trillion apart: here it is moved across that line in both
// directions by everything that moves money, and every cent is counted again in bigints.

import { describe, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import { BLOCK, DOLLAR, MOST_BLOCKS, fortune, toBlocks } from '../../shared/src/money.ts';
import { DAY_MS, SAVINGS_MOST } from '../../shared/src/bank.ts';
import { BUY_IN_MOST, CHIPS_MOST, SALON_CEILING } from '../../shared/src/limits.ts';
import { moneyOf, moved } from '../src/fortune.ts';
import { grant } from '../src/daily.ts';
import { clearLeaderboardCache } from '../src/leaderboard.ts';
import { applyTransfer, buyInStatements, cashOutStatements } from '../src/transfer.ts';
import { api } from './helpers.ts';
import { enter, floor, nextIp, player, table, type Player } from './party.ts';

vi.setConfig({ testTimeout: 30_000 });

let seq = 0;
const op = () => `fortune-${++seq}-${Math.random().toString(36).slice(2, 8)}`;
const num = async (sql: string, id: number) => (await env.DB.prepare(sql).bind(id).first<{ n: number; b: number }>())!;

/** What the account holds, after checking it against everything that ever moved it (0010's identity). */
async function total(id: number): Promise<bigint> {
  const m = (await moneyOf(env.DB, id))!;
  const ledger = await num(`SELECT COALESCE(SUM(amount), 0) AS n, COALESCE(SUM(blocks), 0) AS b FROM casino_ledger WHERE account_id = ?1`, id);
  const spent = await num(`SELECT (SELECT COALESCE(SUM(price), 0) FROM casino_items WHERE account_id = ?1) + (SELECT COALESCE(SUM(price), 0) FROM casino_orders WHERE account_id = ?1) AS n, 0 AS b`, id);
  const bank = await num(`SELECT COALESCE(SUM(cash), 0) AS n, 0 AS b FROM casino_bank WHERE account_id = ?1`, id);
  const has = fortune(m.balance, m.blocks);
  expect(has).toBe(fortune(ledger.n, ledger.b) - BigInt(spent.n) + BigInt(bank.n));
  // never a balance that couldn't pay for something the blocks could, and never one past exact
  if (m.blocks > 0) expect(m.balance).toBeGreaterThanOrEqual(BLOCK);
  expect(m.balance).toBeLessThan(2 * BLOCK);
  return has;
}

/** Give `amount` the way the house does, as if `ago` ms back. */
async function give(id: number, amount: bigint, ago = 0): Promise<void> {
  const { cents, blocks } = toBlocks(amount);
  expect((await grant(env.DB, { opId: op(), accountId: id, amount: cents, blocks, now: Date.now() - ago })).kind).toBe('paid');
}

const post = async (p: Player, route: string, body: Record<string, unknown>) => {
  const res = await api(route, p.token, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, body: await res.json<any>() };
};

describe('the two halves of a balance', () => {
  it('stay one amount through any run of moves, and an overdraft is still refused', async () => {
    const p = await player('fort_run');
    let has = await total(p.id);
    const move = (by: number, blocks = 0) =>
      env.DB.prepare(`UPDATE casino_accounts SET ${moved('?2', '?3')} WHERE id = ?1 RETURNING balance, blocks`).bind(p.id, by, blocks).first<{ balance: number; blocks: number }>();
    // (a fixed list of odd amounts, both ways, each large enough to cross the line now and then)
    const steps = [BLOCK - 1, BLOCK, 1, -1, 3 * BLOCK + 7, -2 * BLOCK, -(BLOCK - 3), 4 * BLOCK + 99, -4 * BLOCK, 12_345, 2 * BLOCK - 1, -BLOCK - 1, 8 * BLOCK + 1, -3 * BLOCK - 5, -5 * BLOCK];
    for (const by of steps) {
      const r = (await move(by))!;
      has += BigInt(by);
      expect(fortune(r.balance, r.blocks), String(by)).toBe(has);
      expect(r.balance).toBeLessThan(2 * BLOCK);
      if (r.blocks) expect(r.balance).toBeGreaterThanOrEqual(BLOCK);
    }
    // one cent more than there is: refused, and nothing moved
    const r = (await moneyOf(env.DB, p.id))!;
    expect(has).toBeLessThan(BigInt(Number.MAX_SAFE_INTEGER));
    await expect(move(-Number(has) - 1)).rejects.toThrow(/balance_nonneg/);
    expect(await moneyOf(env.DB, p.id)).toEqual(r);
    // all of it: nothing left, and no blocks left over
    expect(await move(-Number(has))).toEqual({ balance: 0, blocks: 0 });
    // as many blocks as there can be, and the last cent of them still counts
    expect(await move(BLOCK + 1, MOST_BLOCKS - 1)).toEqual({ balance: BLOCK + 1, blocks: MOST_BLOCKS - 1 });
    expect(await move(-2)).toEqual({ balance: 2 * BLOCK - 1, blocks: MOST_BLOCKS - 2 });
  });

  it('a buy-in, a cash-out, a purchase and the bank each cross the line to the cent', async () => {
    const p = await player('fort_all');
    // a hair over two blocks in all: the next thing bought borrows one back
    await give(p.id, 2n * BigInt(BLOCK) - (await total(p.id)) + 123n, 5 * DAY_MS);
    let has = 2n * BigInt(BLOCK) + 123n;
    expect(await total(p.id)).toBe(has);
    expect(await moneyOf(env.DB, p.id)).toMatchObject({ balance: BLOCK + 123, blocks: 1 });

    const into = { opId: op(), accountId: p.id, tableId: 'solo:fort', amount: BLOCK, now: Date.now() };
    expect(await applyTransfer(env.DB, buyInStatements(env.DB, into), into.opId)).toMatchObject({ kind: 'applied' });
    has -= BigInt(BLOCK);
    expect(await total(p.id)).toBe(has);
    expect(await moneyOf(env.DB, p.id)).toMatchObject({ blocks: 0, in_play: BLOCK });
    const out = { opId: op(), accountId: p.id, tableId: 'solo:fort', stack: 3 * BLOCK + 55, now: Date.now(), stats: { game: 'blackjack' as const, rounds: 1, wagered: BLOCK, net: 2 * BLOCK + 55, biggestWin: 2 * BLOCK + 55 } };
    expect(await applyTransfer(env.DB, cashOutStatements(env.DB, out), out.opId)).toMatchObject({ kind: 'applied', money: { in_play: 0 } });
    has += 3n * BigInt(BLOCK) + 55n;
    expect(await total(p.id)).toBe(has);

    const bought = await post(p, 'shop/buy', { item: 'rope-chain', op: op() });
    expect(bought.status, JSON.stringify(bought.body)).toBe(200);
    has -= BigInt(bought.body.price);
    expect(fortune(bought.body.balance, bought.body.blocks)).toBe(has);
    expect(await total(p.id)).toBe(has);

    // savings hold a block and no more; what comes back out is what went in
    const full = await post(p, 'bank/savings', { op: op(), dir: 'in', amount: SAVINGS_MOST });
    expect(full.status, JSON.stringify(full.body)).toBe(200);
    has -= BigInt(SAVINGS_MOST);
    expect(await total(p.id)).toBe(has);
    expect((await post(p, 'bank/savings', { op: op(), dir: 'in', amount: 100 })).status).toBe(409);
    const back = await post(p, 'bank/savings', { op: op(), dir: 'out', amount: SAVINGS_MOST });
    has += BigInt(SAVINGS_MOST);
    expect(fortune(back.body.state.balance, back.body.state.blocks)).toBe(has);
    expect(await total(p.id)).toBe(has);

    // the statement says what there was after each of them, blocks and all
    const lines = (await (await api('bank/statement', p.token)).json<any>()).lines as any[];
    let at = has;
    for (const l of lines) {
      expect(fortune(l.balance, l.blocks), l.kind).toBe(at);
      at -= fortune(l.cash, l.cashBlocks);
    }
    expect(at).toBe(0n);
  });

  it('a fortune shows the same everywhere, and only what was earned can be sent on', async () => {
    const p = await player('fort_rich');
    const q = await player('fort_poor');
    const old = 10 * DAY_MS;
    for (const x of [p, q]) {
      await env.DB.batch([
        env.DB.prepare(`UPDATE casino_accounts SET created_at = created_at - ?2 WHERE id = ?1`).bind(x.id, old),
        env.DB.prepare(`UPDATE casino_ledger SET created_at = created_at - ?2 WHERE account_id = ?1`).bind(x.id, old),
      ]);
    }
    const most = fortune(0, MOST_BLOCKS) - 99n - (await total(p.id));
    await give(p.id, most);
    const has = await total(p.id);
    expect(has).toBe(fortune(0, MOST_BLOCKS) - 99n);

    const me = (await (await api('me', p.token)).json<any>()).profile;
    expect(fortune(me.balance, me.blocks)).toBe(has);
    const bank = await (await api('bank', p.token)).json<any>();
    expect(fortune(bank.balance, bank.blocks)).toBe(has);
    expect(fortune(bank.worth, bank.blocks)).toBe(has);
    const stats = await (await api('stats', p.token)).json<any>();
    expect(fortune(stats.worth.total, stats.worth.blocks)).toBe(has);

    // the house's money stays for now: only the $50,000 from ten days ago can go
    expect(bank.send.sendable).toBe(50_000 * DOLLAR);
    expect((await post(p, 'bank/send', { op: op(), to: q.name, amount: 50_001 * DOLLAR, confirm: true })).status).toBe(409);
    const sent = await post(p, 'bank/send', { op: op(), to: q.name, amount: 50_000 * DOLLAR, confirm: true });
    expect(sent.status, JSON.stringify(sent.body)).toBe(200);
    expect(await total(p.id)).toBe(has - 5_000_000n);
    expect(await total(q.id)).toBe(10_000_000n);

    // richest: in order of everything, each with its blocks
    await give(q.id, 7n * BigInt(BLOCK));
    clearLeaderboardCache();
    const top = (await (await api('leaderboard', q.token)).json<any>()).boards.richest.top as any[];
    const [i, j] = [p, q].map((x) => top.findIndex((r) => r.name === x.name));
    expect(i).toBeGreaterThanOrEqual(0);
    expect(j).toBeGreaterThan(i!);
    expect(fortune(top[i!].value, top[i!].blocks)).toBe(has - 5_000_000n);
    expect(fortune(top[j!].value, top[j!].blocks)).toBe(await total(q.id));
  });

  it('a salon table takes $10 trillion at once, its chips come back whole, and a stack past exact money stops', async () => {
    const p = await player('fort_seat');
    await give(p.id, 50n * BigInt(BLOCK));
    const has = await total(p.id);
    // the salon's own stakes: $100 billion to $1 trillion a bet
    const made = await floor().createLobby({ game: 'blackjack', visibility: 'public', accountId: p.id, ip: nextIp() });
    if ('error' in made) throw new Error(made.error);
    await table(made.tableId).init({ name: made.tableId, game: 'blackjack', variant: '', mode: 'multi', visibility: 'public', pin: made.pin, limits: { min: SALON_CEILING * 10, max: SALON_CEILING * 100 } });
    const [c, snap] = await enter(p, made.tableId, made.pin);
    expect(snap.meta.config.buyIn.max).toBe(BUY_IN_MOST);
    c.send({ t: 'buyin', aid: 'f1', amount: BUY_IN_MOST + 100 });
    expect(await c.next<any>((m) => m.t === 'err')).toMatchObject({ code: 'LIMIT' });
    c.send({ t: 'buyin', aid: 'f2', amount: BUY_IN_MOST });
    const money = await c.next<any>((m) => m.t === 'balance' && m.inPlay === BUY_IN_MOST, 5000);
    expect(fortune(money.balance, money.blocks)).toBe(has - BigInt(BUY_IN_MOST));

    c.send({ t: 'start', aid: 'go' });

    // won its way past $40 trillion: no new round on it, and it says what to do
    const chips = CHIPS_MOST + 100;
    await runInDurableObject(table(made.tableId), (t) => {
      (t as unknown as { members: Map<number, { stack: number }> }).members.get(p.id)!.stack = chips;
    });
    c.send({ t: 'act', aid: 'f3', a: { type: 'bet', amount: SALON_CEILING * 100 } });
    expect(await c.next<any>((m) => m.t === 'err' && m.ref === 'f3')).toMatchObject({ code: 'LIMIT', msg: expect.stringContaining('Cash out') });
    c.send({ t: 'cashout', aid: 'f4' });
    const back = await c.next<any>((m) => m.t === 'balance' && m.inPlay === 0, 5000);
    expect(fortune(back.balance, back.blocks)).toBe(has - BigInt(BUY_IN_MOST) + BigInt(chips));
    expect(await total(p.id)).toBe(has - BigInt(BUY_IN_MOST) + BigInt(chips));
  });
});
