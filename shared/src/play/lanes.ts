// 2.2: a game at a bowling lane: who is playing, whose turn it is, what stands. The house's bowlers
// take their turns at once, each ball with its own time a little ahead, so nothing waits on a timer.

import { ALL, FRAMES, botThrow, count, frameDone, frameOf, parseThrow, rackAfter, roll, total, type Card, type Throw } from './bowling.ts';
import type { PlayEvent, PlayMsg } from './protocol.ts';

export interface Bowler {
  /** The account, or below 0 for one of the house's. */
  id: number;
  name: string;
  card: Card;
}

export interface LaneState {
  p: Bowler[];
  /** Whose ball it is (an index into p). */
  turn: number;
  /** The pins standing for the next ball. */
  rack: number;
  /** The lane is busy (a ball rolling, pins being set) until then, server ms. */
  until: number;
  over: boolean;
}

/** A ball thrown: the walk up starts at `at`; `card` is the bowler's after it, `next` whose turn it is then. */
export interface RollEvent {
  k: 'roll';
  at: number;
  /** Which bowler (index and id). */
  i: number;
  by: number;
  b: Throw;
  rack: number;
  down: number;
  card: Card;
  next: number;
  rack2: number;
  over: boolean;
}

/** The four steps up to the line before the ball leaves the hand, and the machine after it (ms). */
export const WALK_MS = 1350;
export const SET_MS = 2600;
export const MAX_BOWLERS = 4;

/** The house's bowlers, and how good each is. */
export const HOUSE: readonly { name: string; skill: number }[] = [
  { name: 'Frankie', skill: 0.45 },
  { name: 'Dot', skill: 0.7 },
  { name: 'Lou', skill: 0.25 },
  { name: 'Maxine', skill: 0.9 },
];

export const freshLane = (): LaneState => ({ p: [], turn: 0, rack: ALL, until: 0, over: false });

export interface LaneCtx {
  id: number;
  name: string;
  now: number;
  rnd: () => number;
  emit: (e: PlayEvent) => void;
  /** A finished game's score. */
  score: (id: number, pins: number) => void;
}

/** Someone does something at a lane; a refusal comes back in words. */
export function laneAct(s: LaneState, m: PlayMsg, c: LaneCtx): string | null {
  const me = s.p.findIndex((p) => p.id === c.id);
  if (m.k === 'join') {
    if (me >= 0) return null;
    const people = s.p.filter((p) => p.id > 0);
    if (!people.length) {
      Object.assign(s, freshLane());
      s.p.push({ id: c.id, name: c.name, card: [] });
      const rivals = typeof m.h === 'number' ? Math.min(2, Math.max(0, m.h)) : 0;
      const first = Math.floor(c.rnd() * HOUSE.length);
      for (let i = 0; i < rivals; i++) {
        const h = (first + i) % HOUSE.length;
        s.p.push({ id: -1 - h, name: HOUSE[h]!.name, card: [] });
      }
      return null;
    }
    if (s.p.length >= MAX_BOWLERS && !s.p.some((p) => p.id < 0)) return 'This lane is full. Try the next one.';
    if (!s.over && s.p.some((p) => frameOf(p.card) >= 3)) return 'They’re well into a game. Take another lane, or wait for the next one.';
    // (a friend takes the place of one of the house's)
    const bot = s.p.findIndex((p) => p.id < 0);
    if (s.p.length >= MAX_BOWLERS) s.p.splice(bot, 1);
    s.p.push({ id: c.id, name: c.name, card: [] });
    s.turn = Math.min(s.turn, s.p.length - 1);
    return null;
  }
  if (me < 0) return 'Join the lane first.';
  if (m.k === 'leave') {
    laneLeave(s, c);
    return null;
  }
  if (m.k === 'again') {
    if (!s.over) return null;
    for (const p of s.p) p.card = [];
    s.turn = 0;
    s.rack = ALL;
    s.over = false;
    house(s, c, Math.max(c.now, s.until));
    return null;
  }
  if (m.k !== 'throw') return null;
  const t = parseThrow(m);
  // (a ball thrown before the pins are set again, or out of turn: a late tap, not worth a word)
  if (!t || s.over || s.turn !== me || c.now < s.until - 400) return null;
  ball(s, t, Math.max(c.now, s.until), c);
  house(s, c, s.until);
  return null;
}

/** Someone goes: their card with them; the turn passes on if it was theirs. */
export function laneLeave(s: LaneState, c: LaneCtx): boolean {
  const i = s.p.findIndex((p) => p.id === c.id);
  if (i < 0) return false;
  s.p.splice(i, 1);
  if (!s.p.some((p) => p.id > 0)) {
    Object.assign(s, freshLane());
    return true;
  }
  if (i < s.turn) s.turn--;
  else if (i === s.turn) {
    s.turn %= s.p.length;
    s.rack = ALL;
  }
  s.over = s.p.every((p) => frameOf(p.card) >= FRAMES);
  if (!s.over) house(s, c, Math.max(c.now, s.until));
  return true;
}

/** One ball: what it knocks down, the card, and whose turn is next. */
function ball(s: LaneState, t: Throw, at: number, c: LaneCtx): void {
  const who = s.p[s.turn]!;
  const i = s.turn;
  const f = frameOf(who.card);
  const r = roll(t, s.rack);
  (who.card[f] ??= []).push(count(r.down));
  const done = frameDone(who.card[f]!, f);
  const rack = s.rack;
  s.rack = rackAfter(s.rack, r.down, done);
  s.until = Math.round(at + WALK_MS + r.secs * 1000 + SET_MS);
  if (done) {
    if (frameOf(who.card) >= FRAMES && who.id > 0) c.score(who.id, total(who.card));
    s.over = s.p.every((p) => frameOf(p.card) >= FRAMES);
    // the next who still has frames to bowl
    if (!s.over) do s.turn = (s.turn + 1) % s.p.length;
    while (frameOf(s.p[s.turn]!.card) >= FRAMES);
  }
  const e: RollEvent = { k: 'roll', at, i, by: who.id, b: t, rack, down: r.down, card: who.card.map((fr) => [...fr]), next: s.turn, rack2: s.rack, over: s.over };
  c.emit(e as unknown as PlayEvent);
}

/** A whole game between `n` of the house's, from `start` on: what plays on a lane nobody has taken. */
export function houseGame(n: number, start: number, rnd: () => number): { s: LaneState; ev: RollEvent[] } {
  const s = freshLane();
  const first = Math.floor(rnd() * HOUSE.length);
  for (let i = 0; i < n; i++) s.p.push({ id: -1 - ((first + i) % HOUSE.length), name: HOUSE[(first + i) % HOUSE.length]!.name, card: [] });
  const ev: RollEvent[] = [];
  const c: LaneCtx = { id: 0, name: '', now: start, rnd, emit: (e) => void ev.push(e as unknown as RollEvent), score: () => {} };
  let at = start;
  while (!s.over) {
    ball(s, botThrow(s.rack, rnd, HOUSE[-1 - s.p[s.turn]!.id]!.skill), at + 2500, c);
    at = s.until;
  }
  return { s, ev };
}

/** The house's bowlers take their turns until it's a player's. */
function house(s: LaneState, c: LaneCtx, from: number): void {
  let at = from;
  for (let n = 0; n < 12 && !s.over && s.p[s.turn]!.id < 0; n++) {
    const skill = HOUSE[-1 - s.p[s.turn]!.id]?.skill ?? 0.5;
    ball(s, botThrow(s.rack, c.rnd, skill), at + 500, c);
    at = s.until;
  }
}
