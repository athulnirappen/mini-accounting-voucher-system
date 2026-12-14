import mongoose from 'mongoose';
import { objectIdRef } from '../../utils/schemaTypes.js';

const branchSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    // Used in voucher numbers: DXB-SI-2026-00001
    code: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z0-9]{2,6}$/ },
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

branchSchema.index({ companyId: 1, code: 1 }, { unique: true });

export const Branch = mongoose.model('Branch', branchSchema);
