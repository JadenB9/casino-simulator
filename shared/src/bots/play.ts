// How the regulars play (who.ts). A bot is a player like any other: it sees what its seat's view
// shows, sends the same actions, and the game's engine holds it to the same rules. It plays its
// cards by the same advice the tips give (basic strategy, the house way), and picks its bets by
// taste. Pure: the table (server/src/table/bots.ts) decides when to ask and sends the answer.
//
// `pendingFor` is the other half: whether the round is waiting on a seat, person or bot. A single
// player's table uses it to wait for its one person instead of running the clock out on them.

import type { Cents, BetLimits } from '../money.ts';
import type { GameId, TableConfig } from '../engine.ts';
import { type Rng, chance, pick, randInt, randUnit } from '../rng.ts';
import type { Card } from '../cards.ts';
import type { BlackjackView } from '../games/blackjack/protocol.ts';
import { basicStrategy } from '../games/blackjack/strategy.ts';
import type { BaccaratView } from '../games/baccarat/protocol.ts';
import type { RouletteView, BetInput as RouletteBet } from '../games/roulette/protocol.ts';
import { DOUBLE_ZERO } from '../games/roulette/rules.ts';
import type { SicBoView, BetInput as SicBoBet } from '../games/sicbo/protocol.ts';
import type { BigSixView } from '../games/bigsix/protocol.ts';
import { SYMBOLS } from '../games/bigsix/rules.ts';
import type { BanditView } from '../games/banditwheel/protocol.ts';
import { NUMBERS } from '../games/banditwheel/rules.ts';
import type { CrapsView } from '../games/craps/protocol.ts';
import type { ThreeCardView } from '../games/threecard/protocol.ts';
import { playAdvice } from '../games/threecard/advice.ts';
import type { LetItRideView } from '../games/letitride/protocol.ts';
import { rideAdvice } from '../games/letitride/advice.ts';
import type { PaiGowView } from '../games/paigow/protocol.ts';
import { houseWayAdvice } from '../games/paigow/advice.ts';
import type { PgCard } from '../games/paigow/rules.ts';
import type { WarView } from '../games/war/protocol.ts';
import type { BingoView } from '../games/bingo/protocol.ts';
import type { CrashView } from '../games/crash/engine.ts';
import type { HoldemView } from '../games/holdem/protocol.ts';
import type { Regular } from './who.ts';

/** The games bots sit down at. (Hold'em alone has its own, in the engine.) */
export const BOT_GAMES: readonly GameId[] = [
  'blackjack', 'baccarat', 'roulette', 'sicbo', 'bigsix', 'banditwheel', 'craps', 'threecard', 'letitride', 'paigow', 'war', 'bingo', 'crash', 'holdem',
];
/** The ones that run on their own clock: nobody there waits for anybody. */
const OWN_CLOCK: readonly GameId[] = ['banditwheel', 'bingo', 'crash'];

export function botsPlay(game: GameId): boolean {
  return BOT_GAMES.includes(game);
}

/** Whether a single player's table of this game can have bots at it. */
export function botsJoinSolo(game: GameId): boolean {
  return botsPlay(game) && game !== 'holdem';
}

/** What the round wants from a seat: its bet, a word that it's done betting, or a decision. */
export interface Pending {
  what: 'bet' | 'ready' | 'move';
  /** Which one: a new key is a new thing to think about. */
  key: string;
}

const some = (bets: object | undefined): boolean => !!bets && Object.values(bets).some((x) => typeof x === 'number' && x > 0);

/**
 * What the round is waiting on this seat for, or null. `ready` is the table's own flag, which most
 * games close their betting on; the wheels and dice keep one of their own.
 */
