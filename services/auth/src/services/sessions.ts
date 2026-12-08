import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { AuthEnv } from '@composable/config';
import { RefreshTokenModel } from '../models/refresh-token.model.js';
import { UserModel, type UserRole } from '../models/user.model.js';
import { DAY_MS, durationToMs } from './duration.js';

const REFRESH_TOKEN_BYTES = 32;

export type SessionSettings = Pick<
  AuthEnv,
  'JWT_SECRET' | 'JWT_EXPIRES_IN' | 'REFRESH_TOKEN_TTL_DAYS'
>;

export interface Session {
  userId: string;
  role: UserRole;
  accessToken: string;
  refreshToken: string;
  accessMaxAgeMs: number;
  refreshMaxAgeMs: number;
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

// Creates a new access JWT and a refresh token. Only the refresh token's hash is persisted.
export async function issueSession(
  userId: string,
  role: UserRole,
  settings: SessionSettings,
): Promise<Session> {
  const refreshToken = randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
  const refreshMaxAgeMs = settings.REFRESH_TOKEN_TTL_DAYS * DAY_MS;

  await RefreshTokenModel.create({
    userId,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt: new Date(Date.now() + refreshMaxAgeMs),
  });

  // The config schema already limits JWT_EXPIRES_IN to the "15m" form jsonwebtoken parses,
  // so the cast only narrows the string to the library's stricter type.
  const accessToken = jwt.sign({ sub: userId, role }, settings.JWT_SECRET, {
    expiresIn: settings.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });

  return {
    userId,
    role,
    accessToken,
    refreshToken,
    accessMaxAgeMs: durationToMs(settings.JWT_EXPIRES_IN),
    refreshMaxAgeMs,
  };
}

// Single-use rotation: the presented token is claimed atomically, so two concurrent refreshes
// cannot both succeed. Reuse of an already-revoked token revokes every session for that user.
export async function rotateRefreshToken(
  presentedToken: string,
  settings: SessionSettings,
): Promise<Session | null> {
  const tokenHash = hashRefreshToken(presentedToken);
  const now = new Date();

  const claimed = await RefreshTokenModel.findOneAndUpdate(
    { tokenHash, revokedAt: null, expiresAt: { $gt: now } },
    { revokedAt: now },
  ).lean();

  if (!claimed) {
    const existing = await RefreshTokenModel.findOne({ tokenHash }).lean();
    if (existing?.revokedAt) {
      await revokeAllForUser(existing.userId.toString());
    }
    return null;
  }

  const user = await UserModel.findById(claimed.userId).lean();
  if (!user) {
    return null;
  }

  return issueSession(user._id.toString(), user.role, settings);
}

export async function revokeRefreshToken(presentedToken: string): Promise<void> {
  await RefreshTokenModel.updateOne(
    { tokenHash: hashRefreshToken(presentedToken), revokedAt: null },
    { revokedAt: new Date() },
  );
}

async function revokeAllForUser(userId: string): Promise<void> {
  await RefreshTokenModel.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() });
}
