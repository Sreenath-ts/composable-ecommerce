import { useLiveStock } from '@composable/realtime-client';
import { Badge } from '@composable/ui';
import { stockSettings } from './stock-settings';

export function LiveStock({ sku }: { sku: string }) {
  const stock = useLiveStock(sku);

  if (stock === undefined) {
    return <Badge>Checking stock</Badge>;
  }
  if (stock.available === 0) {
    return <Badge tone="danger">Out of stock</Badge>;
  }
  // At or below the configured units, the badge warns the shopper before the item sells out.
  if (stock.available <= stockSettings.lowStockThreshold) {
    return <Badge tone="warning">Only {stock.available} left</Badge>;
  }
  return (
    <span className="inline-flex items-center gap-2">
      <Badge tone="success">In stock</Badge>
      {stock.stale && <span className="text-xs text-muted">may be stale</span>}
    </span>
  );
}
