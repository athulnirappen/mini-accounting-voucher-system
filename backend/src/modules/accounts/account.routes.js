import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../vouchers/voucher.schema.js';
import * as c from './account.controller.js';
import {
  accountCreateSchema,
  accountListQuerySchema,
  accountUpdateSchema,
} from './account.schema.js';

// Masters are company-wide: every branch reads and uses the same records.
export const accountRoutes = Router();
accountRoutes.get(
  '/',
  ...guard('master.view'),
  validate({ query: accountListQuerySchema }),
  c.list,
);
accountRoutes.get('/:id', ...guard('master.view'), validate({ params: idParamsSchema }), c.getOne);
accountRoutes.post(
  '/',
  ...guard('master.manage'),
  validate({ body: accountCreateSchema }),
  c.create,
);
accountRoutes.patch(
  '/:id',
  ...guard('master.manage'),
  validate({ params: idParamsSchema, body: accountUpdateSchema }),
  c.update,
);
