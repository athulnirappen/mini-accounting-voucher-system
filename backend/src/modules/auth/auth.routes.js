import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validate } from '../../middleware/validate.js';
import * as auth from './auth.controller.js';
import { loginSchema, switchBranchSchema } from './auth.schema.js';

// No requirePermission here: login / refresh / logout run before there is a session,
// and me / switch-branch are open to every logged-in user (membership is checked inside).
export const authRoutes = Router();

authRoutes.post('/login', validate({ body: loginSchema }), auth.login);
authRoutes.post('/refresh', auth.refresh);
authRoutes.post('/logout', auth.logout);
authRoutes.get('/me', authenticate, auth.me);
authRoutes.post(
  '/switch-branch',
  authenticate,
  validate({ body: switchBranchSchema }),
  auth.switchBranch,
);
