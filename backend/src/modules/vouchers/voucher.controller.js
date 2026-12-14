import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requestContext } from '../../utils/requestContext.js';
import * as vouchers from './voucher.service.js';

export const nextNumber = asyncHandler(async (req, res) => {
  res.json(await vouchers.nextNumber(req.user, req.valid.query));
});

export const preview = asyncHandler(async (req, res) => {
  res.json(await vouchers.preview(req.user, req.body));
});

export const create = asyncHandler(async (req, res) => {
  const idempotencyKey = req.get('Idempotency-Key');
  if (
    idempotencyKey !== undefined &&
    (idempotencyKey.length === 0 || idempotencyKey.length > 100)
  ) {
    throw AppError.badRequest(
      'Idempotency-Key must be 1 to 100 characters',
      {},
      'INVALID_IDEMPOTENCY_KEY',
    );
  }
  const { voucher, replayed } = await vouchers.createVoucher(req.user, req.body, {
    idempotencyKey,
    ctx: requestContext(req),
  });
  res.status(replayed ? 200 : 201).json({ voucher });
});

export const post = asyncHandler(async (req, res) => {
  res.json(await vouchers.postDraft(req.user, req.valid.params.id, requestContext(req)));
});
