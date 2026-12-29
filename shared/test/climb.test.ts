// Crossing, Pump, Snakes and Rock Paper Scissors at the table (docs/rules/online-games.md §13 to
// §16): the shared round (games/climb.ts), and each game's own steps.

import { describe, it, expect } from 'vitest';
import type { GameEngine, GameEvent } from '../src/engine.ts';
import { DIFFICULTIES, type ClimbAction, type ClimbOpts, type ClimbState, type ClimbView } from '../src/games/climb.ts';
import { engine as crossing } from '../src/games/crossing/engine.ts';
import { engine as pump } from '../src/games/pump/engine.ts';
import { engine as snakes } from '../src/games/snakes/engine.ts';
import { engine as rps } from '../src/games/rps/engine.ts';
import { crossing as road } from '../src/games/crossing/rules.ts';
import { pump as balloon } from '../src/games/pump/rules.ts';
import * as ring from '../src/games/snakes/rules.ts';
import * as hands from '../src/games/rps/rules.ts';
import { queuedRng } from './online-rng.ts';
import { seededRng } from './helpers/seeded.ts';
import { TableSim } from './helpers/table-sim.ts';

type Any = GameEngine<ClimbState<ClimbOpts>, ClimbAction<ClimbOpts>, ClimbView<ClimbOpts>>;
type Sim = TableSim<ClimbState<ClimbOpts>, ClimbAction<ClimbOpts>, ClimbView<ClimbOpts>>;
const games: [string, Any, Record<string, unknown>, Record<string, unknown>][] = [
  ['crossing', crossing as unknown as Any, { difficulty: 'easy' }, {}],
  ['pump', pump as unknown as Any, { difficulty: 'easy' }, {}],
  ['snakes', snakes as unknown as Any, { difficulty: 'easy' }, {}],
  ['rps', rps as unknown as Any, {}, { choice: 1 }],
];
const table = (engine: Any, rng = seededRng(7), stack = 1_000_000): Sim => new TableSim(engine, rng, 'solo', [{ seat: 0, stack }]);
const refusal = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return String((e as Error).message);
  }
  return '';
};

describe.each(games)('%s: the round', (_name, engine, opts, step) => {
  it('takes a bet, steps and a cash-out, and nothing else', () => {
    expect(engine.parseAction({ type: 'bet', amount: 100, ...opts })).toEqual({ type: 'bet', amount: 100, opts });
    expect(engine.parseAction({ type: 'step', ...step })).toEqual({ type: 'step', choice: step.choice ?? 0 });
    expect(engine.parseAction({ type: 'cashout' })).toEqual({ type: 'cashout' });
    for (const bad of [null, 3, {}, { type: 'bet' }, { type: 'bet', amount: 1.5, ...opts }, { type: 'bet', amount: -100, ...opts }, { type: 'spin' }, []]) expect(engine.parseAction(bad), JSON.stringify(bad)).toBeNull();
    if ('difficulty' in opts) for (const difficulty of [undefined, 'impossible', 3, 'toString']) expect(engine.parseAction({ type: 'bet', amount: 100, difficulty })).toBeNull();
    if ('choice' in step) for (const choice of [undefined, 3, -1, '1', 0.5]) expect(engine.parseAction({ type: 'step', choice })).toBeNull();
  });

  it('refuses what is out of turn, and changes nothing', () => {
    const sim = table(engine);
    expect(refusal(() => sim.act(0, { type: 'step', ...step }))).toMatch(/WRONG_PHASE|bet/i);
    expect(refusal(() => sim.act(0, { type: 'cashout' }))).not.toBe('');
    expect(refusal(() => sim.act(0, { type: 'bet', amount: 150, ...opts }))).toMatch(/whole/i);
    expect(refusal(() => sim.act(0, { type: 'bet', amount: 100_000_000, ...opts }))).toMatch(/Bet/);
    expect(sim.stack(0)).toBe(1_000_000);
    sim.act(0, { type: 'bet', amount: 500, ...opts });
    expect(sim.stack(0)).toBe(999_500);
    expect(refusal(() => sim.act(0, { type: 'cashout' }))).not.toBe('');
    expect(refusal(() => sim.act(0, { type: 'bet', amount: 500, ...opts }))).not.toBe('');
    expect(engine.liveBets(sim.state, 0)).toBe(500);
  });

  it('gives the stake back to a player who stands up before the first step', () => {
    const sim = table(engine);
    sim.act(0, { type: 'bet', amount: 500, ...opts });
    const out = engine.seatLeaving(sim.state, 0, sim.ctx());
    expect(out.chips).toEqual([{ seat: 0, payout: 500 }]);
    expect(out.rounds ?? []).toEqual([]);
    expect(out.events.map((e: GameEvent) => e.type)).toEqual(['void']);
  });

  it('keeps every chip accounted for over a thousand rounds', () => {
    const rng = seededRng(41);
    const sim = table(engine, rng, 10_000_000);
    let net = 0;
    for (let i = 0; i < 1_000; i++) {
      sim.act(0, { type: 'bet', amount: 700, ...opts });
      const stop = 1 + (i % 4);
      for (let k = 0; sim.state.phase === 'playing'; k++) sim.act(0, k >= stop && engine.view(sim.state, 0, sim.ctx()).mult > 0 ? { type: 'cashout' } : { type: 'step', ...step });
      const r = sim.state.result!;
      net += r.payout - 700;
      if (r.outcome === 'bust') expect(r).toMatchObject({ mult: 0, payout: 0, ahead: null });
      // the part of a cent left over is drawn: the payout is the multiplier's cents, or one more
      else expect([0, 1]).toContain(r.payout - Math.floor(7 * r.mult + 1e-6));
      expect(sim.stack(0)).toBe(10_000_000 + net);
    }
    expect(sim.rounds).toHaveLength(1_000);
  });
});

