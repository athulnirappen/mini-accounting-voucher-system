import { Account } from '../accounts/account.model.js';
import { Branch } from '../company/branch.model.js';
import { LedgerEntry } from '../ledger/ledgerEntry.model.js';
import { Party } from '../parties/party.model.js';
import { AppError } from '../../utils/AppError.js';
import { subMinor, sumMinor } from '../../utils/money.js';
import { dateFromIso, endOfDayFromIso, isoFromDate } from '../../utils/zodTypes.js';

// Every report reads posted ledger rows only (drafts post nothing; a cancel adds reversal
// rows). All totals are summed by MongoDB over every matching row, never from one page.
// Balances are debit - credit in fils: above zero = debit balance.

const EXPORT_ROW_CAP = 50000;
const today = () => isoFromDate(new Date());
const ORDER = { date: 1, _id: 1 }; // _id breaks ties: rows of one voucher keep posting order

// The branches a report covers: the user's current branch, or every branch (?branch=all).
async function branchScope(user, branch) {
  const filter = { companyId: user.companyId };
  if (branch !== 'all') filter._id = user.branchId;
  const branches = await Branch.find(filter).select('code name').sort({ code: 1 }).lean();
  return { all: branch === 'all', branches, ids: branches.map((b) => b._id) };
}

const scopeMatch = (user, branchIds) => ({
  companyId: user.companyId,
  branchId: { $in: branchIds },
});

const dateRange = (from, to) => ({
  ...(from ? { $gte: dateFromIso(from) } : {}),
  ...(to ? { $lte: endOfDayFromIso(to) } : {}),
});

async function sums(match) {
  const [s] = await LedgerEntry.aggregate([
    { $match: match },
    {
      $group: { _id: null, debit: { $sum: '$debit' }, credit: { $sum: '$credit' }, n: { $sum: 1 } },
    },
  ]);
  return { debit: s?.debit ?? 0, credit: s?.credit ?? 0, count: s?.n ?? 0 };
}

// { accountId -> { debit, credit } } joined to the company's accounts, sorted by code
async function accountBalances(user, branchIds, date) {
  const [grouped, accounts] = await Promise.all([
    LedgerEntry.aggregate([
      { $match: { ...scopeMatch(user, branchIds), date } },
      { $group: { _id: '$accountId', debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } },
    ]),
    Account.find({ companyId: user.companyId }).select('code name group').lean(),
  ]);
  const byId = new Map(accounts.map((a) => [String(a._id), a]));
  return grouped
    .map((g) => {
      const a = byId.get(String(g._id));
      return {
        accountId: g._id,
        code: a.code,
        name: a.name,
        group: a.group,
        debit: g.debit,
        credit: g.credit,
        net: subMinor(g.debit, g.credit),
      };
    })
    .sort((x, y) => x.code.localeCompare(y.code));
}

// Reports that make sense per branch (TB, P&L, BS): ?branch=all returns each branch
// plus the combined figures.
async function perBranch(user, q, build) {
  const scope = await branchScope(user, q.branch);
  if (!scope.all) return { branch: scope.branches[0], ...(await build(scope.ids)) };
  const branches = await Promise.all(
    scope.branches.map(async (b) => ({ branch: b, report: await build([b._id]) })),
  );
  return { branches, combined: await build(scope.ids) };
}

const branchCodes = (scope) => new Map(scope.branches.map((b) => [String(b._id), b.code]));

// ---------------------------------------------------------------- statement
export async function statement(user, q) {
  const scope = await branchScope(user, q.branch);
  const filter = scopeMatch(user, scope.ids);
  let subject;
  if (q.accountId) {
    subject = await Account.findOne({ _id: q.accountId, companyId: user.companyId })
      .select('code name group')
      .lean();
    if (!subject) throw AppError.notFound('Account not found');
    filter.accountId = subject._id;
  } else {
    subject = await Party.findOne({ _id: q.partyId, companyId: user.companyId })
      .select('code name type')
      .lean();
    if (!subject) throw AppError.notFound('Party not found');
    filter.partyId = subject._id;
  }
  const inRange = { ...filter, date: dateRange(q.from, q.to) };

  const [before, totals] = await Promise.all([
    sums({ ...filter, date: { $lt: dateFromIso(q.from) } }),
    sums(inRange),
  ]);
  const opening = subMinor(before.debit, before.credit);
  const closing = subMinor(sumMinor([opening, totals.debit]), totals.credit);

  // Export: every row. Screen: one page, starting from the balance after earlier pages.
  const page = q.format ? 1 : q.page;
  const limit = q.format ? EXPORT_ROW_CAP : q.limit;
  const skip = (page - 1) * limit;
  let pageOpening = opening;
  if (skip > 0) {
    const [earlier] = await LedgerEntry.aggregate([
      { $match: inRange },
      { $sort: ORDER },
      { $limit: skip },
      { $group: { _id: null, debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } },
    ]);
    if (earlier) pageOpening = subMinor(sumMinor([opening, earlier.debit]), earlier.credit);
  }
  const found = await LedgerEntry.find(inRange).sort(ORDER).skip(skip).limit(limit).lean();
  const codes = branchCodes(scope);
  let balance = pageOpening;
  const rows = found.map((r) => {
    balance = subMinor(sumMinor([balance, r.debit]), r.credit);
    return {
      _id: r._id,
      date: r.date,
      branchCode: codes.get(String(r.branchId)),
      voucherId: r.voucherId,
      voucherNumber: r.voucherNumber,
      voucherType: r.voucherType,
      narration: r.narration ?? '',
      debit: r.debit,
      credit: r.credit,
      balance,
      isReversal: r.isReversal,
    };
  });

  return {
    ...(q.accountId ? { account: subject } : { party: subject }),
    branch: scope.all ? 'all' : scope.branches[0],
    from: q.from,
    to: q.to,
    opening,
    pageOpening,
    rows,
    page,
    limit,
    total: totals.count,
    totals: { debit: totals.debit, credit: totals.credit },
    closing,
  };
}

