import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessToken } from './api.js';
import { login, restore } from './session.js';
import { clearToasts, getToasts } from './toast.js';

const session = {
  accessToken: 'tok',
  user: { name: 'Admin User' },
  activeBranchId: 'b1',
  branches: [{ id: 'b1', code: 'DXB', name: 'Dubai', role: 'Admin' }],
  permissions: [],
};
const json = (body) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

beforeEach(() => {
  clearToasts();
  setAccessToken(null);
  globalThis.fetch = vi.fn(async () => json(session));
});
afterEach(() => vi.restoreAllMocks());

describe('login toast', () => {
  it('a successful login shows a welcome toast with the branch and role', async () => {
    await login({ email: 'admin@demo.test', password: 'Admin@1234' });
    expect(getToasts()).toEqual([
      expect.objectContaining({
        tone: 'success',
        message: 'Welcome, Admin User. You are in DXB · Dubai as Admin.',
      }),
    ]);
  });

  it('restoring the session on a page reload shows no toast', async () => {
    await restore();
    expect(getToasts()).toEqual([]);
  });

  it('a failed login shows no toast (the form shows the error inline)', async () => {
    globalThis.fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { code: 'INVALID_LOGIN', message: 'Wrong email or password', fields: {} },
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
    );
    await expect(login({ email: 'a@b.c', password: 'nope' })).rejects.toThrow();
    expect(getToasts()).toEqual([]);
  });
});
