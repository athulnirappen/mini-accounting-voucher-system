import { LedgerEntry } from '../../modules/ledger/ledgerEntry.model.js';

// Writes the posted rows of a voucher, inside the caller's transaction.
// insertMany (one command), because create([...]) with a session is refused by Mongoose.
export async function insertLedgerRows(voucher, rows, { session }) {
  const docs = rows.map((r) => ({
    companyId: voucher.companyId,
    branchId: voucher.branchId,
    fyId: voucher.fyId,
    voucherId: voucher._id,
    voucherType: voucher.type,
    voucherNumber: voucher.number,
    voucherVersion: voucher.version,
    date: voucher.date,
    accountId: r.accountId,
    partyId: r.partyId,
    debit: r.debit,
    credit: r.credit,
    narration: r.narration ?? voucher.narration,
    isReversal: r.isReversal ?? false,
  }));
  return LedgerEntry.insertMany(docs, { session });
}

// Edit: the voucher's rows are deleted and the new ones inserted, in the caller's
// transaction. Never an update in place, so rows can never be doubled or left behind.
export async function replaceLedgerRows(voucher, rows, { session }) {
  await LedgerEntry.deleteMany({ voucherId: voucher._id }, { session });
  return insertLedgerRows(voucher, rows, { session });
}

// The original (non-reversal) rows of a voucher, as engine rows
export async function originalRows(voucherId, { session }) {
  const rows = await LedgerEntry.find({ voucherId, isReversal: false })
    .session(session)
    .select('accountId partyId debit credit narration')
    .lean();
  return rows.map(({ accountId, partyId, debit, credit, narration }) => ({
    accountId,
    partyId,
    debit,
    credit,
    narration,
  }));
}
