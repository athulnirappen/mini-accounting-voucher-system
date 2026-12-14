import { VOUCHER_TYPES } from '../../config/constants.js';
import { Counter } from '../../modules/vouchers/counter.model.js';

// Makes sure a counter exists (seq 0) for every voucher type in this branch + FY.
// Called by the seed and whenever a branch or a financial year is created, so the save
// path can $inc without upsert. Safe to call again: existing counters are left alone.
export async function ensureCounters({ companyId, branchId, fyId }, { session } = {}) {
  const ops = VOUCHER_TYPES.map((type) => ({
    updateOne: {
      filter: { companyId, branchId, fyId, type },
      update: { $setOnInsert: { seq: 0 } },
      upsert: true,
    },
  }));
  await Counter.bulkWrite(ops, { session });
}
