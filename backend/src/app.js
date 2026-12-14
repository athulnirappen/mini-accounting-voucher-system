import express from 'express';
import { dbStatus } from './config/db.js';

// Builds the Express app without starting it, so tests can import it with Supertest.
export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, db: dbStatus() });
  });

  return app;
}
