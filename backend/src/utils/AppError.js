// The one error type services throw. errorHandler turns it into
// { error: { code, message, fields } } with the given HTTP status.
export class AppError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  static badRequest(message, fields, code = 'BAD_REQUEST') {
    return new AppError(400, code, message, fields);
  }
  static unauthorized(message = 'Not logged in', code = 'UNAUTHORIZED') {
    return new AppError(401, code, message);
  }
  static forbidden(message = 'You do not have permission for this action', code = 'FORBIDDEN') {
    return new AppError(403, code, message);
  }
  static notFound(message = 'Not found', code = 'NOT_FOUND') {
    return new AppError(404, code, message);
  }
  static conflict(message, fields, code = 'CONFLICT') {
    return new AppError(409, code, message, fields);
  }
  static unprocessable(message, fields, code = 'BUSINESS_RULE') {
    return new AppError(422, code, message, fields);
  }
}
