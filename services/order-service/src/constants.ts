// Razorpay retries a webhook for about a day; a week of event ids covers every retry with margin.
export const WEBHOOK_EVENT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

// Caps the request body Razorpay can send us; its real payloads are a few kilobytes.
export const WEBHOOK_BODY_LIMIT = '256kb';

export const PENDING_ORDER_PAGE_SIZE = 50;

// The account page shows the latest orders only; paging comes when a user has more than this.
export const ORDER_LIST_LIMIT = 20;
