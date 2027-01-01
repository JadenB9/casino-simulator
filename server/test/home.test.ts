import { describe, it, expect } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { runInDurableObject } from 'cloudflare:test';
import type { CasinoFloor } from '../src/floor/index.ts';
import { ORIGIN, TEST_PASSWORD, api, connect, type Client } from './helpers.ts';
import { LIFTS } from '../../shared/src/lifts.ts';
import { inRect, ZONES } from '../../shared/src/zones.ts';
import { RECORDS } from '../../shared/src/play/home.ts';

// 2.2: the apartments through the real floor object: anyone rides up to anyone's, straight from one
// to another too; what's in one works for whoever is over, is heard by everyone there and by nobody
// in any other; and there is one game of poker at its table, for everybody there.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const floor = (): DurableObjectStub<CasinoFloor> => env.FLOOR.get(env.FLOOR.idFromName('main'));

interface Guest {
  id: number;
  name: string;
  token: string;
  c: Client;
}

let house = 0;
/** Log in (each from a house of their own: only so many new accounts come from one) and stand in front of the casino's elevator. */
async function arrive(name: string): Promise<Guest> {
  const res = await exports.default.fetch(
    new Request('http://casino.test/casino/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': `10.22.0.${++house}` },
      body: JSON.stringify({ name, password: TEST_PASSWORD }),
    }),
  );
  expect(res.status).toBe(200);
  const { token } = (await res.json()) as { token: string };
  const { client } = await connect('floor', token);
  const hello = await client!.next<any>((m) => m.t === 'hello');
  client!.send({ t: 'st', x: LIFTS.casino.x + 100, z: LIFTS.casino.z, r: 0 });
  await wait(40);
  return { id: hello.you.id, name, token, c: client! };
}
/** An apartment of its own, with these in it. */
async function owns(g: Guest, items: string[] = []): Promise<void> {
  await runInDurableObject(floor(), (i) => (i as unknown as { tower: { upsert(a: object): void } }).tower.upsert({ id: g.id, name: g.name, tier: 1, items }));
}
async function rideTo(g: Guest, apt: number): Promise<void> {
  g.c.send({ t: 'lift', to: 'home', apt });
  const tp = await g.c.next<any>((m) => m.t === 'tp' || m.t === 'lift.no');
  expect(tp).toMatchObject({ t: 'tp' });
  expect(inRect(ZONES.home, tp.x, tp.z)).toBe(true);
  g.c.send({ t: 'st', x: tp.x, z: tp.z, r: tp.r });
  await wait(30);
}
const bye = async (...gs: Guest[]) => {
  for (const { c } of gs) if (!c.closed) c.ws.close(1000, 'bye');
  await wait(40);
};
const poker = async (g: Guest, body: object = {}) => {
  const r = await api('tables/home', g.token, { method: 'POST', body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json()) as any };
};
const BLINDS = { min: 1000, max: 1000, step: 500 };

