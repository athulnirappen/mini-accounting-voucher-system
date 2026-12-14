import { asyncHandler } from '../../utils/asyncHandler.js';
import * as items from './item.service.js';

export const list = asyncHandler(async (req, res) =>
  res.json(await items.listItems(req.user, req.valid.query)),
);
export const getOne = asyncHandler(async (req, res) =>
  res.json(await items.getItem(req.user, req.valid.params.id)),
);
export const create = asyncHandler(async (req, res) =>
  res.status(201).json(await items.createItem(req.user, req.body)),
);
export const update = asyncHandler(async (req, res) =>
  res.json(await items.updateItem(req.user, req.valid.params.id, req.body)),
);
