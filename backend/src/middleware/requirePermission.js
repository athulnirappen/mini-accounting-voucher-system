import { Role } from '../modules/roles/role.model.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// Loads the permissions of the user's role in the CURRENT branch (once per request).
export async function loadPermissions(req) {
  if (!req.permissions) {
    const role = await Role.findOne({ _id: req.user.roleId, companyId: req.user.companyId })
      .select('permissions')
      .lean();
    req.permissions = role?.permissions ?? [];
  }
  return req.permissions;
}

// requirePermission('voucher.create', ...): the user needs every listed permission.
// Checks permission keys, never role names. Use after authenticate.
export function requirePermission(...required) {
  if (required.length === 0) throw new Error('requirePermission() needs at least one key');
  return asyncHandler(async (req, _res, next) => {
    const permissions = await loadPermissions(req);
    const missing = required.filter((p) => !permissions.includes(p));
    if (missing.length > 0) {
      throw AppError.forbidden(`You do not have permission: ${missing.join(', ')}`);
    }
    next();
  });
}

// Checks the permissions only when predicate(req) is true, e.g. posting needs voucher.post
// but saving a draft does not. Runs before validate(), so it reads the raw body.
export function requirePermissionWhen(predicate, ...required) {
  const check = requirePermission(...required);
  return (req, res, next) => (predicate(req) ? check(req, res, next) : next());
}
