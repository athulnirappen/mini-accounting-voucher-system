import mongoose from 'mongoose';
import { VOUCHER_TYPES } from '../../config/constants.js';
import { objectIdRef } from '../../utils/schemaTypes.js';

// Last number used per company + branch + voucher type + FY.
// Created ahead of time (seed, new branch, new FY) with seq 0, and only ever
// incremented inside the voucher's own transaction. See CLAUDE.md "Numbering".
const counterSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    branchId: objectIdRef('Branch', { required: true }),
    fyId: objectIdRef('FinancialYear', { required: true }),
    type: { type: String, required: true, enum: VOUCHER_TYPES },
    seq: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true },
);

counterSchema.index({ companyId: 1, branchId: 1, type: 1, fyId: 1 }, { unique: true });

export const Counter = mongoose.model('Counter', counterSchema);
