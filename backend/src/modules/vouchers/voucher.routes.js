import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requirePermission, requirePermissionWhen } from '../../middleware/requirePermission.js';
import { validate } from '../../middleware/validate.js';
import * as vouchers from './voucher.controller.js';
import { idParamsSchema, nextNumberQuerySchema, voucherBodySchema } from './voucher.schema.js';

export const voucherRoutes = Router();
voucherRoutes.use(authenticate);

const postsOnSave = (req) => req.body?.saveAs !== 'draft';

voucherRoutes.get(
  '/next-number',
  requirePermission('voucher.create'),
  validate({ query: nextNumberQuerySchema }),
  vouchers.nextNumber,
);
voucherRoutes.post(
  '/preview',
  requirePermission('voucher.create'),
  validate({ body: voucherBodySchema }),
  vouchers.preview,
);
voucherRoutes.post(
  '/',
  requirePermission('voucher.create'),
  requirePermissionWhen(postsOnSave, 'voucher.post'),
  validate({ body: voucherBodySchema }),
  vouchers.create,
);
voucherRoutes.post(
  '/:id/post',
  requirePermission('voucher.post'),
  validate({ params: idParamsSchema }),
  vouchers.post,
);
