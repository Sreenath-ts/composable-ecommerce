import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

export const catalogEnvSchema = z.object({
  CATALOG_PORT: portSchema,
  MONGO_URI: z.string().min(1),
});

export type CatalogEnv = z.output<typeof catalogEnvSchema>;

export function loadCatalogConfig(source: EnvSource): CatalogEnv {
  return parseEnv(catalogEnvSchema, source);
}
