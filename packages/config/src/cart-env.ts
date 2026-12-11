import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

const SECRET_MIN_LENGTH = 32;

export const cartEnvSchema = z.object({
  CART_PORT: portSchema,
  MONGO_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  GATEWAY_SIGNING_KEY: z.string().min(SECRET_MIN_LENGTH),
  SERVICE_URL_CATALOG: z.url(),
});

export type CartEnv = z.output<typeof cartEnvSchema>;

export function loadCartConfig(source: EnvSource): CartEnv {
  return parseEnv(cartEnvSchema, source);
}
