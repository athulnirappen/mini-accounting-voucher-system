import { formatMinor } from './money.js';

// Turns the server's field diff ({ field: 'lines.1.rate', from, to }) into words.

const LABELS = {
  date: 'Date',
  partyId: 'Party',
  reference: 'Reference',
  narration: 'Narration',
  cashBankAccountId: 'Cash / bank account',
  againstInvoiceId: 'Against invoice',
  status: 'Status',
  number: 'Number',
  version: 'Version',
  paymentStatus: 'Payment status',
  cancelReason: 'Cancel reason',
  cancelledAt: 'Cancelled at',
  postedAt: 'Posted at',
  itemId: 'Item',
  accountId: 'Account',
  description: 'Description',
  qty: 'Qty',
  rate: 'Rate',
  discountPct: 'Discount %',
  vatPct: 'VAT %',
  amount: 'Amount',
  discount: 'Discount',
  net: 'Net',
  vat: 'VAT',
  total: 'Total',
  gross: 'Gross',
  roundOff: 'Round off',
  debit: 'Debit',
  credit: 'Credit',
};

// Fields that hold fils
const MONEY = new Set([
  'rate',
  'amount',
  'discount',
  'net',
  'vat',
  'total',
  'gross',
  'roundOff',
  'debit',
  'credit',
]);
const DATES = new Set(['date']);

const words = (key) =>
  LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

function show(key, value) {
  if (value === undefined || value === null || value === '') return '—';
  if (MONEY.has(key) && Number.isInteger(value)) return formatMinor(value);
  if (DATES.has(key) && typeof value === 'string') return value.slice(0, 10);
  return String(value);
}

export function describeChange({ field, from, to }) {
  const parts = field.split('.');
  const key = parts.at(-1);
  let label;
  if (parts[0] === 'lines' && parts.length >= 3)
    label = `Line ${Number(parts[1]) + 1} · ${words(key)}`;
  else if (parts[0] === 'totals') label = words(key);
  else label = parts.map(words).join(' · ');
  return { label, from: show(key, from), to: show(key, to) };
}

const ACTIONS = {
  create: 'Created',
  edit: 'Edited',
  post: 'Posted',
  cancel: 'Cancelled',
  delete: 'Deleted',
};
export const actionLabel = (action) => ACTIONS[action] ?? action;
