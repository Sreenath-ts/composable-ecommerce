import { Card } from '@composable/ui';
import type { PrefetchMetricsDto } from '@composable/shared-types';
import { kilobytes, milliseconds, percent } from '../format';

interface Tile {
  label: string;
  value: string;
  hint: string;
  warn?: boolean;
}

// Above this share of unopened prefetches, the bandwidth is mostly being wasted.
const WASTE_WARNING_RATE = 0.5;

export function PrefetchTiles({ metrics }: { metrics: PrefetchMetricsDto }) {
  const tiles: Tile[] = [
    {
      label: 'Hit rate',
      value: percent(metrics.hitRate),
      hint: `${metrics.prefetchHits} of ${metrics.prefetchesIssued} prefetches read`,
    },
    {
      label: 'Prefetches issued',
      value: String(metrics.prefetchesIssued),
      hint: `${kilobytes(metrics.totalPrefetchKb)} downloaded`,
    },
    {
      label: 'Wasted',
      value: String(metrics.wastedPrefetches),
      hint: `${kilobytes(metrics.wastedKb)} never opened (${percent(metrics.wasteRate)})`,
      warn: metrics.wasteRate !== null && metrics.wasteRate > WASTE_WARNING_RATE,
    },
    {
      label: 'Average load',
      value: `${milliseconds(metrics.avgHitLoadMs)} / ${milliseconds(metrics.avgMissLoadMs)}`,
      hint: 'Cache hit versus network miss',
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile) => (
        <Card key={tile.label} className="flex flex-col gap-1 p-5">
          <p className="text-sm font-medium text-muted">{tile.label}</p>
          <p className={`text-2xl font-bold ${tile.warn ? 'text-warning-800' : 'text-ink'}`}>
            {tile.value}
          </p>
          <p className="text-xs text-muted">{tile.hint}</p>
        </Card>
      ))}
    </div>
  );
}
