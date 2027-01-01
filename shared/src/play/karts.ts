// 2.2: The Speedway's track, its laps and its races, the same for the floor server that times them
// and the clients that drive and draw them. The track is a line along the floor with a width; where
// a kart is on it is how far round it has come from the start line (s, metres) and how far off its
// middle (d, metres, to the driver's left).
//
// The server has no timers. A lap is worked out from the positions it hears anyway, and a race is a
// start time and a seed: the house's drivers are where the clock says they are (karts-house.ts).

import type { PlayEvent, PlayMsg } from './protocol.ts';
import { houseFinish, raceHome } from './karts-house.ts';
import { TRACK, bayOf, outSpot, pitPlace, slotPose, trackPlace } from './karts-track.ts';

export const KART_AT = 'kart:track';
/** The karts to hire, and the house's three. */
export const KARTS = 10;
export const HOUSE_KARTS = 3;
export const RACE_LAPS = 3;
/** How many line up at most, the house's drivers and people together. */
export const MAX_GRID = 8;

export const kartCar = (n: number): string => `kart-${n}`;
/** Which kart a `car` is (1 to KARTS), or 0 for a street car or none. */
export function kartNo(car: string | null | undefined): number {
  const m = car ? /^kart-(\d{1,2})$/.exec(car) : null;
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= KARTS ? n : 0;
}

/** The fastest a kart may go, cm/s, and what it may save up (presence.ts): a little over its real top speed. */
export const MAX_KART_SPEED = 2000;
export const MAX_KART_BANK = 2300;

/** Someone driving, and the lap they're on. */
export interface Driver {
  id: number;
  name: string;
  /** Their kart, 1 to KARTS. */
  n: number;
  /** When the lap they're on began (server ms), or 0: none yet, or it was thrown away. */
  at: number;
  /** The checkpoint that comes next (0 is the line); -1: only the line starts a lap again. */
  next: number;
  /** Where they were last, and when. */
  s: number;
  d: number;
  t: number;
  last: number | null;
  best: number | null;
  /** Laps driven this time. */
  laps: number;
}

export interface Racer {
  id: number;
  name: string;
  n: number;
  slot: number;
  /** Laps done, and the whole time once home (ms). */
  laps: number;
  ms: number | null;
  /** The quickest lap of this race. */
  best: number | null;
  /** Gave up, or gone. */
  out?: boolean;
}

export interface Race {
  /** The lights go out then (server ms). */
  at: number;
  seed: number;
  /** How quick the house's drivers are (1 to 3), and how many of them there are. */
  level: number;
  house: number;
  who: Racer[];
  over: boolean;
}

export interface KartState {
  p: Driver[];
  race: Race | null;
  /** The house's drivers lap for show while nobody drives: off again from `out`, called in at `called`. */
  out: number;
  called: number;
}

export const freshKarts = (): KartState => ({ p: [], race: null, out: 0, called: 0 });

export interface KartCtx {
  id: number;
  name: string;
  now: number;
  /** What they drive as far as the floor knows. */
  riding: string | null;
  /** Where they stand, metres. */
  pos: { x: number; z: number };
  rnd: () => number;
  emit: (e: PlayEvent) => void;
  /** A lap for the board, ms. */
  score: (id: number, ms: number) => void;
  /** Into a kart or out of it, as everyone sees them. */
  car: (id: number, car: string | null) => void;
  /** Their kart is put somewhere (the grid): metres, rotation.y. */
  put: (id: number, x: number, z: number, yaw: number) => void;
  /** Out of the kart, on foot, somewhere. */
  stand: (id: number, x: number, z: number, yaw: number) => void;
}

/** How long the lights take with nobody else about, and with others who might join (ms). */
export const ALONE_MS = 6500;
export const LEAD_MS = 14_000;
/** A race nobody has finished by then is over. */
const RACE_MAX_MS = 240_000;
/** Time to line up before the lights go out (ms): nobody joins later than this. */
const JOIN_MS = 2500;
const REACH = 7;

/** Is there a race on that still has people in it? */
export const racing = (s: KartState, now: number): boolean => !!s.race && !s.race.over && now < s.race.at + RACE_MAX_MS;

