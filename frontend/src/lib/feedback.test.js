import { describe, expect, it } from 'vitest';
import { masterSavedText, voucherSavedText } from './feedback.js';

describe('voucherSavedText', () => {
  it('a posted voucher: type, number and total', () => {
    expect(
      voucherSavedText({
        type: 'SI',
        status: 'Posted',
        number: 'DXB-SI-2026-00003',
        totals: { total: 156683 },
      }),
    ).toBe('Sales Invoice DXB-SI-2026-00003 posted · total 1,566.83');
  });

  it('a draft says it has no number yet', () => {
    expect(
      voucherSavedText({ type: 'PI', status: 'Draft', number: null, totals: { total: 100 } }),
    ).toBe('Purchase Invoice saved as a draft (it gets a number when posted)');
  });

  it('leaves the total out when there is none', () => {
    expect(voucherSavedText({ type: 'JV', status: 'Posted', number: 'DXB-JV-2026-00001' })).toBe(
      'Journal DXB-JV-2026-00001 posted',
    );
  });
});

describe('masterSavedText', () => {
  it('names the record type, created or updated', () => {
    expect(masterSavedText('/parties', true)).toBe('Party created');
    expect(masterSavedText('/items', false)).toBe('Item updated');
    expect(masterSavedText('/accounts', true)).toBe('Account created');
    expect(masterSavedText('/taxes', true)).toBe('Tax created');
  });

  it('an unknown path still gives a sensible message', () => {
    expect(masterSavedText('/something', false)).toBe('Changes saved');
  });
});
