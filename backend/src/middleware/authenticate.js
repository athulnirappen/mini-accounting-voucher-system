import mongoose from 'mongoose';
import { User } from '../modules/users/user.model.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyAccessToken } from '../utils/tokens.js';

// Verifies the Bearer token and sets req.user = { id, name, email, companyId, branchId, roleId }.
// companyId and branchId come ONLY from here (the signed token), never from the request.
// The user is re-read on every request, so deactivating a user or removing them from a
// branch takes effect at once, without waiting for the token to expire.
export const authenticate = asyncHandler(async (req, _res, next) => {
  const [scheme, token] = (req.get('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Not logged in');

  const claims = verifyAccessToken(token);
  const user = await User.findOne({ _id: claims.sub, companyId: claims.cid })
    .select('name email companyId branchRoles isActive')
    .lean();
  if (!user || !user.isActive) {
    throw AppError.unauthorized('This account is not active', 'ACCOUNT_INACTIVE');
  }

  const branchRole = user.branchRoles.find((br) => String(br.branchId) === claims.bid);
  if (!branchRole) {
    throw AppError.forbidden('You no longer have access to this branch', 'NO_BRANCH_ACCESS');
  }

  // ObjectIds, not strings: aggregation pipelines do not cast types
  req.user = {
    id: user._id,
    name: user.name,
    email: user.email,
    companyId: user.companyId,
    branchId: new mongoose.Types.ObjectId(claims.bid),
    roleId: branchRole.roleId,
  };
  next();
});
