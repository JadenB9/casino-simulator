// Skip to the end: an auto-bet run played out all at once, for the House Originals. The player
// sets the bet and the stops as for Auto, and instead of watching every round gets what the whole
// run came to.
//
// The rounds are the real ones. Each goes through the game's own engine, act() by act(), with the
// table's own Rng, limits and chips, exactly as if the page had sent it, so the odds can't differ
// from playing the run out (shared/test/skip.test.ts checks that against the same Rng). Nothing
// here is drawn, paid or worked out a second time.
//
// A run stops, in this order, on the profit, the loss, the number of bets, the chips running
// short of the next bet, a bet the table refuses, and SKIP_MOST bets.
//
// Crash runs on a clock, so its rounds are played on one of their own that jumps from deadline to
// deadline: the window closes, the rocket flies and lands, the next window opens, all "now".

import type { Cents } from '../money.ts';
import type { ChipMove, EngineCtx, GameEngine, GameId, Refusal, RoundResult, Step } from '../engine.ts';
import { isRefusal, refuse } from '../engine.ts';
import { SKIP_MOST, SKIP_PLAN_MOVES } from '../protocol.ts';
import { winsIn } from './rps/rules.ts';

/** The most moves (a Mines round is a bet, its tiles and a cash-out), so a press stays quick. */
export const SKIP_MOVES = 80_000;
/** Points of the profit line sent back. */
export const SKIP_POINTS = 120;
/** Rounds sent back one by one: as many as a page's row of recent results holds. */
const SKIP_RECENT = 9;

/** What to play: the bet and the moves of one round, and when to stop. */
export interface SkipPlan {
  /** The game's own bet, as its Bet button sends it. */
  bet: unknown;
  /**
   * The moves after it, for a game of steps: the k-th is made once the round has won k steps, and
   * past the last one the round is cashed out. Empty for a game whose bet is the whole round.
   */
  moves: unknown[];
  /** How many rounds, or null for as many as the other stops allow. */
  bets: number | null;
  /** Stop once this much up, or down, since the press. */
  profit: Cents | null;
  loss: Cents | null;
}

export type SkipWhy = 'bets' | 'profit' | 'loss' | 'chips' | 'most' | 'refused';

/** What a run came to. */
export interface SkipDone {
  bets: number;
  /** Rounds that gave back more than they took. */
  won: number;
  wagered: Cents;
  returned: Cents;
  /** The round that won the most, and which it was (from 1). */
  best: { n: number; bet: Cents; returned: Cents } | null;
  /** The most it was up and the most it was down along the way. */
  high: Cents;
  low: Cents;
  /** The last rounds, oldest first, for the page's recent results. */
  recent: { bet: Cents; returned: Cents }[];
  /** The profit along the run, from 0: every bet, or SKIP_POINTS of them evenly. */
  path: Cents[];
  why: SkipWhy;
  /** The table's words, when it refused a bet. */
  msg?: string;
}

/** The games a run can be skipped in: every House Original with auto-bet. */
export const SKIP_GAMES: ReadonlySet<GameId> = new Set<GameId>([
  'plinko', 'dice', 'limbo', 'keno', 'wheel', 'cases', 'diamonds', 'coinflip', 'mines', 'tower', 'crash', 'crossing', 'pump', 'snakes', 'rps',
]);

/** Steps won so far in a round of a game of steps, from its state. */
const STEPS: Partial<Record<GameId, (s: any) => number>> = {
  coinflip: (s) => s.flips.length,
  mines: (s) => s.revealed.length,
  tower: (s) => s.picks.length,
  crossing: (s) => s.path.length,
  pump: (s) => s.path.length,
  snakes: (s) => s.path.length,
  // a drawn hand wins no step, so its throw is simply made again
  rps: (s) => winsIn(s.path),
};

export interface SkipRun<S> {
  state: S;
  done: SkipDone;
  /** Everyone's chips over the run, one move a seat. */
  chips: ChipMove[];
  /** The step the best round ended with, for the big-win feed. */
  best: Step<unknown> | null;
}

/**
 * Play the plan at `seat`. `ctx` is the table's own at this moment; `round` hears every finished
 * round of this seat with the step that ended it (achievements, stats). A round already under way
 * is finished first, by the plan's own moves. Refuses when nothing could be played at all.
 */
