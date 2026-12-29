// Skip to end on the real table host (shared/src/games/skip.ts plays the run; shared/test/skip.test.ts
// checks its rounds): the chips, the lifetime stats, the leaderboards' tallies and the win run all
// come out as if every round had been committed one by one, with the table afresh and one answer
// in place of the events; and who may not skip.

import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import type { CasinoFloor } from '../src/floor/index.ts';
import type { CasinoTable } from '../src/table/host.ts';
import type { SkipDone } from '../../shared/src/games/skip.ts';
import { connect, featsHad, login, type Client } from './helpers.ts';

let aid = 0;
const id = (p = 's') => `${p}${++aid}`;
const DICE = { type: 'roll', bet: 500, target: 5050, over: true };
const plan = (more: object = {}) => ({ bet: DICE, moves: [], bets: 300, profit: null, loss: null, ...more });

async function sit(name: string, game: string, chips = 1_000_000): Promise<{ c: Client; who: number; stub: DurableObjectStub<CasinoTable> }> {
  const { token, profile } = await login(name);
  await featsHad(profile.id);
  const c = (await connect(`solo/${game}`, token)).client!;
  await c.next((m) => m.t === 'table');
  c.send({ t: 'buyin', aid: id('b'), amount: chips });
  await c.next((m) => m.t === 'seat' && m.status === 'seated');
  return { c, who: profile.id, stub: env.TABLE.get(env.TABLE.idFromName(`solo:${game}:-:${profile.id}`)) as DurableObjectStub<CasinoTable> };
}

const err = (c: Client) => c.next<any>((m) => m.t === 'err');
const rest = () => new Promise((r) => setTimeout(r, 1_050));

