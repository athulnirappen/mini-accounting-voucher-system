import { inflateRawSync } from 'node:zlib';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const save = (token, body) => request(app).post('/api/v1/vouchers').set(bearer(token)).send(body);
const report = (token, name, query = {}) =>
  request(app).get(`/api/v1/reports/${name}`).query(query).set(bearer(token));
const cancel = (token, id) =>
  request(app)
    .post(`/api/v1/vouchers/${id}/cancel`)
    .set(bearer(token))
    .send({ reason: 'Entered twice' });

// Worked example SI = Dr Customers 156683 / Cr Sales 149222 / Cr VAT Output 7461
const SI_TOTAL = 156683;
const SI_NET = 149222;
const SI_VAT = 7461;

const receipt = (extra = {}) => ({
  type: 'RV',
  date: '2026-06-12',
  partyId: ids.customer,
  cashBankAccountId: ids.accounts.CASH,
  amount: 100000,
  ...extra,
});

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});

// Customer C001: SI 06-01, SI 06-10, RV 06-12 (1,000.00), SI 06-20 cancelled
async function customerActivity() {
  expect((await save(admin, workedExample(ids, { date: '2026-06-01' }))).status).toBe(201);
  expect((await save(admin, workedExample(ids, { date: '2026-06-10' }))).status).toBe(201);
  expect((await save(admin, receipt())).status).toBe(201);
  const toCancel = (await save(admin, workedExample(ids, { date: '2026-06-20' }))).body.voucher;
  expect((await cancel(admin, toCancel._id)).status).toBe(200);
  // Another customer, must not appear on C001's statement
  await save(admin, workedExample(ids, { date: '2026-06-11', partyId: ids.customer2 }));
}

describe('Statement (required test 8: opening + rows = closing)', () => {
  it('party statement: opening, rows with a running balance, closing', async () => {
    await customerActivity();
    const res = await report(admin, 'statement', {
      partyId: ids.customer,
      from: '2026-06-05',
      to: '2026-06-30',
    });
    expect(res.status).toBe(200);
    const s = res.body;
    expect(s.party).toMatchObject({ code: 'C001', name: 'Blue Falcon Trading' });
    expect(s.opening).toBe(SI_TOTAL); // only the 06-01 invoice is before the range
    expect(s.rows.map((r) => [r.date.slice(0, 10), r.debit, r.credit, r.isReversal])).toEqual([
      ['2026-06-10', SI_TOTAL, 0, false],
      ['2026-06-12', 0, 100000, false],
      ['2026-06-20', SI_TOTAL, 0, false],
      ['2026-06-20', 0, SI_TOTAL, true],
    ]);
    expect(s.rows[0].voucherNumber).toBe('DXB-SI-2026-00002');
    expect(s.totals).toEqual({ debit: 2 * SI_TOTAL, credit: SI_TOTAL + 100000 });

    // opening + debits - credits = closing, and the last running balance is the closing
    expect(s.closing).toBe(s.opening + s.totals.debit - s.totals.credit);
    expect(s.closing).toBe(2 * SI_TOTAL - 100000);
    let running = s.opening;
    for (const r of s.rows) {
      running += r.debit - r.credit;
      expect(r.balance).toBe(running);
    }
    expect(running).toBe(s.closing);
  });

  it('the closing of one period is the opening of the next', async () => {
    await customerActivity();
    const q = { partyId: ids.customer };
    for (const split of ['2026-06-01', '2026-06-10', '2026-06-11', '2026-06-13', '2026-06-21']) {
      const day = new Date(`${split}T00:00:00Z`);
      const before = new Date(day.getTime() - 86400000).toISOString().slice(0, 10);
      const first = await report(admin, 'statement', { ...q, from: '2026-01-01', to: before });
      const second = await report(admin, 'statement', { ...q, from: split, to: '2026-12-31' });
      expect(second.body.opening).toBe(first.body.closing);
      expect(second.body.closing).toBe(2 * SI_TOTAL - 100000);
    }
  });

  it('account statement (Cash), and paging keeps the running balance and full totals', async () => {
    for (const date of ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05']) {
      await save(admin, receipt({ date, amount: 10000 }));
    }
    const all = (
      await report(admin, 'statement', {
        accountId: ids.accounts.CASH,
        from: '2026-06-01',
        to: '2026-06-30',
      })
    ).body;
    expect(all.account).toMatchObject({ code: '1010', name: 'Cash' });
    expect(all.rows.map((r) => r.balance)).toEqual([10000, 20000, 30000, 40000, 50000]);

    const page2 = (
      await report(admin, 'statement', {
        accountId: ids.accounts.CASH,
        from: '2026-06-01',
        to: '2026-06-30',
        page: 2,
        limit: 2,
      })
    ).body;
    expect(page2).toMatchObject({ page: 2, limit: 2, total: 5 });
    expect(page2.pageOpening).toBe(20000); // balance after the rows of page 1
    expect(page2.rows.map((r) => r.balance)).toEqual([30000, 40000]);
    // Totals and closing cover every row, not only the page
    expect(page2.totals).toEqual({ debit: 50000, credit: 0 });
    expect(page2.closing).toBe(50000);
  });

  it('needs exactly one of accountId or partyId, and a valid range', async () => {
    const range = { from: '2026-06-01', to: '2026-06-30' };
    expect((await report(admin, 'statement', range)).status).toBe(400);
    expect(
      (
        await report(admin, 'statement', {
          ...range,
          accountId: ids.accounts.CASH,
          partyId: ids.customer,
        })
      ).status,
    ).toBe(400);
    const backwards = await report(admin, 'statement', {
      accountId: ids.accounts.CASH,
      from: '2026-06-30',
      to: '2026-06-01',
    });
    expect(backwards.status).toBe(400);
    expect(backwards.body.error.fields).toHaveProperty(['query.to']); // query fields are prefixed
    const unknown = await report(admin, 'statement', {
      ...range,
      accountId: '0123456789abcdef01234567',
    });
    expect(unknown.status).toBe(404);
  });
});

