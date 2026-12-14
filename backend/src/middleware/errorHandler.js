import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { zodFields } from '../utils/zodFields.js';

// Last middleware: every error leaves the API as { error: { code, message, fields } }.
export function errorHandler(err, req, res, _next) {
  const appError = toAppError(err);
  if (appError.status >= 500) console.error(err);
  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message, fields: appError.fields ?? {} },
  });
}

// For /api paths that no router handled.
export function notFound(req, _res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

function toAppError(err) {
  if (err instanceof AppError) return err;

  if (err instanceof ZodError) {
    return AppError.badRequest('Some fields are invalid', zodFields(err), 'VALIDATION_ERROR');
  }
  // express.json() could not parse the body
  if (err.type === 'entity.parse.failed') {
    return AppError.badRequest('Request body is not valid JSON', {}, 'INVALID_JSON');
  }
  // Mongoose: a bad ObjectId in a query
  if (err.name === 'CastError') {
    return AppError.badRequest(`Invalid ${err.path}`, { [err.path]: 'Invalid id' }, 'INVALID_ID');
  }
  // Mongoose schema validation (should be rare: Zod runs first)
  if (err.name === 'ValidationError' && err.errors) {
    const fields = Object.fromEntries(
      Object.entries(err.errors).map(([path, e]) => [path, e.message]),
    );
    return AppError.badRequest('Some fields are invalid', fields, 'VALIDATION_ERROR');
  }
  // Unique index violation
  if (err.code === 11000) {
    // companyId / branchId scope the unique keys; they are not fields the user typed
    const fields = Object.fromEntries(
      Object.keys(err.keyValue ?? {})
        .filter((key) => key !== 'companyId' && key !== 'branchId')
        .map((key) => [key, 'Already exists']),
    );
    return AppError.conflict('A record with these values already exists', fields, 'DUPLICATE');
  }
  // Anything else: log it, but never send internal details to the client
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
}
