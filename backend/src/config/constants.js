// Fixed vocabularies used by models, validation and permission checks.

export const VOUCHER_TYPES = ['SI', 'PI', 'RV', 'PV', 'JV', 'CN', 'DN'];
export const VOUCHER_STATUSES = ['Draft', 'Posted', 'Cancelled'];
export const PAYMENT_STATUSES = ['Unpaid', 'PartlyPaid', 'Paid'];

export const ACCOUNT_GROUPS = ['Asset', 'Liability', 'Equity', 'Income', 'Expense'];

// Posting code finds accounts by these keys, never by name (names can be renamed by users).
export const SYSTEM_KEYS = [
  'CASH',
  'BANK',
  'CUSTOMERS',
  'SUPPLIERS',
  'SALES',
  'SALES_RETURNS',
  'PURCHASES',
  'PURCHASE_RETURNS',
  'VAT_INPUT',
  'VAT_OUTPUT',
  'DISCOUNT_ALLOWED',
  'ROUND_OFF',
  'CAPITAL',
];

export const PARTY_TYPES = ['customer', 'supplier'];

// module.action. Stored on Role documents; Admin edits them from the tick grid.
export const PERMISSIONS = [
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

export const ROLE_NAMES = ['Admin', 'Accountant', 'Clerk', 'Viewer'];

export const AUDIT_ACTIONS = [
  'create',
  'edit',
  'post',
  'cancel',
  'delete',
  'login',
  'login_failed',
];
