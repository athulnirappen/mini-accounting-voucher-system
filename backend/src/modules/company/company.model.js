import mongoose from 'mongoose';

const companySchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    baseCurrency: { type: String, default: 'AED', uppercase: true },
    // No posting, editing or cancelling of vouchers dated on or before this date
    periodLockDate: { type: Date, default: null },
  },
  { timestamps: true },
);

export const Company = mongoose.model('Company', companySchema);
