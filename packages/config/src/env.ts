import { z } from 'zod';
import { parseEnv, type EnvSource } from './parse-env.js';

export type { EnvSource };

export const portSchema = z.coerce.number().int().min(1).max(65535);

// Remote URLs are either absolute (local dev) or a same-origin path such as /remotes/cart (production).
export const remoteUrlSchema = z.union([z.url(), z.string().regex(/^\/[\w./-]*$/)]);

export const envSchema = z.object({
  MONGO_ROOT_USERNAME: z.string().min(1),
  MONGO_ROOT_PASSWORD: z.string().min(1),
  MONGO_PORT: portSchema,
  MONGO_URI: z.string().min(1),
  REDIS_PORT: portSchema,
  REDIS_URL: z.string().min(1),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']),
  SHELL_PORT: portSchema,
  CART_REMOTE_PORT: portSchema,
  CATALOG_REMOTE_PORT: portSchema,
  CHECKOUT_REMOTE_PORT: portSchema,
  ADMIN_REMOTE_PORT: portSchema,
  CATALOG_PORT: portSchema,
  REMOTE_CART_URL: remoteUrlSchema,
  REMOTE_CATALOG_URL: remoteUrlSchema,
  REMOTE_CHECKOUT_URL: remoteUrlSchema,
  REMOTE_ADMIN_URL: remoteUrlSchema,
  SERVICE_URL_REALTIME: z.url(),
  SERVICE_URL_GATEWAY: z.url(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadConfig(source: EnvSource): AppEnv {
  return parseEnv(envSchema, source);
}
