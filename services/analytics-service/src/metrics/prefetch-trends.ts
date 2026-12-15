import type { DailyPrefetchPoint, PredictionRow } from '@composable/shared-types';
import type { PairingRow } from '../prediction/pairing-pipeline.js';
import type { PrefetchKey } from './prefetch-metrics.js';

export const PREDICTION_ROW_LIMIT = 10;

// One prefetched product in one session, with the UTC day it was first issued.
export interface DailyIssuedKey extends PrefetchKey {
  day: string;
}

export interface IssuedBySlug {
  slug: string;
  count: number;
}

// A day's hit rate counts the prefetches issued that day, and how many of them a cache read used
// anywhere in the window. A prefetch that is read the next day still counts for the day it was issued.
export function dailyTrend(
  issued: readonly DailyIssuedKey[],
  hitKeys: readonly PrefetchKey[],
): DailyPrefetchPoint[] {
  const hitSet = new Set(hitKeys.map(keyOf));
  const byDay = new Map<string, { issued: number; hits: number }>();
  for (const key of issued) {
    const bucket = byDay.get(key.day) ?? { issued: 0, hits: 0 };
    bucket.issued += 1;
    if (hitSet.has(keyOf(key))) {
      bucket.hits += 1;
    }
    byDay.set(key.day, bucket);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([day, bucket]) => ({
      day,
      prefetchesIssued: bucket.issued,
      prefetchHits: bucket.hits,
      hitRate: bucket.issued === 0 ? null : round(bucket.hits / bucket.issued),
    }));
}

// For each product, the single most common next product. Ranked by how many visitors made that
// move, so the table shows the predictions that actually matter for traffic.
export function topPredictions(
  pairs: readonly PairingRow[],
  issuedBySlug: readonly IssuedBySlug[],
): PredictionRow[] {
  const issuedMap = new Map(issuedBySlug.map((row) => [row.slug, row.count]));
  const rows: PredictionRow[] = [];
  for (const pair of pairs) {
    const top = pair.nexts[0];
    if (top === undefined || pair.total === 0) {
      continue;
    }
    rows.push({
      fromSlug: pair.slug,
      predictedSlug: top.slug,
      navigations: top.count,
      fromViews: pair.total,
      followRate: round(top.count / pair.total),
      prefetchesIssued: issuedMap.get(top.slug) ?? 0,
    });
  }
  return rows
    .sort((a, b) => b.navigations - a.navigations || a.fromSlug.localeCompare(b.fromSlug))
    .slice(0, PREDICTION_ROW_LIMIT);
}

function keyOf(key: PrefetchKey): string {
  return `${key.sessionId}\u0000${key.slug}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
