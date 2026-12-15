import { z } from 'zod';
import { parseEnv, type EnvSource } from './parse-env.js';

const MIN_REFRESH_MS = 1000;

// Read at build time by the admin remote and the catalog remote, and passed in through DefinePlugin.
export const dashboardClientEnvSchema = z.object({
  // How often the prefetch performance page re-reads its REST metrics.
  ADMIN_METRICS_REFRESH_MS: z.coerce.number().int().min(MIN_REFRESH_MS),
  // Available units below this are flagged as low stock, in the admin and on the storefront.
  LOW_STOCK_THRESHOLD: z.coerce.number().int().min(0),
});

export type DashboardClientEnv = z.output<typeof dashboardClientEnvSchema>;

export function loadDashboardClientConfig(source: EnvSource): DashboardClientEnv {
  return parseEnv(dashboardClientEnvSchema, source);
}
