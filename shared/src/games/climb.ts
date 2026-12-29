// The round Crossing, Pump, Snakes and Rock Paper Scissors share: a bet, then one step after
// another, each of which multiplies what rides or loses it, and a cash-out whenever the player
// likes. A game brings its rules (what a step draws and what the steps so far are worth); this
// file is the table round them, so all four take bets, pay, refuse and clear up the same way.
//
// Each step is drawn when it is asked for, so there is never anything ahead of time for the page
// to learn. What a cash-out pays is worth its multiplier to the last digit (exact.ts), and every
// game's multiplier is 0.99 / P(getting that far): exactly 99% wherever you stop.

import { type Cents, DOLLAR, checkBet, formatMoney } from '../money.ts';
import { type Rng, randInt } from '../rng.ts';
import type { GameEngine, GameId, GameEvent, Refusal, Step, TableConfig } from '../engine.ts';
import { refuse, seatOf } from '../engine.ts';
import { isObj, isAmount } from '../protocol.ts';
import { fairCents, type Worth } from './exact.ts';

/** The choices that go with a bet (a difficulty), as plain JSON. */
export type ClimbOpts = Record<string, string | number>;

export type ClimbAction<O extends ClimbOpts> =
  | { type: 'bet'; amount: Cents; opts: O }
  /** One step, with the game's own choice for it (0 where there is none). */
  | { type: 'step'; choice: number }
  | { type: 'cashout' };

export interface ClimbResult {
  /** cashout: the player took it; top: the last step paid on its own; bust: it was lost. */
  outcome: 'cashout' | 'top' | 'bust';
  /** Steps won when it ended. */
  steps: number;
  /** Hundredths the stake was paid at (0 on a bust). */
  mult: number;
  payout: Cents;
  /** After a cash-out: how many more steps would have been safe, where the game shows it. */
  ahead: number | null;
}

export interface ClimbState<O extends ClimbOpts> {
  cfg: TableConfig;
  phase: 'idle' | 'playing' | 'over';
  round: number;
  seat: number | null;
  bet: Cents;
  opts: O;
  /** What each step drew, in order; after a bust the last one is what lost it. */
  path: number[];
  result: ClimbResult | null;
}

export interface ClimbView<O extends ClimbOpts> {
  phase: ClimbState<O>['phase'];
  round: number;
  bet: Cents;
  opts: O;
  path: number[];
  /** What cashing out now pays, in hundredths (0 before the first step). */
  mult: number;
  result: ClimbResult | null;
}

export interface ClimbRules<O extends ClimbOpts> {
  id: GameId;
  /** Settings for the config (the page and the rules pages read them). */
  options: Record<string, number>;
  /** The choices a fresh table shows. */
  first: O;
  /** The choices sent with a bet; null for anything the game doesn't have. */
  readOpts(raw: Record<string, unknown>): O | null;
  /** The choice sent with a step; null for anything the game doesn't have. */
  readChoice(raw: Record<string, unknown>): number | null;
  /** The next step: what it drew, and whether what rides survives it. */
  draw(o: O, path: readonly number[], choice: number, rng: Rng): { mark: number; safe: boolean };
  /** What the steps so far pay, hundredths (exact, so not always whole). */
  mult(o: O, path: readonly number[]): number;
  /** The same on a bet, as an exact fraction of a cent. */
  worth(bet: Cents, o: O, path: readonly number[]): Worth;
  /** Steps won so far (all of them, unless a step can leave things as they were). */
  won?(path: readonly number[]): number;
  /** The round is as long as it gets: it pays itself. */
  done(o: O, path: readonly number[]): boolean;
  /** After a cash-out, find out how much further it would have gone. */
  peek?: true;
  words: { playing: string; bet: string; early: string };
}

