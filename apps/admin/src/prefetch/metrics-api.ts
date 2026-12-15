import type { PrefetchMetricsDto } from '@composable/shared-types';
import { apiGet } from '../api';
import { toMetricsQuery } from './date-range';

export function fetchPrefetchMetrics(range: { from: string; to: string }) {
  return apiGet<PrefetchMetricsDto>(
    `/api/analytics/prefetch-metrics?${toMetricsQuery(range).toString()}`,
  );
}
