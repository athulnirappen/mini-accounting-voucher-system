import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api.js';
import {
  ERROR_MS,
  MAX_TOASTS,
  SUCCESS_MS,
  clearToasts,
  dismiss,
  errorText,
  getToasts,
  pause,
  resume,
  subscribe,
  toast,
} from './toast.js';

beforeEach(() => {
  vi.useFakeTimers();
  clearToasts();
});
afterEach(() => vi.useRealTimers());

const messages = () => getToasts().map((t) => t.message);

describe('toast store', () => {
  it('adds a toast with its tone, message and optional link', () => {
    toast.success('Posted DXB-SI-2026-00003', { link: { to: '/vouchers/abc', label: 'View' } });
    expect(getToasts()).toEqual([
      expect.objectContaining({
        tone: 'success',
        message: 'Posted DXB-SI-2026-00003',
        link: { to: '/vouchers/abc', label: 'View' },
      }),
    ]);
  });

  it('closes a success toast after SUCCESS_MS and an error after the longer ERROR_MS', () => {
    expect(ERROR_MS).toBeGreaterThan(SUCCESS_MS);
    toast.success('Saved');
    toast.error('Failed');
    vi.advanceTimersByTime(SUCCESS_MS);
    expect(messages()).toEqual(['Failed']);
    vi.advanceTimersByTime(ERROR_MS - SUCCESS_MS);
    expect(messages()).toEqual([]);
  });

  it('dismiss removes one toast at once and stops its timer', () => {
    const id = toast.success('A');
    toast.success('B');
    dismiss(id);
    expect(messages()).toEqual(['B']);
    expect(() => vi.runAllTimers()).not.toThrow();
    expect(messages()).toEqual([]);
  });

  it('the same message twice shows once, and its timer starts again', () => {
    toast.error('Cannot reach the server');
    vi.advanceTimersByTime(ERROR_MS - 100);
    toast.error('Cannot reach the server');
    expect(messages()).toEqual(['Cannot reach the server']);
    vi.advanceTimersByTime(ERROR_MS - 100);
    expect(messages()).toEqual(['Cannot reach the server']); // restarted, still open
    vi.advanceTimersByTime(100);
    expect(messages()).toEqual([]);
  });

  it(`keeps at most ${MAX_TOASTS}: the oldest goes first`, () => {
    for (let i = 1; i <= MAX_TOASTS + 2; i += 1) toast.success(`T${i}`);
    expect(messages()).toEqual(Array.from({ length: MAX_TOASTS }, (_, i) => `T${i + 3}`));
  });

  it('pause stops the clock (mouse over the toast) and resume continues with the time left', () => {
    const id = toast.success('Saved');
    vi.advanceTimersByTime(SUCCESS_MS - 1000);
    pause(id);
    vi.advanceTimersByTime(60_000);
    expect(messages()).toEqual(['Saved']);
    resume(id);
    vi.advanceTimersByTime(999);
    expect(messages()).toEqual(['Saved']);
    vi.advanceTimersByTime(1);
    expect(messages()).toEqual([]);
  });

  it('notifies subscribers on every change, and unsubscribe stops it', () => {
    const fn = vi.fn();
    const off = subscribe(fn);
    const id = toast.success('A');
    dismiss(id);
    expect(fn).toHaveBeenCalledTimes(2);
    off();
    toast.success('B');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('toast.error accepts an error object and words it with errorText', () => {
    toast.error(new ApiError(403, { code: 'FORBIDDEN', message: 'Missing voucher.post' }));
    expect(getToasts()[0]).toMatchObject({ tone: 'error', message: errorText(new ApiError(403)) });
  });
});

describe('errorText', () => {
  it('network failure: says the server may be waking up', () => {
    expect(errorText(new ApiError(0, { code: 'NETWORK_ERROR' }))).toMatch(/reach the server/i);
  });

  it('a gateway error (cold start or busy server) asks to try again', () => {
    for (const status of [502, 503, 504]) {
      expect(errorText(new ApiError(status))).toMatch(/waking up|try again/i);
    }
  });

  it('403 explains it is about this branch', () => {
    expect(errorText(new ApiError(403, { message: 'Missing permission voucher.post' }))).toMatch(
      /permission.*branch/i,
    );
  });

  it('500 never shows internal detail', () => {
    expect(errorText(new ApiError(500, { message: 'TypeError at x.js:12' }))).not.toMatch(
      /TypeError/,
    );
  });

  it('other API errors (409, 422, 404) keep the server message, which is written for users', () => {
    const stale = new ApiError(409, {
      code: 'STALE_VERSION',
      message: 'Someone changed this voucher. Reload to see the latest version.',
    });
    expect(errorText(stale)).toBe(stale.message);
    expect(errorText(new ApiError(422, { message: 'Date is before the lock date' }))).toBe(
      'Date is before the lock date',
    );
  });

  it('a plain Error or a string still gives text; nothing gives a fallback', () => {
    expect(errorText(new Error('Boom'))).toBe('Boom');
    expect(errorText('Plain text')).toBe('Plain text');
    expect(errorText(undefined)).toMatch(/went wrong/i);
  });
});
