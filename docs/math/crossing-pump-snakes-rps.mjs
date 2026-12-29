#!/usr/bin/env node
// Exact figures for Crossing, Pump, Snakes and Rock Paper Scissors (docs/rules/online-games.md §13
// to §16), worked out here from the rules alone in integer and BigInt arithmetic, without importing
// any game code. A win is worth its exact multiplier: the part of a cent left over is paid as a fair
// draw, and that draw is part of every return below. The unit tests check the same numbers a second
// time through the engines themselves.
//
//   node docs/math/crossing-pump-snakes-rps.mjs

const pct = (num, den, digits = 4) => {
  // num/den as a percentage with `digits` decimals, rounded half up, from BigInts
  const n = BigInt(num) * 10n ** BigInt(digits + 2);
  const d = BigInt(den);
  const q = (2n * n + d) / (2n * d);
  const s = q.toString().padStart(digits + 1, '0');
  return `${s.slice(0, -digits)}.${s.slice(-digits)}%`;
};
/** An exact multiplier, num/den hundredths, as the pages show it: two decimals, or up to four when
 *  it is under 100× and falls between two hundredths. */
const show = (num, den = 1n) => {
  const [n, d] = [BigInt(num), BigInt(den)];
  const digits = n % d === 0n || n >= 10_000n * d ? 2 : 4;
  const scale = 10n ** BigInt(digits);
  const q = (2n * n * scale + 100n * d) / (200n * d);
  return `${(Number(q) / Number(scale)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: digits })}×`;
};
/** "95.00%" for the likely, "1 in 1,140" for the rest. */
const odds = (ways, all) => (Number(ways) / Number(all) >= 0.01 ? pct(ways, all, 2) : `1 in ${Math.round(Number(all) / Number(ways)).toLocaleString('en-US')}`);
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
const C = (n, k) => {
  if (k < 0 || k > n) return 0n;
  let c = 1n;
  for (let i = 0n; i < BigInt(k); i++) c = (c * (BigInt(n) - i)) / (i + 1n);
  return c;
};
/** The SD of a round that pays x times the bet with probability p and nothing otherwise. */
const sdOf = (p, x) => Math.sqrt(p * x * x - 0.99 ** 2).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

// ---------------------------------------------------------------------------------------------
// Crossing and Pump: `total` tokens, `bad` of them losing ones, drawn one a step without putting
// any back. After k safe steps the multiplier is 0.99 over the chance of getting that far.

const LEVELS = [['Easy', 1], ['Medium', 3], ['Hard', 5], ['Expert', 10]];
const tokens = (title, total, step) => {
  console.log(title);
  console.log(`| Difficulty | Losing tokens of ${total} | Safe ${step}s at most | First ${step} safe | Last ${step} safe | All the way pays | All the way comes up |`);
  console.log('|---|---:|---:|---:|---:|---:|---:|');
  let stops = 0;
  for (const [name, bad] of LEVELS) {
    const most = total - bad;
    // the chance of k safe steps, one draw at a time: (left − bad) / left, as an exact fraction
    let ways = 1n;
    let all = 1n;
    for (let k = 1; k <= most; k++) {
      const left = total - k + 1;
      ways *= BigInt(left - bad);
      all *= BigInt(left);
      if (ways * C(total, k) !== all * C(most, k)) throw new Error(`${name} ${k}: chance`);
      const [mn, md] = [99n * C(total, k), C(most, k)];
      if (!is99(ways, all, mn, md)) throw new Error(`${name} ${k}: return`);
      // one more step is a fair bet: its chance × the next multiplier is this one
      if (k < most && BigInt(most - k) * 99n * C(total, k + 1) * md !== BigInt(total - k) * mn * C(most, k + 1)) throw new Error(`${name} ${k}: fair`);
      stops++;
    }
    console.log(`| ${name} | ${bad} | ${most} | ${odds(BigInt(most), BigInt(total))} | ${odds(1n, BigInt(bad + 1))} | ${show(99n * C(total, most))} | 1 in ${C(total, most).toLocaleString('en-US')} |`);
  }
  console.log(`\n| ${step[0].toUpperCase()}${step.slice(1)} | ${LEVELS.map(([n]) => n).join(' | ')} |`);
  console.log('|---:|---:|---:|---:|---:|');
  for (let k = 1; k < total; k++) {
    console.log(`| ${k} | ${LEVELS.map(([, bad]) => (k > total - bad ? '' : `${show(99n * C(total, k), C(total - bad, k))} (${odds(C(total - bad, k), C(total, k))})`)).join(' | ')} |`);
  }
  console.log(`all ${stops} stops return exactly 99% at ${BETS.length} bets from $1 to $100,000, and each further ${step} is a fair bet`);
  const sds = LEVELS.map(([name, bad]) => `${name} ${[1, 3, 5, 10].map((k) => sdOf(Number(C(total - bad, k)) / Number(C(total, k)), (0.99 * Number(C(total, k))) / Number(C(total - bad, k)))).join(' / ')}`);
  console.log(`SD per round, in bets, stopping after 1 / 3 / 5 / 10: ${sds.join('; ')}`);
};
tokens('§13 CROSSING: 20 tokens, 1, 3, 5 or 10 of them cars; lane k pays 0.99 × C(20,k) / C(20−cars,k)', 20, 'lane');
tokens('\n§14 PUMP: 25 tokens, 1, 3, 5 or 10 of them pins; k pumps pay 0.99 × C(25,k) / C(25−pins,k)', 25, 'pump');

