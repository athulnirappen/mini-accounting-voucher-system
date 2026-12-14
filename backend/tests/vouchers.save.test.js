import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AuditLog } from '../src/modules/audit/auditLog.model.js';
import { Company } from '../src/modules/company/company.model.js';
import { LedgerEntry } from '../src/modules/ledger/ledgerEntry.model.js';
import { Role } from '../src/modules/roles/role.model.js';
import { Counter } from '../src/modules/vouchers/counter.model.js';
import { Voucher } from '../src/modules/vouchers/voucher.model.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const save = (token, body, headers = {}) =>
  request(app).post('/api/v1/vouchers').set(bearer(token)).set(headers).send(body);

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});
afterEach(() => vi.restoreAllMocks());

describe('POST /vouchers: save and post', () => {
  it('saves the worked example with a server number and exact ledger rows', async () => {
    const res = await save(admin, workedExample(ids));
    expect(res.status).toBe(201);
    const v = res.body.voucher;
    expect(v).toMatchObject({ number: 'DXB-SI-2026-00001', status: 'Posted', version: 1 });
    expect(v.totals).toMatchObject({ net: 149222, vat: 7461, total: 156683 });
    expect(v.lines[0]).toMatchObject({ description: 'Item A', vatPct: 5, total: 125186 });

    const rows = await LedgerEntry.find({ voucherId: v._id }).lean();
    const simple = rows
      .map((r) => [String(r.accountId), r.debit, r.credit, r.voucherNumber])
      .sort();
    expect(simple).toEqual(
      [
        [ids.accounts.CUSTOMERS, 156683, 0, 'DXB-SI-2026-00001'],
        [ids.accounts.SALES, 0, 149222, 'DXB-SI-2026-00001'],
        [ids.accounts.VAT_OUTPUT, 0, 7461, 'DXB-SI-2026-00001'],
      ].sort(),
    );
    expect(String(rows.find((r) => r.debit > 0).partyId)).toBe(ids.customer);
  });

  it('ignores number, status, version, totals, companyId and branchId sent by the client', async () => {
    const res = await save(
      admin,
      workedExample(ids, {
        number: 'DXB-SI-2026-99999',
        status: 'Cancelled',
        version: 7,
        totals: { total: 1 },
        companyId: '000000000000000000000000',
        branchId: ids.auh,
      }),
    );
    expect(res.status).toBe(201);
    expect(res.body.voucher).toMatchObject({
      number: 'DXB-SI-2026-00001',
      status: 'Posted',
      version: 1,
      branchId: ids.dxb,
    });
    expect(res.body.voucher.totals.total).toBe(156683);
  });

  it('writes the audit row in the same save', async () => {
    const res = await save(admin, workedExample(ids));
    const row = await AuditLog.findOne({ action: 'create' }).lean();
    expect(String(row.entityId)).toBe(res.body.voucher._id);
    expect(row).toMatchObject({ voucherNumber: 'DXB-SI-2026-00001', before: null });
    expect(row.after.totals.total).toBe(156683);
  });

  it('saves a receipt linked to an invoice', async () => {
    const inv = await save(admin, workedExample(ids));
    const res = await save(admin, {
      type: 'RV',
      date: '2026-06-20',
      partyId: ids.customer,
      cashBankAccountId: ids.accounts.CASH,
      amount: 100000,
      againstInvoiceId: inv.body.voucher._id,
    });
    expect(res.status).toBe(201);
    expect(res.body.voucher).toMatchObject({
      number: 'DXB-RV-2026-00001',
      againstInvoiceId: inv.body.voucher._id,
    });
  });

  it('numbers per branch, per type and per financial year', async () => {
    const auhToken = await tokenFor(app, 'admin@demo.test', ids.auh);
    const n = async (token, body) => (await save(token, body)).body.voucher.number;
    expect(await n(admin, workedExample(ids))).toBe('DXB-SI-2026-00001');
    expect(await n(admin, workedExample(ids))).toBe('DXB-SI-2026-00002');
    expect(await n(admin, workedExample(ids, { type: 'PI', partyId: ids.supplier }))).toBe(
      'DXB-PI-2026-00001',
    );
    expect(await n(admin, workedExample(ids, { date: '2027-01-05' }))).toBe('DXB-SI-2027-00001');
    expect(await n(auhToken, workedExample(ids))).toBe('AUH-SI-2026-00001');
  });
});