describe('crossing and pump: tokens drawn without putting them back', () => {
  it.each([['crossing', road, 20, crossing], ['pump', balloon, 25, pump]] as const)('%s: chances and multipliers', (_n, rules, total, engine) => {
    expect(rules.bad).toEqual({ easy: 1, medium: 3, hard: 5, expert: 10 });
    for (const d of DIFFICULTIES) {
      let p = 1;
      for (let k = 1; k <= rules.most(d); k++) {
        expect(rules.nextChance(d, k - 1)).toBeCloseTo((total - rules.bad[d] - k + 1) / (total - k + 1), 14);
        p *= rules.nextChance(d, k - 1);
        expect(rules.chanceOf(d, k)).toBeCloseTo(p, 12);
        expect(rules.multOf(d, k) * p).toBeCloseTo(99, 7);
        if (k > 1) expect(rules.multOf(d, k)).toBeGreaterThan(rules.multOf(d, k - 1));
      }
      expect(rules.most(d)).toBe(total - rules.bad[d]);
    }
    // draws 0 to bad - 1 of the tokens left are the losing ones
    const sim = new TableSim(engine, queuedRng([1, 0]), 'solo', [{ seat: 0, stack: 10_000 }]);
    sim.act(0, { type: 'bet', amount: 100, difficulty: 'easy' });
    sim.act(0, { type: 'step' });
    expect(sim.state).toMatchObject({ phase: 'playing', path: [1] });
    sim.act(0, { type: 'step' });
    expect(sim.state).toMatchObject({ phase: 'over', result: { outcome: 'bust', steps: 1 } });
  });

  it('pays itself at the far end, and says what a cash-out missed', () => {
    const top = new TableSim(crossing, queuedRng([...Array(10).fill(10), 0]), 'solo', [{ seat: 0, stack: 10_000 }]);
    top.act(0, { type: 'bet', amount: 100, difficulty: 'expert' });
    // ten safe draws in a row with ten cars: 10 is the lowest draw that is safe, until ten are left
    for (let i = 0; i < 10; i++) top.act(0, { type: 'step' });
    expect(top.state).toMatchObject({ phase: 'over', result: { outcome: 'top', steps: 10, ahead: null } });
    expect(top.state.result!.mult).toBeCloseTo(99 * 184_756, 3);
    const out = new TableSim(pump, queuedRng([5, 0, 5, 5, 0]), 'solo', [{ seat: 0, stack: 10_000 }]);
    out.act(0, { type: 'bet', amount: 100, difficulty: 'easy' });
    out.act(0, { type: 'step' });
    out.act(0, { type: 'cashout' });
    // one word for the part of a cent (103.125), then two more safe pumps before the pin
    expect(out.state.result).toMatchObject({ outcome: 'cashout', steps: 1, payout: 104, ahead: 2 });
  });
});

