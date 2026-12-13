// Event type names are the contract between the browser client and the analytics service.
export const ANALYTICS_EVENT_TYPES = [
  'page_view',
  'product_view',
  'add_to_cart',
  'checkout_start',
] as const;

export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number];

interface AnalyticsEventBase {
  // Random per browser tab session; the server never ties it to a user.
  sessionId: string;
  // ISO 8601 time when the browser saw the event, not when the server received it.
  occurredAt: string;
}

export interface PageViewEvent extends AnalyticsEventBase {
  type: 'page_view';
  path: string;
}

export interface ProductViewEvent extends AnalyticsEventBase {
  type: 'product_view';
  productId: string;
}

export interface AddToCartEvent extends AnalyticsEventBase {
  type: 'add_to_cart';
  sku: string;
  qty: number;
}

export interface CheckoutStartEvent extends AnalyticsEventBase {
  type: 'checkout_start';
}

export type AnalyticsEvent = PageViewEvent | ProductViewEvent | AddToCartEvent | CheckoutStartEvent;

export interface AnalyticsBatch {
  events: AnalyticsEvent[];
}
