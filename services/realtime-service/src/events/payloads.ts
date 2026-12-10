import type {
  AdminStockUpdate,
  OrderPaidEvent,
  SalesOrderUpdate,
  StockChangedEvent,
  StorefrontStockUpdate,
} from '@composable/shared-types';

// Storefront guests see availability only. Raw counters stay on the admin payload.
export function toStorefrontUpdate(event: StockChangedEvent): StorefrontStockUpdate {
  return {
    sku: event.sku,
    available: event.onHand - event.reserved,
    reason: event.reason,
    occurredAt: event.occurredAt,
  };
}

export function toAdminUpdate(event: StockChangedEvent): AdminStockUpdate {
  return {
    ...toStorefrontUpdate(event),
    onHand: event.onHand,
    reserved: event.reserved,
  };
}

export function toSalesOrderUpdate(event: OrderPaidEvent): SalesOrderUpdate {
  return {
    orderId: event.orderId,
    lines: event.lines,
    amountTotal: event.amountTotal,
    currency: event.currency,
    occurredAt: event.occurredAt,
  };
}
