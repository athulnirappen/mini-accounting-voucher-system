import { formatMinor } from '../../lib/money.js';
import { AccountForm, ItemForm, PartyForm, TaxForm } from './MasterForms.jsx';
import { ActiveBadge, MasterListPage } from './MasterListPage.jsx';

export function AccountsPage() {
  return (
    <MasterListPage
      title="Chart of accounts"
      subtitle="Shared by every branch of the company."
      path="/accounts"
      newLabel="New account"
      Form={AccountForm}
      filters={[
        {
          key: 'group',
          label: 'Group',
          options: [
            ['', 'All groups'],
            ...['Asset', 'Liability', 'Equity', 'Income', 'Expense'].map((g) => [g, g]),
          ],
        },
      ]}
      columns={[
        { label: 'Code', render: (a) => <span className="font-mono">{a.code}</span> },
        { label: 'Name', render: (a) => a.name },
        { label: 'Group', render: (a) => a.group },
        {
          label: 'Use',
          render: (a) =>
            [
              a.isCashBank && 'Cash/bank',
              a.partyType && `Control (${a.partyType}s)`,
              a.isSystem && 'System',
            ]
              .filter(Boolean)
              .join(' · '),
        },
        { label: 'Status', render: (a) => <ActiveBadge active={a.isActive} /> },
      ]}
    />
  );
}

export function PartiesPage() {
  return (
    <MasterListPage
      title="Parties"
      subtitle="Customers and suppliers, shared by every branch."
      path="/parties"
      newLabel="New party"
      Form={PartyForm}
      filters={[
        {
          key: 'type',
          label: 'Type',
          options: [
            ['', 'Customers and suppliers'],
            ['customer', 'Customers'],
            ['supplier', 'Suppliers'],
          ],
        },
      ]}
      columns={[
        { label: 'Code', render: (p) => <span className="font-mono">{p.code}</span> },
        { label: 'Name', render: (p) => p.name },
        { label: 'Type', render: (p) => (p.type === 'customer' ? 'Customer' : 'Supplier') },
        { label: 'Phone', render: (p) => p.phone ?? '' },
        { label: 'TRN', render: (p) => p.trn ?? '' },
        {
          label: 'Credit limit',
          align: 'right',
          render: (p) => (p.creditLimit ? formatMinor(p.creditLimit) : ''),
        },
        { label: 'Status', render: (p) => <ActiveBadge active={p.isActive} /> },
      ]}
    />
  );
}

export function ItemsPage() {
  return (
    <MasterListPage
      title="Items"
      subtitle="Price and VAT are suggested on vouchers; both can be changed on a line."
      path="/items"
      newLabel="New item"
      Form={ItemForm}
      columns={[
        { label: 'Code', render: (i) => <span className="font-mono">{i.code}</span> },
        { label: 'Name', render: (i) => i.name },
        { label: 'Price', align: 'right', render: (i) => formatMinor(i.price) },
        { label: 'VAT %', align: 'right', render: (i) => i.vatPct },
        { label: 'Status', render: (i) => <ActiveBadge active={i.isActive} /> },
      ]}
    />
  );
}

export function TaxesPage() {
  return (
    <MasterListPage
      title="Taxes"
      subtitle="VAT rates. Items copy the rate of their tax."
      path="/taxes"
      newLabel="New tax"
      Form={TaxForm}
      editable={false}
      columns={[
        { label: 'Name', render: (t) => t.name },
        { label: 'Rate %', align: 'right', render: (t) => t.rate },
      ]}
    />
  );
}
