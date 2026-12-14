import { describe, expect, it } from 'vitest';
import {
  assertBalanced,
  buildLedgerRows,
  computeLine,
  computeVoucher,
  reverseRows,
} from '../src/services/posting/index.js';

// systemKey -> account id. Plain strings: the engine is pure and never touches the DB.
const ACC = {
  CASH: 'acc-cash',
  BANK: 'acc-bank',
  CUSTOMERS: 'acc-customers',
  SUPPLIERS: 'acc-suppliers',
  SALES: 'acc-sales',
  SALES_RETURNS: 'acc-sales-returns',
  PURCHASES: 'acc-purchases',
  PURCHASE_RETURNS: 'acc-purchase-returns',
  VAT_INPUT: 'acc-vat-input',
  VAT_OUTPUT: 'acc-vat-output',
  ROUND_OFF: 'acc-round-off',
};
const PARTY = 'party-1';

// The brief's worked example, in minor units
const ITEM_A = { qty: 10, rate: 12550, discountPct: 5, vatPct: 5 };
const ITEM_B = { qty: 3, rate: 9999, discountPct: 0, vatPct: 5 };

const post = (input) => {
  const computed = computeVoucher(input);
  return buildLedgerRows({ ...input, ...computed }, ACC);
};
const simplify = (rows) =>
  rows.map(({ accountId, partyId, debit, credit }) => ({
    accountId,
    ...(partyId ? { partyId } : {}),
    debit,
    credit,
  }));
const totals = (rows) => ({
  debit: rows.reduce((s, r) => s + r.debit, 0),
  credit: rows.reduce((s, r) => s + r.credit, 0),
});

describe('worked example (must match the brief exactly)', () => {
  it('computes each line', () => {
    expect(computeLine(ITEM_A)).toMatchObject({
      amount: 125500,
      discount: 6275,
      net: 119225,
      vat: 5961,
      total: 125186,
    });
    expect(computeLine(ITEM_B)).toMatchObject({
      amount: 29997,
      discount: 0,
      net: 29997,
      vat: 1500,
      total: 31497,
    });
  });

  it('computes the invoice totals', () => {
    const { totals } = computeVoucher({ type: 'SI', lines: [ITEM_A, ITEM_B] });
    expect(totals).toEqual({
      gross: 155497,
      discount: 6275,
      net: 149222,
      vat: 7461,
      roundOff: 0,
      total: 156683,
    });
  });

  it('posts Dr Customer 1,566.83 / Cr Sales 1,492.22 / Cr VAT Output 74.61', () => {
    const rows = post({ type: 'SI', partyId: PARTY, lines: [ITEM_A, ITEM_B] });
    expect(simplify(rows)).toEqual([
      { accountId: ACC.CUSTOMERS, partyId: PARTY, debit: 156683, credit: 0 },
      { accountId: ACC.SALES, debit: 0, credit: 149222 },
      { accountId: ACC.VAT_OUTPUT, debit: 0, credit: 7461 },
    ]);
  });

  it('leaves the customer at 566.83 Dr after a receipt of 1,000.00', () => {
    const invoice = post({ type: 'SI', partyId: PARTY, lines: [ITEM_A, ITEM_B] });
    const receipt = post({
      type: 'RV',
      partyId: PARTY,
      cashBankAccountId: ACC.CASH,
      amount: 100000,
    });
    expect(simplify(receipt)).toEqual([
      { accountId: ACC.CASH, debit: 100000, credit: 0 },
      { accountId: ACC.CUSTOMERS, partyId: PARTY, debit: 0, credit: 100000 },
    ]);
    const customerRows = [...invoice, ...receipt].filter((r) => r.partyId === PARTY);
    const { debit, credit } = totals(customerRows);
    expect(debit - credit).toBe(56683);
  });
});