export function climbEngine<O extends ClimbOpts>(rules: ClimbRules<O>): GameEngine<ClimbState<O>, ClimbAction<O>, ClimbView<O>> {
  type S = ClimbState<O>;
  const won = (path: readonly number[]) => (rules.won ? rules.won(path) : path.length);

  /** End the round: pay it (nothing on a bust) and say how it went. */
  const finish = (s: S, outcome: ClimbResult['outcome'], events: GameEvent[], rng: Rng): Step<S> => {
    const seat = s.seat!;
    const safe = outcome === 'bust' ? s.path.slice(0, -1) : s.path;
    const mult = outcome === 'bust' ? 0 : rules.mult(s.opts, safe);
    const payout = outcome === 'bust' ? 0 : fairCents(rules.worth(s.bet, s.opts, safe), rng);
    let ahead: number | null = null;
    if (rules.peek && outcome === 'cashout') {
      // The same draws a player who stayed in would have had.
      ahead = 0;
      const on = [...safe];
      while (!rules.done(s.opts, on)) {
        const next = rules.draw(s.opts, on, 0, rng);
        if (!next.safe) break;
        on.push(next.mark);
        ahead++;
      }
    }
    s.result = { outcome, steps: won(safe), mult, payout, ahead };
    s.phase = 'over';
    events.push({ type: 'over', round: s.round, bet: s.bet, opts: s.opts, ...s.result });
    return { state: s, events, chips: payout > 0 ? [{ seat, payout }] : [], rounds: [{ seat, wagered: s.bet, returned: payout }] };
  };

  return {
    id: rules.id,
    stateVersion: 1,
    seats: { min: 1, max: 1, multiplayer: false },

    config: (_variant, mode) => ({
      game: rules.id,
      variant: '',
      mode,
      maxSeats: 1,
      // up to a hundred times the table maximum (shared/src/limits.ts scales it with the table)
      buyIn: { min: 10 * DOLLAR, max: 100_000 * DOLLAR },
      limits: { default: { min: DOLLAR, max: 1_000 * DOLLAR, step: DOLLAR } },
      options: { ...rules.options },
    }),

    create: (cfg) => ({ cfg, phase: 'idle', round: 0, seat: null, bet: 0, opts: { ...rules.first }, path: [], result: null }),

    parseAction(raw) {
      if (!isObj(raw)) return null;
      if (raw.type === 'cashout') return { type: 'cashout' };
      if (raw.type === 'step') {
        const choice = rules.readChoice(raw);
        return choice === null ? null : { type: 'step', choice };
      }
      if (raw.type !== 'bet' || !isAmount(raw.amount)) return null;
      const opts = rules.readOpts(raw);
      return opts && { type: 'bet', amount: raw.amount, opts };
    },

    act(state, seat, action, ctx): Step<S> | Refusal {
      const me = seatOf(ctx, seat);
      if (!me) return refuse('NOT_SEATED', 'Take a seat first.');

      if (action.type === 'bet') {
        if (state.phase === 'playing') return refuse('WRONG_PHASE', rules.words.playing);
        const lim = state.cfg.limits.default;
        const problem = checkBet(action.amount, lim);
        if (problem === 'OFF_STEP' || problem === 'NOT_CENTS') return refuse('LIMIT', `Bets are whole ${formatMoney(lim.step)} amounts.`);
        if (problem) return refuse('LIMIT', `Bet ${formatMoney(lim.min)} to ${formatMoney(lim.max)}.`);
        if (action.amount > me.stack) return refuse('NOT_ENOUGH_CHIPS', `You have ${formatMoney(me.stack)} here.`);
        const s = structuredClone(state);
        s.round++;
        s.seat = seat;
        s.bet = action.amount;
        s.opts = action.opts;
        s.path = [];
        s.result = null;
        s.phase = 'playing';
        return { state: s, events: [{ type: 'bet', round: s.round, bet: s.bet, opts: s.opts }], chips: [{ seat, bet: s.bet }] };
      }

      if (state.phase !== 'playing') return refuse('WRONG_PHASE', rules.words.bet);
      if (state.seat !== seat) return refuse('NOT_YOUR_TURN', 'This round belongs to another player.');
      const s = structuredClone(state);
      if (action.type === 'cashout') {
        if (won(s.path) === 0) return refuse('WRONG_PHASE', rules.words.early);
        return finish(s, 'cashout', [], ctx.rng);
      }

      const { mark, safe } = rules.draw(s.opts, s.path, action.choice, ctx.rng);
      s.path.push(mark);
      const events: GameEvent[] = [{ type: 'step', n: s.path.length, mark, safe, mult: safe ? rules.mult(s.opts, s.path) : 0 }];
      if (!safe) return finish(s, 'bust', events, ctx.rng);
      if (rules.done(s.opts, s.path)) return finish(s, 'top', events, ctx.rng);
      return { state: s, events };
    },

    // Nothing here runs on a clock: the round waits for the player.
    tick: () => null,
    deadline: () => null,
    shiftDeadlines: (state) => state,
    seatJoined: (state) => ({ state, events: [] }),

    seatLeaving(state, seat, ctx) {
      if (state.phase !== 'playing' || state.seat !== seat) return { state, events: [] };
      const s = structuredClone(state);
      // Standing up mid-round cashes out what the steps are worth; before the first one nothing
      // has been risked, so the stake simply comes back (no round is counted).
      if (s.path.length > 0) return finish(s, 'cashout', [], ctx.rng);
      s.phase = 'idle';
      return { state: s, events: [{ type: 'void', round: s.round, bet: s.bet }], chips: [{ seat, payout: s.bet }] };
    },

    liveBets: (state, seat) => (state.phase === 'playing' && state.seat === seat ? state.bet : 0),

    view: (state) => ({
      phase: state.phase,
      round: state.round,
      bet: state.bet,
      opts: { ...state.opts },
      path: [...state.path],
      // a round with nothing won yet (a drawn hand) has nothing to take
      mult: state.phase !== 'playing' ? (state.result?.mult ?? 0) : won(state.path) > 0 ? rules.mult(state.opts, state.path) : 0,
      result: state.result,
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// Steps drawn without replacement: `bad` of `total` tokens lose, and each step takes one away, so
// every step is a little likelier to lose than the last. Crossing and Pump are this.

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };

export function isDifficulty(x: unknown): x is Difficulty {
  return typeof x === 'string' && (DIFFICULTIES as readonly string[]).includes(x);
}

/** C(n, k), exact in a double up to C(25, 12). */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

export interface TokenRules {
  total: number;
  /** Losing tokens at each difficulty. */
  bad: Record<Difficulty, number>;
  /** Safe steps there are at a difficulty: every token but the losing ones. */
  most(d: Difficulty): number;
  /** Chance the next step is safe after k safe ones. */
  nextChance(d: Difficulty, k: number): number;
  /** Chance of k safe steps in a row. */
  chanceOf(d: Difficulty, k: number): number;
  /** What k safe steps pay, hundredths: 99 × C(total, k) / C(total − bad, k). */
  multOf(d: Difficulty, k: number): number;
  rules: Pick<ClimbRules<{ difficulty: Difficulty }>, 'first' | 'readOpts' | 'readChoice' | 'draw' | 'mult' | 'worth' | 'done' | 'peek'>;
}

export function tokenRules(total: number, bad: Record<Difficulty, number>): TokenRules {
  const most = (d: Difficulty) => total - bad[d];
  const multOf = (d: Difficulty, k: number) => (k < 1 ? 0 : (99 * choose(total, k)) / choose(most(d), k));
  return {
    total,
    bad,
    most,
    nextChance: (d, k) => (most(d) - k) / (total - k),
    chanceOf: (d, k) => choose(most(d), k) / choose(total, k),
    multOf,
    rules: {
      first: { difficulty: 'easy' },
      readOpts: (raw) => (isDifficulty(raw.difficulty) ? { difficulty: raw.difficulty } : null),
      readChoice: () => 0,
      // Of the tokens left, `bad` lose: one is drawn.
      draw: (o, path, _choice, rng) => ({ mark: 1, safe: randInt(rng, total - path.length) >= bad[o.difficulty] }),
      mult: (o, path) => multOf(o.difficulty, path.length),
      worth: (bet, o, path) => ({
        num: BigInt(bet) * 99n * BigInt(choose(total, path.length)),
        den: 100n * BigInt(choose(most(o.difficulty), path.length)),
      }),
      done: (o, path) => path.length >= most(o.difficulty),
      peek: true,
    },
  };
}
