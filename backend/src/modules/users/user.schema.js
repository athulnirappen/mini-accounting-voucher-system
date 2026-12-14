import { z } from 'zod';
import { name, objectId, pageQuery } from '../../utils/zodTypes.js';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
// bcrypt only uses the first 72 bytes of a password
const password = z.string().min(8, 'At least 8 characters').max(72);
const branchRoles = z
  .array(z.object({ branchId: objectId, roleId: objectId }))
  .max(50)
  .refine(
    (list) => new Set(list.map((b) => b.branchId)).size === list.length,
    'One role per branch',
  );

export const userListQuerySchema = z.object(pageQuery);
export const userCreateSchema = z.object({
  name,
  email,
  password,
  branchRoles: branchRoles.default([]),
  defaultBranchId: objectId.optional(),
});
export const userUpdateSchema = z.object({
  name: name.optional(),
  isActive: z.boolean().optional(),
  password: password.optional(),
});
export const branchRolesBodySchema = z.object({ branchRoles });
