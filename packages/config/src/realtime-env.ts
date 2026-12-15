import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

const SECRET_MIN_LENGTH = 32;
const MIN_CLAIM_IDLE_MS = 1000;
const MIN_BLOCK_MS = 100;
const MIN_DASHBOARD_EMIT_MS = 250;

// Each realtime instance needs its own consumer name: two instances sharing one name would
// hand each other's pending entries back and forth.
export const realtimeEnvSchema = z.object({
  REALTIME_PORT: portSchema,
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(SECRET_MIN_LENGTH),
  FRONTEND_ORIGIN: z.url(),
  SERVICE_URL_INVENTORY: z.url(),
  STREAM_ORDERS: z.string().min(1),
  STREAM_STOCK: z.string().min(1),
  STREAM_DEAD_LETTER: z.string().min(1),
  STREAM_MAXLEN: z.coerce.number().int().min(1000),
  REALTIME_CONSUMER_GROUP: z.string().min(1),
  REALTIME_CONSUMER_NAME: z.string().min(1),
  CONSUMER_MAX_RETRIES: z.coerce.number().int().min(1).max(20),
  CONSUMER_CLAIM_IDLE_MS: z.coerce.number().int().min(MIN_CLAIM_IDLE_MS),
  CONSUMER_BLOCK_MS: z.coerce.number().int().min(MIN_BLOCK_MS),
  // The most often the admin dashboard receives order counts; a sales burst sends one update per interval.
  REALTIME_DASHBOARD_EMIT_MS: z.coerce.number().int().min(MIN_DASHBOARD_EMIT_MS),
  // Available units below this raise a low-stock alert to the admin room.
  LOW_STOCK_THRESHOLD: z.coerce.number().int().min(0),
});

export type RealtimeEnv = z.output<typeof realtimeEnvSchema>;

export function loadRealtimeConfig(source: EnvSource): RealtimeEnv {
  return parseEnv(realtimeEnvSchema, source);
}
