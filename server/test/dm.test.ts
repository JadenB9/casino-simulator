// Private messages end to end: who hears a line (the two of them and nobody else), what one may
// be, the limits (the chat's own, and tighter ones for strangers), blocks, what waits for someone
// who is out, and what is forgotten: old lines, old conversations, deleted accounts.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { ORIGIN, TEST_PASSWORD, api, connect, type Client } from './helpers.ts';
import type { CasinoFloor } from '../src/floor/index.ts';
import { MUTE_MS, STRIKES } from '../src/floor/chat.ts';
import { CHAT_BURST, CHAT_MAX, DM_BLOCKS, DM_KEEP, DM_KEEP_MS, DM_NEW_A_DAY, DM_TALKS, DM_UNANSWERED, type ChatLine, type DmTalk } from '../../shared/src/protocol.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UNDELIVERED = "That message can't be delivered.";

interface Player {
  id: number;
  name: string;
  token: string;
}

let seq = 0;

async function player(tag: string): Promise<Player> {
  seq++;
  const res = await exports.default.fetch(
    new Request('http://casino.test/casino/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': `203.0.113.${seq}` },
      body: JSON.stringify({ name: `dm${tag}${seq}`, password: TEST_PASSWORD }),
    }),
  );
  expect(res.status).toBe(200);
  const body = await res.json<any>();
  return { id: body.profile.id, name: body.profile.name, token: body.token };
}

const floor = (): DurableObjectStub<CasinoFloor> => env.FLOOR.get(env.FLOOR.idFromName('main'));
/** The floor's own storage, for putting old rows in and looking at what's left. */
const sql = <T>(fn: (s: SqlStorage) => T): Promise<T> => runInDurableObject(floor(), (_f: CasinoFloor, ctx) => fn(ctx.storage.sql));
const rows = (table: string, id: number) =>
  sql((s) => s.exec<{ c: number }>(`SELECT count(*) AS c FROM ${table} WHERE ${table === 'dm_lines' ? 'a = ?1 OR b = ?1' : 'owner = ?1 OR other = ?1'}`, id).one().c);

/** A floor socket, past its hello and what the floor sends after it. */
async function onFloor(p: Player): Promise<{ c: Client; talks: DmTalk[]; blocked: { id: number; name: string }[] }> {
  const { client } = await connect('floor', p.token);
  const c = client!;
  await c.next((m) => m.t === 'hello');
  const m = await c.next<any>((x) => x.t === 'dms');
  return { c, talks: m.talks, blocked: m.blocked };
}

const linesIn = (c: Client) => c.msgs.filter((m) => m.t === 'dm').map((m) => m.line as ChatLine);
const dm = (c: Client, text?: string) => c.next<any>((m) => m.t === 'dm' && (text === undefined || m.line.text === text));
const refusal = (c: Client) => c.next<any>((m) => m.t === 'dm.no');

/** Send one line and wait for it to come back to the sender. */
async function write(c: Client, to: Player, text: string): Promise<ChatLine> {
  c.send({ t: 'dm', to: to.id, text });
  return (await dm(c, text)).line;
}

