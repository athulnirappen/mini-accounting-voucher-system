import { describe, expect, it } from 'vitest';
import { fromMinor, mulQtyRate, percentOf, sumMinor, toMinor } from '../src/utils/money.js';

describe('money utils (integer minor units, decimal.js, half-up)', () => {
  it('converts between major and minor units without float drift', () => {
    expect(toMinor('125.50')).toBe(12550);
    expect(toMinor(99.99)).toBe(9999);
    expect(toMinor('1566.83')).toBe(156683);
    // The classic float trap: 0.1 + 0.2 !== 0.3 in JS
    expect(sumMinor([toMinor('0.1'), toMinor('0.2')])).toBe(30);
    expect(fromMinor(30)).toBe('0.30');
    expect(fromMinor(156683)).toBe('1566.83');
    expect(fromMinor(-56683)).toBe('-566.83');
    expect(fromMinor(5)).toBe('0.05');
  });

  it("rounds half-up (not banker's rounding), away from zero for negatives", () => {
    expect(percentOf(119225, 5)).toBe(5961); // 5961.25
    expect(percentOf(29997, 5)).toBe(1500); // 1499.85
    expect(percentOf(5, 50)).toBe(3); // 2.5 -> 3 (banker's would give 2)
    expect(percentOf(15, 50)).toBe(8); // 7.5 -> 8
    expect(percentOf(-5, 50)).toBe(-3);
    expect(percentOf(125500, '5')).toBe(6275);
  });

  it('multiplies qty x rate with fractional quantities', () => {
    expect(mulQtyRate(10, 12550)).toBe(125500);
    expect(mulQtyRate('1.5', 9999)).toBe(14999); // 14998.5 -> 14999
    expect(mulQtyRate('0.333', 300)).toBe(100); // 99.9 -> 100
  });

  it('refuses non-integer or unsafe minor amounts', () => {
    expect(() => fromMinor(10.5)).toThrow();
    expect(() => sumMinor([1, 0.5])).toThrow();
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow();
  });
});