describe('posting rules per voucher type', () => {
  const lines = [ITEM_A, ITEM_B];

  it('PI: Dr Purchases (net), Dr VAT Input / Cr Supplier (total)', () => {
    expect(simplify(post({ type: 'PI', partyId: PARTY, lines }))).toEqual([
      { accountId: ACC.PURCHASES, debit: 149222, credit: 0 },
      { accountId: ACC.VAT_INPUT, debit: 7461, credit: 0 },
      { accountId: ACC.SUPPLIERS, partyId: PARTY, debit: 0, credit: 156683 },
    ]);
  });

  it('CN: Dr Sales Returns (net), Dr VAT Output / Cr Customer (total)', () => {
    expect(simplify(post({ type: 'CN', partyId: PARTY, lines }))).toEqual([
      { accountId: ACC.SALES_RETURNS, debit: 149222, credit: 0 },
      { accountId: ACC.VAT_OUTPUT, debit: 7461, credit: 0 },
      { accountId: ACC.CUSTOMERS, partyId: PARTY, debit: 0, credit: 156683 },
    ]);
  });

  it('DN: Dr Supplier (total) / Cr Purchase Returns (net), Cr VAT Input', () => {
    expect(simplify(post({ type: 'DN', partyId: PARTY, lines }))).toEqual([
      { accountId: ACC.SUPPLIERS, partyId: PARTY, debit: 156683, credit: 0 },
      { accountId: ACC.PURCHASE_RETURNS, debit: 0, credit: 149222 },
      { accountId: ACC.VAT_INPUT, debit: 0, credit: 7461 },
    ]);
  });

  it('PV: Dr Supplier / Cr Cash or Bank', () => {
    expect(
      simplify(post({ type: 'PV', partyId: PARTY, cashBankAccountId: ACC.BANK, amount: 50000 })),
    ).toEqual([
      { accountId: ACC.SUPPLIERS, partyId: PARTY, debit: 50000, credit: 0 },
      { accountId: ACC.BANK, debit: 0, credit: 50000 },
    ]);
  });

  it('JV: user rows pass through when they balance', () => {
    const jv = {
      type: 'JV',
      lines: [
        { accountId: ACC.CASH, debit: 2500, credit: 0 },
        { accountId: ACC.CUSTOMERS, partyId: PARTY, debit: 0, credit: 1000 },
        { accountId: ACC.SALES, debit: 0, credit: 1500 },
      ],
    };
    const { totals: t } = computeVoucher(jv);
    expect(t.total).toBe(2500);
    expect(simplify(post(jv))).toEqual(jv.lines);
  });

  it('a 0% VAT line posts no VAT row (no zero-amount rows at all)', () => {
    const rows = post({
      type: 'SI',
      partyId: PARTY,
      lines: [{ qty: 1, rate: 50000, discountPct: 0, vatPct: 0 }],
    });
    expect(rows.every((r) => r.debit > 0 !== r.credit > 0)).toBe(true);
    expect(rows.map((r) => r.accountId)).toEqual([ACC.CUSTOMERS, ACC.SALES]);
  });
});

describe('Round Off', () => {
  it('is 0 when lines are rounded first (total = net + VAT on every line)', () => {
    const { totals: t } = computeVoucher({ type: 'SI', lines: [ITEM_A, ITEM_B] });
    expect(t.roundOff).toBe(0);
  });

  it('posts a non-zero round off on the side that balances the voucher', () => {
    const base = { partyId: PARTY, lines: [] };
    const plus = buildLedgerRows(
      { ...base, type: 'SI', totals: { net: 100, vat: 5, roundOff: 1, total: 106 } },
      ACC,
    );
    expect(plus.find((r) => r.accountId === ACC.ROUND_OFF)).toMatchObject({ debit: 0, credit: 1 });
    const minus = buildLedgerRows(
      { ...base, type: 'SI', totals: { net: 100, vat: 5, roundOff: -1, total: 104 } },
      ACC,
    );
    expect(minus.find((r) => r.accountId === ACC.ROUND_OFF)).toMatchObject({ debit: 1, credit: 0 });
    const pi = buildLedgerRows(
      { ...base, type: 'PI', totals: { net: 100, vat: 5, roundOff: 1, total: 106 } },
      ACC,
    );
    expect(pi.find((r) => r.accountId === ACC.ROUND_OFF)).toMatchObject({ debit: 1, credit: 0 });
  });
});

