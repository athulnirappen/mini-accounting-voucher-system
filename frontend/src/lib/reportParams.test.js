import { describe, expect, it } from 'vitest';
import { reportParams, reportQuery } from './reportParams.js';

const p = (s) => new URLSearchParams(s);
const TODAY = '2026-12-14';

describe('report parameters live in the URL', () => {
  it('defaults: this year to date, as of today, this branch, page 1', () => {
    expect(reportParams(p(''), TODAY)).toEqual({
      from: '2026-01-01',
      to: '2026-12-14',
      asOf: '2026-12-14',
      branch: '',
      page: 1,
      accountId: '',
      partyId: '',
    });
  });

  it('keeps valid values and drops invalid ones', () => {
    expect(
      reportParams(
        p('from=2026-06-01&to=2026-06-30&asOf=2026-06-30&branch=all&page=3&partyId=abc'),
        TODAY,
      ),
    ).toMatchObject({
      from: '2026-06-01',
      to: '2026-06-30',
      asOf: '2026-06-30',
      branch: 'all',
      page: 3,
      partyId: 'abc',
    });
    expect(reportParams(p('from=junk&branch=other&page=0'), TODAY)).toMatchObject({
      from: '2026-01-01',
      branch: '',
      page: 1,
    });
  });

  it('builds each report query with only what that report takes', () => {
    const params = reportParams(
      p('from=2026-06-01&to=2026-06-30&branch=all&page=2&accountId=a1'),
      TODAY,
    );
    expect(reportQuery('trial-balance', params)).toEqual({ asOf: TODAY, branch: 'all' });
    expect(reportQuery('balance-sheet', params)).toEqual({ asOf: TODAY, branch: 'all' });
    expect(reportQuery('profit-loss', params)).toEqual({
      from: '2026-06-01',
      to: '2026-06-30',
      branch: 'all',
    });
    expect(reportQuery('day-book', params)).toEqual({
      from: '2026-06-01',
      to: '2026-06-30',
      branch: 'all',
      page: 2,
      limit: 100,
    });
    expect(reportQuery('statement', params)).toEqual({
      from: '2026-06-01',
      to: '2026-06-30',
      branch: 'all',
      page: 2,
      limit: 100,
      accountId: 'a1',
    });
  });

  it('a statement needs an account or a party first', () => {
    expect(reportQuery('statement', reportParams(p(''), TODAY))).toBe(null);
  });

  it('this branch sends no branch parameter', () => {
    expect(reportQuery('trial-balance', reportParams(p('asOf=2026-06-30'), TODAY))).toEqual({
      asOf: '2026-06-30',
    });
  });
});
