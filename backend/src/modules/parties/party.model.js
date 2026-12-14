import mongoose from 'mongoose';
import { PARTY_TYPES } from '../../config/constants.js';
import { nonNegativeMoney, objectIdRef } from '../../utils/schemaTypes.js';

const partySchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    type: { type: String, required: true, enum: PARTY_TYPES },
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    creditLimit: nonNegativeMoney(),
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    trn: { type: String, trim: true }, // UAE tax registration number
    currency: { type: String, default: 'AED', uppercase: true }, // L3: multi-currency
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

partySchema.index({ companyId: 1, code: 1 }, { unique: true });
partySchema.index({ companyId: 1, type: 1, name: 1 }); // party pickers and search

export const Party = mongoose.model('Party', partySchema);
