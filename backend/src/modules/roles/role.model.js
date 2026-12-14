import mongoose from 'mongoose';
import { PERMISSIONS } from '../../config/constants.js';
import { objectIdRef } from '../../utils/schemaTypes.js';

const roleSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    name: { type: String, required: true, trim: true },
    // Checked on every route by requirePermission(); edited by Admin from the tick grid
    permissions: [{ type: String, enum: PERMISSIONS }],
  },
  { timestamps: true },
);

roleSchema.index({ companyId: 1, name: 1 }, { unique: true });

export const Role = mongoose.model('Role', roleSchema);
