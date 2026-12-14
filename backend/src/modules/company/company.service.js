import { Branch } from './branch.model.js';
import { Company } from './company.model.js';
import { FinancialYear } from './financialYear.model.js';
import { ensureCounters } from '../../services/numbering/counters.js';
import { AppError } from '../../utils/AppError.js';
import { withTransaction } from '../../utils/withTransaction.js';
import { dateFromIso, endOfDayFromIso } from '../../utils/zodTypes.js';

const COMPANY_FIELDS = 'code name baseCurrency periodLockDate';

export const getCompany = (user) => Company.findById(user.companyId).select(COMPANY_FIELDS).lean();

// Vouchers dated on or before this date can no longer be posted, edited or cancelled
export async function setLockDate(user, { lockDate }) {
  return Company.findByIdAndUpdate(
    user.companyId,
    { periodLockDate: lockDate ? dateFromIso(lockDate) : null },
    { returnDocument: 'after', lean: true },
  ).select(COMPANY_FIELDS);
}

export const listBranches = async (user) => ({
  data: await Branch.find({ companyId: user.companyId })
    .select('code name isActive')
    .sort({ code: 1 })
    .lean(),
});

// A branch and its counters (one per FY x voucher type) are created together.
export async function createBranch(user, input) {
  return withTransaction(async (session) => {
    const [branch] = await Branch.create([{ ...input, companyId: user.companyId }], { session });
    const fys = await FinancialYear.find({ companyId: user.companyId }).session(session).lean();
    for (const fy of fys) {
      await ensureCounters(
        { companyId: user.companyId, branchId: branch._id, fyId: fy._id },
        { session },
      );
    }
    return branch.toObject();
  });
}

export async function updateBranch(user, id, input) {
  const branch = await Branch.findOneAndUpdate({ _id: id, companyId: user.companyId }, input, {
    returnDocument: 'after',
    runValidators: true,
    lean: true,
  });
  if (!branch) throw AppError.notFound('Branch not found');
  return branch;
}

export const listFinancialYears = async (user) => ({
  data: await FinancialYear.find({ companyId: user.companyId }).sort({ startDate: 1 }).lean(),
});

// A financial year and its counters (one per branch x voucher type) are created together.
// Years may not overlap: the FY of a voucher is found from its date.
export async function createFinancialYear(user, input) {
  const startDate = dateFromIso(input.startDate);
  const endDate = endOfDayFromIso(input.endDate);
  const overlap = await FinancialYear.exists({
    companyId: user.companyId,
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  });
  if (overlap) {
    throw AppError.conflict(
      'This period overlaps another financial year',
      { startDate: 'Overlaps' },
      'FY_OVERLAP',
    );
  }
  return withTransaction(async (session) => {
    const [fy] = await FinancialYear.create(
      [{ companyId: user.companyId, name: input.name, startDate, endDate }],
      { session },
    );
    const branches = await Branch.find({ companyId: user.companyId }).session(session).lean();
    for (const branch of branches) {
      await ensureCounters(
        { companyId: user.companyId, branchId: branch._id, fyId: fy._id },
        { session },
      );
    }
    return fy.toObject();
  });
}

export async function updateFinancialYear(user, id, input) {
  const fy = await FinancialYear.findOneAndUpdate({ _id: id, companyId: user.companyId }, input, {
    returnDocument: 'after',
    lean: true,
  });
  if (!fy) throw AppError.notFound('Financial year not found');
  return fy;
}
