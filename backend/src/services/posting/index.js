// The posting engine: pure functions, no DB, no req.
//   computeLine / computeVoucher  -> server-side amounts for a voucher
//   buildLedgerRows               -> the double-entry rows it posts (always balanced)
//   assertBalanced                -> the last check before anything is written
//   reverseRows                   -> the rows Cancel adds
// Accounts are passed in as { SYSTEM_KEY: accountId }, so the engine never looks up names.

import { AppError } from '../../utils/AppError.js';
import { fromMinor, mulQtyRate, percentOf, sumMinor } from '../../utils/money.js';

export const ITEM_TYPES = ['SI', 'PI', 'CN', 'DN'];
export const CASH_TYPES = ['RV', 'PV'];

const invalid = (message, fields = {}, code = 'INVALID_VOUCHER') =>
  AppError.unprocessable(message, fields, code);

// ---- amounts ------------------------------------------------------------------------

// One item line. Every step is rounded half-up to a whole fil, as the brief requires:
// amount = qty x rate, discount = amount x disc%, net = amount - discount,
// VAT = net x VAT%, total = net + VAT.
export function computeLine({ qty, rate, discountPct = 0, vatPct = 0, ...rest }) {
  const amount = mulQtyRate(qty, rate);
  const discount = percentOf(amount, discountPct);
  const net = amount - discount; // integers, discount <= amount
  const vat = percentOf(net, vatPct);
  const total = sumMinor([net, vat]);
  return { ...rest, qty, rate, discountPct, vatPct, amount, discount, net, vat, total };
}

const zeroTotals = { gross: 0, discount: 0, net: 0, vat: 0, roundOff: 0, total: 0 };

function computeJournalLines(lines) {
  if (lines.length < 2) {
    throw invalid('A journal needs at least two lines', { lines: 'At least two lines' });
  }
  const fields = {};
  const clean = lines.map((l, i) => {
    const debit = l.debit ?? 0;
    const credit = l.credit ?? 0;
    if (!l.accountId) fields[`lines.${i}.accountId`] = 'Choose an account';
    if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit) || debit < 0 || credit < 0) {
      fields[`lines.${i}.debit`] = 'Amounts must be zero or more';
    } else if (debit > 0 === credit > 0) {
      fields[`lines.${i}.debit`] = 'Enter either a debit or a credit';
    }
    return {
      accountId: l.accountId,
      ...(l.partyId ? { partyId: l.partyId } : {}),
      debit,
      credit,
      ...(l.narration ? { narration: l.narration } : {}),
    };
  });
  if (Object.keys(fields).length > 0) throw invalid('Some journal lines are invalid', fields);
  return clean;
}

// Returns { lines, totals } computed by the server. Client amounts are never trusted.
export function computeVoucher({ type, lines = [], amount }) {
  if (ITEM_TYPES.includes(type)) {
    if (lines.length === 0)
      throw invalid('Add at least one line', { lines: 'Required' }, 'NO_LINES');
    const computed = lines.map(computeLine);
    const sum = (key) => sumMinor(computed.map((l) => l[key]));
    const total = sum('total');
    const net = sum('net');
    const vat = sum('vat');
    return {
      lines: computed,
      totals: {
        gross: sum('amount'),
        discount: sum('discount'),
        net,
        vat,
        // Sum of rounded line totals vs. sum of rounded net + VAT. Lines are rounded
        // first, so this is 0; it is kept so invoice-level rounding can post here.
        roundOff: total - sumMinor([net, vat]),
        total,
      },
    };
  }

  if (CASH_TYPES.includes(type)) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw invalid('Enter an amount above zero', { amount: 'Must be above zero' });
    }
    return { lines: [], totals: { ...zeroTotals, gross: amount, net: amount, total: amount } };
  }

  if (type === 'JV') {
    const clean = computeJournalLines(lines);
    const debit = sumMinor(clean.map((l) => l.debit));
    const credit = sumMinor(clean.map((l) => l.credit));
    if (debit !== credit) {
      throw invalid(
        `Debits (${fromMinor(debit)}) and credits (${fromMinor(credit)}) must be equal`,
        { lines: 'Not balanced' },
        'UNBALANCED',
      );
    }
    return { lines: clean, totals: { ...zeroTotals, total: debit } };
  }

  throw invalid(`Unknown voucher type ${type}`, { type: 'Unknown' });
}

// ---- ledger rows --------------------------------------------------------------------

