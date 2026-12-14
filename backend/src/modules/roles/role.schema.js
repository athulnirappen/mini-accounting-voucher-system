import { z } from 'zod';
import { PERMISSIONS } from '../../config/constants.js';

export const permissionsBodySchema = z.object({
  permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length * 2),
});
