// The side menu. `perm` hides an item the user's role in this branch cannot open.
export const MENU = [
  { label: 'Dashboard', to: '/' },
  {
    label: 'Vouchers',
    children: [
      { label: 'All vouchers', to: '/vouchers', perm: 'voucher.view' },
      { label: 'New voucher', to: '/vouchers/new', perm: 'voucher.create' },
    ],
  },
  {
    label: 'Reports',
    children: [
      { label: 'Statement', to: '/reports/statement', perm: 'report.view' },
      { label: 'Trial Balance', to: '/reports/trial-balance', perm: 'report.view' },
      { label: 'Day Book', to: '/reports/day-book', perm: 'report.view' },
      { label: 'Profit & Loss', to: '/reports/profit-loss', perm: 'report.view' },
      { label: 'Balance Sheet', to: '/reports/balance-sheet', perm: 'report.view' },
    ],
  },
  {
    label: 'Masters',
    children: [
      { label: 'Accounts', to: '/masters/accounts', perm: 'master.view' },
      { label: 'Parties', to: '/masters/parties', perm: 'master.view' },
      { label: 'Items', to: '/masters/items', perm: 'master.view' },
      { label: 'Taxes', to: '/masters/taxes', perm: 'master.view' },
      { label: 'Company & branches', to: '/masters/company', perm: 'master.manage' },
    ],
  },
  {
    label: 'Admin',
    children: [
      { label: 'Users', to: '/admin/users', perm: 'user.manage' },
      { label: 'Roles & permissions', to: '/admin/roles', perm: 'user.manage' },
    ],
  },
];
