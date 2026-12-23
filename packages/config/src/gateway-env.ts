import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

const SECRET_MIN_LENGTH = 32;
const MIN_RATE_WINDOW_MS = 1000;

export const gatewayEnvSchema = z.object({
  GATEWAY_PORT: portSchema,
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(SECRET_MIN_LENGTH),
  GATEWAY_SIGNING_KEY: z.string().min(SECRET_MIN_LENGTH),
  FRONTEND_ORIGIN: z.url(),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(MIN_RATE_WINDOW_MS),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1),
  // Proxy hops in front of the gateway (Nginx = 1). Rate limits key on req.ip, which is the proxy's address without this.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  // Anonymous analytics has its own per-IP cap, so a flood cannot fill the analytics stream.
  ANALYTICS_RATE_LIMIT_MAX: z.coerce.number().int().min(1),
  SERVICE_URL_AUTH: z.url(),
  SERVICE_URL_CATALOG: z.url(),
  SERVICE_URL_CART: z.url(),
  SERVICE_URL_ORDER: z.url(),
  SERVICE_URL_ANALYTICS: z.url(),
  SERVICE_URL_INVENTORY: z.url(),
});

export type GatewayEnv = z.output<typeof gatewayEnvSchema>;

export function loadGatewayConfig(source: EnvSource): GatewayEnv {
  return parseEnv(gatewayEnvSchema, source);
}
