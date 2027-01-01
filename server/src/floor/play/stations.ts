// 2.2: each kind of thing to play, as the book (index.ts) asks for it. The rules themselves are in
// shared/src/play/, where the clients draw from the same ones.

import { freshLane, laneAct, laneLeave, type LaneCtx, type LaneState } from '../../../../shared/src/play/lanes.ts';
import { freshPool, poolAct, poolLeave, type PoolCtx, type PoolState } from '../../../../shared/src/play/pool.ts';
import { arcadeAct, arcadeLeave, freshArcade, type ArcadeCtx, type ArcadeState } from '../../../../shared/src/play/arcade.ts';
import type { Act, Station } from './index.ts';

const laneCtx = (c: Act<LaneState>): LaneCtx => ({ id: c.id, name: c.name, now: c.now, rnd: c.rnd, emit: c.emit, score: (id, pins) => c.score('bowl', id, pins) });

const lanes: Station<LaneState> = {
  fits: (at) => /^lane:[1-8]$/.test(at),
  fresh: freshLane,
  act: (c, m) => laneAct(c.s, m, laneCtx(c)),
  left: (c) => laneLeave(c.s, laneCtx(c)),
  idle: (s) => s.p.length === 0,
};

const poolCtx = (c: Act<PoolState>): PoolCtx => ({ id: c.id, name: c.name, now: c.now, rnd: c.rnd, emit: c.emit });

/** The billiard tables at Lucky Lanes, and the one in an apartment. */
const tables: Station<PoolState> = {
  fits: (at) => /^table:[12]$/.test(at) || /^apt:\d+:table$/.test(at),
  fresh: freshPool,
  act: (c, m) => poolAct(c.s, m, poolCtx(c)),
  left: (c) => poolLeave(c.s, poolCtx(c)),
  idle: (s) => s.p.length === 0,
};

const arcadeCtx = (c: Act<ArcadeState>): ArcadeCtx => ({ id: c.id, name: c.name, now: c.now, emit: c.emit, score: c.score });

/** The arcade's machines, and the one in an apartment. */
const machines: Station<ArcadeState> = {
  fits: (at) => /^(cab|pin|hoop|air):[1-3]$/.test(at) || /^apt:\d+:(arcade|air)$/.test(at),
  fresh: freshArcade,
  act: (c, m) => arcadeAct(c.s, m, arcadeCtx(c)),
  left: (c) => arcadeLeave(c.s, arcadeCtx(c)),
  idle: (s) => s.p === null,
};

export const STATIONS: readonly Station[] = [lanes as Station, tables as Station, machines as Station];
