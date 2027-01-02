// The regulars at a real table (server/src/table/bots.ts): they come once a single player has
// chips down, play their hands, wait for the player rather than run the clock out, leave no trace
// in the bank, make way for people, and go when the last person does.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import type { CasinoTable } from '../src/table/host.ts';
import type { CasinoFloor } from '../src/floor/index.ts';
import { ASK_EVERY_MS, ASK_GAMES, FIRST_ASK_MS, FloorRegulars, tableBots } from '../src/floor/regulars.ts';
import { PACE } from '../src/table/bots.ts';
import { cryptoRng } from '../../shared/src/rng.ts';
import { botsPlay } from '../../shared/src/bots/play.ts';
import { api, connect, featsHad, login, type Client } from './helpers.ts';

let aid = 0;
const id = () => `bt${++aid}`;
const stubOf = (name: string) => env.TABLE.get(env.TABLE.idFromName(name)) as DurableObjectStub<CasinoTable>;
const botsIn = (m: any) => m.members.filter((x: any) => x.bot);

beforeAll(() => void (PACE.scale = 0.02));
afterAll(() => void (PACE.scale = 1));

async function sit(name: string, game: string, more = '&bots=1', chips = 1_000_000) {
  const { token, profile } = await login(name);
  await featsHad(profile.id);
  const c = (await connect(`solo/${game}`, token, more)).client!;
  const table = await c.next<any>((m) => m.t === 'table');
  c.send({ t: 'buyin', aid: id(), amount: chips });
  await c.next((m) => m.t === 'seat' && m.status === 'seated');
  return { c, token, me: profile.id as number, table, name: table.meta.tableId as string };
}

/** The latest view and members, following the socket. */
function follow(c: Client) {
  const at = { view: null as any, members: [] as any[], stack: 0, events: [] as any[] };
  c.ws.addEventListener('message', (e) => {
    const m = JSON.parse(String(e.data));
    if (m.t === 'ev') {
      at.view = m.view;
      at.events.push(...m.events);
    }
    if (m.t === 'members') at.members = m.members;
    if (m.t === 'seat') at.stack = m.stack;
  });
  return at;
}

const until = async (what: string, ok: () => boolean, ms = 8_000) => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`waited too long for ${what}`);
    await new Promise((r) => setTimeout(r, 15));
  }
};

