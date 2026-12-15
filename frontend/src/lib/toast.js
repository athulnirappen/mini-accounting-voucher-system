// Toasts: short messages for the result of an action ("Posted DXB-SI-2026-00003") and for
// errors that belong to no single field (server unreachable, no permission, stale version).
// Field errors stay next to their inputs: a toast goes away, and the user needs the message
// while fixing the field.
//
// A tiny store read in React with useSyncExternalStore (see components/Toaster.jsx).
// Each toast closes itself after a while; the mouse over it pauses the clock.

export const SUCCESS_MS = 4000;
export const ERROR_MS = 8000; // errors stay longer: there is more to read and to act on
export const MAX_TOASTS = 3;

let toasts = [];
let nextId = 1;
const timers = new Map(); // id -> { handle, endsAt, remaining }
const subscribers = new Set();

function emit(next) {
  toasts = next;
  for (const fn of subscribers) fn();
}
export const subscribe = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};
export const getToasts = () => toasts;

function stopTimer(id) {
  const t = timers.get(id);
  if (t?.handle) clearTimeout(t.handle);
  timers.delete(id);
}
function startTimer(id, ms) {
  stopTimer(id);
  if (!ms) return; // 0: stays until closed
  timers.set(id, { handle: setTimeout(() => dismiss(id), ms), endsAt: Date.now() + ms });
}

export function dismiss(id) {
  stopTimer(id);
  if (toasts.some((t) => t.id === id)) emit(toasts.filter((t) => t.id !== id));
}

export function pause(id) {
  const t = timers.get(id);
  if (!t?.handle) return;
  clearTimeout(t.handle);
  timers.set(id, { handle: null, remaining: Math.max(0, t.endsAt - Date.now()) });
}

export function resume(id) {
  const t = timers.get(id);
  if (!t || t.handle) return;
  startTimer(id, t.remaining);
}

export function clearToasts() {
  for (const id of timers.keys()) stopTimer(id);
  emit([]);
}

function show(tone, message, { link, duration } = {}) {
  const ms = duration ?? (tone === 'error' ? ERROR_MS : SUCCESS_MS);
  // The same message already open (say, a second network error): restart it, don't stack it
  const same = toasts.find((t) => t.tone === tone && t.message === message);
  if (same) {
    startTimer(same.id, ms);
    return same.id;
  }
  const id = nextId++;
  const next = [...toasts, { id, tone, message, link }];
  for (const old of next.slice(0, Math.max(0, next.length - MAX_TOASTS))) stopTimer(old.id);
  emit(next.slice(-MAX_TOASTS));
  startTimer(id, ms);
  return id;
}

// Words an error for a person. API messages for 4xx are written for users; 5xx and
// gateway errors are not, so they get a plain sentence instead of internal detail.
export function errorText(err) {
  if (typeof err === 'string') return err;
  const status = err?.status;
  if (status === 0) {
    return 'Cannot reach the server. Check your connection; if the app was idle, the server may take up to a minute to wake up. Try again.';
  }
  if ([502, 503, 504].includes(status)) {
    return 'The server is waking up or busy. Try again in a moment.';
  }
  if (status === 403) return "You don't have permission to do that in this branch.";
  if (status >= 500) return 'Something went wrong on the server. Try again.';
  return err?.message || 'Something went wrong. Try again.';
}

export const toast = {
  success: (message, opts) => show('success', message, opts),
  info: (message, opts) => show('info', message, opts),
  error: (errOrMessage, opts) => show('error', errorText(errOrMessage), opts),
};
