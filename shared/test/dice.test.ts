import { describe, it, expect } from 'vitest';
import { GRID, MIN_CHANCE, MAX_CHANCE, drawRoll, winCount, targetFor, isTarget, wins, worth, winPayout, multiplierOf } from '../src/games/dice/rules.ts';
import { engine, RECENT, type DiceState, type DiceAction, type DiceView, type RollEvent } from '../src/games/dice/engine.ts';
import type { EngineCtx } from '../src/engine.ts';
import { isRefusal } from '../src/engine.ts';
import type { Rng } from '../src/rng.ts';
import { TableSim } from './helpers/table-sim.ts';
import { seededRng } from './helpers/seeded.ts';

type Sim = TableSim<DiceState, DiceAction, DiceView>;

/** An Rng whose next draw is `x`; randInt(10000) keeps any x below its rejection limit as x % 10000. */
function forced(x: number): Rng {
  return { next32: () => x };
}

function solo(stack = 1_000_000, rng: Rng = seededRng(21)): Sim {
  return new TableSim(engine, rng, 'solo', [{ seat: 0, stack }]);
}

function ctxWith(rng: Rng, stack = 1_000_000_000): EngineCtx {
  return { rng, now: 0, mode: 'solo', started: true, seats: [{ seat: 0, accountId: 1, name: 'P0', stack, connected: true, ready: false }] };
}

describe('dice targets', () => {
  it('counts the winning rolls: above the target for Over, below it for Under', () => {
    expect(winCount(4950, false)).toBe(4950);
    expect(winCount(5049, true)).toBe(4950);
    expect(targetFor(4950, true)).toBe(5049);
    expect(targetFor(4950, false)).toBe(4950);
    const bad: number[] = [];
    for (let c = MIN_CHANCE; c <= MAX_CHANCE; c++) {
      if (winCount(targetFor(c, true), true) !== c || winCount(targetFor(c, false), false) !== c) bad.push(c);
    }
    expect(bad).toEqual([]);
  });

  it('takes chances from 0.01% to 98% on either side, and nothing outside', () => {
    expect(isTarget(1, false)).toBe(true);
    expect(isTarget(9800, false)).toBe(true);
    expect(isTarget(0, false)).toBe(false);
    expect(isTarget(9801, false)).toBe(false);
    expect(isTarget(9998, true)).toBe(true);
    expect(isTarget(199, true)).toBe(true);
    expect(isTarget(9999, true)).toBe(false);
    expect(isTarget(198, true)).toBe(false);
    expect(isTarget(50.5, true)).toBe(false);
    expect(isTarget('5000', true)).toBe(false);
  });

  it('never pays a roll equal to the target', () => {
    expect(wins(5000, 5000, true)).toBe(false);
    expect(wins(5000, 5000, false)).toBe(false);
    expect(wins(5001, 5000, true)).toBe(true);
    expect(wins(4999, 5000, false)).toBe(true);
  });

  it('draws a roll uniformly from 0.00 to 99.99', () => {
    expect(drawRoll(forced(0))).toBe(0);
    expect(drawRoll(forced(9_999))).toBe(9_999);
    expect(drawRoll(forced(10_000))).toBe(0);
    expect(drawRoll(forced(4_294_959_999))).toBe(9_999);
  });
});

describe('dice payouts', () => {
  const low = () => forced(0);
  const high = () => forced(2 ** 32 - 1);

  it('pays bet · 9900 / chance: the whole cents, and one more when the part left over comes up', () => {
    const bad: string[] = [];
    for (let c = MIN_CHANCE; c <= MAX_CHANCE; c++) {
      for (const bet of [100, 300, 700, 10_000, 99_900, 100_000]) {
        const due = BigInt(bet) * 9900n;
        const whole = due / BigInt(c);
        const part = due % BigInt(c) > 0n ? 1n : 0n;
        if (BigInt(winPayout(bet, c, high())) !== whole || BigInt(winPayout(bet, c, low())) !== whole + part) bad.push(`${bet} at ${c}`);
      }
    }
    expect(bad).toEqual([]);
    expect(winPayout(100, 4950, high())).toBe(200);
    expect(winPayout(100, 1, low())).toBe(990_000);
    // $1 at 70% is worth 141.428... cents
    expect([winPayout(100, 7000, high()), winPayout(100, 7000, low())]).toEqual([141, 142]);
    expect(multiplierOf(4950)).toBe(2);
    expect(multiplierOf(9800)).toBeCloseTo(1.0102, 4);
  });

  it('never pays a win back less than its stake (98% pays 1.0102x)', () => {
    let least = Infinity;
    for (let c = MIN_CHANCE; c <= MAX_CHANCE; c++) least = Math.min(least, winPayout(100, c, high()));
    expect(least).toBe(101);
  });
});

