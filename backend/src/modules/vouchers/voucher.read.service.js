// Read side of the voucher console: list, view, history. Every query is scoped to the
// user's company AND branch (from the token), so another branch's vouchers do not exist here.
import mongoose from 'mongoose';
import { Account } from '../accounts/account.model.js';
import { AuditLog } from '../audit/auditLog.model.js';
import { LedgerEntry } from '../ledger/ledgerEntry.model.js';
import { Party } from '../parties/party.model.js';
import { User } from '../users/user.model.js';
import { Voucher } from './voucher.model.js';
import { findInScope } from './voucher.service.js';
import { AppError } from '../../utils/AppError.js';
import { diffRecords } from '../../utils/diff.js';
import { escapeRegex } from '../../utils/regex.js';
import { dateFromIso } from '../../utils/zodTypes.js';

const toId = (id) => new mongoose.Types.ObjectId(String(id));

// GET /vouchers. One aggregation: the page of rows (with party and user names looked up
// for that page only) and, over ALL matching vouchers, the count and the amount total.
export async function listVouchers(user, q) {
  const match = { companyId: user.companyId, branchId: user.branchId };
  if (q.type) match.type = q.type;
  if (q.status) match.status = q.status;
  if (q.partyId) match.partyId = toId(q.partyId);
  if (q.from || q.to) {
    match.date = {};
    if (q.from) match.date.$gte = dateFromIso(q.from);
    if (q.to) match.date.$lte = dateFromIso(q.to);
  }
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    const partyIds = await Party.find({ companyId: user.companyId, name: rx }).distinct('_id');
    match.$or = [{ number: rx }, { reference: rx }, { partyId: { $in: partyIds } }];
  }

  const nameOf = (from, localField, as) => ({
    $lookup: { from, localField, foreignField: '_id', as, pipeline: [{ $project: { name: 1 } }] },
  });
  const [result] = await Voucher.aggregate([
    { $match: match },
    {
      $facet: {
        data: [
          { $sort: { date: -1, _id: -1 } }, // index { companyId, branchId, date, _id }
          { $skip: (q.page - 1) * q.limit },
          { $limit: q.limit },
          nameOf(Party.collection.collectionName, 'partyId', 'party'),
          nameOf(User.collection.collectionName, 'createdBy', 'creator'),
          {
            $project: {
              number: 1,
              date: 1,
              type: 1,
              status: 1,
              version: 1,
              reference: 1,
              partyId: 1,
              amount: '$totals.total',
              partyName: { $first: '$party.name' },
              createdByName: { $first: '$creator.name' },
            },
          },
        ],
        summary: [{ $group: { _id: null, count: { $sum: 1 }, amount: { $sum: '$totals.total' } } }],
      },
    },
  ]);
  const summary = result.summary[0];
  return {
    data: result.data,
    page: q.page,
    limit: q.limit,
    total: summary?.count ?? 0,
    totalAmount: summary?.amount ?? 0,
  };
}

async function namesById(Model, ids, fields) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (unique.length === 0) return new Map();
  const docs = await Model.find({ _id: { $in: unique } })
    .select(fields)
    .lean();
  return new Map(docs.map((d) => [String(d._id), d]));
}

// GET /vouchers/:id. The voucher with display names and its ledger rows
// (original rows first, then any reversal rows from a cancel).
export async function getVoucher(user, id) {
  const voucher = await findInScope(user, id);
  const ledger = await LedgerEntry.find({
    voucherId: voucher._id,
    companyId: user.companyId,
    branchId: user.branchId,
  })
    .sort({ isReversal: 1, _id: 1 })
    .select('accountId partyId debit credit isReversal voucherVersion narration')
    .lean();

  const [accounts, parties, users] = await Promise.all([
    namesById(
      Account,
      [
        ...ledger.map((r) => r.accountId),
        ...voucher.lines.map((l) => l.accountId),
        voucher.cashBankAccountId,
      ],
      'code name',
    ),
    namesById(
      Party,
      [voucher.partyId, ...ledger.map((r) => r.partyId), ...voucher.lines.map((l) => l.partyId)],
      'name',
    ),
    namesById(
      User,
      [voucher.createdBy, voucher.postedBy, voucher.cancelledBy, voucher.updatedBy],
      'name',
    ),
  ]);
  const name = (map, id) => (id ? map.get(String(id))?.name : undefined);

  const { idempotencyKey, ...rest } = voucher; // never sent to the client
  return {
    voucher: {
      ...rest,
      partyName: name(parties, voucher.partyId),
      cashBankAccountName: name(accounts, voucher.cashBankAccountId),
      createdByName: name(users, voucher.createdBy),
      postedByName: name(users, voucher.postedBy),
      cancelledByName: name(users, voucher.cancelledBy),
      updatedByName: name(users, voucher.updatedBy),
      lines: voucher.lines.map((l) =>
        l.accountId
          ? { ...l, accountName: name(accounts, l.accountId), partyName: name(parties, l.partyId) }
          : l,
      ),
    },
    ledger: ledger.map((r) => ({
      ...r,
      accountCode: accounts.get(String(r.accountId))?.code,
      accountName: name(accounts, r.accountId),
      partyName: name(parties, r.partyId),
    })),
  };
}

// GET /vouchers/:id/history. From the audit log, so it also works for a deleted draft.
// For edit / post / cancel, `changes` lists each changed field as old -> new.
export async function voucherHistory(user, id) {
  const rows = await AuditLog.find({
    companyId: user.companyId,
    branchId: user.branchId,
    entity: 'voucher',
    entityId: id,
  })
    .sort({ at: 1, _id: 1 })
    .lean();
  if (rows.length === 0) throw AppError.notFound('Voucher not found');

  return rows.map((r) => ({
    id: r._id,
    action: r.action,
    at: r.at,
    userName: r.userName,
    ip: r.ip,
    number: r.voucherNumber,
    version: (r.after ?? r.before)?.version,
    changes: r.before && r.after ? diffRecords(r.before, r.after) : [],
  }));
}
