import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import { idParamsSchema } from '../vouchers/voucher.schema.js';
import * as c from './company.controller.js';
import {
  branchCreateSchema,
  branchUpdateSchema,
  fyCreateSchema,
  fyUpdateSchema,
  lockDateBodySchema,
} from './company.schema.js';

export const companyRoutes = Router();
companyRoutes.get('/', ...guard('master.view'), c.getCompany);
companyRoutes.patch(
  '/lock-date',
  ...guard('master.manage'),
  validate({ body: lockDateBodySchema }),
  c.setLockDate,
);

export const branchRoutes = Router();
branchRoutes.get('/', ...guard('master.view'), c.listBranches);
branchRoutes.post(
  '/',
  ...guard('master.manage'),
  validate({ body: branchCreateSchema }),
  c.createBranch,
);
branchRoutes.patch(
  '/:id',
  ...guard('master.manage'),
  validate({ params: idParamsSchema, body: branchUpdateSchema }),
  c.updateBranch,
);

export const financialYearRoutes = Router();
financialYearRoutes.get('/', ...guard('master.view'), c.listFinancialYears);
financialYearRoutes.post(
  '/',
  ...guard('master.manage'),
  validate({ body: fyCreateSchema }),
  c.createFinancialYear,
);
financialYearRoutes.patch(
  '/:id',
  ...guard('master.manage'),
  validate({ params: idParamsSchema, body: fyUpdateSchema }),
  c.updateFinancialYear,
);
