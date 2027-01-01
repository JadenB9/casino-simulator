// 2.2: each kind of thing to play, as the book (index.ts) asks for it. The rules themselves are in
// shared/src/play/, where the clients draw from the same ones.

import { freshLane, laneAct, laneLeave, type LaneCtx, type LaneState } from '../../../../shared/src/play/lanes.ts';
import { freshRound, golfAct, golfLeave, type Round } from '../../../../shared/src/play/golf.ts';
import type { Act, Station } from './index.ts';

const laneCtx = (c: Act<LaneState>): LaneCtx => ({ id: c.id, name: c.name, now: c.now, rnd: c.rnd, emit: c.emit, score: (id, pins) => c.score('bowl', id, pins) });

const lanes: Station<LaneState> = {
  fits: (at) => /^lane:[1-8]$/.test(at),
  fresh: freshLane,
  act: (c, m) => laneAct(c.s, m, laneCtx(c)),
  left: (c) => laneLeave(c.s, laneCtx(c)),
  idle: (s) => s.p.length === 0,
};

/** A round of mini golf: one station for each player's, so nobody waits for anybody. */
const golf: Station<Round> = {
  fits: (at) => /^golf:\d{1,12}$/.test(at),
  fresh: freshRound,
  act: (c, m) => golfAct(c.s, m, { owner: Number(c.at.slice(5)), id: c.id, name: c.name, now: c.now, emit: c.emit, score: (id, n) => c.score('golf', id, n) }),
  left: (c) => golfLeave(c.s),
  idle: (s) => s.id === 0,
};

export const STATIONS: readonly Station[] = [lanes as Station, golf as Station];
