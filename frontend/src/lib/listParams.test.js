import { describe, expect, it } from 'vitest';
import { filtersFromParams, paramsFromFilters, withFilter } from './listParams.js';

const params = (s) => new URLSearchParams(s);

describe('list filters live in the URL', () => {
  it('reads filters with defaults, dropping invalid values', () => {
    expect(filtersFromParams(params(''))).toEqual({
      page: 1,
      search: '',
      type: '',
      status: '',
      from: '',
      to: '',
    });
    expect(
      filtersFromParams(
        params('page=3&type=SI&status=Posted&from=2026-06-01&to=2026-06-30&search=PO'),
      ),
    ).toEqual({
      page: 3,
      search: 'PO',
      type: 'SI',
      status: 'Posted',
      from: '2026-06-01',
      to: '2026-06-30',
    });
    expect(filtersFromParams(params('page=-2&type=XX&status=Gone&from=junk'))).toMatchObject({
      page: 1,
      type: '',
      status: '',
      from: '',
    });
  });

  it('writes only what differs from the defaults', () => {
    expect(
      paramsFromFilters({
        page: 1,
        search: '',
        type: 'SI',
        status: '',
        from: '',
        to: '',
      }).toString(),
    ).toBe('type=SI');
    expect(
      paramsFromFilters({
        page: 2,
        search: ' blue ',
        type: '',
        status: '',
        from: '',
        to: '',
      }).toString(),
    ).toBe('page=2&search=blue');
  });

  it('changing a filter goes back to page 1; changing the page keeps the filters', () => {
    const f = { page: 4, search: '', type: 'SI', status: '', from: '', to: '' };
    expect(withFilter(f, 'status', 'Draft')).toMatchObject({
      page: 1,
      type: 'SI',
      status: 'Draft',
    });
    expect(withFilter(f, 'page', 5)).toMatchObject({ page: 5, type: 'SI' });
  });

  it('round-trips', () => {
    const f = { page: 2, search: 'x', type: 'JV', status: 'Cancelled', from: '2026-01-01', to: '' };
    expect(filtersFromParams(paramsFromFilters(f))).toEqual(f);
  });
});
