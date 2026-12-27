// Deleting an account (POST me/delete): what goes, what stays, and that nothing made for the
// old account opens anybody else's.

import { describe, it, expect } from 'vitest';
import { env } from 'cloudflare:workers';
import { TEST_PASSWORD, api, connect, login } from './helpers.ts';

const del = (token: string, password: unknown = TEST_PASSWORD) => api('me/delete', token, { method: 'POST', body: JSON.stringify({ password }) });
const count = async (sql: string, ...args: unknown[]) => (await env.DB.prepare(sql).bind(...args).first<{ n: number }>())!.n;

describe('deleting an account', () => {
  it('takes the password, and only the password of that account', async () => {
    const { token, profile } = await login('DelWrong');
    expect((await api('me/delete', 'nonsense', { method: 'POST', body: '{}' })).status).toBe(401);
    expect((await del(token, null)).status).toBe(400);
    expect((await del(token, 'not-the-password')).status).toBe(403);
    expect(await count(`SELECT COUNT(*) AS n FROM casino_accounts WHERE id = ?1 AND name = 'DelWrong'`, profile.id)).toBe(1);
  });

  it('empties everything, refuses the old token, and frees the name for a new id', async () => {
    const { token, profile } = await login('DelMe');
    const other = await login('DelOther');
    await env.DB.prepare(`INSERT INTO casino_transfers (op_id, from_id, to_id, amount, note, at) VALUES ('del-t', ?1, ?2, 5, 'a private word', 1)`).bind(profile.id, other.profile.id).run();
    await env.DB.prepare(`INSERT INTO casino_items (account_id, item, price, bought_at, op_id) VALUES (?1, 'statue', 5, 1, 'del-i')`).bind(profile.id).run();

    expect((await del(token)).status).toBe(200);

    const tables = (await env.DB.prepare(`SELECT m.name AS name FROM sqlite_master m JOIN pragma_table_info(m.name) c ON c.name = 'account_id' WHERE m.type = 'table' AND m.name LIKE 'casino_%'`).all<{ name: string }>()).results;
    expect(tables.length).toBeGreaterThan(10);
    for (const { name } of tables) expect([name, await count(`SELECT COUNT(*) AS n FROM ${name} WHERE account_id = ?1`, profile.id)]).toEqual([name, 0]);
    expect(await env.DB.prepare(`SELECT amount, note FROM casino_transfers WHERE op_id = 'del-t'`).first()).toEqual({ amount: 5, note: null });
    expect(await count(`SELECT COUNT(*) AS n FROM casino_ledger WHERE account_id = ?1`, other.profile.id)).toBeGreaterThan(0);

    for (const [path, init] of [['me', {}], ['stats', {}], ['bank/loan', { method: 'POST' }], ['ticket', { method: 'POST', body: '{"target":"floor"}' }]] as const) {
      expect([path, (await api(path, token, init)).status]).toEqual([path, 401]);
    }
    const again = await login('DelMe', 'another-password');
    expect(again.profile.id).not.toBe(profile.id);
  });

  it('never hands its id to the next sign-up', async () => {
    const { token, profile } = await login('DelLast');
    expect(await count(`SELECT MAX(id) AS n FROM casino_accounts`)).toBe(profile.id);
    expect((await del(token)).status).toBe(200);
    const next = await login('DelNext');
    expect(next.profile.id).toBeGreaterThan(profile.id);
    expect((await api('me', token)).status).toBe(401);
  });

  it('waits while chips are on a table', async () => {
    const { token, profile } = await login('DelSeated');
    const { client } = await connect('solo/highcard', token);
    await client!.next((m) => m.t === 'table');
    client!.send({ t: 'buyin', aid: 'b1', amount: 100_000 });
    await client!.next((m) => m.t === 'seat' && m.status === 'seated', 5000);
    expect((await del(token)).status).toBe(409);
    expect(await count(`SELECT COUNT(*) AS n FROM casino_accounts WHERE id = ?1 AND name = 'DelSeated'`, profile.id)).toBe(1);
    expect((await api('me', token)).status).toBe(200);
  });

  it('takes the player off the floor, with their chat lines', async () => {
    const { token } = await login('DelChat');
    const { client } = await connect('floor', token);
    await client!.next((m) => m.t === 'hello');
    client!.send({ t: 'say', text: 'remember me' });
    await client!.next((m) => m.t === 'chat' && m.lines.some((l: any) => l.text === 'remember me'));
    expect((await del(token)).status).toBe(200);

    const { client: next } = await connect('floor', (await login('DelReader')).token);
    const backlog = await next!.next((m) => m.t === 'chat' && m.backlog);
    expect(JSON.stringify(backlog)).not.toContain('DelChat');
    expect(client!.closed?.code).toBe(4003);
  });
});
