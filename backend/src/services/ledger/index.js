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
