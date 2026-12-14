import { asyncHandler } from '../../utils/asyncHandler.js';
import * as accounts from './account.service.js';

export const list = asyncHandler(async (req, res) =>
  res.json(await accounts.listAccounts(req.user, req.valid.query)),
);
export const getOne = asyncHandler(async (req, res) =>
  res.json(await accounts.getAccount(req.user, req.valid.params.id)),
);
export const create = asyncHandler(async (req, res) =>
  res.status(201).json(await accounts.createAccount(req.user, req.body)),
);
export const update = asyncHandler(async (req, res) =>
  res.json(await accounts.updateAccount(req.user, req.valid.params.id, req.body)),
);
