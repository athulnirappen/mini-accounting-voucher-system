import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useSession } from '../../app/useSession.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { Alert, Button, PageHeader, Spinner } from '../../components/ui.jsx';
import { voucherSavedText } from '../../lib/feedback.js';
import { formatMinor, sumMinor } from '../../lib/money.js';
import { toast } from '../../lib/toast.js';
import { availableActions } from '../../lib/voucherActions.js';
import { typeLabel, voucherKind } from '../../lib/voucherForm.js';
import { CancelDialog } from './CancelDialog.jsx';
import { HistoryTab } from './HistoryTab.jsx';
import { StatusBadge } from './StatusBadge.jsx';
import { useDeleteVoucher, usePostDraft, useVoucher } from './voucherQueries.js';

const money = (v) => (v ? formatMinor(v) : '');

function Meta({ label, children }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-900">{children || '—'}</dd>
    </div>
  );
}

function LinesTable({ voucher }) {
  const kind = voucherKind(voucher.type);
  if (kind === 'cash') return null;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          {kind === 'item' ? (
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Description</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Rate</th>
              <th className="px-3 py-2 text-right">Disc %</th>
              <th className="px-3 py-2 text-right">Net</th>
              <th className="px-3 py-2 text-right">VAT</th>
              <th className="px-3 py-2 text-right">Total</th>
            </tr>
          ) : (
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Account</th>
              <th className="px-3 py-2">Party</th>
              <th className="px-3 py-2">Narration</th>
              <th className="px-3 py-2 text-right">Debit</th>
              <th className="px-3 py-2 text-right">Credit</th>
            </tr>
          )}
        </thead>
        <tbody className="divide-y divide-slate-100">
          {voucher.lines.map((l, i) =>
            kind === 'item' ? (
              <tr key={i}>
                <td className="px-3 py-2 text-slate-400">{i + 1}</td>
                <td className="px-3 py-2">{l.description}</td>
                <td className="num px-3 py-2 text-right">{l.qty}</td>
                <td className="num px-3 py-2 text-right">{formatMinor(l.rate)}</td>
                <td className="num px-3 py-2 text-right">{l.discountPct || ''}</td>
                <td className="num px-3 py-2 text-right">{formatMinor(l.net)}</td>
                <td className="num px-3 py-2 text-right">
                  {formatMinor(l.vat)} <span className="text-xs text-slate-400">({l.vatPct}%)</span>
                </td>
                <td className="num px-3 py-2 text-right font-medium">{formatMinor(l.total)}</td>
              </tr>
            ) : (
              <tr key={i}>
                <td className="px-3 py-2 text-slate-400">{i + 1}</td>
                <td className="px-3 py-2">{l.accountName}</td>
                <td className="px-3 py-2">{l.partyName ?? ''}</td>
                <td className="px-3 py-2 text-slate-600">{l.narration ?? ''}</td>
                <td className="num px-3 py-2 text-right">{money(l.debit)}</td>
                <td className="num px-3 py-2 text-right">{money(l.credit)}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function Totals({ totals }) {
  const rows = [
    ['Gross', totals.gross],
    ['Discount', totals.discount],
    ['Net', totals.net],
    ['VAT', totals.vat],
    ...(totals.roundOff ? [['Round off', totals.roundOff]] : []),
  ];
  return (
    <dl className="card p-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between py-1 text-slate-600">
          <dt>{label}</dt>
          <dd className="num">{formatMinor(value)}</dd>
        </div>
      ))}
      <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
        <dt>Total</dt>
        <dd className="num">{formatMinor(totals.total)}</dd>
      </div>
    </dl>
  );
}

// The rows this voucher posted to the ledger. A cancel adds reversal rows (Dr and Cr
// swapped) and keeps the originals, so the trail stays visible and nets to zero.
function LedgerTable({ rows, status }) {
  if (rows.length === 0) {
    return (
      <div className="card p-4 text-sm text-slate-500">
        {status === 'Draft'
          ? 'A draft posts nothing to the ledger until it is posted.'
          : 'No ledger rows.'}
      </div>
    );
  }
  const dr = sumMinor(rows.map((r) => r.debit));
  const cr = sumMinor(rows.map((r) => r.credit));
  return (
    <section className="card overflow-x-auto">
      <h2 className="px-4 pt-3 text-sm font-semibold text-slate-900">Ledger rows</h2>
      <table className="mt-2 w-full min-w-[520px] text-sm">
        <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2">Account</th>
            <th className="px-4 py-2">Party</th>
            <th className="px-4 py-2 text-right">Dr</th>
            <th className="px-4 py-2 text-right">Cr</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r._id} className={r.isReversal ? 'bg-slate-50 text-slate-500' : ''}>
              <td className="px-4 py-2">
                <span className={r.credit > 0 ? 'pl-4' : ''}>
                  {r.accountCode} · {r.accountName}
                </span>
                {r.isReversal && (
                  <span className="ml-2 rounded bg-slate-200 px-1.5 text-xs">reversal</span>
                )}
              </td>
              <td className="px-4 py-2">{r.partyName ?? ''}</td>
              <td className="num px-4 py-2 text-right">{money(r.debit)}</td>
              <td className="num px-4 py-2 text-right">{money(r.credit)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-slate-200 font-medium">
          <tr>
            <td className="px-4 py-2" colSpan={2}>
              {dr === cr ? 'Dr = Cr' : 'Not balanced'}
            </td>
            <td className="num px-4 py-2 text-right">{formatMinor(dr)}</td>
            <td className="num px-4 py-2 text-right">{formatMinor(cr)}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

export function VoucherViewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { permissions } = useSession();
  const query = useVoucher(id);
  const [tab, setTab] = useState('details');
  const [dialog, setDialog] = useState(null); // 'cancel' | 'delete' | null
  const post = usePostDraft();
  const del = useDeleteVoucher();

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 text-slate-500">
        <Spinner /> Loading voucher…
      </div>
    );
  }
  if (query.isError) {
    return (
      <Alert>
        {query.error.status === 404
          ? 'This voucher does not exist in this branch.'
          : query.error.message}{' '}
        <Link to="/vouchers" className="font-medium underline">
          Back to vouchers
        </Link>
      </Alert>
    );
  }

  const { voucher, ledger } = query.data;
  const actions = availableActions(voucher, permissions);
  const kind = voucherKind(voucher.type);
  const run = async (promise, success) => {
    try {
      const result = await promise;
      toast.success(success(result));
    } catch (err) {
      toast.error(err);
    }
  };

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {typeLabel(voucher.type)}
            <span className="font-mono text-lg">{voucher.number ?? '(draft)'}</span>
            <StatusBadge status={voucher.status} />
          </span>
        }
        subtitle={`Version ${voucher.version} · created by ${voucher.createdByName ?? '—'}`}
        actions={
          <>
            {actions.edit && (
              <Link
                to={`/vouchers/${id}/edit`}
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                Edit
              </Link>
            )}
            {actions.post && (
              <Button
                busy={post.isPending}
                onClick={() => run(post.mutateAsync({ id }), (r) => voucherSavedText(r.voucher))}
              >
                Post
              </Button>
            )}
            {actions.cancel && (
              <Button variant="danger" onClick={() => setDialog('cancel')}>
                Cancel voucher
              </Button>
            )}
            {actions.delete && (
              <Button variant="danger" onClick={() => setDialog('delete')}>
                Delete draft
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-4">
        {voucher.status === 'Cancelled' && (
          <Alert tone="warning">
            Cancelled by {voucher.cancelledByName ?? '—'} on{' '}
            {String(voucher.cancelledAt ?? '').slice(0, 10)}. Reason: {voucher.cancelReason}
          </Alert>
        )}

        <dl className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Meta label="Date">{String(voucher.date).slice(0, 10)}</Meta>
          <Meta label="Party">{voucher.partyName}</Meta>
          <Meta label="Reference">{voucher.reference}</Meta>
          {kind === 'cash' ? (
            <Meta label={voucher.type === 'RV' ? 'Received into' : 'Paid from'}>
              {voucher.cashBankAccountName}
            </Meta>
          ) : (
            <Meta label="Posted by">{voucher.postedByName}</Meta>
          )}
          {voucher.narration && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Meta label="Narration">{voucher.narration}</Meta>
            </div>
          )}
        </dl>

        <div role="tablist" className="flex gap-1 border-b border-slate-200">
          {[
            ['details', 'Details'],
            ['history', 'History'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                tab === key
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'details' ? (
          <div className="space-y-4">
            <LinesTable voucher={voucher} />
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <LedgerTable rows={ledger} status={voucher.status} />
              </div>
              {kind === 'item' ? (
                <Totals totals={voucher.totals} />
              ) : (
                <div className="card flex h-fit items-center justify-between p-4 text-base font-semibold">
                  <span>Total</span>
                  <span className="num">{formatMinor(voucher.totals.total)}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <HistoryTab id={id} />
        )}
      </div>

      <CancelDialog open={dialog === 'cancel'} voucher={voucher} onClose={() => setDialog(null)} />
      <ConfirmDialog
        open={dialog === 'delete'}
        title="Delete this draft?"
        message="The draft is removed. It has no number and posted nothing, so no gap is left."
        confirmLabel="Delete"
        onCancel={() => setDialog(null)}
        onConfirm={async () => {
          setDialog(null);
          await run(
            del
              .mutateAsync({ id, version: voucher.version })
              .then(() => navigate('/vouchers', { replace: true })),
            () => 'Draft deleted. It had no number, so no gap is left.',
          );
        }}
      />
    </>
  );
}
