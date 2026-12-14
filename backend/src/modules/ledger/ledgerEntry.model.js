import mongoose from 'mongoose';
import { VOUCHER_TYPES } from '../../config/constants.js';
import { nonNegativeMoney, objectIdRef } from '../../utils/schemaTypes.js';

// One debit or credit row posted by a voucher. Reports aggregate these rows only.
const ledgerEntrySchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    branchId: objectIdRef('Branch', { required: true }),
    fyId: objectIdRef('FinancialYear', { required: true }),
    voucherId: objectIdRef('Voucher', { required: true }),
    voucherType: { type: String, required: true, enum: VOUCHER_TYPES },
    voucherNumber: { type: String, required: true },
    voucherVersion: { type: Number, default: 1 },
    date: { type: Date, required: true },
    accountId: objectIdRef('Account', { required: true }),
    partyId: objectIdRef('Party'), // set on Customers / Suppliers rows
    debit: nonNegativeMoney(),
    credit: nonNegativeMoney(),
    narration: { type: String, trim: true },
    // Rows added by Cancel: the original rows with debit and credit swapped
    isReversal: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Exactly one side of a row carries the amount.
ledgerEntrySchema.pre('validate', function () {
  if (this.debit > 0 === this.credit > 0) {
    this.invalidate('debit', 'A ledger row needs exactly one of debit or credit above zero');
  }
});

// Statements, Trial Balance, P&L and Balance Sheet: by account over a date range
ledgerEntrySchema.index({ companyId: 1, branchId: 1, accountId: 1, date: 1 });
// Party statements and ageing
ledgerEntrySchema.index(
  { companyId: 1, branchId: 1, partyId: 1, date: 1 },
  { partialFilterExpression: { partyId: { $type: 'objectId' } } },
);
// Edit replaces and cancel reverses the rows of one voucher
ledgerEntrySchema.index({ voucherId: 1 });
// Day Book
ledgerEntrySchema.index({ companyId: 1, branchId: 1, date: 1 });

export const LedgerEntry = mongoose.model('LedgerEntry', ledgerEntrySchema);
