import { z } from 'zod';
import { PARTY_TYPES } from '../../config/constants.js';
import { code, minorAmount, name, pageQuery, queryBoolean } from '../../utils/zodTypes.js';

export const partyListQuerySchema = z.object({
  ...pageQuery,
  type: z.enum(PARTY_TYPES).optional(),
  isActive: queryBoolean.optional(),
});
const details = {
  code,
  name,
  creditLimit: minorAmount.optional(), // fils
  phone: z.string().trim().max(30).optional(),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email())]).optional(),
  trn: z.string().trim().max(30).optional(),
};
export const partyCreateSchema = z.object({ type: z.enum(PARTY_TYPES), ...details });
// No type: a customer never becomes a supplier (its ledger rows sit on Customers)
export const partyUpdateSchema = z
  .object(details)
  .partial()
  .extend({ isActive: z.boolean().optional() });
