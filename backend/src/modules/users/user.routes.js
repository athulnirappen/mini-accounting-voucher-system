import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../vouchers/voucher.schema.js';
import * as c from './user.controller.js';
import {
  branchRolesBodySchema,
  userCreateSchema,
  userListQuerySchema,
  userUpdateSchema,
} from './user.schema.js';

export const userRoutes = Router();
userRoutes.get('/', ...guard('user.manage'), validate({ query: userListQuerySchema }), c.list);
userRoutes.post('/', ...guard('user.manage'), validate({ body: userCreateSchema }), c.create);
userRoutes.patch(
  '/:id',
  ...guard('user.manage'),
  validate({ params: idParamsSchema, body: userUpdateSchema }),
  c.update,
);
userRoutes.put(
  '/:id/branch-roles',
  ...guard('user.manage'),
  validate({ params: idParamsSchema, body: branchRolesBodySchema }),
  c.setBranchRoles,
);
