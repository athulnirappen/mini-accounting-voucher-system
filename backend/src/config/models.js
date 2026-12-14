import { Company } from '../modules/company/company.model.js';
import { Branch } from '../modules/company/branch.model.js';
import { FinancialYear } from '../modules/company/financialYear.model.js';
import { Account } from '../modules/accounts/account.model.js';
import { Party } from '../modules/parties/party.model.js';
import { Tax } from '../modules/taxes/tax.model.js';
import { Item } from '../modules/items/item.model.js';
import { Role } from '../modules/roles/role.model.js';
import { User } from '../modules/users/user.model.js';
import { RefreshToken } from '../modules/auth/refreshToken.model.js';
import { Counter } from '../modules/vouchers/counter.model.js';
import { Voucher } from '../modules/vouchers/voucher.model.js';
import { LedgerEntry } from '../modules/ledger/ledgerEntry.model.js';
import { AuditLog } from '../modules/audit/auditLog.model.js';

export const models = [
  Company,
  Branch,
  FinancialYear,
  Account,
  Party,
  Tax,
  Item,
  Role,
  User,
  RefreshToken,
  Counter,
  Voucher,
  LedgerEntry,
  AuditLog,
];

// Creates every collection and builds every index up front:
// - collections must exist before transactions run in parallel (creating one inside
//   concurrent transactions causes conflicts)
// - unique indexes must exist before the first save, or duplicates could slip in
export async function initModels() {
  for (const model of models) {
    await model.createCollection();
    await model.syncIndexes();
  }
}
