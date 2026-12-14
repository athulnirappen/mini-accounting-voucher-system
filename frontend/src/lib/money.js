import Decimal from 'decimal.js';

// Same rules as backend/src/utils/money.js: money is an integer number of fils
// (1566.83 AED = 156683), maths goes through decimal.js, rounding is HALF-UP.
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export const MAX_MINOR = 1e13; // the API's limit for one amount

const toInteger = (d) => d.toDecimalPlaces(0).toNumber();

export const toMinor = (major) => toInteger(new D(String(major)).times(100));
export const fromMinor = (minor) => new D(minor).div(100).toFixed(2);

// 123456789 -> "1,234,567.89"
export function formatMinor(minor) {
  if (minor === null || minor === undefined || Number.isNaN(minor)) return '';
  const [whole, frac] = fromMinor(minor).split('.');
  const sign = whole.startsWith('-') ? '-' : '';
  const digits = sign ? whole.slice(1) : whole;
  return `${sign}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac}`;
}

// What a user typed -> { ok, minor } (minor is null for an empty box) or { ok: false, message }
export function parseMajor(text) {
  const clean = String(text ?? '')
    .trim()
    .replaceAll(',', '');
  if (clean === '') return { ok: true, minor: null };
  if (!/^\d*\.?\d*$/.test(clean) || clean === '.') {
    return { ok: false, message: 'Enter an amount, e.g. 1,234.50' };
  }
  if ((clean.split('.')[1] ?? '').length > 2) {
    return { ok: false, message: 'At most 2 decimals' };
  }
  const minor = toMinor(clean);
  if (minor > MAX_MINOR) return { ok: false, message: 'Too large' };
  return { ok: true, minor };
}

// qty x rate and pct % of an amount, rounded half-up to a whole fil (as the server does)
export const mulQtyRate = (qty, rateMinor) => toInteger(new D(String(qty)).times(rateMinor));
export const percentOf = (minor, pct) => toInteger(new D(minor).times(String(pct)).div(100));
export const sumMinor = (values) => values.reduce((acc, v) => acc + v, 0); // integers: exact
export const subMinor = (a, b) => a - b; // integers: exact

// A running balance (debit - credit) as accountants read it: 2,133.66 Dr / 5.00 Cr
export function formatBalance(minor) {
  if (minor === 0) return '0.00';
  return minor > 0 ? `${formatMinor(minor)} Dr` : `${formatMinor(-minor)} Cr`;
}