export function pendingFor(game: GameId, view: unknown, seat: number, ready: boolean): Pending | null {
  const betting = (round: number, has: boolean, isReady = ready): Pending | null =>
    !has ? { what: 'bet', key: `bet:${round}` } : !isReady ? { what: 'ready', key: `ready:${round}` } : null;
  switch (game) {
    case 'blackjack': {
      const v = view as BlackjackView;
      if (v.phase === 'betting') return betting(v.round, (v.bets[seat] ?? 0) > 0);
      if (v.phase === 'insurance') return v.spots.find((s) => s.seat === seat)?.insurance === 'offered' ? { what: 'move', key: `ins:${v.round}` } : null;
      if (v.phase === 'play' && v.turn?.seat === seat) {
        const hand = v.spots.find((s) => s.seat === seat)?.hands[v.turn.hand];
        return { what: 'move', key: `play:${v.round}:${v.turn.hand}:${hand?.cards.length ?? 0}` };
      }
      return null;
    }
    case 'baccarat': {
      const v = view as BaccaratView;
      return v.phase === 'betting' ? betting(v.window, some(v.bets[seat])) : null;
    }
    case 'roulette':
    case 'sicbo':
    case 'bigsix': {
      const v = view as RouletteView | SicBoView | BigSixView;
      return v.phase === 'betting' ? betting(v.round, some(v.bets[seat]), v.ready.includes(seat)) : null;
    }
    case 'banditwheel': {
      const v = view as BanditView;
      return v.phase === 'betting' && !some(v.bets[seat]) ? { what: 'bet', key: `bet:${v.round}` } : null;
    }
    case 'craps': {
      const v = view as CrapsView;
      if (v.phase !== 'open') return null;
      const line = !!v.bets[seat]?.pass || !!v.bets[seat]?.dontpass;
      if (v.shooter === seat) {
        if (v.point === null && !line) return { what: 'bet', key: `bet:${v.rolls}` };
        return v.rollRequested ? null : { what: 'move', key: `roll:${v.rolls}` };
      }
      if (v.pauseOver) return null;
      return ready ? null : { what: line ? 'ready' : 'bet', key: `${line ? 'ready' : 'bet'}:${v.rolls}` };
    }
    case 'threecard': {
      const v = view as ThreeCardView;
      const h = v.seats[seat];
      if (v.phase === 'betting') return betting(v.round, !!h && h.ante + h.pairPlus > 0);
      return v.phase === 'deciding' && h?.decision === 'pending' ? { what: 'move', key: `play:${v.round}` } : null;
    }
    case 'letitride': {
      const v = view as LetItRideView;
      const h = v.seats[seat];
      if (v.phase === 'betting') return betting(v.round, !!h && h.unit > 0);
      if (v.phase === 'first' && h?.first === 'pending') return { what: 'move', key: `first:${v.round}` };
      return v.phase === 'second' && h?.second === 'pending' ? { what: 'move', key: `second:${v.round}` } : null;
    }
    case 'paigow': {
      const v = view as PaiGowView;
      const h = v.seats[seat];
      if (v.phase === 'betting') return betting(v.round, !!h && h.bet > 0);
      return v.phase === 'setting' && h && !h.set ? { what: 'move', key: `set:${v.round}` } : null;
    }
    case 'war': {
      const v = view as WarView;
      const h = v.seats[seat];
      if (v.phase === 'betting') return betting(v.round, !!h && h.bet > 0);
      return v.phase === 'deciding' && h?.decision === 'pending' ? { what: 'move', key: `war:${v.round}` } : null;
    }
    case 'bingo': {
      const v = view as BingoView;
      return v.phase === 'buying' && !(v.players[seat]?.cards ?? 0) ? { what: 'bet', key: `bet:${v.round}` } : null;
    }
    case 'crash': {
      const v = view as CrashView;
      return v.phase === 'betting' && !v.bets.some((b) => b.seat === seat) ? { what: 'bet', key: `bet:${v.round}` } : null;
    }
    case 'holdem': {
      const v = view as HoldemView;
      return v.turn?.seat === seat ? { what: 'move', key: `turn:${v.turn.deadline}` } : null;
    }
    default:
      return null;
  }
}

/**
 * Whether a single player's table with bots at it should stop its clock for the person in `seat`.
 * It never does where the game runs by itself.
 */
export function waitsFor(game: GameId, view: unknown, seat: number, ready: boolean): boolean {
  if (OWN_CLOCK.includes(game)) return false;
  if (game === 'craps') {
    // your own throw waits for you; the pause for bets doesn't, and dice nobody backs move on
    const v = view as CrapsView;
    return v.shooter === seat && v.pauseOver && pendingFor(game, view, seat, ready)?.what === 'move';
  }
  return pendingFor(game, view, seat, ready) !== null;
}

/** A bot's seat, as the table has it. */
export interface BotSeat {
  seat: number;
  stack: Cents;
  who: Regular;
  /** Its usual bet at this table (usualBet). */
  unit: Cents;
}

/** `act`: an action for the game's engine. `ready`: the table's own "done betting" flag. */
export type BotMove = { act: Record<string, unknown> } | { ready: true };

