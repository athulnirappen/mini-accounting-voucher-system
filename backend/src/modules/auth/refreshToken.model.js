import mongoose from 'mongoose';
import { objectIdRef } from '../../utils/schemaTypes.js';

// One row per issued refresh token. Only a hash is stored, so a DB leak cannot be replayed.
// Rotation: on refresh, the old row gets revokedAt + replacedBy and a new row is created.
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: objectIdRef('User', { required: true }),
    // Active branch for the next access token; changed by switch-branch
    branchId: objectIdRef('Branch', { required: true }),
    // All tokens rotated from one login share a family. Reusing an old token revokes
    // the whole family (someone else may hold a copy), without logging out other devices.
    family: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedBy: { type: String, default: null },
    ip: String,
    userAgent: String,
  },
  { timestamps: true },
);

// TTL: MongoDB deletes the row once expiresAt has passed
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshTokenSchema.index({ family: 1 });

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
