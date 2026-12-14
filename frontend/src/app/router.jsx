import { createBrowserRouter } from 'react-router';
import { LoginPage } from '../features/auth/LoginPage.jsx';
import { RolesPage } from '../features/admin/RolesPage.jsx';
import { UsersPage } from '../features/admin/UsersPage.jsx';
import { HomePage } from '../features/home/HomePage.jsx';
import { CompanyPage } from '../features/masters/CompanyPage.jsx';
import {
  AccountsPage,
  ItemsPage,
  PartiesPage,
  TaxesPage,
} from '../features/masters/MasterPages.jsx';
import { VoucherEditPage } from '../features/vouchers/VoucherEditPage.jsx';
import { VoucherFormPage } from '../features/vouchers/VoucherFormPage.jsx';
import { VoucherListPage } from '../features/vouchers/VoucherListPage.jsx';
import { VoucherViewPage } from '../features/vouchers/VoucherViewPage.jsx';
import { AppLayout } from '../layout/AppLayout.jsx';
import { RequireAuth, RequirePermission } from './guards.jsx';
import { NotFound, Placeholder } from './pages.jsx';

const page = (path, perm, title) => ({
  element: <RequirePermission perm={perm} />,
  children: [{ path, element: <Placeholder title={title} /> }],
});

// A built screen behind a permission key
const screen = (path, perm, element) => ({
  element: <RequirePermission perm={perm} />,
  children: [{ path, element }],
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
          {
            element: <RequirePermission perm="voucher.create" />,
            children: [{ path: 'vouchers/new', element: <VoucherFormPage /> }],
          },
          {
            element: <RequirePermission perm="voucher.view" />,
            children: [
              { path: 'vouchers', element: <VoucherListPage /> },
              { path: 'vouchers/:id', element: <VoucherViewPage /> },
            ],
          },
          {
            element: <RequirePermission perm="voucher.edit" />,
            children: [{ path: 'vouchers/:id/edit', element: <VoucherEditPage /> }],
          },
          page('reports/statement', 'report.view', 'Statement'),
          page('reports/trial-balance', 'report.view', 'Trial Balance'),
          page('reports/day-book', 'report.view', 'Day Book'),
          page('reports/profit-loss', 'report.view', 'Profit & Loss'),
          page('reports/balance-sheet', 'report.view', 'Balance Sheet'),
          screen('masters/accounts', 'master.view', <AccountsPage />),
          screen('masters/parties', 'master.view', <PartiesPage />),
          screen('masters/items', 'master.view', <ItemsPage />),
          screen('masters/taxes', 'master.view', <TaxesPage />),
          screen('masters/company', 'master.manage', <CompanyPage />),
          screen('admin/users', 'user.manage', <UsersPage />),
          screen('admin/roles', 'user.manage', <RolesPage />),
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);