describe('Trial Balance (required test 2: it always balances)', () => {
  it('total debit = total credit, with each account on its balance side', async () => {
    await customerActivity();
    await save(
      admin,
      workedExample(ids, { type: 'PI', partyId: ids.supplier, date: '2026-06-03' }),
    );
    await save(admin, {
      type: 'JV',
      date: '2026-06-04',
      lines: [
        { accountId: ids.accounts.BANK, debit: 500000 },
        { accountId: ids.accounts.CAPITAL, credit: 500000 },
      ],
    });

    const res = await report(admin, 'trial-balance', { asOf: '2026-06-30' });
    expect(res.status).toBe(200);
    const tb = res.body;
    expect(tb.totals.debit).toBe(tb.totals.credit);
    expect(tb.totals.balanceDebit).toBe(tb.totals.balanceCredit);
    expect(tb.balanced).toBe(true);

    const row = (code) => tb.rows.find((r) => r.code === code);
    // Customers: 3 invoices for C001 (one cancelled) + 1 for C002, less the receipt
    expect(row('1100')).toMatchObject({ balanceDebit: 3 * SI_TOTAL - 100000, balanceCredit: 0 });
    expect(row('2100')).toMatchObject({ balanceDebit: 0, balanceCredit: SI_TOTAL });
    expect(row('3000')).toMatchObject({ balanceCredit: 500000 });
    expect(row('4000')).toMatchObject({ balanceCredit: 3 * SI_NET });
    expect(tb.rows.map((r) => r.code)).toEqual([...tb.rows.map((r) => r.code)].sort());
  });

  it('asOf leaves out later rows', async () => {
    await customerActivity();
    const tb = (await report(admin, 'trial-balance', { asOf: '2026-06-05' })).body;
    expect(tb.rows.find((r) => r.code === '1100').balanceDebit).toBe(SI_TOTAL);
    expect(tb.balanced).toBe(true);
  });
});

