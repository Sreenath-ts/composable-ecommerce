import { model, Schema } from 'mongoose';

export const USER_ROLES = ['customer', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never store the password itself; select: false keeps the hash out of ordinary reads.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'customer' },
  },
  { timestamps: true },
);

export const UserModel = model('User', userSchema);
