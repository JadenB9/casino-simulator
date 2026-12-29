// Equal odds: every game on the online lounge's computers returns exactly 99.00%, at every setting,
// every stop and every bet. Proved here in whole numbers, one game after another; the engines are
// held to these rules in each game's own test, and played by the million in its Monte Carlo.

import { describe, it, expect } from 'vitest';
import { CATALOG } from '../src/games/catalog.ts';
import { GAME_EDGE } from '../src/feats.ts';
import { chance, fairCents } from '../src/games/exact.ts';
import * as plinko from '../src/games/plinko/rules.ts';
import * as tower from '../src/games/tower/rules.ts';
import * as mines from '../src/games/mines/rules.ts';
import * as dice from '../src/games/dice/rules.ts';
import * as limbo from '../src/games/limbo/rules.ts';
import * as keno from '../src/games/keno/rules.ts';
import * as hilo from '../src/games/hilo/rules.ts';
import * as crash from '../src/games/crash/rules.ts';
import * as coinflip from '../src/games/coinflip/rules.ts';
import * as wheel from '../src/games/wheel/rules.ts';
import * as cases from '../src/games/cases/rules.ts';
import * as diamonds from '../src/games/diamonds/rules.ts';
import { DIFFICULTIES as LEVELS, choose } from '../src/games/climb.ts';
import { crossing } from '../src/games/crossing/rules.ts';
import { pump } from '../src/games/pump/rules.ts';
import * as snakes from '../src/games/snakes/rules.ts';
import * as rps from '../src/games/rps/rules.ts';
import { queuedRng } from './online-rng.ts';

/** ways / all × num / den is exactly 99/100 of the bet (all in cents). */
function is99(ways: bigint, all: bigint, num: bigint, den: bigint, bet = 100n): boolean {
  return ways * num * 100n === all * den * bet * 99n;
}
const BETS = [100, 700, 2_500, 100_000, 10_000_000];

describe('the part of a cent left over is a fair bet', () => {
  it('draws true with probability exactly num / den', () => {
    // One word decides unless it equals the fraction's own next 32 bits, and then what is left of
    // the fraction is drawn the same way: P = (digit + rest / den) / 2^32, which is num / den.
    const W = 2n ** 32n;
    for (const den of [2n, 3n, 7n, 9n, 100n, 6_561n, 5_200_300n, 10n ** 30n + 57n]) {
      for (const num of [1n, 2n, den / 3n, den / 2n, den - 1n]) {
        if (num >= den || num === 0n) continue;
        const digit = (num * W) / den;
        const rest = (num * W) % den;
        expect(digit * den + rest).toBe(num * W);
        const word = Number(digit);
        if (word > 0) expect(chance(queuedRng([word - 1]), num, den)).toBe(true);
        if (word < 2 ** 32 - 1) expect(chance(queuedRng([word + 1]), num, den)).toBe(false);
        // on the boundary the next word is read, against the rest
        if (rest === 0n) expect(chance(queuedRng([word]), num, den)).toBe(false);
        else {
          const next = Number((rest * W) / den);
          if (next > 0) expect(chance(queuedRng([word, next - 1]), num, den)).toBe(true);
          if (next < 2 ** 32 - 1) expect(chance(queuedRng([word, next + 1]), num, den)).toBe(false);
        }
      }
    }
  });

  it('pays the whole cents, and one more for the part left over when it wins', () => {
    const low = () => queuedRng([0]);
    const high = () => queuedRng([2 ** 32 - 1]);
    expect(fairCents({ num: 1_000n, den: 10n }, high())).toBe(100);
    expect(fairCents({ num: 1_000n, den: 10n }, low())).toBe(100);
    expect(fairCents({ num: 1_485n, den: 10n }, low())).toBe(149);
    expect(fairCents({ num: 1_485n, den: 10n }, high())).toBe(148);
  });
});