/** An amount that looks like chips somebody would put down: 1, 2, 3 or 5 and zeros after it. */
export function chipsFor(x: Cents, lim: BetLimits, most: Cents): Cents {
  const top = Math.min(lim.max, Math.floor(most / lim.step) * lim.step);
  if (top < lim.min) return 0;
  let n = Math.max(lim.min, Math.min(top, x));
  const unit = 10 ** Math.max(2, Math.floor(Math.log10(n)));
  const lead = n / unit;
  n = (lead < 1.5 ? 1 : lead < 2.5 ? 2 : lead < 4 ? 3 : lead < 7.5 ? 5 : 10) * unit;
  n = Math.ceil(n / lim.step) * lim.step;
  return Math.max(lim.min, Math.min(top, n));
}

/** What a bot usually bets at a table with these limits: drawn once, when it sits down. */
export function usualBet(who: Regular, cfg: TableConfig, rng: Rng): Cents {
  const lim = mainLimits(cfg);
  const [a, b] = who.style.unit;
  return chipsFor(lim.min * (a + randUnit(rng) * (b - a)), lim, lim.max);
}

/** The bet each game is about: what a bot's usual bet is measured against. */
function mainLimits(cfg: TableConfig): BetLimits {
  const l = cfg.limits;
  return l.line ?? l.ante ?? l.bet ?? l.outside ?? l.even ?? l.spot ?? l.default;
}

/** What it sits down with: enough for an evening of its usual bet, within what the table takes. */
export function buyInFor(who: Regular, unit: Cents, cfg: TableConfig, rng: Rng): Cents {
  const { min, max } = cfg.buyIn;
  if (cfg.game === 'holdem') {
    // a stack in big blinds, like anyone's at the table
    const bb = (cfg.limits.default.min || 200) * 1;
    return clampBuyIn(bb * (60 + randInt(rng, 90)), min, max);
  }
  return clampBuyIn(unit * (25 + randInt(rng, 60)), min, max);
}

function clampBuyIn(x: Cents, min: Cents, max: Cents): Cents {
  const unit = 10 ** Math.max(2, Math.floor(Math.log10(Math.max(100, x))) - 1);
  return Math.max(min, Math.min(max, Math.round(x / unit) * unit));
}

/** What the bot in this seat does about `p`, given what its seat sees; null when it lets it pass. */
export function botMove(game: GameId, view: unknown, p: Pending, me: BotSeat, cfg: TableConfig, rng: Rng): BotMove | null {
  if (p.what === 'ready') {
    if (game === 'craps') return crapsOdds(view as CrapsView, me, cfg) ?? crapsBet(view as CrapsView, me, cfg, rng);
    if (game === 'roulette' || game === 'sicbo' || game === 'bigsix') return { act: { type: 'ready', on: true } };
    return { ready: true };
  }
  return p.what === 'bet' ? bet(game, view, me, cfg, rng) : decide(game, view, me, cfg);
}

/** This round's bet: the usual one, or now and then a chase or a small one. */
function stake(me: BotSeat, lim: BetLimits, rng: Rng, share = 1): Cents {
  const { swing } = me.who.style;
  const u = randUnit(rng);
  const k = u < swing / 2 ? 0.5 : u < swing ? 2 + randInt(rng, 2) : 1;
  return chipsFor(me.unit * k * share, lim, me.stack);
}

