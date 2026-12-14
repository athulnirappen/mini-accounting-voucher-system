import { describe, expect, it } from 'vitest';
// The server's own engine: the form must give the very same numbers.
import {
  computeLine as serverLine,
  computeVoucher as serverVoucher,
} from '../../../backend/src/services/posting/index.js';
import { computeLine, liveTotals } from './voucherMath.js';

const WORKED = [
  { qty: 10, rate: 12550, discountPct: 5, vatPct: 5 },
  { qty: 3, rate: 9999, vatPct: 5 },
];

describe('live totals', () => {
  it('the worked example: 1,492.22 / 74.61 / 1,566.83', () => {
    const t = liveTotals('SI', { lines: WORKED });
    expect(t).toMatchObject({
      gross: 155497,
      discount: 6275,
      net: 149222,
      vat: 7461,
      total: 156683,
    });
    expect(t.lines[0]).toMatchObject({ amount: 125500, discount: 6275, net: 119225, vat: 5961 });
  });

  it('a line still being typed counts as zero, never NaN', () => {
    const t = liveTotals('SI', {
      lines: [
        { qty: '', rate: 12550 },
        { qty: 2, rate: null },
        { qty: '1.5', rate: 1000 },
      ],
    });
    expect(t.total).toBe(1500);
    expect(t.lines[0]).toMatchObject({ amount: 0, total: 0, incomplete: true });
  });

  it('journal: debit and credit totals and the difference', () => {
    const t = liveTotals('JV', {
      lines: [{ debit: 1000 }, { credit: 600 }, { credit: 300 }, { debit: null }],
    });
    expect(t).toMatchObject({ debit: 1000, credit: 900, difference: 100, balanced: false });
    expect(liveTotals('JV', { lines: [{ debit: 5 }, { credit: 5 }] }).balanced).toBe(true);
    expect(liveTotals('JV', { lines: [] }).balanced).toBe(false); // zero is not a journal
  });

  it('receipt / payment: the amount is the total', () => {
    expect(liveTotals('RV', { amount: 100000 }).total).toBe(100000);
    expect(liveTotals('PV', { amount: null }).total).toBe(0);
  });

  it('matches the server engine on 3,000 random lines (same rounding at every step)', () => {
    let seed = 42;
    const rand = (n) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 3000; i++) {
      const line = {
        qty: Number(`${rand(1000)}.${String(rand(1000)).padStart(3, '0')}`) || 1,
        rate: rand(10_000_000),
        discountPct: Number(`${rand(100)}.${String(rand(100)).padStart(2, '0')}`),
        vatPct: [0, 5, 7.5, 12.25][rand(4)],
      };
      const mine = computeLine(line);
      const theirs = serverLine(line);
      for (const k of ['amount', 'discount', 'net', 'vat', 'total']) {
        expect(mine[k], `${k} for ${JSON.stringify(line)}`).toBe(theirs[k]);
      }
    }
    const server = serverVoucher({ type: 'SI', lines: WORKED }).totals;
    expect(liveTotals('SI', { lines: WORKED })).toMatchObject(server);
  });
});
