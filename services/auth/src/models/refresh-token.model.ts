import { model, Schema, Types } from 'mongoose';

// Only a SHA-256 hash is stored. A leaked database cannot be used to refresh sessions.
const refreshTokenSchema = new Schema({
  userId: { type: Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
});

// expireAfterSeconds: 0 makes MongoDB delete each row once expiresAt has passed.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = model('RefreshToken', refreshTokenSchema);
