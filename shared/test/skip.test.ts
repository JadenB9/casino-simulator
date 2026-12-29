// Skipping an auto-bet run to its end (games/skip.ts): the same rounds, the same money and the
// same table at the end as playing them out one by one from the same Rng, at every game; and the
// stops, in their order.

import { describe, it, expect } from 'vitest';
import type { EngineCtx, GameEngine, RoundResult } from '../src/engine.ts';
import { isRefusal } from '../src/engine.ts';
import type { Rng } from '../src/rng.ts';
import { engineFor } from '../src/games/index.ts';
import { runSkip, thin, SKIP_GAMES, type SkipPlan } from '../src/games/skip.ts';
import { SKIP_MOST, parseTableMsg } from '../src/protocol.ts';
import { drawCrash } from '../src/games/crash/rules.ts';
import type { CrashState } from '../src/games/crash/engine.ts';
import { winsIn } from '../src/games/rps/rules.ts';
import { CATALOG } from '../src/games/catalog.ts';
import type { GameId } from '../src/engine.ts';
import { seededRng } from './helpers/seeded.ts';

type Any = GameEngine<any, any, any>;
const NOW = 1_700_000_000_000;
const BET = 500;
const ctx = (rng: Rng, stack: number, more: Partial<EngineCtx> = {}): EngineCtx => ({
  rng, now: NOW, mode: 'solo', started: true, seats: [{ seat: 0, accountId: 1, name: 'Ada', stack, connected: true, ready: false }], ...more,
});
const fresh = (e: Any, stack = 1_000_000) => e.create(e.config('', 'solo'), ctx(seededRng(1), stack));
const plan = (bet: object, moves: object[] = [], more: Partial<SkipPlan> = {}): SkipPlan => ({ bet, moves, bets: 200, profit: null, loss: null, ...more });
const run = (e: Any, p: SkipPlan, seed = 5, stack = 1_000_000, state = fresh(e)) => {
  const rounds: RoundResult[] = [];
  const r = runSkip(e, state, 0, p, ctx(seededRng(seed), stack), (_s, x) => rounds.push(x));
  if (isRefusal(r)) throw new Error(`${r.refuse}: ${r.msg}`);
  return { ...r, rounds };
};

/** Each game of single bets, and the bet its page sends. */
const SINGLE: [GameId, object][] = [
  ['plinko', { type: 'drop', bet: BET, rows: 16, risk: 'high' }],
  ['dice', { type: 'roll', bet: BET, target: 5050, over: true }],
  ['limbo', { type: 'bet', bet: BET, target: 1000 }],
  ['keno', { type: 'bet', bet: BET, picks: [1, 7, 20, 33, 40], risk: 'medium' }],
  ['wheel', { type: 'spin', bet: BET, risk: 'high', segments: 50 }],
  ['cases', { type: 'open', bet: BET, case: 'classic', quick: false }],
  ['diamonds', { type: 'bet', bet: BET }],
];
/** Each game of steps: its bet, the moves of a round, and how many steps a state has won. */
const STEPS: [GameId, object, object[], (s: any) => number][] = [
  ['coinflip', { type: 'bet', amount: BET, side: 'heads' }, Array(3).fill({ type: 'flip', side: 'heads' }), (s) => s.flips.length],
  ['mines', { type: 'bet', amount: BET, mines: 3 }, [{ type: 'reveal', tile: 4 }, { type: 'reveal', tile: 12 }, { type: 'reveal', tile: 20 }], (s) => s.revealed.length],
  ['tower', { type: 'bet', amount: BET, difficulty: 'medium' }, [0, 1, 1, 0].map((tile) => ({ type: 'pick', tile })), (s) => s.picks.length],
  ['crossing', { type: 'bet', amount: BET, difficulty: 'medium' }, Array(4).fill({ type: 'step' }), (s) => s.path.length],
  ['pump', { type: 'bet', amount: BET, difficulty: 'hard' }, Array(2).fill({ type: 'step' }), (s) => s.path.length],
  ['snakes', { type: 'bet', amount: BET, difficulty: 'easy' }, Array(3).fill({ type: 'step' }), (s) => s.path.length],
  ['rps', { type: 'bet', amount: BET }, Array(2).fill({ type: 'step', choice: 2 }), (s) => winsIn(s.path)],
];

