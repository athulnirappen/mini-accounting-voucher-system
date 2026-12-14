import bcrypt from 'bcryptjs';
import { RefreshToken } from '../auth/refreshToken.model.js';
import { Branch } from '../company/branch.model.js';
import { Role } from '../roles/role.model.js';
import { User } from './user.model.js';
import { AppError } from '../../utils/AppError.js';
import { paginate } from '../../utils/paginate.js';
import { escapeRegex } from '../../utils/regex.js';

const BCRYPT_ROUNDS = 10;
const FIELDS = 'name email isActive branchRoles defaultBranchId createdAt';

// Every branch and role must belong to this company
async function checkBranchRoles(user, branchRoles) {
  const [branches, roles] = await Promise.all([
    Branch.find({
      companyId: user.companyId,
      _id: { $in: branchRoles.map((b) => b.branchId) },
    }).distinct('_id'),
    Role.find({
      companyId: user.companyId,
      _id: { $in: branchRoles.map((b) => b.roleId) },
    }).distinct('_id'),
  ]);
  const has = (list, id) => list.some((x) => String(x) === id);
  const fields = {};
  branchRoles.forEach((br, i) => {
    if (!has(branches, br.branchId)) fields[`branchRoles.${i}.branchId`] = 'Branch not found';
    if (!has(roles, br.roleId)) fields[`branchRoles.${i}.roleId`] = 'Role not found';
  });
  if (Object.keys(fields).length > 0) {
    throw AppError.unprocessable('Some branch roles are invalid', fields, 'INVALID_REFERENCE');
  }
}

const defaultBranch = (branchRoles, wanted) =>
  branchRoles.some((b) => b.branchId === wanted) ? wanted : (branchRoles[0]?.branchId ?? null);

// The list shows each user's role per branch by name (for the admin screen)
export async function listUsers(user, q) {
  const filter = { companyId: user.companyId };
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const page = await paginate(User, filter, { ...q, sort: { name: 1 }, select: FIELDS });
  const [branches, roles] = await Promise.all([
    Branch.find({ companyId: user.companyId }).select('code').lean(),
    Role.find({ companyId: user.companyId }).select('name').lean(),
  ]);
  const code = new Map(branches.map((b) => [String(b._id), b.code]));
  const roleName = new Map(roles.map((r) => [String(r._id), r.name]));
  page.data = page.data.map((u) => ({
    ...u,
    branchRoles: u.branchRoles.map((br) => ({
      ...br,
      branchCode: code.get(String(br.branchId)),
      roleName: roleName.get(String(br.roleId)),
    })),
  }));
  return page;
}

const withoutHash = (doc) => {
  const { passwordHash, ...safe } = doc.toObject ? doc.toObject() : doc;
  return safe;
};

export async function createUser(user, input) {
  await checkBranchRoles(user, input.branchRoles);
  const [created] = await User.create([
    {
      companyId: user.companyId,
      name: input.name,
      email: input.email,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      branchRoles: input.branchRoles,
      defaultBranchId: defaultBranch(input.branchRoles, input.defaultBranchId),
    },
  ]);
  return withoutHash(created);
}

// Deactivating a user or changing their password also ends their sessions.
export async function updateUser(user, id, input) {
  if (String(id) === String(user.id) && input.isActive === false) {
    throw AppError.conflict('You cannot deactivate your own account', {}, 'SELF_LOCKOUT');
  }
  const update = { ...input };
  delete update.password;
  if (input.password) update.passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const updated = await User.findOneAndUpdate({ _id: id, companyId: user.companyId }, update, {
    returnDocument: 'after',
    lean: true,
  }).select(FIELDS);
  if (!updated) throw AppError.notFound('User not found');
  if (input.isActive === false || input.password) {
    await RefreshToken.updateMany({ userId: id, revokedAt: null }, { revokedAt: new Date() });
  }
  return updated;
}

// Takes effect on the user's next request: authenticate re-reads branchRoles every time.
export async function setBranchRoles(user, id, { branchRoles }) {
  await checkBranchRoles(user, branchRoles);
  const current = await User.findOne({ _id: id, companyId: user.companyId })
    .select('defaultBranchId')
    .lean();
  if (!current) throw AppError.notFound('User not found');
  return User.findOneAndUpdate(
    { _id: id, companyId: user.companyId },
    { branchRoles, defaultBranchId: defaultBranch(branchRoles, String(current.defaultBranchId)) },
    { returnDocument: 'after', lean: true },
  ).select(FIELDS);
}
