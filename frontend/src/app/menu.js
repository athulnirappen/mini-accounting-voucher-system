// The side menu. `perm` hides an item the user's role in this branch cannot open.
export const MENU = [
  { label: 'Dashboard', to: '/', icon: 'home' },
  {
    label: 'Vouchers',
    children: [
      { label: 'All vouchers', to: '/vouchers', icon: 'vouchers', perm: 'voucher.view' },
      { label: 'New voucher', to: '/vouchers/new', icon: 'plus', perm: 'voucher.create' },
    ],
  },
  {
    label: 'Reports',
    children: [
      { label: 'Statement', to: '/reports/statement', icon: 'statement', perm: 'report.view' },
      { label: 'Trial Balance', to: '/reports/trial-balance', icon: 'scale', perm: 'report.view' },
      { label: 'Day Book', to: '/reports/day-book', icon: 'book', perm: 'report.view' },
      { label: 'Profit & Loss', to: '/reports/profit-loss', icon: 'trend', perm: 'report.view' },
      {
        label: 'Balance Sheet',
        to: '/reports/balance-sheet',
        icon: 'balance',
        perm: 'report.view',
      },
    ],
  },
  {
    label: 'Masters',
    children: [
      { label: 'Accounts', to: '/masters/accounts', icon: 'accounts', perm: 'master.view' },
      { label: 'Parties', to: '/masters/parties', icon: 'parties', perm: 'master.view' },
      { label: 'Items', to: '/masters/items', icon: 'box', perm: 'master.view' },
      { label: 'Taxes', to: '/masters/taxes', icon: 'percent', perm: 'master.view' },
      {
        label: 'Company & branches',
        to: '/masters/company',
        icon: 'building',
        perm: 'master.manage',
      },
    ],
  },
  {
    label: 'Admin',
    children: [
      { label: 'Users', to: '/admin/users', icon: 'user', perm: 'user.manage' },
      { label: 'Roles & permissions', to: '/admin/roles', icon: 'shield', perm: 'user.manage' },
    ],
  },
];
