import { z } from 'zod';
import { ACCOUNT_GROUPS } from '../../config/constants.js';
import { code, name, pageQuery, queryBoolean } from '../../utils/zodTypes.js';

export const accountListQuerySchema = z.object({
  ...pageQuery,
  group: z.enum(ACCOUNT_GROUPS).optional(),
  isCashBank: queryBoolean.optional(),
  isActive: queryBoolean.optional(),
});
// No systemKey / partyType / isSystem: only the seed sets those
export const accountCreateSchema = z.object({
  code,
  name,
  group: z.enum(ACCOUNT_GROUPS),
  isCashBank: z.boolean().optional(),
});
export const accountUpdateSchema = accountCreateSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });
