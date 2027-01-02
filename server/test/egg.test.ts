// The easter egg (server/src/egg.ts): what counts as an amount, that it pays it every time, and that
// nobody else hears of it.

import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { connect, login } from './helpers.ts';
import { HELLO_MOST, helloAmount } from '../src/egg.ts';
import { DOLLAR } from '../../shared/src/money.ts';

const account = async (id: number) => (await env.DB.prepare(`SELECT balance, in_play FROM casino_accounts WHERE id = ?1`).bind(id).first<{ balance: number; in_play: number }>())!;
const ledger = async (id: number) => (await env.DB.prepare(`SELECT COALESCE(SUM(amount), 0) AS n FROM casino_ledger WHERE account_id = ?1`).bind(id).first<{ n: number }>())!.n;
const rest = (ms = 150) => new Promise((r) => setTimeout(r, ms));

describe('hello', () => {
  it('takes any amount, in the ways people write one', () => {
    const is: [string, number][] = [
      ['5000000', 5e6], ['1', 1], [' $1,234,567 ', 1_234_567], ['12.50', 12.5], ['5 000 000', 5e6], ['.5', 0.5],
      ['5k', 5e3], ['2.5 million', 2.5e6], ['3b', 3e9], ['$1 Trillion!', 1e12], ['700 dollars', 700],
    ];
    for (const [text, dollars] of is) expect(helloAmount('Hello', text), text).toBe(Math.round(dollars * DOLLAR));
    expect(helloAmount('hello', '9'.repeat(200))).toBe(HELLO_MOST);
    for (const no of ['0', '-5', 'hi', '', '$', 'k', '5 apples', '1e9', '12,34', '0.001']) expect(helloAmount('hello', no), no).toBeNull();
    for (const name of ['hello1', 'othello', 'Ace']) expect(helloAmount(name, '5000')).toBeNull();
  });

  it('pays it every time, and nobody else hears', { timeout: 30_000 }, async () => {
    const ada = await login('egg_ada');
    const bea = await login('egg_bea');
    const a = (await connect('floor', ada.token)).client!;
    const b = (await connect('floor', bea.token)).client!;
    for (const c of [a, b]) await c.next((m) => m.t === 'hello');
    await rest();
    const was = (await account(ada.profile.id)).balance;
    b.msgs.length = 0;
    for (const [i, text] of ['5000000', '5000000', '12.50'].entries()) {
      a.send({ t: 'dm.to', name: i ? 'HELLO' : 'hello', text });
      const amount = helloAmount('hello', text)!;
      expect(await a.next<any>((m) => m.t === 'egg')).toMatchObject({ amount });
    }
    const now = was + 2 * 5_000_000 * DOLLAR + 1_250;
    expect((await account(ada.profile.id)).balance).toBe(now);
    expect(await ledger(ada.profile.id)).toBe(now);

    // up to the most there is, exactly, and then no more
    a.send({ t: 'dm.to', name: 'hello', text: '999 trillion' });
    expect(await a.next<any>((m) => m.t === 'egg')).toMatchObject({ amount: HELLO_MOST - now, balance: HELLO_MOST });
    a.send({ t: 'dm.to', name: 'hello', text: '1' });
    expect(await a.next<any>((m) => m.t === 'dm.no')).toMatchObject({ to: 0, msg: expect.stringContaining('all the money there is') });
    expect(await ledger(ada.profile.id)).toBe(HELLO_MOST);

    // anything that isn't an amount is an ordinary line to somebody who isn't there
    a.send({ t: 'dm.to', name: 'hello', text: 'anybody home?' });
    expect(await a.next<any>((m) => m.t === 'dm.no')).toMatchObject({ code: 'UNDELIVERED', msg: 'Nobody here is called hello.' });
    await rest();
    expect(b.msgs.filter((m) => (m.t === 'chat' && !m.backlog) || m.t === 'dm' || m.t === 'egg')).toEqual([]);

    // the old words are only words now
    a.send({ t: 'say', text: 'Hello 1000000' });
    expect((await b.next<any>((m) => m.t === 'chat' && !m.backlog)).lines[0].text).toBe('Hello 1000000');
  });
});
