import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

const SECRET_MIN_LENGTH = 32;
const MIN_RECONCILE_INTERVAL_MS = 1000;
const MIN_PENDING_TTL_MS = 60_000;

export const orderEnvSchema = z.object({
  ORDER_PORT: portSchema,
  MONGO_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  STREAM_ORDERS: z.string().min(1),
  STREAM_MAXLEN: z.coerce.number().int().min(1),
  GATEWAY_SIGNING_KEY: z.string().min(SECRET_MIN_LENGTH),
  SERVICE_URL_CART: z.url(),
  SERVICE_URL_CATALOG: z.url(),
  SERVICE_URL_INVENTORY: z.url(),
  RAZORPAY_KEY_ID: z.string().min(1),
  RAZORPAY_KEY_SECRET: z.string().min(1),
  RAZORPAY_WEBHOOK_SECRET: z.string().min(1),
  RECONCILE_INTERVAL_MS: z.coerce.number().int().min(MIN_RECONCILE_INTERVAL_MS),
  ORDER_PENDING_TTL_MS: z.coerce.number().int().min(MIN_PENDING_TTL_MS),
});

export type OrderEnv = z.output<typeof orderEnvSchema>;

export function loadOrderConfig(source: EnvSource): OrderEnv {
  return parseEnv(orderEnvSchema, source);
}
