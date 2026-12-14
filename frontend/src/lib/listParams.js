// The voucher list keeps its filters in the URL (?type=SI&status=Posted&page=2), so a
// reload, the back button or a shared link shows the same list.

const TYPES = ['SI', 'PI', 'RV', 'PV', 'JV', 'CN', 'DN'];
const STATUSES = ['Draft', 'Posted', 'Cancelled'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const DEFAULT_FILTERS = { page: 1, search: '', type: '', status: '', from: '', to: '' };

export function filtersFromParams(params) {
  const page = Number.parseInt(params.get('page') ?? '', 10);
  const oneOf = (value, allowed) => (allowed.includes(value) ? value : '');
  const date = (value) => (ISO_DATE.test(value ?? '') ? value : '');
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    search: (params.get('search') ?? '').trim(),
    type: oneOf(params.get('type'), TYPES),
    status: oneOf(params.get('status'), STATUSES),
    from: date(params.get('from')),
    to: date(params.get('to')),
  };
}

export function paramsFromFilters(filters) {
  const params = new URLSearchParams();
  if (filters.page > 1) params.set('page', String(filters.page));
  for (const key of ['search', 'type', 'status', 'from', 'to']) {
    const value = String(filters[key] ?? '').trim();
    if (value) params.set(key, value);
  }
  return params;
}

// A new filter shows its first page; only a page change keeps the page.
export const withFilter = (filters, key, value) =>
  key === 'page' ? { ...filters, page: value } : { ...filters, [key]: value, page: 1 };
