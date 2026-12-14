import mongoose from 'mongoose';
import { objectIdRef } from '../../utils/schemaTypes.js';

// One role per branch: the same user can be Accountant in DXB and Viewer in AUH.
const branchRoleSchema = new mongoose.Schema(
  {
    branchId: objectIdRef('Branch', { required: true }),
    roleId: objectIdRef('Role', { required: true }),
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    companyId: objectIdRef('Company', { required: true }),
    name: { type: String, required: true, trim: true },
    // Login is by email only, so it is unique across all companies
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never returned unless asked for with .select('+passwordHash')
    passwordHash: { type: String, required: true, select: false },
    branchRoles: { type: [branchRoleSchema], default: [] },
    defaultBranchId: objectIdRef('Branch'),
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        return ret;
      },
    },
  },
);

export const User = mongoose.model('User', userSchema);
