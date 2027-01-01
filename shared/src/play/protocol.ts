// 2.2: what goes over the floor's socket for the things to play (bowling, billiards, golf, karts, the
// pool deck, what's in an apartment). One small envelope for all of them: a station's id, and a
// message whose `k` says what you do. The floor (server/src/floor/play/) checks it, works out what
// happens with the same rules the clients draw it with, and tells everyone on that floor (or in that
// apartment) what happened, when, and how the station stands after.

/** What a player does at a station: a verb and a few numbers or short words. */
export type PlayMsg = { k: string } & Record<string, number | string>;

/** Something that happened at a station, `at` server ms (it may lie a little ahead: the house's turn). */
export type PlayEvent = { k: string; at: number } & Record<string, unknown>;

export type PlayClientMsg =
  | { t: 'play'; at: string; m: PlayMsg }
  /** What everything to play on this floor is up to (asked on arriving). */
  | { t: 'plays' }
  /** A score board's best, all-time and today's. */
  | { t: 'records'; board: string };

export interface ScoreRow {
  name: string;
  v: number;
}

export type PlayServerMsg =
  | { t: 'play'; at: string; id: number; ev: PlayEvent[]; s: unknown }
  | { t: 'plays'; list: { at: string; s: unknown }[] }
  | { t: 'play.no'; at: string; msg: string }
  | { t: 'records'; board: string; best: ScoreRow[]; today: ScoreRow[]; you: number | null };

/** The score boards: what they count, and whether more is better. */
export const BOARDS: Readonly<Record<string, { name: string; best: 'high' | 'low'; unit: string; max: number }>> = {
  bowl: { name: 'Bowling', best: 'high', unit: 'pins', max: 300 },
  golf: { name: 'Mini golf', best: 'low', unit: 'strokes', max: 90 },
  kart: { name: 'Fastest lap', best: 'low', unit: 'ms', max: 600_000 },
  arcade: { name: 'Neon Runner', best: 'high', unit: 'points', max: 9_999_999 },
  pinball: { name: 'Pinball', best: 'high', unit: 'points', max: 99_999_999 },
  dive: { name: 'Diving', best: 'high', unit: 'points', max: 150 },
  hoops: { name: 'Hoops', best: 'high', unit: 'points', max: 400 },
};

/** A station's id: a word, and a number or two after colons (`lane:3`, `apt:12:tv`). */
export const isStationId = (x: unknown): x is string => typeof x === 'string' && x.length <= 32 && /^[a-z]{2,10}(:[a-z0-9]{1,12}){0,2}$/.test(x);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function parsePlay(raw: unknown): PlayClientMsg | null {
  if (!isObj(raw)) return null;
  if (raw.t === 'plays') return { t: 'plays' };
  if (raw.t === 'records') return typeof raw.board === 'string' && Object.hasOwn(BOARDS, raw.board) ? { t: 'records', board: raw.board } : null;
  if (raw.t !== 'play' || !isStationId(raw.at) || !isObj(raw.m)) return null;
  const keys = Object.keys(raw.m);
  if (keys.length > 10 || typeof raw.m.k !== 'string' || !/^[a-z]{2,10}$/.test(raw.m.k)) return null;
  const m: PlayMsg = { k: raw.m.k };
  for (const key of keys) {
    const v = raw.m[key];
    if (!/^[a-z0-9]{1,8}$/.test(key)) return null;
    if (typeof v === 'number' ? !Number.isSafeInteger(v) : !(typeof v === 'string' && v.length <= 24)) return null;
    m[key] = v as number | string;
  }
  return { t: 'play', at: raw.at, m };
}

/** An int field of a play message within bounds, or null. */
export function intOf(m: PlayMsg, key: string, lo: number, hi: number): number | null {
  const v = m[key];
  return typeof v === 'number' && v >= lo && v <= hi ? v : null;
}
