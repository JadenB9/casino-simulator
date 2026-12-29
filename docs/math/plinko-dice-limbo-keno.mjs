// Plinko, Dice, Limbo and Keno: exact returns, by enumeration over every outcome, in integer
// arithmetic (BigInt), independent of the game code. docs/rules/online-games.md publishes what
// this prints.
//
//   Plinko  every one of the 2^rows paths of all 27 boards (rows 8-16, Low/Medium/High), beside
//           the Stake tables the boards started from
//   Dice    all 10,000 rolls against every target, with the part of a cent a win is worth paid
//           as a fair draw
//   Limbo   the draw R = floor(99 / U): the chance it reaches each target, from the draw's own
//           interval arithmetic on a grid of U, and the return per target
//   Keno    every C(40, 10) = 847,660,528 set of ten, counted by hits (hypergeometric), for
//           picks 1-10 on all four paytables, beside the Stake tables they started from
//
// Run: node plinko-dice-limbo-keno.mjs

const C = (n, k) => {
  if (k < 0 || k > n) return 0n;
  let r = 1n;
  for (let i = 1; i <= k; i++) r = (r * BigInt(n - k + i)) / BigInt(i);
  return r;
};
const gcd = (a, b) => (b === 0n ? a : gcd(b, a % b));
/** num/den as an exact percentage when it terminates (Plinko), else to `digits` places. */
function percent(num, den, digits = 6) {
  const g = gcd(num, den);
  num /= g;
  den /= g;
  let scale = 1n;
  for (let d = 0; d <= 30; d++, scale *= 10n) {
    if ((num * 100n * scale) % den === 0n) {
      const s = ((num * 100n * scale) / den).toString().padStart(d + 1, '0');
      return d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s;
    }
  }
  const v = (num * 100n * 10n ** BigInt(digits) * 10n) / den;
  const r = (v + 5n) / 10n;
  const s = r.toString().padStart(digits + 1, '0');
  return `${s.slice(0, -digits)}.${s.slice(-digits)}`;
}
/** Hundredths from a printed multiplier (5.6 -> 560). */
const h = (x) => BigInt(Math.round(x * 100));
/** How far ours is from Stake's print over a list of [ours, Stake's] pairs. */
function moved(pairs) {
  let n = 0;
  let most = { rel: 0 };
  for (const [ours, theirs, where] of pairs) {
    if (ours === theirs) continue;
    n++;
    const rel = Math.abs(ours / theirs - 1);
    if (rel > most.rel) most = { rel, ours, theirs, where };
  }
  return `${n} of ${pairs.length} pays moved; the most, ${(most.rel * 100).toFixed(1)}%: ${most.where}, ${most.theirs}× to ${most.ours}×`;
}

// ---------------------------------------------------------------------------------------------
// Plinko: the left half of every table, edge bin to the middle one (the right half mirrors it).

