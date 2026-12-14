import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Counter } from '../src/modules/vouchers/counter.model.js';
import { LedgerEntry } from '../src/modules/ledger/ledgerEntry.model.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const as = (token) => ({
  get: (path, query = {}) => request(app).get(`/api/v1${path}`).query(query).set(bearer(token)),
  post: (path, body) => request(app).post(`/api/v1${path}`).set(bearer(token)).send(body),
  patch: (path, body) => request(app).patch(`/api/v1${path}`).set(bearer(token)).send(body),
});

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});

describe('REQUIRED TEST 5 (masters half): masters are company-wide', () => {
  it('a party created in DXB is visible and usable in AUH', async () => {
    const created = await as(admin).post('/parties', {
      type: 'customer',
      code: 'C900',
      name: 'Shared Customer LLC',
      creditLimit: 100000,
    });
    expect(created.status).toBe(201);
    const auh = await tokenFor(app, 'admin@demo.test', ids.auh);
    const seen = await as(auh).get('/parties', { search: 'Shared' });
    expect(seen.body.data.map((p) => p.code)).toEqual(['C900']);
    const saved = await as(auh).post(
      '/vouchers',
      workedExample(ids, { partyId: created.body._id }),
    );
    expect(saved.status).toBe(201);
    expect(saved.body.voucher.number).toBe('AUH-SI-2026-00001');
  });
});

describe('accounts (chart of accounts)', () => {
  it('lists the 13 seeded accounts and creates new ones; duplicate code is 409', async () => {
    const list = await as(admin).get('/accounts', { limit: 100 });
    expect(list.body.total).toBe(13);
    const rent = await as(admin).post('/accounts', {
      code: '6100',
      name: 'Rent',
      group: 'Expense',
    });
    expect(rent.status).toBe(201);
    expect(rent.body).toMatchObject({ isSystem: false, partyType: null });
    const dup = await as(admin).post('/accounts', {
      code: '6100',
      name: 'Rent 2',
      group: 'Expense',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE');
    expect(dup.body.error.fields).toHaveProperty('code');
    // companyId is part of the unique key, but not something the user typed
    expect(dup.body.error.fields).not.toHaveProperty('companyId');
  });

  it('system accounts can be renamed, but not regrouped or deactivated', async () => {
    const sales = ids.accounts.SALES;
    expect((await as(admin).patch(`/accounts/${sales}`, { group: 'Asset' })).status).toBe(422);
    expect((await as(admin).patch(`/accounts/${sales}`, { isActive: false })).status).toBe(422);
    const renamed = await as(admin).patch(`/accounts/${sales}`, { name: 'Sales - Retail' });
    expect(renamed.status).toBe(200);
    // Posting finds the account by systemKey, so it still works after the rename
    const saved = await as(admin).post('/vouchers', workedExample(ids));
    const rows = await LedgerEntry.find({ voucherId: saved.body.voucher._id }).lean();
    expect(rows.some((r) => String(r.accountId) === sales && r.credit === 149222)).toBe(true);
  });

  it('filters cash / bank accounts for the receipt form', async () => {
    const res = await as(admin).get('/accounts', { isCashBank: 'true' });
    expect(res.body.data.map((a) => a.name).sort()).toEqual(['Bank', 'Cash']);
  });
});

describe('parties', () => {
  it('validates money as integer fils and paginates with search and type filters', async () => {
    const bad = await as(admin).post('/parties', {
      type: 'customer',
      code: 'C901',
      name: 'Float Ltd',
      creditLimit: 100.5,
    });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fields).toHaveProperty('creditLimit');

    const page = await as(admin).get('/parties', { type: 'customer', limit: 1 });
    expect(page.body).toMatchObject({ page: 1, limit: 1, total: 2 });
    expect(page.body.data).toHaveLength(1);
  });

  it('the type of a party never changes on update', async () => {
    const res = await as(admin).patch(`/parties/${ids.customer}`, {
      name: 'Blue Falcon Trading LLC',
      type: 'supplier',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: 'Blue Falcon Trading LLC', type: 'customer' });
  });

  it('a Viewer can read masters but not change them', async () => {
    const viewer = await tokenFor(app, 'viewer@demo.test');
    expect((await as(viewer).get('/parties')).status).toBe(200);
    expect(
      (await as(viewer).post('/parties', { type: 'customer', code: 'C902', name: 'No' })).status,
    ).toBe(403);
  });
});

describe('items and the tax master', () => {
  it('an item takes its VAT % from the tax it points to', async () => {
    const taxes = await as(admin).get('/taxes');
    const zero = taxes.body.data.find((t) => t.rate === 0);
    const res = await as(admin).post('/items', {
      code: 'ITEM-Z',
      name: 'Zero item',
      price: 1000,
      taxId: zero._id,
    });
    expect(res.status).toBe(201);
    expect(res.body.vatPct).toBe(0);
    const badTax = await as(admin).post('/items', {
      code: 'ITEM-Y',
      name: 'Y',
      price: 1000,
      taxId: '000000000000000000000000',
    });
    expect(badTax.status).toBe(422);
  });

  it('a new tax rate becomes a valid VAT % on vouchers', async () => {
    const body = workedExample(ids);
    body.lines[1].vatPct = 10;
    expect((await as(admin).post('/vouchers', body)).status).toBe(422);
    expect((await as(admin).post('/taxes', { name: 'VAT 10%', rate: 10 })).status).toBe(201);
    expect((await as(admin).post('/vouchers', body)).status).toBe(201);
  });
});

describe('branches, financial years, lock date', () => {
  it('a new branch gets a counter for every FY and voucher type; its code cannot change', async () => {
    const res = await as(admin).post('/branches', { code: 'SHJ', name: 'Sharjah' });
    expect(res.status).toBe(201);
    expect(await Counter.countDocuments({ branchId: res.body._id })).toBe(2 * 7);
    const patched = await as(admin).patch(`/branches/${res.body._id}`, {
      code: 'XXX',
      name: 'Sharjah HQ',
    });
    expect(patched.body).toMatchObject({ code: 'SHJ', name: 'Sharjah HQ' });
  });

  it('a new FY gets counters for every branch; overlapping years are refused', async () => {
    const res = await as(admin).post('/financial-years', {
      name: '2028',
      startDate: '2028-01-01',
      endDate: '2028-12-31',
    });
    expect(res.status).toBe(201);
    expect(res.body.endDate).toBe('2028-12-31T23:59:59.999Z');
    expect(await Counter.countDocuments({ fyId: res.body._id })).toBe(2 * 7);
    const overlap = await as(admin).post('/financial-years', {
      name: '2028b',
      startDate: '2028-06-01',
      endDate: '2029-05-31',
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('FY_OVERLAP');
    const backwards = await as(admin).post('/financial-years', {
      name: '2030',
      startDate: '2030-12-31',
      endDate: '2030-01-01',
    });
    expect(backwards.status).toBe(400);
  });

  it('the lock date set here blocks vouchers on or before it; null clears it', async () => {
    const lock = await as(admin).patch('/company/lock-date', { lockDate: '2026-06-30' });
    expect(lock.status).toBe(200);
    expect(lock.body.periodLockDate).toBe('2026-06-30T00:00:00.000Z');
    expect((await as(admin).post('/vouchers', workedExample(ids))).status).toBe(409);
    await as(admin).patch('/company/lock-date', { lockDate: null });
    expect((await as(admin).post('/vouchers', workedExample(ids))).status).toBe(201);
    const viewer = await tokenFor(app, 'viewer@demo.test');
    expect((await as(viewer).patch('/company/lock-date', { lockDate: null })).status).toBe(403);
  });
});
