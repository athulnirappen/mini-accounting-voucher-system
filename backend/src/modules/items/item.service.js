import { Item } from './item.model.js';
import { Tax } from '../taxes/tax.model.js';
import { AppError } from '../../utils/AppError.js';
import { paginate } from '../../utils/paginate.js';
import { escapeRegex } from '../../utils/regex.js';

const FIELDS = 'code name price taxId vatPct isActive';

export function listItems(user, q) {
  const filter = { companyId: user.companyId };
  if (q.isActive !== undefined) filter.isActive = q.isActive;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { code: rx }];
  }
  return paginate(Item, filter, { ...q, sort: { name: 1 }, select: FIELDS });
}

export async function getItem(user, id) {
  const item = await Item.findOne({ _id: id, companyId: user.companyId }).select(FIELDS).lean();
  if (!item) throw AppError.notFound('Item not found');
  return item;
}

async function vatPctOf(user, taxId) {
  const tax = await Tax.findOne({ _id: taxId, companyId: user.companyId, isActive: true }).lean();
  if (!tax)
    throw AppError.unprocessable(
      'Choose a tax from the tax master',
      { taxId: 'Not found' },
      'INVALID_REFERENCE',
    );
  return tax.rate;
}

export async function createItem(user, input) {
  const vatPct = await vatPctOf(user, input.taxId);
  const [item] = await Item.create([{ ...input, vatPct, companyId: user.companyId }]);
  return item.toObject();
}

export async function updateItem(user, id, input) {
  const update = { ...input };
  if (input.taxId) update.vatPct = await vatPctOf(user, input.taxId);
  const item = await Item.findOneAndUpdate({ _id: id, companyId: user.companyId }, update, {
    returnDocument: 'after',
    runValidators: true,
    lean: true,
  }).select(FIELDS);
  if (!item) throw AppError.notFound('Item not found');
  return item;
}
