import { describe, expect, it } from 'vitest';
import { formatMinor, fromMinor, parseMajor, toMinor } from './money.js';

describe('money (integer fils, like the server)', () => {
  it('converts without float errors', () => {
    expect(toMinor('1566.83')).toBe(156683);
    expect(toMinor('0.1')).toBe(10);
    expect(toMinor('1.005')).toBe(101); // half-up
    expect(fromMinor(156683)).toBe('1566.83');
    expect(fromMinor(-5)).toBe('-0.05');
  });

  it('formats with thousand separators and 2 decimals', () => {
    expect(formatMinor(123456789)).toBe('1,234,567.89');
    expect(formatMinor(0)).toBe('0.00');
    expect(formatMinor(-149222)).toBe('-1,492.22');
    expect(formatMinor(null)).toBe('');
  });

  it('parses what a user types: separators allowed, at most 2 decimals', () => {
    expect(parseMajor('1,234,567.89')).toEqual({ ok: true, minor: 123456789 });
    expect(parseMajor(' 125.5 ')).toEqual({ ok: true, minor: 12550 });
    expect(parseMajor('')).toEqual({ ok: true, minor: null });
    expect(parseMajor('1.234').ok).toBe(false);
    expect(parseMajor('-5').ok).toBe(false);
    expect(parseMajor('12a').ok).toBe(false);
    expect(parseMajor('1,2,3').ok).toBe(true); // separators are just ignored
    expect(parseMajor('99999999999999').ok).toBe(false); // above the API limit
  });
});

describe('formatBalance: Dr / Cr instead of a sign', () => {
  it('debit balances are Dr, credit balances are Cr, zero is plain', async () => {
    const { formatBalance } = await import('./money.js');
    expect(formatBalance(213366)).toBe('2,133.66 Dr');
    expect(formatBalance(-500)).toBe('5.00 Cr');
    expect(formatBalance(0)).toBe('0.00');
  });
});
