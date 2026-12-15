// The wording of success toasts, in one place.
import { formatMinor } from './money.js';
import { typeLabel } from './voucherForm.js';

export function voucherSavedText(voucher) {
  const label = typeLabel(voucher.type);
  if (voucher.status === 'Draft') return `${label} saved as a draft (it gets a number when posted)`;
  const total = voucher.totals?.total;
  const amount = total === undefined || total === null ? '' : ` · total ${formatMinor(total)}`;
  return `${label} ${voucher.number} posted${amount}`;
}

const MASTER_NOUNS = {
  parties: 'Party',
  items: 'Item',
  accounts: 'Account',
  taxes: 'Tax',
  branches: 'Branch',
  'financial-years': 'Financial year',
  users: 'User',
};

export function masterSavedText(path, isNew) {
  const noun = MASTER_NOUNS[path.split('/')[1]];
  if (!noun) return 'Changes saved';
  return `${noun} ${isNew ? 'created' : 'updated'}`;
}

// After a real login (not a page reload): the branch and role matter, because a user's
// role can differ per branch.
export function welcomeText(session) {
  const name = session.user?.name;
  const branch = session.branches?.find((b) => b.id === session.activeBranchId);
  if (!branch) return `Welcome, ${name}.`;
  return `Welcome, ${name}. You are in ${branch.code} · ${branch.name} as ${branch.role}.`;
}
