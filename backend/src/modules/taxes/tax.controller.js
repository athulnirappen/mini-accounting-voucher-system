import { asyncHandler } from '../../utils/asyncHandler.js';
import * as taxes from './tax.service.js';

export const list = asyncHandler(async (req, res) => res.json(await taxes.listTaxes(req.user)));
export const create = asyncHandler(async (req, res) =>
  res.status(201).json(await taxes.createTax(req.user, req.body)),
);