// ---------------------------------------------------------------- day book
export async function dayBook(user, q) {
  const scope = await branchScope(user, q.branch);
  const to = q.to ?? q.from;
  const match = { ...scopeMatch(user, scope.ids), date: dateRange(q.from, to) };
  const page = q.format ? 1 : q.page;
  const limit = q.format ? EXPORT_ROW_CAP : q.limit;

  const [[agg], found, accounts] = await Promise.all([
    LedgerEntry.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          debit: { $sum: '$debit' },
          credit: { $sum: '$credit' },
          n: { $sum: 1 },
          vouchers: { $addToSet: '$voucherId' },
        },
      },
      { $project: { debit: 1, credit: 1, n: 1, vouchers: { $size: '$vouchers' } } },
    ]),
    LedgerEntry.find(match)
      .sort({ date: 1, voucherNumber: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Account.find({ companyId: user.companyId }).select('code name').lean(),
  ]);
  const partyIds = [...new Set(found.filter((r) => r.partyId).map((r) => String(r.partyId)))];
  const parties = await Party.find({ companyId: user.companyId, _id: { $in: partyIds } })
    .select('name')
    .lean();
  const account = new Map(accounts.map((a) => [String(a._id), a]));
  const partyName = new Map(parties.map((p) => [String(p._id), p.name]));
  const codes = branchCodes(scope);

  return {
    branch: scope.all ? 'all' : scope.branches[0],
    from: q.from,
    to,
    rows: found.map((r) => ({
      _id: r._id,
      date: r.date,
      branchCode: codes.get(String(r.branchId)),
      voucherId: r.voucherId,
      voucherNumber: r.voucherNumber,
      voucherType: r.voucherType,
      accountCode: account.get(String(r.accountId))?.code,
      accountName: account.get(String(r.accountId))?.name,
      partyName: r.partyId ? partyName.get(String(r.partyId)) : null,
      narration: r.narration ?? '',
      debit: r.debit,
      credit: r.credit,
      isReversal: r.isReversal,
    })),
    page,
    limit,
    total: agg?.n ?? 0,
    totals: { debit: agg?.debit ?? 0, credit: agg?.credit ?? 0, vouchers: agg?.vouchers ?? 0 },
  };
}

// ---------------------------------------------------------------- trial balance
export function trialBalance(user, q) {
  const asOf = q.asOf ?? today();
  return perBranch(user, q, async (branchIds) => {
    const rows = (await accountBalances(user, branchIds, dateRange(null, asOf))).map((r) => ({
      accountId: r.accountId,
      code: r.code,
      name: r.name,
      group: r.group,
      debit: r.debit,
      credit: r.credit,
      balanceDebit: r.net > 0 ? r.net : 0,
      balanceCredit: r.net < 0 ? subMinor(0, r.net) : 0,
    }));
    const total = (key) => sumMinor(rows.map((r) => r[key]));
    const totals = {
      debit: total('debit'),
      credit: total('credit'),
      balanceDebit: total('balanceDebit'),
      balanceCredit: total('balanceCredit'),
    };
    return {
      asOf,
      rows,
      totals,
      balanced: totals.debit === totals.credit && totals.balanceDebit === totals.balanceCredit,
    };
  });
}

// Income and Equity/Liability accounts are shown credit-side positive; assets and expenses
// debit-side positive. Contra accounts (Sales Returns) therefore show as negative income.
const section = (rows, group, creditSide) => {
  const list = rows
    .filter((r) => r.group === group)
    .map((r) => ({
      accountId: r.accountId,
      code: r.code,
      name: r.name,
      amount: creditSide ? subMinor(0, r.net) : r.net,
    }))
    .filter((r) => r.amount !== 0);
  return { rows: list, total: sumMinor(list.map((r) => r.amount)) };
};

const profitOf = (rows) =>
  subMinor(section(rows, 'Income', true).total, section(rows, 'Expense', false).total);

// ---------------------------------------------------------------- profit & loss
export function profitLoss(user, q) {
  return perBranch(user, q, async (branchIds) => {
    const rows = await accountBalances(user, branchIds, dateRange(q.from, q.to));
    const income = section(rows, 'Income', true);
    const expenses = section(rows, 'Expense', false);
    return {
      from: q.from,
      to: q.to,
      income,
      expenses,
      netProfit: subMinor(income.total, expenses.total),
    };
  });
}

// ---------------------------------------------------------------- balance sheet
// There are no year-end closing entries, so equity includes the profit to date
// (all income less all expenses up to asOf). That keeps assets = liabilities + equity.
export function balanceSheet(user, q) {
  const asOf = q.asOf ?? today();
  return perBranch(user, q, async (branchIds) => {
    const rows = await accountBalances(user, branchIds, dateRange(null, asOf));
    const assets = section(rows, 'Asset', false);
    const liabilities = section(rows, 'Liability', true);
    const equityAccounts = section(rows, 'Equity', true);
    const profitToDate = profitOf(rows);
    const equity = {
      rows: equityAccounts.rows,
      profitToDate,
      total: sumMinor([equityAccounts.total, profitToDate]),
    };
    return {
      asOf,
      assets,
      liabilities,
      equity,
      balanced: assets.total === sumMinor([liabilities.total, equity.total]),
    };
  });
}
