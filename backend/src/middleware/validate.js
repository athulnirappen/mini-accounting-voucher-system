import { AppError } from '../utils/AppError.js';
import { zodFields } from '../utils/zodFields.js';

// validate({ body, query, params }) parses each part with its Zod schema.
// - Errors from all parts are collected into one 400 VALIDATION_ERROR.
// - z.object() strips undeclared keys, so companyId / branchId / number sent by a client
//   never reach a controller. Controllers read req.body and req.valid.{query,params} only.
export function validate(schemas) {
  return (req, _res, next) => {
    const fields = {};
    const valid = {};

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) valid[part] = result.data;
      else Object.assign(fields, zodFields(result.error, part === 'body' ? '' : part));
    }

    if (Object.keys(fields).length > 0) {
      return next(AppError.badRequest('Some fields are invalid', fields, 'VALIDATION_ERROR'));
    }
    if (valid.body !== undefined) req.body = valid.body;
    req.valid = valid;
    next();
  };
}