export function runSkip<S>(engine: GameEngine<S, any, any>, start: S, seat: number, plan: SkipPlan, ctx: EngineCtx, round: (step: Step<unknown>, r: RoundResult) => void): SkipRun<S> | Refusal {
  const game = engine.id;
  const bet = engine.parseAction(plan.bet);
  const moves = plan.moves.map((m) => engine.parseAction(m));
  if (!SKIP_GAMES.has(game) || bet === null || moves.includes(null)) return refuse('BAD_REQUEST', "That run isn't one this game can play.");
  const cashout = engine.parseAction({ type: 'cashout' });

  // The table's seats with stacks that follow the run (engines read a seat's chips from here).
  const seats = ctx.seats.map((s) => ({ ...s }));
  const me = seats.find((s) => s.seat === seat);
  if (!me) return refuse('NOT_SEATED', 'Take a seat first.');
  const here: EngineCtx & { now: number } = { ...ctx, seats };
  const total = new Map<number, { bet: Cents; payout: Cents }>();

  let state = start;
  let left = SKIP_MOVES;
  const path: Cents[] = [0];
  const done: SkipDone = { bets: 0, won: 0, wagered: 0, returned: 0, best: null, high: 0, low: 0, recent: [], path, why: 'bets' };
  let best: Step<unknown> | null = null;

  const take = (step: Step<S>) => {
    left--;
    state = step.state;
    for (const c of step.chips ?? []) {
      const s = seats.find((x) => x.seat === c.seat);
      if (s) s.stack += (c.payout ?? 0) - (c.bet ?? 0);
      const t = total.get(c.seat) ?? { bet: 0, payout: 0 };
      t.bet += c.bet ?? 0;
      t.payout += c.payout ?? 0;
      total.set(c.seat, t);
    }
    for (const r of step.rounds ?? []) {
      if (r.seat !== seat) continue;
      done.bets++;
      done.wagered += r.wagered;
      done.returned += r.returned;
      const profit = r.returned - r.wagered;
      if (profit > 0) done.won++;
      if (profit > 0 && (!done.best || profit > done.best.returned - done.best.bet)) {
        done.best = { n: done.bets, bet: r.wagered, returned: r.returned };
        best = { ...step, rounds: [r] };
      }
      const net = done.returned - done.wagered;
      done.high = Math.max(done.high, net);
      done.low = Math.min(done.low, net);
      path.push(net);
      done.recent.push({ bet: r.wagered, returned: r.returned });
      if (done.recent.length > SKIP_RECENT) done.recent.shift();
      round(step, r);
    }
  };
  /** One move of the plan; the table's words if it won't have it. */
  const play = (action: unknown): Refusal | null => {
    const res = engine.act(state, seat, action, here);
    if (isRefusal(res)) return res;
    take(res);
    return null;
  };
  const live = () => engine.liveBets(state, seat) > 0;

  /** Crash: the next thing due on the run's own clock. False when nothing is. */
  const tick = (): boolean => {
    const at = engine.deadline(state);
    here.now = Math.max(here.now, at ?? here.now);
    const step = engine.tick(state, here);
    if (!step) return false;
    take(step);
    return true;
  };
  const clocked = game === 'crash';
  const phase = () => (state as { phase?: string }).phase;
  /** Crash: on to the next open window, whatever is in the air landing on the way. */
  const toWindow = (): boolean => {
    while (phase() !== 'betting' || live()) if (left <= 0 || !tick()) return false;
    return true;
  };

  /** Play the round under way to its end. */
  const finish = (): Refusal | null => {
    if (clocked) return toWindow() ? null : refuse('WRONG_PHASE', "The rocket can't be hurried now.");
    while (live()) {
      if (left <= 0) return refuse('WRONG_PHASE', 'That run is too long to play at once.');
      const no = play(moves[STEPS[game]!(state)] ?? cashout);
      if (no) return no;
    }
    return null;
  };

  if (clocked) {
    const mine = (state as any).bets?.find((b: any) => b.seat === seat && b.cashed === null);
    // a bet with no auto cash-out is waiting for its player's hand: never flown past it
    if (mine && mine.auto === null && phase() === 'running') return refuse('WRONG_PHASE', 'Cash out first: this round has no auto cash-out.');
    if (!toWindow()) return refuse('WRONG_PHASE', "The rocket can't be hurried now.");
  } else {
    const no = finish();
    if (no) return no;
  }

  const most = Math.min(plan.bets ?? SKIP_MOST, SKIP_MOST);
  for (;;) {
    const net = done.returned - done.wagered;
    if (plan.profit !== null && net >= plan.profit) done.why = 'profit';
    else if (plan.loss !== null && -net >= plan.loss) done.why = 'loss';
    else if (done.bets >= most) done.why = plan.bets !== null && done.bets >= plan.bets ? 'bets' : 'most';
    else if (left <= SKIP_PLAN_MOVES) done.why = 'most';
    else {
      const no = play(bet) ?? finish();
      if (!no) continue;
      done.why = no.refuse === 'NOT_ENOUGH_CHIPS' ? 'chips' : 'refused';
      if (done.why === 'refused') done.msg = no.msg;
      if (done.bets === 0) return no;
    }
    break;
  }

  // Crash's next window opened on the run's clock: it opens now.
  if (clocked) state = engine.shiftDeadlines(state, ctx.now - here.now);
  done.path = thin(path, SKIP_POINTS);
  const chips = [...total].map(([s, t]) => ({ seat: s, bet: t.bet, payout: t.payout }));
  return { state, done, chips, best };
}

/** At most `n` + 1 points of a line, evenly spread, the first and the last always among them. */
export function thin(path: readonly number[], n: number): number[] {
  const last = path.length - 1;
  if (last <= n) return [...path];
  return Array.from({ length: n + 1 }, (_, i) => path[Math.round((i * last) / n)]!);
}
