import { z } from 'zod';
import { isoDate, objectId } from '../../utils/zodTypes.js';

// ?branch=all (needs report.allBranches) and ?format=csv|xlsx on every report
const common = {
  branch: z.enum(['all']).optional(),
  format: z.enum(['csv', 'xlsx']).optional(),
};
const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(100),
};
const rangeInOrder = (v, ctx) => {
  if (v.from && v.to && v.to < v.from) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'Must be on or after the from date' });
  }
};

export const statementQuerySchema = z
  .object({
    accountId: objectId.optional(),
    partyId: objectId.optional(),
    from: isoDate,
    to: isoDate,
    ...paging,
    ...common,
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.accountId) === Boolean(v.partyId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['accountId'],
        message: 'Choose an account or a party (one of them)',
      });
    }
    rangeInOrder(v, ctx);
  });

export const asOfQuerySchema = z.object({ asOf: isoDate.optional(), ...common });

export const dayBookQuerySchema = z
  .object({ from: isoDate, to: isoDate.optional(), ...paging, ...common })
  .superRefine(rangeInOrder);

export const rangeQuerySchema = z
  .object({ from: isoDate, to: isoDate, ...common })
  .superRefine(rangeInOrder);
