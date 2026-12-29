import { describe, it, expect } from 'vitest';
import { RANKS, MAX_MULT, MAX_SKIPS, winCount, wins, guessLabel, exact, payMult, worth, guessAllowed, likelierGuess, drawCard, type Guess } from '../src/games/hilo/rules.ts';
import { engine, type HiloAction, type HiloState, type HiloView } from '../src/games/hilo/engine.ts';
import { newDeck, rankNumber } from '../src/cards.ts';
import type { Rng } from '../src/rng.ts';
import { TableSim } from './helpers/table-sim.ts';
import { seededRng } from './helpers/seeded.ts';
import { chiSquareUniform } from './helpers/stats.ts';
import { queuedRng } from './online-rng.ts';

type Sim = TableSim<HiloState, HiloAction, HiloView>;
const DECK = newDeck();
const ranks = Array.from({ length: RANKS }, (_, i) => i + 1);

/** A generator whose next draws can be queued (a card is DECK[x % 52]), then a seeded stream. */
function steerable(seed = 4) {
  const base = seededRng(seed);
  const queue: number[] = [];
  const rng: Rng = { next32: () => (queue.length ? queue.shift()! : base.next32()) };
  return { rng, next: (...cards: string[]) => queue.push(...cards.map((c) => DECK.indexOf(c as never))) };
}

function solo(first: string, stack = 100_000): { sim: Sim; next: (...cards: string[]) => void } {
  const { rng, next } = steerable();
  next(first);
  return { sim: new TableSim(engine, rng, 'solo', [{ seat: 0, stack }]), next };
}

describe('hi-lo rules', () => {
  it("offers Stake's buttons: higher or same / lower or same, strictly higher and same on an ace, same and strictly lower on a king", () => {
    expect([guessLabel(1, 'hi'), guessLabel(1, 'lo')]).toEqual(['Higher', 'Same']);
    expect([guessLabel(13, 'hi'), guessLabel(13, 'lo')]).toEqual(['Same', 'Lower']);
    for (let r = 2; r <= 12; r++) expect([guessLabel(r, 'hi'), guessLabel(r, 'lo')]).toEqual(['Higher or same', 'Lower or same']);
  });

  it('counts the winning ranks of every guess on every card, and neither button is ever certain', () => {
    for (const r of ranks) {
      for (const g of ['hi', 'lo'] as Guess[]) {
        const n = ranks.filter((next) => wins(r, g, next)).length;
        expect(n).toBe(winCount(r, g));
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(12);
      }
    }
    // Stake's percentages: an ace is 12/13 higher and 1/13 same, a 7 is 7/13 either way
    expect([winCount(1, 'hi'), winCount(1, 'lo')]).toEqual([12, 1]);
    expect([winCount(7, 'hi'), winCount(7, 'lo')]).toEqual([7, 7]);
    expect([winCount(2, 'hi'), winCount(2, 'lo')]).toEqual([12, 2]);
    expect([winCount(13, 'hi'), winCount(13, 'lo')]).toEqual([1, 12]);
    expect(wins(1, 'hi', 1)).toBe(false);
    expect(wins(13, 'lo', 13)).toBe(false);
    expect(wins(13, 'hi', 13)).toBe(true);
  });

  it('takes 1% off the bet once, then multiplies by 13 / count per win, to the last digit', () => {
    expect(payMult([])).toBe(0);
    expect([1, 3, 9, 11].map((c) => payMult([c]))).toEqual([1_287, 429, 143, 117]);
    expect(payMult([7])).toBeCloseTo(183.857142, 5);
    // 0.99 × 13/12 × 13/12
    expect(payMult([12, 12])).toBeCloseTo(116.1875, 9);
    // 0.99 × 13/7 × 13/10 = 2.39014...: the second guess costs nothing more
    expect(payMult([7, 10])).toBeCloseTo(239.0142857, 6);
    const { num, den } = exact([7, 10]);
    expect(num * 100n * 70n).toBe(den * 99n * 169n);
  });

  it('a guess after the first is worth exactly what rides, whatever the card (exact)', () => {
    for (const r of ranks) {
      for (const g of ['hi', 'lo'] as Guess[]) {
        const c = winCount(r, g);
        // (count / 13) × (worth after it) = the worth before it
        const before = worth(100, [7, 3]);
        const after = worth(100, [7, 3, c]);
        expect(BigInt(c) * after.num * before.den).toBe(13n * before.num * after.den);
        // and the first takes 1% off the bet: (count / 13) × worth = 99 cents on the dollar
        const first = worth(100, [c]);
        expect(BigInt(c) * first.num).toBe(13n * 99n * first.den);
      }
    }
  });

  it('refuses a guess that would take the multiplier past 1,000,000×', () => {
    expect(MAX_MULT).toBe(100_000_000);
    // five "same" wins: 0.99 × 13^5 = 367,580×; a sixth same would be 4.8 million×
    expect(guessAllowed([1, 1, 1, 1, 1], 1)).toBe(false);
    expect(guessAllowed([1, 1, 1, 1, 1], 12)).toBe(true);
    expect(guessAllowed([], 1)).toBe(true);
  });

  it('knows the likelier side of every card, higher on a tie', () => {
    expect(ranks.map((r) => likelierGuess(r))).toEqual(['hi', 'hi', 'hi', 'hi', 'hi', 'hi', 'hi', 'lo', 'lo', 'lo', 'lo', 'lo', 'lo']);
  });

  it('draws every card of the deck equally often', () => {
    const rng = seededRng(12);
    const counts = new Array<number>(52).fill(0);
    for (let i = 0; i < 52_000; i++) counts[DECK.indexOf(drawCard(rng))]!++;
    // chi-square at p = 0.001 for 51 df
    expect(chiSquareUniform(counts)).toBeLessThan(87.97);
  });
});

