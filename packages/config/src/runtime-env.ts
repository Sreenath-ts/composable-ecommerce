import { z } from 'zod';
import { envSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

// Every service entry point reads these two keys; the rest of the env is validated per service.
export const runtimeEnvSchema = envSchema.pick({ LOG_LEVEL: true }).extend({
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000),
  HEALTH_CHECK_TIMEOUT_MS: z.coerce.number().int().min(100).max(10000).default(1000),
});

export type RuntimeEnv = z.output<typeof runtimeEnvSchema>;

export function loadRuntimeConfig(source: EnvSource): RuntimeEnv {
  return parseEnv(runtimeEnvSchema, source);
}
