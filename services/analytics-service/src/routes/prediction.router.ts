import { getLogger } from '@composable/logger';
import { Router } from 'express';
import { z } from 'zod';
import { computePrefetchMetrics } from '../metrics/prefetch-metrics.js';
import type { PrefetchMetricsSource } from '../metrics/prefetch-metrics.source.js';
import { fail, ok } from '../http/envelope.js';
import type { PredictionService } from '../prediction/next-products.service.js';
import { SLUG_MAX_LENGTH } from '../constants.js';

const MS_PER_DAY = 86_400_000;
export const DEFAULT_METRICS_WINDOW_DAYS = 7;
export const MAX_METRICS_WINDOW_DAYS = 90;

export interface PredictionRouterOptions {
  predictions: PredictionService;
  metrics: PrefetchMetricsSource;
  now?: () => Date;
}

const metricsQuerySchema = z.object({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
});

// Served at the gateway's admin route; this service trusts that check and does not repeat it.
export function createPredictionRouter(options: PredictionRouterOptions): Router {
  const router = Router();
  const now = options.now ?? (() => new Date());

  router.get('/next/:slug', async (req, res) => {
    const slug = req.params.slug;
    if (typeof slug !== 'string' || slug.length === 0 || slug.length > SLUG_MAX_LENGTH) {
      res.status(400).json(fail('Invalid product slug'));
      return;
    }
    try {
      const next = await options.predictions.nextFor(slug);
      if (next === null) {
        res.status(404).json(fail('Product not found'));
        return;
      }
      res.json(ok(next));
    } catch (error: unknown) {
      getLogger().error('next-products lookup failed', { error });
      res.status(503).json(fail('Predictions unavailable'));
    }
  });

  router.get('/prefetch-metrics', async (req, res) => {
    const parsed = metricsQuerySchema.safeParse(req.query);
    const range = parsed.success ? resolveRange(parsed.data, now()) : null;
    if (range === null) {
      res.status(400).json(fail('Invalid metrics range'));
      return;
    }
    const source = await options.metrics.load(range.from, range.to);
    res.json(ok(computePrefetchMetrics({ ...range, ...source })));
  });

  return router;
}

// Defaults to the last week. Ranges are bounded so one request cannot scan the whole TTL window.
export function resolveRange(
  query: { from?: string | undefined; to?: string | undefined },
  current: Date,
): { from: Date; to: Date } | null {
  const to = query.to === undefined ? current : new Date(query.to);
  const from =
    query.from === undefined
      ? new Date(to.getTime() - DEFAULT_METRICS_WINDOW_DAYS * MS_PER_DAY)
      : new Date(query.from);
  const span = to.getTime() - from.getTime();
  if (span <= 0 || span > MAX_METRICS_WINDOW_DAYS * MS_PER_DAY) {
    return null;
  }
  return { from, to };
}
