import { asyncHandler } from '../../utils/asyncHandler.js';
import * as users from './user.service.js';

export const list = asyncHandler(async (req, res) =>
  res.json(await users.listUsers(req.user, req.valid.query)),
);
export const create = asyncHandler(async (req, res) =>
  res.status(201).json(await users.createUser(req.user, req.body)),
);
export const update = asyncHandler(async (req, res) =>
  res.json(await users.updateUser(req.user, req.valid.params.id, req.body)),
);
export const setBranchRoles = asyncHandler(async (req, res) =>
  res.json(await users.setBranchRoles(req.user, req.valid.params.id, req.body)),
);
