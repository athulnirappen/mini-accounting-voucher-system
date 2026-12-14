import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { LedgerEntry } from '../src/modules/ledger/ledgerEntry.model.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const save = (token, body) => request(app).post('/api/v1/vouchers').set(bearer(token)).send(body);
const list = (token, query = {}) =>
  request(app).get('/api/v1/vouchers').query(query).set(bearer(token));
const get = (token, path) => request(app).get(`/api/v1/vouchers/${path}`).set(bearer(token));

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});

async function seedVouchers() {
  const made = [];
  made.push((await save(admin, workedExample(ids, { date: '2026-06-01' }))).body.voucher);
  made.push(
    (await save(admin, workedExample(ids, { date: '2026-06-02', reference: 'PO-778' }))).body
      .voucher,
  );
  made.push(
    (await save(admin, workedExample(ids, { date: '2026-06-03', partyId: ids.customer2 }))).body
      .voucher,
  );
  made.push(
    (
      await save(
        admin,
        workedExample(ids, { type: 'PI', partyId: ids.supplier, date: '2026-06-04' }),
      )
    ).body.voucher,
  );
  made.push(
    (await save(admin, workedExample(ids, { date: '2026-06-05', saveAs: 'draft' }))).body.voucher,
  );
  return made;
}

describe('GET /vouchers (console list)', () => {
  it('lists this branch, newest first, with the columns the console needs', async () => {
    await seedVouchers();
    const res = await list(admin);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 5 });
    expect(res.body.data.map((v) => v.date.slice(0, 10))).toEqual([
      '2026-06-05',
      '2026-06-04',
      '2026-06-03',
      '2026-06-02',
      '2026-06-01',
    ]);
    expect(res.body.data[3]).toMatchObject({
      number: 'DXB-SI-2026-00002',
      type: 'SI',
      status: 'Posted',
      partyName: 'Blue Falcon Trading',
      amount: 156683,
      createdByName: 'Admin User',
    });
    expect(res.body.data[0]).toMatchObject({ status: 'Draft', number: null });
  });

  it('paginates on the server; the amount total covers every match, not just the page', async () => {
    await seedVouchers();
    const pages = [];
    for (const page of [1, 2, 3]) pages.push((await list(admin, { page, limit: 2 })).body);
    expect(pages.map((p) => p.data.length)).toEqual([2, 2, 1]);
    const allIds = pages.flatMap((p) => p.data.map((v) => v._id));
    expect(new Set(allIds).size).toBe(5);
    expect(pages[0].total).toBe(5);
    expect(pages[0].totalAmount).toBe(5 * 156683);
  });

  it('filters by type, status, party and date range', async () => {
    await seedVouchers();
    expect((await list(admin, { type: 'PI' })).body.total).toBe(1);
    expect((await list(admin, { status: 'Draft' })).body.total).toBe(1);
    expect((await list(admin, { partyId: ids.customer2 })).body.total).toBe(1);
    expect((await list(admin, { from: '2026-06-02', to: '2026-06-03' })).body.total).toBe(2);
  });

  it('searches number, reference and party name; regex characters are safe', async () => {
    await seedVouchers();
    expect((await list(admin, { search: 'SI-2026-00002' })).body.total).toBe(1);
    expect((await list(admin, { search: 'po-778' })).body.total).toBe(1);
    expect((await list(admin, { search: 'palm' })).body.data[0].partyName).toBe(
      'Palm Coast Retail',
    );
    const weird = await list(admin, { search: '(.*' });
    expect(weird.status).toBe(200);
    expect(weird.body.total).toBe(0);
  });

  it('validates the query', async () => {
    expect((await list(admin, { limit: 1000 })).status).toBe(400);
    expect((await list(admin, { page: 0 })).status).toBe(400);
    expect((await list(admin, { status: 'Lost' })).status).toBe(400);
  });
});

describe('GET /vouchers/:id (view with ledger rows)', () => {
  it('returns the voucher with names and its ledger rows', async () => {
    const [v] = await seedVouchers();
    const res = await get(admin, v._id);
    expect(res.status).toBe(200);
    expect(res.body.voucher).toMatchObject({
      number: v.number,
      partyName: 'Blue Falcon Trading',
      createdByName: 'Admin User',
    });
    expect(res.body.ledger).toEqual([
      expect.objectContaining({
        accountCode: '1100',
        accountName: 'Customers',
        partyName: 'Blue Falcon Trading',
        debit: 156683,
        credit: 0,
        isReversal: false,
      }),
      expect.objectContaining({
        accountCode: '4000',
        accountName: 'Sales',
        debit: 0,
        credit: 149222,
      }),
      expect.objectContaining({
        accountCode: '2200',
        accountName: 'VAT Output',
        debit: 0,
        credit: 7461,
      }),
    ]);
  });

  it('a cancelled voucher shows the original rows and the reversal rows', async () => {
    const [v] = await seedVouchers();
    await request(app)
      .post(`/api/v1/vouchers/${v._id}/cancel`)
      .set(bearer(admin))
      .send({ reason: 'Duplicate' });
    const res = await get(admin, v._id);
    expect(res.body.voucher).toMatchObject({ status: 'Cancelled', cancelledByName: 'Admin User' });
    expect(res.body.ledger).toHaveLength(6);
    expect(res.body.ledger.filter((r) => r.isReversal)).toHaveLength(3);
  });
});

