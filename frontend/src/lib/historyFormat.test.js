import { describe, expect, it } from 'vitest';
import { actionLabel, describeChange } from './historyFormat.js';

describe('History tab: old -> new in words', () => {
  it('names line fields by line number', () => {
    expect(describeChange({ field: 'lines.1.qty', from: 3, to: 4 })).toEqual({
      label: 'Line 2 · Qty',
      from: '3',
      to: '4',
    });
  });

  it('shows money as money', () => {
    expect(describeChange({ field: 'lines.0.rate', from: 12550, to: 13000 })).toEqual({
      label: 'Line 1 · Rate',
      from: '125.50',
      to: '130.00',
    });
    expect(describeChange({ field: 'totals.total', from: 156683, to: 162140 })).toEqual({
      label: 'Total',
      from: '1,566.83',
      to: '1,621.40',
    });
    expect(describeChange({ field: 'lines.0.debit', from: 0, to: 500000 }).to).toBe('5,000.00');
  });

  it('dates without time, empty values as a dash, other fields readable', () => {
    expect(
      describeChange({
        field: 'date',
        from: '2026-06-15T00:00:00.000Z',
        to: '2026-06-16T00:00:00.000Z',
      }),
    ).toEqual({
      label: 'Date',
      from: '2026-06-15',
      to: '2026-06-16',
    });
    expect(describeChange({ field: 'reference', from: undefined, to: 'PO-1' })).toEqual({
      label: 'Reference',
      from: '—',
      to: 'PO-1',
    });
    expect(describeChange({ field: 'status', from: 'Posted', to: 'Cancelled' }).label).toBe(
      'Status',
    );
    expect(describeChange({ field: 'lines.0.discountPct', from: 5, to: 7.5 })).toEqual({
      label: 'Line 1 · Discount %',
      from: '5',
      to: '7.5',
    });
  });

  it('labels audit actions', () => {
    expect(['create', 'edit', 'post', 'cancel', 'delete'].map(actionLabel)).toEqual([
      'Created',
      'Edited',
      'Posted',
      'Cancelled',
      'Deleted',
    ]);
  });
});
