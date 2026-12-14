import { z } from 'zod';
import { parseEnv, type EnvSource } from './parse-env.js';

const ADMIN_PASSWORD_MIN_LENGTH = 12;

// Local development only: the seed script creates or promotes one admin so the dashboard can be used.
export const adminSeedEnvSchema = z.object({
  MONGO_URI: z.string().min(1),
  ADMIN_SEED_EMAIL: z.email().transform((email) => email.toLowerCase()),
  ADMIN_SEED_PASSWORD: z.string().min(ADMIN_PASSWORD_MIN_LENGTH),
});

export type AdminSeedEnv = z.output<typeof adminSeedEnvSchema>;

export function loadAdminSeedConfig(source: EnvSource): AdminSeedEnv {
  return parseEnv(adminSeedEnvSchema, source);
}
