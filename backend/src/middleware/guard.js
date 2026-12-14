import { authenticate } from './authenticate.js';
import { requirePermission } from './requirePermission.js';

// authenticate + requirePermission in one: router.get('/', ...guard('master.view'), ...)
export const guard = (...permissions) => [authenticate, requirePermission(...permissions)];
