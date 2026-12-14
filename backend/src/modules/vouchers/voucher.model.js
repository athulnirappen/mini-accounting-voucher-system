import mongoose from 'mongoose';
import { PAYMENT_STATUSES, VOUCHER_STATUSES, VOUCHER_TYPES } from '../../config/constants.js';
import { money, nonNegativeMoney, objectIdRef } from '../../utils/schemaTypes.js';

// One line shape for all voucher types:
// - item vouchers (SI, PI, CN, DN) use itemId..total
// - journals (JV) use accountId, partyId, debit, credit
// All amounts are computed by the server (services/posting), never taken from the client.
const lineSchema = new mongoose.Schema(
  {
    itemId: objectIdRef('Item'),
    description: { type: String, trim: true },
    qty: { type: Number, min: 0 },
    rate: nonNegativeMoney(),
    discountPct: { type: Number, min: 0, max: 100, default: 0 },
    vatPct: { type: Number, min: 0, max: 100, default: 0 },
    amount: nonNegativeMoney(), // qty x rate
    discount: nonNegativeMoney(),
    net: nonNegativeMoney(),
    vat: nonNegativeMoney(),
    total: nonNegativeMoney(),

    accountId: objectIdRef('Account'),
    partyId: objectIdRef('Party'),
    debit: nonNegativeMoney(),
    credit: nonNegativeMoney(),
    narration: { type: String, trim: true },
  },
  { _id: false },
);

const totalsSchema = new mongoose.Schema(
  {
    gross: money(),
    discount: money(),
    net: money(),
    vat: money(),
    roundOff: money(), // can be negative
    total: money(),
  },
  { _id: false },
);

// L3: one receipt settles several invoices
const allocationSchema = new mongoose.Schema(
  {
    invoiceId: objectIdRef('Voucher', { required: true }),
    amount: nonNegativeMoney({ required: true }),
  },
  { _id: false },
);

const voucherSchema = new mongoose.Schema(
  {
    // Scope: always from the token / server, never from the request body
    companyId: objectIdRef('Company', { required: true }),
    branchId: objectIdRef('Branch', { required: true }),
    fyId: objectIdRef('FinancialYear', { required: true }),

    type: { type: String, required: true, enum: VOUCHER_TYPES },
    // Given by the server when the voucher is posted; null while Draft
    number: { type: String, default: null },
    seq: { type: Number, default: null },
    date: { type: Date, required: true },
    status: { type: String, required: true, enum: VOUCHER_STATUSES, default: 'Draft' },
    version: { type: Number, required: true, default: 1, min: 1 },

    partyId: objectIdRef('Party'),
    cashBankAccountId: objectIdRef('Account'), // RV / PV
    againstInvoiceId: objectIdRef('Voucher'), // RV: the invoice it pays (L2 link)
    // SI: touched by every transaction that links a receipt to it. Cancel also writes this
    // document, so MongoDB serializes 'link a receipt' and 'cancel the invoice'.
    linkedAt: Date,
    reference: { type: String, trim: true },
    narration: { type: String, trim: true },

    lines: { type: [lineSchema], default: [] },
    totals: { type: totalsSchema, default: () => ({}) },

    allocations: { type: [allocationSchema], default: undefined }, // L3
    paidAmount: nonNegativeMoney(), // SI: sum of receipts against it
    paymentStatus: { type: String, enum: [...PAYMENT_STATUSES, null], default: null },

    cancelReason: { type: String, trim: true },
    cancelledAt: Date,
    cancelledBy: objectIdRef('User'),
    postedAt: Date,
    postedBy: objectIdRef('User'),
    approvedBy: objectIdRef('User'), // L3 maker-checker
    createdBy: objectIdRef('User', { required: true }),
    updatedBy: objectIdRef('User'),

    // From the Idempotency-Key header: the same key twice means the same save twice
    idempotencyKey: { type: String },
  },
  { timestamps: true },
);

// Numbers are unique per branch. Partial index: drafts (number null) are not indexed,
// so any number of drafts can exist. $type 'string' (not $exists) because null exists.
voucherSchema.index(
  { companyId: 1, branchId: 1, number: 1 },
  { unique: true, partialFilterExpression: { number: { $type: 'string' } } },
);
// Console list: newest first, stable order for pagination
voucherSchema.index({ companyId: 1, branchId: 1, date: -1, _id: -1 });
// Console filters by type / status
voucherSchema.index({ companyId: 1, branchId: 1, type: 1, status: 1, date: -1 });
// Party lookups (open invoices, party history)
voucherSchema.index({ companyId: 1, branchId: 1, partyId: 1, date: -1 });
// Double-save protection. Partial for the same reason as number.
voucherSchema.index(
  { companyId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);
// "Is a posted receipt linked to this invoice?" before cancelling the invoice
voucherSchema.index(
  { companyId: 1, againstInvoiceId: 1, status: 1 },
  { partialFilterExpression: { againstInvoiceId: { $type: 'objectId' } } },
);

export const Voucher = mongoose.model('Voucher', voucherSchema);