describe('the balance check: nothing unbalanced gets through', () => {
  it('rejects an unbalanced journal with 422 UNBALANCED', () => {
    expect(() =>
      computeVoucher({
        type: 'JV',
        lines: [
          { accountId: ACC.CASH, debit: 1000, credit: 0 },
          { accountId: ACC.SALES, debit: 0, credit: 999 },
        ],
      }),
    ).toThrow(expect.objectContaining({ status: 422, code: 'UNBALANCED' }));
  });

  it('assertBalanced rejects hand-made unbalanced rows', () => {
    const rows = [
      { accountId: 'a', debit: 100, credit: 0 },
      { accountId: 'b', debit: 0, credit: 99 },
    ];
    expect(() => assertBalanced(rows)).toThrow(expect.objectContaining({ code: 'UNBALANCED' }));
    expect(() => assertBalanced([])).toThrow(expect.objectContaining({ code: 'NO_LEDGER_ROWS' }));
  });

  it('rejects bad input with 422', () => {
    const bad = [
      { type: 'SI', partyId: PARTY, lines: [] },
      { type: 'SI', lines: [ITEM_A] }, // no party
      { type: 'RV', partyId: PARTY, cashBankAccountId: ACC.CASH, amount: 0 },
      { type: 'RV', partyId: PARTY, amount: 100 }, // no cash / bank account
      { type: 'JV', lines: [{ accountId: ACC.CASH, debit: 100, credit: 0 }] }, // one line
      {
        type: 'JV',
        lines: [
          { accountId: ACC.CASH, debit: 100, credit: 100 },
          { accountId: ACC.SALES, debit: 0, credit: 0 },
        ],
      },
    ];
    for (const input of bad) {
      expect(() => post(input), JSON.stringify(input)).toThrow(
        expect.objectContaining({ status: 422 }),
      );
    }
  });

  it('every generated invoice of every item type balances (300 random vouchers)', () => {
    // Small deterministic PRNG so a failure can be reproduced
    let seed = 42;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];

    for (let i = 0; i < 300; i++) {
      const lines = Array.from({ length: 1 + Math.floor(rand() * 6) }, () => ({
        qty: (1 + Math.floor(rand() * 999999)) / 1000, // 0.001 .. 1000, 3 dp
        rate: Math.floor(rand() * 10_000_000), // 0 .. 100,000.00
        discountPct: Math.floor(rand() * 10001) / 100, // 0 .. 100, 2 dp
        vatPct: pick([0, 5]),
      }));
      const type = pick(['SI', 'PI', 'CN', 'DN']);
      const input = { type, partyId: PARTY, lines };
      const computed = computeVoucher(input);
      if (computed.totals.total === 0) continue; // nothing to post
      const rows = buildLedgerRows({ ...input, ...computed }, ACC);

      const t = totals(rows);
      expect(t.debit, `voucher ${i}`).toBe(t.credit);
      expect(t.debit).toBe(computed.totals.total);
      for (const l of computed.lines) {
        expect(l.total).toBe(l.net + l.vat);
        expect(Number.isSafeInteger(l.total)).toBe(true);
      }
    }
  });
});

describe('reverseRows (used by Cancel)', () => {
  it('swaps debit and credit, flags the rows, and nets every account to zero', () => {
    const rows = post({ type: 'SI', partyId: PARTY, lines: [ITEM_A, ITEM_B] });
    const reversal = reverseRows(rows);
    expect(reversal.every((r) => r.isReversal)).toBe(true);
    expect(reversal[0]).toMatchObject({ accountId: ACC.CUSTOMERS, debit: 0, credit: 156683 });
    const net = {};
    for (const r of [...rows, ...reversal]) {
      net[r.accountId] = (net[r.accountId] ?? 0) + r.debit - r.credit;
    }
    expect(Object.values(net).every((v) => v === 0)).toBe(true);
  });
});
