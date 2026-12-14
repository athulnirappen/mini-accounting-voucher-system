import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AuditLog } from '../src/modules/audit/auditLog.model.js';
import { Company } from '../src/modules/company/company.model.js';
import { LedgerEntry } from '../src/modules/ledger/ledgerEntry.model.js';
import { Voucher } from '../src/modules/vouchers/voucher.model.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const api = (token) => ({
  save: (body) => request(app).post('/api/v1/vouchers').set(bearer(token)).send(body),
  edit: (id, body, headers = {}) =>
    request(app).put(`/api/v1/vouchers/${id}`).set(bearer(token)).set(headers).send(body),
  cancel: (id, body = { reason: 'Entered twice' }) =>
    request(app).post(`/api/v1/vouchers/${id}/cancel`).set(bearer(token)).send(body),
  remove: (id) => request(app).delete(`/api/v1/vouchers/${id}`).set(bearer(token)),
});

const rowsOf = (voucherId) => LedgerEntry.find({ voucherId }).lean();
const netByAccount = (rows) => {
  const net = {};
  for (const r of rows)
    net[String(r.accountId)] = (net[String(r.accountId)] ?? 0) + r.debit - r.credit;
  return net;
};
async function trialBalanceHolds() {
  const rows = await LedgerEntry.find().lean();
  const dr = rows.reduce((s, r) => s + r.debit, 0);
  const cr = rows.reduce((s, r) => s + r.credit, 0);
  return dr === cr;
}
const receipt = (invoiceId, extra = {}) => ({
  type: 'RV',
  date: '2026-06-20',
  partyId: ids.customer,
  cashBankAccountId: ids.accounts.CASH,
  amount: 100000,
  ...(invoiceId ? { againstInvoiceId: invoiceId } : {}),
  ...extra,
});

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});
afterEach(() => vi.restoreAllMocks());

