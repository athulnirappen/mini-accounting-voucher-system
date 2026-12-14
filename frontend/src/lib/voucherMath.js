import { mulQtyRate, percentOf, subMinor, sumMinor } from './money.js';

// Live totals while the user types. The same steps and rounding as the server engine
// (backend/src/services/posting): a test compares the two on thousands of random lines.
// The server still recomputes everything on save; these numbers are only shown.

const num = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replaceAll(',', ''));
  return Number.isFinite(n) ? n : null;
};

// amount = qty x rate, discount = amount x disc%, net = amount - discount,
// VAT = net x VAT%, total = net + VAT; each step rounded half-up to a whole fil
export function computeLine(line) {
  const qty = num(line.qty);
  const rate = num(line.rate);
  if (qty === null || rate === null || qty <= 0 || rate < 0) {
    return { amount: 0, discount: 0, net: 0, vat: 0, total: 0, incomplete: true };
  }
  const amount = mulQtyRate(qty, rate);
  const discount = percentOf(amount, num(line.discountPct) ?? 0);
  const net = subMinor(amount, discount);
  const vat = percentOf(net, num(line.vatPct) ?? 0);
  return { amount, discount, net, vat, total: sumMinor([net, vat]), incomplete: false };
}

export function liveTotals(type, { lines = [], amount } = {}) {
  if (['SI', 'PI', 'CN', 'DN'].includes(type)) {
    const computed = lines.map(computeLine);
    const sum = (k) => sumMinor(computed.map((l) => l[k]));
    const net = sum('net');
    const vat = sum('vat');
    const total = sum('total');
    return {
      lines: computed,
      gross: sum('amount'),
      discount: sum('discount'),
      net,
      vat,
      roundOff: subMinor(total, sumMinor([net, vat])),
      total,
    };
  }
  if (type === 'RV' || type === 'PV') {
    const value = num(amount) ?? 0;
    return { total: value };
  }
  // JV
  const debit = sumMinor(lines.map((l) => num(l.debit) ?? 0));
  const credit = sumMinor(lines.map((l) => num(l.credit) ?? 0));
  return {
    debit,
    credit,
    difference: subMinor(debit, credit),
    balanced: debit === credit && debit > 0,
    total: debit,
  };
}