// Where each amount of an item voucher goes. CN / DN are the mirror of SI / PI, through
// the Sales Returns / Purchase Returns contra accounts (see README).
const ITEM_RULES = {
  SI: { party: ['CUSTOMERS', 'Dr'], net: ['SALES', 'Cr'], vat: ['VAT_OUTPUT', 'Cr'] },
  PI: { party: ['SUPPLIERS', 'Cr'], net: ['PURCHASES', 'Dr'], vat: ['VAT_INPUT', 'Dr'] },
  CN: { party: ['CUSTOMERS', 'Cr'], net: ['SALES_RETURNS', 'Dr'], vat: ['VAT_OUTPUT', 'Dr'] },
  DN: { party: ['SUPPLIERS', 'Dr'], net: ['PURCHASE_RETURNS', 'Cr'], vat: ['VAT_INPUT', 'Cr'] },
};
const opposite = (side) => (side === 'Dr' ? 'Cr' : 'Dr');

function accountFor(accounts, key) {
  const id = accounts[key];
  if (!id) throw new AppError(500, 'ACCOUNT_MISSING', `System account ${key} is not set up`);
  return id;
}

// A row with the amount on the given side. Zero gives no row; a negative amount flips side.
function row(accountId, side, amount, partyId) {
  if (amount === 0) return null;
  const s = amount < 0 ? opposite(side) : side;
  const abs = Math.abs(amount);
  return {
    accountId,
    ...(partyId ? { partyId } : {}),
    debit: s === 'Dr' ? abs : 0,
    credit: s === 'Cr' ? abs : 0,
  };
}

export function buildLedgerRows({ type, partyId, cashBankAccountId, lines, totals }, accounts) {
  let rows;

  if (ITEM_TYPES.includes(type)) {
    if (!partyId) throw invalid('Choose a party', { partyId: 'Required' }, 'PARTY_REQUIRED');
    const rule = ITEM_RULES[type];
    const [partyKey, partySide] = rule.party;
    rows = [
      row(accountFor(accounts, partyKey), partySide, totals.total, partyId),
      row(accountFor(accounts, rule.net[0]), rule.net[1], totals.net),
      row(accountFor(accounts, rule.vat[0]), rule.vat[1], totals.vat),
      // Round off sits opposite the party, like net and VAT
      row(accountFor(accounts, 'ROUND_OFF'), opposite(partySide), totals.roundOff ?? 0),
    ];
  } else if (CASH_TYPES.includes(type)) {
    if (!partyId) throw invalid('Choose a party', { partyId: 'Required' }, 'PARTY_REQUIRED');
    if (!cashBankAccountId) {
      throw invalid('Choose a cash or bank account', { cashBankAccountId: 'Required' });
    }
    rows =
      type === 'RV'
        ? [
            row(cashBankAccountId, 'Dr', totals.total),
            row(accountFor(accounts, 'CUSTOMERS'), 'Cr', totals.total, partyId),
          ]
        : [
            row(accountFor(accounts, 'SUPPLIERS'), 'Dr', totals.total, partyId),
            row(cashBankAccountId, 'Cr', totals.total),
          ];
  } else if (type === 'JV') {
    rows = lines.map((l) => ({ ...l }));
  } else {
    throw invalid(`Unknown voucher type ${type}`, { type: 'Unknown' });
  }

  // Debits first, then credits, keeping the order above (readable on the voucher page)
  rows = rows.filter(Boolean);
  rows = [...rows.filter((r) => r.debit > 0), ...rows.filter((r) => r.credit > 0)];
  assertBalanced(rows);
  return rows;
}

// The last gate before a write: no rows, a bad row, or Dr != Cr -> 422, nothing saved.
export function assertBalanced(rows) {
  if (rows.length === 0) throw invalid('This voucher posts nothing', {}, 'NO_LEDGER_ROWS');
  for (const r of rows) {
    const ok =
      Number.isSafeInteger(r.debit) &&
      Number.isSafeInteger(r.credit) &&
      r.debit >= 0 &&
      r.credit >= 0 &&
      r.debit > 0 !== r.credit > 0;
    if (!ok) throw invalid('A ledger row is invalid', {}, 'INVALID_LEDGER_ROW');
  }
  const debit = sumMinor(rows.map((r) => r.debit));
  const credit = sumMinor(rows.map((r) => r.credit));
  if (debit !== credit) {
    throw invalid(
      `Debits (${fromMinor(debit)}) and credits (${fromMinor(credit)}) must be equal`,
      {},
      'UNBALANCED',
    );
  }
}

// Cancel: the same rows with debit and credit swapped. Original + reversal = zero.
export const reverseRows = (rows) =>
  rows.map((r) => ({ ...r, debit: r.credit, credit: r.debit, isReversal: true }));