describe('hi-lo engine', () => {
  it('starts on the face-up card, pays right guesses and cashes out at the product', () => {
    const { sim, next } = solo('7s');
    expect(sim.view(0).card).toBe('7s');
    sim.act(0, { type: 'bet', amount: 1_000 });
    expect(sim.stack(0)).toBe(99_000);
    expect(sim.view(0)).toMatchObject({ phase: 'playing', mult: 0, hi: { label: 'Higher or same', count: 7, mult: payMult([7]) }, lo: { count: 7 } });
    expect(sim.act(0, { type: 'cashout' }, { allowRefusal: true }).refused).toBe('WRONG_PHASE');
    next('Td');
    sim.act(0, { type: 'guess', dir: 'hi' });
    expect(sim.lastEvents).toEqual([{ type: 'guess', dir: 'hi', count: 7, card: 'Td', win: true, mult: payMult([7]) }]);
    next('4h');
    sim.act(0, { type: 'guess', dir: 'lo' });
    expect(sim.view(0).mult).toBe(payMult([7, 10]));
    sim.act(0, { type: 'cashout' });
    // $10 at 2.39014...× is $23.90 and a part of a cent
    const paid = sim.view(0).result!.payout;
    expect([2_390, 2_391]).toContain(paid);
    expect(sim.stack(0)).toBe(99_000 + paid);
    expect(sim.view(0).result).toEqual({ outcome: 'cashout', guesses: 2, mult: payMult([7, 10]), payout: paid });
    expect(sim.view(0).trail.map((t) => [t.card, t.how, t.win, t.mult])).toEqual([
      ['7s', 'start', true, 0],
      ['Td', 'hi', true, payMult([7])],
      ['4h', 'lo', true, payMult([7, 10])],
    ]);
    expect(sim.rounds).toEqual([{ seat: 0, wagered: 1_000, returned: paid }]);
  });

  it('a wrong guess loses the bet; the card it lost on starts the next round', () => {
    const { sim, next } = solo('As');
    sim.act(0, { type: 'bet', amount: 500 });
    expect(sim.view(0).hi).toMatchObject({ label: 'Higher', count: 12 });
    next('Ac');
    sim.act(0, { type: 'guess', dir: 'hi' });
    expect(sim.view(0)).toMatchObject({ phase: 'over', card: 'Ac', result: { outcome: 'bust', guesses: 0, mult: 0, payout: 0 } });
    expect(sim.stack(0)).toBe(99_500);
    expect(sim.rounds).toEqual([{ seat: 0, wagered: 500, returned: 0 }]);
    sim.act(0, { type: 'bet', amount: 500 });
    expect(sim.view(0).trail[0]!.card).toBe('Ac');
  });

  it('skips for free between rounds and during one, keeping the multiplier', () => {
    const { sim, next } = solo('7s');
    next('Kh');
    sim.act(0, { type: 'skip' });
    expect(sim.view(0)).toMatchObject({ phase: 'idle', card: 'Kh', hi: { label: 'Same', count: 1 }, lo: { label: 'Lower', count: 12 } });
    expect(sim.stack(0)).toBe(100_000);
    sim.act(0, { type: 'bet', amount: 1_000 });
    next('2c');
    sim.act(0, { type: 'guess', dir: 'lo' });
    next('9d');
    sim.act(0, { type: 'skip' });
    expect(sim.view(0)).toMatchObject({ card: '9d', mult: payMult([12]), skipsLeft: MAX_SKIPS - 1 });
    expect(sim.view(0).trail.at(-1)).toEqual({ card: '9d', how: 'skip', win: true, mult: payMult([12]) });
  });

  it('allows 52 skips in a round', () => {
    const { sim } = solo('7s');
    sim.act(0, { type: 'bet', amount: 100 });
    for (let i = 0; i < MAX_SKIPS; i++) sim.act(0, { type: 'skip' });
    expect(sim.act(0, { type: 'skip' }, { allowRefusal: true }).refused).toBe('LIMIT');
  });

  it('keeps no next card anywhere: it is drawn when the guess is made', () => {
    const { sim } = solo('7s');
    sim.act(0, { type: 'bet', amount: 100 });
    const before = JSON.stringify(sim.state);
    // the state holds the face-up card and the trail, nothing ahead of them
    expect(Object.keys(sim.state).sort()).toEqual(['bet', 'card', 'cfg', 'counts', 'phase', 'result', 'round', 'seat', 'skips', 'trail']);
    expect(before).toContain('"card":"7s"');
    expect(sim.view(null).card).toBe('7s');
  });

  it('refuses what the rules do not allow', () => {
    const { sim } = solo('7s', 5_000);
    const refused = (a: unknown) => sim.act(0, a, { allowRefusal: true }).refused;
    expect(refused({ type: 'guess', dir: 'hi' })).toBe('WRONG_PHASE');
    expect(refused({ type: 'bet', amount: 50 })).toBe('LIMIT');
    expect(refused({ type: 'bet', amount: 10_000 })).toBe('NOT_ENOUGH_CHIPS');
    expect(engine.parseAction({ type: 'guess', dir: 'same' })).toBeNull();
    sim.act(0, { type: 'bet', amount: 100 });
    expect(refused({ type: 'bet', amount: 100 })).toBe('WRONG_PHASE');
  });

  it('standing up cashes out a right guess, or hands back an untouched bet', () => {
    const { sim, next } = solo('7s');
    sim.act(0, { type: 'bet', amount: 1_000 });
    sim.apply(engine.seatLeaving(sim.state, 0, sim.ctx()));
    expect(sim.stack(0)).toBe(100_000);
    expect(sim.rounds).toEqual([]);
    sim.act(0, { type: 'bet', amount: 1_000 });
    next('Qs');
    sim.act(0, { type: 'guess', dir: 'hi' });
    sim.apply(engine.seatLeaving(sim.state, 0, sim.ctx()));
    // $10 at 1.83857...×
    expect([99_000 + 1_838, 99_000 + 1_839]).toContain(sim.stack(0));
    expect(engine.liveBets(sim.state, 0)).toBe(0);
  });

  it('reads ranks ace low', () => {
    expect(rankNumber('As')).toBe(1);
    expect(rankNumber('Kd')).toBe(13);
  });
});

