import { can } from './permissions.js';

// Which buttons a voucher shows. Same rules as the server (which checks them again):
//   Draft:     edit, post, delete (a draft has no number and no ledger rows)
//   Posted:    edit (same number, version + 1), cancel (reversal rows)
//   Cancelled: nothing
export function availableActions(voucher, permissions) {
  const status = voucher?.status;
  return {
    edit: status !== 'Cancelled' && Boolean(status) && can(permissions, 'voucher.edit'),
    post: status === 'Draft' && can(permissions, 'voucher.post'),
    cancel: status === 'Posted' && can(permissions, 'voucher.cancel'),
    delete: status === 'Draft' && can(permissions, 'voucher.delete'),
  };
}
