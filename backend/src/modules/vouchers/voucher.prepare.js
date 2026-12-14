// Read-only preparation shared by preview, save and post:
// scope (FY, lock date, branch) -> references checked against the company -> amounts and
// ledger rows from the posting engine. Nothing here writes to the database.
import { Account } from '../accounts/account.model.js';
import { Branch } from '../company/branch.model.js';
import { Company } from '../company/company.model.js';
import { FinancialYear } from '../company/financialYear.model.js';
import { Item } from '../items/item.model.js';
import { Party } from '../parties/party.model.js';
import { Tax } from '../taxes/tax.model.js';
import { Voucher } from './voucher.model.js';
import {
  CASH_TYPES,
  ITEM_TYPES,
  buildLedgerRows,
  computeVoucher,
} from '../../services/posting/index.js';
import { AppError } from '../../utils/AppError.js';
import { dateFromIso, isoFromDate } from '../../utils/zodTypes.js';

// Which kind of party each voucher type takes
const PARTY_TYPE = {
  SI: 'customer',
  CN: 'customer',
  RV: 'customer',
  PI: 'supplier',
  DN: 'supplier',
  PV: 'supplier',
};

// Company, branch and financial year for a voucher date, with the lock-date check.
export async function loadScope(user, isoDate) {
  const date = dateFromIso(isoDate);
  const [company, branch, fy] = await Promise.all([
    Company.findById(user.companyId).select('periodLockDate').lean(),
    Branch.findOne({ _id: user.branchId, companyId: user.companyId }).select('code').lean(),
    FinancialYear.findOne({
      companyId: user.companyId,
      startDate: { $lte: date },
      endDate: { $gte: date },
    }).lean(),
  ]);
  if (!fy) {
    throw AppError.unprocessable(
      `No financial year covers ${isoDate}`,
      { date: 'No financial year for this date' },
      'NO_FINANCIAL_YEAR',
    );
  }
  if (fy.isClosed) {
    throw AppError.conflict(`Financial year ${fy.name} is closed`, { date: 'Closed' }, 'FY_CLOSED');
  }
  assertDateOpen(company.periodLockDate, date);
  return {
    companyId: user.companyId,
    branchId: user.branchId,
    branchCode: branch.code,
    fy,
    date,
    lockDate: company.periodLockDate,
  };
}

// No posting, editing or cancelling on or before the lock date.
export function assertDateOpen(lockDate, date) {
  if (lockDate && date <= lockDate) {
    throw AppError.conflict(
      `The period is locked up to ${isoFromDate(lockDate)}`,
      { date: 'This date is locked' },
      'PERIOD_LOCKED',
    );
  }
}

// { CUSTOMERS: ObjectId, SALES: ObjectId, ... } for the posting engine
export async function systemAccounts(companyId) {
  const accounts = await Account.find({ companyId, systemKey: { $type: 'string' } })
    .select('systemKey')
    .lean();
  return Object.fromEntries(accounts.map((a) => [a.systemKey, a._id]));
}

