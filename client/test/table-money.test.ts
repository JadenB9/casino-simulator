import { expect, it } from 'vitest';
import { formatMoney, tableMoney } from '../src/table/money.ts';

const D = 100;

it('at a table on a phone a billion and more is said in short, anything less to the cent', () => {
  expect(tableMoney(999_999_999 * D, true)).toBe('$999,999,999');
  expect(tableMoney(1_234_56, true)).toBe('$1,234.56');
  expect(tableMoney(1_000_000_000_000 * D, true)).toBe('$1T');
  expect(tableMoney(2_345_000_000 * D, true, { sign: true })).toBe('+$2.345B');
  expect(tableMoney(-1_000_000_000_000 * D, true, { sign: true })).toBe('−$1T');
  expect(tableMoney(40_000_000_000_000 * D, true)).toBe('$40T');
});

it('with room for it, every figure', () => {
  expect(tableMoney(1_000_000_000_000 * D, false)).toBe('$1,000,000,000,000');
  expect(tableMoney(2_345_000_000 * D, false, { sign: true })).toBe('+$2,345,000,000');
  expect(formatMoney(1_000_000_000_000 * D)).toBe('$1,000,000,000,000');
});