describe('a skipped run is the run', () => {
  it('covers every House Original with auto-bet', () => {
    const tested = new Set<string>([...SINGLE.map((x) => x[0]), ...STEPS.map((x) => x[0]), 'crash']);
    expect([...SKIP_GAMES].sort()).toEqual([...tested].sort());
    // Hi-Lo is every guess a decision: no auto-bet there, nothing to skip
    const online = (Object.keys(CATALOG) as GameId[]).filter((g) => CATALOG[g].online && !CATALOG[g].dev);
    expect(online.filter((g) => !SKIP_GAMES.has(g))).toEqual(['hilo']);
  });

  it.each([...SINGLE.map(([g, b]) => [g, b, [], null] as const), ...STEPS])('%s: the same rounds, money and table as playing it out', (game, bet, moves, steps) => {
    const e = engineFor(game) as Any;
    // the page's way: one message after another
    const rng = seededRng(5);
    let state = fresh(e);
    let stack = 1_000_000;
    const played: RoundResult[] = [];
    const send = (raw: unknown) => {
      const r = e.act(state, 0, e.parseAction(raw), ctx(rng, stack));
      if (isRefusal(r)) throw new Error(r.msg);
      state = r.state;
      for (const c of r.chips ?? []) stack += (c.payout ?? 0) - (c.bet ?? 0);
      played.push(...(r.rounds ?? []));
    };
    while (played.length < 200) {
      send(bet);
      while (e.liveBets(state, 0) > 0) send(moves[steps!(state)] ?? { type: 'cashout' });
    }
    const r = run(e, plan(bet, moves as object[]));
    expect(r.rounds).toEqual(played);
    expect(r.state).toEqual(state);
    expect(r.chips).toEqual([{ seat: 0, bet: 200 * BET, payout: r.done.returned }]);
    expect(1_000_000 - r.done.wagered + r.done.returned).toBe(stack);
    expect(r.done).toMatchObject({ bets: 200, why: 'bets', wagered: 200 * BET, won: played.filter((x) => x.returned > x.wagered).length });
    const top = Math.max(...played.map((x) => x.returned));
    if (r.done.best) expect(r.done.best.returned).toBe(top);
    expect(r.done.path[0]).toBe(0);
    expect(r.done.path.at(-1)).toBe(r.done.returned - r.done.wagered);
  });

  it('crash: each round is a crash point drawn as the table draws it, paid at the target', () => {
    const e = engineFor('crash') as Any;
    const rng = seededRng(5);
    const points = Array.from({ length: 200 }, () => drawCrash(rng));
    const r = run(e, plan({ type: 'bet', amount: BET, auto: 250 }));
    expect(r.rounds.map((x) => x.returned)).toEqual(points.map((p) => (p > 250 ? (BET / 100) * 250 : 0)));
    const s = r.state as CrashState;
    expect(s.history).toEqual(points.slice(-24).reverse());
    // and the next window is open now, for as long as a window is
    expect(s.phase).toBe('betting');
    expect(s.bets).toEqual([]);
    expect(s.deadline! - NOW).toBeGreaterThan(5_000);
    expect(s.deadline! - NOW).toBeLessThanOrEqual(7_000);
  });

  it('crash: a bet in the air lands first and counts; one with no auto cash-out is left alone', () => {
    const e = engineFor('crash') as Any;
    const rng = seededRng(9);
    const launch = (auto: number | null) => {
      let s = fresh(e);
      s = e.seatJoined(s, 0, ctx(rng, 10_000)).state;
      const b = e.act(s, 0, { type: 'bet', amount: BET, auto }, ctx(rng, 10_000)) as { state: CrashState };
      return (e.tick(b.state, ctx(rng, 9_500, { now: b.state.deadline! })) as { state: CrashState }).state;
    };
    const flying = launch(150);
    if (flying.phase === 'running') {
      const r = run(e, plan({ type: 'bet', amount: BET, auto: 150 }, [], { bets: 3 }), 3, 9_500, flying);
      expect(r.done.bets).toBe(3);
      expect(r.done.wagered).toBe(3 * BET);
      expect(r.chips[0]!.bet).toBe(2 * BET);
    }
    let byHand = launch(null);
    for (let i = 0; byHand.phase !== 'running' && i < 20; i++) byHand = launch(null);
    expect(runSkip(e, byHand, 0, plan({ type: 'bet', amount: BET, auto: 150 }), ctx(rng, 9_500), () => {})).toMatchObject({ refuse: 'WRONG_PHASE' });
  });

  it('finishes a round already under way by the same moves', () => {
    const e = engineFor('mines') as Any;
    const rng = seededRng(2);
    let s = fresh(e);
    s = (e.act(s, 0, { type: 'bet', amount: BET, mines: 1 }, ctx(rng, 10_000)) as any).state;
    const r = run(e, plan({ type: 'bet', amount: BET, mines: 1 }, [{ type: 'reveal', tile: 0 }], { bets: 2 }), 4, 9_500, s);
    expect(r.done.bets).toBe(2);
    expect(r.chips).toEqual([{ seat: 0, bet: BET, payout: r.done.returned }]);
    expect(e.liveBets(r.state, 0)).toBe(0);
  });
});

