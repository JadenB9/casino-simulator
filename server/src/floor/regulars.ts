// 2.0: the bots out on the floor. Every few minutes one of the regulars (shared/src/bots) asks a
// player who is walking about whether they'd like to join its table: the same card a friend's
// invite makes (invites.ts), from a name that ends in "(bot)". The table itself is only opened if
// they say yes, with that bot and two more already sitting at it.
//
// There is no clock behind this: the floor sleeps when nobody moves, and someone who isn't doing
// anything isn't asked. It is looked at when a player's own message comes in, and kept in memory:
// after a sleep the wait simply starts again.

import type { GameId } from '../../../shared/src/engine.ts';
import { CATALOG } from '../../../shared/src/games/catalog.ts';
import { REGULARS, botId } from '../../../shared/src/bots/who.ts';
import { type Rng, pick, randInt } from '../../../shared/src/rng.ts';

/** The games a bot asks you over to: the ones with tables out on the casino floor. */
export const ASK_GAMES: readonly GameId[] = ['blackjack', 'roulette', 'baccarat', 'craps', 'holdem', 'threecard', 'war', 'sicbo'];
/** After walking in, the first one waits this long at least, and at most twice as long. */
export const FIRST_ASK_MS = 80_000;
/** Between one and the next: this to twice this, and longer after each one left unanswered. */
export const ASK_EVERY_MS = 4 * 60_000;
/** Someone busy (at a table, in a car, in a queue of invites) is looked at again after this. */
const LATER_MS = 20_000;
/** How many bots sit at the table you join. */
export const ASK_BOTS = 3;

export interface RegularsDeps {
  rng: Rng;
  /** Out on the casino floor, on foot, not sitting anywhere and free to go. */
  free(accountId: number): boolean;
  /** Put the card up (invites.ts); false when they aren't taking invites now. */
  ask(accountId: number, from: number, game: GameId, now: number): boolean;
}

export class FloorRegulars {
  private readonly next = new Map<number, { at: number; unanswered: number }>();

  constructor(private readonly deps: RegularsDeps) {}

  /** A player did something: is it time one of the regulars came over? */
  saw(accountId: number, now: number): void {
    let n = this.next.get(accountId);
    if (!n) {
      // (people who went home hours ago)
      if (this.next.size > 500) for (const [id, was] of this.next) if (was.at < now - 3_600_000) this.next.delete(id);
      this.next.set(accountId, (n = { at: now + FIRST_ASK_MS + randInt(this.deps.rng, FIRST_ASK_MS), unanswered: 0 }));
      return;
    }
    if (now < n.at) return;
    n.at = now + LATER_MS;
    if (!this.deps.free(accountId)) return;
    const game = pick(this.deps.rng, ASK_GAMES);
    if (!this.deps.ask(accountId, botId(randInt(this.deps.rng, REGULARS.length)), game, now)) return;
    n.unanswered++;
    n.at = now + (ASK_EVERY_MS + randInt(this.deps.rng, ASK_EVERY_MS)) * n.unanswered;
  }

  /** They joined one: the next isn't kept waiting any longer than the first was. */
  joined(accountId: number): void {
    const n = this.next.get(accountId);
    if (n) n.unanswered = 0;
  }
}

/** Who else sits at that bot's table: always the same for one table, so asking twice makes one. */
export function tableBots(host: number, game: GameId): number[] {
  const n = Math.min(ASK_BOTS, CATALOG[game].seats.max - 2);
  const first = -host - 1;
  return Array.from({ length: n }, (_, i) => botId((first + i * 7) % REGULARS.length));
}
