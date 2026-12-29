// Private messages on the client, without the DOM: what the floor's messages do to the list, the
// counts and an open conversation, blocks, the words for a time, and FloorLink's dm and its event.

import { beforeAll, describe, expect, it } from 'vitest';
import type { FloorLink as FloorLinkT, FloorTransport } from '../src/net/presence.ts';
import { DmBook, PAUSE_MS, longWhen, pauseBefore, shortWhen } from '../src/ui/chat/dm-model.ts';
import { RoomLog } from '../src/ui/chat/model.ts';
import { CHAT_MAX, DM_KEEP, parseDm, type ChatLine, type DmServerMsg, type DmTalk } from '../../shared/src/protocol.ts';

(globalThis as Record<string, unknown>).__API_ORIGIN__ = '';
let mod: typeof import('../src/net/presence.ts');
beforeAll(async () => {
  mod = await import('../src/net/presence.ts');
});

const ME = 1;
const line = (n: number, id: number, at = 1_000 * n): ChatLine => ({ n, id, name: `p${id}`, text: `line ${n}`, at });
const talk = (id: number, at: number, unread = 0): DmTalk => ({ id, name: `p${id}`, unread, last: { n: 1, id, text: 'hi', at } });
const said = (id: number, l: ChatLine): DmServerMsg => ({ t: 'dm', id, name: `p${id}`, line: l });

describe('DmBook', () => {
  it('lists conversations newest first and counts what is unread, not what is read as it comes', () => {
    const b = new DmBook();
    b.take({ t: 'dms', talks: [talk(2, 5_000, 1), talk(3, 9_000)], blocked: [] }, ME, null);
    expect(b.list().map((t) => t.id)).toEqual([3, 2]);
    expect(b.unread()).toBe(1);
    b.take(said(2, line(20, 2)), ME, null);
    expect(b.list().map((t) => t.id)).toEqual([2, 3]);
    expect(b.talk(2)!.unread).toBe(2);
    b.take(said(2, line(21, ME)), ME, null); // your own
    b.take(said(3, line(22, 3)), ME, 3); // open in front of you
    expect([b.talk(2)!.unread, b.talk(3)!.unread, b.unread()]).toEqual([2, 0, 2]);
    // the same line twice is one line
    b.take(said(2, line(21, ME)), ME, null);
    expect(b.talk(2)!.lines.map((l) => l.n)).toEqual([20, 21]);
  });

  it('takes the whole conversation when it is opened, and keeps no more than the floor does', () => {
    const b = new DmBook();
    b.take({ t: 'dms', talks: [talk(2, 5_000, 3)], blocked: [] }, ME, null);
    b.take({ t: 'dm.thread', id: 2, name: 'p2', lines: Array.from({ length: DM_KEEP }, (_, i) => line(i + 1, 2)) }, ME, 2);
    expect(b.talk(2)).toMatchObject({ unread: 0, loaded: true });
    b.take(said(2, line(DM_KEEP + 1, 2)), ME, 2);
    expect(b.talk(2)!.lines).toHaveLength(DM_KEEP);
    expect(b.talk(2)!.lines[0]!.n).toBe(2);
    // a player you have nothing with yet: nothing in the list until something is said
    b.open(7, 'p7');
    b.take({ t: 'dm.thread', id: 7, name: null, lines: [] }, ME, 7);
    expect(b.list().map((t) => t.id)).toEqual([2]);
    expect(b.talk(7)).toMatchObject({ name: 'p7', loaded: true });
  });

  it('starts from the floor’s list after a reconnect, and opens a conversation again', () => {
    const b = new DmBook();
    b.take({ t: 'dms', talks: [talk(2, 5_000), talk(3, 6_000)], blocked: [{ id: 9, name: 'p9' }] }, ME, null);
    b.take({ t: 'dm.thread', id: 2, name: 'p2', lines: [line(1, 2)] }, ME, 2);
    b.take({ t: 'dms', talks: [talk(2, 8_000, 4)], blocked: [] }, ME, 2);
    expect(b.list().map((t) => t.id)).toEqual([2]);
    expect(b.talk(2)).toMatchObject({ unread: 4, loaded: false });
    expect(b.blocked.size).toBe(0);
  });

  it('keeps a blocked player out of the list and the count, until they are let back', () => {
    const b = new DmBook();
    b.take({ t: 'dms', talks: [talk(2, 5_000, 2), talk(3, 6_000, 1)], blocked: [] }, ME, null);
    b.take({ t: 'dm.block', id: 2, name: 'p2', on: true }, ME, null);
    expect([b.list().map((t) => t.id), b.unread(), b.blocked.get(2)]).toEqual([[3], 1, 'p2']);
    b.take({ t: 'dm.block', id: 2, name: 'p2', on: false }, ME, null);
    expect([b.list().map((t) => t.id), b.unread()]).toEqual([[3, 2], 1]);
    b.take({ t: 'dm.gone', id: 3 }, ME, null);
    expect(b.list().map((t) => t.id)).toEqual([2]);
  });
});