/** Someone does something at the track; a refusal comes back in words. */
export function kartAct(s: KartState, m: PlayMsg, c: KartCtx): string | null {
  const me = s.p.find((p) => p.id === c.id);
  settle(s, c.now);
  if (m.k === 'take') {
    if (me) return null;
    const want = typeof m.n === 'number' && m.n >= 1 && m.n <= KARTS ? m.n : 0;
    const free = (n: number) => !s.p.some((p) => p.n === n);
    if (want && !free(want)) return 'Somebody has that one. Take another.';
    const n = want || Array.from({ length: KARTS }, (_, i) => i + 1).find(free) || 0;
    if (!n) return 'Every kart is out. One will be back in a minute.';
    if (!pitPlace(c.pos.x, c.pos.z, REACH)) return 'Walk up to the karts first.';
    const b = bayOf(n);
    if (!s.p.length) s.called = c.now;
    s.p.push({ id: c.id, name: c.name, n, at: 0, next: -1, s: 0, d: 99, t: c.now, last: null, best: null, laps: 0 });
    c.car(c.id, kartCar(n));
    c.put(c.id, b.x, b.z, b.yaw);
    c.emit({ k: 'take', at: c.now, id: c.id, n });
    return null;
  }
  if (!me) return m.k === 'out' ? null : 'Take a kart first.';
  if (m.k === 'out') {
    const o = outSpot(me.n);
    kartLeave(s, c);
    c.stand(c.id, o.x, o.z, o.yaw);
    return null;
  }
  if (m.k === 'race') {
    if (racing(s, c.now)) return c.now < s.race!.at - JOIN_MS ? line(s, me, c) : 'There’s a race on. You can join the next one.';
    const house = typeof m.h === 'number' ? Math.min(HOUSE_KARTS, Math.max(0, Math.round(m.h))) : HOUSE_KARTS;
    const level = typeof m.l === 'number' ? Math.min(3, Math.max(1, Math.round(m.l))) : 2;
    const at = c.now + (s.p.length > 1 ? LEAD_MS : ALONE_MS);
    s.race = { at, seed: Math.floor(c.rnd() * 1e9), level, house, who: [], over: false };
    c.emit({ k: 'race', at: c.now, go: at, id: c.id });
    return line(s, me, c);
  }
  if (m.k === 'quit') {
    drop(s, c.id, c.now);
    return null;
  }
  return null;
}

/** Onto the grid. */
function line(s: KartState, me: Driver, c: KartCtx): string | null {
  const r = s.race!;
  if (r.who.some((w) => w.id === me.id && !w.out)) return null;
  const slot = r.house + r.who.length;
  if (slot >= MAX_GRID) return 'The grid is full. You can join the next one.';
  r.who.push({ id: me.id, name: me.name, n: me.n, slot, laps: 0, ms: null, best: null });
  const g = slotPose(slot);
  Object.assign(me, { at: 0, next: 0, s: g.s, d: g.d, t: c.now });
  c.put(me.id, g.x, g.z, g.yaw);
  c.emit({ k: 'grid', at: c.now, id: me.id, slot, go: r.at });
  return null;
}

/** Out of the race, still in the kart. */
function drop(s: KartState, id: number, now: number): boolean {
  const w = s.race?.who.find((x) => x.id === id);
  if (!w || w.out || w.ms !== null) return false;
  w.out = true;
  settle(s, now);
  return true;
}

/** A race is over once everyone in it is home or gone (or it has gone on for ever). */
function settle(s: KartState, now: number): void {
  const r = s.race;
  if (r && !r.over && (r.who.every((w) => w.out || w.ms !== null) || now > r.at + RACE_MAX_MS)) r.over = true;
}

/** Someone goes: the kart is free again. */
export function kartLeave(s: KartState, c: KartCtx): boolean {
  const i = s.p.findIndex((p) => p.id === c.id);
  if (i < 0) return false;
  drop(s, c.id, c.now);
  const n = s.p[i]!.n;
  s.p.splice(i, 1);
  c.car(c.id, null);
  // (the house's drivers go out again once the last of them has had time to park)
  if (!s.p.length) s.out = Math.max(c.now + 6000, s.called + 75_000, s.race ? raceHome(s.race) + 4000 : 0);
  c.emit({ k: 'out', at: c.now, id: c.id, n });
  return true;
}

