// Snakes' table: the shared round (climb.ts) over the board of eleven squares.

import { climbEngine } from '../climb.ts';
import { MAX_ROLLS, factorOf, isBoard, multiplier, roll, sumOf, worth, type Board } from './rules.ts';

export const engine = climbEngine<{ difficulty: Board }>({
  id: 'snakes',
  options: { rolls: MAX_ROLLS },
  first: { difficulty: 'easy' },
  readOpts: (raw) => (isBoard(raw.difficulty) ? { difficulty: raw.difficulty } : null),
  readChoice: () => 0,
  draw(o, _path, _choice, rng) {
    const mark = roll(rng);
    return { mark, safe: factorOf(o.difficulty, sumOf(mark)) > 0 };
  },
  mult: (o, path) => multiplier(o.difficulty, path),
  worth: (bet, o, path) => worth(bet, o.difficulty, path),
  done: (_o, path) => path.length >= MAX_ROLLS,
  words: { playing: 'Finish this round first: roll on or cash out.', bet: 'Place a bet to roll.', early: 'Roll once before cashing out.' },
});
