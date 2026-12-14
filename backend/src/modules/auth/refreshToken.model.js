import mongoose from 'mongoose';
import { objectIdRef } from '../../utils/schemaTypes.js';

// One row per issued refresh token. Only a hash is stored, so a DB leak cannot be replayed.
// Rotation: on refresh, the old row gets revokedAt + replacedBy and a new row is created.
const refreshTokenSchema = new mongoose.Schema(
  {
    userId: objectIdRef('User', { required: true }),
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
refreshTokenSchema.index({ userId: 1 });

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);
