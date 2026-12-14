import { PERMISSIONS } from '../../config/constants.js';
import { Role } from './role.model.js';
import { AppError } from '../../utils/AppError.js';

// For the tick grid: rows = modules, columns = actions
export function permissionCatalog() {
  const modules = [];
  for (const key of PERMISSIONS) {
    const [module, action] = key.split('.');
    let row = modules.find((m) => m.module === module);
    if (!row) modules.push((row = { module, actions: [] }));
    row.actions.push(action);
  }
  return { keys: PERMISSIONS, modules };
}

export const listRoles = async (user) => ({
  data: await Role.find({ companyId: user.companyId })
    .select('name permissions')
    .sort({ name: 1 })
    .lean(),
});

// Saved from the tick grid. Takes effect on the next request (permissions are read from
// the DB per request). The admin cannot remove user.manage from the role they are using.
export async function setPermissions(user, roleId, { permissions }) {
  const role = await Role.findOne({ _id: roleId, companyId: user.companyId }).lean();
  if (!role) throw AppError.notFound('Role not found');
  if (String(role._id) === String(user.roleId) && !permissions.includes('user.manage')) {
    throw AppError.conflict(
      'You cannot remove user.manage from the role you are using; you would lock yourself out',
      { permissions: 'Keep user.manage' },
      'SELF_LOCKOUT',
    );
  }
  const chosen = new Set(permissions);
  return Role.findOneAndUpdate(
    { _id: roleId, companyId: user.companyId },
    { permissions: PERMISSIONS.filter((p) => chosen.has(p)) }, // stable order, no duplicates
    { returnDocument: 'after', lean: true },
  ).select('name permissions');
}
