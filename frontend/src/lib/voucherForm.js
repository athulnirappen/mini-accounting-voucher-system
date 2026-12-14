// Pure helpers for the voucher form: default values, the request body, edit loading.
// Quantities and percents are kept as typed strings in the form; money is in fils.

export const VOUCHER_TYPES = [
  { code: 'SI', label: 'Sales Invoice' },
  { code: 'PI', label: 'Purchase Invoice' },
  { code: 'RV', label: 'Receipt' },
  { code: 'PV', label: 'Payment' },
  { code: 'JV', label: 'Journal' },
  { code: 'CN', label: 'Credit Note' },
  { code: 'DN', label: 'Debit Note' },
];
export const typeLabel = (code) => VOUCHER_TYPES.find((t) => t.code === code)?.label ?? code;

export function voucherKind(type) {
  if (['SI', 'PI', 'CN', 'DN'].includes(type)) return 'item';
  if (type === 'RV' || type === 'PV') return 'cash';
  return 'journal';
}

export function partyTypeFor(type) {
  if (['SI', 'CN', 'RV'].includes(type)) return 'customer';
  if (['PI', 'DN', 'PV'].includes(type)) return 'supplier';
  return null;
}

export function emptyLine(kind) {
  if (kind === 'journal') {
    return { accountId: '', partyId: '', debit: null, credit: null, narration: '' };
  }
  return { itemId: '', description: '', qty: '', rate: null, discountPct: '', vatPct: '' };
}

export function emptyForm(type, date) {
  const kind = voucherKind(type);
  return {
    type,
    date,
    partyId: '',
    cashBankAccountId: '',
    amount: null,
    reference: '',
    narration: '',
    lines:
      kind === 'cash'
        ? []
        : kind === 'journal'
          ? [emptyLine(kind), emptyLine(kind)]
          : [emptyLine(kind)],
  };
}

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const number = (v) => {
  if (v === '' || v === null || v === undefined) return undefined;
  const n = Number(String(v).replaceAll(',', ''));
  return Number.isFinite(n) ? n : undefined;
};
// Drops undefined and '' so only filled fields are sent
const compact = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== ''));

const blankItemLine = (l) =>
  !l.itemId && !text(l.description) && number(l.qty) === undefined && number(l.rate) === undefined;
const blankJournalLine = (l) =>
  !l.accountId && number(l.debit) === undefined && number(l.credit) === undefined;

// The body for POST /vouchers (and PUT). Only fields the server accepts; it computes
// every amount itself and assigns the number.
export function toRequestBody(values, saveAs) {
  const kind = voucherKind(values.type);
  const base = compact({
    type: values.type,
    date: values.date,
    partyId: kind === 'journal' ? undefined : values.partyId || undefined,
    reference: text(values.reference),
    narration: text(values.narration),
    saveAs,
  });
  if (kind === 'cash') {
    return {
      ...base,
      ...compact({
        cashBankAccountId: values.cashBankAccountId || undefined,
        amount: number(values.amount),
      }),
      lines: [],
    };
  }
  if (kind === 'journal') {
    return {
      ...base,
      lines: values.lines
        .filter((l) => !blankJournalLine(l))
        .map((l) =>
          compact({
            accountId: l.accountId || undefined,
            partyId: l.partyId || undefined,
            debit: number(l.debit) || undefined,
            credit: number(l.credit) || undefined,
            narration: text(l.narration),
          }),
        ),
    };
  }
  return {
    ...base,
    lines: values.lines
      .filter((l) => !blankItemLine(l))
      .map((l) =>
        compact({
          itemId: l.itemId || undefined,
          description: text(l.description),
          qty: number(l.qty),
          rate: number(l.rate),
          discountPct: number(l.discountPct),
          vatPct: number(l.vatPct),
        }),
      ),
  };
}

const str = (v) => (v === null || v === undefined ? '' : String(v));

// A saved voucher (GET /vouchers/:id) -> form values, for edit and copy
export function formFromVoucher(v) {
  const kind = voucherKind(v.type);
  return {
    type: v.type,
    date: String(v.date).slice(0, 10),
    partyId: str(v.partyId),
    cashBankAccountId: str(v.cashBankAccountId),
    amount: kind === 'cash' ? (v.totals?.total ?? v.amount ?? null) : null,
    reference: str(v.reference),
    narration: str(v.narration),
    lines:
      kind === 'cash'
        ? []
        : (v.lines ?? []).map((l) =>
            kind === 'journal'
              ? {
                  accountId: str(l.accountId),
                  partyId: str(l.partyId),
                  debit: l.debit || null,
                  credit: l.credit || null,
                  narration: str(l.narration),
                }
              : {
                  itemId: str(l.itemId),
                  description: str(l.description),
                  qty: str(l.qty),
                  rate: l.rate ?? null,
                  discountPct: str(l.discountPct || ''),
                  vatPct: str(l.vatPct),
                },
          ),
  };
}

// Today in the user's time zone, as YYYY-MM-DD
export const todayIso = () => new Date().toLocaleDateString('en-CA');

// No double save: the same body is always sent with the same Idempotency-Key, so a
// double click, Ctrl+S twice or a retry after a timeout is replayed by the server instead
// of saved twice. A changed body is a new save and gets a new key.
export function createKeyKeeper(newKey = () => crypto.randomUUID()) {
  let lastBody = null;
  let key = null;
  return {
    keyFor(body) {
      const text = JSON.stringify(body);
      if (text !== lastBody) {
        lastBody = text;
        key = newKey();
      }
      return key;
    },
    reset() {
      lastBody = null;
      key = null;
    },
  };
}

// Ask the server for the Dr / Cr preview only once the voucher could be posted.
export function previewReady(body) {
  const kind = voucherKind(body.type);
  const lines = body.lines ?? [];
  if (kind === 'item') {
    return (
      Boolean(body.partyId) &&
      lines.length > 0 &&
      lines.every((l) => l.qty > 0 && (l.itemId || l.rate !== undefined))
    );
  }
  if (kind === 'cash') return Boolean(body.partyId && body.cashBankAccountId && body.amount > 0);
  return lines.length >= 2 && lines.every((l) => l.accountId && (l.debit > 0 || l.credit > 0));
}
