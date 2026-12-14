import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../vouchers/voucher.schema.js';
import * as c from './role.controller.js';
import { permissionsBodySchema } from './role.schema.js';

export const roleRoutes = Router();
roleRoutes.get('/', ...guard('user.manage'), c.list);
roleRoutes.put(
  '/:id/permissions',
  ...guard('user.manage'),
  validate({ params: idParamsSchema, body: permissionsBodySchema }),
  c.setPermissions,
);

export const permissionRoutes = Router();
permissionRoutes.get('/', ...guard('user.manage'), c.catalog);