describe('every online game returns exactly 99%', () => {
  it('covers every game in the lounge', () => {
    const online = Object.values(CATALOG).filter((g) => g.online).map((g) => g.id).sort();
    expect(online).toEqual(['cases', 'coinflip', 'crash', 'crossing', 'diamonds', 'dice', 'hilo', 'keno', 'limbo', 'mines', 'plinko', 'pump', 'rps', 'snakes', 'tower', 'wheel']);
    for (const id of online) expect(GAME_EDGE[id], id).toBe(0.01);
  });

  it('Plinko: all 27 boards', () => {
    for (const rows of plinko.ROWS) for (const risk of plinko.RISKS) {
      let sum = 0n;
      for (let k = 0; k <= rows; k++) sum += BigInt(plinko.choose(rows, k)) * BigInt(plinko.MULTS[rows][risk][k]!);
      expect(sum, `${rows} ${risk}`).toBe(99n * 2n ** BigInt(rows));
      expect(plinko.boardRtp(rows, risk)).toBe(0.99);
    }
  });

  it('Keno: all 40 tables', () => {
    for (const risk of keno.RISKS) for (let p = 1; p <= keno.MAX_PICKS; p++) {
      let sum = 0n;
      for (let h = 0; h <= p; h++) sum += BigInt(keno.hitWays(p, h)) * BigInt(keno.multFor(risk, p, h));
      expect(sum, `${risk} ${p}`).toBe(99n * BigInt(keno.DRAWS));
      expect(keno.tableRtp(risk, p)).toBeCloseTo(0.99, 14);
    }
  });

  it('Tower: every row of every difficulty, at every bet', () => {
    for (const d of tower.DIFFICULTIES) for (let k = 1; k <= tower.LEVELS; k++) for (const bet of BETS) {
      const w = tower.worth(bet, d, k);
      const ok = is99(BigInt(tower.eggs(d)) ** BigInt(k), BigInt(tower.SPECS[d].tiles) ** BigInt(k), w.num, w.den, BigInt(bet));
      expect(ok, `${d} row ${k} at ${bet}`).toBe(true);
    }
  });

  it('Mines: all 300 cells, at every bet', () => {
    let cells = 0;
    for (let m = mines.MIN_MINES; m <= mines.MAX_MINES; m++) for (let k = 1; k <= mines.gemsOf(m); k++) {
      cells++;
      for (const bet of BETS) {
        const w = mines.worth(bet, m, k);
        const ok = is99(BigInt(mines.choose(mines.TILES - m, k)), BigInt(mines.choose(mines.TILES, k)), w.num, w.den, BigInt(bet));
        expect(ok, `${m} mines, ${k} gems at ${bet}`).toBe(true);
      }
    }
    expect(cells).toBe(300);
  });

  it('Dice: all 9,800 chances, at every bet', () => {
    const bad: string[] = [];
    for (let c = dice.MIN_CHANCE; c <= dice.MAX_CHANCE; c++) for (const bet of BETS) {
      const w = dice.worth(bet, c);
      if (!is99(BigInt(c), BigInt(dice.GRID), w.num, w.den, BigInt(bet))) bad.push(`${c} at ${bet}`);
    }
    expect(bad).toEqual([]);
  });

  it('Limbo: a target of T hundredths wins 99 / T of the time and pays T', () => {
    for (const t of [101, 150, 200, 12_345, 100_000_000]) {
      expect(limbo.winChance(t) * t).toBeCloseTo(99, 9);
      for (const bet of BETS) expect(limbo.winPayout(bet, t)).toBe((bet / 100) * t);
    }
  });

  it('Hi-Lo: any guesses, likely or not, for as long as you like', () => {
    // Every way to guess up to three times over every path of ranks: what each path pays, over all.
    const ranks = Array.from({ length: hilo.RANKS }, (_, i) => i + 1);
    const plans: hilo.Guess[][] = [['hi'], ['lo'], ['hi', 'lo'], ['lo', 'lo'], ['hi', 'hi', 'lo'], ['lo', 'hi', 'lo']];
    for (const plan of plans) {
      let num = 0n;
      let den = 1n;
      const walk = (r: number, depth: number, counts: number[]): void => {
        if (depth === plan.length) {
          const w = hilo.worth(100, counts);
          num = num * w.den + w.num * den;
          den *= w.den;
          const g = gcd(num, den);
          num /= g;
          den /= g;
          return;
        }
        for (const next of ranks) if (hilo.wins(r, plan[depth]!, next)) walk(next, depth + 1, [...counts, hilo.winCount(r, plan[depth]!)]);
      };
      for (const r of ranks) walk(r, 0, []);
      expect(is99(1n, BigInt(hilo.RANKS) ** BigInt(plan.length + 1), num, den), plan.join(' ')).toBe(true);
    }
    // and each guess after the first is a fair bet: 13 / count on a count in 13
    for (let c = 1; c <= 12; c++) expect(hilo.payMult([7, c]) * c).toBeCloseTo(hilo.payMult([7]) * 13, 9);
  });

  it('Crash: the curve passes k with chance 99 / k, and pays k', () => {
    // P(c > k) = 99 / k below the cap: walk the sampler's own coins down to a spread of points
    for (const target of [101, 150, 200, 1_000, 99_999, crash.MAX_AUTO]) {
      let lo = 100;
      let hi = crash.CAP;
      let [num, den] = [99n, 100n];
      while (lo < target) {
        const mid = Math.floor((lo + hi) / 2);
        const [n, d] = crash.splitOdds(lo, hi, mid);
        if (mid <= target) {
          num *= BigInt(n);
          den *= BigInt(d);
          lo = mid;
        } else {
          // P(c > target) = P(c > mid) + P(target < c ≤ mid): take the first part whole
          const above = { num: num * BigInt(n), den: den * BigInt(d) };
          expect(above.num * BigInt(mid)).toBe(above.den * 99n);
          break;
        }
      }
      if (lo === target) expect(num * BigInt(target)).toBe(den * 99n);
    }
  });

  it('Coinflip: every stop from one call to twenty', () => {
    for (let k = 1; k <= coinflip.MAX_STREAK; k++) {
      const { num, den } = coinflip.returnAt(k);
      expect(num * 100).toBe(den * 99);
    }
  });

  it('Wheel: all 15 wheels', () => {
    for (const risk of wheel.RISKS) for (const n of wheel.SEGMENTS) {
      const { num, den } = wheel.wheelReturn(risk, n);
      expect(num * 100, `${risk} ${n}`).toBe(den * 99);
    }
  });

  it('Cases: all four', () => {
    for (const id of cases.CASES) {
      const { num, den } = cases.caseReturn(id);
      expect(num * 100, id).toBe(den * 99);
    }
  });

  it.each([['Crossing', crossing], ['Pump', pump]] as const)('%s: every stop of every difficulty, at every bet', (_name, rules) => {
    for (const d of LEVELS) for (let k = 1; k <= rules.most(d); k++) for (const bet of BETS) {
      const w = rules.rules.worth(bet, { difficulty: d }, Array(k).fill(1));
      const ok = is99(BigInt(choose(rules.most(d), k)), BigInt(choose(rules.total, k)), w.num, w.den, BigInt(bet));
      expect(ok, `${d} stop ${k} at ${bet}`).toBe(true);
    }
  });

  it('Snakes: all five boards, after one roll or two, and a fair bet from there on', () => {
    const marks = [1, 2, 3, 4, 5, 6].flatMap((a) => [1, 2, 3, 4, 5, 6].map((b) => snakes.markOf(a, b)));
    for (const b of snakes.BOARDS) for (const bet of BETS) {
      const one = marks.reduce((n, m) => n + snakes.worth(bet, b, [m]).num, 0n);
      expect(is99(1n, 36n, one, snakes.worth(bet, b, [11]).den, BigInt(bet)), `${b} at ${bet}`).toBe(true);
      const two = marks.reduce((n, m) => n + marks.reduce((k, o) => k + snakes.worth(bet, b, [m, o]).num, 0n), 0n);
      expect(is99(1n, 36n * 36n, two, snakes.worth(bet, b, [11, 11]).den, BigInt(bet)), `${b} twice at ${bet}`).toBe(true);
      // whatever is riding, one more roll is worth the same on average as stopping
      const ride = snakes.worth(bet, b, [11, 66]);
      const next = marks.reduce((n, m) => n + snakes.worth(bet, b, [11, 66, m]).num, 0n);
      expect(next * ride.den).toBe(36n * ride.num * snakes.worth(bet, b, [11, 66, 11]).den);
    }
  });

  it('Rock Paper Scissors: every stop from one win to twenty, draws or not', () => {
    // each throw: a third doubles, a third changes nothing, a third loses, so what rides is worth
    // the same after it as before, and what rides at the start is 0.99 of the bet
    for (let you = 0; you < 3; you++) expect([0, 1, 2].map((h) => rps.beats(you, h)).sort()).toEqual([-1, 0, 1]);
    for (const bet of BETS) for (let w = 0; w <= rps.MAX_WINS; w++) {
      const { num, den } = rps.worth(bet, w);
      expect(is99(1n, 2n ** BigInt(w), num, den, BigInt(bet)), `${w} wins at ${bet}`).toBe(true);
    }
  });

  it('Diamonds: over all 16,807 hands', () => {
    const { num, den } = diamonds.exactReturn();
    expect(num * 100).toBe(den * 99);
  });
});

function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return a;
}
