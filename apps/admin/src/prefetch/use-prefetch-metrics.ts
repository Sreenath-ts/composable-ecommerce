import { useEffect, useState } from 'react';
import type { PrefetchMetricsDto } from '@composable/shared-types';
import { adminSettings } from '../settings';
import { fetchPrefetchMetrics } from './metrics-api';
import { isValidDay } from './date-range';

export type MetricsState =
  | { status: 'loading' }
  | { status: 'ready'; metrics: PrefetchMetricsDto }
  | { status: 'error'; message: string };

// Re-reads on every range change and on the configured interval, so the page stays current without a reload.
export function usePrefetchMetrics(range: { from: string; to: string }): MetricsState {
  const [state, setState] = useState<MetricsState>({ status: 'loading' });
  const { from, to } = range;

  useEffect(() => {
    if (!isValidDay(from) || !isValidDay(to)) {
      setState({ status: 'error', message: 'Pick both dates to see the metrics' });
      return;
    }
    let active = true;
    const load = () => {
      void fetchPrefetchMetrics({ from, to }).then((result) => {
        if (!active) {
          return;
        }
        setState(
          result.ok
            ? { status: 'ready', metrics: result.data }
            : { status: 'error', message: result.error },
        );
      });
    };
    load();
    const timer = setInterval(load, adminSettings.metricsRefreshMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [from, to]);

  return state;
}
