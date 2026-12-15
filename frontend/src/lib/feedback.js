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
