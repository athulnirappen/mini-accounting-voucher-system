import { formatMinor } from '../../lib/money.js';

function Row({ label, value, strong = false }) {
  return (
    <div
      className={`flex justify-between gap-6 py-1 ${strong ? 'border-t border-slate-200 pt-2 text-base font-semibold text-slate-900' : 'text-slate-600'}`}
    >
      <dt>{label}</dt>
      <dd className="num">{formatMinor(value)}</dd>
    </div>
  );
}

// Live totals for item vouchers (the server recomputes them on save)
export function TotalsPanel({ totals }) {
  return (
    <dl className="card p-4 text-sm" aria-label="Totals">
      <Row label="Gross" value={totals.gross} />
      <Row label="Discount" value={totals.discount} />
      <Row label="Net" value={totals.net} />
      <Row label="VAT" value={totals.vat} />
      {totals.roundOff !== 0 && <Row label="Round off" value={totals.roundOff} />}
      <Row label="Total" value={totals.total} strong />
    </dl>
  );
}