const PLINKO = {
  8: { low: [5.62, 2.1, 1.1, 1, 0.5], medium: [13, 2.98, 1.31, 0.7, 0.4], high: [29, 3.99, 1.5, 0.3, 0.2] },
  9: { low: [5.64, 2, 1.6, 1, 0.7], medium: [18, 4, 1.69, 0.9, 0.5], high: [42, 7, 2, 0.61, 0.2] },
  10: { low: [8.88, 3, 1.4, 1.1, 1, 0.5], medium: [22.03, 5, 2.01, 1.4, 0.6, 0.4], high: [75.98, 9.97, 3, 0.9, 0.3, 0.2] },
  11: { low: [8.36, 3, 1.9, 1.3, 1, 0.7], medium: [24.2, 5.96, 3, 1.8, 0.7, 0.5], high: [121, 14, 5.32, 1.4, 0.4, 0.18] },
  12: { low: [10, 2.98, 1.61, 1.4, 1.1, 1, 0.5], medium: [33, 11, 3.97, 2.01, 1.1, 0.6, 0.3], high: [163, 24, 8.17, 2, 0.7, 0.2, 0.2] },
  13: { low: [8.14, 4, 3, 1.9, 1.2, 0.9, 0.7], medium: [43.5, 13.1, 5.98, 3, 1.3, 0.7, 0.4], high: [258, 37.1, 11, 3.99, 1, 0.2, 0.2] },
  14: { low: [7.08, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5], medium: [57.5, 15.2, 6.98, 4, 1.9, 1, 0.5, 0.2], high: [425, 57.2, 18, 5, 1.88, 0.3, 0.2, 0.2] },
  15: { low: [15.01, 7.99, 3, 2, 1.5, 1.1, 1, 0.7], medium: [88, 18, 11, 5.01, 3, 1.32, 0.5, 0.29], high: [620, 83, 26.3, 8.02, 3, 0.52, 0.2, 0.2] },
  16: { low: [16.1, 9.02, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5], medium: [109.9, 41.02, 10.03, 5, 3, 1.5, 1, 0.5, 0.3], high: [1000, 129.8, 26, 9, 4.03, 1.99, 0.2, 0.2, 0.2] },
};
/** The tables they started from: Stake's print, whole, left bin to right. */
const STAKE_PLINKO = {
  8: { low: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6], medium: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13], high: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29] },
  9: { low: [5.6, 2, 1.6, 1, 0.7, 0.7, 1, 1.6, 2, 5.6], medium: [18, 4, 1.7, 0.9, 0.5, 0.5, 0.9, 1.7, 4, 18], high: [43, 7, 2, 0.6, 0.2, 0.2, 0.6, 2, 7, 43] },
  10: { low: [8.9, 3, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 3, 8.9], medium: [22, 5, 2, 1.4, 0.6, 0.4, 0.6, 1.4, 2, 5, 22], high: [76, 10, 3, 0.9, 0.3, 0.2, 0.3, 0.9, 3, 10, 76] },
  11: { low: [8.4, 3, 1.9, 1.3, 1, 0.7, 0.7, 1, 1.3, 1.9, 3, 8.4], medium: [24, 6, 3, 1.8, 0.7, 0.5, 0.5, 0.7, 1.8, 3, 6, 24], high: [120, 14, 5.2, 1.4, 0.4, 0.2, 0.2, 0.4, 1.4, 5.2, 14, 120] },
  12: { low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10], medium: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33], high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170] },
  13: { low: [8.1, 4, 3, 1.9, 1.2, 0.9, 0.7, 0.7, 0.9, 1.2, 1.9, 3, 4, 8.1], medium: [43, 13, 6, 3, 1.3, 0.7, 0.4, 0.4, 0.7, 1.3, 3, 6, 13, 43], high: [260, 37, 11, 4, 1, 0.2, 0.2, 0.2, 0.2, 1, 4, 11, 37, 260] },
  14: { low: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5, 1, 1.1, 1.3, 1.4, 1.9, 4, 7.1], medium: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2, 0.5, 1, 1.9, 4, 7, 15, 58], high: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2, 0.2, 0.3, 1.9, 5, 18, 56, 420] },
  15: { low: [15, 8, 3, 2, 1.5, 1.1, 1, 0.7, 0.7, 1, 1.1, 1.5, 2, 3, 8, 15], medium: [88, 18, 11, 5, 3, 1.3, 0.5, 0.3, 0.3, 0.5, 1.3, 3, 5, 11, 18, 88], high: [620, 83, 27, 8, 3, 0.5, 0.2, 0.2, 0.2, 0.2, 0.5, 3, 8, 27, 83, 620] },
  16: { low: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16], medium: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110], high: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000] },
};
const plinkoRow = (rows, risk) => Array.from({ length: rows + 1 }, (_, k) => PLINKO[rows][risk][Math.min(k, rows - k)]);

console.log('PLINKO: the tables, left edge to the middle (the right half mirrors it)');
console.log('| Rows | Risk | Bins, left edge to the middle (the right half mirrors it) |');
console.log('|---:|---|---|');
const plinkoPairs = [];
for (const rows of Object.keys(PLINKO).map(Number)) {
  for (const risk of ['low', 'medium', 'high']) {
    const half = PLINKO[rows][risk];
    if (half.length !== Math.floor(rows / 2) + 1) throw new Error(`${rows} ${risk}: length`);
    const stake = STAKE_PLINKO[rows][risk];
    if (stake.length !== rows + 1) throw new Error(`Stake ${rows} ${risk}: length`);
    half.forEach((m, k) => plinkoPairs.push([m, stake[k], `${rows} rows ${risk}, bin ${k}`]));
    console.log(`| ${rows} | ${risk[0].toUpperCase()}${risk.slice(1)} | ${half.join(' · ')} |`);
  }
}
console.log(`Against Stake's print (each half, edge to middle): ${moved(plinkoPairs)}`);

