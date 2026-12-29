// Rock Paper Scissors' table: the shared round (climb.ts) over throws, where a draw changes nothing.

import { randInt } from '../../rng.ts';
import { climbEngine } from '../climb.ts';
import { MAX_THROWS, MAX_WINS, beats, isHand, markOf, multOf, winsIn, worth } from './rules.ts';

export const engine = climbEngine<Record<string, never>>({
  id: 'rps',
  options: { maxWins: MAX_WINS },
  first: {},
  readOpts: () => ({}),
  readChoice: (raw) => (isHand(raw.choice) ? raw.choice : null),
  draw(_o, _path, choice, rng) {
    const house = randInt(rng, 3);
    return { mark: markOf(choice, house), safe: beats(choice, house) >= 0 };
  },
  mult: (_o, path) => (path.length === 0 ? 0 : multOf(winsIn(path))),
  worth: (bet, _o, path) => worth(bet, winsIn(path)),
  won: winsIn,
  done: (_o, path) => winsIn(path) >= MAX_WINS || path.length >= MAX_THROWS,
  words: { playing: 'Finish this round first: throw again or cash out.', bet: 'Place a bet to play a hand.', early: 'Win a hand before cashing out.' },
});
