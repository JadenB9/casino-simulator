// The regulars at a table (shared/src/bots): when one sits down, when it plays, when it leaves.
//
// A bot is a member like anyone (table/host.ts), with a number below zero and the house's chips.
// It is only ever here for somebody: bots come once a player has chips on the table, play while
// one does, and go when the last one leaves. They give up a seat to anyone who wants it.
//
// Their moves run on one timer in memory rather than the table's alarm: a move a few seconds away
// isn't worth a storage write, and if the object is restarted meanwhile the next message or alarm
// simply plans it again. Everything a bot does goes through the same engine, checks and storage
// transaction as a player's move.

import type { GameId, TableConfig } from '../../../shared/src/engine.ts';
import type { Cents } from '../../../shared/src/money.ts';
import { type Rng, pick, randInt, randUnit } from '../../../shared/src/rng.ts';
import { REGULARS, botId, regularOf, type Regular } from '../../../shared/src/bots/who.ts';
import { botMove, buyInFor, pendingFor, showMs, thinkMs, usualBet, type BotMove, type BotSeat, type Pending } from '../../../shared/src/bots/play.ts';
import { regularMove, type HoldemState } from '../../../shared/src/games/holdem/engine.ts';

/** The most bots a table may be asked to have. */
export const MOST_BOTS = 8;
/** How fast it all goes (the tests turn it up). */
export const PACE = { scale: 1 };
/** With everyone's connection gone, how long the bots wait for them. */
const ALONE_MS = 20_000;
/** Between one line in the chat and the next, from all of a table's bots together. */
const QUIET_MS = 45_000;

/** A bot's place at the table, as the host stores it. */
export interface BotRow {
  account_id: number;
  seat: number | null;
  stack: Cents;
  live: Cents;
  ready: number;
  leaving: number;
  rounds: number;
}

/** What the table does for its bots. */
export interface BotHost {
  game(): GameId;
  config(): TableConfig;
  state(): unknown;
  view(seat: number): unknown;
  rng: Rng;
  /** How many bots this table should have (a player's choice). */
  wanted(): number;
  /** The bots at it now. */
  bots(): BotRow[];
  /** Seats a bot may take: free ones, less those kept for people. Below zero: some must go. */
  room(): number;
  /** Someone is here to play with: with chips on a table of their own, or looking on at a party's. */
  playing(): boolean;
  /** Someone is here for the bots to come over to. */
  here(): boolean;
  /** The people at this table have all dropped off (their seats are held for a while). */
  alone(): boolean;
  /** Put it in a seat with these chips. */
  sit(id: number, who: Regular, stack: Cents, now: number): void;
  /** Stand it up as soon as nothing of its is on the layout. */
  stand(row: BotRow, now: number): void;
  act(row: BotRow, action: unknown, now: number): boolean;
  ready(row: BotRow): void;
  /** A line in the table's chat, where there is one. */
  say(row: BotRow, text: string): void;
  /** After a bot has done something: run what's due and set the clocks. */
  settle(now: number): void;
}

const HELLOS = ['Evening, all.', 'Room for one more?', 'Is this seat lucky?', 'Deal me in.', 'Hope you warmed the cards up.', 'Good to see a friendly table.'];
const WINS = ['Would you look at that!', 'Drinks are on me.', 'About time.', "I'm never leaving this seat.", 'That one was for my landlord.', 'Told you. Lucky seat.'];
const LOSSES = ['Ouch.', 'There goes dinner.', "It's only house money. Literally.", "I'll get it back.", 'The table giveth...', 'Did anyone see that coming?'];
const BYES = ["That's me done. Good luck!", 'Quitting while I can still walk.', 'Off to the buffet.', 'Good game, everyone.'];

export class TableBots {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private timerAt = 0;
  private readonly plans = new Map<number, { key: string; at: number }>();
  private readonly units = new Map<number, Cents>();
  /** Rounds a bot stays for. */
  private readonly stays = new Map<number, number>();
  /** When the next one arrives. */
  private nextIn: number | null = null;
  /** Until when the table is still showing what happened. */
  private showing = 0;
  private aloneSince: number | null = null;
  private saidAt = 0;

