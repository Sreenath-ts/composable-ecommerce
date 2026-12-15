import type { PredictionRow } from '@composable/shared-types';
import { percent } from '../format';

export function TopPredictionsTable({ rows }: { rows: PredictionRow[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">No navigation pairs in this range yet.</p>;
  }
  return (
    <table className="w-full min-w-[32rem] text-sm">
      <thead className="text-left text-muted">
        <tr>
          <th scope="col" className="px-3 py-2 font-medium">
            From
          </th>
          <th scope="col" className="px-3 py-2 font-medium">
            Predicted next
          </th>
          <th scope="col" className="px-3 py-2 text-right font-medium">
            Probability
          </th>
          <th scope="col" className="px-3 py-2 text-right font-medium">
            Followed
          </th>
          <th scope="col" className="px-3 py-2 text-right font-medium">
            Prefetches
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.fromSlug}->${row.predictedSlug}`} className="border-t border-line">
            <th scope="row" className="px-3 py-2 text-left font-mono font-normal text-ink">
              {row.fromSlug}
            </th>
            <td className="px-3 py-2 font-mono text-ink">{row.predictedSlug}</td>
            <td className="px-3 py-2 text-right text-ink">{percent(row.followRate)}</td>
            <td className="px-3 py-2 text-right text-ink">
              {row.navigations} of {row.fromViews}
            </td>
            <td className="px-3 py-2 text-right text-ink">{row.prefetchesIssued}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