describe('dice returns (exact)', () => {
  it('returns 99%: every roll of every target on both sides, at $1', () => {
    // All 10,000 rolls against all 19,600 targets (9,800 chances on each side) with the same
    // rule functions the engine settles with: rolls won × what a win is worth is 99 cents a dollar.
    const bad: string[] = [];
    // A local binding: the test runner reaches imports through getters, too slow for 196M calls.
    const won = wins;
    for (const over of [false, true]) {
      for (let c = MIN_CHANCE; c <= MAX_CHANCE; c++) {
        const target = targetFor(c, over);
        let wonRolls = 0;
        for (let roll = 0; roll < GRID; roll++) if (won(roll, target, over)) wonRolls++;
        const w = worth(100, c);
        if (wonRolls !== c || BigInt(wonRolls) * w.num !== 99n * BigInt(GRID) * w.den) bad.push(`${over ? 'over' : 'under'} ${target}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('settles through the engine over all 10,000 rolls for a spread of targets and bets', () => {
    const state = engine.create(engine.config('', 'solo'), ctxWith(forced(0)));
    const cases: [number, boolean, number][] = [
      [4950, false, 100], [5049, true, 100], [7000, false, 100], [290, true, 100], [1, false, 100],
      [9998, true, 100], [9800, false, 700], [3333, false, 1_300], [6000, true, 25_000], [199, true, 100_000],
    ];
    for (const [target, over, bet] of cases) {
      const c = winCount(target, over);
      const w = worth(bet, c);
      const whole = Number(w.num / w.den);
      const most = w.num % w.den === 0n ? whole : whole + 1;
      let won = 0;
      for (let roll = 0; roll < GRID; roll++) {
        const step = engine.act(state, 0, { type: 'roll', bet, target, over }, ctxWith(forced(roll)));
        if (isRefusal(step)) throw new Error(step.msg);
        const ev = step.events[0] as unknown as RollEvent;
        if (ev.roll !== roll || ev.win !== wins(roll, target, over) || ev.chance !== c) throw new Error(`roll ${roll} settled wrong`);
        if (ev.win ? ev.payout < whole || ev.payout > most : ev.payout !== 0) throw new Error(`roll ${roll} paid ${ev.payout}`);
        if (ev.win) won++;
      }
      // rolls won × worth, over 10,000 rolls of the bet: exactly 99%
      expect(BigInt(won) * w.num * 100n).toBe(99n * BigInt(GRID) * BigInt(bet) * w.den);
    }
  });
});

describe('dice engine', () => {
  it('takes the bet and pays a win in one step', () => {
    const sim = solo(10_000, forced(12));
    sim.act(0, { type: 'roll', bet: 500, target: 4950, over: false });
    const ev = sim.lastEvents[0] as RollEvent;
    expect(ev).toMatchObject({ type: 'roll', seat: 0, round: 1, bet: 500, target: 4950, over: false, chance: 4950, roll: 12, win: true, payout: 1_000 });
    expect(ev.stack).toBe(10_000 - 500 + 1_000);
    expect(sim.stack(0)).toBe(ev.stack);
    expect(sim.rounds).toEqual([{ seat: 0, wagered: 500, returned: 1_000 }]);
  });

  it('takes the bet on a loss and pays nothing', () => {
    const sim = solo(10_000, forced(4950));
    sim.act(0, { type: 'roll', bet: 500, target: 4950, over: false });
    const ev = sim.lastEvents[0] as RollEvent;
    expect(ev.win).toBe(false);
    expect(ev.payout).toBe(0);
    expect(sim.stack(0)).toBe(9_500);
    expect(sim.rounds).toEqual([{ seat: 0, wagered: 500, returned: 0 }]);
  });

  it('keeps the last rolls newest first', () => {
    const sim = solo();
    for (let i = 0; i < RECENT + 3; i++) sim.act(0, { type: 'roll', bet: 100, target: 5049, over: true });
    const v = sim.view(0);
    expect(v.recent).toHaveLength(RECENT);
    expect(v.recent[0]!.round).toBe(RECENT + 3);
  });

  it('refuses bad targets, bets off the limits or the dollar, and bets beyond the stack', () => {
    const sim = solo(5_000);
    const refused = (a: object) => sim.act(0, { type: 'roll', bet: 100, target: 4950, over: false, ...a }, { allowRefusal: true }).refused;
    expect(refused({ target: 9801 })).toBe('BAD_REQUEST');
    expect(refused({ target: 0 })).toBe('BAD_REQUEST');
    expect(refused({ target: 198, over: true })).toBe('BAD_REQUEST');
    expect(refused({ target: 9999, over: true })).toBe('BAD_REQUEST');
    expect(refused({ bet: 0 })).toBe('LIMIT');
    expect(refused({ bet: 250 })).toBe('LIMIT');
    expect(refused({ bet: 100_100 })).toBe('LIMIT');
    expect(refused({ bet: 5_100 })).toBe('NOT_ENOUGH_CHIPS');
    expect(sim.rounds).toHaveLength(0);
  });

  it('parses only well-formed rolls', () => {
    expect(engine.parseAction({ type: 'roll', bet: 100, target: 4950, over: false })).toEqual({ type: 'roll', bet: 100, target: 4950, over: false });
    expect(engine.parseAction({ type: 'roll', bet: 100, target: 49.5, over: false })).toBeNull();
    expect(engine.parseAction({ type: 'roll', bet: 100, target: 4950, over: 'yes' })).toBeNull();
    expect(engine.parseAction({ type: 'roll', bet: 100, target: 4950 })).toBeNull();
    expect(engine.parseAction({ type: 'bet', bet: 100, target: 4950, over: false })).toBeNull();
  });

  it('never leaves chips on the table and never mutates its input', () => {
    const sim = solo();
    const frozen = sim.state;
    const before = structuredClone(frozen);
    sim.act(0, { type: 'roll', bet: 100, target: 4950, over: false });
    expect(frozen).toEqual(before);
    expect(engine.liveBets(sim.state, 0)).toBe(0);
    expect(engine.tick(sim.state, sim.ctx())).toBeNull();
  });
});
