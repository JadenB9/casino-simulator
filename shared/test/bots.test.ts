// The regulars (shared/src/bots): every one of them can play every game bots sit down at. Each game
// is run at a full table of bots through its own engine, the way the table host does it: every
// action has to parse, be accepted, and leave the stacks and the layout adding up.

import { describe, expect, it } from 'vitest';
import { type EngineCtx, type GameEngine, type GameId, type Step, type TableConfig, isRefusal } from '../src/engine.ts';
import { engineFor } from '../src/games/index.ts';
import { gameInfo } from '../src/games/catalog.ts';
import { seededRng } from './helpers/seeded.ts';
import { parseLook } from '../src/look.ts';
import { applyLimits, hasLimitChoice, limitSpec } from '../src/limits.ts';
import { BOT_GAMES, botMove, buyInFor, chipsFor, pendingFor, thinkMs, usualBet, waitsFor, type BotSeat } from '../src/bots/play.ts';
import { REGULARS, botId, isBot, regularOf } from '../src/bots/who.ts';
import { regularMove, type HoldemState } from '../src/games/holdem/engine.ts';
import { PERSONAS } from '../src/games/holdem/bots.ts';

type Engine = GameEngine<unknown, unknown, unknown>;

/** A table of bots, played for `rounds` finished rounds per seat. */
function play(game: GameId, cfg: TableConfig, seed: number, want: number, players: number) {
  const engine = engineFor(game) as Engine;
  const rng = seededRng(seed);
  const pool = REGULARS.map((_, i) => i).sort((a, b) => ((a * 7 + seed) % 24) - ((b * 7 + seed) % 24));
  const seats = pool.slice(0, players).map((i, seat) => {
    const who = REGULARS[i]!;
    const unit = usualBet(who, cfg, rng);
    return { me: { seat, stack: buyInFor(who, unit, cfg, rng), who, unit } as BotSeat, id: botId(i), ready: false, rounds: 0 };
  });
  let now = 1_000_000;
  const ctx = (): EngineCtx => ({
    rng,
    now,
    mode: 'multi',
    started: true,
    seats: seats.map((s) => ({ seat: s.me.seat, accountId: s.id, name: s.me.who.name, stack: s.me.stack, connected: true, ready: s.ready })),
  });
  let state = engine.create(cfg, ctx());
  let rounds = 0;
  let bought = seats.reduce((a, s) => a + s.me.stack, 0);
  const seen = { bets: 0, moves: 0 };
  const apply = (step: Step<unknown>) => {
    for (const mv of step.chips ?? []) {
      const s = seats[mv.seat]!;
      s.me.stack += (mv.payout ?? 0) - (mv.bet ?? 0);
      expect(s.me.stack).toBeGreaterThanOrEqual(0);
      expect(Number.isSafeInteger(s.me.stack)).toBe(true);
    }
    for (const r of step.rounds ?? []) {
      rounds++;
      seats[r.seat]!.rounds++;
    }
    if (step.rounds?.length) for (const s of seats) s.ready = false;
    state = step.state;
  };
  for (const s of seats) apply(engine.seatJoined(state, s.me.seat, ctx()));
  for (let i = 0; i < 60_000 && rounds < want; i++) {
    const step = engine.tick(state, ctx());
    if (step) {
      apply(step);
      continue;
    }
    let acted = false;
    for (const s of seats) {
      // between rounds a bot that can't go on buys more chips, as the table does
      if (engine.liveBets(state, s.me.seat) === 0 && s.me.stack < 4 * s.me.unit) {
        const more = buyInFor(s.me.who, s.me.unit, cfg, rng);
        s.me.stack += more;
        bought += more;
      }
      const view = engine.view(state, s.me.seat);
      const p = pendingFor(game, view, s.me.seat, s.ready);
      if (!p) continue;
      expect(thinkMs(game, p, s.me.who, rng)).toBeGreaterThan(0);
      const move = game === 'holdem' ? { act: regularMove(state as HoldemState, s.me.seat, s.me.who.poker, rng)!.action as Record<string, unknown> } : botMove(game, view, p, s.me, cfg, rng);
      if (!move) continue;
      acted = true;
      if ('ready' in move) {
        s.ready = true;
        continue;
      }
      const action = engine.parseAction(move.act);
      expect(action, `${game} ${JSON.stringify(move.act)}`).not.toBeNull();
      const res = engine.act(state, s.me.seat, action, ctx());
      if (isRefusal(res)) throw new Error(`${game}: ${s.me.who.name}'s ${JSON.stringify(move.act)} was refused: ${res.msg}`);
      seen[p.what === 'move' ? 'moves' : 'bets']++;
      apply(res);
    }
    if (!acted) {
      const due = engine.deadline(state);
      expect(due, `${game} has nothing left to do`).not.toBeNull();
      now = Math.max(now + 1, due!);
    }
  }
  return { rounds, seats, seen, bought };
}

