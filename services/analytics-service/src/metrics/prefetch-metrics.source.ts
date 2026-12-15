import type { Model, PipelineStage } from 'mongoose';
import type { AnalyticsEventDocument } from '../models/analytics-event.model.js';
import type { IssuedGroup, LoadTotals, PrefetchKey } from './prefetch-metrics.js';
import { buildPairingPipeline, type PairingRow } from '../prediction/pairing-pipeline.js';
import type { DailyIssuedKey, IssuedBySlug } from './prefetch-trends.js';

// One next product per viewed product is enough for the predictions table.
const TOP_NEXT_PER_PRODUCT = 1;

export interface PrefetchMetricsSource {
  load(from: Date, to: Date): Promise<PrefetchSourceData>;
}

export interface PrefetchSourceData {
  issued: IssuedGroup[];
  viewed: PrefetchKey[];
  hitKeys: PrefetchKey[];
  hits: LoadTotals;
  misses: LoadTotals;
  daily: DailyIssuedKey[];
  pairs: PairingRow[];
  issuedBySlug: IssuedBySlug[];
}

// Aggregation runs in Mongo: the number of events is unbounded, the result groups are not.
export function createPrefetchMetricsSource(
  events: Model<AnalyticsEventDocument>,
): PrefetchMetricsSource {
  return {
    async load(from, to) {
      const [issued, viewed, hitKeys, hitRows, missRows, daily, pairs, issuedBySlug] =
        await Promise.all([
          events.aggregate<IssuedGroup>(issuedPipeline(from, to)),
          events.aggregate<PrefetchKey>(viewedPipeline(from, to)),
          events.aggregate<PrefetchKey>(hitKeysPipeline(from, to)),
          events.aggregate<LoadTotals>(loadPipeline('prefetch_hit', from, to)),
          events.aggregate<LoadTotals>(
            loadPipeline('product_view', from, to, { loadMs: { $exists: true } }),
          ),
          events.aggregate<DailyIssuedKey>(dailyIssuedPipeline(from, to)),
          events.aggregate<PairingRow>(buildPairingPipeline(from, TOP_NEXT_PER_PRODUCT, to)),
          events.aggregate<IssuedBySlug>(issuedBySlugPipeline(from, to)),
        ]);
      return {
        issued,
        viewed,
        hitKeys,
        hits: hitRows[0] ?? { count: 0, totalMs: 0 },
        misses: missRows[0] ?? { count: 0, totalMs: 0 },
        daily,
        pairs,
        issuedBySlug,
      };
    },
  };
}

// One row per session and product, bucketed by the UTC day of the first issue in the window.
function dailyIssuedPipeline(from: Date, to: Date): PipelineStage[] {
  return [
    { $match: { type: 'prefetch_issued', occurredAt: { $gte: from, $lt: to } } },
    {
      $group: {
        _id: {
          day: { $dateToString: { format: '%Y-%m-%d', date: '$occurredAt', timezone: 'UTC' } },
          sessionId: '$sessionId',
          slug: '$slug',
        },
      },
    },
    {
      $project: {
        _id: 0,
        day: '$_id.day',
        sessionId: '$_id.sessionId',
        slug: '$_id.slug',
      },
    },
  ];
}

// Only prefetches made from a prediction carry a probability, so this counts predicted prefetches.
function issuedBySlugPipeline(from: Date, to: Date): PipelineStage[] {
  return [
    {
      $match: {
        type: 'prefetch_issued',
        probability: { $exists: true },
        occurredAt: { $gte: from, $lt: to },
      },
    },
    { $group: { _id: '$slug', count: { $sum: 1 } } },
    { $project: { _id: 0, slug: '$_id', count: 1 } },
  ];
}

function issuedPipeline(from: Date, to: Date): PipelineStage[] {
  return [
    { $match: { type: 'prefetch_issued', occurredAt: { $gte: from, $lt: to } } },
    {
      $group: {
        _id: { sessionId: '$sessionId', slug: '$slug' },
        count: { $sum: 1 },
        bytes: { $sum: '$bytes' },
      },
    },
    { $project: { _id: 0, sessionId: '$_id.sessionId', slug: '$_id.slug', count: 1, bytes: 1 } },
  ];
}

function viewedPipeline(from: Date, to: Date): PipelineStage[] {
  return [
    { $match: { type: 'product_view', occurredAt: { $gte: from, $lt: to } } },
    { $group: { _id: { sessionId: '$sessionId', slug: '$slug' } } },
    { $project: { _id: 0, sessionId: '$_id.sessionId', slug: '$_id.slug' } },
  ];
}

function hitKeysPipeline(from: Date, to: Date): PipelineStage[] {
  return [
    { $match: { type: 'prefetch_hit', occurredAt: { $gte: from, $lt: to } } },
    { $group: { _id: { sessionId: '$sessionId', slug: '$slug' } } },
    { $project: { _id: 0, sessionId: '$_id.sessionId', slug: '$_id.slug' } },
  ];
}

function loadPipeline(
  type: 'prefetch_hit' | 'product_view',
  from: Date,
  to: Date,
  extra: Record<string, unknown> = {},
): PipelineStage[] {
  return [
    { $match: { type, occurredAt: { $gte: from, $lt: to }, ...extra } },
    { $group: { _id: null, count: { $sum: 1 }, totalMs: { $sum: '$loadMs' } } },
    { $project: { _id: 0, count: 1, totalMs: 1 } },
  ];
}