// Checks every id in the input belongs to this company (masters are company-wide) and
// fits the voucher type. Returns the lines with defaults from the item master filled in.
async function resolveReferences(user, input) {
  const { companyId, branchId } = user;
  const fields = {};
  const expectedPartyType = PARTY_TYPE[input.type];

  if (input.partyId) {
    const party = await Party.findOne({ _id: input.partyId, companyId, isActive: true })
      .select('type')
      .lean();
    if (!party) fields.partyId = 'Party not found';
    else if (expectedPartyType && party.type !== expectedPartyType) {
      fields.partyId = `Choose a ${expectedPartyType}`;
    }
  }

  if (CASH_TYPES.includes(input.type)) {
    const ok = await Account.exists({
      _id: input.cashBankAccountId,
      companyId,
      isCashBank: true,
      isActive: true,
    });
    if (!ok) fields.cashBankAccountId = 'Choose a cash or bank account';
  }

  if (input.againstInvoiceId) {
    const ok = await Voucher.exists({
      _id: input.againstInvoiceId,
      companyId,
      branchId,
      type: 'SI',
      status: 'Posted',
      partyId: input.partyId,
    });
    if (!ok) fields.againstInvoiceId = 'Choose a posted invoice of this customer';
  }

  let lines = [];
  if (ITEM_TYPES.includes(input.type)) {
    const itemIds = input.lines.map((l) => l.itemId).filter(Boolean);
    const [items, rates] = await Promise.all([
      Item.find({ _id: { $in: itemIds }, companyId, isActive: true })
        .select('name price vatPct')
        .lean(),
      Tax.find({ companyId, isActive: true }).distinct('rate'),
    ]);
    const itemById = new Map(items.map((i) => [String(i._id), i]));
    lines = input.lines.map((l, i) => {
      const item = l.itemId ? itemById.get(l.itemId) : null;
      if (l.itemId && !item) fields[`lines.${i}.itemId`] = 'Item not found';
      const vatPct = l.vatPct ?? item?.vatPct;
      if (vatPct === undefined) fields[`lines.${i}.vatPct`] = 'Required';
      else if (!rates.includes(vatPct)) {
        fields[`lines.${i}.vatPct`] = `VAT must be one of: ${rates.sort().join('%, ')}%`;
      }
      return {
        ...(l.itemId ? { itemId: l.itemId } : {}),
        description: l.description ?? item?.name,
        qty: l.qty,
        rate: l.rate ?? item?.price,
        discountPct: l.discountPct ?? 0,
        vatPct,
      };
    });
  }

  if (input.type === 'JV') {
    const accountIds = input.lines.map((l) => l.accountId).filter(Boolean);
    const partyIds = input.lines.map((l) => l.partyId).filter(Boolean);
    const [accounts, parties] = await Promise.all([
      Account.find({ _id: { $in: accountIds }, companyId, isActive: true })
        .select('partyType')
        .lean(),
      Party.find({ _id: { $in: partyIds }, companyId, isActive: true })
        .select('type')
        .lean(),
    ]);
    const accountById = new Map(accounts.map((a) => [String(a._id), a]));
    const partyById = new Map(parties.map((p) => [String(p._id), p]));
    lines = input.lines.map((l, i) => {
      const account = accountById.get(l.accountId);
      if (!account) fields[`lines.${i}.accountId`] = 'Account not found';
      else if (account.partyType) {
        // Customers / Suppliers rows must say which party, or party balances break
        const party = l.partyId && partyById.get(l.partyId);
        if (!party || party.type !== account.partyType) {
          fields[`lines.${i}.partyId`] = `Choose a ${account.partyType}`;
        }
      } else if (l.partyId) {
        fields[`lines.${i}.partyId`] = 'Only the Customers / Suppliers accounts take a party';
      }
      return {
        accountId: l.accountId,
        ...(l.partyId ? { partyId: l.partyId } : {}),
        debit: l.debit ?? 0,
        credit: l.credit ?? 0,
        ...(l.narration ? { narration: l.narration } : {}),
      };
    });
  }

  if (Object.keys(fields).length > 0) {
    throw AppError.unprocessable(
      'Some fields refer to records that cannot be used',
      fields,
      'INVALID_REFERENCE',
    );
  }
  return lines;
}

// scope + the voucher fields to store + the ledger rows it will post
export async function prepareVoucher(user, input) {
  const scope = await loadScope(user, input.date);
  const lines = await resolveReferences(user, input);
  const accounts = await systemAccounts(user.companyId);
  const computed = computeVoucher({ type: input.type, lines, amount: input.amount });
  const data = {
    type: input.type,
    date: scope.date,
    partyId: input.partyId,
    cashBankAccountId: input.cashBankAccountId,
    againstInvoiceId: input.againstInvoiceId,
    reference: input.reference,
    narration: input.narration,
    lines: computed.lines,
    totals: computed.totals,
  };
  const rows = buildLedgerRows({ ...data, lines: computed.lines }, accounts);
  return { scope: { ...scope, type: input.type }, data, rows };
}

// A stored draft back into the shape the API accepts, so posting re-runs every check.
export function draftToInput(draft) {
  const str = (v) => (v == null ? undefined : String(v));
  const input = {
    type: draft.type,
    date: isoFromDate(draft.date),
    partyId: str(draft.partyId),
    cashBankAccountId: str(draft.cashBankAccountId),
    againstInvoiceId: str(draft.againstInvoiceId),
    reference: draft.reference,
    narration: draft.narration,
  };
  if (CASH_TYPES.includes(draft.type)) input.amount = draft.totals.total;
  input.lines = draft.lines.map((l) =>
    draft.type === 'JV'
      ? {
          accountId: str(l.accountId),
          partyId: str(l.partyId),
          debit: l.debit,
          credit: l.credit,
          narration: l.narration,
        }
      : {
          itemId: str(l.itemId),
          description: l.description,
          qty: l.qty,
          rate: l.rate,
          discountPct: l.discountPct,
          vatPct: l.vatPct,
        },
  );
  return input;
}
