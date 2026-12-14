import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { bearer } from './helpers/auth.js';
import { seedAndLoad, tokenFor, workedExample } from './helpers/fixtures.js';

// REQUIRED TEST 6: each role on 3 real routes, including a different role per branch.
const app = createApp();
let ids;

beforeEach(async () => {
  ids = await seedAndLoad();
});

async function dxbInvoice() {
  const admin = await tokenFor(app, 'admin@demo.test');
  const res = await request(app)
    .post('/api/v1/vouchers')
    .set(bearer(admin))
    .send(workedExample(ids));
  return res.body.voucher._id;
}

const ROUTES = {
  list: (token) => request(app).get('/api/v1/vouchers').set(bearer(token)),
  create: (token) =>
    request(app).post('/api/v1/vouchers').set(bearer(token)).send(workedExample(ids)),
  cancel: async (token) => {
    const id = await dxbInvoice();
    return request(app)
      .post(`/api/v1/vouchers/${id}/cancel`)
      .set(bearer(token))
      .send({ reason: 'Role test' });
  },
};

//                 user                    branch  list  create cancel
const MATRIX = [
  ['admin@demo.test', 'DXB', [200, 201, 200]],
  ['accountant@demo.test', 'DXB', [200, 201, 200]],
  ['accountant@demo.test', 'AUH', [200, 403, 403]], // Viewer in AUH
  ['clerk@demo.test', 'DXB', [200, 201, 403]],
  ['viewer@demo.test', 'DXB', [200, 403, 403]],
];

describe('REQUIRED TEST 6: role x real route matrix', () => {
  for (const [email, branch, expected] of MATRIX) {
    it(`${email} in ${branch}: list / create / cancel -> ${expected.join(' / ')}`, async () => {
      const token = await tokenFor(app, email, branch === 'AUH' ? ids.auh : undefined);
      const statuses = [];
      for (const call of Object.values(ROUTES)) statuses.push((await call(token)).status);
      expect(statuses).toEqual(expected);
    });
  }
});
