// Pump as numbers (docs/rules/online-games.md §14): a balloon and a hand pump. Twenty-five tokens,
// 1, 3, 5 or 10 of them pins (Easy to Expert). Every pump draws one of the tokens left: a pin bursts
// the balloon, anything else blows it bigger. After k pumps it pays 0.99 × C(25, k) / C(25 − pins, k).

import { tokenRules } from '../climb.ts';

export const pump = tokenRules(25, { easy: 1, medium: 3, hard: 5, expert: 10 });
