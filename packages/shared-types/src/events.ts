// Event names are the contract between publishers and subscribers; never spell them inline.
export const EVENT_NAMES = {
  orderCreated: 'order.created',
  orderPaid: 'order.paid',
  stockChanged: 'stock.changed',
  cartUpdated: 'cart.updated',
} as const;

export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];

export const STOCK_CHANGE_REASONS = [
  'reserved',
  'released',
  'restocked',
  'sold',
  'oversold',
  'adjusted',
] as const;

export type StockChangeReason = (typeof STOCK_CHANGE_REASONS)[number];

export interface OrderLine {
  sku: string;
  qty: number;
  // Units this order holds in inventory. Less than qty when a late payment could not re-reserve
  // stock; missing on events from before this field existed, where it means qty.
  reservedQty?: number;
}

// Timestamps are ISO 8601 strings so they survive JSON and Redis unchanged.
export interface OrderCreatedEvent {
  orderId: string;
  lines: OrderLine[];
  occurredAt: string;
}

export interface OrderPaidEvent {
  orderId: string;
  // The buyer, so the cart service can remove the purchased lines from that user's cart.
  userId: string;
  lines: OrderLine[];
  amountTotal: number;
  currency: string;
  occurredAt: string;
}

// delta is the signed change in available units (onHand minus reserved), not in onHand alone.
export interface StockChangedEvent {
  sku: string;
  onHand: number;
  reserved: number;
  delta: number;
  reason: StockChangeReason;
  occurredAt: string;
}

export interface CartUpdatedEvent {
  userId: string;
  cartId: string;
  itemCount: number;
  subtotal: number;
  occurredAt: string;
}

// Durable events: written to a Redis Stream, kept until trimmed, replayable by consumer groups.
export interface StreamEventMap {
  [EVENT_NAMES.orderCreated]: OrderCreatedEvent;
  [EVENT_NAMES.orderPaid]: OrderPaidEvent;
  [EVENT_NAMES.stockChanged]: StockChangedEvent;
}

// Ephemeral events: Pub/Sub only, delivered to subscribers online at publish time.
export interface PubSubEventMap {
  [EVENT_NAMES.cartUpdated]: CartUpdatedEvent;
}
