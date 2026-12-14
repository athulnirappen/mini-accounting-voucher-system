import request from 'supertest';
import { Account } from '../../src/modules/accounts/account.model.js';
import { Branch } from '../../src/modules/company/branch.model.js';
import { Item } from '../../src/modules/items/item.model.js';
import { Party } from '../../src/modules/parties/party.model.js';
import { seedDatabase } from '../../src/seed/seedDatabase.js';
import { bearer, login } from './auth.js';

// Seeds the demo data and returns the ids tests need.
export async function seedAndLoad() {
  await seedDatabase();
  const byCode = async (Model, code) => (await Model.findOne({ code }).lean())._id.toString();
  const accounts = Object.fromEntries(
    (await Account.find({ systemKey: { $exists: true } }).lean()).map((a) => [
      a.systemKey,
      a._id.toString(),
    ]),
  );
  return {
    accounts,
    customer: await byCode(Party, 'C001'),
    customer2: await byCode(Party, 'C002'),
    supplier: await byCode(Party, 'S001'),
    itemA: await byCode(Item, 'ITEM-A'),
    itemB: await byCode(Item, 'ITEM-B'),
    zeroRated: await byCode(Item, 'SRV-EXP'),
    dxb: await byCode(Branch, 'DXB'),
    auh: await byCode(Branch, 'AUH'),
  };
}

// Logs in and optionally switches branch. Returns the access token.
export async function tokenFor(app, email, branchId) {
  const { token } = await login(app, email);
  if (!branchId) return token;
  const res = await request(app)
    .post('/api/v1/auth/switch-branch')
    .set(bearer(token))
    .send({ branchId });
  return res.body.accessToken;
}

// The brief's worked example as a request body (amounts in fils)
export const workedExample = (ids, extra = {}) => ({
  type: 'SI',
  date: '2026-06-15',
  partyId: ids.customer,
  lines: [
    { itemId: ids.itemA, qty: 10, rate: 12550, discountPct: 5 },
    { itemId: ids.itemB, qty: 3, rate: 9999 },
  ],
  ...extra,
});
