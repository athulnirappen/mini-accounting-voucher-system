import { Link } from 'react-router';
import { useSession } from '../../app/useSession.js';
import { formatBalance, formatMinor } from '../../lib/money.js';
import { useMasterList } from '../masters/masterQueries.js';
import { Pager, ReportShell, th, theadClass, thRight } from './ReportShell.jsx';
import { useReport } from './useReport.js';

const money = (v) => (v ? formatMinor(v) : '');

// Opening balance, rows with a running balance, closing balance (opening + Dr - Cr).
export function StatementPage() {
  const report = useReport('statement');
  const { params, set } = report;
  const { activeBranch } = useSession();
  const parties = useMasterList('/parties', { limit: 200 });
  const accounts = useMasterList('/accounts', { limit: 200 });
  const subject = params.partyId
    ? `party:${params.partyId}`
    : params.accountId
      ? `account:${params.accountId}`
      : '';

  const picker = (
    <label className="min-w-64 flex-1 text-sm">
      <span className="label">Account or party</span>
      <select
        className="input"
        value={subject}
        onChange={(e) => {
          const [kind, id] = e.target.value.split(':');
          set({ partyId: kind === 'party' ? id : '', accountId: kind === 'account' ? id : '' });
        }}
      >
        <option value="">Choose…</option>
        {['customer', 'supplier'].map((type) => (
          <optgroup key={type} label={type === 'customer' ? 'Customers' : 'Suppliers'}>
            {parties.data?.data
              .filter((p) => p.type === type)
              .map((p) => (
                <option key={p._id} value={`party:${p._id}`}>
                  {p.code} · {p.name}
                </option>
              ))}
          </optgroup>
        ))}
        <optgroup label="Accounts">
          {accounts.data?.data.map((a) => (
            <option key={a._id} value={`account:${a._id}`}>
              {a.code} · {a.name}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );

  return (
    <ReportShell
      title="Statement"
      subtitle="Opening balance + debits − credits = closing balance."
      report={report}
      dates="range"
      extra={picker}
      empty="Choose an account or a party to see its statement."
    >
      {(s) => {
        const all = s.branch === 'all';
        const cols = all ? 8 : 7;
        // A voucher of another branch is not readable from this one: no link
        const linkable = (r) => !all || r.branchCode === activeBranch?.code;
        return (
          <div className="card overflow-hidden">
            <div className="border-b border-slate-100 px-4 py-3 text-sm">
              <span className="font-semibold text-slate-900">{(s.party ?? s.account).name}</span>{' '}
              <span className="text-slate-500">
                {(s.party ?? s.account).code} · {s.from} to {s.to}
                {all && ' · all branches'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className={theadClass}>
                  <tr>
                    <th className={th}>Date</th>
                    {all && <th className={th}>Branch</th>}
                    <th className={th}>Voucher</th>
                    <th className={th}>Type</th>
                    <th className={th}>Narration</th>
                    <th className={thRight}>Debit</th>
                    <th className={thRight}>Credit</th>
                    <th className={thRight}>Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr className="bg-slate-50 font-medium">
                    <td className={th} colSpan={cols - 1}>
                      {s.page > 1 ? 'Brought forward' : 'Opening balance'}
                    </td>
                    <td className="num px-3 py-2 text-right">{formatBalance(s.pageOpening)}</td>
                  </tr>
                  {s.rows.length === 0 && (
                    <tr>
                      <td colSpan={cols} className="px-3 py-6 text-center text-slate-500">
                        No entries in this period.
                      </td>
                    </tr>
                  )}
                  {s.rows.map((r) => (
                    <tr key={r._id} className={r.isReversal ? 'text-slate-500' : ''}>
                      <td className="whitespace-nowrap px-3 py-2">{String(r.date).slice(0, 10)}</td>
                      {all && <td className="px-3 py-2 font-mono">{r.branchCode}</td>}
                      <td className="whitespace-nowrap px-3 py-2 font-mono">
                        {linkable(r) ? (
                          <Link
                            to={`/vouchers/${r.voucherId}`}
                            className="text-teal-800 hover:underline"
                          >
                            {r.voucherNumber}
                          </Link>
                        ) : (
                          r.voucherNumber
                        )}
                      </td>
                      <td className="px-3 py-2">{r.voucherType}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {r.isReversal && (
                          <span className="mr-1 rounded bg-slate-200 px-1.5 text-xs">reversal</span>
                        )}
                        {r.narration}
                      </td>
                      <td className="num px-3 py-2 text-right">{money(r.debit)}</td>
                      <td className="num px-3 py-2 text-right">{money(r.credit)}</td>
                      <td className="num whitespace-nowrap px-3 py-2 text-right">
                        {formatBalance(r.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-medium">
                  <tr>
                    <td className={th} colSpan={cols - 3}>
                      Totals for the period ({s.total} rows)
                    </td>
                    <td className="num px-3 py-2 text-right">{formatMinor(s.totals.debit)}</td>
                    <td className="num px-3 py-2 text-right">{formatMinor(s.totals.credit)}</td>
                    <td />
                  </tr>
                  <tr>
                    <td className={th} colSpan={cols - 1}>
                      Closing balance
                    </td>
                    <td className="num px-3 py-2 text-right text-base">
                      {formatBalance(s.closing)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <Pager page={s.page} total={s.total} limit={s.limit} onPage={(page) => set({ page })} />
          </div>
        );
      }}
    </ReportShell>
  );
}
