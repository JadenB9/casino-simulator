// The account HTTP API. The token lives in sessionStorage, so each tab is its own player (open
// a second tab and log in as someone else); the last name used is remembered in localStorage for
// a one-click "Continue as ...".

import type {
  CheckAnswerResponse, CheckResponse, // v6 bot6
  CreateTableResponse, HttpError, HomeTableResponse, JoinByPinResponse, LoanResponse, LoginResponse, MeResponse, Profile, TicketResponse,
} from '../../../shared/src/protocol.ts';
import type { GameId } from '../../../shared/src/engine.ts';
import type { Look } from '../../../shared/src/look.ts';
import type { TableLimits } from '../../../shared/src/limits.ts';

declare const __API_ORIGIN__: string;
export const API_ORIGIN: string = __API_ORIGIN__;

const TOKEN_KEY = 'casino.token';
const NAME_KEY = 'casino.lastName';

export class ApiError extends Error {
  constructor(readonly status: number, readonly body: HttpError) {
    super(body.msg);
  }
}

function store(kind: 'session' | 'local'): Storage | null {
  try {
    return kind === 'session' ? sessionStorage : localStorage;
  } catch {
    return null;
  }
}

export function savedToken(): string | null {
  return store('session')?.getItem(TOKEN_KEY) ?? null;
}

export function lastName(): string | null {
  return store('local')?.getItem(NAME_KEY) ?? null;
}

export function forgetToken(): void {
  store('session')?.removeItem(TOKEN_KEY);
}

async function call<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = init.token === undefined ? savedToken() : init.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_ORIGIN}/casino/api/${path}`, { ...init, headers });
  const body = (await res.json().catch(() => ({ error: 'INTERNAL', msg: 'The casino is not answering.' }))) as T & HttpError;
  if (!res.ok) {
    // v6 bot6: refused while the Quick check waits: open it (ui/check)
    if (body.check) dispatchEvent(new Event('casino:check'));
    throw new ApiError(res.status, body);
  }
  return body;
}

// v6 bot6: the Quick check (server/src/fair.ts)
export const getCheck = (kind?: 'chip'): Promise<CheckResponse> => call<CheckResponse>(kind ? `check?kind=${kind}` : 'check');
export const answerCheck = (answer: { id: string; x?: number; y?: number; token?: string }): Promise<CheckAnswerResponse> =>
  call<CheckAnswerResponse>('check', { method: 'POST', body: JSON.stringify(answer) });

/**
 * What the dev pages and the headless scripts log in with, so the fixed names they use stay
 * theirs from one run to the next. Players never see it: the login screen sends what was typed.
 * The server has no special case for it (it's just a password), and a production build doesn't
 * carry the string at all.
 */
export const DEV_PASSWORD = import.meta.env.DEV ? 'casino-dev' : '';

/** Log in, or take the name if it's new (or from before passwords): see shared/src/password.ts. */
export async function login(name: string, password: string): Promise<Profile> {
  const r = await call<LoginResponse>('login', { method: 'POST', body: JSON.stringify({ name, password }), token: null });
  store('session')?.setItem(TOKEN_KEY, r.token);
  store('local')?.setItem(NAME_KEY, r.profile.name);
  return r.profile;
}

let deleting = false;
/** A delete is under way: the floor closing on us now means it worked, not that the login ran out. */
export const deletingAccount = (): boolean => deleting;

/** Delete the account that is logged in (its password again); this browser forgets it too. */
export async function deleteAccount(password: string): Promise<void> {
  deleting = true;
  try {
    await call<{ ok: true }>('me/delete', { method: 'POST', body: JSON.stringify({ password }) });
    forgetAccount();
  } finally {
    deleting = false;
  }
}

/** Nothing left of the account in this browser: not its login, nor its name on the login screen. */
export function forgetAccount(): void {
  forgetToken();
  store('local')?.removeItem(NAME_KEY);
}

export const me = async (): Promise<Profile> => (await call<MeResponse>('me')).profile;
export const saveLook = async (look: Look): Promise<Look> => (await call<{ look: Look }>('me/look', { method: 'PUT', body: JSON.stringify({ look }) })).look;
export const takeLoan = (): Promise<LoanResponse> => call<LoanResponse>('bank/loan', { method: 'POST' });
export const createTable = (game: GameId, visibility: 'public' | 'private', variant?: string, limits?: TableLimits): Promise<CreateTableResponse> =>
  call<CreateTableResponse>('tables', { method: 'POST', body: JSON.stringify({ game, visibility, variant, ...(limits ? { limits } : {}) }) });
/** 2.2: the card table of the apartment you're in; with limits, started if nobody is playing there. */
export const homeTable = (start?: { limits?: TableLimits; bots: boolean }): Promise<HomeTableResponse> => call<HomeTableResponse>('tables/home', { method: 'POST', body: JSON.stringify(start ?? {}) });
export const joinByPin = (pin: string): Promise<JoinByPinResponse> => call<JoinByPinResponse>('tables/join', { method: 'POST', body: JSON.stringify({ pin }) });

/**
 * A single-use ticket for one socket path, good for a minute: sockets connect with one of these,
 * so the token itself never travels in a URL.
 */
export const socketTicket = async (path: string): Promise<string> =>
  (await call<TicketResponse>('ticket', { method: 'POST', body: JSON.stringify({ target: path }) })).ticket;

/**
 * ws(s):// URL for a socket path, carrying the protocol version and a fresh ticket for it. Ask for
 * one per connection attempt (a ticket opens one socket, once); an ApiError with status 401 means
 * the token is no good any more.
 */
export async function socketUrl(path: string, params: Record<string, string> = {}): Promise<string> {
  const base = API_ORIGIN || location.origin;
  const u = new URL(`/casino/ws/${path}`, base.replace(/^http/, 'ws'));
  u.searchParams.set('v', '1');
  u.searchParams.set('ticket', await socketTicket(path));
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  return u.toString();
}
