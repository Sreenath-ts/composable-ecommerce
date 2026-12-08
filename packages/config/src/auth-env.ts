import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

// Minimum length for HMAC and JWT secrets; shorter values are too easy to brute force.
const SECRET_MIN_LENGTH = 32;

// jsonwebtoken accepts "15m", "7d" style strings; checking here fails fast at startup.
const DURATION_PATTERN = /^\d+[smhd]$/;

export const authEnvSchema = z.object({
  AUTH_PORT: portSchema,
  MONGO_URI: z.string().min(1),
  JWT_SECRET: z.string().min(SECRET_MIN_LENGTH),
  JWT_EXPIRES_IN: z.string().regex(DURATION_PATTERN, 'must look like 15m, 2h or 7d'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90),
  GATEWAY_SIGNING_KEY: z.string().min(SECRET_MIN_LENGTH),
});

export type AuthEnv = z.output<typeof authEnvSchema>;

export function loadAuthConfig(source: EnvSource): AuthEnv {
  return parseEnv(authEnvSchema, source);
}
