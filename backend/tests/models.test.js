import mongoose from 'mongoose';
import { beforeAll, describe, expect, it } from 'vitest';
import { initModels } from '../src/config/models.js';
import { Voucher } from '../src/modules/vouchers/voucher.model.js';
import { Account } from '../src/modules/accounts/account.model.js';
import { LedgerEntry } from '../src/modules/ledger/ledgerEntry.model.js';

const id = () => new mongoose.Types.ObjectId();
const companyId = id();
const dxb = id();
const auh = id();

function voucher(overrides = {}) {
  return {
    companyId,
    branchId: dxb,
    fyId: id(),
    type: 'SI',
    date: new Date('2026-06-01'),
    status: 'Draft',
    createdBy: id(),
    ...overrides,
  };
}

beforeAll(async () => {
  await initModels();
});

describe('Voucher indexes', () => {
  it('allows many drafts without a number in the same branch', async () => {
    await Voucher.create([voucher(), voucher(), voucher({ number: null })], { ordered: true });
    expect(await Voucher.countDocuments()).toBe(3);
  });

  it('rejects the same number twice in one branch, but allows it in another branch', async () => {
    const n = { status: 'Posted', number: 'DXB-SI-2026-00001', seq: 1 };
    await Voucher.create(voucher(n));
    await expect(Voucher.create(voucher(n))).rejects.toMatchObject({ code: 11000 });
    await expect(Voucher.create(voucher({ ...n, branchId: auh }))).resolves.toBeTruthy();
  });

  it('allows many vouchers without an idempotency key, but not the same key twice', async () => {
    await Voucher.create([voucher(), voucher()], { ordered: true });
    await Voucher.create(voucher({ idempotencyKey: 'k-1' }));
    await expect(Voucher.create(voucher({ idempotencyKey: 'k-1' }))).rejects.toMatchObject({
      code: 11000,
    });
  });
});

describe('money fields are integer minor units', () => {
  it('rejects a fractional amount on a voucher total', async () => {
    const v = new Voucher(voucher({ totals: { net: 149222, vat: 7461.5, total: 156683 } }));
    await expect(v.validate()).rejects.toThrow(/integer/);
  });

  it('rejects a fractional amount on a voucher line', async () => {
    const v = new Voucher(voucher({ lines: [{ qty: 1, rate: 99.99 }] }));
    await expect(v.validate()).rejects.toThrow(/integer/);
  });
});

describe('Account systemKey index', () => {
  it('allows many accounts without a systemKey, but one systemKey only once per company', async () => {
    const base = { companyId, group: 'Expense' };
    await Account.create(
      [
        { ...base, code: '6001', name: 'Rent' },
        { ...base, code: '6002', name: 'Salaries' },
      ],
      { ordered: true },
    );
    await Account.create({ ...base, code: '5900', name: 'Round Off', systemKey: 'ROUND_OFF' });
    await expect(
      Account.create({ ...base, code: '5901', name: 'Round Off 2', systemKey: 'ROUND_OFF' }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});

describe('LedgerEntry', () => {
  const row = (debit, credit) =>
    new LedgerEntry({
      companyId,
      branchId: dxb,
      fyId: id(),
      voucherId: id(),
      voucherType: 'SI',
      voucherNumber: 'DXB-SI-2026-00001',
      date: new Date('2026-06-01'),
      accountId: id(),
      debit,
      credit,
    });

  it('accepts a row with exactly one side above zero', async () => {
    await expect(row(156683, 0).validate()).resolves.toBeUndefined();
    await expect(row(0, 149222).validate()).resolves.toBeUndefined();
  });

  it('rejects a row with both sides set, or both zero, or a negative amount', async () => {
    await expect(row(100, 100).validate()).rejects.toThrow();
    await expect(row(0, 0).validate()).rejects.toThrow();
    await expect(row(-100, 0).validate()).rejects.toThrow();
  });
});