describe('snakes', () => {
  it('has the squares of two dice, the ends the same, and more snakes on each board', () => {
    expect(ring.BOARDS.map(ring.snakesOn)).toEqual([1, 3, 5, 7, 9]);
    for (const b of ring.BOARDS) {
      const row = ring.FACTORS[b];
      expect(row).toHaveLength(11);
      expect([...row].reverse()).toEqual([...row]);
      expect(row[5]).toBe(0);
      expect(ring.SQUARES.reduce((n, s) => n + ring.ways(s) * ring.factorOf(b, s), 0)).toBe(3_600);
    }
    expect(ring.SQUARES.reduce((n, s) => n + ring.ways(s), 0)).toBe(36);
    expect(ring.safeChance('easy')).toBeCloseTo(30 / 36, 14);
    expect(ring.safeChance('master')).toBeCloseTo(2 / 36, 14);
  });

  it('multiplies by the square, loses to a snake, and ends at the fifth roll', () => {
    const roll = (...dice: number[]) => {
      const sim = new TableSim(snakes, queuedRng([...dice.map((d) => d - 1), 0]), 'solo', [{ seat: 0, stack: 10_000 }]);
      sim.act(0, { type: 'bet', amount: 100, difficulty: 'easy' });
      for (let i = 0; i < dice.length / 2; i++) sim.act(0, { type: 'step' });
      return sim.state;
    };
    expect(roll(1, 1)).toMatchObject({ phase: 'playing', path: [11] });
    expect(ring.multiplier('easy', [11])).toBe(198);
    expect(ring.multiplier('easy', [11, 21])).toBeCloseTo(277.2, 9);
    expect(roll(1, 1, 3, 4)).toMatchObject({ phase: 'over', path: [11, 34], result: { outcome: 'bust', steps: 1, payout: 0 } });
    expect(roll(1, 1, 1, 1, 1, 1, 1, 1, 1, 1)).toMatchObject({ phase: 'over', result: { outcome: 'top', steps: 5, mult: 99 * 32, payout: 3_168 } });
  });
});

describe('rock paper scissors', () => {
  it('knows what beats what', () => {
    const [rock, paper, scissors] = [0, 1, 2];
    expect([hands.beats(paper, rock), hands.beats(scissors, paper), hands.beats(rock, scissors)]).toEqual([1, 1, 1]);
    expect([hands.beats(rock, paper), hands.beats(paper, scissors), hands.beats(scissors, rock)]).toEqual([-1, -1, -1]);
    for (const h of [0, 1, 2]) expect(hands.beats(h, h)).toBe(0);
    for (const h of [0, 1, 2] as const) expect([0, 1, 2].map((x) => hands.beats(h, x)).sort()).toEqual([-1, 0, 1]);
  });

  it('doubles on a win, waits on a draw, and pays itself at twenty', () => {
    const play = (choices: number[], house: number[], cash = false) => {
      const sim = new TableSim(rps, queuedRng(house), 'solo', [{ seat: 0, stack: 10_000 }]);
      sim.act(0, { type: 'bet', amount: 100 });
      for (const choice of choices) sim.act(0, { type: 'step', choice });
      if (cash) sim.act(0, { type: 'cashout' });
      return sim.state;
    };
    // paper on rock, rock on rock, scissors on paper
    expect(play([1, 0, 2], [0, 0, 1], true)).toMatchObject({ path: [10, 0, 21], result: { outcome: 'cashout', steps: 2, mult: 396, payout: 396 } });
    expect(play([1, 1], [0, 2])).toMatchObject({ result: { outcome: 'bust', steps: 1, payout: 0 } });
    expect(play(Array(20).fill(1), Array(20).fill(0))).toMatchObject({ phase: 'over', result: { outcome: 'top', steps: 20, payout: 99 * 2 ** 20 } });
    // a draw alone has won nothing to take
    const sim = new TableSim(rps, queuedRng([0]), 'solo', [{ seat: 0, stack: 10_000 }]);
    sim.act(0, { type: 'bet', amount: 100 });
    sim.act(0, { type: 'step', choice: 0 });
    expect(sim.state.phase).toBe('playing');
    expect(refusal(() => sim.act(0, { type: 'cashout' }))).not.toBe('');
  });
});
