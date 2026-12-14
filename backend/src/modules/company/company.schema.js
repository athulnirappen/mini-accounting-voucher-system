import { z } from 'zod';
import { isoDate, name } from '../../utils/zodTypes.js';

export const lockDateBodySchema = z.object({ lockDate: isoDate.nullable() });

export const branchCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/, '2 to 6 letters or digits'),
  name,
});
// No code: it is part of every voucher number of the branch
export const branchUpdateSchema = z.object({
  name: name.optional(),
  isActive: z.boolean().optional(),
});

export const fyCreateSchema = z
  .object({ name: z.string().trim().min(1).max(20), startDate: isoDate, endDate: isoDate })
  .refine((v) => v.endDate > v.startDate, {
    path: ['endDate'],
    message: 'Must be after the start date',
  });
export const fyUpdateSchema = z.object({ isClosed: z.boolean() });
