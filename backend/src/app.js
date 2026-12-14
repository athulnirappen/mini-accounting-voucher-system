import cookieParser from 'cookie-parser';
import express from 'express';
import { dbStatus } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';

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
  // Feature routers mount here under /api/v1

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}
