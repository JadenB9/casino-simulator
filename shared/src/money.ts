// Money. Every amount in the game is an integer number of cents: balances, stacks, bets and
// payouts. Nothing here ever holds a fraction of a cent, which is what lets a payout be exact
// and the measured house edge match the published one.

export type Cents = number;

export const DOLLAR: Cents = 100;

/** What a new account starts with, and what the bank lends when you're broke. */
export const STARTING_BALANCE: Cents = 50_000 * DOLLAR;
export const LOAN_AMOUNT: Cents = 50_000 * DOLLAR;

export function isCents(x: unknown): x is Cents {
  return typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
}

/**
 * 2.2.5: fortunes. A number holds whole cents exactly to about $90 trillion, and there is no such
 * limit on what a player may have: past $20 trillion, whole blocks of $10 trillion are counted apart
 * (casino_accounts.blocks). What is left, the balance, is $10 to $20 trillion then, more than anything
 * here costs or takes, so a bet, a price or a payout is worked out on the balance alone and is exact
 * at any size. Only what shows a whole fortune adds the two together, as a bigint (`fortune`).
 */
export const BLOCK: Cents = 10_000_000_000_000 * DOLLAR;
/** The most blocks an account can be given: $90 octillion, and still far inside what the column holds. */
export const MOST_BLOCKS = 9_000_000_000_000_000;

const BLOCK_N = BigInt(BLOCK);

/** All of it, in cents: a balance (or a worth) and its blocks. */
export function fortune(cents: Cents, blocks = 0): bigint {
  return BigInt(cents) + BigInt(blocks) * BLOCK_N;
}

/** As much of it as `most`, as a plain number: what a buy-in's range can use of a fortune. */
export function within(total: Cents | bigint, most: Cents): Cents {
  return total < most ? Number(total) : most;
}

/** An amount (not negative) as whole blocks and what is left under one. */
export function toBlocks(total: bigint): { cents: Cents; blocks: number } {
  return { cents: Number(total % BLOCK_N), blocks: Number(total / BLOCK_N) };
}

export function dollars(n: number): Cents {
  return Math.round(n * DOLLAR);
}

/**
 * Casino chips, lowest first. Colors follow the usual Las Vegas scheme; the edge spots are
 * this casino's own choice (real casinos pick their own secondary colors). $2.50 and $0.50
 * are payout-only chips, used when a 3:2 or a commission lands on a half dollar.
 */
export interface ChipSpec {
  value: Cents;
  label: string;
  body: string;
  spots: string;
  ink: string;
  payoutOnly?: boolean;
}

export const CHIPS: readonly ChipSpec[] = [
  { value: 50, label: '50¢', body: '#b08d57', spots: '#efe6d2', ink: '#3a2a12', payoutOnly: true },
  { value: 100, label: '1', body: '#f3efe6', spots: '#2f6fd6', ink: '#23407a' },
  { value: 250, label: '2½', body: '#e59bb4', spots: '#f7f2ea', ink: '#6d2140', payoutOnly: true },
  { value: 500, label: '5', body: '#c7262e', spots: '#f7f2ea', ink: '#f7f2ea' },
  { value: 2_500, label: '25', body: '#1f8a4c', spots: '#f7f2ea', ink: '#f7f2ea' },
  { value: 10_000, label: '100', body: '#1d1d20', spots: '#f7f2ea', ink: '#f7f2ea' },
  { value: 50_000, label: '500', body: '#6a3ea1', spots: '#f2d24a', ink: '#f7f2ea' },
  { value: 100_000, label: '1000', body: '#f0b92a', spots: '#1d1d20', ink: '#1d1d20' },
  { value: 500_000, label: '5000', body: '#8f9196', spots: '#c7262e', ink: '#1d1d20' },
  { value: 2_500_000, label: '25K', body: '#c9a24b', spots: '#1d1d20', ink: '#1d1d20' },
  // the high-limit rooms' chips
  { value: 10_000_000, label: '100K', body: '#7a1f2b', spots: '#f2d24a', ink: '#f7f2ea' },
  { value: 100_000_000, label: '1M', body: '#0e3a4a', spots: '#e8c46a', ink: '#f7f2ea' },
];

/** The chips a player can pick from the tray (payout-only chips excluded). */
export const BETTING_CHIPS: readonly ChipSpec[] = CHIPS.filter((c) => !c.payoutOnly);

/**
 * Break an amount into chips, largest first. Whole dollars always come out as chips; a
 * remainder below 50 cents (a 5% commission on an odd amount, say) is returned as `loose` so
 * the renderer can show it as a coin or a label instead of inventing a chip.
 */
export function chipBreakdown(amount: Cents): { stacks: { chip: ChipSpec; count: number }[]; loose: Cents } {
  const stacks: { chip: ChipSpec; count: number }[] = [];
  let left = Math.max(0, Math.floor(amount));
  for (let i = CHIPS.length - 1; i >= 0; i--) {
    const chip = CHIPS[i]!;
    const count = Math.floor(left / chip.value);
    if (count > 0) {
      stacks.push({ chip, count });
      left -= count * chip.value;
    }
  }
  return { stacks, loose: left };
}