  constructor(private readonly host: BotHost) {}

  /** What the table has just been told, so nobody plays a card before it has been seen. */
  shown(events: readonly { type: string }[], now: number): void {
    const ms = showMs(this.host.game(), events, now);
    if (ms > 0) this.showing = Math.max(this.showing, now) + ms * PACE.scale;
  }

  /** Everyone is out: forget the plans. */
  clear(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.plans.clear();
    this.nextIn = null;
    this.aloneSince = null;
  }

  /** Work out what comes next and set the timer for it. Called after anything happens here. */
  arm(now: number): void {
    const at = this.next(now);
    if (at === null) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      return;
    }
    if (this.timer && Math.abs(this.timerAt - at) < 20) return;
    if (this.timer) clearTimeout(this.timer);
    this.timerAt = at;
    this.timer = setTimeout(() => {
      this.timer = null;
      try {
        this.run(Date.now());
      } catch (err) {
        console.error('a bot failed', this.host.game(), err);
      }
    }, Math.max(5, at - now));
  }

  private next(now: number): number | null {
    const h = this.host;
    const bots = h.bots();
    const wanted = h.wanted();
    if (!bots.length && !wanted) return null;
    const { rng } = h;
    let at = Infinity;
    const playing = h.playing();
    if (!h.alone()) this.aloneSince = null;
    else if (bots.length) at = (this.aloneSince ??= now) + ALONE_MS;

    const staying = bots.filter((b) => !b.leaving);
    const short = Math.min(wanted - staying.length, h.room());
    if (short > 0 && h.here()) {
      // the first comes over soon, the rest one by one
      this.nextIn ??= now + (staying.length ? 2_500 + randInt(rng, 6_500) : 900 + randInt(rng, 1_600)) * PACE.scale;
      at = Math.min(at, this.nextIn);
    } else {
      this.nextIn = null;
      // too many (a seat was wanted, or the number was turned down): one goes
      if (short < 0 && staying.length) at = Math.min(at, now);
    }
    for (const b of staying) {
      if (b.live === 0 && b.rounds >= this.stayOf(b)) at = Math.min(at, now + 400);
    }
    for (const b of bots) {
      const p = this.pending(b, playing);
      if (!p) {
        this.plans.delete(b.account_id);
        continue;
      }
      let plan = this.plans.get(b.account_id);
      if (!plan || plan.key !== p.key) {
        plan = { key: p.key, at: Math.max(now, this.showing) + this.think(b, p) * PACE.scale };
        this.plans.set(b.account_id, plan);
      }
      at = Math.min(at, plan.at);
    }
    return at === Infinity ? null : at;
  }

  /** What the round wants from this bot. With nobody playing it only finishes what it started. */
  private pending(b: BotRow, playing: boolean): Pending | null {
    if (b.seat === null || (b.leaving && b.live === 0)) return null;
    const p = pendingFor(this.host.game(), this.host.view(b.seat), b.seat, b.ready === 1);
    return p && (playing || p.what === 'move') ? p : null;
  }

  private think(b: BotRow, p: Pending): number {
    const { rng } = this.host;
    if (this.host.game() === 'holdem') return regularMove(this.host.state() as HoldemState, b.seat!, this.who(b).poker, rng)?.think ?? 1_000;
    return thinkMs(this.host.game(), p, this.who(b), rng);
  }

  private who(b: BotRow): Regular {
    return regularOf(b.account_id) ?? REGULARS[0]!;
  }

  private stayOf(b: BotRow): number {
    let n = this.stays.get(b.account_id);
    if (n === undefined) this.stays.set(b.account_id, (n = b.rounds + 14 + randInt(this.host.rng, 40)));
    return n;
  }

  private seatOf(b: BotRow): BotSeat {
    const who = this.who(b);
    let unit = this.units.get(b.account_id);
    if (unit === undefined) this.units.set(b.account_id, (unit = usualBet(who, this.host.config(), this.host.rng)));
    return { seat: b.seat!, stack: b.stack, who, unit };
  }

  private run(now: number): void {
    const h = this.host;
    const playing = h.playing();
    const bots = h.bots();
    const staying = bots.filter((b) => !b.leaving);
    if (this.aloneSince !== null && now >= this.aloneSince + ALONE_MS) {
      for (const b of staying) this.leave(b, now, false);
    } else if (Math.min(h.wanted() - staying.length, h.room()) < 0 && staying.length) {
      const idle = staying.filter((b) => b.live === 0);
      this.leave(idle.at(-1) ?? staying.at(-1)!, now, false);
    } else {
      const done = staying.find((b) => b.live === 0 && b.rounds >= this.stayOf(b));
      if (done) this.leave(done, now, true);
    }
    if (this.nextIn !== null && now >= this.nextIn - 20) {
      this.nextIn = null;
      if (h.here() && h.room() > 0) this.arrive(now);
    }
    for (const b of bots) {
      const plan = this.plans.get(b.account_id);
      if (!plan || plan.at > now + 20) continue;
      this.plans.delete(b.account_id);
      const p = this.pending(b, playing);
      if (p && p.key === plan.key) this.play(b, p, now);
    }
    h.settle(now);
  }

  private play(b: BotRow, p: Pending, now: number): void {
    const h = this.host;
    let move: BotMove | null;
    if (h.game() === 'holdem') {
      const m = regularMove(h.state() as HoldemState, b.seat!, this.who(b).poker, h.rng);
      move = m && { act: m.action };
    } else {
      move = botMove(h.game(), h.view(b.seat!), p, this.seatOf(b), h.config(), h.rng);
    }
    if (!move) {
      // not enough for the smallest bet: it buys more chips between rounds (the host), and says
      // it's done meanwhile so nobody waits for it
      if (p.what !== 'move') h.ready(b);
      return;
    }
    if ('ready' in move) h.ready(b);
    else if (!h.act(b, move.act, now) && p.what !== 'move') h.ready(b);
  }

  private arrive(now: number): void {
    const h = this.host;
    const here = new Set(h.bots().map((b) => b.account_id));
    const free = REGULARS.map((who, i) => ({ who, id: botId(i) })).filter((x) => !here.has(x.id));
    if (!free.length) return;
    const { who, id } = pick(h.rng, free);
    const unit = usualBet(who, h.config(), h.rng);
    this.units.set(id, unit);
    this.stays.delete(id);
    h.sit(id, who, buyInFor(who, unit, h.config(), h.rng), now);
    this.chat(id, HELLOS, 0.45, now);
  }

  private leave(b: BotRow, now: number, bye: boolean): void {
    if (bye) this.chat(b.account_id, BYES, 0.5, now);
    this.stays.delete(b.account_id);
    this.units.delete(b.account_id);
    this.plans.delete(b.account_id);
    this.host.stand(b, now);
  }

  /** A round ended for these bots: now and then one has something to say about it. */
  ended(rounds: readonly { id: number; wagered: Cents; returned: Cents }[], now: number): void {
    for (const r of rounds) {
      const net = r.returned - r.wagered;
      if (net >= r.wagered * 2 && r.wagered > 0) this.chat(r.id, WINS, 0.5, now);
      else if (net < 0) this.chat(r.id, LOSSES, 0.06, now);
    }
  }

  private chat(id: number, lines: readonly string[], odds: number, now: number): void {
    if (now - this.saidAt < QUIET_MS || randUnit(this.host.rng) >= odds) return;
    this.saidAt = now;
    const text = pick(this.host.rng, lines);
    // once the table has shown what it is about
    setTimeout(() => {
      const row = this.host.bots().find((b) => b.account_id === id);
      if (row && this.host.playing()) this.host.say(row, text);
    }, Math.max(0, this.showing - now) + 700 + randInt(this.host.rng, 1_800));
  }
}

/** How many regulars come over to a single player's table of this size. */
export function companyFor(game: GameId, seats: number, rng: Rng): number {
  const most = game === 'bingo' || game === 'crash' || game === 'banditwheel' ? 6 : 4;
  const least = most - 2;
  return Math.max(1, Math.min(seats - 1, least + randInt(rng, most - least + 1)));
}