describe('validation and business rules', () => {
  it('rejects float amounts (money is integer fils)', async () => {
    const body = workedExample(ids);
    body.lines[0].rate = 125.5;
    const res = await save(admin, body);
    expect(res.status).toBe(400);
    expect(res.body.error.fields).toHaveProperty(['lines.0.rate']);
  });

  it('rejects a supplier on a sales invoice', async () => {
    const res = await save(admin, workedExample(ids, { partyId: ids.supplier }));
    expect(res.status).toBe(422);
    expect(res.body.error.fields).toHaveProperty('partyId');
  });

  it('rejects a VAT % that is not in the tax master', async () => {
    const body = workedExample(ids);
    body.lines[1].vatPct = 7;
    const res = await save(admin, body);
    expect(res.status).toBe(422);
    expect(res.body.error.fields).toHaveProperty(['lines.1.vatPct']);
  });

  it('rejects an unbalanced journal and saves nothing', async () => {
    const res = await save(admin, {
      type: 'JV',
      date: '2026-06-15',
      lines: [
        { accountId: ids.accounts.CASH, debit: 1000 },
        { accountId: ids.accounts.CAPITAL, credit: 999 },
      ],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('UNBALANCED');
    expect(await Voucher.countDocuments()).toBe(0);
    expect((await Counter.findOne({ type: 'JV' }).lean()).seq).toBe(0);
  });

  it('requires a party on control-account journal lines', async () => {
    const res = await save(admin, {
      type: 'JV',
      date: '2026-06-15',
      lines: [
        { accountId: ids.accounts.CUSTOMERS, debit: 1000 },
        { accountId: ids.accounts.SALES, credit: 1000 },
      ],
    });
    expect(res.status).toBe(422);
    expect(res.body.error.fields).toHaveProperty(['lines.0.partyId']);
  });

  it('refuses dates on or before the period lock date (409)', async () => {
    await Company.updateOne({}, { periodLockDate: new Date('2026-06-30T00:00:00Z') });
    const locked = await save(admin, workedExample(ids, { date: '2026-06-30' }));
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('PERIOD_LOCKED');
    const open = await save(admin, workedExample(ids, { date: '2026-07-01' }));
    expect(open.status).toBe(201);
  });

  it('refuses a date outside every financial year (422)', async () => {
    const res = await save(admin, workedExample(ids, { date: '2025-05-01' }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NO_FINANCIAL_YEAR');
  });
});

describe('permissions on save', () => {
  it('viewer cannot save; accountant cannot save in AUH where they are a Viewer', async () => {
    const viewer = await tokenFor(app, 'viewer@demo.test');
    expect((await save(viewer, workedExample(ids))).status).toBe(403);
    const accountantAuh = await tokenFor(app, 'accountant@demo.test', ids.auh);
    expect((await save(accountantAuh, workedExample(ids))).status).toBe(403);
  });

  it('posting needs voucher.post; a draft only needs voucher.create', async () => {
    await Role.updateOne({ name: 'Clerk' }, { $pull: { permissions: 'voucher.post' } });
    const clerk = await tokenFor(app, 'clerk@demo.test');
    expect((await save(clerk, workedExample(ids))).status).toBe(403);
    const draft = await save(clerk, workedExample(ids, { saveAs: 'draft' }));
    expect(draft.status).toBe(201);
  });
});

describe('drafts (no number until posted)', () => {
  it('a draft has no number and no ledger rows; posting it takes the next number', async () => {
    const draft = await save(admin, workedExample(ids, { saveAs: 'draft' }));
    expect(draft.status).toBe(201);
    expect(draft.body.voucher).toMatchObject({ status: 'Draft', number: null });
    expect(await LedgerEntry.countDocuments()).toBe(0);

    // A posted voucher saved after the draft still gets 00001
    const posted = await save(admin, workedExample(ids));
    expect(posted.body.voucher.number).toBe('DXB-SI-2026-00001');

    const res = await request(app)
      .post(`/api/v1/vouchers/${draft.body.voucher._id}/post`)
      .set(bearer(admin));
    expect(res.status).toBe(200);
    expect(res.body.voucher).toMatchObject({ status: 'Posted', number: 'DXB-SI-2026-00002' });
    expect(await LedgerEntry.countDocuments({ voucherId: draft.body.voucher._id })).toBe(3);
    expect(await AuditLog.countDocuments({ action: 'post' })).toBe(1);
  });

  it('posting twice is a 409 and does not use a second number', async () => {
    const draft = await save(admin, workedExample(ids, { saveAs: 'draft' }));
    const url = `/api/v1/vouchers/${draft.body.voucher._id}/post`;
    const [a, b] = await Promise.all([
      request(app).post(url).set(bearer(admin)),
      request(app).post(url).set(bearer(admin)),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await Counter.findOne({ type: 'SI', seq: { $gt: 0 } }).lean()).seq).toBe(1);
  });

  it("cannot post another branch's draft (404)", async () => {
    const draft = await save(admin, workedExample(ids, { saveAs: 'draft' }));
    const auhToken = await tokenFor(app, 'admin@demo.test', ids.auh);
    const res = await request(app)
      .post(`/api/v1/vouchers/${draft.body.voucher._id}/post`)
      .set(bearer(auhToken));
    expect(res.status).toBe(404);
  });
});

describe('idempotency (no double save)', () => {
  it('the same Idempotency-Key twice saves once and returns the same voucher', async () => {
    const key = { 'Idempotency-Key': 'form-123' };
    const first = await save(admin, workedExample(ids), key);
    const second = await save(admin, workedExample(ids), key);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.voucher._id).toBe(first.body.voucher._id);
    expect(await Voucher.countDocuments()).toBe(1);
  });

  it('the same key sent twice at once still saves once and uses one number', async () => {
    const key = { 'Idempotency-Key': 'double-click' };
    const [a, b] = await Promise.all([
      save(admin, workedExample(ids), key),
      save(admin, workedExample(ids), key),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(await Voucher.countDocuments()).toBe(1);
    expect((await save(admin, workedExample(ids))).body.voucher.number).toBe('DXB-SI-2026-00002');
  });
});

describe('a failed save leaves nothing behind', () => {
  it('if writing the ledger fails, the number, voucher and audit row are all rolled back', async () => {
    vi.spyOn(LedgerEntry, 'insertMany').mockRejectedValueOnce(new Error('disk full'));
    const failed = await save(admin, workedExample(ids));
    expect(failed.status).toBe(500);
    expect(await Voucher.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'create' })).toBe(0);
    const counter = await Counter.findOne({ type: 'SI', branchId: ids.dxb }).sort({ fyId: 1 });
    expect(counter.seq).toBe(0);
    // The next save gets 00001: the failed save used no number
    expect((await save(admin, workedExample(ids))).body.voucher.number).toBe('DXB-SI-2026-00001');
  });
});