function bet(game: GameId, view: unknown, me: BotSeat, cfg: TableConfig, rng: Rng): BotMove | null {
  const l = cfg.limits;
  const side = () => randUnit(rng) < me.who.style.side;
  const act = (amount: Cents, a: Record<string, unknown>): BotMove | null => (amount > 0 ? { act: a } : null);
  switch (game) {
    case 'blackjack': {
      const amount = stake(me, l.default, rng);
      return act(amount, { type: 'bet', amount });
    }
    case 'baccarat': {
      const amount = stake(me, l.default, rng);
      if (!amount) return null;
      const bets: Record<string, Cents> = { [randUnit(rng) < 0.55 ? 'banker' : 'player']: amount };
      let left = me.stack - amount;
      const extra = (spot: string, lim: BetLimits) => {
        const x = chipsFor(amount / 10, lim, left);
        if (x > 0) {
          bets[spot] = x;
          left -= x;
        }
      };
      if (side()) extra('tie', l.tie ?? l.default);
      if (side()) extra(chance(rng, 1, 2) ? 'playerPair' : 'bankerPair', l.pair ?? l.default);
      return { act: { type: 'bet', ...bets } };
    }
    case 'roulette':
      return spread(roulettePicks(view as RouletteView, me, cfg, rng), me, l.default.max, (bets) => ({ type: 'bet', bets }));
    case 'sicbo':
      return spread(sicboPicks(me, cfg, rng), me, l.default.max, (bets) => ({ type: 'bet', bets }));
    case 'bigsix': {
      const lim = l.spot ?? l.default;
      const n = 1 + (side() ? 1 : 0) + (side() ? 1 : 0);
      const picks = weighted(SYMBOLS, [30, 22, 14, 12, 9, 6, 6], n, rng);
      return spread(picks.map((spot, i) => ({ spot, amount: stake(me, lim, rng, i ? 0.5 : 1) })), me, l.default.max, (bets) => ({ type: 'bet', bets }));
    }
    case 'banditwheel': {
      const n = 1 + (side() ? 1 : 0) + (side() ? 1 : 0);
      const picks = weighted(NUMBERS, [30, 26, 18, 14, 12], n, rng);
      return spread(picks.map((spot, i) => ({ spot, amount: stake(me, l.default, rng, i ? 0.5 : 1) })), me, Infinity, (bets) => ({ type: 'bet', bets }));
    }
    case 'craps':
      return crapsBet(view as CrapsView, me, cfg, rng);
    case 'threecard': {
      const lim = l.ante ?? l.default;
      // (the Play bet has to be left over)
      const ante = chipsFor(stake(me, lim, rng), lim, me.stack / 2);
      if (!ante) return null;
      const pairPlus = side() ? chipsFor(ante / 2, l.pairPlus ?? l.default, me.stack - 2 * ante) : 0;
      return { act: { type: 'bet', ante, pairPlus } };
    }
    case 'letitride': {
      const lim = l.bet ?? l.default;
      const unit = chipsFor(stake(me, lim, rng), lim, me.stack / 3);
      if (!unit) return null;
      const bonus = side() ? chipsFor(unit / 2, l.bonus ?? l.default, me.stack - 3 * unit) : 0;
      return { act: { type: 'bet', unit, bonus } };
    }
    case 'paigow': {
      const amount = stake(me, l.bet ?? l.default, rng);
      if (!amount) return null;
      const fortune = side() ? chipsFor(amount / 5, l.fortune ?? l.default, me.stack - amount) : 0;
      return { act: { type: 'bet', bet: amount, fortune } };
    }
    case 'war': {
      const lim = l.bet ?? l.default;
      const amount = chipsFor(stake(me, lim, rng), lim, me.stack / 2);
      if (!amount) return null;
      const tie = side() ? chipsFor(amount / 10, l.tie ?? l.default, me.stack - 2 * amount) : 0;
      return { act: { type: 'bet', bet: amount, tie } };
    }
    case 'bingo': {
      const count = 1 + randInt(rng, 4);
      const each = chipsFor(me.unit, l.default, me.stack / count);
      return act(each, { type: 'buy', count, stake: each });
    }
    case 'crash': {
      const amount = stake(me, l.default, rng);
      return act(amount, { type: 'bet', amount, auto: crashTarget(me.who, rng) });
    }
    default:
      return null;
  }
}

/** Where a bot gets off the rocket, in hundredths: the careful early, the wild late. */
export function crashTarget(who: Regular, rng: Rng): number {
  const u = randUnit(rng);
  const [low, high] = { careful: [1.15, 1.7], steady: [1.4, 2.6], loose: [1.8, 6], wild: [2.5, 25] }[who.style.id] as [number, number];
  return Math.round(100 * low * (high / low) ** (u * u));
}

/** Chips on several spots at once: each only while the stack and the table's most allow it. */
function spread<T extends { amount: Cents }>(picks: T[], me: BotSeat, most: Cents, make: (bets: T[]) => Record<string, unknown>): BotMove | null {
  const out: T[] = [];
  let left = Math.min(me.stack, most);
  for (const p of picks) {
    if (p.amount <= 0 || p.amount > left) continue;
    out.push(p);
    left -= p.amount;
  }
  return out.length ? { act: make(out) } : null;
}

/** `n` different picks, the likelier ones more often. */
function weighted<T>(items: readonly T[], weights: readonly number[], n: number, rng: Rng): T[] {
  const pool = items.map((x, i) => ({ x, w: weights[i] ?? 1 }));
  const out: T[] = [];
  while (out.length < n && pool.length) {
    let u = randUnit(rng) * pool.reduce((a, b) => a + b.w, 0);
    let i = 0;
    while (i < pool.length - 1 && (u -= pool[i]!.w) >= 0) i++;
    out.push(pool.splice(i, 1)[0]!.x);
  }
  return out;
}

