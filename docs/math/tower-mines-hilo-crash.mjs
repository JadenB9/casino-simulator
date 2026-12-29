#!/usr/bin/env node
// Exact figures for Tower, Mines, Hi-Lo and Crash (docs/rules/online-games.md §5 to §8), worked out
// here from the rules alone in integer and BigInt arithmetic, without importing any game code. A win
// at Tower, Mines and Hi-Lo is worth its exact multiplier: the part of a cent left over is paid as a
// fair draw, and that draw is part of every return below.
// The unit tests check the same numbers a second time through the engines themselves.
//
//   node docs/math/tower-mines-hilo-crash.mjs

const pct = (num, den, digits = 4) => {
  // num/den as a percentage with `digits` decimals, rounded half up, from BigInts
  const n = BigInt(num) * 10n ** BigInt(digits + 2);
  const d = BigInt(den);
  const q = (2n * n + d) / (2n * d);
  const s = q.toString().padStart(digits + 1, '0');
  return `${s.slice(0, -digits)}.${s.slice(-digits)}%`;
};
const mult = (h) => `${(Number(h) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
/** An exact multiplier, num/den hundredths, as the pages show it: two decimals, or up to four when
 *  it is under 100× and falls between two hundredths. */
const show = (num, den) => {
  const [n, d] = [BigInt(num), BigInt(den)];
  const digits = n % d === 0n || n >= 10_000n * d ? 2 : 4;
  const scale = 10n ** BigInt(digits);
  const q = (2n * n * scale + 100n * d) / (200n * d);
  return `${(Number(q) / Number(scale)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: digits })}×`;
};
const gcd = (a, b) => {
  while (b) [a, b] = [b, a % b];
  return a;
};
/** A win worth num/den cents pays the whole cents, and one more with a chance of exactly the part
 *  left over: what it pays on average, over den, from the two payouts and their chances. */
const paid = (num, den) => {
  const whole = num / den;
  const rest = num % den;
  return whole * (den - rest) + (whole + 1n) * rest;
};
/** True when a win that comes up `ways` times in `all`, at mn/md hundredths, returns exactly 99% of
 *  the bet at every one of these bets, cent draw included. */
const BETS = [100n, 700n, 2_500n, 100_000n, 10_000_000n];
const is99 = (ways, all, mn, md) => BETS.every((bet) => ways * paid(bet * mn, 100n * md) * 100n === all * 99n * bet * 100n * md);

// ---------------------------------------------------------------------------------------------
console.log('§5 TOWER: 9 rows; multiplier after k eggs = 99 × tiles^k / eggs^k hundredths, unrounded');
const TOWER = [
  ['Easy', 4, 1],
  ['Medium', 3, 1],
  ['Hard', 2, 1],
  ['Expert', 3, 2],
  ['Master', 4, 3],
];
{
  const ladders = [];
  let cells = 0;
  for (const [name, tiles, bad] of TOWER) {
    const eggs = tiles - bad;
    // every way to lay the dragons on one row, as bits: each tile is an egg in eggs/tiles of them
    const sets = Array.from({ length: 2 ** tiles }, (_, b) => b).filter((b) => [...b.toString(2)].filter((x) => x === '1').length === bad);
    for (let t = 0; t < tiles; t++) if (sets.filter((b) => !(b & (1 << t))).length * tiles !== sets.length * eggs) throw new Error(`${name}: tile ${t}`);
    const rows = [];
    for (let k = 1; k <= 9; k++) {
      const T = BigInt(tiles) ** BigInt(k);
      const E = BigInt(eggs) ** BigInt(k);
      if (!is99(E, T, 99n * T, E)) throw new Error(`${name} row ${k}`);
      // one more row is a fair bet: eggs/tiles × m(k+1) = m(k)
      if (BigInt(eggs) * (T * BigInt(tiles)) * E !== BigInt(tiles) * T * (E * BigInt(eggs))) throw new Error('fair');
      cells++;
      rows.push(show(99n * T, E));
    }
    ladders.push(rows);
  }
  console.log('| Row | Easy | Medium | Hard | Expert | Master |');
  console.log('|---:|---:|---:|---:|---:|---:|');
  for (let k = 0; k < 9; k++) console.log(`| ${k + 1} | ${ladders.map((l) => l[k]).join(' | ')} |`);
  console.log(`all ${cells} rows return exactly 99% at ${BETS.length} bets from $1 to $100,000, and each further row is a fair bet`);
}

// ---------------------------------------------------------------------------------------------
console.log('\n§6 MINES: 25 tiles; multiplier after k gems with m mines = 99 × C(25,k) / C(25−m,k) hundredths, unrounded');
const C = (n, k) => {
  if (k < 0 || k > n) return 0n;
  let c = 1n;
  for (let i = 0n; i < BigInt(k); i++) c = (c * (BigInt(n) - i)) / (i + 1n);
  return c;
};
{
  let cells = 0;
  let whole = 0;
  let top = [0n, 1n, []];
  const line = (m) => {
    const all = Array.from({ length: 25 - m }, (_, i) => show(99n * C(25, i + 1), C(25 - m, i + 1)).slice(0, -1));
    return `| ${m} | ${Array.from({ length: 10 }, (_, i) => all[i] ?? '').join(' | ')} | ${all.at(-1)} (${all.length}) |`;
  };
  for (let m = 1; m <= 24; m++) {
    for (let k = 1; k <= 25 - m; k++) {
      const [num, den] = [99n * C(25, k), C(25 - m, k)];
      // the share of mine sets that miss k given tiles is the same ratio
      if (C(25 - k, m) * C(25, k) !== C(25 - m, k) * C(25, m)) throw new Error('sets');
      if (!is99(C(25 - m, k), C(25, k), num, den)) throw new Error(`${m} mines, ${k} gems`);
      cells++;
      if (num % den === 0n) whole++;
      if (num * top[1] > top[0] * den) top = [num, den, [`${m} mines, ${k} gems`]];
      else if (num * top[1] === top[0] * den) top[2].push(`${m} mines, ${k} gems`);
    }
  }
  console.log('| Mines | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Every gem |');
  console.log('|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (let m = 1; m <= 24; m++) console.log(line(m));
  console.log(`all ${cells} cells return exactly 99% at ${BETS.length} bets from $1 to $100,000; ${whole} of the multipliers are whole hundredths`);
  console.log(`the largest is ${show(top[0], top[1])}: ${top[2].join(' and ')}`);
}

// ---------------------------------------------------------------------------------------------
console.log('\n§7 HI-LO: ranks A=1..K=13, each 1/13; after wins at c1, c2, ... ranks of 13 the multiplier is 0.99 × Π 13/c');
const winCount = (r, g) => (g === 'hi' ? (r === 1 ? 12 : r === 13 ? 1 : 14 - r) : r === 1 ? 1 : r === 13 ? 12 : r);
const wins = (r, g, n) => (g === 'hi' ? (r === 1 ? n > 1 : r === 13 ? n === 13 : n >= r) : r === 1 ? n === 1 : r === 13 ? n < 13 : n <= r);
const RANKS = Array.from({ length: 13 }, (_, i) => i + 1);
const NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
for (const r of RANKS) {
  for (const g of ['hi', 'lo']) if (RANKS.filter((n) => wins(r, g, n)).length !== winCount(r, g)) throw new Error('counts');
}
console.log('| Card | Higher (or same) | Lower (or same) |');
console.log('|---|---|---|');
for (const r of RANKS) {
  const word = (g) => (r === 1 ? (g === 'hi' ? ' (Higher)' : ' (Same)') : r === 13 ? (g === 'hi' ? ' (Same)' : ' (Lower)') : '');
  const cell = (g) => `${winCount(r, g)}/13, ${show(1287, winCount(r, g))}${word(g)}`;
  console.log(`| ${NAMES[r]} | ${cell('hi')} | ${cell('lo')} |`);
}
console.log('\n| Winning ranks c | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
const upTo12 = Array.from({ length: 12 }, (_, i) => i + 1);
console.log(`| First guess, 12.87/c | ${upTo12.map((c) => show(1287, c)).join(' | ')} |`);
console.log(`| Each guess after it, 13/c | ${upTo12.map((c) => show(1300, c)).join(' | ')} |`);
for (const c of upTo12) if (!is99(BigInt(c), 13n, 1287n, BigInt(c))) throw new Error('first guess');

/** Exactly what a plan returns over every path of ranks: `play(card, counts, skips)` says hi, lo,
 *  skip or cash. Every card drawn is one of 13 ranks; the round pays the mean of its cent draw. */
const plan = (play) => {
  let num = 0n;
  let den = 1n;
  let paths = 0;
  const add = (n, d) => {
    num = num * d + n * den;
    den *= d;
    const g = gcd(num, den);
    num /= g;
    den /= g;
  };
  const walk = (r, counts, skips, drawn) => {
    const say = play(r, counts, skips);
    if (say === 'cash') {
      paths++;
      const n = 99n * 13n ** BigInt(counts.length);
      const d = counts.reduce((a, c) => a * BigInt(c), 1n);
      // on a $7 bet: cents back, over cents bet, over the 13^drawn paths as likely as this one
      add(paid(7n * n, d), d * 700n * 13n ** BigInt(drawn));
      return;
    }
    for (const next of RANKS) {
      if (say === 'skip') walk(next, counts, skips + 1, drawn + 1);
      else if (wins(r, say, next)) walk(next, [...counts, winCount(r, say)], skips, drawn + 1);
      else paths++;
    }
  };
  for (const r of RANKS) walk(r, [], 0, 1);
  return [num, den, paths];
};
const likelier = (r) => (winCount(r, 'hi') >= winCount(r, 'lo') ? 'hi' : 'lo');
const other = (r) => (likelier(r) === 'hi' ? 'lo' : 'hi');
const worth = (counts) => counts.reduce((m, c) => (m * 13) / c, 0.99);
console.log('\n| Plan (exact, over every path of ranks) | Paths | Return |');
console.log('|---|---:|---:|');
for (const [label, play] of [
  ['The likelier side once, cash out', (r, c) => (c.length === 1 ? 'cash' : likelier(r))],
  ['The likelier side twice, cash out', (r, c) => (c.length === 2 ? 'cash' : likelier(r))],
  ['The likelier side three times, cash out', (r, c) => (c.length === 3 ? 'cash' : likelier(r))],
  ['The long shot twice, cash out', (r, c) => (c.length === 2 ? 'cash' : other(r))],
  ['Higher three times whatever shows, cash out', (r, c) => (c.length === 3 ? 'cash' : 'hi')],
  ['Skip a 6, 7 or 8 (twice at most), then the likelier side twice', (r, c, s) => (c.length === 2 ? 'cash' : c.length === 0 && s < 2 && r >= 6 && r <= 8 ? 'skip' : likelier(r))],
  ['The likelier side until it pays 2× or three are right, cash out', (r, c) => (c.length === 3 || (c.length && worth(c) >= 2) ? 'cash' : likelier(r))],
]) {
  const [num, den, paths] = plan(play);
  if (num * 100n !== den * 99n) throw new Error(`${label}: ${pct(num, den, 8)}`);
  console.log(`| ${label} | ${paths.toLocaleString('en-US')} | ${pct(num, den)} |`);
}

// ---------------------------------------------------------------------------------------------
console.log('\n§8 CRASH: m(t) = e^(0.00006 t); crash point c in hundredths with P(c > k) = 99/k, 100 ≤ k < 1,000,000');
const RATE = 0.00006;
const timeTo = (k) => (k <= 100 ? 0 : Math.ceil(Math.log(k / 100) / RATE));
for (const k of [101, 150, 200, 300, 500, 1_000, 10_000, 100_000, 1_000_000]) console.log(`  ${mult(k).padStart(12)} at ${(timeTo(k) / 1000).toFixed(3)} s`);
// The sampler: 1 in 100 at 1.00×, else a bisection of (100, CAP] whose coin at (lo, hi], mid is
// (S(mid) − S(hi)) / (S(lo) − S(hi)), S(x) = 99/x below the cap, 0 at it. Check every coin of the
// production tree against that in integers, and every leaf for a small cap in exact fractions.
const CAP = 1_000_000;
const coin = (lo, hi, mid, cap) => (hi >= cap ? [lo, mid] : [lo * (hi - mid), mid * (hi - lo)]);
let nodes = 0;
const stack = [[100, CAP]];
while (stack.length) {
  const [lo, hi] = stack.pop();
  if (hi - lo === 1) continue;
  const mid = Math.floor((lo + hi) / 2);
  const [num, den] = coin(lo, hi, mid, CAP);
  const L = BigInt(lo);
  const M = BigInt(mid);
  const H = BigInt(hi);
  const S = (x) => (99n * L * M * H) / x;
  const sHi = hi === CAP ? 0n : S(H);
  if (!(Number.isSafeInteger(den) && BigInt(num) * (S(L) - sHi) === BigInt(den) * (S(M) - sHi))) throw new Error(`coin ${lo} ${mid} ${hi}`);
  nodes++;
  stack.push([mid, hi], [lo, mid]);
}
console.log(`  every one of the ${nodes.toLocaleString('en-US')} coins of the production tree is exact`);
{
  const cap = 2_000;
  const leaves = new Map([[100, [1n, 100n]]]);
  const st = [[100, cap, 99n, 100n]];
  while (st.length) {
    const [lo, hi, pn, pd] = st.pop();
    if (hi - lo === 1) {
      leaves.set(hi, [pn, pd]);
      continue;
    }
    const mid = Math.floor((lo + hi) / 2);
    const [num, den] = coin(lo, hi, mid, cap);
    st.push([mid, hi, pn * BigInt(num), pd * BigInt(den)], [lo, mid, pn * BigInt(den - num), pd * BigInt(den)]);
  }
  for (const [k, [pn, pd]] of leaves) {
    const [wn, wd] = k === 100 ? [1n, 100n] : k < cap ? [99n, BigInt(k * (k - 1))] : [99n, BigInt(cap - 1)];
    if (pn * wd !== wn * pd) throw new Error(`leaf ${k}`);
  }
  console.log(`  every leaf of the tree for a cap of 20.00× has P(c = k) = 99/(k(k−1)) exactly (${leaves.size} leaves)`);
}
console.log('  target | wins (0.99/x) | pays | return | SD per bet');
for (const k of [101, 150, 200, 500, 1_000, 10_000, 100_000, 999_999]) {
  const p = 99 / k;
  const x = k / 100;
  const sd = Math.sqrt(p * x * x - 0.99 ** 2);
  console.log(`  ${mult(k).padStart(10)} | ${(100 * p).toPrecision(4)}% | ${mult(k)} | 99.0000% | ${sd.toFixed(3)}`);
}
