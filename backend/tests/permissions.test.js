import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { authenticate } from '../src/middleware/authenticate.js';
import { requirePermission } from '../src/middleware/requirePermission.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { seedDatabase } from '../src/seed/seedDatabase.js';
import { Branch } from '../src/modules/company/branch.model.js';
import { Role } from '../src/modules/roles/role.model.js';
import { User } from '../src/modules/users/user.model.js';
import { bearer, login } from './helpers/auth.js';

// Real login (createApp) + a probe router guarded by the real middleware.
// The real feature routes get the same matrix as they are built (blocks 5-9).
const app = createApp();
const probe = express();
probe.use(express.json(), cookieParser());
const ok = (req, res) => res.json({ ok: true, user: req.user });
probe.post('/vouchers', authenticate, requirePermission('voucher.create'), ok);
probe.post('/vouchers/cancel', authenticate, requirePermission('voucher.cancel'), ok);
probe.get('/users', authenticate, requirePermission('user.manage'), ok);
probe.use(errorHandler);

const ROUTES = [
  ['POST', '/vouchers'],
  ['POST', '/vouchers/cancel'],
  ['GET', '/users'],
];
const call = (method, path, token) =>
  request(probe)[method.toLowerCase()](path).set(bearer(token)).send({});

async function tokenFor(email, branchCode) {
  const { token } = await login(app, email);
  if (!branchCode) return token;
  const branch = await Branch.findOne({ code: branchCode }).lean();
  const res = await request(app)
    .post('/api/v1/auth/switch-branch')
    .set(bearer(token))
    .send({ branchId: branch._id.toString() });
  return res.body.accessToken;
}

beforeEach(async () => {
  await seedDatabase();
});

describe('role x route matrix (permissions come from the DB, per branch)', () => {
  //            user                    branch   create  cancel  users
  const MATRIX = [
    ['admin@demo.test', 'DXB', [200, 200, 200]],
    ['admin@demo.test', 'AUH', [200, 200, 200]],
    ['accountant@demo.test', 'DXB', [200, 200, 403]],
    ['accountant@demo.test', 'AUH', [403, 403, 403]], // Viewer in AUH
    ['clerk@demo.test', 'DXB', [200, 403, 403]],
    ['viewer@demo.test', 'DXB', [403, 403, 403]],
  ];

  for (const [email, branch, expected] of MATRIX) {
    it(`${email} in ${branch}`, async () => {
      const token = await tokenFor(email, branch === 'DXB' ? null : branch);
      const statuses = [];
      for (const [method, path] of ROUTES) statuses.push((await call(method, path, token)).status);
      expect(statuses).toEqual(expected);
    });
  }

  it('a 403 uses the standard error shape', async () => {
    const token = await tokenFor('viewer@demo.test');
    const res = await call('POST', '/vouchers', token);
    expect(res.body).toEqual({
      error: { code: 'FORBIDDEN', message: expect.any(String), fields: {} },
    });
  });
});

describe('permission changes apply without logging in again', () => {
  it('removing voucher.create from Clerk blocks the clerk on the next request', async () => {
    const token = await tokenFor('clerk@demo.test');
    expect((await call('POST', '/vouchers', token)).status).toBe(200);
    await Role.updateOne({ name: 'Clerk' }, { $pull: { permissions: 'voucher.create' } });
    expect((await call('POST', '/vouchers', token)).status).toBe(403);
  });

  it('removing a user from the branch blocks the old token', async () => {
    const token = await tokenFor('clerk@demo.test');
    await User.updateOne({ email: 'clerk@demo.test' }, { $set: { branchRoles: [] } });
    const res = await call('POST', '/vouchers', token);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_BRANCH_ACCESS');
  });
});

describe('req.user scope comes from the token only', () => {
  it('ignores companyId / branchId sent in the body', async () => {
    const token = await tokenFor('admin@demo.test');
    const dxb = await Branch.findOne({ code: 'DXB' }).lean();
    const res = await request(probe)
      .post('/vouchers')
      .set(bearer(token))
      .send({ branchId: '000000000000000000000000', companyId: '000000000000000000000000' });
    expect(res.status).toBe(200);
    expect(res.body.user.branchId).toBe(dxb._id.toString());
    expect(res.body.user.companyId).toBe(dxb.companyId.toString());
  });
});
