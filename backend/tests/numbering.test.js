import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Counter } from '../src/modules/vouchers/counter.model.js';
import { LedgerEntry } from '../src/modules/ledger/ledgerEntry.model.js';
import { Voucher } from '../src/modules/vouchers/voucher.model.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

const app = createApp();
let ids;
let admin;

const nextNumber = (token, query) =>
  request(app).get('/api/v1/vouchers/next-number').query(query).set(bearer(token));

beforeEach(async () => {
  ids = await seedAndLoad();
  admin = await tokenFor(app, 'admin@demo.test');
});

describe('REQUIRED TEST 1: 20 parallel saves', () => {
  it('give 20 unique, continuous numbers with no gaps', async () => {
    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app).post('/api/v1/vouchers').set(bearer(admin)).send(workedExample(ids)),
      ),
    );
    expect(responses.map((r) => r.status)).toEqual(Array(20).fill(201));

    const numbers = responses.map((r) => r.body.voucher.number).sort();
    const expected = Array.from(
      { length: 20 },
      (_, i) => `DXB-SI-2026-${String(i + 1).padStart(5, '0')}`,
    );
    expect(numbers).toEqual(expected);

    expect(await Voucher.countDocuments({ status: 'Posted' })).toBe(20);
    expect(await LedgerEntry.countDocuments()).toBe(60);
    const counter = await Counter.findOne({ type: 'SI', branchId: ids.dxb, seq: { $gt: 0 } });
    expect(counter.seq).toBe(20);
  });
});

describe('preview and next-number never use a number', () => {
  it('next-number peeks without reserving', async () => {
    const a = await nextNumber(admin, { type: 'SI', date: '2026-06-15' });
    const b = await nextNumber(admin, { type: 'SI', date: '2026-06-15' });
    expect(a.status).toBe(200);
    expect(a.body).toEqual({ number: 'DXB-SI-2026-00001' });
    expect(b.body.number).toBe('DXB-SI-2026-00001');

    await request(app).post('/api/v1/vouchers').set(bearer(admin)).send(workedExample(ids));
    expect((await nextNumber(admin, { type: 'SI', date: '2026-06-15' })).body.number).toBe(
      'DXB-SI-2026-00002',
    );
  });

  it('preview computes everything and writes nothing (cancelling a new form uses no number)', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/v1/vouchers/preview')
        .set(bearer(admin))
        .send(workedExample(ids));
      expect(res.status).toBe(200);
      expect(res.body.totals).toMatchObject({ net: 149222, vat: 7461, total: 156683 });
      expect(res.body.ledger).toEqual([
        expect.objectContaining({ accountCode: '1100', debit: 156683, credit: 0 }),
        expect.objectContaining({ accountCode: '4000', debit: 0, credit: 149222 }),
        expect.objectContaining({ accountCode: '2200', debit: 0, credit: 7461 }),
      ]);
      expect(res.body.number).toBeUndefined();
    }
    expect(await Voucher.countDocuments()).toBe(0);
    expect(await Counter.countDocuments({ seq: { $gt: 0 } })).toBe(0);
    const saved = await request(app)
      .post('/api/v1/vouchers')
      .set(bearer(admin))
      .send(workedExample(ids));
    expect(saved.body.voucher.number).toBe('DXB-SI-2026-00001');
  });

  it('next-number validates its query', async () => {
    const res = await nextNumber(admin, { type: 'XX', date: 'tomorrow' });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['query.date', 'query.type']);
  });
});