// ---------------------------------------------------------------------------------------------
console.log('\n§15 SNAKES: two dice; the multiplier is 0.99 × the factor of every square landed on');
const SQUARES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
// all 36 falls of two dice, counted by their sum
const WAYS = SQUARES.map((s) => {
  let n = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === s) n++;
  return n;
});
/** Each square's factor in hundredths, 2 to 12; 0 is a snake. */
const BOARDS = {
  Easy: [200, 140, 120, 115, 100, 0, 100, 115, 120, 140, 200],
  Medium: [300, 200, 150, 0, 130, 0, 130, 0, 150, 200, 300],
  Hard: [600, 300, 200, 0, 0, 0, 0, 0, 200, 300, 600],
  Expert: [1000, 400, 0, 0, 0, 0, 0, 0, 0, 400, 1000],
  Master: [1800, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1800],
};
console.log(`| Square | ${SQUARES.join(' | ')} | Snakes | A safe roll | Σ ways × factor |`);
console.log(`|---|${SQUARES.map(() => '---:|').join('')}---:|---:|---:|`);
console.log(`| Ways of 36 | ${WAYS.join(' | ')} | | | |`);
for (const [name, f] of Object.entries(BOARDS)) {
  const sum = f.reduce((a, x, i) => a + x * WAYS[i], 0);
  const safe = f.reduce((a, x, i) => a + (x ? WAYS[i] : 0), 0);
  if (sum !== 3_600) throw new Error(`${name}: a roll isn't a fair bet`);
  console.log(`| ${name} | ${f.map((x) => (x ? show(x) : 'snake')).join(' | ')} | ${f.filter((x) => !x).length} | ${safe}/36 = ${pct(BigInt(safe), 36n, 2)} | ${(sum / 100).toFixed(2)} |`);
}
console.log('\n| Board | Safe for 1 / 2 / 3 / 4 / 5 rolls | SD after 1 / 2 / 3 / 4 / 5 rolls (bets) | The most five rolls pay |');
console.log('|---|---:|---:|---:|');
let sequences = 0;
for (const [name, f] of Object.entries(BOARDS)) {
  const chances = [];
  const sds = [];
  // Every sequence of squares up to five rolls, each as likely as the ways its sums fall, on a $7
  // bet with the cent draw: the return after n rolls is the sum of ways × pay over 36^n.
  let live = [[1n, 99n]]; // [ways, multiplier in hundredths × 100^rolls]
  for (let n = 1; n <= 5; n++) {
    const next = [];
    for (const [w, m] of live) f.forEach((x, i) => x && next.push([w * BigInt(WAYS[i]), m * BigInt(x)]));
    live = next;
    sequences += live.length;
    const all = 36n ** BigInt(n);
    const den = 100n * 100n ** BigInt(n);
    let back = 0n;
    let safe = 0n;
    let sq = 0;
    for (const [w, m] of live) {
      back += w * paid(700n * m, den);
      safe += w;
      sq += (Number(w) / Number(all)) * (Number(m) / Number(den)) ** 2;
    }
    if (back * 100n !== 99n * 700n * all * den) throw new Error(`${name} after ${n}: ${pct(back, 700n * all * den, 8)}`);
    chances.push(odds(safe, all));
    sds.push(Math.sqrt(sq - 0.99 ** 2).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
  }
  const top = 99n * BigInt(Math.max(...f)) ** 5n;
  console.log(`| ${name} | ${chances.join(' / ')} | ${sds.join(' / ')} | ${show(top, 100n ** 5n)} |`);
}
console.log(`every board returns exactly 99% after one, two, three, four and five rolls (${sequences.toLocaleString('en-US')} sequences of safe squares, each weighted by its ways)`);

// ---------------------------------------------------------------------------------------------
console.log('\n§16 ROCK PAPER SCISSORS: a third wins, a third draws, a third loses; w wins pay 99 × 2^w hundredths');
const beats = (you, house) => ['rock scissors', 'paper rock', 'scissors paper'].includes(`${you} ${house}`);
for (const you of ['rock', 'paper', 'scissors']) {
  const n = ['rock', 'paper', 'scissors'].map((house) => (beats(you, house) ? 1 : beats(house, you) ? -1 : 0));
  if ([...n].sort((a, b) => a - b).join() !== '-1,0,1') throw new Error(you);
}
console.log('each hand wins 1 of the 3 throws, draws 1 and loses 1');
console.log('| Hands won | Multiplier | Chance | Return | SD |');
console.log('|---:|---:|---:|---:|---:|');
const THROWS = 200;
for (let stop = 1; stop <= 20; stop++) {
  // alive[w] = sequences of house throws, of 3^t, still going with w wins. The round stops at
  // `stop` wins, or pays what it has at the 200th throw. Counted for any choice of hands.
  let alive = [1n];
  let back = 0n; // hundredths, over 3^200
  let won = 0n;
  for (let t = 1; t <= THROWS; t++) {
    const next = Array.from({ length: stop + 1 }, () => 0n);
    alive.forEach((n, w) => {
      next[w] += n;
      next[w + 1] += n;
    });
    const rest = 3n ** BigInt(THROWS - t);
    back += next[stop] * 99n * 2n ** BigInt(stop) * rest;
    won += next[stop] * rest;
    next[stop] = 0n;
    if (t === THROWS) next.forEach((n, w) => (back += n * 99n * 2n ** BigInt(w)));
    alive = next.slice(0, stop);
  }
  const all = 3n ** BigInt(THROWS);
  if (back * 100n !== 99n * 100n * all) throw new Error(`${stop} wins: ${pct(back, 100n * all, 8)}`);
  // with no end to the draws the chance is 1 / 2^w; the 200-throw limit moves it by less than this
  const off = 1 - (Number((won * 10n ** 18n) / all) / 1e18) * 2 ** stop;
  if (Math.abs(off) > 1e-9) throw new Error(`${stop} wins: chance`);
  if ([1, 2, 3, 4, 5, 6, 8, 10, 15, 20].includes(stop)) {
    console.log(`| ${stop} | ${show(99n * 2n ** BigInt(stop))} | 1 in ${(2 ** stop).toLocaleString('en-US')} | ${pct(back, 100n * all)} | ${sdOf(1 / 2 ** stop, 0.99 * 2 ** stop)} |`);
  }
}
console.log('every stop from 1 win to 20 returns exactly 99%, with every sequence of 200 throws counted');