describe('bots at a single player\'s table', () => {
  it('sit down, play blackjack round after round and wait for the player', { timeout: 40_000 }, async () => {
    const { c, me, table, name } = await sit('bt_jack', 'blackjack');
    expect(table.meta.mode).toBe('solo');
    expect(table.meta.config).toMatchObject({ mode: 'multi', maxSeats: 7 });
    expect(table.meta.bots).toBeGreaterThanOrEqual(2);
    const at = follow(c);
    await until('company', () => at.members.filter((m) => m.bot).length === table.meta.bots);
    for (const b of at.members.filter((m) => m.bot)) {
      expect(b.accountId).toBeLessThan(0);
      expect(b.connected).toBe(true);
      expect(b.stack).toBeGreaterThan(0);
    }
    const seat = at.members.find((m) => m.accountId === me).seat;
    let stack = 1_000_000;
    for (let round = 0; round < 3; round++) {
      await until('betting', () => at.view?.phase === 'betting', 9_000);
      // everyone else has bet and is ready; the table has no clock on it and doesn't deal without you
      await until('their bets', () => at.members.filter((m) => m.bot).every((m) => at.view.bets[m.seat] > 0 && m.ready));
      expect(at.view.deadline).toBeNull();
      expect(at.view.phase).toBe('betting');
      c.send({ t: 'act', aid: id(), a: { type: 'bet', amount: 5_000 } });
      c.send({ t: 'ready', on: true });
      await until('the deal', () => at.view.phase !== 'betting');
      for (let i = 0; i < 400 && at.view.phase !== 'results'; i++) {
        if (at.view.phase === 'insurance' && at.view.spots.find((s: any) => s.seat === seat)?.insurance === 'offered') c.send({ t: 'act', aid: id(), a: { type: 'insurance', take: false } });
        else if (at.view.turn?.seat === seat) {
          expect(at.view.deadline).toBeNull();
          c.send({ t: 'act', aid: id(), a: { type: 'stand' } });
        }
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(at.view.phase).toBe('results');
      expect(at.view.spots.length).toBeGreaterThan(2);
      const mine = at.view.spots.find((s: any) => s.seat === seat);
      stack += mine.returned - mine.wagered;
      await until('the chips', () => at.stack === stack);
      // the next round comes when it always does: the wait wasn't added to it
      expect(at.view.deadline! - Date.now()).toBeLessThan(6_000);
    }
    await runInDurableObject(stubOf(name), (_, state) => {
      const ops = state.storage.sql.exec<{ account_id: number }>(`SELECT DISTINCT account_id FROM outbox`).toArray();
      expect(ops).toEqual([{ account_id: me }]);
    });
    // standing up sends the bots home and leaves the table as new
    c.send({ t: 'leave' });
    await until('goodbye', () => c.closed !== null);
    await runInDurableObject(stubOf(name), (_, state) => {
      expect(state.storage.sql.exec(`SELECT * FROM members`).toArray()).toEqual([]);
      const s = JSON.parse(state.storage.sql.exec<{ json: string }>(`SELECT json FROM state`).one().json);
      expect(s).toMatchObject({ phase: 'idle', bets: {} });
    });
    const led = await env.DB.prepare(`SELECT count(*) AS n FROM casino_ledger WHERE account_id <= 0`).first<{ n: number }>();
    expect(led!.n).toBe(0);
    const row = await env.DB.prepare(`SELECT balance, in_play FROM casino_accounts WHERE id = ?1`).bind(me).first();
    expect(row).toEqual({ balance: 5_000_000 - 1_000_000 + stack, in_play: 0 });
  });

  it('come only when asked, and the next sitting chooses again', { timeout: 20_000 }, async () => {
    const a = await sit('bt_alone', 'roulette', '');
    expect(a.table.meta.config.mode).toBe('solo');
    expect(a.table.meta.bots).toBeUndefined();
    a.c.send({ t: 'leave' });
    await until('goodbye', () => a.c.closed !== null);
    const b = (await connect('solo/roulette', a.token, '&bots=1')).client!;
    const again = await b.next<any>((m) => m.t === 'table');
    expect(again.meta.config).toMatchObject({ mode: 'multi', maxSeats: 8 });
    expect(again.meta.bots).toBeGreaterThan(0);
    // not at a machine, nor at hold'em (it has its own)
    for (const game of ['slots', 'holdem', 'dice']) {
      const d = (await connect(`solo/${game}`, a.token, '&bots=1')).client!;
      const t = await d.next<any>((m) => m.t === 'table');
      expect(t.meta.config.mode).toBe('solo');
      expect(t.meta.bots).toBeUndefined();
    }
  });

  it('leave a run at Crash to be skipped', { timeout: 20_000 }, async () => {
    const { c } = await sit('bt_crash', 'crash', '&bots=1', 1_000_000);
    const at = follow(c);
    await until('company', () => at.members.some((m) => m.bot));
    const plan = { bet: { type: 'bet', amount: 100, auto: 150 }, moves: [], bets: 40, profit: null, loss: null };
    let done: any = null;
    for (let i = 0; i < 40 && !done; i++) {
      const a = id();
      c.send({ t: 'skip', aid: a, plan });
      const m = await c.next<any>((x) => (x.t === 'skip' && x.aid === a) || (x.t === 'err' && x.ref === a));
      if (m.t === 'skip') done = m.done;
      else await new Promise((r) => setTimeout(r, 1_050));
    }
    expect(done).toMatchObject({ bets: 40, why: 'bets' });
  });
});

describe('bots at a party\'s table', () => {
  it('come at the leader\'s word, play, and give up their chairs to people', { timeout: 40_000 }, async () => {
    const lead = await login('bt_lead');
    const pal = await login('bt_pal');
    const made = await (await api('tables', lead.token, { method: 'POST', body: JSON.stringify({ game: 'war', visibility: 'public' }) })).json<any>();
    const tableId = made.tableId as string;
    const a = (await connect(`table/${tableId}`, lead.token)).client!;
    const first = await a.next<any>((m) => m.t === 'table');
    expect(first.meta.bots).toBeUndefined();
    const at = follow(a);
    a.send({ t: 'buyin', aid: id(), amount: 500_000 });
    await a.next((m) => m.t === 'seat' && m.status === 'seated');
    a.send({ t: 'bots', n: 5 });
    // six seats: one is the leader's and two stay open for people
    await until('three of them', () => at.members.filter((m) => m.bot).length === 3);
    const b = (await connect(`table/${tableId}`, pal.token)).client!;
    await b.next((m) => m.t === 'table');
    b.send({ t: 'bots', n: 0 });
    expect(await b.next<any>((m) => m.t === 'err')).toMatchObject({ code: 'NOT_LEADER' });
    await until('one to stand up', () => at.members.length === 4 && at.members.filter((m) => m.bot).length === 2);
    a.send({ t: 'start' });
    b.send({ t: 'buyin', aid: id(), amount: 500_000 });
    await b.next((m) => m.t === 'seat' && m.status === 'seated');
    await until('their bets', () => at.members.filter((m) => m.bot).every((m) => at.view?.phase === 'betting' && at.view.seats[m.seat]?.bet > 0));
    a.send({ t: 'ready', on: true });
    b.send({ t: 'ready', on: true });
    await until('a round without us', () => at.events.some((e) => e.type === 'deal'));
    // the leader goes: the lead passes to the other person, never to a bot
    a.send({ t: 'leave' });
    await until('goodbye', () => a.closed !== null);
    const after = await b.next<any>((m) => m.t === 'members' && m.leader === pal.profile.id, 6_000);
    expect(botsIn(after).length).toBeGreaterThan(0);
    b.send({ t: 'leave' });
    await until('goodbye', () => b.closed !== null);
    await runInDurableObject(stubOf(tableId), (_, state) => {
      expect(state.storage.sql.exec(`SELECT * FROM members`).toArray()).toEqual([]);
      expect(state.storage.sql.exec(`SELECT * FROM deadlines WHERE name = 'close'`).toArray()).toHaveLength(1);
    });
  });

  it('make up a hold\'em table, raked like any table with bots', { timeout: 40_000 }, async () => {
    const lead = await login('bt_holdem');
    const made = await (await api('tables', lead.token, { method: 'POST', body: JSON.stringify({ game: 'holdem', visibility: 'private' }) })).json<any>();
    const a = (await connect(`table/${made.tableId}`, lead.token, `&pin=${made.pin}`)).client!;
    const t = await a.next<any>((m) => m.t === 'table');
    const at = follow(a);
    a.send({ t: 'buyin', aid: id(), amount: t.meta.config.buyIn.max });
    await a.next((m) => m.t === 'seat' && m.status === 'seated');
    a.send({ t: 'bots', n: 4 });
    await until('four of them', () => at.members.filter((m) => m.bot).length === 4);
    a.send({ t: 'start' });
    const me = at.members.find((m) => !m.bot).seat;
    // fold every hand until a few have been played out by the bots
    // (once a turn: asked again every moment until the answer came, a busy computer's table took it for a flood and hung up)
    let asked: unknown = null;
    for (let i = 0; i < 1_400 && at.events.filter((e) => e.type === 'handEnd').length < 2; i++) {
      if (at.view?.turn?.seat === me && at.view !== asked) {
        asked = at.view;
        a.send({ t: 'act', aid: id(), a: { type: at.view.legal?.check ? 'check' : 'fold' } });
      }
      expect(a.closed).toBeNull();
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(at.events.filter((e) => e.type === 'handEnd').length).toBeGreaterThanOrEqual(2);
  });
});

describe('a bot asking you over', () => {
  it('opens its table when you say yes, already under way with bots at it', { timeout: 30_000 }, async () => {
    const { token, profile } = await login('bt_asked');
    const f = (await connect('floor', token)).client!;
    await f.next((m) => m.t === 'hello');
    const floor = env.FLOOR.get(env.FLOOR.idFromName('main')) as DurableObjectStub<CasinoFloor>;
    const ask = (from: number, game: 'war' | 'holdem') => runInDurableObject(floor, (o) => o.invites.fromBot(profile.id, from, game, Date.now()));
    expect(await ask(-3, 'war')).toBe(true);
    const { invite } = await f.next<any>((m) => m.t === 'invited');
    expect(invite.from.id).toBe(-3);
    expect(invite.from.name).toMatch(/\(bot\)$/);
    expect(invite.lobby).toMatchObject({ players: 0, bots: 3, started: true });
    // no table yet: it costs nothing to be asked
    expect(await runInDurableObject(stubOf(invite.tableId), (o) => o.summary())).toBeNull();
    // the same bot doesn't ask someone who wants no invites
    f.send({ t: 'invite.dnd', on: true });
    await new Promise((r) => setTimeout(r, 50));
    expect(await ask(-4, 'war')).toBe(false);
    f.send({ t: 'invite.dnd', on: false });
    f.send({ t: 'invite.take', id: invite.id, x: 0, z: 0, r: 0 });
    const go = await f.next<any>((m) => m.t === 'invite.go');
    expect(go).toMatchObject({ tableId: invite.tableId, game: 'war' });
    const c = (await connect(`table/${go.tableId}`, token)).client!;
    const t = await c.next<any>((m) => m.t === 'table');
    expect(t.leader).toBe(profile.id);
    expect(t.meta).toMatchObject({ started: true, visibility: 'public', bots: 3 });
    expect(botsIn(t)).toHaveLength(3);
    expect(botsIn(t).map((b: any) => b.accountId)).toContain(-3);
    // they play on while you look for your chips, and you're dealt in when you have them
    const at = follow(c);
    await until('a round of their own', () => at.events.some((e) => e.type === 'deal'), 12_000);
    c.send({ t: 'buyin', aid: id(), amount: 500_000 });
    await until('your seat', () => at.members.some((m) => m.accountId === profile.id && m.status === 'seated'));
    c.send({ t: 'leave' });
    await until('goodbye', () => c.closed !== null);
    f.ws.close();
  });

  it('is left alone until there is time for it, and asks less the less you answer', async () => {
    const asked: number[] = [];
    let free = false;
    const r = new FloorRegulars({ rng: cryptoRng(), free: () => free, ask: (_id, _from, _game, now) => (asked.push(now), true) });
    let now = 1_000_000;
    const walk = (ms: number) => {
      for (const end = now + ms; now < end; now += 1_000) r.saw(7, now);
    };
    walk(FIRST_ASK_MS * 3);
    expect(asked).toEqual([]);
    free = true;
    walk(30_000);
    expect(asked).toHaveLength(1);
    walk(4 * 3_600_000);
    const gaps = asked.slice(1).map((t, i) => t - asked[i]!);
    expect(gaps[0]).toBeGreaterThanOrEqual(ASK_EVERY_MS);
    expect(gaps.at(-1)!).toBeGreaterThan(gaps[0]!);
    expect(asked.length).toBeLessThan(12);
    r.joined(7);
    walk(ASK_EVERY_MS * 30);
    expect(asked.length).toBeGreaterThan(gaps.length);
  });

  it('has a table of its own for every game it asks about', () => {
    for (const game of ASK_GAMES) {
      const bots = tableBots(-5, game);
      expect(new Set(bots).size).toBe(bots.length);
      expect(bots[0]).toBe(-5);
      expect(botsPlay(game)).toBe(true);
    }
  });
});
