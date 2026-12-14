import cookieParser from 'cookie-parser';
import express from 'express';
import { dbStatus } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { voucherRoutes } from './modules/vouchers/voucher.routes.js';
import { accountRoutes } from './modules/accounts/account.routes.js';
import {
  branchRoutes,
  companyRoutes,
  financialYearRoutes,
} from './modules/company/company.routes.js';
import { itemRoutes } from './modules/items/item.routes.js';
import { partyRoutes } from './modules/parties/party.routes.js';
import { reportRoutes } from './modules/reports/report.routes.js';
import { permissionRoutes, roleRoutes } from './modules/roles/role.routes.js';
import { taxRoutes } from './modules/taxes/tax.routes.js';
import { userRoutes } from './modules/users/user.routes.js';

// Builds the Express app without starting it, so tests can import it with Supertest.
export function createApp({ trustProxyHops = env.trustProxyHops } = {}) {
  const app = express();

  // Number of proxy hops to trust, so req.ip (stored in the audit log) is the browser's IP
  app.set('trust proxy', trustProxyHops);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: dbStatus() });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/vouchers', voucherRoutes);
  app.use('/api/v1/company', companyRoutes);
  app.use('/api/v1/branches', branchRoutes);
  app.use('/api/v1/financial-years', financialYearRoutes);
  app.use('/api/v1/accounts', accountRoutes);
  app.use('/api/v1/parties', partyRoutes);
  app.use('/api/v1/items', itemRoutes);
  app.use('/api/v1/taxes', taxRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/roles', roleRoutes);
  app.use('/api/v1/permissions', permissionRoutes);
  app.use('/api/v1/reports', reportRoutes);

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
