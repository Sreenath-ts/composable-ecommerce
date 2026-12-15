import { getLogger } from '@composable/logger';
import type { StockChangedEvent, StockChangeReason } from '@composable/shared-types';
import type { StockRecord } from '../models/stock.model.js';

export interface StockPublisher {
  publishStockChanged(event: StockChangedEvent): Promise<void>;
}

export interface StockView {
  sku: string;
  onHand: number;
  reserved: number;
  available: number;
}

export type StockState = Pick<StockView, 'sku' | 'onHand' | 'reserved'>;

export function toView(record: StockRecord): StockView {
  return {
    sku: record.sku,
    onHand: record.onHand,
    reserved: record.reserved,
    available: record.onHand - record.reserved,
  };
}

// The database change has already happened when this runs. A failed publish is logged, not thrown,
// so a broken Redis link never reports a committed stock change as failed.
export async function announce(
  publisher: StockPublisher,
  state: StockState,
  delta: number,
  reason: StockChangeReason,
): Promise<void> {
  const event: StockChangedEvent = {
    sku: state.sku,
    onHand: state.onHand,
    reserved: state.reserved,
    delta,
    reason,
    occurredAt: new Date().toISOString(),
  };
  try {
    await publisher.publishStockChanged(event);
  } catch (error) {
    getLogger().error(`stock.changed for ${state.sku} was not published`, { error });
  }
}
