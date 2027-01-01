// 2.2: each kind of thing to play, as the book (index.ts) asks for it. The rules themselves are in
// shared/src/play/, where the clients draw from the same ones.

import { freshLane, laneAct, laneLeave, type LaneCtx, type LaneState } from '../../../../shared/src/play/lanes.ts';
import { KART_AT, freshKarts, kartAct, kartLeave, kartMoved, type KartCtx, type KartState } from '../../../../shared/src/play/karts.ts';
import type { Act, Station } from './index.ts';

const laneCtx = (c: Act<LaneState>): LaneCtx => ({ id: c.id, name: c.name, now: c.now, rnd: c.rnd, emit: c.emit, score: (id, pins) => c.score('bowl', id, pins) });

const lanes: Station<LaneState> = {
  fits: (at) => /^lane:[1-8]$/.test(at),
  fresh: freshLane,
  act: (c, m) => laneAct(c.s, m, laneCtx(c)),
  left: (c) => laneLeave(c.s, laneCtx(c)),
  idle: (s) => s.p.length === 0,
};

const kartCtx = (c: Act<KartState>): KartCtx => ({
  id: c.id,
  name: c.name,
  now: c.now,
  riding: c.riding,
  pos: c.pos,
  rnd: c.rnd,
  emit: c.emit,
  score: (id, ms) => c.score('kart', id, ms),
  car: c.car,
  put: c.put,
  stand: c.stand,
});

const karts: Station<KartState> = {
  fits: (at) => at === KART_AT,
  fresh: freshKarts,
  act: (c, m) => kartAct(c.s, m, kartCtx(c)),
  left: (c) => kartLeave(c.s, kartCtx(c)),
  moved: (c) => kartMoved(c.s, kartCtx(c)),
  // (kept: the house's drivers go by when the last of you went)
  idle: () => false,
};

export const STATIONS: readonly Station[] = [lanes as Station, karts as Station];
