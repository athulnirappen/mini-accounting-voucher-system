import { Router } from 'express';
import { guard } from '../../middleware/guard.js';
import { validate } from '../../middleware/validate.js';
import * as c from './tax.controller.js';
import { taxCreateSchema } from './tax.schema.js';

export const taxRoutes = Router();
taxRoutes.get('/', ...guard('master.view'), c.list);
taxRoutes.post('/', ...guard('master.manage'), validate({ body: taxCreateSchema }), c.create);
