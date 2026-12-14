import { createBrowserRouter } from 'react-router';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import { HomePage } from '../features/home/HomePage.jsx';
import { VoucherFormPage } from '../features/vouchers/VoucherFormPage.jsx';
import { AppLayout } from '../layout/AppLayout.jsx';
import { RequireAuth, RequirePermission } from './guards.jsx';
import { NotFound, Placeholder } from './pages.jsx';

const page = (path, perm, title) => ({
  element: <RequirePermission perm={perm} />,
  children: [{ path, element: <Placeholder title={title} /> }],
});

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          page('vouchers', 'voucher.view', 'Vouchers'),
          {
            element: <RequirePermission perm="voucher.create" />,
            children: [{ path: 'vouchers/new', element: <VoucherFormPage /> }],
          },
          page('vouchers/:id', 'voucher.view', 'Voucher'),
          page('reports/statement', 'report.view', 'Statement'),
          page('reports/trial-balance', 'report.view', 'Trial Balance'),
          page('reports/day-book', 'report.view', 'Day Book'),
          page('reports/profit-loss', 'report.view', 'Profit & Loss'),
          page('reports/balance-sheet', 'report.view', 'Balance Sheet'),
          page('masters/accounts', 'master.view', 'Accounts'),
          page('masters/parties', 'master.view', 'Parties'),
          page('masters/items', 'master.view', 'Items'),
          page('masters/taxes', 'master.view', 'Taxes'),
          page('masters/company', 'master.manage', 'Company & branches'),
          page('admin/users', 'user.manage', 'Users'),
          page('admin/roles', 'user.manage', 'Roles & permissions'),
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);
