// Report filters live in the URL (?from=&to=&asOf=&branch=all&page=), so a report can be
// reloaded, bookmarked or shared and shows the same figures.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PAGE_SIZE = 100;

export function reportParams(params, today) {
  const date = (key, fallback) => {
    const v = params.get(key);
    return ISO_DATE.test(v ?? '') ? v : fallback;
  };
  const page = Number.parseInt(params.get('page') ?? '', 10);
  return {
    from: date('from', `${today.slice(0, 4)}-01-01`),
    to: date('to', today),
    asOf: date('asOf', today),
    branch: params.get('branch') === 'all' ? 'all' : '',
    page: Number.isInteger(page) && page > 0 ? page : 1,
    accountId: params.get('accountId') ?? '',
    partyId: params.get('partyId') ?? '',
  };
}

const withBranch = (q, p) => (p.branch === 'all' ? { ...q, branch: 'all' } : q);

// The query each report endpoint takes; null when it cannot run yet
export function reportQuery(report, p) {
  switch (report) {
    case 'trial-balance':
    case 'balance-sheet':
      return withBranch({ asOf: p.asOf }, p);
    case 'profit-loss':
      return withBranch({ from: p.from, to: p.to }, p);
    case 'day-book':
      return { ...withBranch({ from: p.from, to: p.to }, p), page: p.page, limit: PAGE_SIZE };
    case 'statement': {
      if (!p.accountId && !p.partyId) return null;
      const subject = p.accountId ? { accountId: p.accountId } : { partyId: p.partyId };
      return {
        ...withBranch({ from: p.from, to: p.to }, p),
        page: p.page,
        limit: PAGE_SIZE,
        ...subject,
      };
    }
    default:
      throw new Error(`Unknown report ${report}`);
  }
}

export const REPORT_PAGE_SIZE = PAGE_SIZE;