console.log('\nPLINKO: return per board = sum over all 2^rows paths of the bin multiplier, over 2^rows');
console.log("| Rows | Low | Medium | High | SD Low / Med / High (bets) | Edge bin, either side | Stake's print: Low / Medium / High |");
console.log('|---:|---:|---:|---:|---:|---:|---:|');
let plinkoExact = 0;
const stakeReturns = [];
for (const rows of Object.keys(PLINKO).map(Number)) {
  const cells = [];
  const sds = [];
  const stakes = [];
  // Count every path: a path is a rows-bit integer, its bin is its number of set bits.
  const count = new Array(rows + 1).fill(0n);
  for (let bits = 0; bits < 2 ** rows; bits++) {
    let k = 0;
    for (let b = bits; b; b &= b - 1) k++;
    count[k]++;
  }
  count.forEach((c, k) => {
    if (c !== C(rows, k)) throw new Error('path count');
  });
  const den = 100n * 2n ** BigInt(rows);
  for (const risk of ['low', 'medium', 'high']) {
    const m = plinkoRow(rows, risk).map(h);
    let num = 0n;
    let sq = 0n;
    for (let k = 0; k <= rows; k++) {
      num += count[k] * m[k];
      sq += count[k] * m[k] * m[k];
    }
    if (num * 100n === den * 99n) plinkoExact++;
    cells.push(`${percent(num, den)}%`);
    // SD in bets: sqrt(E[m^2] - E[m]^2), m in units of the bet.
    const n = 2 ** rows;
    const mean = Number(num) / 100 / n;
    sds.push(Math.sqrt(Number(sq) / 10_000 / n - mean * mean).toFixed(3));
    const st = STAKE_PLINKO[rows][risk].map(h).reduce((a, x, k) => a + count[k] * x, 0n);
    stakes.push(`${percent(st, den)}%`);
    stakeReturns.push([Number(st) / Number(den), `${percent(st, den)}% (${rows} rows ${risk})`]);
  }
  console.log(`| ${rows} | ${cells.join(' | ')} | ${sds.join(' / ')} | 1 in ${(2 ** (rows - 1)).toLocaleString('en-US')} | ${stakes.join(' / ')} |`);
}
stakeReturns.sort((a, b) => a[0] - b[0]);
console.log(`${plinkoExact} of 27 boards return exactly 99%. Stake's print returns ${stakeReturns[0][1]} to ${stakeReturns.at(-1)[1]}; exactly 99% on ${stakeReturns.filter((x) => x[0] === 0.99).length}`);

// ---------------------------------------------------------------------------------------------
// Dice: 10,000 rolls (0.00-99.99 as 0-9999). Roll Under T wins on roll < T (T winning rolls);
// Roll Over T wins on roll > T (9999 - T). A win is worth bet * 9900 / chance cents. It pays the
// whole cents, and one more with a chance of exactly the part of a cent left over.

