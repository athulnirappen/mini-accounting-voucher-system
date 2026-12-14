import { asyncHandler } from '../../utils/asyncHandler.js';
import * as parties from './party.service.js';

export const list = asyncHandler(async (req, res) =>
  res.json(await parties.listParties(req.user, req.valid.query)),
);
export const getOne = asyncHandler(async (req, res) =>
  res.json(await parties.getParty(req.user, req.valid.params.id)),
);
export const create = asyncHandler(async (req, res) =>
  res.status(201).json(await parties.createParty(req.user, req.body)),
);
export const update = asyncHandler(async (req, res) =>
  res.json(await parties.updateParty(req.user, req.valid.params.id, req.body)),
);
