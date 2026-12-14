import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { recordAudit } from '../audit/audit.service.js';
import { Branch } from '../company/branch.model.js';
import { Company } from '../company/company.model.js';
import { Role } from '../roles/role.model.js';
import { User } from '../users/user.model.js';
import { RefreshToken } from './refreshToken.model.js';
import { AppError } from '../../utils/AppError.js';
import { hashToken, newRefreshToken, newTokenFamily, signAccessToken } from '../../utils/tokens.js';

// Compared against when the email is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);
const INVALID_CREDENTIALS = () =>
  AppError.unauthorized('Email or password is incorrect', 'INVALID_CREDENTIALS');
const INVALID_REFRESH = () => AppError.unauthorized('Please log in again', 'INVALID_REFRESH');

// ---- helpers ------------------------------------------------------------------------

const hasBranch = (user, branchId) =>
  user.branchRoles.some((br) => String(br.branchId) === String(branchId));

function defaultBranchId(user) {
  if (user.defaultBranchId && hasBranch(user, user.defaultBranchId)) return user.defaultBranchId;
  return user.branchRoles[0]?.branchId ?? null;
}

async function createRefreshToken({ userId, branchId, family }, ctx) {
  const token = newRefreshToken();
  await RefreshToken.create({
    userId,
    branchId,
    family,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + env.refreshTokenDays * 24 * 60 * 60 * 1000),
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });
  return token;
}

// What the client needs after login / refresh / switch / me.
async function buildSession(user, branchId) {
  const roleIds = user.branchRoles.map((br) => br.roleId);
  const [company, branches, roles] = await Promise.all([
    Company.findById(user.companyId).select('code name baseCurrency periodLockDate').lean(),
    Branch.find({
      companyId: user.companyId,
      _id: { $in: user.branchRoles.map((br) => br.branchId) },
      isActive: true,
    })
      .select('code name')
      .sort({ code: 1 })
      .lean(),
    Role.find({ companyId: user.companyId, _id: { $in: roleIds } })
      .select('name permissions')
      .lean(),
  ]);
  const roleById = new Map(roles.map((r) => [String(r._id), r]));
  const roleIn = (bId) =>
    roleById.get(
      String(user.branchRoles.find((br) => String(br.branchId) === String(bId))?.roleId),
    );

  return {
    user: { id: user._id, name: user.name, email: user.email },
    company,
    branches: branches.map((b) => ({
      id: b._id,
      code: b.code,
      name: b.name,
      role: roleIn(b._id)?.name,
    })),
    activeBranchId: branchId,
    permissions: roleIn(branchId)?.permissions ?? [],
  };
}

function withAccessToken(session, user) {
  return {
    ...session,
    accessToken: signAccessToken({
      userId: user._id,
      companyId: user.companyId,
      branchId: session.activeBranchId,
    }),
  };
}

// ---- use cases ----------------------------------------------------------------------

export async function login({ email, password }, ctx) {
  const user = await User.findOne({ email }).select('+passwordHash').lean();
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !passwordOk || !user.isActive) {
    await recordAudit({
      companyId: user?.companyId ?? null,
      userId: user?._id ?? null,
      userName: email,
      action: 'login_failed',
      entity: 'user',
      entityId: user?._id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
    throw INVALID_CREDENTIALS();
  }

  const branchId = defaultBranchId(user);
  if (!branchId) throw AppError.forbidden('You have no branch access', 'NO_BRANCH_ACCESS');

  const refreshToken = await createRefreshToken(
    { userId: user._id, branchId, family: newTokenFamily() },
    ctx,
  );
  await recordAudit({
    companyId: user.companyId,
    branchId,
    userId: user._id,
    userName: user.name,
    action: 'login',
    entity: 'user',
    entityId: user._id,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });

  const session = await buildSession(user, branchId);
  return { session: withAccessToken(session, user), refreshToken };
}

// Rotation: each refresh token works once. A second use of the same token means a copy
// exists somewhere, so every token of that login (the family) is revoked.
export async function refresh(rawToken, ctx) {
  if (!rawToken) throw INVALID_REFRESH();
  const now = new Date();
  const row = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) }).lean();
  if (!row || row.expiresAt <= now) throw INVALID_REFRESH();

  if (row.revokedAt) {
    if (row.replacedBy) {
      await RefreshToken.updateMany({ family: row.family, revokedAt: null }, { revokedAt: now });
      throw AppError.unauthorized('Please log in again', 'REFRESH_REUSED');
    }
    throw INVALID_REFRESH(); // logged out
  }

  const user = await User.findById(row.userId).lean();
  if (!user || !user.isActive) throw INVALID_REFRESH();
  const branchId = hasBranch(user, row.branchId) ? row.branchId : defaultBranchId(user);
  if (!branchId) throw AppError.forbidden('You have no branch access', 'NO_BRANCH_ACCESS');

  // Conditional update: if two requests race with the same token, only one wins.
  const newToken = newRefreshToken();
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: row._id, revokedAt: null },
    { revokedAt: now, replacedBy: hashToken(newToken) },
  );
  if (!claimed) throw AppError.unauthorized('Please log in again', 'REFRESH_REUSED');

  await RefreshToken.create({
    userId: user._id,
    branchId,
    family: row.family,
    tokenHash: hashToken(newToken),
    expiresAt: new Date(Date.now() + env.refreshTokenDays * 24 * 60 * 60 * 1000),
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });

  const session = await buildSession(user, branchId);
  return { session: withAccessToken(session, user), refreshToken: newToken };
}

export async function logout(rawToken) {
  if (!rawToken) return;
  await RefreshToken.updateOne(
    { tokenHash: hashToken(rawToken), revokedAt: null },
    { revokedAt: new Date() },
  );
}

export async function me(reqUser) {
  const user = await User.findById(reqUser.id).lean();
  return buildSession(user, reqUser.branchId);
}

export async function switchBranch(reqUser, branchId, rawRefreshToken) {
  const user = await User.findById(reqUser.id).lean();
  const branchOk =
    hasBranch(user, branchId) &&
    (await Branch.exists({ _id: branchId, companyId: user.companyId, isActive: true }));
  if (!branchOk) {
    throw AppError.forbidden('You do not have access to that branch', 'NO_BRANCH_ACCESS');
  }

  // Remember the choice on the current refresh token, so a page reload keeps the branch.
  if (rawRefreshToken) {
    await RefreshToken.updateOne(
      { tokenHash: hashToken(rawRefreshToken), userId: user._id, revokedAt: null },
      { branchId },
    );
  }

  const session = await buildSession(user, branchId);
  return withAccessToken(session, user);
}