/**
 * The pile an amount makes, no more than `most` chips of it: the smaller ones on top, and below them
 * as many of the largest as are left. A $1,000,000,000,000 bet is a million chips, which nothing can
 * draw and nobody could tell from a tall pile; the figures beside it say what it is.
 */
export function chipPile(amount: Cents, most: number): { chip: ChipSpec; count: number }[] {
  const pile: { chip: ChipSpec; count: number }[] = [];
  let left = most;
  for (const { chip, count } of chipBreakdown(amount).stacks.reverse()) {
    const n = Math.min(count, left);
    if (n > 0) pile.unshift({ chip, count: n });
    left -= n;
  }
  return pile;
}

/** Table limits for one bet. `step` is the smallest increment a bet must be a multiple of. */
export interface BetLimits {
  min: Cents;
  max: Cents;
  step: Cents;
}

export type BetProblem = 'NOT_CENTS' | 'BELOW_MIN' | 'ABOVE_MAX' | 'OFF_STEP';

/** Why a bet is not allowed under these limits, or null if it is. */
export function checkBet(amount: unknown, limits: BetLimits): BetProblem | null {
  if (!isCents(amount) || amount === 0) return 'NOT_CENTS';
  if (amount < limits.min) return 'BELOW_MIN';
  if (amount > limits.max) return 'ABOVE_MAX';
  if (amount % limits.step !== 0) return 'OFF_STEP';
  return null;
}

/** Buy-in limits for sitting down at a table (or feeding a machine). */
export interface BuyInLimits {
  min: Cents;
  max: Cents;
}

const grouped = new Intl.NumberFormat('en-US');

/** "$1,234", or "$1,234.50" when there are cents. Negative amounts get a leading minus. A bigint is exact at any size. */
export function formatMoney(amount: Cents | bigint, opts: { sign?: boolean } = {}): string {
  const neg = amount < 0;
  const big = typeof amount === 'bigint' ? (neg ? -amount : amount) : null;
  const abs = big === null ? Math.abs(Number(amount)) : 0;
  const whole = big === null ? Math.floor(abs / DOLLAR) : big / 100n;
  const cents = big === null ? abs % DOLLAR : Number(big % 100n);
  const body = '$' + grouped.format(whole) + (cents ? '.' + String(cents).padStart(2, '0') : '');
  if (neg) return '−' + body;
  return opts.sign && amount > 0 ? '+' + body : body;
}

/** "$1.2K", "$50K", "$1.5M" for tight spaces; exact below $1,000. */
export function formatCompact(amount: Cents | bigint, digits = 1): string {
  const trim = (n: number) => String(Math.round(n * 10 ** digits) / 10 ** digits);
  const d = Number(amount) / DOLLAR;
  const abs = Math.abs(d);
  if (abs < 1000) return formatMoney(amount);
  const sign = d < 0 ? '−' : '';
  if (abs < 1_000_000) return `${sign}$${trim(abs / 1000)}K`;
  if (abs < 1_000_000_000) return `${sign}$${trim(abs / 1_000_000)}M`;
  if (abs < 1_000_000_000_000) return `${sign}$${trim(abs / 1_000_000_000)}B`;
  if (abs < 1e15) return `${sign}$${trim(abs / 1e12)}T`;
  const i = Math.min(BIG.length - 1, Math.floor(Math.log10(abs) / 3 + 1e-9) - 5);
  return `${sign}$${trim(abs / 10 ** (15 + 3 * i))}${BIG[i]![0]}`;
}

/** Past a trillion, a thousand times more each: the short form and the word. */
const BIG = [['Qa', 'quadrillion'], ['Qi', 'quintillion'], ['Sx', 'sextillion'], ['Sp', 'septillion'], ['Oc', 'octillion']] as const;

/**
 * A fortune where there is room for a line of figures but not for thirty digits: every cent of it up
 * to a quadrillion dollars, and from there "$12.345678 quadrillion" (to the nearest).
 */
export function formatFortune(amount: Cents | bigint, digits = 6): string {
  const quadrillion = 10n ** 17n; // in cents
  const scale = 10n ** BigInt(digits);
  let n = BigInt(amount);
  const sign = n < 0n ? '−' : '';
  if (n < 0n) n = -n;
  if (n < quadrillion) return formatMoney(amount);
  let unit = quadrillion;
  let i = 0;
  const parts = () => (n * scale + unit / 2n) / unit;
  while (i < BIG.length - 1 && parts() >= 1000n * scale) {
    unit *= 1000n;
    i++;
  }
  const all = parts();
  const rest = String(all % scale).padStart(digits, '0').replace(/0+$/, '');
  return `${sign}$${grouped.format(all / scale)}${rest ? `.${rest}` : ''} ${BIG[i]![1]}`;
}

/**
 * Pay `num:den` on a wager, exactly. Callers only get here with wagers in the step that makes
 * the result a whole number of cents; anything else is a bug worth failing loudly on.
 */
export function payOdds(wager: Cents, num: number, den: number): Cents {
  const win = (wager * num) / den;
  if (!Number.isInteger(win)) throw new Error(`payOdds: ${wager} at ${num}:${den} is not a whole number of cents`);
  return win;
}
