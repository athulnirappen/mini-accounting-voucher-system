import { describe, expect, it } from 'vitest';
import { currentFyRange, dashboardFigures } from './dashboard.js';

const accounts = [
  { _id: 'cash', systemKey: 'CASH', isCashBank: true },
  { _id: 'bank', systemKey: 'BANK', isCashBank: true },
  { _id: 'petty', isCashBank: true }, // a cash account the user added
  { _id: 'cust', systemKey: 'CUSTOMERS' },
  { _id: 'supp', systemKey: 'SUPPLIERS' },
  { _id: 'sales', systemKey: 'SALES' },
];
const row = (accountId, balanceDebit, balanceCredit) => ({
  accountId,
  balanceDebit,
  balanceCredit,
});

describe('dashboardFigures', () => {
  it('receivables, payables, cash & bank and profit, in fils', () => {
    const tb = {
      rows: [
        row('cash', 100000, 0),
        row('bank', 250000, 0),
        row('petty', 5000, 0),
        row('cust', 56683, 0),
        row('supp', 0, 189000),
        row('sales', 0, 149222),
      ],
    };
    expect(dashboardFigures({ tb, pl: { netProfit: 12345 }, accounts })).toEqual({
      receivables: 56683,
      payables: 189000,
      cashBank: 355000,
      netProfit: 12345,
    });
  });

  it('a customer credit balance (paid in advance) shows as negative receivables', () => {
    const tb = { rows: [row('cust', 0, 100000)] };
    expect(dashboardFigures({ tb, pl: { netProfit: 0 }, accounts }).receivables).toBe(-100000);
  });

  it('an overdrawn bank lowers cash & bank', () => {
    const tb = { rows: [row('cash', 30000, 0), row('bank', 0, 50000)] };
    expect(dashboardFigures({ tb, pl: { netProfit: 0 }, accounts }).cashBank).toBe(-20000);
  });

  it('accounts with no rows count as zero', () => {
    expect(dashboardFigures({ tb: { rows: [] }, pl: { netProfit: -500 }, accounts })).toEqual({
      receivables: 0,
      payables: 0,
      cashBank: 0,
      netProfit: -500,
    });
  });
});

describe('currentFyRange', () => {
  const fys = [
    { name: '2026', startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-12-31T23:59:59.999Z' },
    { name: '2027', startDate: '2027-01-01T00:00:00.000Z', endDate: '2027-12-31T23:59:59.999Z' },
  ];

  it('the year that holds today, up to today', () => {
    expect(currentFyRange(fys, '2026-12-15')).toEqual({
      name: '2026',
      from: '2026-01-01',
      to: '2026-12-15',
    });
  });

  it('works for a year that does not start in January', () => {
    const apr = [
      {
        name: 'FY26-27',
        startDate: '2026-04-01T00:00:00.000Z',
        endDate: '2027-03-31T23:59:59.999Z',
      },
    ];
    expect(currentFyRange(apr, '2027-02-10')).toEqual({
      name: 'FY26-27',
      from: '2026-04-01',
      to: '2027-02-10',
    });
  });

  it('no year holds today: falls back to the calendar year', () => {
    expect(currentFyRange(fys, '2030-05-01')).toEqual({
      name: '2030',
      from: '2030-01-01',
      to: '2030-05-01',
    });
    expect(currentFyRange(undefined, '2030-05-01')).toEqual({
      name: '2030',
      from: '2030-01-01',
      to: '2030-05-01',
    });
  });
});
