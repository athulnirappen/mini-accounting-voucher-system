import mongoose from 'mongoose';
import { objectIdRef } from '../../utils/schemaTypes.js';

const financialYearSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    // Used in voucher numbers: DXB-SI-2026-00001
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isClosed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// The FY of a voucher is found from its date: { companyId, startDate <= date <= endDate }
financialYearSchema.index({ companyId: 1, startDate: 1 }, { unique: true });
financialYearSchema.index({ companyId: 1, name: 1 }, { unique: true });

export const FinancialYear = mongoose.model('FinancialYear', financialYearSchema);