/** Two players who have written to each other, so the limit for strangers is behind them. */
async function met(tag: string) {
  const [a, b] = [await player(tag), await player(tag)];
  const [fa, fb] = [await onFloor(a), await onFloor(b)];
  await write(fa.c, b, 'hi');
  await dm(fb.c, 'hi');
  await write(fb.c, a, 'hello');
  await dm(fa.c, 'hello');
  return { a, b, fa: fa.c, fb: fb.c };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('who hears it', () => {
  it('go to a player by name too, whatever the case, and say so when nobody has it', { timeout: 20_000 }, async () => {
    const [a, b] = [await player('n'), await player('n')];
    const [fa, fb] = [await onFloor(a), await onFloor(b)];
    fa.c.send({ t: 'dm.to', name: b.name.toUpperCase(), text: 'psst' });
    expect(await dm(fa.c, 'psst')).toMatchObject({ id: b.id, name: b.name });
    expect(await dm(fb.c, 'psst')).toMatchObject({ id: a.id, name: a.name, line: { id: a.id } });
    fa.c.send({ t: 'dm.to', name: 'nobody_at_all', text: 'psst' });
    expect(await refusal(fa.c)).toMatchObject({ to: 0, code: 'UNDELIVERED', msg: 'Nobody here is called nobody_at_all.' });
    fa.c.send({ t: 'dm.to', name: a.name, text: 'psst' });
    expect(await refusal(fa.c)).toMatchObject({ to: a.id, code: 'BAD_REQUEST' });
    // by name or not, it's the same conversation with the same limits and blocks
    fb.c.send({ t: 'dm.block', id: a.id, on: true });
    await fb.c.next((m) => m.t === 'dm.block');
    await sleep(1_100);
    fa.c.send({ t: 'dm.to', name: b.name, text: 'again' });
    expect(await refusal(fa.c)).toMatchObject({ to: b.id, code: 'UNDELIVERED', msg: UNDELIVERED });
  });

  it('reaches both players and nobody else on the floor', async () => {
    const [a, b, eve] = [await player('all'), await player('all'), await player('all')];
    const [fa, fb, fe] = [await onFloor(a), await onFloor(b), await onFloor(eve)];
    fa.c.send({ t: 'dm', to: b.id, text: 'meet me at the bar' });
    expect(await dm(fb.c)).toMatchObject({ t: 'dm', id: a.id, name: a.name, line: { n: 1, id: a.id, name: a.name, text: 'meet me at the bar' } });
    expect(await dm(fa.c)).toMatchObject({ t: 'dm', id: b.id, name: b.name, line: { n: 1, id: a.id } });
    // eve asks for either side of it, and answers a player who never wrote to her
    fe.c.send({ t: 'dm.open', id: a.id });
    expect(await fe.c.next((m) => m.t === 'dm.thread')).toEqual({ t: 'dm.thread', id: a.id, name: null, lines: [] });
    fe.c.send({ t: 'dm.read', id: a.id, n: 1 });
    await write(fb.c, a, 'on my way');
    await dm(fa.c, 'on my way');
    await sleep(100);
    expect(JSON.stringify(fe.c.msgs)).not.toMatch(/meet me|on my way/);
    expect(fe.c.msgs.some((m) => String(m.t).startsWith('dm'))).toBe(false);
    const { talks } = await onFloor(eve);
    expect(talks).toEqual([]);
  });

  it('is cleaned, masked and signed by the server, whatever the frame says', async () => {
    const { a, b, fa, fb } = await met('sig');
    fa.send({ t: 'dm', to: b.id, text: '  what   the fuck\n', name: 'the_house', id: b.id, from: b.id });
    const got = (await dm(fb)).line;
    expect(got).toMatchObject({ id: a.id, name: a.name, text: 'what the f***' });
    fa.send({ t: 'dm', to: b.id, text: 'x'.repeat(CHAT_MAX + 1) });
    expect(await refusal(fa)).toMatchObject({ to: b.id, code: 'BAD_REQUEST' });
    await sleep(1_100);
    fa.send({ t: 'dm', to: b.id, text: ' \n ' });
    expect(await refusal(fa)).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('never goes to yourself, or to an account that is not there', async () => {
    const a = await player('self');
    const { c } = await onFloor(a);
    c.send({ t: 'dm', to: a.id, text: 'note to self' });
    expect(await refusal(c)).toMatchObject({ to: a.id, code: 'BAD_REQUEST' });
    c.send({ t: 'dm', to: 9_999_999, text: 'anyone?' });
    expect(await refusal(c)).toMatchObject({ to: 9_999_999, code: 'UNDELIVERED', msg: UNDELIVERED });
    // not a message at all: no answer, like any malformed frame
    for (const bad of [{ to: -1, text: 'x' }, { to: '5', text: 'x' }, { to: 1.5, text: 'x' }, { to: 5, text: 7 }, { text: 'x' }]) c.send({ t: 'dm', ...bad });
    await sleep(100);
    expect(c.msgs.some((m) => m.t === 'dm.no')).toBe(false);
    expect(await rows('dm_talks', a.id)).toBe(0);
  });
});

describe('for someone who is out', () => {
  it('waits with an unread count, comes back in order, and is read once opened', async () => {
    const [a, b] = [await player('out'), await player('out')];
    const fa = await onFloor(a);
    const first = await write(fa.c, b, 'are you around later?');
    await write(fa.c, b, `blackjack at nine ${'z'.repeat(100)}`);
    // the list outlasts the floor going to sleep
    await evictDurableObject(floor());
    const one = await onFloor(b);
    expect(one.talks).toHaveLength(1);
    expect(one.talks[0]).toMatchObject({ id: a.id, name: a.name, unread: 2, last: { n: 2, id: a.id } });
    expect([...one.talks[0]!.last.text]).toHaveLength(81); // cut short, with the ellipsis
    one.c.send({ t: 'dm.open', id: a.id });
    const thread = await one.c.next<any>((m) => m.t === 'dm.thread');
    expect(thread.name).toBe(a.name);
    expect(thread.lines[0]).toEqual(first);
    expect(thread.lines.map((l: ChatLine) => l.n)).toEqual([1, 2]);
    expect((await onFloor(b)).talks[0]!.unread).toBe(0);
    // the sender's own lines never count for them, and they aren't told who has read what
    expect((await onFloor(a)).talks[0]!.unread).toBe(0);
  });

  it('marks what came while a conversation was open, and never what has not come yet', async () => {
    const { a, b, fa, fb } = await met('read');
    const l = await write(fa, b, 'still there?');
    await dm(fb, 'still there?');
    fb.send({ t: 'dm.read', id: a.id, n: l.n + 100 });
    await sleep(50);
    expect((await onFloor(b)).talks[0]!.unread).toBe(0);
    await sleep(1_000);
    await write((await onFloor(a)).c, b, 'hello?');
    expect((await onFloor(b)).talks[0]!.unread).toBe(1);
  });

  it('lists the newest conversation first', async () => {
    const [a, b, c] = [await player('ord'), await player('ord'), await player('ord')];
    const fa = await onFloor(a);
    await write(fa.c, b, 'one');
    await write(fa.c, c, 'two');
    expect((await onFloor(a)).talks.map((t) => t.id)).toEqual([c.id, b.id]);
    await sleep(1_100);
    await write((await onFloor(b)).c, a, 'three');
    expect((await onFloor(a)).talks.map((t) => [t.id, t.unread])).toEqual([[b.id, 1], [c.id, 0]]);
  });
});

describe('limits', () => {
  it(`stops at ${DM_UNANSWERED} lines to someone who hasn't answered, until they do`, async () => {
    const [a, b] = [await player('wait'), await player('wait')];
    const [fa, fb] = [await onFloor(a), await onFloor(b)];
    for (let i = 0; i < DM_UNANSWERED; i++) await write(fa.c, b, `hey ${i}`);
    await sleep(1_100);
    fa.c.send({ t: 'dm', to: b.id, text: 'hey again' });
    expect(await refusal(fa.c)).toMatchObject({ to: b.id, code: 'WAIT', msg: `You can write more once ${b.name} answers.` });
    await write(fb.c, a, 'hi, sorry');
    await sleep(1_100);
    await write(fa.c, b, 'no problem');
    await sleep(2_100);
    for (let i = 0; i < 2; i++) await write(fa.c, b, `more ${i}`);
    expect(linesIn(fb.c).length).toBeGreaterThan(0);
  });

  it(`stops at ${DM_NEW_A_DAY} new people a day who haven't answered`, async () => {
    const [a, b] = [await player('many'), await player('many')];
    const fa = await onFloor(a);
    await sql((s) => {
      for (let i = 0; i < DM_NEW_A_DAY; i++) s.exec(`INSERT INTO dm_talks (owner, other, name, read, sent, met, at) VALUES (?1, ?2, 'x', 1, 1, 0, ?3)`, a.id, 500_000 + i, Date.now());
    });
    fa.c.send({ t: 'dm', to: b.id, text: 'hello stranger' });
    expect(await refusal(fa.c)).toMatchObject({ code: 'WAIT' });
    // someone who wrote first is no stranger
    await write((await onFloor(b)).c, a, 'hello yourself');
    await write(fa.c, b, 'hi!');
    // and tomorrow there's room again
    await sql((s) => s.exec(`UPDATE dm_talks SET at = at - ?2 WHERE owner = ?1 AND other >= 500000`, a.id, 25 * 60 * 60_000));
    const c = await player('many');
    await write(fa.c, c, 'good morning');
  });

  it('keeps the chat’s rate, and a mute from either place holds in both', async () => {
    const { b, fa } = await met('mute');
    await sleep(3_100);
    for (let i = 0; i < CHAT_BURST + STRIKES; i++) fa.send({ t: 'dm', to: b.id, text: `spam ${i}` });
    for (let i = 0; i < STRIKES - 1; i++) expect(await refusal(fa)).toMatchObject({ code: 'RATE_LIMITED' });
    const muted = await refusal(fa);
    expect(muted).toMatchObject({ to: b.id, code: 'MUTED' });
    expect(muted.until - muted.now).toBe(MUTE_MS);
    fa.send({ t: 'say', text: 'can I talk here?' });
    expect(await fa.next((m) => m.t === 'chat.no')).toMatchObject({ code: 'MUTED' });
    fa.send({ t: 'dm', to: b.id, text: 'or here?' });
    expect(await refusal(fa)).toMatchObject({ code: 'MUTED' });
  });
});

describe('blocking', () => {
  it('stops lines both ways, says no more than that they can’t be delivered, and lifts again', async () => {
    const { a, b, fa, fb } = await met('blk');
    fb.send({ t: 'dm.block', id: a.id, on: true });
    expect(await fb.next((m) => m.t === 'dm.block')).toEqual({ t: 'dm.block', id: a.id, name: a.name, on: true });
    fa.send({ t: 'dm', to: b.id, text: 'psst' });
    const no = await refusal(fa);
    expect(no).toEqual({ t: 'dm.no', to: b.id, code: 'UNDELIVERED', msg: UNDELIVERED, now: no.now });
    fb.send({ t: 'dm', to: a.id, text: 'go away' });
    expect(await refusal(fb)).toMatchObject({ to: a.id, code: 'BLOCKED' });
    await sleep(50);
    // nothing about the block reached the one it is about, and nothing was kept
    expect(fa.msgs.some((m) => m.t === 'dm.block')).toBe(false);
    expect(linesIn(fb).some((l) => l.text === 'psst')).toBe(false);
    expect((await onFloor(b)).blocked).toEqual([{ id: a.id, name: a.name }]);
    expect((await onFloor(a)).blocked).toEqual([]);

    const again = (await onFloor(b)).c;
    again.send({ t: 'dm.block', id: a.id, on: false });
    expect(await again.next((m) => m.t === 'dm.block')).toMatchObject({ id: a.id, on: false });
    await sleep(1_100);
    await write((await onFloor(a)).c, b, 'friends again');
    expect((await dm(again)).line.text).toBe('friends again');
  });

  it('works on someone you have never written to, but not on yourself or nobody', async () => {
    const [a, b] = [await player('pre'), await player('pre')];
    const fa = await onFloor(a);
    fa.c.send({ t: 'dm.block', id: b.id, on: true });
    expect(await fa.c.next((m) => m.t === 'dm.block')).toMatchObject({ id: b.id, name: b.name, on: true });
    const fb = await onFloor(b);
    fb.c.send({ t: 'dm', to: a.id, text: 'hello' });
    expect(await refusal(fb.c)).toMatchObject({ code: 'UNDELIVERED' });
    for (const id of [a.id, 9_999_999]) {
      fa.c.send({ t: 'dm.block', id, on: true });
      expect(await refusal(fa.c)).toMatchObject({ to: id, code: 'BAD_REQUEST' });
    }
    // a full list says so instead of letting somebody else out
    await sql((s) => {
      for (let i = 0; i < DM_BLOCKS; i++) s.exec(`INSERT OR IGNORE INTO dm_blocks (owner, other, name) VALUES (?1, ?2, 'x')`, b.id, 600_000 + i);
    });
    fb.c.send({ t: 'dm.block', id: a.id, on: true });
    expect(await refusal(fb.c)).toMatchObject({ msg: 'Your block list is full. Unblock someone first.' });
  });
});

describe('what is kept', () => {
  it(`is the last ${DM_KEEP} lines of a pair`, async () => {
    const { a, b, fa, fb } = await met('cap');
    const [lo, hi] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    await sql((s) => {
      for (let n = 3; n <= DM_KEEP + 5; n++) s.exec(`INSERT INTO dm_lines (a, b, n, from_id, text, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`, lo, hi, n, a.id, `old ${n}`, Date.now());
    });
    await write(fa, b, 'the newest');
    fb.send({ t: 'dm.open', id: a.id });
    const { lines } = await fb.next<any>((m) => m.t === 'dm.thread');
    expect(lines).toHaveLength(DM_KEEP);
    expect(lines[0].n).toBe(7);
    expect(lines.at(-1)).toMatchObject({ n: DM_KEEP + 6, text: 'the newest' });
  });

  it('is gone after a month', async () => {
    const { a, b } = await met('old');
    expect((await onFloor(b)).talks).toHaveLength(1);
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true, now: Date.now() + DM_KEEP_MS + 60_000 });
    // (looked for as the next player arrives; a token for a month from now is a new login)
    const c = await player('old');
    const fc = await onFloor(c);
    fc.c.ws.close();
    expect([await rows('dm_lines', a.id), await rows('dm_talks', a.id)]).toEqual([0, 0]);
  });

  it(`is ${DM_TALKS} conversations, and a new one costs a stranger's first`, async () => {
    const [a, b, friend] = [await player('list'), await player('list'), await player('list')];
    const ff = await onFloor(friend);
    const fa = await onFloor(a);
    await write(ff.c, a, 'hello');
    await write(fa.c, friend, 'hello friend');
    await sql((s) => {
      s.exec(`UPDATE dm_talks SET at = 1000 + ?2 WHERE owner = ?1`, a.id, Date.now() - 1_000_000); // the oldest of all, but answered
      for (let i = 0; i < DM_TALKS - 1; i++) {
        s.exec(`INSERT INTO dm_talks (owner, other, name, read, sent, met, at) VALUES (?1, ?2, 'x', 0, 0, 0, ?3)`, a.id, 700_000 + i, Date.now() - 500_000 + i);
        s.exec(`INSERT INTO dm_lines (a, b, n, from_id, text, at) VALUES (?1, ?2, 1, ?2, 'spam', ?3)`, a.id, 700_000 + i, Date.now());
      }
    });
    await write((await onFloor(b)).c, a, 'one more');
    const { talks } = await onFloor(a);
    expect(talks).toHaveLength(DM_TALKS);
    expect(talks[0]).toMatchObject({ id: b.id, unread: 1 });
    expect(talks.at(-1)).toMatchObject({ id: friend.id });
    expect(talks.some((t) => t.id === 700_000)).toBe(false);
    // the lines went with it: neither side has that conversation any more
    expect(await rows('dm_lines', 700_000)).toBe(0);
  });

  it('goes on both sides when an account is deleted, and the other player hears', async () => {
    const { a, b, fa, fb } = await met('del');
    const c = await player('del');
    const fc = await onFloor(c);
    fc.c.send({ t: 'dm.block', id: a.id, on: true });
    await fc.c.next((m) => m.t === 'dm.block');
    await write(fb, c, 'unrelated');
    expect((await api('me/delete', a.token, { method: 'POST', body: JSON.stringify({ password: TEST_PASSWORD }) })).status).toBe(200);
    expect(await fb.next((m) => m.t === 'dm.gone')).toEqual({ t: 'dm.gone', id: a.id });
    expect(await fc.c.next((m) => m.t === 'dm.gone')).toEqual({ t: 'dm.gone', id: a.id });
    expect([await rows('dm_lines', a.id), await rows('dm_talks', a.id), await rows('dm_blocks', a.id)]).toEqual([0, 0, 0]);
    expect(fa.closed?.code).toBe(4003);
    // the rest of what b has stays, and the old id can't be written to
    const back = await onFloor(b);
    expect(back.talks.map((t) => t.id)).toEqual([c.id]);
    await sleep(1_100);
    back.c.send({ t: 'dm', to: a.id, text: 'still there?' });
    expect(await refusal(back.c)).toMatchObject({ code: 'UNDELIVERED', msg: UNDELIVERED });
  });
});
