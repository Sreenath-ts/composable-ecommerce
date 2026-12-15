import { Card, ErrorState, LoadingRegion, Skeleton } from '@composable/ui';
import { LowStockList } from './LowStockList';
import { SalesHeatmap } from './SalesHeatmap';
import { useLiveDashboard } from './use-live-dashboard';
import { dateTime } from '../format';

export function LivePage() {
  const { summary, heatmap, alerts, error } = useLiveDashboard();

  return (
    <section aria-labelledby="live-heading" className="flex flex-col gap-6">
      <h2 id="live-heading" className="text-xl font-semibold text-ink">
        Live sales
      </h2>
      {error !== null && <ErrorState message={error} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="flex flex-col gap-1 p-5">
          <p className="text-sm font-medium text-muted">Orders in the last minute</p>
          <p className="text-3xl font-bold text-ink" aria-live="polite">
            {summary?.ordersLastMinute ?? '–'}
          </p>
        </Card>
        <Card className="flex flex-col gap-1 p-5">
          <p className="text-sm font-medium text-muted">Orders in the last hour</p>
          <p className="text-3xl font-bold text-ink" aria-live="polite">
            {summary?.ordersLastHour ?? '–'}
          </p>
          {summary !== null && (
            <p className="text-xs text-muted">Updated {dateTime(summary.asOf)}</p>
          )}
        </Card>
      </div>
      <Card className="overflow-x-auto p-5">
        {heatmap === null ? (
          <LoadingRegion label="Loading heatmap">
            <Skeleton className="h-24 w-full" />
          </LoadingRegion>
        ) : (
          <SalesHeatmap data={heatmap} />
        )}
      </Card>
      <section aria-labelledby="alerts-heading" className="flex flex-col gap-2">
        <h3 id="alerts-heading" className="text-lg font-semibold text-ink">
          Low stock
        </h3>
        <LowStockList alerts={alerts} />
      </section>
    </section>
  );
}
