import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useCan } from '../../app/useSession.js';
import { Modal } from '../../components/Modal.jsx';
import { Alert, Button, PageHeader, Spinner } from '../../components/ui.jsx';
import { useDebounced } from '../../lib/useDebounced.js';
import { useMasterList } from './masterQueries.js';

const LIMIT = 50;

export function ActiveBadge({ active }) {
  return active ? (
    <span className="text-xs font-medium text-emerald-700">Active</span>
  ) : (
    <span className="text-xs font-medium text-slate-400">Inactive</span>
  );
}

// A searchable, paged master list (search and page in the URL) with a New / Edit dialog.
//   columns: [{ label, render(row), align }]
//   Form: ({ row, onDone }) => the create / edit form (row is null for a new record)
//   filters: [{ key, label, options: [[value, label]] }] extra URL filters
export function MasterListPage({
  title,
  subtitle,
  path,
  columns,
  Form,
  filters = [],
  newLabel = 'New',
  editable = true, // false: records can be added but not changed (taxes)
}) {
  const canManage = useCan('master.manage');
  const canEdit = canManage && editable;
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const search = params.get('search') ?? '';
  const extra = Object.fromEntries(filters.map((f) => [f.key, params.get(f.key) ?? '']));

  const update = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === '' || v === null || v === undefined || (k === 'page' && v === 1)) next.delete(k);
      else next.set(k, String(v));
    }
    if (!('page' in changes)) next.delete('page'); // a new filter starts at page 1
    setParams(next, { replace: 'search' in changes });
  };

  const [searchText, setSearchText] = useState(search);
  const debounced = useDebounced(searchText.trim(), 300);
  useEffect(() => {
    if (debounced !== search) update({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const list = useMasterList(path, { page, limit: LIMIT, search, ...extra });
  const [editing, setEditing] = useState(undefined); // undefined: closed, null: new, row: edit
  const rows = list.data?.data ?? [];
  const total = list.data?.total ?? rows.length;
  const pages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={canManage && <Button onClick={() => setEditing(null)}>{newLabel}</Button>}
      />

      <div className="card mb-4 flex flex-wrap gap-3 p-3">
        <input
          type="search"
          aria-label="Search"
          placeholder="Search code or name"
          className="input max-w-xs"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        {filters.map((f) => (
          <select
            key={f.key}
            aria-label={f.label}
            className="input w-auto"
            value={extra[f.key]}
            onChange={(e) => update({ [f.key]: e.target.value })}
          >
            {f.options.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ))}
      </div>

      {list.isError ? (
        <Alert>
          {list.error.message}{' '}
          <button type="button" className="font-medium underline" onClick={() => list.refetch()}>
            Try again
          </button>
        </Alert>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c.label}
                      className={`px-3 py-2 ${c.align === 'right' ? 'text-right' : ''}`}
                    >
                      {c.label}
                    </th>
                  ))}
                  {canEdit && <th className="w-16 px-3 py-2" />}
                </tr>
              </thead>
              <tbody
                className={`divide-y divide-slate-100 ${list.isPlaceholderData ? 'opacity-60' : ''}`}
              >
                {list.isLoading ? (
                  <tr>
                    <td
                      colSpan={columns.length + 1}
                      className="px-3 py-10 text-center text-slate-500"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Spinner /> Loading…
                      </span>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={columns.length + 1}
                      className="px-3 py-10 text-center text-slate-500"
                    >
                      {search ? 'Nothing matches this search.' : 'Nothing here yet.'}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row._id} className={row.isActive === false ? 'text-slate-400' : ''}>
                      {columns.map((c) => (
                        <td
                          key={c.label}
                          className={`px-3 py-2 ${c.align === 'right' ? 'num text-right' : ''}`}
                        >
                          {c.render(row)}
                        </td>
                      ))}
                      {canEdit && (
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            className="text-sm font-medium text-teal-700 hover:underline"
                            onClick={() => setEditing(row)}
                          >
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-sm">
              <span className="text-slate-500">
                Page {page} of {pages} · {total} records
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => update({ page: page - 1 })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={page >= pages}
                  onClick={() => update({ page: page + 1 })}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {editing !== undefined && (
        <Modal
          title={editing ? `Edit ${editing.code ?? editing.name}` : newLabel}
          onClose={() => setEditing(undefined)}
        >
          <Form row={editing} onDone={() => setEditing(undefined)} />
        </Modal>
      )}
    </>
  );
}
