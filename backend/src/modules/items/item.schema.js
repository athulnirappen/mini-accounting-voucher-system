import { z } from 'zod';
import {
  code,
  minorAmount,
  name,
  objectId,
  pageQuery,
  queryBoolean,
} from '../../utils/zodTypes.js';

export const itemListQuerySchema = z.object({ ...pageQuery, isActive: queryBoolean.optional() });
// No vatPct: it is always copied from the tax the item points to
export const itemCreateSchema = z.object({ code, name, price: minorAmount, taxId: objectId });
export const itemUpdateSchema = itemCreateSchema
  .partial()
  .extend({ isActive: z.boolean().optional() });
