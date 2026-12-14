import { useEffect, useState } from 'react';
import type { PrefetchMetricsDto } from '@composable/shared-types';
import { ErrorState, LoadingRegion, Skeleton } from '@composable/ui';
import { MetricCard } from './MetricCard';
import { fetchPrefetchMetrics } from './metrics-api';
import {
  RANGE_OPTIONS,
  formatKb,
  formatMs,
  formatPercent,
  rangeFor,
  type RangeDays,
} from './metrics-format';

type MetricsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; metrics: PrefetchMetricsDto };

export function AnalyticsDashboard() {
  const [days, setDays] = useState<RangeDays>(7);
  const [state, setState] = useState<MetricsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    fetchPrefetchMetrics(rangeFor(days, new Date())).then(
      (metrics) => {
        if (active) {
          setState({ status: 'ready', metrics });
        }
      },
      (caught: unknown) => {
        if (active) {
          setState({
            status: 'error',
            message: caught instanceof Error ? caught.message : 'Could not load metrics',
          });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [days, attempt]);

  return (
    <section className="flex flex-col gap-6" aria-labelledby="analytics-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="analytics-heading" className="text-2xl font-bold text-ink">
            Prefetch analytics
          </h2>
          <p className="text-sm text-muted">
            Whether prefetching the next product helped, and what it cost in bandwidth.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          Range
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value) as RangeDays)}
            className="min-h-11 rounded-control border border-line bg-surface px-3 text-sm focus-visible:outline-2 focus-visible:outline-focus"
          >
            {RANGE_OPTIONS.map((option) => (
              <option key={option.days} value={option.days}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {state.status === 'loading' && (
        <LoadingRegion label="Loading metrics">
          <Skeleton className="h-48 w-full" />
        </LoadingRegion>
      )}
      {state.status === 'error' && (
        <ErrorState message={state.message} onRetry={() => setAttempt((count) => count + 1)} />
      )}
      {state.status === 'ready' && <MetricsGrid metrics={state.metrics} />}
    </section>
  );
}

function MetricsGrid({ metrics }: { metrics: PrefetchMetricsDto }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <MetricCard
        label="Prefetches issued"
        value={String(metrics.prefetchesIssued)}
        hint={`${metrics.prefetchHits} used by a product page`}
      />
      <MetricCard
        label="Hit rate"
        value={formatPercent(metrics.hitRate)}
        hint="Share of prefetches the visitor opened"
      />
      <MetricCard
        label="Wasted prefetches"
        value={String(metrics.wastedPrefetches)}
        hint={`${formatPercent(metrics.wasteRate)} never opened in their session`}
        tone={metrics.wasteRate !== null && metrics.wasteRate > 0.5 ? 'warning' : 'neutral'}
      />
      <MetricCard
        label="Bandwidth prefetched"
        value={formatKb(metrics.totalPrefetchKb)}
        hint={`${formatKb(metrics.wastedKb)} of it wasted`}
      />
      <MetricCard
        label="Load time on a hit"
        value={formatMs(metrics.avgHitLoadMs)}
        hint="From the prefetched cache"
      />
      <MetricCard
        label="Load time on a miss"
        value={formatMs(metrics.avgMissLoadMs)}
        hint="Fetched over the network"
      />
    </div>
  );
}
