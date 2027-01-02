// The easter egg (server/src/egg.ts): what counts as an amount, that it pays it every time, and that
// nobody else hears of it.

import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { connect, login } from './helpers.ts';
import { HELLO_MOST, helloAmount } from '../src/egg.ts';
import { BLOCK, DOLLAR, fortune } from '../../shared/src/money.ts';

const account = async (id: number) => (await env.DB.prepare(`SELECT balance, blocks, in_play FROM casino_accounts WHERE id = ?1`).bind(id).first<{ balance: number; blocks: number; in_play: number }>())!;
const ledger = async (id: number) => (await env.DB.prepare(`SELECT COALESCE(SUM(amount), 0) AS n, COALESCE(SUM(blocks), 0) AS b FROM casino_ledger WHERE account_id = ?1`).bind(id).first<{ n: number; b: number }>())!;
/** What an account holds, and what its ledger adds up to: the same, to the cent, at any size. */
const holds = async (id: number) => {
  const a = await account(id);
  const l = await ledger(id);
  expect(fortune(l.n, l.b)).toBe(fortune(a.balance + a.in_play, a.blocks));
  return fortune(a.balance, a.blocks);
};
const rest = (ms = 150) => new Promise((r) => setTimeout(r, ms));

describe('hello', () => {
  it('takes any amount, in the ways people write one', () => {
    const is: [string, number][] = [
      ['5000000', 5e6], ['1', 1], [' $1,234,567 ', 1_234_567], ['12.50', 12.5], ['5 000 000', 5e6], ['.5', 0.5],
      ['5k', 5e3], ['2.5 million', 2.5e6], ['3b', 3e9], ['$1 Trillion!', 1e12], ['700 dollars', 700],
    ];
    for (const [text, dollars] of is) expect(helloAmount('Hello', text), text).toBe(BigInt(Math.round(dollars * DOLLAR)));
    const big: [string, bigint][] = [
      ['5 quadrillion', 5n * 10n ** 17n], ['12.34 octillion', 1234n * 10n ** 27n], ['123456789012345678901234567.89', 12345678901234567890123456789n],
    ];
    for (const [text, cents] of big) expect(helloAmount('hello', text), text).toBe(cents);
    for (const most of ['9'.repeat(200), 'infinite', 'Infinity', 'unlimited money', '∞']) expect(helloAmount('hello', most), most).toBe(HELLO_MOST);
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
      const amount = Number(helloAmount('hello', text)!);
      expect(await a.next<any>((m) => m.t === 'egg')).toMatchObject({ amount });
    }
    const now = was + 2 * 5_000_000 * DOLLAR + 1_250;
    expect(await account(ada.profile.id)).toMatchObject({ balance: now, blocks: 0 });
    expect(await holds(ada.profile.id)).toBe(BigInt(now));

    // a fortune: the balance stays small enough to play with, and every digit counts
    const say = async (text: string) => {
      a.send({ t: 'dm.to', name: 'hello', text });
      return a.next<any>((m) => m.t === 'egg');
    };
    let total = BigInt(now);
    for (const text of ['999 trillion', '123456789012345678.91', '7 quintillion']) {
      const m = await say(text);
      const given = helloAmount('hello', text)!;
      total += given;
      expect(fortune(m.amount, m.amountBlocks)).toBe(given);
      expect(fortune(m.balance, m.blocks)).toBe(total);
      expect(m.balance).toBeGreaterThanOrEqual(BLOCK);
      expect(m.balance).toBeLessThan(2 * BLOCK);
      expect(await holds(ada.profile.id)).toBe(total);
    }

    // up to the most there is, exactly, and then no more
    const last = await say('infinite');
    expect(fortune(last.balance, last.blocks)).toBe(HELLO_MOST);
    expect(fortune(last.amount, last.amountBlocks)).toBe(fortune(last.balance, last.blocks) - total);
    expect(await holds(ada.profile.id)).toBe(fortune(last.balance, last.blocks));
    a.send({ t: 'dm.to', name: 'hello', text: '1' });
    expect(await a.next<any>((m) => m.t === 'dm.no')).toMatchObject({ to: 0, msg: expect.stringContaining('all the money there is') });
    expect(await holds(ada.profile.id)).toBe(fortune(last.balance, last.blocks));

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
