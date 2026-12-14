import { recordAudit } from '../audit/audit.service.js';
import { Account } from '../accounts/account.model.js';
import { Party } from '../parties/party.model.js';
import { Voucher } from './voucher.model.js';
import { Company } from '../company/company.model.js';
import { assertDateOpen, draftToInput, loadScope, prepareVoucher } from './voucher.prepare.js';
import { insertLedgerRows, originalRows, replaceLedgerRows } from '../../services/ledger/index.js';
import { reverseRows } from '../../services/posting/index.js';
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
        if (posting && data.againstInvoiceId)
          await touchLinkedInvoice(user, data.againstInvoiceId, session);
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
      if (data.againstInvoiceId) await touchLinkedInvoice(user, data.againstInvoiceId, session);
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

// ---- edit / cancel / delete ---------------------------------------------------------

// Fields a voucher may or may not have. On edit, a field left out of the body is removed,
// e.g. editing a receipt without againstInvoiceId unlinks it from the invoice.
const OPTIONAL_FIELDS = [
  'partyId',
  'cashBankAccountId',
  'againstInvoiceId',
  'reference',
  'narration',
];

export async function findInScope(user, id) {
  const voucher = await Voucher.findOne({
    _id: id,
    companyId: user.companyId,
    branchId: user.branchId,
  }).lean();
  if (!voucher) throw AppError.notFound('Voucher not found'); // other branch: 404 too
  return voucher;
}

function assertVersion(voucher, expectedVersion) {
  if (expectedVersion !== undefined && expectedVersion !== voucher.version) {
    throw AppError.conflict(
      `This voucher was changed by someone else (now version ${voucher.version}). Reload it.`,
      {},
      'STALE_VERSION',
    );
  }
}

const lockDateOf = async (user) =>
  (await Company.findById(user.companyId).select('periodLockDate').lean()).periodLockDate;

const hasLinkedReceipt = (user, invoiceId, session) =>
  Voucher.exists({
    companyId: user.companyId,
    branchId: user.branchId,
    type: 'RV',
    status: 'Posted',
    againstInvoiceId: invoiceId,
  }).session(session ?? null);

// Inside a transaction that links a posted receipt to an invoice: writes the invoice, so
// a parallel cancel of that invoice conflicts with this transaction and one of them retries.
async function touchLinkedInvoice(user, invoiceId, session) {
  const res = await Voucher.updateOne(
    {
      _id: invoiceId,
      companyId: user.companyId,
      branchId: user.branchId,
      type: 'SI',
      status: 'Posted',
    },
    { $set: { linkedAt: new Date() } },
    { session },
  );
  if (res.matchedCount === 0) {
    throw AppError.unprocessable(
      'The linked invoice is no longer posted',
      { againstInvoiceId: 'Choose a posted invoice of this customer' },
      'INVALID_REFERENCE',
    );
  }
}

// PUT /vouchers/:id. Posted: the ledger rows are replaced in one transaction, the number
// stays, version + 1. Draft: updated in place, still no number. Cancelled: refused.
export async function editVoucher(user, id, input, { expectedVersion, ctx }) {
  const current = await findInScope(user, id);
  if (current.status === 'Cancelled') {
    throw AppError.conflict('A cancelled voucher cannot be edited', {}, 'INVALID_STATUS');
  }
  assertVersion(current, expectedVersion);
  if (input.type !== current.type) {
    throw AppError.unprocessable(
      'The voucher type cannot be changed (it is part of the number)',
      { type: `Must stay ${current.type}` },
      'TYPE_CHANGE',
    );
  }
  // The OLD date must be open too: a locked voucher cannot be moved out of its period
  assertDateOpen(await lockDateOf(user), current.date);

  const { scope, data, rows } = await prepareVoucher(user, input); // checks the NEW date
  if (String(scope.fy._id) !== String(current.fyId)) {
    throw AppError.unprocessable(
      'The date cannot move to another financial year (it is part of the number)',
      { date: 'Keep the date in the same financial year' },
      'FY_CHANGE',
    );
  }
  const posted = current.status === 'Posted';
  if (
    posted &&
    current.type === 'SI' &&
    String(data.partyId) !== String(current.partyId) &&
    (await hasLinkedReceipt(user, current._id))
  ) {
    throw AppError.conflict(
      'A receipt is linked to this invoice; unlink it before changing the customer',
      { partyId: 'Linked receipt' },
      'LINKED_RECEIPT',
    );
  }

  const $set = { ...data, version: current.version + 1, updatedBy: user.id };
  const $unset = {};
  for (const field of OPTIONAL_FIELDS) {
    if (data[field] === undefined) {
      delete $set[field];
      $unset[field] = 1;
    }
  }

  return withTransaction(async (session) => {
    if (posted && data.againstInvoiceId)
      await touchLinkedInvoice(user, data.againstInvoiceId, session);
    // Status + version in the filter: a parallel edit or cancel makes this match nothing
    const updated = await Voucher.findOneAndUpdate(
      {
        _id: id,
        companyId: user.companyId,
        branchId: user.branchId,
        status: current.status,
        version: current.version,
      },
      { $set, $unset },
      { returnDocument: 'after', session, lean: true },
    );
    if (!updated) {
      throw AppError.conflict(
        'This voucher was changed by someone else. Reload it.',
        {},
        'STALE_VERSION',
      );
    }
    if (posted) await replaceLedgerRows(updated, rows, { session });
    await recordAudit(
      {
        ...auditBase(user, ctx),
        action: 'edit',
        entityId: updated._id,
        voucherNumber: updated.number,
        before: current,
        after: updated,
      },
      { session },
    );
    return { voucher: updated };
  });
}

