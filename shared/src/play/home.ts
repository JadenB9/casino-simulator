// 2.2: what's in an apartment that anyone there can work, its owner or a visitor: the television, the
// jukebox, the piano, the aquarium. Each is a station of its own (`apt:12:tv`), so a record somebody
// puts on is heard by everyone who's over, from the same bar of it. The games there are the floors'
// own (pool.ts, arcade.ts).

import { intOf, type PlayEvent, type PlayMsg } from './protocol.ts';

/** What can be on the television; 0 is off. */
export const CHANNELS = ['Off', 'Casino TV', 'Night Drive', 'Lucky Lanes Live'] as const;
/** The jukebox's records; 0 is none. */
export const RECORDS = ['Nothing', 'Late Tune', 'Neon Groove', 'High Roller', 'Poolside'] as const;

export interface HomeCtx {
  id: number;
  name: string;
  now: number;
  emit: (e: PlayEvent) => void;
}

export interface TvState {
  c: number;
}
export const freshTv = (): TvState => ({ c: 1 });
export function tvAct(s: TvState, m: PlayMsg): string | null {
  const c = intOf(m, 'c', 0, CHANNELS.length - 1);
  if (m.k !== 'tune' || c === null) return 'That isn’t a channel.';
  s.c = c;
  return null;
}

export interface MusicState {
  t: number;
  /** When the needle went down (server ms). */
  at: number;
}
export const freshMusic = (): MusicState => ({ t: 0, at: 0 });
export function musicAct(s: MusicState, m: PlayMsg, c: HomeCtx): string | null {
  const t = intOf(m, 't', 0, RECORDS.length - 1);
  if (m.k !== 'put' || t === null) return 'That record isn’t in it.';
  s.t = t;
  s.at = t ? c.now : 0;
  return null;
}

/** The piano's keys you can play: two octaves and a bit from this one (MIDI). */
export const PIANO = { low: 53, keys: 25, batch: 12 } as const;

export interface PianoState {
  p: { id: number; name: string } | null;
  /** The piano plays a tune for whoever's on the bench, since when (server ms; 0: it's them). */
  tune: number;
}
export const freshPiano = (): PianoState => ({ p: null, tune: 0 });

/**
 * A few notes as they were struck: two letters each, the key (from `a`, the lowest) and how long
 * after the one before it (from `a`, in 20 ms steps).
 */
export function notesIn(s: unknown): { key: number; wait: number }[] | null {
  if (typeof s !== 'string' || !/^([a-y][a-z]){1,12}$/.test(s)) return null;
  const out: { key: number; wait: number }[] = [];
  for (let i = 0; i < s.length; i += 2) out.push({ key: PIANO.low + s.charCodeAt(i) - 97, wait: (s.charCodeAt(i + 1) - 97) * 20 });
  return out;
}
export const noteOut = (key: number, waitMs: number): string => String.fromCharCode(97 + key - PIANO.low, 97 + Math.min(25, Math.max(0, Math.round(waitMs / 20))));

export function pianoAct(s: PianoState, m: PlayMsg, c: HomeCtx): string | null {
  if (m.k === 'join') {
    if (s.p && s.p.id !== c.id) return `${s.p.name} is playing.`;
    s.p = { id: c.id, name: c.name };
    s.tune = 0;
    return null;
  }
  if (s.p?.id !== c.id) return 'Sit down at it first.';
  if (m.k === 'leave') {
    pianoLeave(s, c);
    return null;
  }
  if (m.k === 'tune') {
    s.tune = m.on === 1 ? c.now : 0;
    return null;
  }
  if (m.k === 'keys' && notesIn(m.s)) {
    c.emit({ k: 'keys', at: c.now, by: c.id, s: m.s });
    return null;
  }
  return 'That isn’t a tune.';
}
export function pianoLeave(s: PianoState, c: { id: number }): boolean {
  if (s.p?.id !== c.id) return false;
  s.p = null;
  s.tune = 0;
  return true;
}

export interface TankState {
  at: number;
}
export const freshTank = (): TankState => ({ at: 0 });
/** The fish are fed at most this often (ms). */
export const FEED_MS = 8000;
export function tankAct(s: TankState, m: PlayMsg, c: HomeCtx): string | null {
  if (m.k !== 'feed') return 'That isn’t something to do here.';
  if (c.now - s.at < FEED_MS) return 'They’re still eating.';
  s.at = c.now;
  c.emit({ k: 'feed', at: c.now });
  return null;
}
