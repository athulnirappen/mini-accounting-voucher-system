import { z } from 'zod';
import { objectId } from '../../utils/zodTypes.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
  password: z.string().min(1, 'Enter your password').max(200),
});

// The one place a branchId is read from a body: it is the branch the user ASKS for,
// and the service only accepts it after checking the user's membership.
export const switchBranchSchema = z.object({ branchId: objectId });
