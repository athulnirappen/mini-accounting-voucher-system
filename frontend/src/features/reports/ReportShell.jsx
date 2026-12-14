import { useState } from 'react';
import { useCan } from '../../app/useSession.js';
import { Alert, Button, PageHeader, Spinner } from '../../components/ui.jsx';
import { formatMinor } from '../../lib/money.js';

// The frame every report shares: date filters, "All branches" (with report.allBranches),
// export buttons, and loading / error / empty states.
//   dates: 'range' (from - to) or 'asOf'
//   extra: more filter controls (the statement's account / party picker)
export function ReportShell({ title, subtitle, report, dates, extra, empty, children }) {
  const { params, query, result, set, exportAs, exporting, exportError } = report;
  const canAll = useCan('report.allBranches');

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            <Button
              variant="secondary"
              busy={exporting === 'csv'}
              disabled={!query || Boolean(exporting)}
              onClick={() => exportAs('csv')}
            >
              CSV
            </Button>
            <Button
              variant="secondary"
              busy={exporting === 'xlsx'}
              disabled={!query || Boolean(exporting)}
              onClick={() => exportAs('xlsx')}
            >
              Excel
            </Button>
          </>
        }
      />

      <div className="card mb-4 flex flex-wrap items-end gap-3 p-3">
        {extra}
        {dates === 'range' ? (
          <>
            <label className="text-sm">
              <span className="label">From</span>
              <input
                type="date"
                className="input"
                value={params.from}
                max={params.to}
                onChange={(e) => set({ from: e.target.value })}
              />
            </label>
            <label className="text-sm">
              <span className="label">To</span>
              <input
                type="date"
                className="input"
                value={params.to}
                min={params.from}
                onChange={(e) => set({ to: e.target.value })}
              />
            </label>
          </>
        ) : (
          <label className="text-sm">
            <span className="label">As of</span>
            <input
              type="date"
              className="input"
              value={params.asOf}
              onChange={(e) => set({ asOf: e.target.value })}
            />
          </label>
        )}
        {canAll && (
          <label className="flex items-center gap-2 pb-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={params.branch === 'all'}
              onChange={(e) => set({ branch: e.target.checked ? 'all' : '' })}
            />
            All branches
          </label>
        )}
        {result.isFetching && <Spinner className="mb-2 h-4 w-4 text-slate-400" />}
      </div>

      {exportError && (
        <div className="mb-4">
          <Alert>Export failed: {exportError}</Alert>
        </div>
      )}

      {!query ? (
        <div className="card p-6 text-sm text-slate-500">{empty}</div>
      ) : result.isLoading ? (
        <div className="flex items-center gap-2 text-slate-500">
          <Spinner /> Calculating…
        </div>
      ) : result.isError ? (
        <Alert>
          {result.error.message}{' '}
          <button type="button" className="font-medium underline" onClick={() => result.refetch()}>
            Try again
          </button>
        </Alert>
      ) : (
        <div className={result.isPlaceholderData ? 'opacity-60' : ''}>{children(result.data)}</div>
      )}
    </>
  );
}

// TB / P&L / BS with ?branch=all: each branch plus the combined figures. A picker chooses
// which one the table shows; the strip compares one headline figure across branches.
export function BranchSplit({ data, headline, render }) {
  const [view, setView] = useState('combined');
  if (!data.combined) return render(data);
  const shown =
    view === 'combined' ? data.combined : data.branches.find((b) => b.branch.code === view)?.report;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ...data.branches.map((b) => [b.branch.code, b.branch.name, b.report]),
          ['combined', 'All branches', data.combined],
        ].map(([key, label, r]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={`card p-3 text-left ${view === key ? 'ring-2 ring-teal-600' : 'hover:bg-slate-50'}`}
          >
            <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
            <p className="num mt-1 text-lg font-semibold text-slate-900">
              {formatMinor(headline.value(r))}
            </p>
            <p className="text-xs text-slate-500">{headline.label}</p>
          </button>
        ))}
      </div>
      {render(shown)}
    </div>
  );
}

export function Pager({ page, total, limit, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-sm">
      <span className="text-slate-500">
        Page {page} of {pages} · {total} rows
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

export const th = 'px-3 py-2';
export const thRight = 'px-3 py-2 text-right';
export const theadClass =
  'bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500';
