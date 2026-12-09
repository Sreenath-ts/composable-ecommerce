import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

// Redis rejects a stream name that is empty, so every stream name is required and non-empty.
const streamNameSchema = z.string().min(1);

export const inventoryEnvSchema = z.object({
  INVENTORY_PORT: portSchema,
  MONGO_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  STREAM_ORDERS: streamNameSchema,
  STREAM_STOCK: streamNameSchema,
  STREAM_DEAD_LETTER: streamNameSchema,
  // MAXLEN is approximate (~) on purpose: trimming in whole macro-nodes is much cheaper than exact.
  STREAM_MAXLEN: z.coerce.number().int().min(1000),
  CONSUMER_GROUP: z.string().min(1),
  CONSUMER_NAME: z.string().min(1),
  CONSUMER_MAX_RETRIES: z.coerce.number().int().min(1).max(20),
  CONSUMER_CLAIM_IDLE_MS: z.coerce.number().int().min(1000),
  CONSUMER_BLOCK_MS: z.coerce.number().int().min(100),
});

export type InventoryEnv = z.output<typeof inventoryEnvSchema>;

export function loadInventoryConfig(source: EnvSource): InventoryEnv {
  return parseEnv(inventoryEnvSchema, source);
}
