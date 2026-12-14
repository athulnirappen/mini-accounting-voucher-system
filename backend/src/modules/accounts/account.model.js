import mongoose from 'mongoose';
import { ACCOUNT_GROUPS, PARTY_TYPES, SYSTEM_KEYS } from '../../config/constants.js';
import { objectIdRef } from '../../utils/schemaTypes.js';

const accountSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    group: { type: String, required: true, enum: ACCOUNT_GROUPS },
    // Set only on the seeded accounts that posting needs (CUSTOMERS, SALES, VAT_OUTPUT, ...)
    systemKey: { type: String, enum: SYSTEM_KEYS },
    isSystem: { type: Boolean, default: false },
    // Control accounts: every ledger row on them must carry a partyId of this type
    partyType: { type: String, enum: [...PARTY_TYPES, null], default: null },
    // Offered as the cash / bank side of receipts and payments
    isCashBank: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

accountSchema.index({ companyId: 1, code: 1 }, { unique: true });
// Partial, not sparse: a sparse compound index still indexes docs that have companyId,
// so every account without a systemKey would collide on (companyId, null).
accountSchema.index(
  { companyId: 1, systemKey: 1 },
  { unique: true, partialFilterExpression: { systemKey: { $type: 'string' } } },
);

export const Account = mongoose.model('Account', accountSchema);
