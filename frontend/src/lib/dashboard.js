// The dashboard's money tiles, from reports the server already computes:
// the Trial Balance (balances as of today) and the P&L (this financial year).
// Accounts are found by systemKey / isCashBank, never by name or code.
import { subMinor, sumMinor } from './money.js';

export function dashboardFigures({ tb, pl, accounts }) {
  const net = new Map(
    (tb?.rows ?? []).map((r) => [String(r.accountId), subMinor(r.balanceDebit, r.balanceCredit)]),
  );
  const debitBalance = (a) => net.get(String(a._id)) ?? 0;
  const byKey = (key) => accounts.filter((a) => a.systemKey === key);

  return {
    receivables: sumMinor(byKey('CUSTOMERS').map(debitBalance)),
    payables: subMinor(0, sumMinor(byKey('SUPPLIERS').map(debitBalance))),
    cashBank: sumMinor(accounts.filter((a) => a.isCashBank).map(debitBalance)),
    netProfit: pl?.netProfit ?? 0,
  };
}

// The financial year that holds `today` (YYYY-MM-DD), from its start up to today.
// Dates compare as strings because both sides are ISO.
export function currentFyRange(fys, today) {
  const day = (iso) => String(iso).slice(0, 10);
  const fy = (fys ?? []).find((f) => day(f.startDate) <= today && today <= day(f.endDate));
  if (fy) return { name: fy.name, from: day(fy.startDate), to: today };
  const year = today.slice(0, 4);
  return { name: year, from: `${year}-01-01`, to: today };
}