describe('REQUIRED TEST 4a: editing a posted voucher', () => {
  it('replaces the ledger rows (never doubles them), keeps the number, version + 1', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const body = workedExample(ids);
    body.lines[1].qty = 4; // Item B 3 -> 4
    const res = await api(admin).edit(saved._id, body);
    expect(res.status).toBe(200);
    expect(res.body.voucher).toMatchObject({ number: saved.number, version: 2, status: 'Posted' });

    const rows = await rowsOf(saved._id);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.voucherVersion === 2)).toBe(true);
    // Item B: 4 x 99.99 = 399.96 net, VAT 20.00 -> invoice 1,192.25 + 399.96 = 1,592.21 net
    expect(res.body.voucher.totals).toMatchObject({ net: 159221, vat: 7961, total: 167182 });
    expect(rows.find((r) => r.debit > 0).debit).toBe(167182);

    const again = await api(admin).edit(saved._id, workedExample(ids));
    expect(again.body.voucher.version).toBe(3);
    expect(await rowsOf(saved._id)).toHaveLength(3);
    expect(await trialBalanceHolds()).toBe(true);
  });

  it('writes an audit row with the record before and after', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const body = workedExample(ids);
    body.lines[1].qty = 4;
    await api(admin).edit(saved._id, body);
    const row = await AuditLog.findOne({ action: 'edit' }).lean();
    expect(row.before).toMatchObject({ version: 1, totals: { total: 156683 } });
    expect(row.after).toMatchObject({ version: 2, totals: { total: 167182 } });
    expect(row.voucherNumber).toBe(saved.number);
  });

  it('ignores a number sent by the client', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const res = await api(admin).edit(saved._id, { ...workedExample(ids), number: 'X-1' });
    expect(res.body.voucher.number).toBe('DXB-SI-2026-00001');
  });

  it('cannot change the type or move the voucher to another financial year', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const type = await api(admin).edit(saved._id, workedExample(ids, { type: 'CN' }));
    expect(type.status).toBe(422);
    expect(type.body.error.code).toBe('TYPE_CHANGE');
    const fy = await api(admin).edit(saved._id, workedExample(ids, { date: '2027-01-10' }));
    expect(fy.status).toBe(422);
    expect(fy.body.error.code).toBe('FY_CHANGE');
  });

  it('checks the lock date on BOTH the old and the new date', async () => {
    const june = (await api(admin).save(workedExample(ids))).body.voucher; // 2026-06-15
    const july = (await api(admin).save(workedExample(ids, { date: '2026-07-05' }))).body.voucher;
    await Company.updateOne({}, { periodLockDate: new Date('2026-06-30T00:00:00Z') });

    // Old date is locked: cannot move it out of the locked period
    const out = await api(admin).edit(june._id, workedExample(ids, { date: '2026-07-10' }));
    expect(out.status).toBe(409);
    expect(out.body.error.code).toBe('PERIOD_LOCKED');
    // New date is locked: cannot move it into the locked period
    const into = await api(admin).edit(july._id, workedExample(ids, { date: '2026-06-20' }));
    expect(into.status).toBe(409);
    expect(into.body.error.code).toBe('PERIOD_LOCKED');
    // Both open: fine
    const ok = await api(admin).edit(july._id, workedExample(ids, { date: '2026-07-06' }));
    expect(ok.status).toBe(200);
  });

  it('If-Match with an old version is refused (409), so two editors cannot overwrite each other', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    await api(admin).edit(saved._id, workedExample(ids), { 'If-Match': '1' });
    const stale = await api(admin).edit(saved._id, workedExample(ids), { 'If-Match': '1' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('STALE_VERSION');
  });

  it('a failure while replacing rows rolls the whole edit back', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    vi.spyOn(LedgerEntry, 'insertMany').mockRejectedValueOnce(new Error('disk full'));
    const body = workedExample(ids);
    body.lines[1].qty = 4;
    expect((await api(admin).edit(saved._id, body)).status).toBe(500);
    const rows = await rowsOf(saved._id);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.debit > 0).debit).toBe(156683);
    expect((await Voucher.findById(saved._id).lean()).version).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'edit' })).toBe(0);
  });

  it('needs voucher.edit (Clerk has none)', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const clerk = await tokenFor(app, 'clerk@demo.test');
    expect((await api(clerk).edit(saved._id, workedExample(ids))).status).toBe(403);
  });

  it('a draft edit stays a draft with no number and no rows', async () => {
    const draft = (await api(admin).save(workedExample(ids, { saveAs: 'draft' }))).body.voucher;
    const res = await api(admin).edit(draft._id, workedExample(ids));
    expect(res.body.voucher).toMatchObject({ status: 'Draft', number: null, version: 2 });
    expect(await rowsOf(draft._id)).toHaveLength(0);
  });
});

describe('REQUIRED TEST 4b: cancel reverses the rows', () => {
  it('adds reversal rows, keeps the original rows and the number, needs a reason', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const res = await api(admin).cancel(saved._id, { reason: 'Customer returned the order' });
    expect(res.status).toBe(200);
    expect(res.body.voucher).toMatchObject({
      status: 'Cancelled',
      number: 'DXB-SI-2026-00001',
      cancelReason: 'Customer returned the order',
    });
    const rows = await rowsOf(saved._id);
    expect(rows).toHaveLength(6);
    expect(rows.filter((r) => r.isReversal)).toHaveLength(3);
    expect(Object.values(netByAccount(rows)).every((v) => v === 0)).toBe(true);
    expect(await trialBalanceHolds()).toBe(true);

    const audit = await AuditLog.findOne({ action: 'cancel' }).lean();
    expect(audit.before.status).toBe('Posted');
    expect(audit.after.status).toBe('Cancelled');
  });

  it('a reason is required', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const res = await api(admin).cancel(saved._id, {});
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty('reason');
  });

  it('cannot cancel twice, cannot cancel a draft, cannot edit a cancelled voucher', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    await api(admin).cancel(saved._id);
    expect((await api(admin).cancel(saved._id)).status).toBe(409);
    expect((await api(admin).edit(saved._id, workedExample(ids))).status).toBe(409);
    expect(await rowsOf(saved._id)).toHaveLength(6);
    const draft = (await api(admin).save(workedExample(ids, { saveAs: 'draft' }))).body.voucher;
    expect((await api(admin).cancel(draft._id)).status).toBe(409);
  });

  it('a locked period cannot be cancelled', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    await Company.updateOne({}, { periodLockDate: new Date('2026-06-30T00:00:00Z') });
    const res = await api(admin).cancel(saved._id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PERIOD_LOCKED');
  });

  it('needs voucher.cancel (Clerk has none)', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const clerk = await tokenFor(app, 'clerk@demo.test');
    expect((await api(clerk).cancel(saved._id)).status).toBe(403);
  });
});

