import cookieParser from 'cookie-parser';
import express from 'express';
import { dbStatus } from './config/db.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { authRoutes } from './modules/auth/auth.routes.js';

// Builds the Express app without starting it, so tests can import it with Supertest.
export function createApp() {
  const app = express();

  // Render and Vercel sit in front of the app; trust one proxy hop so req.ip is the client's IP
  app.set('trust proxy', 1);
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
