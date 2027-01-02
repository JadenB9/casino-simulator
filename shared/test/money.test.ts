import { describe, it, expect } from 'vitest';
import {
  BLOCK, LOAN_AMOUNT, MOST_BLOCKS, STARTING_BALANCE, checkBet, chipBreakdown, chipPile, formatCompact, formatFortune, formatMoney, fortune, isCents, payOdds, toBlocks, within,
} from '../src/money.ts';

describe('money', () => {
  it('starts and lends $50,000', () => {
    expect(STARTING_BALANCE).toBe(5_000_000);
    expect(LOAN_AMOUNT).toBe(5_000_000);
  });

  it('formats', () => {
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(123456)).toBe('$1,234.56');
    expect(formatMoney(5_000_000)).toBe('$50,000');
    expect(formatMoney(-250)).toBe('−$2.50');
    expect(formatMoney(3750, { sign: true })).toBe('+$37.50');
    expect(formatCompact(5_000_000)).toBe('$50K');
    expect(formatCompact(150_000_000)).toBe('$1.5M');
    expect(formatCompact(100_000_000_000)).toBe('$1B');
    expect(formatCompact(250_000_000_000)).toBe('$2.5B');
    expect(formatCompact(-990_000_000_000_000)).toBe('−$9.9T');
    expect(formatCompact(99_900)).toBe('$999');
  });

  it('puts a fortune together and apart without losing a cent', () => {
    expect(Number.isSafeInteger(2 * BLOCK)).toBe(true);
    for (const n of [0n, 1n, 999_999_999_999_999n, BigInt(BLOCK), 12_345_678_901_234_567_890_123_456_789n, fortune(BLOCK - 1, MOST_BLOCKS)]) {
      const { cents, blocks } = toBlocks(n);
      expect(fortune(cents, blocks)).toBe(n);
      expect(cents).toBeLessThan(BLOCK);
    }
    expect(within(5n, 100)).toBe(5);
    expect(within(fortune(1, MOST_BLOCKS), 100)).toBe(100);
    expect(within(50, 100)).toBe(50);
  });

  it('writes a fortune: every digit, or as many as fit', () => {
    const n = 12_345_678_901_234_567_890_123_456_789n;
    expect(formatMoney(n)).toBe('$123,456,789,012,345,678,901,234,567.89');
    expect(formatMoney(-n)).toBe('−$123,456,789,012,345,678,901,234,567.89');
    expect(formatMoney(500n, { sign: true })).toBe('+$5');
    expect(formatMoney(fortune(0, MOST_BLOCKS))).toBe('$90,000,000,000,000,000,000,000,000,000');
    // the last digits are right where a number's would not be
    expect(formatMoney(9_007_199_254_740_993n)).toBe('$90,071,992,547,409.93');
    expect(formatFortune(5_000_000)).toBe('$50,000');
    expect(formatFortune(99_999_999_999_999_999n)).toBe('$999,999,999,999,999.99');
    expect(formatFortune(-(10n ** 17n))).toBe('−$1 quadrillion');
    expect(formatFortune(99_999_999_000_000_000_000n)).toBe('$999.99999 quadrillion');
    expect(formatFortune(10n ** 20n)).toBe('$1 quintillion');
    expect(formatFortune(n)).toBe('$123.456789 septillion');
    expect(formatFortune(fortune(0, MOST_BLOCKS))).toBe('$90 octillion');
    // the nearest
    expect(formatFortune(10n ** 23n - 1n)).toBe('$1 sextillion');
    expect(formatFortune(fortune(0, MOST_BLOCKS) - 1n)).toBe('$90 octillion');
    // (shorter where a number runs)
    expect(formatFortune(n, 2)).toBe('$123.46 septillion');
    expect(formatCompact(123_456_789_012_345, 3)).toBe('$1.235T');
    expect(formatCompact(fortune(0, 1_250))).toBe('$12.5Qa');
    expect(formatCompact(fortune(0, MOST_BLOCKS))).toBe('$90Oc');
  });

  it('checks bets against limits and steps', () => {
    const lim = { min: 500, max: 500_000, step: 100 };
    expect(checkBet(500, lim)).toBeNull();
    expect(checkBet(400, lim)).toBe('BELOW_MIN');
    expect(checkBet(500_100, lim)).toBe('ABOVE_MAX');
    expect(checkBet(550, lim)).toBe('OFF_STEP');
    expect(checkBet(12.5, lim)).toBe('NOT_CENTS');
    expect(checkBet(0, lim)).toBe('NOT_CENTS');
    // place 6/8 must be in $6 units so 7:6 lands on whole cents
    expect(checkBet(1200, { min: 600, max: 600_000, step: 600 })).toBeNull();
    expect(checkBet(1000, { min: 600, max: 600_000, step: 600 })).toBe('OFF_STEP');
  });

  it('pays exact odds or refuses', () => {
    expect(payOdds(1000, 3, 2)).toBe(1500);
    expect(payOdds(600, 7, 6)).toBe(700);
    expect(() => payOdds(100, 7, 6)).toThrow();
  });

  it('breaks amounts into chips', () => {
    const b = chipBreakdown(3750);
    expect(b.stacks.map((s) => [s.chip.value, s.count])).toEqual([[2500, 1], [500, 2], [250, 1]]);
    expect(b.loose).toBe(0);
    expect(chipBreakdown(125).loose).toBe(25);
    // the same chips when they're few, and a tall pile with the small ones on top when they aren't
    expect(chipPile(3750, 80)).toEqual(b.stacks);
    const trillion = chipPile(1_000_000_000_000_00 + 3750, 80).map((s) => [s.chip.value, s.count]);
    expect(trillion).toEqual([[100_000_000, 76], [2500, 1], [500, 2], [250, 1]]);
    expect(chipPile(3750, 2).map((s) => [s.chip.value, s.count])).toEqual([[500, 1], [250, 1]]);
  });

  it('knows what cents are', () => {
    expect(isCents(0)).toBe(true);
    expect(isCents(-1)).toBe(false);
    expect(isCents(1.5)).toBe(false);
    expect(isCents('5')).toBe(false);
  });
});