const OUTSIDE = ['red', 'black', 'odd', 'even', 'low', 'high'] as const;

/** A favourite number and its neighbours, a column, or just red: roulette by habit. */
function roulettePicks(v: RouletteView, me: BotSeat, cfg: TableConfig, rng: Rng): RouletteBet[] {
  const inside = cfg.limits.inside ?? cfg.limits.default;
  const outside = cfg.limits.outside ?? cfg.limits.default;
  const picks: RouletteBet[] = [];
  const style = me.who.style.id;
  const u = randUnit(rng);
  if (style === 'careful' || (style === 'steady' && u < 0.6) || u < 0.25) {
    picks.push({ kind: pick(rng, OUTSIDE), amount: stake(me, outside, rng) });
    if (style !== 'careful' && chance(rng, 1, 3)) picks.push({ kind: pick(rng, ['dozen1', 'dozen2', 'dozen3', 'column1', 'column2', 'column3'] as const), amount: stake(me, outside, rng, 0.5) });
  }
  if (!picks.length || chance(rng, 1, 3)) {
    // the same few numbers every spin: its birthday, its lucky one, and what just came up
    const lucky = (1 + ((me.who.name.length * 7 + me.who.name.charCodeAt(0)) % 36)) % 37;
    const n = 2 + randInt(rng, style === 'wild' ? 5 : 3);
    const nums = new Set<number>([lucky]);
    if (v.history[0] !== undefined && chance(rng, 1, 3)) nums.add(v.history[0]);
    while (nums.size < n) nums.add(randInt(rng, v.variant === 'american' ? DOUBLE_ZERO + 1 : 37));
    for (const x of nums) picks.push({ kind: 'straight', numbers: [x], amount: stake(me, inside, rng, 0.35) });
  }
  return picks;
}

function sicboPicks(me: BotSeat, cfg: TableConfig, rng: Rng): SicBoBet[] {
  const l = cfg.limits;
  const picks: SicBoBet[] = [];
  if (randUnit(rng) < 0.8) picks.push({ spot: pick(rng, ['small', 'big', 'odd', 'even']), amount: stake(me, l.even ?? l.default, rng) });
  if (!picks.length || randUnit(rng) < me.who.style.side) picks.push({ spot: `single:${1 + randInt(rng, 6)}`, amount: stake(me, l.single ?? l.default, rng, 0.5) });
  if (randUnit(rng) < me.who.style.side) picks.push({ spot: `total:${7 + randInt(rng, 8)}`, amount: stake(me, l.prop ?? l.default, rng, 0.25) });
  if (randUnit(rng) < me.who.style.side / 3) picks.push({ spot: 'anytriple', amount: stake(me, l.prop ?? l.default, rng, 0.2) });
  return picks;
}

/**
 * Craps: the pass line (a few bet against the dice), odds behind it once there's a point, and for
 * the livelier ones the 6 and 8. One bet at a time, then "ready".
 */
function crapsBet(v: CrapsView, me: BotSeat, cfg: TableConfig, rng: Rng): BotMove | null {
  const l = cfg.limits;
  const mine = v.bets[me.seat] ?? {};
  if (v.point === null) {
    if (mine.pass || mine.dontpass) return { ready: true };
    const amount = stake(me, l.line ?? l.default, rng);
    if (!amount) return null;
    const kind = me.who.style.id === 'careful' && chance(rng, 1, 3) ? 'dontpass' : 'pass';
    return { act: { type: 'bet', bets: [{ kind, amount }] } };
  }
  const place = l.place6;
  if (place && me.who.style.id !== 'careful' && !mine.place6 && !mine.place8) {
    const amount = chipsFor(me.unit, place, me.stack / 2);
    if (amount > 0) return { act: { type: 'bet', bets: [6, 8].filter((n) => n !== v.point).map((number) => ({ kind: 'place', number, amount })) } };
  }
  return { ready: true };
}

/** The odds a bot takes behind its line bet once a point is on, or null. */
function crapsOdds(v: CrapsView, me: BotSeat, cfg: TableConfig): BotMove | null {
  const pass = v.bets[me.seat]?.pass;
  if (v.point === null || !pass || pass.odds || me.who.style.id === 'careful') return null;
  const lim = cfg.limits.odds ?? cfg.limits.default;
  // tens of dollars: an amount every point pays in whole dollars
  const step = 1000;
  const amount = Math.min(Math.floor(me.stack / 2 / step) * step, Math.max(step, Math.round(pass.amount / step) * step));
  if (amount < Math.max(lim.min, step) || amount > lim.max) return null;
  return { act: { type: 'odds', on: 'pass', amount } };
}

