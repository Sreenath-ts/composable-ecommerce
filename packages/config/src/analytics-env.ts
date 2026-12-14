import { z } from 'zod';
import { portSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

const MS_PER_DAY = 86_400_000;

// Server side: the ingest API, the stream it writes to, and the worker that drains it.
export const analyticsEnvSchema = z.object({
  ANALYTICS_PORT: portSchema,
  MONGO_URI: z.string().min(1),
  REDIS_URL: z.string().min(1),
  SERVICE_URL_ANALYTICS: z.url(),
  STREAM_ANALYTICS: z.string().min(1),
  // Trimming the stream drops events nobody has read yet, so this bound is set high on purpose.
  STREAM_ANALYTICS_MAXLEN: z.coerce.number().int().min(1000),
  STREAM_DEAD_LETTER: z.string().min(1),
  ANALYTICS_MAX_BATCH_EVENTS: z.coerce.number().int().min(1).max(500),
  ANALYTICS_MAX_BODY_BYTES: z.coerce.number().int().min(1024),
  ANALYTICS_CONSUMER_GROUP: z.string().min(1),
  ANALYTICS_CONSUMER_NAME: z.string().min(1),
  ANALYTICS_BULK_SIZE: z.coerce.number().int().min(1).max(1000),
  ANALYTICS_BULK_BLOCK_MS: z.coerce.number().int().min(100),
  CONSUMER_MAX_RETRIES: z.coerce.number().int().min(1).max(20),
  CONSUMER_CLAIM_IDLE_MS: z.coerce.number().int().min(1000),
  ANALYTICS_EVENT_TTL_DAYS: z.coerce.number().int().min(1).max(365),
  // Catalog is called for a product's category and its same-category pool (the fallback).
  SERVICE_URL_CATALOG: z.url(),
  // How often the pairing job rebuilds next_products. Predictions lag by at most one interval.
  NEXT_PRODUCTS_JOB_INTERVAL_MS: z.coerce.number().int().min(60_000),
  // Only views from this many days back feed the pairing counts, so old habits fade out.
  NEXT_PRODUCTS_LOOKBACK_DAYS: z.coerce.number().int().min(1).max(90),
  NEXT_PRODUCTS_CACHE_TTL_MS: z.coerce.number().int().min(0),
});

export type AnalyticsEnv = z.output<typeof analyticsEnvSchema>;

export function loadAnalyticsConfig(source: EnvSource): AnalyticsEnv {
  return parseEnv(analyticsEnvSchema, source);
}

// Browser side: these values are read at build time by the shell and passed to the client.
export const analyticsClientEnvSchema = z.object({
  ANALYTICS_BATCH_SIZE: z.coerce.number().int().min(1).max(100),
  ANALYTICS_FLUSH_INTERVAL_MS: z.coerce.number().int().min(500),
  ANALYTICS_MAX_BUFFERED_EVENTS: z.coerce.number().int().min(1),
  ANALYTICS_RETRY_BACKOFF_MS: z.coerce.number().int().min(1000),
  // A tab that stays quiet this long starts a new session, so one id never spans separate visits.
  ANALYTICS_SESSION_IDLE_MS: z.coerce.number().int().min(60_000),
});

export type AnalyticsClientEnv = z.output<typeof analyticsClientEnvSchema>;

export function loadAnalyticsClientConfig(source: EnvSource): AnalyticsClientEnv {
  return parseEnv(analyticsClientEnvSchema, source);
}

export function eventTtlSeconds(days: number): number {
  return Math.round((days * MS_PER_DAY) / 1000);
}
