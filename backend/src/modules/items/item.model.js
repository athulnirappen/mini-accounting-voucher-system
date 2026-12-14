import mongoose from 'mongoose';
import { nonNegativeMoney, objectIdRef } from '../../utils/schemaTypes.js';

const itemSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    price: nonNegativeMoney({ required: true }),
    taxId: objectIdRef('Tax', { required: true }),
    // Copy of the tax rate, so the voucher form can fill a line without another lookup
    vatPct: { type: Number, required: true, min: 0, max: 100 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

itemSchema.index({ companyId: 1, code: 1 }, { unique: true });
itemSchema.index({ companyId: 1, name: 1 });

export const Item = mongoose.model('Item', itemSchema);
