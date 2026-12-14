import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../vouchers/voucher.schema.js';
import * as c from './party.controller.js';
import { partyCreateSchema, partyListQuerySchema, partyUpdateSchema } from './party.schema.js';

// Masters are company-wide: every branch reads and uses the same records.
export const partyRoutes = Router();
partyRoutes.get('/', ...guard('master.view'), validate({ query: partyListQuerySchema }), c.list);
partyRoutes.get('/:id', ...guard('master.view'), validate({ params: idParamsSchema }), c.getOne);
partyRoutes.post('/', ...guard('master.manage'), validate({ body: partyCreateSchema }), c.create);
partyRoutes.patch(
  '/:id',
  ...guard('master.manage'),
  validate({ params: idParamsSchema, body: partyUpdateSchema }),
  c.update,
);