describe('a blocked player in a room', () => {
  it('counts nothing as unread', () => {
    const log = new RoomLog();
    log.take([line(1, 2)], true, ME, false);
    const out = log.take([line(2, 2), line(3, 5)], false, ME, false, () => true, (l) => l.id === 2);
    expect(out).toHaveLength(2);
    expect([log.unread, log.mentions]).toEqual([1, 1]);
  });
});

describe('times', () => {
  const at = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m).getTime();
  it('say the time today, then the day', () => {
    const now = at(15, 0, 30);
    expect(shortWhen(at(15, 0, 10), now)).toMatch(/10/);
    expect(shortWhen(at(14, 23, 50), now)).toBe('Yesterday');
    expect(longWhen(at(14, 23, 50), now)).toMatch(/^Yesterday, .*50/);
    expect(shortWhen(at(3, 12), now)).toMatch(/3/);
    // a clock a little behind the server's: still today
    expect(shortWhen(now + 60_000, now)).toMatch(/31/);
  });
  it('stand over the first line, after a pause, and on a new day', () => {
    expect(pauseBefore(null, { at: 5 })).toBe(true);
    expect(pauseBefore({ at: at(15, 9) }, { at: at(15, 9) + PAUSE_MS })).toBe(false);
    expect(pauseBefore({ at: at(15, 9) }, { at: at(15, 9) + PAUSE_MS + 1 })).toBe(true);
    expect(pauseBefore({ at: at(14, 23, 58) }, { at: at(15, 0, 1) })).toBe(true);
  });
});

describe('on the wire', () => {
  it('goes out as it is and comes back to its own listeners', () => {
    const sent: unknown[] = [];
    let feed: (m: unknown) => void = () => {};
    const link: FloorLinkT = new mod.FloorLink({
      open: (onMessage): FloorTransport => {
        feed = onMessage;
        return { send: (m) => (sent.push(m), true), close: () => {} };
      },
    });
    const heard: string[] = [];
    const chat: string[] = [];
    link.on('dm', (m) => heard.push(m.t));
    link.on('chat', (m) => chat.push(m.t));
    expect(link.dm({ t: 'dm', to: 2, text: 'hi' })).toBe(true);
    expect(sent).toEqual([{ t: 'dm', to: 2, text: 'hi' }]);
    feed({ t: 'dms', talks: [], blocked: [] });
    feed(said(2, line(1, 2)));
    feed({ t: 'dm.no', to: 2, code: 'WAIT', msg: 'x', now: 1 });
    expect(heard).toEqual(['dms', 'dm', 'dm.no']);
    expect(chat).toEqual([]);
  });

  it('parses only what it is', () => {
    expect(parseDm({ t: 'dm', to: 2, text: 'hi', name: 'x', id: 5 })).toEqual({ t: 'dm', to: 2, text: 'hi' });
    expect(parseDm({ t: 'dm.open', id: 2 })).toEqual({ t: 'dm.open', id: 2 });
    expect(parseDm({ t: 'dm.read', id: 2, n: 4 })).toEqual({ t: 'dm.read', id: 2, n: 4 });
    expect(parseDm({ t: 'dm.block', id: 2, on: false })).toEqual({ t: 'dm.block', id: 2, on: false });
    for (const bad of [null, [], { t: 'dm', to: 0, text: 'x' }, { t: 'dm', to: 2 }, { t: 'dm', to: 2, text: 'x'.repeat(CHAT_MAX * 4 + 1) }, { t: 'dm.open', id: '2' }, { t: 'dm.read', id: 2, n: 0 }, { t: 'dm.block', id: 2, on: 1 }, { t: 'say', text: 'x' }]) expect(parseDm(bad)).toBeNull();
  });
});