// ---------------------------------------------------------------------------------------------
// The exact return (docs/rules/online-games.md §7.3), proved by enumeration.

/** Exact return of "guess the likelier side n times, cash out after the n-th win", over all 13^(n+1) rank paths. */
function strategyReturn(n: number): { num: bigint; den: bigint } {
  let num = 0n;
  let den = 1n;
  const walk = (r: number, depth: number, counts: number[]) => {
    if (depth === n) {
      const w = worth(1, counts);
      num = num * w.den + w.num * den;
      den *= w.den;
      let [a, b] = [num, den];
      while (b) [a, b] = [b, a % b];
      num /= a;
      den /= a;
      return;
    }
    const g = likelierGuess(r);
    for (const next of ranks) if (wins(r, g, next)) walk(next, depth + 1, [...counts, winCount(r, g)]);
  };
  for (const r of ranks) walk(r, 0, []);
  return { num, den: den * 13n ** BigInt(n + 1) };
}

describe('hi-lo exact return', () => {
  it('guessing the likelier side and cashing out after one, two or three wins returns exactly 99%', () => {
    for (const n of [1, 2, 3]) {
      const got = strategyReturn(n);
      expect(got.num * 100n).toBe(got.den * 99n);
    }
  });

  it('the engine pays what each path is worth, over every path of ranks (one and two guesses, enumerated)', () => {
    // one card per rank stands for its four: every rank is 4 of the 52 cards
    const rep = ranks.map((r) => DECK.indexOf(`${'A23456789TJQK'[r - 1]}s` as never));
    for (const n of [1, 2]) {
      let num = 0n;
      let paths = 0n;
      // every path's worth over one bottom: 100 × (12!)^2 holds every product of counts
      const den = 100n * 479_001_600n ** 2n;
      const run = (draws: number[]) => {
        const rng = queuedRng([...draws]);
        const sim = new TableSim(engine, rng, 'solo', [{ seat: 0, stack: 1_000_000_000 }]);
        sim.act(0, { type: 'bet', amount: 100 });
        while (sim.state.phase === 'playing' && sim.state.counts.length < n) sim.act(0, { type: 'guess', dir: likelierGuess(rankNumber(sim.state.card)) });
        if (sim.state.phase === 'playing') sim.act(0, { type: 'cashout' });
        const { payout, outcome } = sim.view(0).result!;
        if (outcome === 'cashout') {
          const w = worth(100, sim.state.counts);
          const whole = w.num / w.den;
          const part = w.num % w.den;
          if (BigInt(payout) !== whole && !(part > 0n && BigInt(payout) === whole + 1n)) throw new Error(`paid ${payout}, due ${whole}`);
          num += (w.num * den) / w.den;
        } else if (payout !== 0) throw new Error('a bust paid');
        paths++;
      };
      const rec = (draws: number[]) => {
        if (draws.length === n + 1) return run(draws);
        for (const x of rep) rec([...draws, x]);
      };
      rec([]);
      // worth in cents on a $1 stake, over 13^(n+1) equally likely paths: 99 cents, exactly
      expect(paths).toBe(13n ** BigInt(n + 1));
      expect(num).toBe(99n * den * paths);
    }
  });
});