/** What came of a move: nothing to tell, something worth saving, or news for everyone. */
export type Heard = 'same' | 'save' | 'tell';

/** The most a kart can come on between two positions (m): more is a jump, and no lap. */
const STEP_M = 23;
/** Further off the middle than this is off the track (the barrier stands at half its width). */
const OFF_M = TRACK.half + 0.8;

/**
 * Where someone is now, heard from their kart: the checkpoints in order, and the line. A lap counts
 * from one crossing of the line to the next with every checkpoint between, each a short drive from
 * the last; a jump, a turn through a barrier or an impossible time throws it away.
 */
export function kartMoved(s: KartState, c: KartCtx): Heard {
  const me = s.p.find((p) => p.id === c.id);
  if (!me) return 'same';
  // (a dropped connection came back without it)
  if (c.riding !== kartCar(me.n)) c.car(c.id, kartCar(me.n));
  const was = { s: me.s, t: me.t, d: me.d };
  const at = trackPlace(c.pos.x, c.pos.z);
  me.s = at.s;
  me.d = at.d;
  me.t = c.now;
  const L = TRACK.length;
  let ds = at.s - was.s;
  if (ds > L / 2) ds -= L;
  else if (ds < -L / 2) ds += L;
  const stopped = Math.abs(ds) < 0.25;
  // in the pit lane, over a barrier, or further on than a kart gets: the lap is off
  if (Math.abs(at.d) > OFF_M || Math.abs(was.d) > OFF_M || Math.abs(ds) > STEP_M) {
    const had = me.at > 0;
    // (on the grid, waiting for the lights, nothing has begun yet)
    me.at = 0;
    me.next = -1;
    return had ? 'save' : 'same';
  }
  if (ds <= 0) return stopped ? 'save' : 'same';
  let out: Heard = stopped ? 'save' : 'same';
  const race = s.race && !s.race.over ? (s.race.who.find((w) => w.id === c.id && !w.out && w.ms === null) ?? null) : null;
  const marks = TRACK.gates;
  for (let g = 0; g < marks.length; g++) {
    const gate = marks[g]!;
    // how far on from where we were this checkpoint is, going round
    const on = (gate - was.s + L) % L;
    if (!(on > 0 && on <= ds)) continue;
    const when = Math.round(was.t + ((c.now - was.t) * on) / ds);
    if (g !== 0) {
      if (me.next === g) me.next = (g + 1) % marks.length;
      continue;
    }
    // the line
    const done = me.next === 0 && me.at > 0;
    const ms = when - me.at;
    if (race && when < s.race!.at) {
      // (over the line before the lights: no lap for that)
      me.at = 0;
      me.next = -1;
      continue;
    }
    me.at = when;
    me.next = 1;
    out = 'tell';
    if (!done || ms < TRACK.quickest) continue;
    me.laps++;
    me.last = ms;
    const best = me.best === null || ms < me.best;
    if (best) me.best = ms;
    c.score(c.id, ms);
    c.emit({ k: 'lap', at: when, id: c.id, ms, best });
    if (!race) continue;
    race.laps++;
    race.best = race.best === null ? ms : Math.min(race.best, ms);
    if (race.laps >= RACE_LAPS) {
      race.ms = when - s.race!.at;
      c.emit({ k: 'home', at: when, id: c.id, ms: race.ms });
      settle(s, c.now);
    }
  }
  return out;
}

/** One line of a race's card: who, their time, or how far they are. */
export interface Placing {
  /** The account, or -1, -2, -3 for the house's. */
  id: number;
  name: string;
  ms: number | null;
  out: boolean;
}

/** A race's order as far as it's settled: home first by time, then who's still driving, then who gave up. */
export function placings(r: Race, now: number, names: readonly string[]): Placing[] {
  const all: Placing[] = r.who.map((w) => ({ id: w.id, name: w.name, ms: w.ms, out: !!w.out }));
  for (let i = 0; i < r.house; i++) {
    const ms = houseFinish(r, i);
    all.push({ id: -1 - i, name: names[i] ?? '', ms: now >= r.at + ms ? ms : null, out: false });
  }
  const rank = (p: Placing) => (p.ms !== null ? 0 : p.out ? 2 : 1);
  return all.sort((a, b) => rank(a) - rank(b) || (a.ms ?? 0) - (b.ms ?? 0));
}
