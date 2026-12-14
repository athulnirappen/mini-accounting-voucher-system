import { Party } from './party.model.js';
import { AppError } from '../../utils/AppError.js';
import { paginate } from '../../utils/paginate.js';
import { escapeRegex } from '../../utils/regex.js';

const FIELDS = 'type code name creditLimit phone email trn currency isActive';

export function listParties(user, q) {
  const filter = { companyId: user.companyId };
  if (q.type) filter.type = q.type;
  if (q.isActive !== undefined) filter.isActive = q.isActive;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { code: rx }];
  }
  return paginate(Party, filter, { ...q, sort: { name: 1 }, select: FIELDS });
}

export async function getParty(user, id) {
  const party = await Party.findOne({ _id: id, companyId: user.companyId }).select(FIELDS).lean();
  if (!party) throw AppError.notFound('Party not found');
  return party;
}

export async function createParty(user, input) {
  const [party] = await Party.create([{ ...input, companyId: user.companyId }]);
  return party.toObject();
}

export async function updateParty(user, id, input) {
  const party = await Party.findOneAndUpdate({ _id: id, companyId: user.companyId }, input, {
    returnDocument: 'after',
    runValidators: true,
    lean: true,
  }).select(FIELDS);
  if (!party) throw AppError.notFound('Party not found');
  return party;
}
