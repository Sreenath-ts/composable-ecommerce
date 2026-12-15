import type { StockLowAlert } from '@composable/shared-types';
import { dateTime } from '../format';

export function LowStockList({ alerts }: { alerts: StockLowAlert[] }) {
  if (alerts.length === 0) {
    return <p className="text-sm text-muted">No low-stock alerts since this page opened.</p>;
  }
  return (
    <ul className="flex flex-col gap-2" aria-label="Low stock alerts">
      {alerts.map((alert, index) => (
        <li
          key={`${alert.sku}:${alert.occurredAt}:${index}`}
          className="flex items-center justify-between rounded-control border border-warning-800 bg-warning-100 px-3 py-2 text-sm text-warning-800"
        >
          <span className="font-mono">{alert.sku}</span>
          <span>
            {alert.available} left (below {alert.threshold}) at {dateTime(alert.occurredAt)}
          </span>
        </li>
      ))}
    </ul>
  );
}
