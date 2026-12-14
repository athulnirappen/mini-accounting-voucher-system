import mongoose from 'mongoose';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initModels } from '../src/config/models.js';
import { AuditLog } from '../src/modules/audit/auditLog.model.js';

const id = () => new mongoose.Types.ObjectId();
let row;

beforeAll(async () => {
  await initModels();
});

beforeEach(async () => {
  row = await AuditLog.create({
    companyId: id(),
    branchId: id(),
    userId: id(),
    userName: 'Clerk',
    action: 'edit',
    entity: 'voucher',
    entityId: id(),
    voucherNumber: 'DXB-SI-2026-00001',
    before: { totals: { total: 100 } },
    after: { totals: { total: 200 } },
    ip: '10.0.0.1',
  });
});

describe('AuditLog is insert-only', () => {
  const blocked = {
    updateOne: () => AuditLog.updateOne({ _id: row._id }, { userName: 'x' }),
    updateMany: () => AuditLog.updateMany({}, { userName: 'x' }),
    findOneAndUpdate: () => AuditLog.findOneAndUpdate({ _id: row._id }, { userName: 'x' }),
    findByIdAndUpdate: () => AuditLog.findByIdAndUpdate(row._id, { userName: 'x' }),
    replaceOne: () => AuditLog.replaceOne({ _id: row._id }, { userName: 'x' }),
    findOneAndReplace: () => AuditLog.findOneAndReplace({ _id: row._id }, { userName: 'x' }),
    deleteOne: () => AuditLog.deleteOne({ _id: row._id }),
    deleteMany: () => AuditLog.deleteMany({}),
    findOneAndDelete: () => AuditLog.findOneAndDelete({ _id: row._id }),
    findByIdAndDelete: () => AuditLog.findByIdAndDelete(row._id),
    'doc.save()': async () => {
      const doc = await AuditLog.findById(row._id);
      doc.userName = 'x';
      return doc.save();
    },
    'doc.deleteOne()': async () => (await AuditLog.findById(row._id)).deleteOne(),
    bulkWrite: () =>
      AuditLog.bulkWrite([{ updateOne: { filter: { _id: row._id }, update: { userName: 'x' } } }]),
  };

  for (const [name, attempt] of Object.entries(blocked)) {
    it(`blocks ${name}`, async () => {
      await expect(attempt()).rejects.toMatchObject({ code: 'AUDIT_IMMUTABLE' });
      const after = await AuditLog.findById(row._id).lean();
      expect(after.userName).toBe('Clerk');
    });
  }

  it('still allows inserts and reads', async () => {
    await AuditLog.insertMany([{ ...row.toObject(), _id: id() }]);
    expect(await AuditLog.countDocuments()).toBe(2);
  });
});
