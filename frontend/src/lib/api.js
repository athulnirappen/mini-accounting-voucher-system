// The one HTTP client. All calls go to relative /api URLs (Vite proxy in dev, Vercel
// rewrite in production), so the refresh cookie is first-party.
//
// - The access token lives only in this module's memory: never localStorage.
// - On a 401 the client refreshes ONCE and retries. Parallel 401s share one in-flight
//   refresh, because the server rotates the refresh token and treats a second use of the
//   old one as theft (it would revoke the whole session).

const BASE = '/api/v1';

export class ApiError extends Error {
  constructor(status, { code = 'ERROR', message = 'Something went wrong', fields = {} } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields ?? {};
  }
}

let accessToken = null;
let refreshing = null;
let onExpired = () => {};
const listeners = new Set();

export const getAccessToken = () => accessToken;
export const setAccessToken = (token) => {
  accessToken = token ?? null;
};
// Called when a refresh fails mid-use: the app sends the user to the login page.
export const setOnSessionExpired = (fn) => {
  onExpired = fn;
};
// Called with each new session (refresh returns fresh permissions and branches).
export function onSession(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function buildUrl(path, query) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.append(k, String(v));
  }
  const qs = params.toString();
  return `${BASE}${path}${qs ? `?${qs}` : ''}`;
}

async function toApiError(res) {
  let body = null;
  try {
    body = await res.json();
  } catch {
    // not JSON (e.g. a proxy error page)
  }
  return new ApiError(res.status, body?.error ?? { message: `Request failed (${res.status})` });
}

async function send(url, { method, body, signal, token, headers: extra }) {
  const headers = { ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(0, {
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection and try again.',
    });
  }
}

// Exchanges the refresh cookie for a new session. Shared while one is in flight.
export function refreshSession() {
  if (!refreshing) {
    refreshing = (async () => {
      const res = await send(`${BASE}/auth/refresh`, { method: 'POST' });
      if (!res.ok) {
        accessToken = null;
        throw await toApiError(res);
      }
      const session = await res.json();
      accessToken = session.accessToken;
      for (const fn of listeners) fn(session);
      return session;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

// api('/vouchers', { query, method, body, signal, raw })
// raw: true returns the Response (for file downloads). headers: e.g. Idempotency-Key.
export async function api(
  path,
  { method = 'GET', query, body, signal, raw = false, headers } = {},
) {
  const url = buildUrl(path, query);
  const tokenUsed = accessToken;
  let res = await send(url, { method, body, signal, headers, token: tokenUsed });

  if (res.status === 401 && !path.startsWith('/auth/')) {
    // Another call may already have refreshed while this one was out: just retry.
    if (!accessToken || accessToken === tokenUsed) {
      try {
        await refreshSession();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          expireOnce();
          throw new ApiError(401, { code: 'SESSION_EXPIRED', message: 'Please log in again' });
        }
        throw err;
      }
    }
    res = await send(url, { method, body, signal, headers, token: accessToken });
  }

  if (!res.ok) throw await toApiError(res);
  if (raw) return res;
  if (res.status === 204) return null;
  return res.json();
}

// Several requests can fail at once; the app hears about the expiry once.
let expiring = false;
function expireOnce() {
  if (expiring) return;
  expiring = true;
  queueMicrotask(() => {
    expiring = false;
  });
  onExpired();
}
