// Event type names are the contract between the browser client and the analytics service.
export const ANALYTICS_EVENT_TYPES = [
  'page_view',
  'product_view',
  'add_to_cart',
  'checkout_start',
  'prefetch_issued',
  'prefetch_hit',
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
  slug: string;
  // Only set when the page fetched its data over the network. A view served from a prefetch
  // has no loadMs here; it is reported by prefetch_hit instead.
  loadMs?: number;
}

export interface AddToCartEvent extends AnalyticsEventBase {
  type: 'add_to_cart';
  sku: string;
  qty: number;
}

export interface CheckoutStartEvent extends AnalyticsEventBase {
  type: 'checkout_start';
}

// Sent when a prefetch response arrives. Bytes are what the prefetch cost the network.
export interface PrefetchIssuedEvent extends AnalyticsEventBase {
  type: 'prefetch_issued';
  slug: string;
  bytes: number;
  // Absent for hover prefetches, which are not chosen from a prediction.
  probability?: number;
}

export interface PrefetchHitEvent extends AnalyticsEventBase {
  type: 'prefetch_hit';
  slug: string;
  // Time from the page mounting to its data being ready from the cache.
  loadMs: number;
}

export type AnalyticsEvent =
  | PageViewEvent
  | ProductViewEvent
  | AddToCartEvent
  | CheckoutStartEvent
  | PrefetchIssuedEvent
  | PrefetchHitEvent;

export interface AnalyticsBatch {
  events: AnalyticsEvent[];
}

export interface NextProductDto {
  slug: string;
  p: number;
}

export interface PrefetchMetricsDto {
  from: string;
  to: string;
  prefetchesIssued: number;
  prefetchHits: number;
  hitRate: number | null;
  wastedPrefetches: number;
  wasteRate: number | null;
  totalPrefetchKb: number;
  wastedKb: number;
  avgHitLoadMs: number | null;
  avgMissLoadMs: number | null;
  daily: DailyPrefetchPoint[];
  topPredictions: PredictionRow[];
}

// Day is the UTC calendar date (YYYY-MM-DD) the prefetch was issued on.
export interface DailyPrefetchPoint {
  day: string;
  prefetchesIssued: number;
  prefetchHits: number;
  hitRate: number | null;
}

// How often visitors who viewed fromSlug went on to view predictedSlug, and how many prefetches of
// predictedSlug were issued in the same window.
export interface PredictionRow {
  fromSlug: string;
  predictedSlug: string;
  navigations: number;
  fromViews: number;
  followRate: number;
  prefetchesIssued: number;
}