const PLAYERS: Partial<Record<GameId, number>> = { crash: 6, bingo: 5, banditwheel: 6 };

describe('the regulars', () => {
  it('are whole people with looks and names of their own', () => {
    expect(new Set(REGULARS.map((r) => r.name)).size).toBe(REGULARS.length);
    for (const [i, r] of REGULARS.entries()) {
      expect(parseLook(r.look), r.name).toEqual(r.look);
      expect(PERSONAS[r.poker], r.name).toBeDefined();
      expect(isBot(botId(i))).toBe(true);
      expect(regularOf(botId(i))).toBe(r);
    }
    expect(regularOf(1)).toBeNull();
    expect(isBot(1)).toBe(false);
  });

  it('put down amounts that look like chips', () => {
    const lim = { min: 2_500, max: 500_000, step: 100 };
    expect(chipsFor(3_700, lim, 1e9)).toBe(3_000);
    expect(chipsFor(4_200, lim, 1e9)).toBe(5_000);
    expect(chipsFor(17_000, lim, 1e9)).toBe(20_000);
    expect(chipsFor(9e9, lim, 1e9)).toBe(500_000);
    expect(chipsFor(9e9, lim, 2_400)).toBe(0);
    expect(chipsFor(1, { min: 600, max: 60_000, step: 600 }, 1e9)).toBe(600);
  });

  for (const game of BOT_GAMES) {
    it(`play ${gameInfo(game).name} by its rules`, () => {
      const engine = engineFor(game) as Engine;
      const base = engine.config(gameInfo(game).variants[0]?.id ?? '', 'multi');
      const all = [base, ...(hasLimitChoice(game) ? limitSpec(game)!.tiers.map((t) => applyLimits(base, t)) : [])];
      for (const [i, cfg] of all.entries()) {
        const n = Math.min(PLAYERS[game] ?? 5, cfg.maxSeats);
        const out = play(game, cfg, 40 + i, 260, n);
        expect(out.rounds).toBeGreaterThanOrEqual(260);
        for (const s of out.seats) expect(s.rounds, s.me.who.name).toBeGreaterThan(0);
        expect(out.seen.bets + out.seen.moves).toBeGreaterThan(200);
      }
    });
  }

  it('hold the table for a person only where it waits for one', () => {
    const betting = { phase: 'betting', round: 1, bets: {}, spots: [], turn: null };
    expect(waitsFor('blackjack', betting, 0, false)).toBe(true);
    expect(waitsFor('blackjack', { ...betting, bets: { 0: 2_500 } }, 0, false)).toBe(true);
    expect(waitsFor('blackjack', { ...betting, bets: { 0: 2_500 } }, 0, true)).toBe(false);
    expect(waitsFor('blackjack', { ...betting, phase: 'play', turn: { seat: 1, hand: 0 } }, 0, false)).toBe(false);
    expect(waitsFor('crash', { phase: 'betting', round: 1, bets: [] }, 0, false)).toBe(false);
    const craps = { phase: 'open', point: 6, shooter: 0, bets: {}, rolls: 3, pauseOver: true, rollRequested: false };
    expect(waitsFor('craps', craps, 0, false)).toBe(true);
    expect(waitsFor('craps', { ...craps, point: null }, 0, false)).toBe(false);
    expect(waitsFor('craps', { ...craps, shooter: 2 }, 0, false)).toBe(false);
  });
});
