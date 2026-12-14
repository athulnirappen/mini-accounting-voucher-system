import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  api,
  getAccessToken,
  onSession,
  refreshSession,
  setAccessToken,
  setOnSessionExpired,
} from './api.js';

const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

let calls;
// A fake server: the refresh endpoint hands out tokens; other routes accept only `valid`.
function fakeServer({ valid = 'new', refreshOk = true, refreshDelay = 5 } = {}) {
  calls = [];
  globalThis.fetch = vi.fn(async (url, init = {}) => {
    const auth = init.headers?.Authorization;
    calls.push({ url: String(url), method: init.method ?? 'GET', auth, body: init.body });
    if (String(url).endsWith('/api/v1/auth/refresh')) {
      await new Promise((r) => setTimeout(r, refreshDelay));
      return refreshOk
        ? json(200, { accessToken: 'new', permissions: ['voucher.view'] })
        : json(401, { error: { code: 'UNAUTHORIZED', message: 'Session expired', fields: {} } });
    }
    if (auth !== `Bearer ${valid}`) {
      return json(401, { error: { code: 'UNAUTHORIZED', message: 'Not logged in', fields: {} } });
    }
    return json(200, { ok: true, url: String(url) });
  });
}
const refreshCalls = () => calls.filter((c) => c.url.endsWith('/auth/refresh')).length;

beforeEach(() => {
  setAccessToken(null);
  setOnSessionExpired(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('api()', () => {
  it('sends the access token as a Bearer header and parses JSON', async () => {
    fakeServer({ valid: 'abc' });
    setAccessToken('abc');
    expect(await api('/vouchers')).toMatchObject({ ok: true });
    expect(calls[0]).toMatchObject({ url: '/api/v1/vouchers', auth: 'Bearer abc' });
  });

  it('builds the query string and drops empty values', async () => {
    fakeServer({ valid: 'abc' });
    setAccessToken('abc');
    await api('/vouchers', { query: { page: 2, search: '', type: undefined, status: 'Posted' } });
    expect(calls[0].url).toBe('/api/v1/vouchers?page=2&status=Posted');
  });

  it('sends a JSON body', async () => {
    fakeServer({ valid: 'abc' });
    setAccessToken('abc');
    await api('/vouchers', { method: 'POST', body: { type: 'SI' } });
    expect(calls[0]).toMatchObject({ method: 'POST', body: '{"type":"SI"}' });
  });

  it('turns the error body into an ApiError with code, message and fields', async () => {
    globalThis.fetch = vi.fn(async () =>
      json(422, { error: { code: 'UNBALANCED', message: 'Dr != Cr', fields: { lines: 'x' } } }),
    );
    const err = await api('/vouchers', { method: 'POST', body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 422,
      code: 'UNBALANCED',
      message: 'Dr != Cr',
      fields: { lines: 'x' },
    });
  });

  it('a network failure is an ApiError too (status 0)', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const err = await api('/vouchers').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});

describe('refresh: one call in flight at a time (rotation treats a second as theft)', () => {
  it('five parallel 401s share ONE refresh, then all retry with the new token', async () => {
    fakeServer({ valid: 'new' });
    setAccessToken('expired');
    const results = await Promise.all([1, 2, 3, 4, 5].map((i) => api(`/r${i}`)));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(refreshCalls()).toBe(1);
    expect(getAccessToken()).toBe('new');
    const retries = calls.filter(
      (c) => !c.url.endsWith('/auth/refresh') && c.auth === 'Bearer new',
    );
    expect(retries).toHaveLength(5);
  });

  it('direct refreshSession() calls also share one request', async () => {
    fakeServer();
    await Promise.all([refreshSession(), refreshSession(), refreshSession()]);
    expect(refreshCalls()).toBe(1);
    await refreshSession(); // a later, separate call is fine
    expect(refreshCalls()).toBe(2);
  });

  it('a 401 for a request that left before another refresh finished retries without refreshing again', async () => {
    fakeServer({ valid: 'new' });
    setAccessToken('old');
    const server = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, init) => {
      if (String(url).endsWith('/late') && init.headers?.Authorization === 'Bearer old') {
        // While this request was out, some other call refreshed the session
        setAccessToken('new');
        calls.push({ url: String(url), auth: 'Bearer old' });
        return json(401, { error: { code: 'UNAUTHORIZED', message: 'x', fields: {} } });
      }
      return server(url, init);
    });
    expect(await api('/late')).toMatchObject({ ok: true });
    expect(refreshCalls()).toBe(0);
    expect(calls.at(-1)).toMatchObject({ url: '/api/v1/late', auth: 'Bearer new' });
  });

  it('a failed refresh rejects every waiting request with 401 and reports expiry once', async () => {
    fakeServer({ refreshOk: false });
    setAccessToken('expired');
    const expired = vi.fn();
    setOnSessionExpired(expired);
    const results = await Promise.allSettled([api('/a'), api('/b'), api('/c')]);
    expect(results.every((r) => r.status === 'rejected' && r.reason.status === 401)).toBe(true);
    expect(refreshCalls()).toBe(1);
    expect(expired).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe(null);
  });

  it('auth routes are never retried through refresh (a wrong password is just a 401)', async () => {
    globalThis.fetch = vi.fn(async () =>
      json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Wrong', fields: {} } }),
    );
    const err = await api('/auth/login', { method: 'POST', body: {} }).catch((e) => e);
    expect(err.code).toBe('INVALID_CREDENTIALS');
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('listeners get the new session after a refresh (permissions may have changed)', async () => {
    fakeServer();
    const seen = vi.fn();
    const off = onSession(seen);
    await refreshSession();
    off();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ permissions: ['voucher.view'] }));
  });
});

describe('the access token never touches browser storage', () => {
  it('does not read or write localStorage / sessionStorage', async () => {
    const trap = () => {
      throw new Error('storage used');
    };
    const storage = { getItem: trap, setItem: trap, removeItem: trap, clear: trap };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', storage);
    fakeServer({ valid: 'new' });
    setAccessToken('expired');
    await api('/x');
    await refreshSession();
    setAccessToken(null);
    vi.unstubAllGlobals();
  });
});

describe('extra headers', () => {
  it('passes headers such as Idempotency-Key', async () => {
    let seen;
    globalThis.fetch = vi.fn(async (_url, init) => {
      seen = init.headers;
      return json(201, { voucher: {} });
    });
    setAccessToken('t');
    await api('/vouchers', { method: 'POST', body: {}, headers: { 'Idempotency-Key': 'k1' } });
    expect(seen).toMatchObject({ 'Idempotency-Key': 'k1', Authorization: 'Bearer t' });
  });
});
