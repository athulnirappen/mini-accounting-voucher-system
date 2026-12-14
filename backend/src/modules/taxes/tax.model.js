import mongoose from 'mongoose';
import { objectIdRef } from '../../utils/schemaTypes.js';

const taxSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    name: { type: String, required: true, trim: true },
    rate: { type: Number, required: true, min: 0, max: 100 }, // percent, e.g. 5
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

taxSchema.index({ companyId: 1, name: 1 }, { unique: true });

export const Tax = mongoose.model('Tax', taxSchema);
