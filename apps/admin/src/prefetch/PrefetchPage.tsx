import { useMemo, useState } from 'react';
import { Button, Card, ErrorState, Input, LoadingRegion, Skeleton } from '@composable/ui';
import { DailyHitRateChart } from './DailyHitRateChart';
import { PrefetchTiles } from './PrefetchTiles';
import { TopPredictionsTable } from './TopPredictionsTable';
import { RANGE_PRESET_DAYS, dayRangeFor, defaultDayRange } from './date-range';
import { usePrefetchMetrics } from './use-prefetch-metrics';

export function PrefetchPage() {
  const initialRange = useMemo(() => defaultDayRange(new Date()), []);
  const [range, setRange] = useState(initialRange);
  const state = usePrefetchMetrics(range);

  return (
    <section aria-labelledby="prefetch-heading" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="prefetch-heading" className="text-xl font-semibold text-ink">
          Prefetch performance
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex gap-2" role="group" aria-label="Quick ranges">
            {RANGE_PRESET_DAYS.map((days) => (
              <Button
                key={days}
                variant="secondary"
                onClick={() => setRange(dayRangeFor(days, new Date()))}
              >
                Last {days} days
              </Button>
            ))}
          </div>
          <Input
            label="From (UTC)"
            type="date"
            value={range.from}
            onChange={(event) => setRange((current) => ({ ...current, from: event.target.value }))}
          />
          <Input
            label="To (UTC)"
            type="date"
            value={range.to}
            onChange={(event) => setRange((current) => ({ ...current, to: event.target.value }))}
          />
        </div>
      </div>

      {state.status === 'loading' && (
        <LoadingRegion label="Loading metrics">
          <Skeleton className="h-24 w-full" />
        </LoadingRegion>
      )}
      {state.status === 'error' && <ErrorState message={state.message} />}
      {state.status === 'ready' && (
        <>
          <PrefetchTiles metrics={state.metrics} />
          <Card className="flex flex-col gap-3 p-5">
            <h3 className="text-lg font-semibold text-ink">Daily hit rate</h3>
            <DailyHitRateChart points={state.metrics.daily} />
          </Card>
          <Card className="flex flex-col gap-3 overflow-x-auto p-5">
            <h3 className="text-lg font-semibold text-ink">Top predictions</h3>
            <TopPredictionsTable rows={state.metrics.topPredictions} />
          </Card>
        </>
      )}
    </section>
  );
}
