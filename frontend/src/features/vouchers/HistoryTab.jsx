import { Alert, Spinner } from '../../components/ui.jsx';
import { actionLabel, describeChange } from '../../lib/historyFormat.js';
import { useVoucherHistory } from './voucherQueries.js';

// Who did what, when, from where; for edits, each changed field old -> new.
// Read from the insert-only audit log.
export function HistoryTab({ id }) {
  const history = useVoucherHistory(id, true);
  if (history.isLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-500">
        <Spinner /> Loading history…
      </div>
    );
  }
  if (history.isError) return <Alert>{history.error.message}</Alert>;

  return (
    <ol className="space-y-3">
      {history.data.map((h) => {
        const changes = h.changes.map(describeChange).filter((c) => c.label !== 'Version');
        return (
          <li key={h.id} className="card p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm">
                <span className="font-semibold text-slate-900">{actionLabel(h.action)}</span>
                {h.version && <span className="text-slate-500"> · version {h.version}</span>}
                <span className="text-slate-500"> · {h.userName}</span>
              </p>
              <p className="text-xs text-slate-500">
                {new Date(h.at).toLocaleString()} {h.ip && <>· {h.ip}</>}
              </p>
            </div>
            {changes.length > 0 && (
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1 pr-4">Field</th>
                    <th className="py-1 pr-4">Old</th>
                    <th className="py-1">New</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {changes.map((c) => (
                    <tr key={c.label}>
                      <td className="py-1.5 pr-4 text-slate-600">{c.label}</td>
                      <td className="num py-1.5 pr-4 text-red-700 line-through decoration-red-300">
                        {c.from}
                      </td>
                      <td className="num py-1.5 text-emerald-800">{c.to}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </li>
        );
      })}
    </ol>
  );
}
