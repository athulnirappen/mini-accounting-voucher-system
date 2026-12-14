import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendExport } from './report.export.js';
import * as reports from './report.service.js';

// One handler per report: JSON for the screen, or a file when ?format=csv|xlsx
const handler = (name, build) =>
  asyncHandler(async (req, res) => {
    const q = req.valid.query;
    const report = await build(req.user, q);
    if (q.format) return sendExport(res, name, report, q);
    res.json(report);
  });

export const statement = handler('statement', reports.statement);
export const dayBook = handler('day-book', reports.dayBook);
export const trialBalance = handler('trial-balance', reports.trialBalance);
export const profitLoss = handler('profit-loss', reports.profitLoss);
export const balanceSheet = handler('balance-sheet', reports.balanceSheet);
