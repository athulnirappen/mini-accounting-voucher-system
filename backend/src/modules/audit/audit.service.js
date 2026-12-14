import { AuditLog } from './auditLog.model.js';

// Appends one audit row. Pass { session } to write it in the same transaction as the change.
export async function recordAudit(entry, { session } = {}) {
  await AuditLog.create([entry], { session });
}
