import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requirePermission, requirePermissionWhen } from '../../middleware/requirePermission.js';
import { validate } from '../../middleware/validate.js';
import * as c from './report.controller.js';
import {
  asOfQuerySchema,
  dayBookQuerySchema,
  rangeQuerySchema,
  statementQuerySchema,
} from './report.schema.js';

export const reportRoutes = Router();
reportRoutes.use(
  authenticate,
  requirePermission('report.view'),
  requirePermissionWhen((req) => req.query.branch === 'all', 'report.allBranches'),
);
reportRoutes.get('/statement', validate({ query: statementQuerySchema }), c.statement);
reportRoutes.get('/day-book', validate({ query: dayBookQuerySchema }), c.dayBook);
reportRoutes.get('/trial-balance', validate({ query: asOfQuerySchema }), c.trialBalance);
reportRoutes.get('/profit-loss', validate({ query: rangeQuerySchema }), c.profitLoss);
reportRoutes.get('/balance-sheet', validate({ query: asOfQuerySchema }), c.balanceSheet);
