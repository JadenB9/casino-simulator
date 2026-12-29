// Crossing's table: the shared round (climb.ts) over a road.

import { climbEngine } from '../climb.ts';
import { crossing } from './rules.ts';

export const engine = climbEngine({
  id: 'crossing',
  options: { tokens: crossing.total },
  ...crossing.rules,
  words: { playing: 'Finish this crossing first: step on or cash out.', bet: 'Place a bet to start a crossing.', early: 'Cross the first lane before cashing out.' },
});
