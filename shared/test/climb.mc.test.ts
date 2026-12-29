import { describe, it, expect } from 'vitest';
import type { GameEngine } from '../src/engine.ts';
import type { ClimbAction, ClimbOpts, ClimbState, ClimbView } from '../src/games/climb.ts';
import { engine as crossing } from '../src/games/crossing/engine.ts';
import { engine as pump } from '../src/games/pump/engine.ts';
import { engine as snakes } from '../src/games/snakes/engine.ts';
import { engine as rps } from '../src/games/rps/engine.ts';
import { TableSim } from './helpers/table-sim.ts';
import { Tally, mcRng, mcRounds } from './helpers/stats.ts';

// shared/ compiles without DOM or Node types; the test runner provides console.
declare const console: { log(...args: unknown[]): void };

// One trial = one round through the whole engine on a $1 bet: bet, steps until the number won in
// the plan, cash out, chip moves. Published: exactly 99% at every stop of every setting
// (docs/rules/online-games.md §13 to §16).

type Any = GameEngine<ClimbState<ClimbOpts>, ClimbAction<ClimbOpts>, ClimbView<ClimbOpts>>;
const PLANS: [string, unknown, Record<string, unknown>, number][] = [
  ['crossing', crossing, { difficulty: 'easy' }, 5],
  ['crossing', crossing, { difficulty: 'medium' }, 4],
  ['crossing', crossing, { difficulty: 'hard' }, 3],
  ['crossing', crossing, { difficulty: 'expert' }, 2],
  ['pump', pump, { difficulty: 'easy' }, 6],
  ['pump', pump, { difficulty: 'medium' }, 4],
  ['pump', pump, { difficulty: 'hard' }, 3],
  ['pump', pump, { difficulty: 'expert' }, 2],
  ['snakes', snakes, { difficulty: 'easy' }, 3],
  ['snakes', snakes, { difficulty: 'medium' }, 2],
  ['snakes', snakes, { difficulty: 'hard' }, 2],
  ['snakes', snakes, { difficulty: 'expert' }, 1],
  ['snakes', snakes, { difficulty: 'master' }, 1],
  ['rps', rps, {}, 1],
  ['rps', rps, {}, 3],
];
const EDGE = 0.01;

describe('crossing, pump, snakes and rock paper scissors (Monte Carlo)', () => {
  it.each(PLANS.map((p, i) => [...p, i] as const))('%s %#: lands within 3 SE of 99%', (name, engine, opts, stop, i) => {
    const n = mcRounds(200_000);
    const sim = new TableSim<ClimbState<ClimbOpts>, ClimbAction<ClimbOpts>, ClimbView<ClimbOpts>>(engine as Any, mcRng(20261229 + i), 'solo', [{ seat: 0, stack: 1e12 }]);
    const t = new Tally();
    for (let k = 0; k < n; k++) {
      const before = sim.stack(0);
      sim.act(0, { type: 'bet', amount: 100, ...opts });
      for (let won = 0; sim.state.phase === 'playing'; ) {
        if (won >= stop) sim.act(0, { type: 'cashout' });
        else {
          sim.act(0, { type: 'step', choice: k % 3 });
          const mark = sim.state.path.at(-1)!;
          if (name !== 'rps' || Math.floor(mark / 10) !== mark % 10) won++;
        }
      }
      t.add((sim.stack(0) - before) / 100);
      sim.rounds.length = 0;
    }
    console.log(t.summary(`${name} ${String(opts.difficulty ?? '')} stopping at ${stop}`, EDGE));
    expect(Math.abs(t.edge - EDGE)).toBeLessThanOrEqual(3 * t.se);
  });
});
