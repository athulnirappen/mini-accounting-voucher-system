import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';

// Access token: short-lived JWT. Claims: sub = user, cid = company, bid = active branch.
// Permissions are NOT in the token: they are read from the DB on every request.
export function signAccessToken({ userId, companyId, branchId }) {
  return jwt.sign(
    { sub: String(userId), cid: String(companyId), bid: String(branchId) },
    env.jwtAccessSecret,
    { algorithm: 'HS256', expiresIn: env.accessTokenTtl },
  );
}

export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.jwtAccessSecret, { algorithms: ['HS256'] });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw AppError.unauthorized('Your session has expired', 'TOKEN_EXPIRED');
    }
    throw AppError.unauthorized('Invalid access token', 'INVALID_TOKEN');
  }
}

// Refresh token: a random opaque string. Only its SHA-256 hash is stored, and it is
// looked up in the DB on every use, so a JWT signature would add nothing.
export const newRefreshToken = () => crypto.randomBytes(32).toString('base64url');
export const newTokenFamily = () => crypto.randomUUID();
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
