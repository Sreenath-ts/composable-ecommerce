import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyPrefetchPoint } from '@composable/shared-types';

// Null hit rates (days with no prefetches) break the line instead of dropping to zero.
export function DailyHitRateChart({ points }: { points: DailyPrefetchPoint[] }) {
  const data = points.map((point) => ({
    day: point.day,
    hitRate: point.hitRate === null ? null : Math.round(point.hitRate * 1000) / 10,
  }));
  if (data.length === 0) {
    return <p className="text-sm text-muted">No prefetches in this range.</p>;
  }
  return (
    <div className="h-64 w-full" role="img" aria-label="Daily prefetch hit rate">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="day" tick={{ fontSize: 12 }} />
          <YAxis unit="%" domain={[0, 100]} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(value) => (typeof value === 'number' ? `${value}%` : '–')} />
          <Line
            type="monotone"
            dataKey="hitRate"
            stroke="currentColor"
            dot
            connectNulls={false}
            name="Hit rate"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
