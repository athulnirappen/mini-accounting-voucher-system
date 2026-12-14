import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { seedDatabase } from '../src/seed/seedDatabase.js';
import { AuditLog } from '../src/modules/audit/auditLog.model.js';
import { Branch } from '../src/modules/company/branch.model.js';
import { User } from '../src/modules/users/user.model.js';
import { bearer, login, password, refreshCookie } from './helpers/auth.js';

const app = createApp();
const codeOf = async (branchId) => (await Branch.findById(branchId).lean()).code;
const branchIdOf = async (code) => (await Branch.findOne({ code }).lean())._id.toString();

beforeEach(async () => {
  await seedDatabase();
});

describe('POST /auth/login', () => {
  it('returns an access token, the session, and an httpOnly refresh cookie', async () => {
    const { res, body } = await login(app, 'accountant@demo.test');
    expect(body.accessToken).toEqual(expect.any(String));
    expect(body.user).toMatchObject({ email: 'accountant@demo.test', name: 'Accountant User' });
    expect(await codeOf(body.activeBranchId)).toBe('DXB');
    expect(body.permissions).toContain('voucher.cancel');
    expect(body.branches.map((b) => [b.code, b.role]).sort()).toEqual([
      ['AUH', 'Viewer'],
      ['DXB', 'Accountant'],
    ]);

    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('refreshToken='));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/i);
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@demo.test', password: 'nope-nope' });
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ghost@demo.test', password: 'nope-nope' });
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    expect(refreshCookie(wrong)).toBeNull();
  });

  it('logs successful and failed logins in the audit trail', async () => {
    await login(app, 'clerk@demo.test');
    await request(app)
      .post('/api/v1/auth/login')
      .set('User-Agent', 'vitest')
      .send({ email: 'clerk@demo.test', password: 'wrong-password' });
    const rows = await AuditLog.find().sort({ at: 1, _id: 1 }).lean();
    expect(rows.map((r) => r.action)).toEqual(['login', 'login_failed']);
    expect(rows[1]).toMatchObject({ userName: 'clerk@demo.test', userAgent: 'vitest' });
  });

  it('rejects an inactive user', async () => {
    await User.updateOne({ email: 'viewer@demo.test' }, { isActive: false });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@demo.test', password: password('viewer@demo.test') });
    expect(res.status).toBe(401);
  });

  it('validates the body', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ password: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('email');
  });
});

describe('authenticate (GET /auth/me)', () => {
  it('401 without a token, with a bad token, and with an expired token', async () => {
    const none = await request(app).get('/api/v1/auth/me');
    expect(none.status).toBe(401);

    const bad = await request(app).get('/api/v1/auth/me').set(bearer('not-a-jwt'));
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_TOKEN');

    const { body } = await login(app, 'admin@demo.test');
    const claims = jwt.decode(body.accessToken);
    const expired = jwt.sign(
      { ...claims, exp: Math.floor(Date.now() / 1000) - 10 },
      process.env.JWT_ACCESS_SECRET,
    );
    const old = await request(app).get('/api/v1/auth/me').set(bearer(expired));
    expect(old.status).toBe(401);
    expect(old.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('returns the session for a valid token', async () => {
    const { token } = await login(app, 'admin@demo.test');
    const res = await request(app).get('/api/v1/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('admin@demo.test');
    expect(res.body.permissions).toContain('user.manage');
    expect(res.body.accessToken).toBeUndefined();
  });

  it('rejects the token of a user who was deactivated after logging in', async () => {
    const { token } = await login(app, 'clerk@demo.test');
    await User.updateOne({ email: 'clerk@demo.test' }, { isActive: false });
    const res = await request(app).get('/api/v1/auth/me').set(bearer(token));
    expect(res.status).toBe(401);
  });
});

describe('POST /auth/switch-branch', () => {
  it('reissues the token for a branch the user belongs to, with that branch role', async () => {
    const { token } = await login(app, 'accountant@demo.test');
    const res = await request(app)
      .post('/api/v1/auth/switch-branch')
      .set(bearer(token))
      .send({ branchId: await branchIdOf('AUH') });
    expect(res.status).toBe(200);
    expect(await codeOf(res.body.activeBranchId)).toBe('AUH');
    expect(res.body.permissions).not.toContain('voucher.create'); // Viewer in AUH
    expect(jwt.decode(res.body.accessToken).bid).toBe(await branchIdOf('AUH'));
  });

  it('403 for a branch the user does not belong to', async () => {
    const { token } = await login(app, 'clerk@demo.test');
    const res = await request(app)
      .post('/api/v1/auth/switch-branch')
      .set(bearer(token))
      .send({ branchId: await branchIdOf('AUH') });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_BRANCH_ACCESS');
  });

  it('400 for a malformed branch id', async () => {
    const { token } = await login(app, 'clerk@demo.test');
    const res = await request(app)
      .post('/api/v1/auth/switch-branch')
      .set(bearer(token))
      .send({ branchId: 'DXB' });
    expect(res.status).toBe(400);
  });
});

describe('POST /auth/refresh (rotation)', () => {
  it('issues a new access token and a new refresh cookie', async () => {
    const { cookie } = await login(app, 'admin@demo.test');
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    const next = refreshCookie(res);
    expect(next).toBeTruthy();
    expect(next).not.toBe(cookie);
  });

  it('keeps the branch chosen with switch-branch', async () => {
    const { token, cookie } = await login(app, 'accountant@demo.test');
    await request(app)
      .post('/api/v1/auth/switch-branch')
      .set(bearer(token))
      .set('Cookie', cookie)
      .send({ branchId: await branchIdOf('AUH') });
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(await codeOf(res.body.activeBranchId)).toBe('AUH');
  });

  it('treats reuse of an old refresh token as theft: 401 and the newer token dies too', async () => {
    const { cookie: first } = await login(app, 'admin@demo.test');
    const rotated = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    const second = refreshCookie(rotated);

    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_REUSED');

    const after = await request(app).post('/api/v1/auth/refresh').set('Cookie', second);
    expect(after.status).toBe(401);
  });

  it('401 without a cookie or with an unknown one', async () => {
    expect((await request(app).post('/api/v1/auth/refresh')).status).toBe(401);
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', 'refreshToken=made-up');
    expect(res.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('revokes the refresh token and clears the cookie', async () => {
    const { cookie } = await login(app, 'admin@demo.test');
    const res = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'].join(';')).toMatch(/refreshToken=;/);
    const again = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(again.status).toBe(401);
  });
});

describe('client IP behind proxies', () => {
  it('records the browser IP, not a proxy IP, when trusting the production hop count', async () => {
    // Chain seen in production: browser, Vercel egress, Cloudflare, Render internal,
    // then a local proxy on the socket. Trusting 4 hops lands on the browser.
    const prodLike = createApp({ trustProxyHops: 4 });
    await request(prodLike)
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '103.42.196.114, 3.110.178.191, 172.68.174.82, 10.28.199.10')
      .send({ email: 'viewer@demo.test', password: password('viewer@demo.test') });
    const row = await AuditLog.findOne({ action: 'login' }).lean();
    expect(row.ip).toBe('103.42.196.114');
  });
});