describe('GET /vouchers/:id/history (old -> new per field)', () => {
  it('lists create, edit and cancel with the changed fields only', async () => {
    const [v] = await seedVouchers();
    const body = workedExample(ids, { date: '2026-06-01' });
    body.lines[1].qty = 4;
    await request(app).put(`/api/v1/vouchers/${v._id}`).set(bearer(admin)).send(body);
    await request(app)
      .post(`/api/v1/vouchers/${v._id}/cancel`)
      .set(bearer(admin))
      .send({ reason: 'Customer cancelled' });

    const res = await get(admin, `${v._id}/history`);
    expect(res.status).toBe(200);
    expect(res.body.map((h) => h.action)).toEqual(['create', 'edit', 'cancel']);
    expect(res.body[0]).toMatchObject({ userName: 'Admin User', version: 1 });

    const edit = Object.fromEntries(res.body[1].changes.map((c) => [c.field, [c.from, c.to]]));
    expect(edit['lines.1.qty']).toEqual([3, 4]);
    expect(edit['totals.total']).toEqual([156683, 167182]);
    expect(edit.version).toEqual([1, 2]);
    expect(Object.keys(edit)).not.toContain('updatedAt');
    expect(Object.keys(edit)).not.toContain('lines.0.qty'); // unchanged

    const cancel = Object.fromEntries(res.body[2].changes.map((c) => [c.field, [c.from, c.to]]));
    expect(cancel.status).toEqual(['Posted', 'Cancelled']);
    expect(cancel.cancelReason).toEqual([null, 'Customer cancelled']);
  });

  it('a deleted draft still has its history', async () => {
    const draft = (await save(admin, workedExample(ids, { saveAs: 'draft' }))).body.voucher;
    await request(app).delete(`/api/v1/vouchers/${draft._id}`).set(bearer(admin));
    const res = await get(admin, `${draft._id}/history`);
    expect(res.status).toBe(200);
    expect(res.body.map((h) => h.action)).toEqual(['create', 'delete']);
  });
});

describe('REQUIRED TEST 5: branch isolation; masters are shared', () => {
  it("AUH cannot list, read, see the history of, or change DXB's vouchers", async () => {
    const dxbVoucher = (await save(admin, workedExample(ids))).body.voucher;
    const dxbDraft = (await save(admin, workedExample(ids, { saveAs: 'draft' }))).body.voucher;
    const auh = await tokenFor(app, 'admin@demo.test', ids.auh);

    expect((await list(auh)).body.total).toBe(0);
    expect((await get(auh, dxbVoucher._id)).status).toBe(404);
    expect((await get(auh, `${dxbVoucher._id}/history`)).status).toBe(404);
    const as = (r) => r.set(bearer(auh));
    expect(
      (await as(request(app).put(`/api/v1/vouchers/${dxbVoucher._id}`)).send(workedExample(ids)))
        .status,
    ).toBe(404);
    expect(
      (
        await as(request(app).post(`/api/v1/vouchers/${dxbVoucher._id}/cancel`)).send({
          reason: 'x-x-x',
        })
      ).status,
    ).toBe(404);
    expect((await as(request(app).post(`/api/v1/vouchers/${dxbDraft._id}/post`))).status).toBe(404);
    expect((await as(request(app).delete(`/api/v1/vouchers/${dxbDraft._id}`))).status).toBe(404);
    expect((await list(admin)).body.total).toBe(2); // still there for DXB
  });

  it('both branches use the same company-wide party, items and accounts', async () => {
    const auh = await tokenFor(app, 'admin@demo.test', ids.auh);
    const dxbV = (await save(admin, workedExample(ids))).body.voucher;
    const auhV = (await save(auh, workedExample(ids))).body.voucher;
    expect(auhV).toMatchObject({
      number: 'AUH-SI-2026-00001',
      partyId: ids.customer,
      branchId: ids.auh,
    });
    expect(auhV.lines[0].itemId).toBe(ids.itemA);
    const auhRows = await LedgerEntry.find({ voucherId: auhV._id }).lean();
    expect(auhRows.every((r) => String(r.branchId) === ids.auh)).toBe(true);
    expect((await list(auh)).body.data.map((v) => v._id)).toEqual([auhV._id]);
    expect((await list(admin)).body.data.map((v) => v._id)).toEqual([dxbV._id]);
  });
});
