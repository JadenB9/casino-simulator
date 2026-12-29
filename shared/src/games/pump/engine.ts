// Pump's table: the shared round (climb.ts) over a balloon.

import { climbEngine } from '../climb.ts';
import { pump } from './rules.ts';

export const engine = climbEngine({
  id: 'pump',
  options: { tokens: pump.total },
  ...pump.rules,
  words: { playing: 'This balloon is still up: pump or cash out.', bet: 'Place a bet to start a balloon.', early: 'Pump once before cashing out.' },
});
