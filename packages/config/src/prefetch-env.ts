import { z } from 'zod';
import { parseEnv, type EnvSource } from './parse-env.js';

// Browser side: read at build time by the catalog remote and passed in through DefinePlugin.
export const prefetchClientEnvSchema = z.object({
  // A pointer must rest this long on a card before its product is fetched, so fast mouse passes cost nothing.
  PREFETCH_HOVER_DELAY_MS: z.coerce.number().int().min(0),
  // Idle prefetch only follows predictions at or above this probability.
  PREFETCH_PROBABILITY_THRESHOLD: z.coerce.number().min(0).max(1),
  // Caps the extra requests one page can cause, however many predictions come back.
  PREFETCH_MAX_PER_PAGE: z.coerce.number().int().min(1).max(20),
});

export type PrefetchClientEnv = z.output<typeof prefetchClientEnvSchema>;

export function loadPrefetchClientConfig(source: EnvSource): PrefetchClientEnv {
  return parseEnv(prefetchClientEnvSchema, source);
}