describe('the apartments', () => {
  it('anyone rides to anyone’s, and from one straight to the next', async () => {
    const [a, b, g] = [await arrive('home_go_a'), await arrive('home_go_b'), await arrive('home_go_g')];
    await owns(a);
    await owns(b);
    await rideTo(g, a.id);
    await rideTo(g, b.id);
    // the one they're in is no ride, and neither is one that isn't there
    g.c.send({ t: 'lift', to: 'home', apt: b.id });
    expect((await g.c.next<any>((m) => m.t === 'lift.no')).msg).toMatch(/already/);
    g.c.send({ t: 'lift', to: 'home', apt: g.id });
    expect((await g.c.next<any>((m) => m.t === 'lift.no')).msg).toMatch(/no apartment there/);
    await bye(a, b, g);
  });

  it('a guest’s record, channel and tune are everyone’s there, and nobody’s next door', async () => {
    const [a, g, n] = [await arrive('home_on_a'), await arrive('home_on_g'), await arrive('home_on_n')];
    await owns(a);
    await owns(n);
    await rideTo(a, a.id);
    await rideTo(g, a.id);
    await rideTo(n, n.id);
    const at = (thing: string) => `apt:${a.id}:${thing}`;
    g.c.send({ t: 'play', at: at('music'), m: { k: 'put', t: 2 } });
    const on = await a.c.next<any>((m) => m.t === 'play' && m.at === at('music'));
    expect(RECORDS[on.s.t]).toBe('Neon Groove');
    expect(Math.abs(on.s.at - Date.now())).toBeLessThan(5000);
    g.c.send({ t: 'play', at: at('tv'), m: { k: 'tune', c: 3 } });
    expect((await a.c.next<any>((m) => m.t === 'play' && m.at === at('tv'))).s.c).toBe(3);
    g.c.send({ t: 'play', at: at('piano'), m: { k: 'join' } });
    await a.c.next<any>((m) => m.t === 'play' && m.at === at('piano') && m.s.p?.id === g.id);
    g.c.send({ t: 'play', at: at('piano'), m: { k: 'keys', s: 'aaeb' } });
    expect((await a.c.next<any>((m) => m.t === 'play' && m.at === at('piano') && m.ev.length > 0)).ev[0]).toMatchObject({ k: 'keys', by: g.id, s: 'aaeb' });
    // one at a time on the bench
    a.c.send({ t: 'play', at: at('piano'), m: { k: 'join' } });
    expect((await a.c.next<any>((m) => m.t === 'play.no')).msg).toBe('home_on_g is playing.');
    // next door it's as quiet as it was, and their things can't be worked from there
    expect(n.c.msgs.some((m: any) => m.t === 'play')).toBe(false);
    n.c.send({ t: 'play', at: at('tv'), m: { k: 'tune', c: 0 } });
    expect((await n.c.next<any>((m) => m.t === 'play.no')).msg).toBeTruthy();
    // whoever comes up later is told how it all stands
    const late = await arrive('home_on_l');
    await rideTo(late, a.id);
    late.c.send({ t: 'plays' });
    const plays = await late.c.next<any>((m) => m.t === 'plays');
    expect(plays.list.find((p: any) => p.at === at('tv')).s.c).toBe(3);
    await bye(a, g, n, late);
  });

  it('has one game of poker, which whoever is over sits down at', async () => {
    const [a, g, n] = [await arrive('home_deal_a'), await arrive('home_deal_g'), await arrive('home_deal_n')];
    await owns(a);
    await owns(n);
    // (not from downstairs)
    expect((await poker(g)).status).toBe(403);
    await rideTo(a, a.id);
    await rideTo(g, a.id);
    await rideTo(n, n.id);
    expect(await poker(a)).toEqual({ status: 200, body: {} });
    const mine = await poker(a, { limits: BLINDS });
    expect(mine.status).toBe(200);
    expect(mine.body.lobby).toMatchObject({ game: 'holdem' });
    // the guest finds that game, whether they ask for it or try to start one of their own
    expect((await poker(g)).body.tableId).toBe(mine.body.tableId);
    expect((await poker(g, { limits: BLINDS })).body.tableId).toBe(mine.body.tableId);
    // and next door has none
    expect(await poker(n)).toEqual({ status: 200, body: {} });
    await bye(a, g, n);
  });

  it('a table that closed makes way for the next game', async () => {
    const a = await arrive('home_again_a');
    await owns(a);
    await rideTo(a, a.id);
    const first = (await poker(a, { limits: BLINDS })).body.tableId;
    await runInDurableObject(floor(), (i) => (i as unknown as { tower: { dropTable(apt: number, id: string, now: number): void } }).tower.dropTable(a.id, first, Date.now() + 60_000));
    expect((await poker(a)).body).toEqual({});
    const next = (await poker(a, { limits: BLINDS })).body.tableId;
    expect(next).toBeTruthy();
    expect(next).not.toBe(first);
    await bye(a);
  });

});
