import { Counter } from '../../modules/vouchers/counter.model.js';
import { ensureCounters } from './counters.js';

// DXB-SI-2026-00001
export const formatNumber = ({ branchCode, type, fyName, seq }) =>
  `${branchCode}-${type}-${fyName}-${String(seq).padStart(5, '0')}`;

const counterKey = ({ companyId, branchId, type, fy }) => ({
  companyId,
  branchId,
  type,
  fyId: fy._id,
});

// What the next number WOULD be. Read-only: never reserves anything.
export async function peekNextNumber(scope) {
  const counter = await Counter.findOne(counterKey(scope)).select('seq').lean();
  return formatNumber({
    branchCode: scope.branchCode,
    type: scope.type,
    fyName: scope.fy.name,
    seq: (counter?.seq ?? 0) + 1,
  });
}

export class CounterMissingError extends Error {}

// Takes the next number INSIDE the caller's transaction. If the transaction aborts, the
// $inc is undone with it, so no number is lost. Two saves at once conflict on this
// document; withTransaction retries the loser, so numbers stay unique and continuous.
// No upsert: parallel first-time upserts would fail with E11000, which is not retried.
export async function takeNextNumber(scope, session) {
  const counter = await Counter.findOneAndUpdate(
    counterKey(scope),
    { $inc: { seq: 1 } },
    { returnDocument: 'after', session, lean: true },
  );
  if (!counter) throw new CounterMissingError('Counter not created for this branch / FY / type');
  return {
    seq: counter.seq,
    number: formatNumber({
      branchCode: scope.branchCode,
      type: scope.type,
      fyName: scope.fy.name,
      seq: counter.seq,
    }),
  };
}

// Safety net: if a counter is missing (e.g. a branch added without one), create the
// counters outside the transaction and run the save once more.
export async function withCounterRetry(scope, save) {
  try {
    return await save();
  } catch (err) {
    if (!(err instanceof CounterMissingError)) throw err;
    try {
      await ensureCounters({
        companyId: scope.companyId,
        branchId: scope.branchId,
        fyId: scope.fy._id,
      });
    } catch (e) {
      if (e.code !== 11000) throw e; // another request created it first: fine
    }
    return save();
  }
}
