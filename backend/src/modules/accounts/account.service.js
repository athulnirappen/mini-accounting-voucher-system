import { Account } from './account.model.js';
import { AppError } from '../../utils/AppError.js';
import { paginate } from '../../utils/paginate.js';
import { escapeRegex } from '../../utils/regex.js';

const FIELDS = 'code name group systemKey isSystem partyType isCashBank isActive';

export function listAccounts(user, q) {
  const filter = { companyId: user.companyId };
  if (q.group) filter.group = q.group;
  if (q.isCashBank !== undefined) filter.isCashBank = q.isCashBank;
  if (q.isActive !== undefined) filter.isActive = q.isActive;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { code: rx }];
  }
  return paginate(Account, filter, { ...q, sort: { code: 1 }, select: FIELDS });
}

export async function getAccount(user, id) {
  const account = await Account.findOne({ _id: id, companyId: user.companyId })
    .select(FIELDS)
    .lean();
  if (!account) throw AppError.notFound('Account not found');
  return account;
}

export async function createAccount(user, input) {
  const [account] = await Account.create([
    { ...input, companyId: user.companyId, isSystem: false, partyType: null },
  ]);
  return account.toObject();
}

// System accounts (the 13 seeded ones) are found by systemKey when posting. They can be
// renamed or renumbered, but changing their group, cash/bank flag or deactivating them
// would break posting or the reports.
export async function updateAccount(user, id, input) {
  const current = await getAccount(user, id);
  if (current.isSystem) {
    const fields = {};
    if (input.group !== undefined && input.group !== current.group)
      fields.group = 'Fixed for system accounts';
    if (input.isActive === false) fields.isActive = 'System accounts cannot be deactivated';
    if (input.isCashBank !== undefined && input.isCashBank !== current.isCashBank) {
      fields.isCashBank = 'Fixed for system accounts';
    }
    if (Object.keys(fields).length > 0) {
      throw AppError.unprocessable(`${current.name} is a system account`, fields, 'SYSTEM_ACCOUNT');
    }
  }
  return Account.findOneAndUpdate({ _id: id, companyId: user.companyId }, input, {
    returnDocument: 'after',
    runValidators: true,
    lean: true,
  }).select(FIELDS);
}
