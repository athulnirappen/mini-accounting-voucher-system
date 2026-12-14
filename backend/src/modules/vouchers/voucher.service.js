import { recordAudit } from '../audit/audit.service.js';
import { Account } from '../accounts/account.model.js';
import { Party } from '../parties/party.model.js';
import { Voucher } from './voucher.model.js';
import { draftToInput, loadScope, prepareVoucher } from './voucher.prepare.js';
import { insertLedgerRows } from '../../services/ledger/index.js';
import {
  peekNextNumber,
  takeNextNumber,
  withCounterRetry,
} from '../../services/numbering/index.js';
import { AppError } from '../../utils/AppError.js';
import { withTransaction } from '../../utils/withTransaction.js';

const auditBase = (user, ctx) => ({
  companyId: user.companyId,
  branchId: user.branchId,
  userId: user.id,
  userName: user.name,
  entity: 'voucher',
  ip: ctx.ip,
  userAgent: ctx.userAgent,
});

// GET /vouchers/next-number: a peek, nothing is reserved
export async function nextNumber(user, { type, date }) {
  const scope = await loadScope(user, date);
  return { number: await peekNextNumber({ ...scope, type }) };
}

// POST /vouchers/preview: the amounts and ledger rows a save would produce. Writes nothing.
export async function preview(user, input) {
  const { data, rows } = await prepareVoucher(user, input);
  const [accounts, parties] = await Promise.all([
    Account.find({ _id: { $in: rows.map((r) => r.accountId) } })
      .select('code name')
      .lean(),
    Party.find({ _id: { $in: rows.map((r) => r.partyId).filter(Boolean) } })
      .select('name')
      .lean(),
  ]);
  const account = new Map(accounts.map((a) => [String(a._id), a]));
  const party = new Map(parties.map((p) => [String(p._id), p]));
  return {
    lines: data.lines,
    totals: data.totals,
    ledger: rows.map((r) => ({
      accountId: r.accountId,
      accountCode: account.get(String(r.accountId))?.code,
      accountName: account.get(String(r.accountId))?.name,
      partyId: r.partyId,
      partyName: r.partyId ? party.get(String(r.partyId))?.name : undefined,
      debit: r.debit,
      credit: r.credit,
    })),
  };
}

const findByIdempotencyKey = (user, key) =>
  Voucher.findOne({ companyId: user.companyId, idempotencyKey: key }).lean();

// POST /vouchers. Posted: number + voucher + ledger rows + audit row in ONE transaction.
// Draft: voucher + audit row, no number, no ledger rows.
export async function createVoucher(user, input, { idempotencyKey, ctx }) {
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(user, idempotencyKey);
    if (existing) return { voucher: existing, replayed: true };
  }

  const { scope, data, rows } = await prepareVoucher(user, input);
  const posting = input.saveAs === 'posted';

  try {
    return await withCounterRetry(scope, () =>
      withTransaction(async (session) => {
        const numbering = posting ? await takeNextNumber(scope, session) : null;
        const now = new Date();
        const [voucher] = await Voucher.create(
          [
            {
              ...data,
              companyId: scope.companyId,
              branchId: scope.branchId,
              fyId: scope.fy._id,
              number: numbering?.number ?? null,
              seq: numbering?.seq ?? null,
              status: posting ? 'Posted' : 'Draft',
              version: 1,
              createdBy: user.id,
              updatedBy: user.id,
              ...(posting ? { postedAt: now, postedBy: user.id } : {}),
              idempotencyKey,
            },
          ],
          { session },
        );
        if (posting) await insertLedgerRows(voucher, rows, { session });
        const after = voucher.toObject();
        await recordAudit(
          {
            ...auditBase(user, ctx),
            action: 'create',
            entityId: voucher._id,
            voucherNumber: voucher.number,
            before: null,
            after,
          },
          { session },
        );
        return { voucher: after, replayed: false };
      }),
    );
  } catch (err) {
    // Same key saved by a parallel request (double click): return that voucher.
    if (idempotencyKey && err.code === 11000 && err.keyPattern?.idempotencyKey) {
      const existing = await findByIdempotencyKey(user, idempotencyKey);
      if (existing) return { voucher: existing, replayed: true };
    }
    throw err;
  }
}

// POST /vouchers/:id/post: Draft -> Posted. Every check runs again, then the number is
// taken. The status filter makes a second (parallel) post fail with 409, and its number
// is rolled back with its transaction.
export async function postDraft(user, id, ctx) {
  const draft = await Voucher.findOne({
    _id: id,
    companyId: user.companyId,
    branchId: user.branchId,
  }).lean();
  if (!draft) throw AppError.notFound('Voucher not found');
  if (draft.status !== 'Draft') {
    throw AppError.conflict(`A ${draft.status} voucher cannot be posted`, {}, 'INVALID_STATUS');
  }

  const { scope, data, rows } = await prepareVoucher(user, draftToInput(draft));

  return withCounterRetry(scope, () =>
    withTransaction(async (session) => {
      const { number, seq } = await takeNextNumber(scope, session);
      const now = new Date();
      const posted = await Voucher.findOneAndUpdate(
        { _id: id, companyId: user.companyId, branchId: user.branchId, status: 'Draft' },
        {
          $set: {
            ...data,
            fyId: scope.fy._id,
            number,
            seq,
            status: 'Posted',
            postedAt: now,
            postedBy: user.id,
            updatedBy: user.id,
          },
        },
        { returnDocument: 'after', session, lean: true },
      );
      if (!posted) {
        throw AppError.conflict('This voucher is no longer a draft', {}, 'INVALID_STATUS');
      }
      await insertLedgerRows(posted, rows, { session });
      await recordAudit(
        {
          ...auditBase(user, ctx),
          action: 'post',
          entityId: posted._id,
          voucherNumber: number,
          before: draft,
          after: posted,
        },
        { session },
      );
      return { voucher: posted };
    }),
  );
}