describe('the stops', () => {
  const e = engineFor('dice') as Any;
  const bet = { type: 'roll', bet: BET, target: 5050, over: true };
  const net = (r: { done: { returned: number; wagered: number } }) => r.done.returned - r.done.wagered;

  it('stop on a profit and on a loss, on the bet that reaches them', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = run(e, plan(bet, [], { bets: null, profit: 2_000, loss: 3_000 }), seed);
      expect(['profit', 'loss']).toContain(r.done.why);
      if (r.done.why === 'profit') expect(net(r)).toBeGreaterThanOrEqual(2_000);
      else expect(net(r)).toBeLessThanOrEqual(-3_000);
      // the bet before hadn't reached it
      const last = r.rounds.at(-1)!;
      const before = net(r) - (last.returned - last.wagered);
      expect(before).toBeLessThan(2_000);
      expect(before).toBeGreaterThan(-3_000);
      expect(r.done.high).toBeGreaterThanOrEqual(Math.max(0, net(r)));
      expect(r.done.low).toBeLessThanOrEqual(Math.min(0, net(r)));
    }
  });

  it('stops when the chips run short of the next bet, never below zero', () => {
    const long = { type: 'roll', bet: BET, target: 9_800, over: true };
    const r = run(e, plan(long, [], { bets: null }), 11, 5 * BET);
    if (r.done.why === 'chips') expect(5 * BET + net(r)).toBeLessThan(BET);
    expect(5 * BET + net(r)).toBeGreaterThanOrEqual(0);
    const poor = runSkip(e, fresh(e), 0, plan(bet), ctx(seededRng(1), BET - 1), () => {});
    expect(poor).toMatchObject({ refuse: 'NOT_ENOUGH_CHIPS' });
  });

  it('plays at most SKIP_MOST bets, quickly, and sends back a short line', () => {
    const t = performance.now();
    const r = run(e, plan(bet, [], { bets: null }), 6, 1_000_000_000);
    expect(r.done).toMatchObject({ why: 'most', bets: SKIP_MOST });
    expect(r.done.path.length).toBe(121);
    expect(performance.now() - t).toBeLessThan(3_000);
  });

  it('turns down a bet over the limits and a run the game has no such moves for', () => {
    expect(runSkip(e, fresh(e), 0, plan({ ...bet, bet: 10_000_000 }), ctx(seededRng(1), 1e9), () => {})).toMatchObject({ refuse: 'LIMIT' });
    expect(runSkip(e, fresh(e), 0, plan({ type: 'drop' }), ctx(seededRng(1), 1e9), () => {})).toMatchObject({ refuse: 'BAD_REQUEST' });
    const bj = engineFor('blackjack') as Any;
    expect(runSkip(bj, bj.create(bj.config('', 'solo'), ctx(seededRng(1), 1e6)), 0, plan({ type: 'bet', amount: 500 }), ctx(seededRng(1), 1e6), () => {})).toMatchObject({ refuse: 'BAD_REQUEST' });
  });

  it('thins a line to its ends and evenly between', () => {
    expect(thin([0, 1, 2], 4)).toEqual([0, 1, 2]);
    expect(thin(Array.from({ length: 101 }, (_, i) => i), 4)).toEqual([0, 25, 50, 75, 100]);
  });
});

describe('the message', () => {
  const ok = { t: 'skip', aid: 'abcdef12', plan: { bet: { type: 'bet' }, moves: [], bets: 100, profit: null, loss: 500 } };
  it('is read with its stops and nothing else', () => {
    expect(parseTableMsg(ok)).toEqual(ok);
    for (const bad of [{ bets: 0 }, { bets: SKIP_MOST + 1 }, { bets: 1.5 }, { profit: 0 }, { loss: -5 }, { moves: Array(31).fill({}) }, { bet: 'x' }, { bets: undefined }]) {
      expect(parseTableMsg({ ...ok, plan: { ...ok.plan, ...bad } })).toBeNull();
    }
  });
});
