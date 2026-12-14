// Demo data for a fresh database. Amounts are in minor units (fils): 12550 = 125.50 AED.
import { PERMISSIONS } from '../config/constants.js';

export const COMPANY = { code: 'DEMO', name: 'Demo Trading LLC', baseCurrency: 'AED' };

export const BRANCHES = [
  { code: 'DXB', name: 'Dubai' },
  { code: 'AUH', name: 'Abu Dhabi' },
];

// Dates are stored in UTC. A voucher date is a calendar date at 00:00 UTC.
export const FINANCIAL_YEARS = [
  { name: '2026', startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-12-31T23:59:59.999Z' },
  { name: '2027', startDate: '2027-01-01T00:00:00.000Z', endDate: '2027-12-31T23:59:59.999Z' },
];

// The 13 accounts the brief requires. Sales Returns and Purchase Returns are contra
// accounts: they sit in Income / Expense but carry the opposite balance.
export const ACCOUNTS = [
  { code: '1010', name: 'Cash', group: 'Asset', systemKey: 'CASH', isCashBank: true },
  { code: '1020', name: 'Bank', group: 'Asset', systemKey: 'BANK', isCashBank: true },
  {
    code: '1100',
    name: 'Customers',
    group: 'Asset',
    systemKey: 'CUSTOMERS',
    partyType: 'customer',
  },
  { code: '1300', name: 'VAT Input', group: 'Asset', systemKey: 'VAT_INPUT' },
  {
    code: '2100',
    name: 'Suppliers',
    group: 'Liability',
    systemKey: 'SUPPLIERS',
    partyType: 'supplier',
  },
  { code: '2200', name: 'VAT Output', group: 'Liability', systemKey: 'VAT_OUTPUT' },
  { code: '3000', name: 'Capital', group: 'Equity', systemKey: 'CAPITAL' },
  { code: '4000', name: 'Sales', group: 'Income', systemKey: 'SALES' },
  { code: '4100', name: 'Sales Returns', group: 'Income', systemKey: 'SALES_RETURNS' },
  { code: '5000', name: 'Purchases', group: 'Expense', systemKey: 'PURCHASES' },
  { code: '5100', name: 'Purchase Returns', group: 'Expense', systemKey: 'PURCHASE_RETURNS' },
  { code: '5300', name: 'Discount Allowed', group: 'Expense', systemKey: 'DISCOUNT_ALLOWED' },
  { code: '5900', name: 'Round Off', group: 'Expense', systemKey: 'ROUND_OFF' },
];

export const TAXES = [
  { name: 'VAT 5%', rate: 5 },
  { name: 'VAT 0%', rate: 0 },
];

// Item A and Item B are the brief's worked example (10 x 125.50 and 3 x 99.99, both 5%).
export const ITEMS = [
  { code: 'ITEM-A', name: 'Item A', price: 12550, tax: 'VAT 5%' },
  { code: 'ITEM-B', name: 'Item B', price: 9999, tax: 'VAT 5%' },
  { code: 'SRV-EXP', name: 'Export Freight Service', price: 50000, tax: 'VAT 0%' },
];

// Fictional parties. creditLimit in fils: 5000000 = 50,000.00 AED.
export const PARTIES = [
  { code: 'C001', type: 'customer', name: 'Blue Falcon Trading', creditLimit: 5000000 },
  { code: 'C002', type: 'customer', name: 'Palm Coast Retail', creditLimit: 2000000 },
  { code: 'S001', type: 'supplier', name: 'Northwind Metals', creditLimit: 10000000 },
  { code: 'S002', type: 'supplier', name: 'Oasis Packaging', creditLimit: 1000000 },
];

// Default permission sets. Admin can change them later from the tick grid.
export const ROLE_PERMISSIONS = {
  Admin: [...PERMISSIONS],
  Accountant: [
    'voucher.view',
    'voucher.create',
    'voucher.post',
    'voucher.edit',
    'voucher.cancel',
    'voucher.delete',
    'voucher.approve',
    'report.view',
    'master.view',
    'master.manage',
    'audit.view',
  ],
  Clerk: ['voucher.view', 'voucher.create', 'voucher.post', 'voucher.delete', 'master.view'],
  Viewer: ['voucher.view', 'report.view', 'master.view'],
};

// Public demo logins (listed in the README). The accountant has a different role per branch.
export const SEED_USERS = [
  {
    name: 'Admin User',
    email: 'admin@demo.test',
    password: 'Admin@1234',
    roles: { DXB: 'Admin', AUH: 'Admin' },
  },
  {
    name: 'Accountant User',
    email: 'accountant@demo.test',
    password: 'Accountant@1234',
    roles: { DXB: 'Accountant', AUH: 'Viewer' },
  },
  {
    name: 'Clerk User',
    email: 'clerk@demo.test',
    password: 'Clerk@1234',
    roles: { DXB: 'Clerk' },
  },
  {
    name: 'Viewer User',
    email: 'viewer@demo.test',
    password: 'Viewer@1234',
    roles: { DXB: 'Viewer', AUH: 'Viewer' },
  },
];
