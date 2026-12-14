import { z } from 'zod';
import { VOUCHER_STATUSES, VOUCHER_TYPES } from '../../config/constants.js';
import { CASH_TYPES, ITEM_TYPES } from '../../services/posting/index.js';
import { isoDate, minorAmount, objectId, percent, quantity } from '../../utils/zodTypes.js';

// One line shape for every voucher type (see voucher.model.js). No computed amounts:
// amount / discount / net / vat / total are always computed by the server.
const lineInput = z.object({
  // item vouchers (SI, PI, CN, DN)
  itemId: objectId.optional(),
  description: z.string().trim().max(200).optional(),
  qty: quantity.optional(),
  rate: minorAmount.optional(), // defaults to the item price
  discountPct: percent.optional(),
  vatPct: percent.optional(), // defaults to the item's VAT %
  // journals (JV)
  accountId: objectId.optional(),
  partyId: objectId.optional(),
  debit: minorAmount.optional(),
  credit: minorAmount.optional(),
  narration: z.string().trim().max(200).optional(),
});

// No number, status, version, totals, companyId or branchId: z.object strips them.
export const voucherBodySchema = z
  .object({
    type: z.enum(VOUCHER_TYPES),
    date: isoDate,
    partyId: objectId.optional(),
    cashBankAccountId: objectId.optional(), // RV, PV
    againstInvoiceId: objectId.optional(), // RV only
    reference: z.string().trim().max(100).optional(),
    narration: z.string().trim().max(500).optional(),
    amount: minorAmount.optional(), // RV, PV
    lines: z.array(lineInput).max(200).default([]),
    saveAs: z.enum(['posted', 'draft']).default('posted'),
  })
  .superRefine((v, ctx) => {
    const need = (path, message = 'Required') => ctx.addIssue({ code: 'custom', path, message });
    if (v.type !== 'JV' && !v.partyId) need(['partyId'], 'Choose a party');
    if (ITEM_TYPES.includes(v.type)) {
      v.lines.forEach((l, i) => {
        if (l.qty === undefined) need(['lines', i, 'qty']);
        if (!l.itemId && l.rate === undefined) need(['lines', i, 'rate']);
        if (!l.itemId && !l.description) {
          need(['lines', i, 'description'], 'Choose an item or enter a description');
        }
      });
    }
    if (CASH_TYPES.includes(v.type)) {
      if (v.amount === undefined) need(['amount']);
      if (!v.cashBankAccountId) need(['cashBankAccountId'], 'Choose a cash or bank account');
    }
    if (v.againstInvoiceId && v.type !== 'RV') {
      need(['againstInvoiceId'], 'Only a receipt can be linked to an invoice');
    }
  });

export const nextNumberQuerySchema = z.object({ type: z.enum(VOUCHER_TYPES), date: isoDate });

export const idParamsSchema = z.object({ id: objectId });

export const cancelBodySchema = z.object({
  reason: z.string({ error: 'Give a reason' }).trim().min(3, 'Give a reason').max(500),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(VOUCHER_TYPES).optional(),
  status: z.enum(VOUCHER_STATUSES).optional(),
  partyId: objectId.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  search: z.string().trim().max(100).optional(),
});
