import { asyncHandler } from '../../utils/asyncHandler.js';
import * as roles from './role.service.js';

export const catalog = (_req, res) => res.json(roles.permissionCatalog());
export const list = asyncHandler(async (req, res) => res.json(await roles.listRoles(req.user)));
export const setPermissions = asyncHandler(async (req, res) =>
  res.json(await roles.setPermissions(req.user, req.valid.params.id, req.body)),
);
