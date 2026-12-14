import { Tax } from './tax.model.js';

// The tax master decides which VAT % a voucher line may use (see voucher.prepare.js).
export const listTaxes = async (user) => ({
  data: await Tax.find({ companyId: user.companyId })
    .select('name rate isActive')
    .sort({ rate: -1 })
    .lean(),
});

export async function createTax(user, input) {
  const [tax] = await Tax.create([{ ...input, companyId: user.companyId }]);
  return tax.toObject();
}
