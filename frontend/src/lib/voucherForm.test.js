import { describe, expect, it } from 'vitest';
import {
  emptyForm,
  emptyLine,
  formFromVoucher,
  partyTypeFor,
  toRequestBody,
  voucherKind,
} from './voucherForm.js';

describe('voucher form helpers', () => {
  it('knows the kind of each type and which parties it takes', () => {
    expect(['SI', 'PI', 'CN', 'DN'].map(voucherKind)).toEqual(['item', 'item', 'item', 'item']);
    expect(['RV', 'PV', 'JV'].map(voucherKind)).toEqual(['cash', 'cash', 'journal']);
    expect(['SI', 'CN', 'RV'].map(partyTypeFor)).toEqual(['customer', 'customer', 'customer']);
    expect(['PI', 'DN', 'PV'].map(partyTypeFor)).toEqual(['supplier', 'supplier', 'supplier']);
    expect(partyTypeFor('JV')).toBe(null);
  });

  it('a new form: today, one empty line (two for a journal)', () => {
    expect(emptyForm('SI', '2026-06-15')).toMatchObject({ type: 'SI', date: '2026-06-15' });
    expect(emptyForm('SI', '2026-06-15').lines).toHaveLength(1);
    expect(emptyForm('JV', '2026-06-15').lines).toHaveLength(2);
    expect(emptyForm('RV', '2026-06-15').lines).toHaveLength(0);
  });

  it('item voucher body: only what the server takes, numbers as numbers, no totals', () => {
    const body = toRequestBody(
      {
        ...emptyForm('SI', '2026-06-15'),
        partyId: 'p1',
        reference: '  PO-1 ',
        narration: '',
        lines: [
          {
            ...emptyLine('item'),
            itemId: 'i1',
            description: 'Item A',
            qty: '10',
            rate: 12550,
            discountPct: '5',
            vatPct: '5',
            net: 999,
            total: 1,
          },
          { ...emptyLine('item') }, // untouched blank line is dropped
        ],
      },
      'posted',
    );
    expect(body).toEqual({
      type: 'SI',
      date: '2026-06-15',
      partyId: 'p1',
      reference: 'PO-1',
      saveAs: 'posted',
      lines: [
        { itemId: 'i1', description: 'Item A', qty: 10, rate: 12550, discountPct: 5, vatPct: 5 },
      ],
    });
  });

  it('receipt body has amount and cash/bank account; journal body has Dr/Cr lines', () => {
    expect(
      toRequestBody(
        {
          ...emptyForm('RV', '2026-06-20'),
          partyId: 'p1',
          cashBankAccountId: 'c1',
          amount: 100000,
        },
        'draft',
      ),
    ).toEqual({
      type: 'RV',
      date: '2026-06-20',
      partyId: 'p1',
      cashBankAccountId: 'c1',
      amount: 100000,
      saveAs: 'draft',
      lines: [],
    });
    const jv = toRequestBody(
      {
        ...emptyForm('JV', '2026-06-20'),
        partyId: 'should-not-be-sent',
        lines: [
          { accountId: 'a1', debit: 500, credit: null, narration: 'x', partyId: '' },
          { accountId: 'a2', debit: null, credit: 500, narration: '', partyId: 'p9' },
        ],
      },
      'posted',
    );
    expect(jv).toEqual({
      type: 'JV',
      date: '2026-06-20',
      saveAs: 'posted',
      lines: [
        { accountId: 'a1', debit: 500, narration: 'x' },
        { accountId: 'a2', credit: 500, partyId: 'p9' },
      ],
    });
  });

  it('never sends number, status, version, totals, companyId or branchId', () => {
    const body = toRequestBody(
      {
        ...emptyForm('SI', '2026-06-15'),
        number: 'X',
        status: 'Posted',
        version: 3,
        totals: {},
        companyId: 'c',
        branchId: 'b',
      },
      'posted',
    );
    for (const k of ['number', 'status', 'version', 'totals', 'companyId', 'branchId']) {
      expect(body).not.toHaveProperty(k);
    }
  });

  it('loads a saved voucher back into the form (for edit)', () => {
    const form = formFromVoucher({
      type: 'SI',
      date: '2026-06-15T00:00:00.000Z',
      partyId: 'p1',
      reference: 'R',
      lines: [
        {
          itemId: 'i1',
          description: 'A',
          qty: 10,
          rate: 12550,
          discountPct: 5,
          vatPct: 5,
          net: 119225,
        },
      ],
    });
    expect(form).toMatchObject({ type: 'SI', date: '2026-06-15', partyId: 'p1', reference: 'R' });
    expect(form.lines[0]).toMatchObject({
      itemId: 'i1',
      qty: '10',
      rate: 12550,
      discountPct: '5',
      vatPct: '5',
    });
  });
});