describe('Day Book', () => {
  it('lists every ledger row of the day with voucher, account and party, and balances', async () => {
    await customerActivity();
    const res = await report(admin, 'day-book', { from: '2026-06-10' });
    expect(res.status).toBe(200);
    const db = res.body;
    expect(db.rows).toHaveLength(3); // the 06-10 invoice only
    expect(db.rows[0]).toMatchObject({
      voucherNumber: 'DXB-SI-2026-00002',
      voucherType: 'SI',
      accountName: 'Customers',
      partyName: 'Blue Falcon Trading',
      debit: SI_TOTAL,
    });
    expect(db.totals).toEqual({ debit: SI_TOTAL, credit: SI_TOTAL, vouchers: 1 });
  });

  it('a range pages on the server; totals cover every row', async () => {
    await customerActivity();
    const res = await report(admin, 'day-book', {
      from: '2026-06-01',
      to: '2026-06-30',
      page: 1,
      limit: 4,
    });
    expect(res.body.rows).toHaveLength(4);
    expect(res.body.total).toBe(4 * 3 + 2 + 3); // 4 invoices, 1 receipt, 3 reversal rows
    expect(res.body.totals.debit).toBe(res.body.totals.credit);
    expect(res.body.totals.vouchers).toBe(5);
  });
});

describe('Profit & Loss and Balance Sheet', () => {
  beforeEach(async () => {
    await save(admin, workedExample(ids, { date: '2026-06-15' }));
    await save(admin, {
      type: 'PI',
      date: '2026-06-16',
      partyId: ids.supplier,
      lines: [{ itemId: ids.itemB, qty: 1, rate: 9999 }],
    });
    await save(admin, workedExample(ids, { date: '2026-07-15' })); // outside June
  });

  it('P&L for a range: income less expenses, VAT is not income', async () => {
    const res = await report(admin, 'profit-loss', { from: '2026-06-01', to: '2026-06-30' });
    expect(res.status).toBe(200);
    const pl = res.body;
    expect(pl.income.rows).toEqual([expect.objectContaining({ code: '4000', amount: SI_NET })]);
    expect(pl.income.total).toBe(SI_NET);
    expect(pl.expenses.rows).toEqual([expect.objectContaining({ code: '5000', amount: 9999 })]);
    expect(pl.expenses.total).toBe(9999);
    expect(pl.netProfit).toBe(SI_NET - 9999);
  });

  it('Balance Sheet: assets = liabilities + equity, with profit to date in equity', async () => {
    const res = await report(admin, 'balance-sheet', { asOf: '2026-06-30' });
    expect(res.status).toBe(200);
    const bs = res.body;
    const vatOnPurchase = 500; // 5% of 99.99 = 4.9995 -> 5.00
    expect(bs.assets.rows.map((r) => [r.code, r.amount])).toEqual([
      ['1100', SI_TOTAL],
      ['1300', vatOnPurchase],
    ]);
    expect(bs.liabilities.rows.map((r) => [r.code, r.amount])).toEqual([
      ['2100', 9999 + vatOnPurchase],
      ['2200', SI_VAT],
    ]);
    expect(bs.equity.profitToDate).toBe(SI_NET - 9999);
    expect(bs.assets.total).toBe(bs.liabilities.total + bs.equity.total);
    expect(bs.balanced).toBe(true);
  });
});

describe('Branch scope and the all-branches view', () => {
  async function bothBranches() {
    await save(admin, workedExample(ids, { date: '2026-06-01' }));
    const auh = await tokenFor(app, 'admin@demo.test', ids.auh);
    await save(auh, workedExample(ids, { date: '2026-06-02' }));
    await save(auh, workedExample(ids, { date: '2026-06-03' }));
  }

  it('a report shows only the current branch', async () => {
    await bothBranches();
    const tb = (await report(admin, 'trial-balance', { asOf: '2026-06-30' })).body;
    expect(tb.rows.find((r) => r.code === '1100').balanceDebit).toBe(SI_TOTAL);
    const st = (
      await report(admin, 'statement', {
        partyId: ids.customer,
        from: '2026-06-01',
        to: '2026-06-30',
      })
    ).body;
    expect(st.rows).toHaveLength(1);
  });

  it('branch=all gives each branch plus a combined total', async () => {
    await bothBranches();
    const res = await report(admin, 'trial-balance', { asOf: '2026-06-30', branch: 'all' });
    expect(res.status).toBe(200);
    const { branches, combined } = res.body;
    expect(branches.map((b) => b.branch.code)).toEqual(['AUH', 'DXB']);
    const customers = (tb) => tb.rows.find((r) => r.code === '1100').balanceDebit;
    expect(branches.map((b) => customers(b.report))).toEqual([2 * SI_TOTAL, SI_TOTAL]);
    expect(customers(combined)).toBe(3 * SI_TOTAL);
    expect(combined.balanced).toBe(true);

    const st = (
      await report(admin, 'statement', {
        partyId: ids.customer,
        from: '2026-06-01',
        to: '2026-06-30',
        branch: 'all',
      })
    ).body;
    expect(st.rows.map((r) => r.branchCode)).toEqual(['DXB', 'AUH', 'AUH']);
    expect(st.closing).toBe(3 * SI_TOTAL);
  });

  it('branch=all needs report.allBranches; reports need report.view', async () => {
    const accountant = await tokenFor(app, 'accountant@demo.test');
    const viewer = await tokenFor(app, 'viewer@demo.test');
    const clerk = await tokenFor(app, 'clerk@demo.test');
    const q = { asOf: '2026-06-30' };
    expect((await report(accountant, 'trial-balance', q)).status).toBe(200);
    expect((await report(viewer, 'trial-balance', q)).status).toBe(200);
    expect((await report(accountant, 'trial-balance', { ...q, branch: 'all' })).status).toBe(403);
    expect((await report(viewer, 'balance-sheet', { ...q, branch: 'all' })).status).toBe(403);
    expect((await report(clerk, 'trial-balance', q)).status).toBe(403);
    expect((await request(app).get('/api/v1/reports/trial-balance')).status).toBe(401);
  });
});