console.log('\nDICE: all 10,000 rolls against every target, on both sides, with the fair draw for the part of a cent');
const diceWin = (bet, over, target) => {
  let won = 0n;
  for (let roll = 0; roll < 10_000; roll++) if (over ? roll > target : roll < target) won++;
  const whole = (BigInt(bet) * 9_900n) / won;
  const rest = BigInt(bet) * 9_900n - whole * won; // the part of a cent is rest / won
  return { won, whole, rest };
};
/** What comes back over all 10,000 rolls, in cents x the chance's count: won rolls x the mean win. */
const diceBack = ({ won, whole, rest }) => won * (whole * (won - rest) + (whole + 1n) * rest);
const DICE_BETS = [100, 200, 500, 700, 1_000, 2_500, 10_000, 100_000, 10_000_000];
let diceExact = 0;
let diceAll = 0;
let diceWhole = 0;
for (let c = 1; c <= 9_800; c++) {
  for (const [over, target] of [[false, c], [true, 9_999 - c]]) {
    for (const bet of DICE_BETS) {
      // the rolls won don't depend on the bet: count them once a side
      const w = bet === DICE_BETS[0] ? diceWin(bet, over, target) : { won: BigInt(c), whole: (BigInt(bet) * 9_900n) / BigInt(c), rest: (BigInt(bet) * 9_900n) % BigInt(c) };
      if (w.won !== BigInt(c)) throw new Error('winning rolls');
      diceAll++;
      if (diceBack(w) * 100n === 99n * 10_000n * BigInt(bet) * w.won) diceExact++;
      if (bet === 100 && !over && w.rest === 0n) diceWhole++;
    }
  }
}
console.log(`exactly 99% in ${diceExact.toLocaleString('en-US')} of ${diceAll.toLocaleString('en-US')} cases (9,800 chances, both sides, ${DICE_BETS.length} bets from $1 to $100,000)`);
console.log(`at $1 a win is worth whole cents at ${diceWhole} of the 9,800 chances; at the others the part of a cent is drawn`);
console.log('| Win chance | Multiplier | A $1 win pays | Return | SD at $1 (bets) |');
console.log('|---:|---:|---|---:|---:|');
for (const c of [1, 100, 1_000, 2_500, 3_333, 4_950, 5_000, 6_000, 7_000, 9_000, 9_706, 9_800]) {
  const w = diceWin(100, false, c);
  const money = (x) => `$${(Number(x) / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
  const part = Number(w.rest) / Number(w.won);
  const pays = w.rest === 0n ? money(w.whole) : `${money(w.whole)}, or ${money(w.whole + 1n)} on ${(part * 100).toFixed(2)}% of wins`;
  const p = c / 10_000;
  const [lo, hi] = [Number(w.whole) / 100, Number(w.whole + 1n) / 100];
  const sd = Math.sqrt(p * (lo * lo * (1 - part) + hi * hi * part) - 0.99 * 0.99);
  console.log(`| ${(c / 100).toFixed(2)}% | ${(9900 / c).toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}× | ${pays} | ${percent(diceBack(w), 10_000n * 100n * w.won, 4)}% | ${sd.toFixed(3)} |`);
}

// ---------------------------------------------------------------------------------------------
// Limbo: R = floor(99 / U) in hundredths, clamped to [100, 10^8], U uniform on (0, 1).
// R >= X exactly when U <= 99 / X, so P(R >= X) = 99 / X and a bet on X returns
// X * 99 / X / 100 = 99%. This checks the draw's interval arithmetic (the engine's method,
// rebuilt here) against that boundary at every X up to 20,000 and a spread above.

console.log('\nLIMBO: P(R >= X) = 99/X, checked at the boundary U = 99/X for each X');
const CAP = 100_000_000n;
const clampR = (x) => (x < 100n ? 100n : x > CAP ? CAP : x);
/** The engine's draw on a fixed digit sequence of U (base 2^32, most significant first). */
function drawOn(digits) {
  let num = 99n;
  let a = 0n;
  for (const d of digits) {
    a = (a << 32n) | d;
    num <<= 32n;
    const lo = clampR(num / (a + 1n));
    const hi = a === 0n ? CAP : clampR(num / a);
    if (lo === hi) return lo;
  }
  throw new Error('undecided');
}
const words = (x, k) => Array.from({ length: k }, (_, i) => (x >> (32n * BigInt(k - 1 - i))) & 0xffffffffn);
let checked = 0;
const targets = [];
for (let X = 101; X <= 20_000; X++) targets.push(X);
for (let X = 20_000; X <= 100_000_000; X = Math.ceil(X * 1.013)) targets.push(X);
targets.push(100_000_000);
for (const X of targets) {
  const k = 3;
  const edge = (99n << (32n * BigInt(k))) / BigInt(X);
  const below = drawOn(words(edge - 1n, k).concat([0x9e3779b9n]));
  const above = drawOn(words(edge + 1n, k).concat([0x9e3779b9n]));
  if (below !== BigInt(X) || above !== BigInt(X - 1)) throw new Error(`boundary at ${X}`);
  checked++;
}
console.log(`boundary exact at ${checked.toLocaleString('en-US')} targets from 1.01x to 1,000,000x; every target returns 99.000000%`);
console.log('| Target | Win chance | SD per bet |');
console.log('|---:|---:|---:|');
for (const X of [101, 150, 200, 1_000, 10_000, 100_000, 1_000_000, 100_000_000]) {
  const p = 99 / X;
  const x = X / 100;
  const sd = Math.sqrt(p * x * x - 0.99 * 0.99);
  console.log(`| ${x.toLocaleString('en-US', { minimumFractionDigits: 2 })}× | ${(p * 100).toPrecision(4)}% | ${sd.toFixed(4)} |`);
}

// ---------------------------------------------------------------------------------------------
// Keno: 40 numbers, 10 drawn. For p picks the number of 10-sets with exactly h hits is
// C(p, h) * C(40 - p, 10 - h); summed over h it is C(40, 10).

const KENO = {
  classic: [[0, 3.96], [0, 1.89, 4.56], [0, 1, 3.08, 10.61], [0, 0.78, 1.84, 5, 22.81], [0, 0.24, 1.4, 4.14, 16.6, 36.46], [0, 0, 1, 3.68, 7, 16.7, 38.92], [0, 0, 0.46, 3.02, 4.5, 14.01, 31.1, 60.6], [0, 0, 0, 2.2, 4, 13, 21.8, 55.2, 69.87], [0, 0, 0, 1.56, 2.99, 7.95, 15, 44, 59.6, 85.68], [0, 0, 0, 1.4, 2.26, 4.46, 7.98, 17, 49.4, 79.2, 100.2]],
  low: [[0.7, 1.86], [0, 2.01, 3.76], [0, 1.1, 1.38, 26.11], [0, 0, 2.2, 7.89, 90.51], [0, 0, 1.5, 4.21, 13, 300.46], [0, 0, 1.1, 2, 6.2, 100, 698.47], [0, 0, 1.1, 1.6, 3.51, 14.97, 226, 699], [0, 0, 1.1, 1.5, 1.99, 5.55, 39, 101, 790.67], [0, 0, 1.1, 1.3, 1.7, 2.47, 7.52, 50, 251.34, 1002], [0, 0, 1.09, 1.22, 1.3, 1.8, 3.47, 12.9, 50.3, 250, 1008.87]],
  medium: [[0.4, 2.76], [0, 1.8, 5.16], [0, 0, 2.8, 50.01], [0, 0, 1.7, 10.04, 100.26], [0, 0, 1.4, 4, 14, 391.46], [0, 0, 0, 3, 9, 181, 704.22], [0, 0, 0, 2, 7, 30, 401, 806.87], [0, 0, 0, 2, 4, 11, 67.6, 401, 907.07], [0, 0, 0, 2, 2.5, 5.02, 15.02, 100, 502.48, 1002], [0, 0, 0, 1.6, 2.01, 3.99, 6.9, 25.8, 100.1, 503, 999.84]],
  high: [[0, 3.96], [0, 0, 17.16], [0, 0, 0, 81.51], [0, 0, 0, 10, 259.41], [0, 0, 0, 4.49, 48, 454.96], [0, 0, 0, 0, 11, 350, 710.22], [0, 0, 0, 0, 7, 90, 401, 806.87], [0, 0, 0, 0, 5, 20, 270.2, 604, 907.07], [0, 0, 0, 0, 4, 11.02, 56.2, 496, 798, 1005], [0, 0, 0, 0, 3.5, 8.01, 13, 62, 503, 796, 1011.6]],
};
/** The tables they started from: Stake's print. */
const STAKE_KENO = {
  classic: [[0, 3.96], [0, 1.9, 4.5], [0, 1, 3.1, 10.4], [0, 0.8, 1.8, 5, 22.5], [0, 0.25, 1.4, 4.1, 16.5, 36], [0, 0, 1, 3.68, 7, 16.5, 40], [0, 0, 0.47, 3, 4.5, 14, 31, 60], [0, 0, 0, 2.2, 4, 13, 22, 55, 70], [0, 0, 0, 1.55, 3, 8, 15, 44, 60, 85], [0, 0, 0, 1.4, 2.25, 4.5, 8, 17, 50, 80, 100]],
  low: [[0.7, 1.85], [0, 2, 3.8], [0, 1.1, 1.38, 26], [0, 0, 2.2, 7.9, 90], [0, 0, 1.5, 4.2, 13, 300], [0, 0, 1.1, 2, 6.2, 100, 700], [0, 0, 1.1, 1.6, 3.5, 15, 225, 700], [0, 0, 1.1, 1.5, 2, 5.5, 39, 100, 800], [0, 0, 1.1, 1.3, 1.7, 2.5, 7.5, 50, 250, 1000], [0, 0, 1.1, 1.2, 1.3, 1.8, 3.5, 13, 50, 250, 1000]],
  medium: [[0.4, 2.75], [0, 1.8, 5.1], [0, 0, 2.8, 50], [0, 0, 1.7, 10, 100], [0, 0, 1.4, 4, 14, 390], [0, 0, 0, 3, 9, 180, 710], [0, 0, 0, 2, 7, 30, 400, 800], [0, 0, 0, 2, 4, 11, 67, 400, 900], [0, 0, 0, 2, 2.5, 5, 15, 100, 500, 1000], [0, 0, 0, 1.6, 2, 4, 7, 26, 100, 500, 1000]],
  high: [[0, 3.96], [0, 0, 17.1], [0, 0, 0, 81.5], [0, 0, 0, 10, 259], [0, 0, 0, 4.5, 48, 450], [0, 0, 0, 0, 11, 350, 710], [0, 0, 0, 0, 7, 90, 400, 800], [0, 0, 0, 0, 5, 20, 270, 600, 900], [0, 0, 0, 0, 4, 11, 56, 500, 800, 1000], [0, 0, 0, 0, 3.5, 8, 13, 63, 500, 800, 1000]],
};
const KENO_RISKS = ['classic', 'low', 'medium', 'high'];

console.log('\nKENO: the paytables (rows are picks, columns hits)');
const kenoPairs = [];
for (const risk of KENO_RISKS) {
  console.log(`${risk[0].toUpperCase()}${risk.slice(1)}`);
  console.log('| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |');
  console.log('|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  KENO[risk].forEach((row, i) => {
    if (row.length !== i + 2 || STAKE_KENO[risk][i].length !== i + 2) throw new Error(`${risk} ${i + 1}: length`);
    row.forEach((m, hits) => {
      if (m || STAKE_KENO[risk][i][hits]) kenoPairs.push([m, STAKE_KENO[risk][i][hits], `${risk}, ${i + 1} picks, ${hits} hit${hits === 1 ? '' : 's'}`]);
    });
    console.log(`| ${i + 1} | ${Array.from({ length: 11 }, (_, hits) => (hits < row.length ? `${row[hits]}×` : '')).join(' | ')} |`);
  });
}
console.log(`Against Stake's print (every pay above 0): ${moved(kenoPairs)}`);

console.log('\nKENO: return per table = sum over hits of C(p,h) C(40-p,10-h) mult_h, over C(40,10)');
const ALL = C(40, 10);
console.log(`C(40,10) = ${ALL.toLocaleString('en-US')}`);
let kenoExact = 0;
const kenoStake = [];
const kenoSd = [];
for (let p = 1; p <= 10; p++) {
  const stakes = [];
  const sds = [];
  let total = 0n;
  for (let hits = 0; hits <= p; hits++) total += C(p, hits) * C(40 - p, 10 - hits);
  if (total !== ALL) throw new Error('hit counts');
  for (const risk of KENO_RISKS) {
    const sums = (table) => table[risk][p - 1].map(h).reduce(([a, b], m, hits) => {
      const ways = C(p, hits) * C(40 - p, 10 - hits);
      return [a + ways * m, b + ways * m * m];
    }, [0n, 0n]);
    const [num, sq] = sums(KENO);
    if (num === 99n * ALL) kenoExact++;
    const mean = Number(num) / 100 / Number(ALL);
    sds.push(Math.sqrt(Number(sq) / 10_000 / Number(ALL) - mean * mean).toFixed(3));
    stakes.push(`${percent(sums(STAKE_KENO)[0], ALL * 100n, 4)}%`);
  }
  kenoSd.push(`| ${p} | ${sds.join(' | ')} |`);
  kenoStake.push(`| ${p} | ${stakes.join(' | ')} |`);
}
console.log(`${kenoExact} of 40 tables return exactly 99% (the sum is 99 x C(40,10) = ${(99n * ALL).toLocaleString('en-US')} hundredths)`);
console.log('SD per game, in bets:');
console.log('| Picks | Classic | Low | Medium | High |');
console.log('|---:|---:|---:|---:|---:|');
kenoSd.forEach((l) => console.log(l));
console.log("Stake's print returns:");
console.log('| Picks | Classic | Low | Medium | High |');
console.log('|---:|---:|---:|---:|---:|');
kenoStake.forEach((l) => console.log(l));
console.log('Hit probabilities:');
console.log('| Picks | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |');
console.log('|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (let p = 1; p <= 10; p++) {
  const row = Array.from({ length: 11 }, (_, hits) => {
    if (hits > p) return '';
    const ways = C(p, hits) * C(40 - p, 10 - hits);
    const pc = (Number(ways) / Number(ALL)) * 100;
    return `${pc < 0.1 ? pc.toPrecision(3) : percent(ways * 10_000n, ALL * 10_000n, 4)}%`;
  });
  console.log(`| ${p} | ${row.join(' | ')} |`);
}
