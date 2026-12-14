const TONES = {
  Draft: 'bg-amber-50 text-amber-800 ring-amber-200',
  Posted: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  Cancelled: 'bg-slate-100 text-slate-600 ring-slate-200 line-through',
};

export function StatusBadge({ status }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[status] ?? ''}`}
    >
      {status}
    </span>
  );
}
