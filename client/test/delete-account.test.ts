// Deleting an account from the page (client/src/net/api.ts): what is sent, and what this browser
// forgets when it worked and keeps when it didn't.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storage = (start: Record<string, string>) => {
  const m = new Map(Object.entries(start));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.stubGlobal('__API_ORIGIN__', 'https://api.test');
  vi.stubGlobal('sessionStorage', storage({ 'casino.token': 'tok' }));
  vi.stubGlobal('localStorage', storage({ 'casino.lastName': 'Ada', theme: 'dark' }));
});
afterEach(() => vi.unstubAllGlobals());

describe('deleteAccount', () => {
  it('sends the password with the token, and forgets the login and the name', async () => {
    const api = await import('../src/net/api.ts');
    let during = false;
    const fetch = vi.fn(async () => {
      during = api.deletingAccount();
      return answer(200, { ok: true });
    });
    vi.stubGlobal('fetch', fetch);
    await api.deleteAccount('a password');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toMatch(/\/casino\/api\/me\/delete$/);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body as string)).toEqual({ password: 'a password' });
    // the floor's 4003 can come before the answer does (boot.ts endsSession)
    expect(during).toBe(true);
    expect(api.deletingAccount()).toBe(false);
    expect(api.savedToken()).toBeNull();
    expect(api.lastName()).toBeNull();
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('keeps everything when the casino refuses, and passes on why', async () => {
    const api = await import('../src/net/api.ts');
    vi.stubGlobal('fetch', async () => answer(409, { error: 'BUSY', msg: 'You have chips on a table. Cash out first.' }));
    await expect(api.deleteAccount('a password')).rejects.toMatchObject({ status: 409, body: { msg: 'You have chips on a table. Cash out first.' } });
    expect(api.deletingAccount()).toBe(false);
    expect(api.savedToken()).toBe('tok');
    expect(api.lastName()).toBe('Ada');
  });
});
