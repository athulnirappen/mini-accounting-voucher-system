// Reusable Mongoose field definitions.

const minorUnits = {
  validator: (v) => v == null || Number.isSafeInteger(v),
  message: '{PATH} must be an integer amount in minor units (fils), got {VALUE}',
};

// A money amount in minor units (1 AED = 100 fils). Integers only: never a float.
// Signed (e.g. round off can be negative).
export const money = (extra = {}) => ({ type: Number, default: 0, validate: minorUnits, ...extra });

// Same, but never below zero (line amounts, debit, credit, credit limit).
export const nonNegativeMoney = (extra = {}) => money({ min: 0, ...extra });

export const objectIdRef = (ref, extra = {}) => ({
  type: 'ObjectId',
  ref,
  ...extra,
});