describe('an invoice with a linked receipt cannot be cancelled', () => {
  it('409 while linked; fine after the receipt is unlinked', async () => {
    const inv = (await api(admin).save(workedExample(ids))).body.voucher;
    const rv = (await api(admin).save(receipt(inv._id))).body.voucher;

    const blocked = await api(admin).cancel(inv._id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('LINKED_RECEIPT');

    // Unlink = edit the receipt without againstInvoiceId
    const unlinked = await api(admin).edit(rv._id, receipt(null));
    expect(unlinked.status).toBe(200);
    expect(unlinked.body.voucher.againstInvoiceId).toBeUndefined();
    expect((await api(admin).cancel(inv._id)).status).toBe(200);
  });

  it('a cancelled receipt does not block the invoice', async () => {
    const inv = (await api(admin).save(workedExample(ids))).body.voucher;
    const rv = (await api(admin).save(receipt(inv._id))).body.voucher;
    await api(admin).cancel(rv._id);
    expect((await api(admin).cancel(inv._id)).status).toBe(200);
  });

  it('cancel and link at the same moment: exactly one of them wins', async () => {
    for (let i = 0; i < 5; i++) {
      const inv = (await api(admin).save(workedExample(ids))).body.voucher;
      const [cancel, link] = await Promise.all([
        api(admin).cancel(inv._id),
        api(admin).save(receipt(inv._id)),
      ]);
      const cancelled = cancel.status === 200;
      const linked = link.status === 201;
      expect(cancelled !== linked, `round ${i}: ${cancel.status} / ${link.status}`).toBe(true);
    }
  });
});

describe('delete (drafts only)', () => {
  it('deletes a draft and audits it', async () => {
    const draft = (await api(admin).save(workedExample(ids, { saveAs: 'draft' }))).body.voucher;
    const res = await api(admin).remove(draft._id);
    expect(res.status).toBe(204);
    expect(await Voucher.findById(draft._id)).toBeNull();
    const audit = await AuditLog.findOne({ action: 'delete' }).lean();
    expect(audit.before.status).toBe('Draft');
    expect(audit.after).toBeNull();
  });

  it('a posted voucher cannot be deleted (cancel it instead)', async () => {
    const saved = (await api(admin).save(workedExample(ids))).body.voucher;
    const res = await api(admin).remove(saved._id);
    expect(res.status).toBe(409);
    expect(await Voucher.findById(saved._id)).not.toBeNull();
  });

  it("needs voucher.delete, and another branch's draft is a 404", async () => {
    const draft = (await api(admin).save(workedExample(ids, { saveAs: 'draft' }))).body.voucher;
    const viewer = await tokenFor(app, 'viewer@demo.test');
    expect((await api(viewer).remove(draft._id)).status).toBe(403);
    const auh = await tokenFor(app, 'admin@demo.test', ids.auh);
    expect((await api(auh).remove(draft._id)).status).toBe(404);
  });
});

describe('REQUIRED TEST 7 (API side): no route can change an audit row', () => {
  it('there are no write routes for the audit log', async () => {
    await api(admin).save(workedExample(ids));
    const row = await AuditLog.findOne().lean();
    for (const method of ['put', 'patch', 'delete', 'post']) {
      const res = await request(app)
        [method](`/api/v1/audit/${row._id}`)
        .set(bearer(admin))
        .send({});
      expect(res.status, method).toBe(404);
    }
    expect(await AuditLog.findById(row._id).lean()).toEqual(row);
  });
});
