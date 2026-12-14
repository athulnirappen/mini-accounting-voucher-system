import bcrypt from 'bcryptjs';
import { initModels, models } from '../config/models.js';
import { Company } from '../modules/company/company.model.js';
import { Branch } from '../modules/company/branch.model.js';
import { FinancialYear } from '../modules/company/financialYear.model.js';
import { Account } from '../modules/accounts/account.model.js';
import { Party } from '../modules/parties/party.model.js';
import { Tax } from '../modules/taxes/tax.model.js';
import { Item } from '../modules/items/item.model.js';
import { Role } from '../modules/roles/role.model.js';
import { User } from '../modules/users/user.model.js';
import { ensureCounters } from '../services/numbering/counters.js';
import { AppError } from '../utils/AppError.js';
import { withTransaction } from '../utils/withTransaction.js';
import {
  ACCOUNTS,
  BRANCHES,
  COMPANY,
  FINANCIAL_YEARS,
  ITEMS,
  PARTIES,
  ROLE_PERMISSIONS,
  SEED_USERS,
  TAXES,
} from './data.js';

const BCRYPT_ROUNDS = 10;

// Seeds the demo company in one transaction: all of it is created, or none of it.
// With reset: true it first deletes EVERY document in every collection of this database.
export async function seedDatabase({ reset = false } = {}) {
  await initModels();

  if (await Company.exists({ code: COMPANY.code })) {
    if (!reset) {
      throw AppError.conflict(
        `Company ${COMPANY.code} already exists. Run "npm run seed:reset" to wipe and reseed.`,
        {},
        'ALREADY_SEEDED',
      );
    }
    // Driver-level delete: also clears the insert-only audit log. Reset is a dev tool only.
    for (const model of models) await model.collection.deleteMany({});
  }

  // Hash outside the transaction: the driver may retry the transaction function.
  const hashes = await Promise.all(SEED_USERS.map((u) => bcrypt.hash(u.password, BCRYPT_ROUNDS)));

  return withTransaction(async (session) => {
    const opts = { session };
    const [company] = await Company.insertMany([COMPANY], opts);
    const companyId = company._id;
    const withCompany = (rows) => rows.map((row) => ({ ...row, companyId }));

    const branches = await Branch.insertMany(withCompany(BRANCHES), opts);
    const fys = await FinancialYear.insertMany(withCompany(FINANCIAL_YEARS), opts);
    await Account.insertMany(withCompany(ACCOUNTS.map((a) => ({ ...a, isSystem: true }))), opts);
    const taxes = await Tax.insertMany(withCompany(TAXES), opts);
    const taxByName = Object.fromEntries(taxes.map((t) => [t.name, t]));
    await Item.insertMany(
      withCompany(
        ITEMS.map(({ tax, ...item }) => ({
          ...item,
          taxId: taxByName[tax]._id,
          vatPct: taxByName[tax].rate,
        })),
      ),
      opts,
    );
    await Party.insertMany(withCompany(PARTIES), opts);

    const roles = await Role.insertMany(
      withCompany(
        Object.entries(ROLE_PERMISSIONS).map(([name, permissions]) => ({ name, permissions })),
      ),
      opts,
    );
    const roleId = Object.fromEntries(roles.map((r) => [r.name, r._id]));
    const branchId = Object.fromEntries(branches.map((b) => [b.code, b._id]));

    await User.insertMany(
      SEED_USERS.map((u, i) => {
        const branchRoles = Object.entries(u.roles).map(([code, role]) => ({
          branchId: branchId[code],
          roleId: roleId[role],
        }));
        return {
          companyId,
          name: u.name,
          email: u.email,
          passwordHash: hashes[i],
          branchRoles,
          defaultBranchId: branchRoles[0].branchId,
        };
      }),
      opts,
    );

    for (const branch of branches) {
      for (const fy of fys) {
        await ensureCounters({ companyId, branchId: branch._id, fyId: fy._id }, opts);
      }
    }

    return {
      company: company.code,
      branches: branches.map((b) => b.code),
      financialYears: fys.map((f) => f.name),
      users: SEED_USERS.map((u) => u.email),
    };
  });
}
