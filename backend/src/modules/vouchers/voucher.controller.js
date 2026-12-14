import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requestContext } from '../../utils/requestContext.js';
import * as reads from './voucher.read.service.js';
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

// Optional If-Match: <version> header (also "2" or W/"2"), for optimistic concurrency
function expectedVersion(req) {
  const header = req.get('If-Match');
  if (header === undefined) return undefined;
  const match = /^(?:W\/)?"?(\d+)"?$/.exec(header.trim());
  if (!match)
    throw AppError.badRequest('If-Match must be the voucher version', {}, 'INVALID_IF_MATCH');
  return Number(match[1]);
}

export const edit = asyncHandler(async (req, res) => {
  res.json(
    await vouchers.editVoucher(req.user, req.valid.params.id, req.body, {
      expectedVersion: expectedVersion(req),
      ctx: requestContext(req),
    }),
  );
});

export const cancel = asyncHandler(async (req, res) => {
  res.json(
    await vouchers.cancelVoucher(req.user, req.valid.params.id, {
      reason: req.body.reason,
      expectedVersion: expectedVersion(req),
      ctx: requestContext(req),
    }),
  );
});

export const remove = asyncHandler(async (req, res) => {
  await vouchers.deleteDraft(req.user, req.valid.params.id, {
    expectedVersion: expectedVersion(req),
    ctx: requestContext(req),
  });
  res.status(204).end();
});

export const list = asyncHandler(async (req, res) => {
  res.json(await reads.listVouchers(req.user, req.valid.query));
});

export const getOne = asyncHandler(async (req, res) => {
  res.json(await reads.getVoucher(req.user, req.valid.params.id));
});

export const history = asyncHandler(async (req, res) => {
  res.json(await reads.voucherHistory(req.user, req.valid.params.id));
});
