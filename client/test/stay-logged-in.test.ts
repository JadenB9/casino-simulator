// Staying logged in (client/src/net/api.ts, 2.2.5): this browser keeps the login for a week from the
// last visit, a tab can still be someone else, and only logging out or a refusal forgets it.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let api: typeof import('../src/net/api.ts');
beforeAll(async () => {
  vi.stubGlobal('__API_ORIGIN__', 'https://api.test');
  api = await import('../src/net/api.ts');
});

const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
/** The same browser, another tab (or the same page days later). */
const newTab = () => vi.stubGlobal('sessionStorage', storage());
const DAY = 86_400_000;

/** The casino: who a token belongs to, and what it says when it's having a bad day. */
let down = 0;
let gone = false;
const names: Record<string, string> = { tokA: 'Ada', tokB: 'Bea' };
const calls: string[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  down = 0;
  gone = false;
  calls.length = 0;
  newTab();
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('fetch', async (url: string, init: RequestInit & { headers: Record<string, string> }) => {
    const path = url.replace(/^.*\/casino\/api\//, '');
    calls.push(path);
    if (path === 'login') {
      const { name } = JSON.parse(init.body as string) as { name: string };
      return answer(200, { token: name === 'Ada' ? 'tokA' : 'tokB', profile: { name } });
    }
    if (down > 0) {
      down--;
      return answer(503, { error: 'INTERNAL', msg: 'The casino is not answering.' });
    }
    const token = init.headers.Authorization?.slice(7) ?? '';
    return gone || !names[token] ? answer(401, { error: 'UNAUTHORIZED', msg: 'Log in again.' }) : answer(200, { profile: { name: names[token] } });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('coming back', () => {
  it('within a week is the same player, and the week starts over', async () => {
    await api.login('Ada', 'a password');
    for (let visit = 0; visit < 4; visit++) {
      vi.setSystemTime(Date.now() + 6 * DAY);
      newTab();
      expect((await api.comeBack())?.name, `visit ${visit}`).toBe('Ada');
      // (what the rest of the page asks with)
      expect(sessionStorage.getItem('casino.token')).toBe('tokA');
    }
    vi.setSystemTime(Date.now() + 7 * DAY + 1);
    newTab();
    calls.length = 0;
    expect(await api.comeBack()).toBeNull();
    expect(calls).toEqual([]);
    expect(localStorage.getItem('casino.login')).toBeNull();
    // the name stays, for "Continue as"
    expect(api.lastName()).toBe('Ada');
  });

  it('is nobody after logging out, in this tab and the next', async () => {
    await api.login('Ada', 'a password');
    api.forgetToken();
    expect(api.savedToken()).toBeNull();
    newTab();
    expect(await api.comeBack()).toBeNull();
  });

  it('leaves a tab that is someone else as it is', async () => {
    await api.login('Ada', 'a password');
    const first = sessionStorage;
    newTab();
    await api.login('Bea', 'a password');
    vi.stubGlobal('sessionStorage', first);
    expect((await api.comeBack())?.name).toBe('Ada');
  });

  it('forgets a login the casino refuses, and keeps one it only could not be asked about', async () => {
    await api.login('Ada', 'a password');
    down = 2;
    expect((await api.comeBack([0, 0, 0]))?.name).toBe('Ada');
    down = 9;
    await expect(api.comeBack([0, 0])).rejects.toMatchObject({ status: 503 });
    expect(api.savedToken()).toBe('tokA');
    newTab();
    expect(api.savedToken()).toBe('tokA');
    down = 0;
    gone = true;
    expect(await api.comeBack()).toBeNull();
    newTab();
    expect(api.savedToken()).toBeNull();
  });

  it('ignores a kept login that makes no sense, and a browser that keeps nothing', async () => {
    for (const bad of ['', '{', '[]', '{"token":5,"until":9e15}', JSON.stringify({ token: 'tokA', until: Date.now() + 400 * DAY })]) {
      localStorage.setItem('casino.login', bad);
      newTab();
      expect(api.savedToken(), bad).toBeNull();
    }
    vi.stubGlobal('localStorage', { ...storage(), setItem: (k: string) => { if (k === 'casino.login') throw new Error('full'); } });
    expect((await api.login('Ada', 'a password')).name).toBe('Ada');
    expect(api.savedToken()).toBe('tokA');
  });
});
