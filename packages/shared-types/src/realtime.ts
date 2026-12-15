import type { CartUpdatedEvent, StockChangeReason } from './events.js';

// Socket.IO event names are a contract between the realtime service and browsers.
export const SOCKET_EVENTS = {
  stockUpdated: 'stock:updated',
  cartUpdated: 'cart:updated',
  dashboardUpdate: 'dashboard:update',
  stockLow: 'stock:low',
  roomJoin: 'room:join',
  roomLeave: 'room:leave',
  stockResync: 'stock:resync',
} as const;

// Guests see availability only. Admins get the same event plus the raw counters.
export interface StorefrontStockUpdate {
  sku: string;
  available: number;
  reason: StockChangeReason;
  occurredAt: string;
}

export interface AdminStockUpdate extends StorefrontStockUpdate {
  onHand: number;
  reserved: number;
}

// Counts of paid orders in the trailing windows. Sent at most once per emit interval to the admin room.
export interface DashboardUpdate {
  ordersLastMinute: number;
  ordersLastHour: number;
  occurredAt: string;
}

// Sent when a SKU's available units fall below the configured threshold.
export interface StockLowAlert {
  sku: string;
  available: number;
  threshold: number;
  occurredAt: string;
}

export type CartUpdate = Omit<CartUpdatedEvent, 'userId'>;

export interface StockSnapshot {
  sku: string;
  available: number;
}

export type AckResult = { ok: true } | { ok: false; error: string };

// failed lists SKUs the server could not read, so the client keeps them marked stale instead of
// treating an old value as current.
export type ResyncResult =
  { ok: true; stock: StockSnapshot[]; failed: string[] } | { ok: false; error: string };

export interface ServerToClientEvents {
  [SOCKET_EVENTS.stockUpdated]: (update: StorefrontStockUpdate) => void;
  [SOCKET_EVENTS.cartUpdated]: (update: CartUpdate) => void;
  [SOCKET_EVENTS.dashboardUpdate]: (update: DashboardUpdate) => void;
  [SOCKET_EVENTS.stockLow]: (alert: StockLowAlert) => void;
}

export interface ClientToServerEvents {
  [SOCKET_EVENTS.roomJoin]: (room: string, ack: (result: AckResult) => void) => void;
  [SOCKET_EVENTS.roomLeave]: (room: string) => void;
  [SOCKET_EVENTS.stockResync]: (skus: string[], ack: (result: ResyncResult) => void) => void;
}
