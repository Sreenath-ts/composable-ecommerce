import type { ApiEnvelope, PrefetchMetricsDto } from '@composable/shared-types';

// Admin only: the gateway answers 403 for other signed-in users and 401 for anonymous ones.
export async function fetchPrefetchMetrics(range: {
  from: string;
  to: string;
}): Promise<PrefetchMetricsDto> {
  const query = new URLSearchParams(range);
  const response = await fetch(`/api/analytics/prefetch-metrics?${query.toString()}`, {
    credentials: 'include',
  });
  const body = (await response.json()) as ApiEnvelope<PrefetchMetricsDto>;
  if (!response.ok || !body.success || body.data === null) {
    throw new Error(body.error ?? `Request failed with status ${response.status}`);
  }
  return body.data;
}
