// "Hello 1000000" (server/src/egg.ts): a million once per account, wherever there is chat, and the
// line is never passed on.

import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { connect, login } from './helpers.ts';
import { HELLO_PAYS, isHello } from '../src/egg.ts';

const balance = async (id: number) => (await env.DB.prepare(`SELECT balance FROM casino_accounts WHERE id = ?1`).bind(id).first<{ balance: number }>())!.balance;
const paid = async (id: number) => (await env.DB.prepare(`SELECT count(*) AS n FROM casino_ledger WHERE op_id = ?1 AND kind = 'grant'`).bind(`egg:hello:${id}`).first<{ n: number }>())!.n;
const rest = (ms = 150) => new Promise((r) => setTimeout(r, ms));

describe('Hello 1000000', () => {
  it('is those words and nothing near them', () => {
    for (const yes of ['Hello 1000000', 'hello 1000000', ' HELLO 1,000,000! ', 'Hello, 1000000', 'hello $1,000,000']) expect(isHello(yes)).toBe(true);
    for (const no of ['Hello', '1000000', 'Hello 100000', 'Hello 10000000', 'hello 1000000 please', 'say Hello 1000000', 'Othello 1000000']) expect(isHello(no)).toBe(false);
  });

  it('pays a million once, whoever hears nothing of it', { timeout: 20_000 }, async () => {
    const ada = await login('egg_ada');
    const bea = await login('egg_bea');
    const a = (await connect('floor', ada.token)).client!;
    const b = (await connect('floor', bea.token)).client!;
    for (const c of [a, b]) await c.next((m) => m.t === 'hello');
    await rest();
    const was = await balance(ada.profile.id);
    b.msgs.length = 0;
    // twice at once: one payment
    a.send({ t: 'say', text: 'Hello 1000000' });
    a.send({ t: 'say', text: 'Hello 1000000' });
    const egg = await a.next<any>((m) => m.t === 'egg');
    expect(egg).toMatchObject({ amount: HELLO_PAYS, balance: was + HELLO_PAYS });
    expect(await a.next<any>((m) => m.t === 'chat.no')).toMatchObject({ msg: expect.stringContaining('only comes once') });
    // a private message with it in is the same thing, and isn't sent
    a.send({ t: 'dm', to: bea.profile.id, text: 'hello 1,000,000' });
    await a.next<any>((m) => m.t === 'chat.no');
    expect(await balance(ada.profile.id)).toBe(was + HELLO_PAYS);
    expect(await paid(ada.profile.id)).toBe(1);
    await rest();
    expect(b.msgs.filter((m) => (m.t === 'chat' && !m.backlog) || m.t === 'dm' || m.t === 'egg')).toEqual([]);
    // anything else is still said to everyone
    a.send({ t: 'say', text: 'Hello everyone' });
    expect((await b.next<any>((m) => m.t === 'chat' && !m.backlog)).lines[0].text).toBe('Hello everyone');
  });
});
