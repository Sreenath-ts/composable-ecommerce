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
  // The cart service reads order.paid from the same stream as inventory, in its own consumer group.
  STREAM_ORDERS: z.string().min(1),
  STREAM_DEAD_LETTER: z.string().min(1),
  CART_CONSUMER_GROUP: z.string().min(1),
  CART_CONSUMER_NAME: z.string().min(1),
  CONSUMER_MAX_RETRIES: z.coerce.number().int().min(1).max(20),
  CONSUMER_CLAIM_IDLE_MS: z.coerce.number().int().min(1000),
  CONSUMER_BLOCK_MS: z.coerce.number().int().min(100),
});

export type CartEnv = z.output<typeof cartEnvSchema>;

export function loadCartConfig(source: EnvSource): CartEnv {
  return parseEnv(cartEnvSchema, source);
}
