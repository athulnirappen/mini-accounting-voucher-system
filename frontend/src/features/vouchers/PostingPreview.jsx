import { Spinner } from '../../components/ui.jsx';
import { formatMinor, sumMinor } from '../../lib/money.js';

// The double-entry rows the server would post, from POST /vouchers/preview.
export function PostingPreview({ query, ready }) {
  const rows = query.data?.ledger ?? [];
  const debit = sumMinor(rows.map((r) => r.debit));
  const credit = sumMinor(rows.map((r) => r.credit));

  return (
    <section className="card p-4" aria-label="Posting preview">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Posting preview</h2>
        {query.isFetching && <Spinner className="h-4 w-4 text-slate-400" />}
      </div>
      {!ready ? (
        <p className="text-sm text-slate-500">Fill in the voucher to see the Dr / Cr rows.</p>
      ) : query.isError ? (
        <p className="text-sm text-amber-700">{query.error.message}</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">
          {query.isFetching ? 'Calculating…' : 'Nothing to post yet.'}
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="py-1">Account</th>
              <th className="py-1 text-right">Dr</th>
              <th className="py-1 text-right">Cr</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1.5">
                  <span className={r.credit > 0 ? 'pl-4' : ''}>
                    {r.accountName}
                    {r.partyName && <span className="text-slate-500"> · {r.partyName}</span>}
                  </span>
                </td>
                <td className="num py-1.5 text-right">{r.debit ? formatMinor(r.debit) : ''}</td>
                <td className="num py-1.5 text-right">{r.credit ? formatMinor(r.credit) : ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-slate-200 font-medium">
            <tr>
              <td className="py-1.5">{debit === credit ? 'Balanced' : 'Not balanced'}</td>
              <td className="num py-1.5 text-right">{formatMinor(debit)}</td>
              <td className="num py-1.5 text-right">{formatMinor(credit)}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
