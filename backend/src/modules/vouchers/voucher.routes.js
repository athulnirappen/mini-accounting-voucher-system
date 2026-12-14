import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requirePermission, requirePermissionWhen } from '../../middleware/requirePermission.js';
import { validate } from '../../middleware/validate.js';
import * as vouchers from './voucher.controller.js';
import {
  cancelBodySchema,
  idParamsSchema,
  listQuerySchema,
  nextNumberQuerySchema,
  voucherBodySchema,
} from './voucher.schema.js';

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
voucherRoutes.put(
  '/:id',
  requirePermission('voucher.edit'),
  validate({ params: idParamsSchema, body: voucherBodySchema }),
  vouchers.edit,
);
voucherRoutes.post(
  '/:id/cancel',
  requirePermission('voucher.cancel'),
  validate({ params: idParamsSchema, body: cancelBodySchema }),
  vouchers.cancel,
);
voucherRoutes.delete(
  '/:id',
  requirePermission('voucher.delete'),
  validate({ params: idParamsSchema }),
  vouchers.remove,
);
// Read routes. '/:id' is registered after '/next-number' so that path is not taken as an id.
voucherRoutes.get(
  '/',
  requirePermission('voucher.view'),
  validate({ query: listQuerySchema }),
  vouchers.list,
);
voucherRoutes.get(
  '/:id',
  requirePermission('voucher.view'),
  validate({ params: idParamsSchema }),
  vouchers.getOne,
);
voucherRoutes.get(
  '/:id/history',
  requirePermission('voucher.view'),
  validate({ params: idParamsSchema }),
  vouchers.history,
);