function decide(game: GameId, view: unknown, me: BotSeat, cfg: TableConfig): BotMove | null {
  const act = (type: string, more: Record<string, unknown> = {}): BotMove => ({ act: { type, ...more } });
  switch (game) {
    case 'blackjack': {
      const v = view as BlackjackView;
      if (v.phase === 'insurance') return act('insurance', { take: false });
      const spot = v.spots.find((s) => s.seat === me.seat);
      const hand = v.turn && spot?.hands[v.turn.hand];
      const up = v.dealer[0];
      if (!hand || !up) return null;
      const afford = me.stack >= hand.bet;
      const can = { double: afford && v.moves.includes('double'), split: afford && v.moves.includes('split'), surrender: v.moves.includes('surrender') };
      const move = basicStrategy(hand.cards, up, can);
      return act(v.moves.includes(move) ? move : 'stand', { hand: v.turn!.hand });
    }
    case 'craps':
      return crapsOdds(view as CrapsView, me, cfg) ?? act('roll');
    case 'threecard': {
      const cards = own((view as ThreeCardView).seats[me.seat]?.cards);
      return cards && act(playAdvice(cards).play ? 'play' : 'fold');
    }
    case 'letitride': {
      const v = view as LetItRideView;
      const cards = own(v.seats[me.seat]?.cards);
      if (!cards) return null;
      const seen = v.phase === 'second' && v.board[0] ? [...cards, v.board[0]] : cards;
      return act(rideAdvice(seen).ride ? 'ride' : 'pull');
    }
    case 'paigow': {
      const cards = own((view as PaiGowView).seats[me.seat]?.cards) as PgCard[] | null;
      if (!cards) return null;
      const { low } = houseWayAdvice(cards);
      return act('set', { low: [cards.indexOf(low[0]!), cards.indexOf(low[1]!)].sort((a, b) => a - b) });
    }
    case 'war':
      return act('war');
    default:
      return null;
  }
}

/** A seat's own cards, once every one of them is there to see. */
function own<C extends Card | PgCard>(cards: (C | null)[] | undefined): C[] | null {
  return cards?.length && cards.every((c) => c !== null) ? (cards as C[]) : null;
}

/** How long a bot takes over it, ms: chips go down quickly, decisions take a moment. */
export function thinkMs(game: GameId, p: Pending, who: Regular, rng: Rng): number {
  const [a, b] =
    p.what === 'ready' ? [300, 1_200]
    : p.what === 'bet' ? (game === 'crash' ? [400, 4_500] : [900, 5_200])
    : game === 'paigow' ? [3_500, 9_000]
    : game === 'craps' ? [1_400, 3_200]
    : game === 'threecard' || game === 'letitride' ? [1_800, 5_000]
    : game === 'war' ? [1_200, 2_600]
    : p.key.startsWith('ins:') ? [700, 2_000]
    : [900, 2_100];
  return Math.round((a! + randUnit(rng) * (b! - a!)) * who.style.pace);
}

/** How long the table takes to show what just happened, ms: a bot waits for its cards like you do. */
export function showMs(game: GameId, events: readonly { type: string }[], now: number): number {
  let ms = 0;
  let rest = 0;
  for (const e of events) {
    const at = (e as { restAt?: unknown }).restAt;
    if (typeof at === 'number') rest = Math.max(rest, at - now + 900);
    if (game === 'blackjack') ms += e.type === 'card' || e.type === 'dealer-card' ? 330 : e.type === 'split' || e.type === 'peek' ? 600 : e.type === 'shuffle' ? 500 : 0;
    else if (game === 'threecard' || game === 'letitride') ms += e.type === 'deal' ? 1_800 : e.type === 'board' ? 900 : 0;
    else if (game === 'paigow') ms += e.type === 'deal' ? 3_500 : 0;
    else if (game === 'war') ms += e.type === 'deal' || e.type === 'war' ? 2_200 : 0;
    else if (game === 'craps') ms += e.type === 'roll' ? 2_600 : 0;
    else if (game === 'holdem') ms += e.type === 'board' ? 900 : e.type === 'deal' ? 1_500 : 0;
  }
  return Math.min(12_000, Math.max(ms, rest));
}
