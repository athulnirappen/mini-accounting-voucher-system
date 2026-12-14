import bcrypt from 'bcryptjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initModels } from '../src/config/models.js';
import { seedDatabase } from '../src/seed/seedDatabase.js';
import { SEED_USERS } from '../src/seed/data.js';
import { Company } from '../src/modules/company/company.model.js';
import { Branch } from '../src/modules/company/branch.model.js';
import { FinancialYear } from '../src/modules/company/financialYear.model.js';
import { Account } from '../src/modules/accounts/account.model.js';
import { Tax } from '../src/modules/taxes/tax.model.js';
import { Item } from '../src/modules/items/item.model.js';
import { Party } from '../src/modules/parties/party.model.js';
import { Role } from '../src/modules/roles/role.model.js';
import { User } from '../src/modules/users/user.model.js';
import { Counter } from '../src/modules/vouchers/counter.model.js';

// The brief's list, copied here on purpose: the test is the spec, not the seed data.
const SPEC_ACCOUNTS = {
  Cash: 'Asset',
  Bank: 'Asset',
  Customers: 'Asset',
  'VAT Input': 'Asset',
  Suppliers: 'Liability',
  'VAT Output': 'Liability',
  Capital: 'Equity',
  Sales: 'Income',
  'Sales Returns': 'Income',
  Purchases: 'Expense',
  'Purchase Returns': 'Expense',
  'Discount Allowed': 'Expense',
  'Round Off': 'Expense',
};
const ALL_PERMISSIONS = [
  'voucher.view',
  'voucher.create',
  'voucher.post',
  'voucher.edit',
  'voucher.cancel',
  'voucher.delete',
  'voucher.approve',
  'report.view',
  'report.allBranches',
  'master.view',
  'master.manage',
  'user.manage',
  'audit.view',
];
const VOUCHER_TYPES = ['SI', 'PI', 'RV', 'PV', 'JV', 'CN', 'DN'];

beforeAll(async () => {
  await initModels();
});

describe('seedDatabase()', () => {
  it('creates one company with DXB and AUH branches and FY 2026 + 2027', async () => {
    await seedDatabase();
    expect(await Company.countDocuments()).toBe(1);
    const branches = await Branch.find().lean();
    expect(branches.map((b) => b.code).sort()).toEqual(['AUH', 'DXB']);
    const fys = await FinancialYear.find().sort({ startDate: 1 }).lean();
    expect(fys.map((f) => f.name)).toEqual(['2026', '2027']);
    expect(fys[0].startDate.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(fys[0].endDate.toISOString()).toBe('2026-12-31T23:59:59.999Z');
  });

  it('creates exactly the 13 accounts from the brief, in the right groups, each with a systemKey', async () => {
    await seedDatabase();
    const accounts = await Account.find().lean();
    expect(Object.fromEntries(accounts.map((a) => [a.name, a.group]))).toEqual(SPEC_ACCOUNTS);
    expect(accounts.every((a) => a.isSystem && a.systemKey)).toBe(true);
    expect(new Set(accounts.map((a) => a.systemKey)).size).toBe(13);
    const byKey = Object.fromEntries(accounts.map((a) => [a.systemKey, a]));
    expect(byKey.CUSTOMERS.partyType).toBe('customer');
    expect(byKey.SUPPLIERS.partyType).toBe('supplier');
    expect(byKey.CASH.isCashBank && byKey.BANK.isCashBank).toBe(true);
  });

  it('creates the tax master (5% and 0%) and the worked-example items', async () => {
    await seedDatabase();
    expect((await Tax.find().lean()).map((t) => t.rate).sort()).toEqual([0, 5]);
    const items = Object.fromEntries((await Item.find().lean()).map((i) => [i.name, i]));
    expect(items['Item A']).toMatchObject({ price: 12550, vatPct: 5 });
    expect(items['Item B']).toMatchObject({ price: 9999, vatPct: 5 });
  });

  it('creates customers and suppliers with credit limits', async () => {
    await seedDatabase();
    const parties = await Party.find().lean();
    expect(parties.filter((p) => p.type === 'customer').length).toBeGreaterThanOrEqual(2);
    expect(parties.filter((p) => p.type === 'supplier').length).toBeGreaterThanOrEqual(2);
    expect(parties.every((p) => Number.isSafeInteger(p.creditLimit))).toBe(true);
  });

  it('creates the 4 roles; only Admin has user.manage and report.allBranches', async () => {
    await seedDatabase();
    const roles = Object.fromEntries(
      (await Role.find().lean()).map((r) => [r.name, r.permissions]),
    );
    expect(Object.keys(roles).sort()).toEqual(['Accountant', 'Admin', 'Clerk', 'Viewer']);
    expect([...roles.Admin].sort()).toEqual([...ALL_PERMISSIONS].sort());
    for (const name of ['Accountant', 'Clerk', 'Viewer']) {
      expect(roles[name]).not.toContain('user.manage');
      expect(roles[name]).not.toContain('report.allBranches');
    }
    expect(roles.Viewer).not.toContain('voucher.create');
    expect(roles.Clerk).not.toContain('voucher.cancel');
    expect(roles.Accountant).toContain('voucher.cancel');
  });

  it('creates one login per role with bcrypt hashes, and the accountant has a different role per branch', async () => {
    await seedDatabase();
    for (const u of SEED_USERS) {
      const user = await User.findOne({ email: u.email }).select('+passwordHash').lean();
      expect(user, u.email).toBeTruthy();
      expect(user.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(await bcrypt.compare(u.password, user.passwordHash)).toBe(true);
    }
    const roleNames = Object.fromEntries((await Role.find().lean()).map((r) => [r._id, r.name]));
    const branchCodes = Object.fromEntries(
      (await Branch.find().lean()).map((b) => [b._id, b.code]),
    );
    const accountant = await User.findOne({ email: 'accountant@demo.test' }).lean();
    const roleIn = Object.fromEntries(
      accountant.branchRoles.map((br) => [branchCodes[br.branchId], roleNames[br.roleId]]),
    );
    expect(roleIn).toEqual({ DXB: 'Accountant', AUH: 'Viewer' });
  });

  it('pre-creates one counter per branch x FY x voucher type, all at seq 0', async () => {
    await seedDatabase();
    const counters = await Counter.find().lean();
    expect(counters).toHaveLength(2 * 2 * VOUCHER_TYPES.length);
    expect(counters.every((c) => c.seq === 0)).toBe(true);
    expect(new Set(counters.map((c) => c.type))).toEqual(new Set(VOUCHER_TYPES));
  });

  it('refuses to run twice unless reset is asked for', async () => {
    await seedDatabase();
    await expect(seedDatabase()).rejects.toMatchObject({ code: 'ALREADY_SEEDED' });
    await seedDatabase({ reset: true });
    expect(await Company.countDocuments()).toBe(1);
    expect(await Account.countDocuments()).toBe(13);
    expect(await Counter.countDocuments()).toBe(28);
  });
});
