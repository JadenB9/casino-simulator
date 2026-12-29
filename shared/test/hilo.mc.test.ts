import { describe, it, expect } from 'vitest';
import { drawCard, winCount, wins, payoutFor, rankOfCard, likelierGuess as likelier } from '../src/games/hilo/rules.ts';
import { engine, type HiloAction, type HiloState, type HiloView } from '../src/games/hilo/engine.ts';
import { TableSim } from './helpers/table-sim.ts';
import { Tally, mcRng, mcRounds } from './helpers/stats.ts';

declare const console: { log(...args: unknown[]): void };

// One trial = one round: guess the likelier side (higher on a tie) until n right guesses, then
// cash out. Cards come from drawCard, the engine's own draw; the payout is payoutFor, the
// engine's own, on a $1 bet. Published: exactly 99%, however many guesses (enumerated in
// hilo.test.ts; docs/rules/online-games.md §7.3).

const EDGE = 0.01;

describe('hi-lo (Monte Carlo)', () => {
  it('lands within 3 SE of the exact return for one, two and three guesses', () => {
    const n = mcRounds(10_000_000);
    for (const guesses of [1, 2, 3]) {
      const rng = mcRng(20260929 + guesses);
      const t = new Tally();
      for (let i = 0; i < n; i++) {
        let r = rankOfCard(drawCard(rng));
        const counts: number[] = [];
        while (counts.length < guesses) {
          const g = likelier(r);
          const next = rankOfCard(drawCard(rng));
          if (!wins(r, g, next)) break;
          counts.push(winCount(r, g));
          r = next;
        }
        t.add(counts.length === guesses ? payoutFor(100, counts, rng) / 100 - 1 : -1);
      }
      console.log(t.summary(`hi-lo likelier side, cash out after ${guesses} right guess${guesses > 1 ? 'es' : ''}`, EDGE));
      expect(Math.abs(t.edge - EDGE)).toBeLessThanOrEqual(3 * t.se);
    }
  });

  it('matches through the whole engine (bet, guesses, skips, cash out, chip moves)', () => {
    const n = mcRounds(100_000);
    const sim = new TableSim<HiloState, HiloAction, HiloView>(engine, mcRng(20260933), 'solo', [{ seat: 0, stack: 1e12 }]);
    const t = new Tally();
    for (let i = 0; i < n; i++) {
      const before = sim.stack(0);
      sim.act(0, { type: 'bet', amount: 100 });
      // a skip now and then changes nothing: the next card is as random as the last
      if (i % 3 === 0) sim.act(0, { type: 'skip' });
      while (sim.state.phase === 'playing' && sim.state.counts.length < 2) sim.act(0, { type: 'guess', dir: likelier(rankOfCard(sim.state.card)) });
      if (sim.state.phase === 'playing') sim.act(0, { type: 'cashout' });
      t.add((sim.stack(0) - before) / 100);
    }
    expect(sim.rounds).toHaveLength(n);
    console.log(t.summary('hi-lo engine, likelier side, cash out after 2', EDGE));
    expect(Math.abs(t.edge - EDGE)).toBeLessThanOrEqual(3 * t.se);
  });
});
