import Decimal from 'decimal.js';
import { z } from 'zod';

const maxDecimals = (n) => (v) => new Decimal(String(v)).decimalPlaces() <= n;

// A MongoDB ObjectId as a 24-char hex string
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

// Money in the API is an integer number of fils: 12550 = 125.50. A float is rejected,
// so the server never has to guess how a client rounded.
export const minorAmount = z
  .number()
  .int('Amounts are whole fils (e.g. 12550 = 125.50)')
  .min(0, 'Must be zero or more')
  .max(1e13, 'Too large');

export const quantity = z
  .number()
  .positive('Must be above zero')
  .max(1e9, 'Too large')
  .refine(maxDecimals(3), 'At most 3 decimals');

export const percent = z
  .number()
  .min(0, 'Must be 0 to 100')
  .max(100, 'Must be 0 to 100')
  .refine(maxDecimals(2), 'At most 2 decimals');

// Calendar date, YYYY-MM-DD. Stored as 00:00 UTC of that day.
export const isoDate = z.iso.date('Use YYYY-MM-DD');
export const dateFromIso = (iso) => new Date(`${iso}T00:00:00.000Z`);
export const isoFromDate = (date) => date.toISOString().slice(0, 10);

// ?page=&limit=&search= for master lists
export const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  search: z.string().trim().max(100).optional(),
};

// ?flag=true|false
export const queryBoolean = z.enum(['true', 'false']).transform((v) => v === 'true');

export const name = z.string().trim().min(1, 'Required').max(150);
export const code = z.string().trim().min(1, 'Required').max(30);

// End of a calendar day, for the last day of a financial year
export const endOfDayFromIso = (iso) => new Date(`${iso}T23:59:59.999Z`);