// Reads the first file with this name out of a zip (enough for the single-sheet export)
function unzipEntry(buf, wanted) {
  let at = 0;
  while (buf.readUInt32LE(at) === 0x04034b50) {
    const method = buf.readUInt16LE(at + 8);
    const size = buf.readUInt32LE(at + 18);
    const nameLen = buf.readUInt16LE(at + 26);
    const extraLen = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 30, at + 30 + nameLen);
    const start = at + 30 + nameLen + extraLen;
    const data = buf.subarray(start, start + size);
    if (name === wanted) return (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    at = start + size;
  }
  return null;
}

const binary = (res, cb) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

describe('Export (CSV and Excel)', () => {
  it('CSV: every row, money with 2 decimals, opens in Excel (BOM)', async () => {
    await customerActivity();
    const res = await report(admin, 'statement', {
      partyId: ids.customer,
      from: '2026-06-05',
      to: '2026-06-30',
      limit: 1, // export ignores paging
      format: 'csv',
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="statement-.*\.csv"/);
    expect(res.text.charCodeAt(0)).toBe(0xfeff);
    const lines = res.text.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe('Date,Voucher,Type,Narration,Debit,Credit,Balance');
    expect(lines).toContain('2026-06-10,DXB-SI-2026-00002,SI,,1566.83,0.00,3133.66');
    expect(lines.at(-1)).toBe(',Closing balance,,,,,2133.66');
  });

  it('CSV cells that look like formulas are neutralised', async () => {
    const party = await request(app)
      .post('/api/v1/parties')
      .set(bearer(admin))
      .send({ type: 'customer', code: 'C900', name: '=HYPERLINK("http://x","y")' });
    expect(party.status).toBe(201);
    await save(admin, workedExample(ids, { date: '2026-06-10', partyId: party.body._id }));
    const res = await report(admin, 'day-book', { from: '2026-06-10', format: 'csv' });
    expect(res.text).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(res.text).not.toMatch(/(^|,)=HYPERLINK/m);
  });

  it('XLSX: a real workbook with numbers in the cells', async () => {
    await save(admin, workedExample(ids, { date: '2026-06-15' }));
    const res = await report(admin, 'trial-balance', { asOf: '2026-06-30', format: 'xlsx' })
      .buffer(true)
      .parse(binary);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(
      /^application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/,
    );
    expect(res.body.subarray(0, 2).toString()).toBe('PK');
    expect(unzipEntry(res.body, '[Content_Types].xml')).toContain('spreadsheetml');
    const sheet = unzipEntry(res.body, 'xl/worksheets/sheet1.xml');
    expect(sheet).toContain('<v>1566.83</v>');
    expect(sheet).toContain('Customers');
  });

  it('rejects an unknown format', async () => {
    expect((await report(admin, 'trial-balance', { format: 'pdf' })).status).toBe(400);
  });
});
