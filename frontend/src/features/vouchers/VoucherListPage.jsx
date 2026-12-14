import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Can } from '../../components/Can.jsx';
import { Alert, Button, PageHeader, Spinner } from '../../components/ui.jsx';
import { filtersFromParams, paramsFromFilters, withFilter } from '../../lib/listParams.js';
import { formatMinor } from '../../lib/money.js';
import { useDebounced } from '../../lib/useDebounced.js';
import { VOUCHER_TYPES, typeLabel } from '../../lib/voucherForm.js';
import { StatusBadge } from './StatusBadge.jsx';
import { useVoucherList } from './voucherQueries.js';

const LIMIT = 20;

export function VoucherListPage() {
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const setFilter = (key, value) => setParams(paramsFromFilters(withFilter(filters, key, value)));

  // The search box updates the URL 300 ms after the last key press
  const [searchText, setSearchText] = useState(filters.search);
  const debouncedSearch = useDebounced(searchText.trim(), 300);
  useEffect(() => {
    if (debouncedSearch !== filters.search) {
      setParams(paramsFromFilters(withFilter(filters, 'search', debouncedSearch)), {
        replace: true,
      });
    }
    // only the typed text drives this; filters are read fresh from the URL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const list = useVoucherList(filters);
  const navigate = useNavigate();
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;
  const hasFilters = Boolean(
    filters.search || filters.type || filters.status || filters.from || filters.to,
  );

  return (
    <>
      <PageHeader
        title="Vouchers"
        subtitle="This branch only. Click a row to open it."
        actions={
          <Can perm="voucher.create">
            <Link
              to="/vouchers/new"
              className="rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              New voucher
            </Link>
          </Can>
        }
      />

      <div className="card mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label htmlFor="search" className="sr-only">
            Search
          </label>
          <input
            id="search"
            type="search"
            className="input"
            placeholder="Search number, reference or party"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>
        <select
          aria-label="Type"
          className="input"
          value={filters.type}
          onChange={(e) => setFilter('type', e.target.value)}
        >
          <option value="">All types</option>
          {VOUCHER_TYPES.map((t) => (
            <option key={t.code} value={t.code}>
              {t.code} · {t.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          className="input"
          value={filters.status}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">All statuses</option>
          <option value="Draft">Draft</option>
          <option value="Posted">Posted</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <input
          aria-label="From date"
          type="date"
          className="input"
          value={filters.from}
          onChange={(e) => setFilter('from', e.target.value)}
        />
        <input
          aria-label="To date"
          type="date"
          className="input"
          value={filters.to}
          onChange={(e) => setFilter('to', e.target.value)}
        />
      </div>

      {list.isError ? (
        <Alert>
          Could not load vouchers: {list.error.message}{' '}
          <button type="button" className="font-medium underline" onClick={() => list.refetch()}>
            Try again
          </button>
        </Alert>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Number</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Party</th>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2">By</th>
                </tr>
              </thead>
              <tbody
                className={`divide-y divide-slate-100 ${list.isPlaceholderData ? 'opacity-60' : ''}`}
              >
                {list.isLoading ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                      <span className="inline-flex items-center gap-2">
                        <Spinner /> Loading vouchers…
                      </span>
                    </td>
                  </tr>
                ) : data.data.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                      {hasFilters
                        ? 'No vouchers match these filters.'
                        : 'No vouchers yet in this branch.'}
                    </td>
                  </tr>
                ) : (
                  data.data.map((v) => (
                    <tr
                      key={v._id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/vouchers/${v._id}`)}
                    >
                      <td className="whitespace-nowrap px-3 py-2">{String(v.date).slice(0, 10)}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono">
                        <Link
                          to={`/vouchers/${v._id}`}
                          className="text-teal-800 hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {v.number ?? (
                            <span className="font-sans italic text-slate-400">draft</span>
                          )}
                        </Link>
                      </td>
                      <td className="px-3 py-2" title={typeLabel(v.type)}>
                        {v.type}
                      </td>
                      <td className="px-3 py-2">{v.partyName ?? '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{v.reference ?? ''}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={v.status} />
                      </td>
                      <td className="num whitespace-nowrap px-3 py-2 text-right">
                        {formatMinor(v.amount)}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{v.createdByName}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {data && data.total > 0 && (
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-medium">
                  <tr>
                    <td colSpan={6} className="px-3 py-2 text-slate-600">
                      {data.total} voucher{data.total === 1 ? '' : 's'} (all pages)
                    </td>
                    <td className="num px-3 py-2 text-right">{formatMinor(data.totalAmount)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {data && pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-sm">
              <span className="text-slate-500">
                Page {filters.page} of {pages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={filters.page <= 1}
                  onClick={() => setFilter('page', filters.page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={filters.page >= pages}
                  onClick={() => setFilter('page', filters.page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
