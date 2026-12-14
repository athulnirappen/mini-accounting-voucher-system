import { Link } from 'react-router';
import { useSession } from '../../app/useSession.js';
import { formatMinor, sumMinor } from '../../lib/money.js';
import { BranchSplit, Pager, ReportShell, th, theadClass, thRight } from './ReportShell.jsx';
import { useReport } from './useReport.js';

const money = (v) => (v ? formatMinor(v) : '');

function Balanced({ ok, children }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}
    >
      {children ?? (ok ? 'Balanced' : 'Not balanced')}
    </span>
  );
}

// ---------------------------------------------------------------- Trial Balance
export function TrialBalancePage() {
  const report = useReport('trial-balance');
  return (
    <ReportShell
      title="Trial Balance"
      subtitle="Every account's balance; total debit = total credit."
      report={report}
      dates="asOf"
    >
      {(data) => (
        <BranchSplit
          data={data}
          headline={{ label: 'total debit balances', value: (r) => r.totals.balanceDebit }}
          render={(tb) => (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className={theadClass}>
                  <tr>
                    <th className={th}>Code</th>
                    <th className={th}>Account</th>
                    <th className={th}>Group</th>
                    <th className={thRight}>Debit</th>
                    <th className={thRight}>Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tb.rows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500">
                        Nothing posted up to this date.
                      </td>
                    </tr>
                  )}
                  {tb.rows.map((r) => (
                    <tr key={r.accountId}>
                      <td className="px-3 py-2 font-mono">{r.code}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2 text-slate-500">{r.group}</td>
                      <td className="num px-3 py-2 text-right">{money(r.balanceDebit)}</td>
                      <td className="num px-3 py-2 text-right">{money(r.balanceCredit)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                  <tr>
                    <td className={th} colSpan={3}>
                      Total <Balanced ok={tb.balanced} />
                    </td>
                    <td className="num px-3 py-2 text-right">
                      {formatMinor(tb.totals.balanceDebit)}
                    </td>
                    <td className="num px-3 py-2 text-right">
                      {formatMinor(tb.totals.balanceCredit)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        />
      )}
    </ReportShell>
  );
}

// ---------------------------------------------------------------- Day Book
export function DayBookPage() {
  const report = useReport('day-book');
  const { activeBranch } = useSession();
  return (
    <ReportShell
      title="Day Book"
      subtitle="Every ledger row in the period, voucher by voucher."
      report={report}
      dates="range"
    >
      {(d) => (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className={theadClass}>
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Voucher</th>
                  <th className={th}>Account</th>
                  <th className={th}>Party</th>
                  <th className={th}>Narration</th>
                  <th className={thRight}>Debit</th>
                  <th className={thRight}>Credit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                      Nothing posted in this period.
                    </td>
                  </tr>
                )}
                {d.rows.map((r, i) => {
                  const first = i === 0 || d.rows[i - 1].voucherId !== r.voucherId;
                  const linkable = d.branch !== 'all' || r.branchCode === activeBranch?.code;
                  return (
                    <tr
                      key={r._id}
                      className={`${first && i > 0 ? 'border-t-2 border-slate-200' : ''} ${r.isReversal ? 'text-slate-500' : ''}`}
                    >
                      <td className="whitespace-nowrap px-3 py-2">
                        {first ? String(r.date).slice(0, 10) : ''}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono">
                        {first &&
                          (linkable ? (
                            <Link
                              to={`/vouchers/${r.voucherId}`}
                              className="text-teal-800 hover:underline"
                            >
                              {r.voucherNumber}
                            </Link>
                          ) : (
                            r.voucherNumber
                          ))}
                      </td>
                      <td className="px-3 py-2">
                        <span className={r.credit > 0 ? 'pl-4' : ''}>{r.accountName}</span>
                      </td>
                      <td className="px-3 py-2">{r.partyName ?? ''}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {r.isReversal && (
                          <span className="mr-1 rounded bg-slate-200 px-1.5 text-xs">reversal</span>
                        )}
                        {r.narration}
                      </td>
                      <td className="num px-3 py-2 text-right">{money(r.debit)}</td>
                      <td className="num px-3 py-2 text-right">{money(r.credit)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                <tr>
                  <td className={th} colSpan={5}>
                    {d.totals.vouchers} vouchers, {d.total} rows (all pages){' '}
                    <Balanced ok={d.totals.debit === d.totals.credit}>
                      {d.totals.debit === d.totals.credit ? 'Dr = Cr' : 'Dr ≠ Cr'}
                    </Balanced>
                  </td>
                  <td className="num px-3 py-2 text-right">{formatMinor(d.totals.debit)}</td>
                  <td className="num px-3 py-2 text-right">{formatMinor(d.totals.credit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <Pager
            page={d.page}
            total={d.total}
            limit={d.limit}
            onPage={(page) => report.set({ page })}
          />
        </div>
      )}
    </ReportShell>
  );
}

// ---------------------------------------------------------------- P&L and Balance Sheet
function Section({ title, section, totalLabel, extraRows = [] }) {
  return (
    <section className="card overflow-hidden">
      <h2 className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </h2>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100">
          {section.rows.length === 0 && extraRows.length === 0 && (
            <tr>
              <td className="px-4 py-2 text-slate-400">None</td>
            </tr>
          )}
          {section.rows.map((r) => (
            <tr key={r.accountId}>
              <td className="w-20 px-4 py-2 font-mono text-slate-500">{r.code}</td>
              <td className="px-4 py-2">{r.name}</td>
              <td className={`num px-4 py-2 text-right ${r.amount < 0 ? 'text-red-700' : ''}`}>
                {formatMinor(r.amount)}
              </td>
            </tr>
          ))}
          {extraRows.map(([label, value]) => (
            <tr key={label}>
              <td />
              <td className="px-4 py-2 italic">{label}</td>
              <td className="num px-4 py-2 text-right">{formatMinor(value)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-slate-200 font-semibold">
          <tr>
            <td />
            <td className="px-4 py-2">{totalLabel}</td>
            <td className="num px-4 py-2 text-right">{formatMinor(section.total)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

export function ProfitLossPage() {
  const report = useReport('profit-loss');
  return (
    <ReportShell
      title="Profit & Loss"
      subtitle="Income less expenses for the period. Returns are contra accounts and show as negative."
      report={report}
      dates="range"
    >
      {(data) => (
        <BranchSplit
          data={data}
          headline={{ label: 'net profit', value: (r) => r.netProfit }}
          render={(pl) => (
            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Income" section={pl.income} totalLabel="Total income" />
              <Section title="Expenses" section={pl.expenses} totalLabel="Total expenses" />
              <div className="card flex items-center justify-between p-4 text-lg font-semibold lg:col-span-2">
                <span>{pl.netProfit >= 0 ? 'Net profit' : 'Net loss'}</span>
                <span className={`num ${pl.netProfit < 0 ? 'text-red-700' : 'text-slate-900'}`}>
                  {formatMinor(pl.netProfit)}
                </span>
              </div>
            </div>
          )}
        />
      )}
    </ReportShell>
  );
}

export function BalanceSheetPage() {
  const report = useReport('balance-sheet');
  return (
    <ReportShell
      title="Balance Sheet"
      subtitle="Assets = liabilities + equity. Equity includes the profit to date (no year-end closing entries)."
      report={report}
      dates="asOf"
    >
      {(data) => (
        <BranchSplit
          data={data}
          headline={{ label: 'total assets', value: (r) => r.assets.total }}
          render={(bs) => (
            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Assets" section={bs.assets} totalLabel="Total assets" />
              <div className="space-y-4">
                <Section
                  title="Liabilities"
                  section={bs.liabilities}
                  totalLabel="Total liabilities"
                />
                <Section
                  title="Equity"
                  section={bs.equity}
                  totalLabel="Total equity"
                  extraRows={[['Profit to date', bs.equity.profitToDate]]}
                />
              </div>
              <div className="card flex flex-wrap items-center justify-between gap-2 p-4 font-semibold lg:col-span-2">
                <span>
                  Liabilities + equity <Balanced ok={bs.balanced} />
                </span>
                <span className="num">
                  {formatMinor(sumMinor([bs.liabilities.total, bs.equity.total]))}
                </span>
              </div>
            </div>
          )}
        />
      )}
    </ReportShell>
  );
}
