import type { PrefetchMetricsDto } from '@composable/shared-types';
import type { PairingRow } from '../prediction/pairing-pipeline.js';
import {
  dailyTrend,
  topPredictions,
  type DailyIssuedKey,
  type IssuedBySlug,
} from './prefetch-trends.js';

export interface PrefetchKey {
  sessionId: string;
  slug: string;
}

export interface IssuedGroup extends PrefetchKey {
  // Prefetch events for this session and product, and the bytes they cost in total.
  count: number;
  bytes: number;
}

export interface LoadTotals {
  count: number;
  totalMs: number;
}

export interface MetricsInput {
  from: Date;
  to: Date;
  issued: readonly IssuedGroup[];
  // Products each session actually opened after the window's start.
  viewed: readonly PrefetchKey[];
  // Distinct session and product pairs that had at least one cache hit in the window.
  hitKeys: readonly PrefetchKey[];
  hits: LoadTotals;
  misses: LoadTotals;
  daily: readonly DailyIssuedKey[];
  pairs: readonly PairingRow[];
  issuedBySlug: readonly IssuedBySlug[];
}

const BYTES_PER_KB = 1024;
const DECIMALS = 2;

// A prefetch is wasted when its session never opened that product. The session is the key, so
// a product opened by a different visitor does not rescue this visitor's prefetch.
export function computePrefetchMetrics(input: MetricsInput): PrefetchMetricsDto {
  const viewedKeys = new Set(input.viewed.map(keyOf));
  const issuedTotal = sum(input.issued, (group) => group.count);
  const wasted = input.issued.filter((group) => !viewedKeys.has(keyOf(group)));
  const wastedTotal = sum(wasted, (group) => group.count);
  // A prefetch helps at most once, however many times its product is read from the cache.
  const issuedKeys = new Set(input.issued.map(keyOf));
  const prefetchHits = input.hitKeys.filter((key) => issuedKeys.has(keyOf(key))).length;

  return {
    from: input.from.toISOString(),
    to: input.to.toISOString(),
    prefetchesIssued: issuedTotal,
    prefetchHits,
    hitRate: ratio(prefetchHits, issuedTotal),
    wastedPrefetches: wastedTotal,
    wasteRate: ratio(wastedTotal, issuedTotal),
    totalPrefetchKb: kilobytes(sum(input.issued, (group) => group.bytes)),
    wastedKb: kilobytes(sum(wasted, (group) => group.bytes)),
    avgHitLoadMs: average(input.hits),
    avgMissLoadMs: average(input.misses),
    daily: dailyTrend(input.daily, input.hitKeys),
    topPredictions: topPredictions(input.pairs, input.issuedBySlug),
  };
}

function keyOf(key: PrefetchKey): string {
  return `${key.sessionId}\u0000${key.slug}`;
}

function sum<T>(items: readonly T[], pick: (item: T) => number): number {
  return items.reduce((total, item) => total + pick(item), 0);
}

// No prefetches means no rate at all; reporting 0% would read as "prefetching never helps".
function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : round(part / whole);
}

function average(totals: LoadTotals): number | null {
  return totals.count === 0 ? null : round(totals.totalMs / totals.count);
}

function kilobytes(bytes: number): number {
  return round(bytes / BYTES_PER_KB);
}

function round(value: number): number {
  const factor = 10 ** DECIMALS;
  return Math.round(value * factor) / factor;
}
