import mongoose from 'mongoose';
import { AUDIT_ACTIONS } from '../../config/constants.js';
import { AppError } from '../../utils/AppError.js';
import { objectIdRef } from '../../utils/schemaTypes.js';

// Who did what, when, where, with the record before and after. Insert-only.
const auditLogSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company'), // null only for a failed login with an unknown email
    branchId: objectIdRef('Branch'),
    userId: objectIdRef('User'), // null for a failed login with an unknown email
    userName: String,
    action: { type: String, required: true, enum: AUDIT_ACTIONS },
    entity: { type: String, default: 'voucher' },
    entityId: { type: 'ObjectId' },
    voucherNumber: String,
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    ip: String,
    userAgent: String,
    at: { type: Date, default: Date.now, required: true },
  },
  { versionKey: false },
);

// ---- Insert-only guard -------------------------------------------------------------
// Every Mongoose path that could change or remove a row throws. There are no update or
// delete routes either. (Direct driver calls bypass Mongoose; for that, the Atlas DB user
// can be given insert + find only on this collection.)
function refuse() {
  throw new AppError(403, 'AUDIT_IMMUTABLE', 'Audit rows can never be edited or deleted');
}

const queryOps = [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'replaceOne',
  'findOneAndReplace',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
];
auditLogSchema.pre(queryOps, { query: true, document: false }, refuse);
auditLogSchema.pre(['updateOne', 'deleteOne'], { document: true, query: false }, refuse);
auditLogSchema.pre('save', function () {
  if (!this.isNew) refuse();
});
auditLogSchema.pre('bulkWrite', refuse);

// History tab of one voucher
auditLogSchema.index({ companyId: 1, entityId: 1, at: 1 });
// Audit report: by branch, newest first; and by action
auditLogSchema.index({ companyId: 1, branchId: 1, at: -1 });
auditLogSchema.index({ companyId: 1, action: 1, at: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