describe('Skip to end at the table', () => {
  it('plays the run, moves the chips once and counts every round', { timeout: 20_000 }, async () => {
    const { c, who, stub } = await sit('sk_dice', 'dice');
    c.msgs.length = 0;
    const a = id();
    c.send({ t: 'skip', aid: a, plan: plan() });
    // the same press twice (a client that sent it again) is one run
    c.send({ t: 'skip', aid: a, plan: plan() });
    const table = await c.next<any>((m) => m.t === 'table');
    const { done } = await c.next<{ t: string; done: SkipDone }>((m) => m.t === 'skip' && m.aid === a);
    expect(done).toMatchObject({ bets: 300, wagered: 150_000, why: 'bets' });
    const stack = 1_000_000 - done.wagered + done.returned;
    expect(table.you.stack).toBe(stack);
    expect(table.view.round).toBe(300);
    await new Promise((r) => setTimeout(r, 100));
    expect(c.msgs.filter((m) => m.t === 'skip')).toHaveLength(0);
    // (the one from sitting down aside)
    expect(c.msgs.filter((m) => m.t === 'ev' && m.events.length > 0)).toHaveLength(0);

    const kept = await runInDurableObject(stub, (_t, state) => {
      const mem = state.storage.sql.exec<any>(`SELECT stack, live, rounds, wagered, net, biggest_win FROM members`).toArray()[0];
      const run = state.storage.sql.exec<any>(`SELECT run FROM stat_run WHERE account_id = ?1`, who).toArray()[0]?.run;
      return { mem, run };
    });
    const best = done.best ? done.best.returned - done.best.bet : 0;
    expect(kept.mem).toEqual({ stack, live: 0, rounds: 300, wagered: 150_000, net: done.returned - done.wagered, biggest_win: best });
    expect(kept.run).toBeTypeOf('number');

    c.send({ t: 'cashout', aid: id('c') });
    await c.next((m) => m.t === 'balance' && m.inPlay === 0);
    const row = await env.DB.prepare(`SELECT rounds, wagered, net FROM casino_stats WHERE account_id = ?1 AND game = 'dice'`).bind(who).first();
    expect(row).toEqual({ rounds: 300, wagered: 150_000, net: done.returned - done.wagered });
    // the leaderboards' tallies go to D1 as the player stands up
    let tally: Record<string, number> = {};
    for (let i = 0; i < 60 && !tally.rounds; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const rows = await env.DB.prepare(`SELECT key, n FROM casino_tally WHERE account_id = ?1`).bind(who).all<{ key: string; n: number }>();
      tally = Object.fromEntries(rows.results.map((r) => [r.key, r.n]));
    }
    expect(tally).toMatchObject({ rounds: 300, 'rounds:dice': 300, 'wins:dice': done.won, best, worst: 500 });
    expect(tally.won! - tally.lost!).toBe(done.returned - done.wagered);
    expect(tally.streak).toBeGreaterThanOrEqual(1);
  });

  it('takes one run a second, and only the plans the game can play', { timeout: 20_000 }, async () => {
    const { c } = await sit('sk_gap', 'dice');
    c.send({ t: 'skip', aid: id(), plan: plan({ bets: 5 }) });
    await c.next((m) => m.t === 'skip');
    c.send({ t: 'skip', aid: id(), plan: plan({ bets: 5 }) });
    expect(await err(c)).toMatchObject({ code: 'RATE_LIMITED' });
    await rest();
    const bad = id();
    c.send({ t: 'skip', aid: bad, plan: plan({ bet: { type: 'drop' } }) });
    expect(await err(c)).toMatchObject({ code: 'BAD_REQUEST', ref: bad });
  });

  it('is only for the online games, and only from a seat with chips', { timeout: 20_000 }, async () => {
    const { c } = await sit('sk_bj', 'blackjack', 100_000);
    c.send({ t: 'skip', aid: id(), plan: plan({ bet: { type: 'bet', amount: 1_000 } }) });
    expect(await err(c)).toMatchObject({ code: 'BAD_REQUEST' });
    const { token } = await login('sk_none');
    const w = (await connect('solo/dice', token)).client!;
    await w.next((m) => m.t === 'table');
    w.send({ t: 'skip', aid: id(), plan: plan() });
    expect(await err(w)).toMatchObject({ code: 'NOT_SEATED' });
  });

  it('lands the rocket and flies on at Crash alone; with someone else at the table it plays out', { timeout: 20_000 }, async () => {
    const { c } = await sit('sk_crash', 'crash');
    c.send({ t: 'skip', aid: id(), plan: { bet: { type: 'bet', amount: 500, auto: 200 }, moves: [], bets: 50, profit: null, loss: null } });
    const t = await c.next<any>((m) => m.t === 'table');
    const { done } = await c.next<{ t: string; done: SkipDone }>((m) => m.t === 'skip');
    expect(done.bets).toBe(50);
    expect(t.view.phase).toBe('betting');
    expect(t.view.deadline).toBeGreaterThan(Date.now());
    expect(t.you.stack).toBe(1_000_000 - done.wagered + done.returned);

    const ada = await login('sk_two_a');
    const bea = await login('sk_two_b');
    const floor = env.FLOOR.get(env.FLOOR.idFromName('main')) as DurableObjectStub<CasinoFloor>;
    const made = await floor.createLobby({ game: 'crash', visibility: 'public', accountId: ada.profile.id, ip: '10.9.9.9' });
    if ('error' in made) throw new Error(made.error);
    const tab = env.TABLE.get(env.TABLE.idFromName(made.tableId)) as DurableObjectStub<CasinoTable>;
    await tab.init({ name: made.tableId, game: 'crash', variant: '', mode: 'multi', visibility: 'public', pin: null });
    const [a, b] = [(await connect(`table/${made.tableId}`, ada.token)).client!, (await connect(`table/${made.tableId}`, bea.token)).client!];
    for (const x of [a, b]) {
      await x.next((m) => m.t === 'table');
      x.send({ t: 'buyin', aid: id('b'), amount: 100_000 });
      await x.next((m) => m.t === 'seat' && m.status === 'seated');
    }
    a.send({ t: 'skip', aid: id(), plan: { bet: { type: 'bet', amount: 500, auto: 200 }, moves: [], bets: 5, profit: null, loss: null } });
    expect(await err(a)).toMatchObject({ code: 'WRONG_PHASE' });
  });
});
