import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../vouchers/voucher.schema.js';
import * as c from './item.controller.js';
import { itemCreateSchema, itemListQuerySchema, itemUpdateSchema } from './item.schema.js';

// Masters are company-wide: every branch reads and uses the same records.
export const itemRoutes = Router();
itemRoutes.get('/', ...guard('master.view'), validate({ query: itemListQuerySchema }), c.list);
itemRoutes.get('/:id', ...guard('master.view'), validate({ params: idParamsSchema }), c.getOne);
itemRoutes.post('/', ...guard('master.manage'), validate({ body: itemCreateSchema }), c.create);
itemRoutes.patch(
  '/:id',
  ...guard('master.manage'),
  validate({ params: idParamsSchema, body: itemUpdateSchema }),
  c.update,
);
