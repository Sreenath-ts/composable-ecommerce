import type { StockChangedEvent, StockLowAlert } from '@composable/shared-types';

export function isLowStock(available: number, threshold: number): boolean {
  return available < threshold;
}

// Only a change that removes units can raise the alarm, so a restock never sends a false low-stock alert.
// A sale of an item that is already low repeats the alert, which keeps the admin informed while stock stays low.
export function lowStockAlert(event: StockChangedEvent, threshold: number): StockLowAlert | null {
  const available = event.onHand - event.reserved;
  if (event.delta >= 0 || !isLowStock(available, threshold)) {
    return null;
  }
  return { sku: event.sku, available, threshold, occurredAt: event.occurredAt };
}
