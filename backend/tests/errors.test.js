import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { validate } from '../src/middleware/validate.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { AppError } from '../src/utils/AppError.js';

// A throwaway app that mounts only the pieces under test.
function makeApp(mount) {
  const app = express();
  app.use(express.json());
  mount(app);
  app.use(errorHandler);
  return app;
}

const lineSchema = z.object({ qty: z.number().positive(), rate: z.number().int() });
const bodySchema = z.object({ partyId: z.string().min(1), lines: z.array(lineSchema).min(1) });
const querySchema = z.object({ page: z.coerce.number().int().min(1).default(1) });

const app = makeApp((a) => {
  a.post('/echo', validate({ body: bodySchema, query: querySchema }), (req, res) => {
    res.json({ body: req.body, query: req.valid.query });
  });
  a.get('/app-error', () => {
    throw new AppError(409, 'VOUCHER_LOCKED', 'Voucher date is before the lock date', {
      date: 'Locked',
    });
  });
  a.get('/crash', () => {
    throw new Error('secret internal detail');
  });
  a.get('/dup', () => {
    const err = new Error('E11000 duplicate key');
    err.code = 11000;
    err.keyValue = { companyId: 'c1', code: 'CASH' };
    throw err;
  });
});

describe('validate()', () => {
  it('passes valid input and coerces query values', async () => {
    const res = await request(app)
      .post('/echo?page=2')
      .send({ partyId: 'p1', lines: [{ qty: 1.5, rate: 12550 }] });
    expect(res.status).toBe(200);
    expect(res.body.query).toEqual({ page: 2 });
  });

  it('strips keys the schema does not declare (companyId, branchId, number never get through)', async () => {
    const res = await request(app)
      .post('/echo')
      .send({
        partyId: 'p1',
        lines: [{ qty: 1, rate: 100 }],
        companyId: 'evil',
        branchId: 'evil',
        number: 'DXB-SI-2026-99999',
      });
    expect(res.status).toBe(200);
    expect(res.body.body).toEqual({ partyId: 'p1', lines: [{ qty: 1, rate: 100 }] });
  });

  it('returns 400 VALIDATION_ERROR with one message per field path', async () => {
    const res = await request(app)
      .post('/echo?page=0')
      .send({ partyId: '', lines: [{ qty: -1, rate: 1.5 }] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(res.body.error.fields).sort()).toEqual(
      ['lines.0.qty', 'lines.0.rate', 'partyId', 'query.page'].sort(),
    );
    expect(typeof res.body.error.fields['lines.0.qty']).toBe('string');
  });
});

describe('errorHandler', () => {
  it('uses the status, code and fields of an AppError', async () => {
    const res = await request(app).get('/app-error');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'VOUCHER_LOCKED',
        message: 'Voucher date is before the lock date',
        fields: { date: 'Locked' },
      },
    });
  });

  it('hides unknown errors behind a generic 500', async () => {
    const res = await request(app).get('/crash');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
  });

  it('maps a Mongo duplicate key (E11000) to 409 DUPLICATE', async () => {
    const res = await request(app).get('/dup');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
    expect(res.body.error.fields).toHaveProperty('code');
  });
});
