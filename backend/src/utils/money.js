import Decimal from 'decimal.js';

// All money in this app is an integer number of minor units (fils): 1566.83 AED = 156683.
// Multiplication and division go through decimal.js and are rounded HALF-UP to a whole
// minor unit (= 2 decimals). ROUND_HALF_UP in decimal.js rounds .5 away from zero,
// so 2.5 -> 3 and -2.5 -> -3 (not banker's rounding, which would give 2).
const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

function assertMinor(value, label = 'amount') {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${label} must be a safe integer in minor units, got ${value}`);
  }
  return value;
}

const toInteger = (decimal) => assertMinor(decimal.toDecimalPlaces(0).toNumber());

// "125.50" or 125.5 (major units) -> 12550. Use String(): never let a float do the maths.
export const toMinor = (major) => toInteger(new D(String(major)).times(100));

// 156683 -> "1566.83" (for display, CSV and tests)
export const fromMinor = (minor) => new D(assertMinor(minor)).div(100).toFixed(2);

// pct % of an amount, e.g. VAT 5% of 119225 -> 5961 (5961.25 rounded half-up)
export const percentOf = (minor, pct) =>
  toInteger(new D(assertMinor(minor)).times(String(pct)).div(100));

// qty x rate, where qty may have decimals (up to 3) and rate is in minor units
export const mulQtyRate = (qty, rateMinor) =>
  toInteger(new D(String(qty)).times(assertMinor(rateMinor)));

// Sum of integer amounts. Integer addition is exact below 2^53; the check guards that.
export const sumMinor = (values) =>
  values.reduce((acc, v) => assertMinor(acc + assertMinor(v), 'sum'), 0);

// a - b on integer minor units (e.g. debit - credit = balance)
export const subMinor = (a, b) => assertMinor(assertMinor(a) - assertMinor(b), 'difference');
