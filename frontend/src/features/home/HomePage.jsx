import { Link } from 'react-router';
import { useSession } from '../../app/useSession.js';
import { Can } from '../../components/Can.jsx';
import { PageHeader } from '../../components/ui.jsx';

export function HomePage() {
  const { user, company, activeBranch, permissions } = useSession();
  return (
    <>
      <PageHeader
        title={`Welcome, ${user?.name}`}
        subtitle={`${company?.name} · ${activeBranch?.name} (${activeBranch?.code}) · ${activeBranch?.role}`}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Quick actions</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Can perm="voucher.create">
              <Link
                to="/vouchers/new"
                className="rounded-md bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                New voucher
              </Link>
            </Can>
            <Can perm="voucher.view">
              <Link
                to="/vouchers"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
              >
                All vouchers
              </Link>
            </Can>
            <Can perm="report.view">
              <Link
                to="/reports/trial-balance"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
              >
                Trial Balance
              </Link>
            </Can>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Your permissions in {activeBranch?.code}
          </h2>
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
        </div>
      </div>
    </>
  );
}