// POST /vouchers/:id/cancel. Adds reversal rows (debit and credit swapped) and keeps the
// original rows and the number. The linked-receipt check runs INSIDE the transaction.
export async function cancelVoucher(user, id, { reason, expectedVersion, ctx }) {
  const current = await findInScope(user, id);
  if (current.status !== 'Posted') {
    const hint = current.status === 'Draft' ? ' Delete the draft instead.' : '';
    throw AppError.conflict(
      `A ${current.status} voucher cannot be cancelled.${hint}`,
      {},
      'INVALID_STATUS',
    );
  }
  assertVersion(current, expectedVersion);
  assertDateOpen(await lockDateOf(user), current.date);

  return withTransaction(async (session) => {
    if (current.type === 'SI' && (await hasLinkedReceipt(user, current._id, session))) {
      throw AppError.conflict(
        'A posted receipt is linked to this invoice. Unlink or cancel the receipt first.',
        {},
        'LINKED_RECEIPT',
      );
    }
    const now = new Date();
    const cancelled = await Voucher.findOneAndUpdate(
      {
        _id: id,
        companyId: user.companyId,
        branchId: user.branchId,
        status: 'Posted',
        version: current.version,
      },
      {
        $set: {
          status: 'Cancelled',
          cancelReason: reason,
          cancelledAt: now,
          cancelledBy: user.id,
          updatedBy: user.id,
        },
      },
      { returnDocument: 'after', session, lean: true },
    );
    if (!cancelled) {
      throw AppError.conflict(
        'This voucher was changed by someone else. Reload it.',
        {},
        'STALE_VERSION',
      );
    }
    const rows = await originalRows(cancelled._id, { session });
    await insertLedgerRows(cancelled, reverseRows(rows), { session });
    await recordAudit(
      {
        ...auditBase(user, ctx),
        action: 'cancel',
        entityId: cancelled._id,
        voucherNumber: cancelled.number,
        before: current,
        after: cancelled,
      },
      { session },
    );
    return { voucher: cancelled };
  });
}

// DELETE /vouchers/:id. Drafts only: a posted voucher has used a number and must be cancelled.
export async function deleteDraft(user, id, { expectedVersion, ctx }) {
  const current = await findInScope(user, id);
  if (current.status !== 'Draft') {
    throw AppError.conflict(
      'Only drafts can be deleted. Cancel a posted voucher instead.',
      {},
      'INVALID_STATUS',
    );
  }
  assertVersion(current, expectedVersion);

  await withTransaction(async (session) => {
    const res = await Voucher.deleteOne(
      {
        _id: id,
        companyId: user.companyId,
        branchId: user.branchId,
        status: 'Draft',
        version: current.version,
      },
      { session },
    );
    if (res.deletedCount === 0) {
      throw AppError.conflict(
        'This voucher was changed by someone else. Reload it.',
        {},
        'STALE_VERSION',
      );
    }
    await recordAudit(
      {
        ...auditBase(user, ctx),
        action: 'delete',
        entityId: current._id,
        voucherNumber: current.number,
        before: current,
        after: null,
      },
      { session },
    );
  });
}
