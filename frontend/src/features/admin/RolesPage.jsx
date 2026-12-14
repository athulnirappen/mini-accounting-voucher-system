import { useState } from 'react';
import { Alert, Button, PageHeader, Spinner } from '../../components/ui.jsx';
import { api, refreshSession } from '../../lib/api.js';
import { actionColumns, setColumn, setRow, toggle } from '../../lib/permissionGrid.js';
import { useMasterList, useMasterMutation } from '../masters/masterQueries.js';

// The tick grid: rows = modules, columns = actions. Saved per role, stored in the DB,
// checked by key on every request (never by role name).
function Grid({ role, catalog, onSaved }) {
  const [permissions, setPermissions] = useState(role.permissions);
  const [error, setError] = useState(null);
  const save = useMasterMutation('/roles', (body) =>
    api(`/roles/${role._id}/permissions`, { method: 'PUT', body }),
  );
  const columns = actionColumns(catalog.modules);
  const dirty = [...permissions].sort().join() !== [...role.permissions].sort().join();
  const has = (key) => permissions.includes(key);

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 text-left">Module</th>
              {columns.map((action) => {
                const all = catalog.modules
                  .filter((m) => m.actions.includes(action))
                  .every((m) => has(`${m.module}.${action}`));
                return (
                  <th key={action} className="px-2 py-2 text-center">
                    <button
                      type="button"
                      title={`Tick or clear "${action}" in every module`}
                      className="hover:text-teal-700"
                      onClick={() =>
                        setPermissions((p) => setColumn(p, catalog.modules, action, !all))
                      }
                    >
                      {action}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {catalog.modules.map((m) => {
              const all = m.actions.every((a) => has(`${m.module}.${a}`));
              return (
                <tr key={m.module}>
                  <th scope="row" className="px-3 py-2 text-left font-medium capitalize">
                    <button
                      type="button"
                      title="Tick or clear the whole row"
                      className="capitalize hover:text-teal-700"
                      onClick={() => setPermissions((p) => setRow(p, m, !all))}
                    >
                      {m.module}
                    </button>
                  </th>
                  {columns.map((action) => {
                    const key = `${m.module}.${action}`;
                    return (
                      <td key={action} className="px-2 py-2 text-center">
                        {m.actions.includes(action) && (
                          <input
                            type="checkbox"
                            aria-label={key}
                            className="h-4 w-4 accent-teal-700"
                            checked={has(key)}
                            onChange={() => setPermissions((p) => toggle(p, key))}
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
        <span className="text-xs text-slate-500">{permissions.length} permissions ticked</span>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            disabled={!dirty || save.isPending}
            onClick={() => setPermissions(role.permissions)}
          >
            Undo changes
          </Button>
          <Button
            busy={save.isPending}
            disabled={!dirty}
            onClick={() => {
              setError(null);
              save.mutate(
                { permissions },
                {
                  onSuccess: async () => {
                    await refreshSession().catch(() => {}); // your own menu follows at once
                    onSaved();
                  },
                  onError: (err) => setError(err.message),
                },
              );
            }}
          >
            Save {role.name}
          </Button>
        </div>
      </div>
      {error && (
        <div className="px-3 pb-3">
          <Alert>{error}</Alert>
        </div>
      )}
    </div>
  );
}

export function RolesPage() {
  const roles = useMasterList('/roles');
  const catalog = useMasterList('/permissions');
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(null);

  if (roles.isLoading || catalog.isLoading) return <Spinner />;
  if (roles.isError || catalog.isError)
    return <Alert>{(roles.error ?? catalog.error).message}</Alert>;

  const list = roles.data.data;
  const role = list.find((r) => r._id === selected) ?? list[0];

  return (
    <>
      <PageHeader
        title="Roles & permissions"
        subtitle="Click a module or an action heading to tick a whole row or column. Changes apply on each user's next request."
      />
      <div role="tablist" className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
        {list.map((r) => (
          <button
            key={r._id}
            type="button"
            role="tab"
            aria-selected={r._id === role._id}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              r._id === role._id
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
            onClick={() => {
              setSelected(r._id);
              setSaved(null);
            }}
          >
            {r.name}
          </button>
        ))}
      </div>
      {saved && (
        <div className="mb-4">
          <Alert tone="info">Saved {saved}.</Alert>
        </div>
      )}
      {/* key: switching role (or a newer saved version) starts from the stored permissions */}
      <Grid
        key={`${role._id}-${role.permissions.join()}`}
        role={role}
        catalog={catalog.data}
        onSaved={() => setSaved(role.name)}
      />
    </>
  );
}
