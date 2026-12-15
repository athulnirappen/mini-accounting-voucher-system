import { useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { dismiss, getToasts, pause, resume, subscribe } from '../lib/toast.js';

const STYLES = {
  success: { box: 'border-emerald-200', icon: 'text-emerald-600', path: 'M5 10.5l3 3 7-7' },
  error: { box: 'border-red-200', icon: 'text-red-600', path: 'M10 6v5m0 3h.01' },
  info: { box: 'border-sky-200', icon: 'text-sky-600', path: 'M10 9v5m0-8h.01' },
};

function Icon({ tone }) {
  const s = STYLES[tone];
  return (
    <svg
      className={`mt-0.5 h-5 w-5 shrink-0 ${s.icon}`}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="10" cy="10" r="8" />
      <path d={s.path} />
    </svg>
  );
}

// Top-right, just under the header (full width on small screens): the voucher form keeps
// its Save buttons in a bar at the bottom, and a toast must never cover them.
// Successes are announced politely (role=status); errors interrupt (role=alert).
export function Toaster() {
  const toasts = useSyncExternalStore(subscribe, getToasts);
  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-0 top-14 z-[60] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          onMouseEnter={() => pause(t.id)}
          onMouseLeave={() => resume(t.id)}
          onFocus={() => pause(t.id)}
          onBlur={() => resume(t.id)}
          className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border bg-white p-3 text-sm text-slate-800 shadow-lg motion-safe:animate-toast-in ${STYLES[t.tone].box}`}
        >
          <Icon tone={t.tone} />
          <div className="min-w-0 flex-1">
            <p className="break-words">{t.message}</p>
            {t.link && (
              <Link
                to={t.link.to}
                onClick={() => dismiss(t.id)}
                className="mt-1 inline-block font-medium text-teal-700 underline-offset-2 hover:underline"
              >
                {t.link.label}
              </Link>
            )}
          </div>
          <button
            type="button"
            aria-label="Close notification"
            onClick={() => dismiss(t.id)}
            className="-m-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
              <path d="M5.3 5.3a1 1 0 011.4 0L10 8.6l3.3-3.3a1 1 0 111.4 1.4L11.4 10l3.3 3.3a1 1 0 01-1.4 1.4L10 11.4l-3.3 3.3a1 1 0 01-1.4-1.4L8.6 10 5.3 6.7a1 1 0 010-1.4z" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}
