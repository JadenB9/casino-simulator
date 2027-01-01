// 2.2: each kind of thing to play, as the book (index.ts) asks for it. The rules themselves are in
// shared/src/play/, where the clients draw from the same ones.

import { freshLane, laneAct, laneLeave, type LaneCtx, type LaneState } from '../../../../shared/src/play/lanes.ts';
import { freshPool, poolAct, poolLeave, type PoolCtx, type PoolState } from '../../../../shared/src/play/pool.ts';
import { arcadeAct, arcadeLeave, freshArcade, type ArcadeCtx, type ArcadeState } from '../../../../shared/src/play/arcade.ts';
import { ballAct, boardAct, boardLeave, freshBall, freshBoard, freshSlide, slideAct, type BallState, type BoardState, type SlideState } from '../../../../shared/src/play/deck.ts';
import { freshMusic, freshPiano, freshTank, freshTv, musicAct, pianoAct, pianoLeave, tankAct, tvAct, type MusicState, type PianoState, type TankState, type TvState } from '../../../../shared/src/play/home.ts';
import { KART_AT, freshKarts, kartAct, kartLeave, kartMoved, type KartCtx, type KartState } from '../../../../shared/src/play/karts.ts';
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

/** The arcade's machines, and the ones in an apartment. */
const machines: Station<ArcadeState> = {
  fits: (at) => /^(cab|pin|hoop|air):[1-3]$/.test(at) || /^apt:\d+:(cab|pin|hoop|air)$/.test(at),
  fresh: freshArcade,
  act: (c, m) => arcadeAct(c.s, m, arcadeCtx(c)),
  left: (c) => arcadeLeave(c.s, arcadeCtx(c)),
  idle: (s) => s.p === null,
};

/** The Pool Deck: the springboard, the water slide, the beach ball. */
const board: Station<BoardState> = {
  fits: (at) => at === 'board:1',
  fresh: freshBoard,
  act: (c, m) => boardAct(c.s, m, c),
  left: (c) => boardLeave(c.s, c),
  idle: (s) => s.p === null && s.last === null,
};
const slide: Station<SlideState> = { fits: (at) => at === 'slide:1', fresh: freshSlide, act: (c, m) => slideAct(c.s, m, c), idle: (s) => s.r.length === 0 };
const ball: Station<BallState> = { fits: (at) => at === 'ball:1', fresh: freshBall, act: (c, m) => ballAct(c.s, m, c), idle: () => false };

/** In an apartment: the television, the jukebox, the piano, the aquarium. */
const thing = (name: string) => (at: string) => at.startsWith('apt:') && at.endsWith(`:${name}`);
const tv: Station<TvState> = { fits: thing('tv'), fresh: freshTv, act: (c, m) => tvAct(c.s, m), idle: (s) => s.c === 1 };
const music: Station<MusicState> = { fits: thing('music'), fresh: freshMusic, act: (c, m) => musicAct(c.s, m, c), idle: (s) => s.t === 0 };
const piano: Station<PianoState> = { fits: thing('piano'), fresh: freshPiano, act: (c, m) => pianoAct(c.s, m, c), left: (c) => pianoLeave(c.s, c), idle: (s) => s.p === null };
const tank: Station<TankState> = { fits: thing('tank'), fresh: freshTank, act: (c, m) => tankAct(c.s, m, c), idle: () => false };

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

/** A round of mini golf: one station for each player's, so nobody waits for anybody. */
const golf: Station<Round> = {
  fits: (at) => /^golf:\d{1,12}$/.test(at),
  fresh: freshRound,
  act: (c, m) => golfAct(c.s, m, { owner: Number(c.at.slice(5)), id: c.id, name: c.name, now: c.now, emit: c.emit, score: (id, n) => c.score('golf', id, n) }),
  left: (c) => golfLeave(c.s),
  idle: (s) => s.id === 0,
};

export const STATIONS: readonly Station[] = [lanes as Station, tables as Station, machines as Station, board as Station, slide as Station, ball as Station, tv as Station, music as Station, piano as Station, tank as Station, karts as Station, golf as Station];
