import { z } from 'zod';

const portSchema = z.coerce.number().int().min(1).max(65535);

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
  CATALOG_PORT: portSchema,
  REMOTE_CART_URL: z.url(),
  REMOTE_CATALOG_URL: z.url(),
  REMOTE_CHECKOUT_URL: z.url(),
});

export type AppEnv = z.infer<typeof envSchema>;

export type EnvSource = Readonly<Record<string, string | undefined>>;

// Throws instead of calling process.exit so each entry point decides how to stop.
export function loadConfig(source: EnvSource): AppEnv {
  const result = envSchema.safeParse(source);
  if (result.success) {
    return result.data;
  }

  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
}
