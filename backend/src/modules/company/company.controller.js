import { asyncHandler } from '../../utils/asyncHandler.js';
import * as company from './company.service.js';

export const getCompany = asyncHandler(async (req, res) =>
  res.json(await company.getCompany(req.user)),
);
export const setLockDate = asyncHandler(async (req, res) =>
  res.json(await company.setLockDate(req.user, req.body)),
);
export const listBranches = asyncHandler(async (req, res) =>
  res.json(await company.listBranches(req.user)),
);
export const createBranch = asyncHandler(async (req, res) =>
  res.status(201).json(await company.createBranch(req.user, req.body)),
);
export const updateBranch = asyncHandler(async (req, res) =>
  res.json(await company.updateBranch(req.user, req.valid.params.id, req.body)),
);
export const listFinancialYears = asyncHandler(async (req, res) =>
  res.json(await company.listFinancialYears(req.user)),
);
export const createFinancialYear = asyncHandler(async (req, res) =>
  res.status(201).json(await company.createFinancialYear(req.user, req.body)),
);
export const updateFinancialYear = asyncHandler(async (req, res) =>
  res.json(await company.updateFinancialYear(req.user, req.valid.params.id, req.body)),
);
