import { useCallback, useEffect, useRef, useState } from 'react';
import { SOCKET_EVENTS, type StockLowAlert } from '@composable/shared-types';
import { useSocketEvent } from '@composable/realtime-client';
import { fetchHeatmap, fetchSummary, type SalesHeatmap, type SalesSummary } from './live-api';

const MAX_ALERTS = 20;

// Snapshot over REST first, then live updates from the socket. The heatmap is re-read from REST when
// the counts move, because the socket only carries counts, not cells.
export function useLiveDashboard() {
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [heatmap, setHeatmap] = useState<SalesHeatmap | null>(null);
  const [alerts, setAlerts] = useState<StockLowAlert[]>([]);
  const [error, setError] = useState<string | null>(null);
  const lastHour = useRef<number | null>(null);

  const refreshHeatmap = useCallback(() => {
    void fetchHeatmap().then((result) => {
      if (result.ok) {
        setHeatmap(result.data);
      } else {
        setError(result.error);
      }
    });
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([fetchSummary(), fetchHeatmap()]).then(([counts, cells]) => {
      if (!active) {
        return;
      }
      if (counts.ok) {
        setSummary(counts.data);
        lastHour.current = counts.data.ordersLastHour;
      } else {
        setError(counts.error);
      }
      if (cells.ok) {
        setHeatmap(cells.data);
      } else {
        setError(cells.error);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useSocketEvent(SOCKET_EVENTS.dashboardUpdate, (update) => {
    setSummary({
      ordersLastMinute: update.ordersLastMinute,
      ordersLastHour: update.ordersLastHour,
      asOf: update.occurredAt,
    });
    if (update.ordersLastHour !== lastHour.current) {
      lastHour.current = update.ordersLastHour;
      refreshHeatmap();
    }
  });

  useSocketEvent(SOCKET_EVENTS.stockLow, (alert) => {
    setAlerts((current) => [alert, ...current].slice(0, MAX_ALERTS));
  });

  return { summary, heatmap, alerts, error };
}
