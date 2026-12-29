// Crossing as numbers (docs/rules/online-games.md §13): a chicken, a road of up to 19 lanes, and a
// car that may be coming down each one. Twenty tokens stand for the road; 1, 3, 5 or 10 of them are
// cars (Easy to Expert). Every lane draws one of the tokens left, so the first lanes are the safest
// and each after them a little less so. Reaching lane k pays 0.99 × C(20, k) / C(20 − cars, k).

import { tokenRules } from '../climb.ts';

export const crossing = tokenRules(20, { easy: 1, medium: 3, hard: 5, expert: 10 });
