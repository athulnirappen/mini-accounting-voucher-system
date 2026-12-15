import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useCan, useSession } from '../../app/useSession.js';
import { Icon } from '../../components/icons.jsx';
import { Spinner } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';
import { currentFyRange, dashboardFigures } from '../../lib/dashboard.js';
import { formatMinor } from '../../lib/money.js';
import { todayIso, typeLabel } from '../../lib/voucherForm.js';
import { useMasterList } from '../masters/masterQueries.js';
import { StatusBadge } from '../vouchers/StatusBadge.jsx';

const QUICK = [
  { type: 'SI', label: 'Sales invoice', icon: 'receipt' },
  { type: 'RV', label: 'Receipt', icon: 'inbox' },
  { type: 'PI', label: 'Purchase invoice', icon: 'vouchers' },
  { type: 'PV', label: 'Payment', icon: 'outbox' },
];

// Always fresh when the dashboard opens: a voucher saved a moment ago must count
const fresh = { staleTime: 0, refetchOnMount: 'always' };

function Tile({ label, amount, hint, icon, tone, to, loading }) {
  const tones = {
    teal: 'bg-teal-50 text-teal-700',
    amber: 'bg-amber-50 text-amber-700',
    sky: 'bg-sky-50 text-sky-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
  };
  return (
    <Link to={to} className="card group p-4 transition-shadow hover:shadow-md sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
        <span className={`rounded-lg p-1.5 sm:p-2 ${tones[tone]}`}>
          <Icon name={icon} className="h-4 w-4 sm:h-5 sm:w-5" />
        </span>
      </div>
      <p className="num mt-3 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
        {loading ? <Spinner className="h-5 w-5 text-slate-300" /> : formatMinor(amount)}
      </p>
      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
        {hint}
        <Icon
          name="arrowRight"
          className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100"
        />
      </p>
    </Link>
  );
}

function MoneyTiles() {
  const today = todayIso();
  const fys = useMasterList('/financial-years');
  const accounts = useMasterList('/accounts', { limit: 200 });
  const fy = currentFyRange(fys.data?.data, today);
  const tb = useQuery({
    queryKey: ['reports', 'trial-balance', { asOf: today }],
    queryFn: ({ signal }) => api('/reports/trial-balance', { query: { asOf: today }, signal }),
    ...fresh,
  });
  const pl = useQuery({
    queryKey: ['reports', 'profit-loss', { from: fy.from, to: fy.to }],
    queryFn: ({ signal }) =>
      api('/reports/profit-loss', { query: { from: fy.from, to: fy.to }, signal }),
    enabled: fys.isSuccess,
    ...fresh,
  });
  const loading = !tb.data || !pl.data || !accounts.data;
  const f = loading
    ? {}
    : dashboardFigures({ tb: tb.data, pl: pl.data, accounts: accounts.data.data });
  const error = tb.error ?? pl.error ?? accounts.error;

  if (error) {
    return (
      <p className="card p-5 text-sm text-red-700">Could not load the figures: {error.message}</p>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <Tile
        label="Receivables"
        hint={f.receivables < 0 ? 'Customers paid in advance' : 'Customers owe you'}
        icon="inbox"
        tone="teal"
        to="/reports/trial-balance"
        amount={f.receivables}
        loading={loading}
      />
      <Tile
        label="Payables"
        hint={f.payables < 0 ? 'Advances paid to suppliers' : 'You owe suppliers'}
        icon="outbox"
        tone="amber"
        to="/reports/trial-balance"
        amount={f.payables}
        loading={loading}
      />
      <Tile
        label="Cash & bank"
        hint={f.cashBank < 0 ? 'Overdrawn today' : 'Balance today'}
        icon="wallet"
        tone="sky"
        to="/reports/balance-sheet"
        amount={f.cashBank}
        loading={loading}
      />
      <Tile
        label={`Profit · FY ${fy.name}`}
        hint={f.netProfit < 0 ? 'A loss so far this year' : 'So far this year'}
        icon="trend"
        tone={f.netProfit < 0 ? 'red' : 'emerald'}
        to={`/reports/profit-loss?from=${fy.from}&to=${fy.to}`}
        amount={f.netProfit}
        loading={loading}
      />
    </div>
  );
}

function RecentVouchers() {
  const recent = useQuery({
    queryKey: ['vouchers', 'list', { recent: 5 }],
    queryFn: ({ signal }) => api('/vouchers', { query: { limit: 5 }, signal }),
    ...fresh,
  });
  const rows = recent.data?.data ?? [];
  return (
    <section className="card overflow-hidden lg:col-span-2">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">Latest vouchers</h2>
        <Link to="/vouchers" className="text-sm font-medium text-teal-700 hover:underline">
          View all
        </Link>
      </div>
      {recent.isLoading ? (
        <div className="flex items-center gap-2 p-5 text-sm text-slate-500">
          <Spinner className="h-4 w-4" /> Loading…
        </div>
      ) : rows.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">
          No vouchers in this branch yet. Start with a sales invoice.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((v) => (
            <li key={v._id}>
              <Link
                to={`/vouchers/${v._id}`}
                className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {typeLabel(v.type)}
                    <span className="ml-2 font-mono text-xs text-slate-500">
                      {v.number ?? 'draft'}
                    </span>
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {String(v.date).slice(0, 10)} · {v.partyName ?? v.narration ?? '—'}
                  </p>
                </div>
                <span className="hidden sm:inline-flex">
                  <StatusBadge status={v.status} />
                </span>
                <span className="num w-28 text-right text-sm font-medium text-slate-900">
                  {formatMinor(v.amount ?? 0)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function HomePage() {
  const { user, company, activeBranch, permissions } = useSession();
  const canReport = useCan('report.view');
  const canMasters = useCan('master.view');
  const canSeeMoney = canReport && canMasters;
  const canCreate = useCan('voucher.create');
  const canView = useCan('voucher.view');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Welcome back, {user?.name?.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {company?.name} · {activeBranch?.name} ({activeBranch?.code}) · signed in as{' '}
          {activeBranch?.role}
        </p>
      </div>

      {canSeeMoney && <MoneyTiles />}

      <div className="grid gap-6 lg:grid-cols-3">
        {canView && <RecentVouchers />}
        <div className="space-y-6">
          {canCreate && (
            <section className="card p-5">
              <h2 className="font-semibold text-slate-900">New voucher</h2>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {QUICK.map((q) => (
                  <Link
                    key={q.type}
                    to={`/vouchers/new?type=${q.type}`}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
                  >
                    <Icon name={q.icon} className="h-4 w-4 text-teal-700" />
                    {q.label}
                  </Link>
                ))}
              </div>
            </section>
          )}
          <details className="card p-5">
            <summary className="cursor-pointer font-semibold text-slate-900">
              Your access in {activeBranch?.code}
              <span className="ml-2 text-xs font-normal text-slate-500">
                {permissions.length} permissions
              </span>
            </summary>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {permissions.map((p) => (
                <li
                  key={p}
                  className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700"
                >
                  {p}
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </div>
  );
}
