import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Role } from '../src/modules/roles/role.model.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const as = (token) => ({
  get: (path) => request(app).get(`/api/v1${path}`).set(bearer(token)),
  post: (path, body) => request(app).post(`/api/v1${path}`).set(bearer(token)).send(body),
  patch: (path, body) => request(app).patch(`/api/v1${path}`).set(bearer(token)).send(body),
  put: (path, body) => request(app).put(`/api/v1${path}`).set(bearer(token)).send(body),
});
const roleId = async (name) => String((await Role.findOne({ name }).lean())._id);

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});

describe('users', () => {
  it('creates a user who can log in with the role given per branch', async () => {
    const res = await as(admin).post('/users', {
      name: 'New Clerk',
      email: 'NEW.clerk@demo.test',
      password: 'Secret#2026',
      branchRoles: [{ branchId: ids.auh, roleId: await roleId('Clerk') }],
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ email: 'new.clerk@demo.test', defaultBranchId: ids.auh });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|Secret/);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'new.clerk@demo.test', password: 'Secret#2026' });
    expect(login.status).toBe(200);
    expect(login.body.branches.map((b) => [b.code, b.role])).toEqual([['AUH', 'Clerk']]);
  });

  it('refuses a duplicate email, a short password and unknown branch / role ids', async () => {
    const base = { name: 'X', password: 'Secret#2026', branchRoles: [] };
    expect((await as(admin).post('/users', { ...base, email: 'admin@demo.test' })).status).toBe(
      409,
    );
    expect(
      (await as(admin).post('/users', { ...base, email: 'a@demo.test', password: 'short' })).status,
    ).toBe(400);
    const bad = await as(admin).post('/users', {
      ...base,
      email: 'b@demo.test',
      branchRoles: [{ branchId: '000000000000000000000000', roleId: await roleId('Clerk') }],
    });
    expect(bad.status).toBe(422);
  });

  it('lists users with their role per branch, never the password hash', async () => {
    const res = await as(admin).get('/users');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(4);
    const accountant = res.body.data.find((u) => u.email === 'accountant@demo.test');
    expect(accountant.branchRoles.map((b) => [b.branchCode, b.roleName]).sort()).toEqual([
      ['AUH', 'Viewer'],
      ['DXB', 'Accountant'],
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash/);
  });

  it('changing branch roles applies on the next request', async () => {
    const accountantAuh = await tokenFor(app, 'accountant@demo.test', ids.auh);
    expect((await as(accountantAuh).post('/vouchers', workedExample(ids))).status).toBe(403);
    const users = (await as(admin).get('/users')).body.data;
    const accountant = users.find((u) => u.email === 'accountant@demo.test');
    const res = await as(admin).put(`/users/${accountant._id}/branch-roles`, {
      branchRoles: [
        { branchId: ids.dxb, roleId: await roleId('Accountant') },
        { branchId: ids.auh, roleId: await roleId('Accountant') },
      ],
    });
    expect(res.status).toBe(200);
    expect((await as(accountantAuh).post('/vouchers', workedExample(ids))).status).toBe(201);
  });

  it('an admin cannot deactivate themselves; only user.manage reaches these routes', async () => {
    const me = (await as(admin).get('/auth/me')).body.user;
    const res = await as(admin).patch(`/users/${me.id}`, { isActive: false });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SELF_LOCKOUT');
    const clerk = await tokenFor(app, 'clerk@demo.test');
    expect((await as(clerk).get('/users')).status).toBe(403);
    expect((await as(clerk).get('/roles')).status).toBe(403);
  });
});

describe('roles and the permission tick grid', () => {
  it('lists every permission key, grouped by module, for the grid', async () => {
    const res = await as(admin).get('/permissions');
    expect(res.status).toBe(200);
    expect(res.body.keys).toHaveLength(13);
    expect(res.body.modules.find((m) => m.module === 'voucher').actions).toEqual([
      'view',
      'create',
      'post',
      'edit',
      'cancel',
      'delete',
      'approve',
    ]);
  });

  it('saving the grid changes what a role can do at once', async () => {
    const clerkRole = await roleId('Clerk');
    const clerk = await tokenFor(app, 'clerk@demo.test');
    const v = (await as(admin).post('/vouchers', workedExample(ids))).body.voucher;
    expect((await as(clerk).post(`/vouchers/${v._id}/cancel`, { reason: 'Test' })).status).toBe(
      403,
    );

    const roles = (await as(admin).get('/roles')).body.data;
    const current = roles.find((r) => r.name === 'Clerk').permissions;
    const res = await as(admin).put(`/roles/${clerkRole}/permissions`, {
      permissions: [...current, 'voucher.cancel'],
    });
    expect(res.status).toBe(200);
    expect((await as(clerk).post(`/vouchers/${v._id}/cancel`, { reason: 'Test' })).status).toBe(
      200,
    );
  });

  it('refuses unknown keys, and refuses to remove user.manage from your own role', async () => {
    const adminRole = await roleId('Admin');
    const unknown = await as(admin).put(`/roles/${adminRole}/permissions`, {
      permissions: ['voucher.fly'],
    });
    expect(unknown.status).toBe(400);
    const lockout = await as(admin).put(`/roles/${adminRole}/permissions`, {
      permissions: ['voucher.view'],
    });
    expect(lockout.status).toBe(409);
    expect(lockout.body.error.code).toBe('SELF_LOCKOUT');
  });
});
