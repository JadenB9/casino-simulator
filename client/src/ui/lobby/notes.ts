// The line under "Single player" in the station panel: how a table of your own runs, in the
// player's words. Every multiplayer game has its own, since "deal" means nothing at a wheel.

import type { GameId } from '../../../../shared/src/engine.ts';

const SOLO_NOTE: Partial<Record<GameId, string>> = {
  blackjack: 'You and the dealer. Deal when you are ready.',
  baccarat: 'You and the dealer. Deal when you are ready.',
  threecard: 'You and the dealer. Deal when you are ready.',
  war: 'You and the dealer. Deal when you are ready.',
  roulette: 'You and the croupier. Spin when you are ready.',
  craps: 'You and the stickman. Roll when you are ready.',
  holdem: 'You against bots, each one marked as a bot.',
  bigsix: 'You and the dealer. Spin when you are ready.',
  sicbo: 'You and the dealer. Shake when you are ready.',
  banditwheel: 'You and the wheel. Spin when you are ready, or it spins when the clock runs out.',
  crash: 'Rounds of your own, one after another: bet in the window, cash out before it crashes.',
  letitride: 'You and the dealer. Deal when you are ready.',
  paigow: 'You and the dealer. Deal when you are ready.',
  bingo: 'Games of your own, one after another: buy cards, then the balls are called.',
};

/** 2.0: the same with bots at the table: who's there, and that nobody hurries you. */
const COMPANY_NOTE: Partial<Record<GameId, string>> = {
  banditwheel: 'You and a few bots at one wheel. It spins when the clock runs out.',
  crash: 'You and a few bots on the same rocket, round after round.',
  bingo: 'You and a few bots in one hall, game after game.',
  craps: 'You and a few bots, taking turns with the dice.',
};

export function companyNote(game: GameId): string {
  return COMPANY_NOTE[game] ?? 'You and a few bots at one table. It waits for you.';
}

export function soloNote(game: GameId): string {
  return SOLO_NOTE[game] ?? 'You and the dealer. Deal when you are ready.';
}
