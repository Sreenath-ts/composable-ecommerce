import { ANALYTICS_EVENT_TYPES } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import { analyticsEventSchema, createBatchSchema } from './analytics.schemas.js';

const SESSION_ID = 'session-1';
const OCCURRED_AT = '2026-01-01T10:00:00.000Z';
const MAX_BATCH = 3;

const pageView = {
  type: 'page_view',
  sessionId: SESSION_ID,
  occurredAt: OCCURRED_AT,
  path: '/catalog',
};
const productView = {
  type: 'product_view',
  sessionId: SESSION_ID,
  occurredAt: OCCURRED_AT,
  productId: 'p-1',
  slug: 'p-1',
};
const addToCart = {
  type: 'add_to_cart',
  sessionId: SESSION_ID,
  occurredAt: OCCURRED_AT,
  sku: 'SKU-1',
  qty: 2,
};
const checkoutStart = { type: 'checkout_start', sessionId: SESSION_ID, occurredAt: OCCURRED_AT };

describe('analyticsEventSchema', () => {
  it('accepts one valid event of each type', () => {
    for (const event of [pageView, productView, addToCart, checkoutStart]) {
      expect(analyticsEventSchema.safeParse(event).success).toBe(true);
    }
  });

  it('covers every event type declared in shared-types', () => {
    const samples: Record<string, unknown> = {
      page_view: pageView,
      product_view: productView,
      add_to_cart: addToCart,
      checkout_start: checkoutStart,
      prefetch_issued: {
        type: 'prefetch_issued',
        sessionId: SESSION_ID,
        occurredAt: OCCURRED_AT,
        slug: 'p-1',
        bytes: 2048,
      },
      prefetch_hit: {
        type: 'prefetch_hit',
        sessionId: SESSION_ID,
        occurredAt: OCCURRED_AT,
        slug: 'p-1',
        loadMs: 3,
      },
    };
    for (const type of ANALYTICS_EVENT_TYPES) {
      expect(analyticsEventSchema.safeParse(samples[type]).success).toBe(true);
    }
  });

  it('rejects an unknown event type', () => {
    const result = analyticsEventSchema.safeParse({ ...pageView, type: 'purchase' });
    expect(result.success).toBe(false);
  });

  it('rejects a missing session id', () => {
    const result = analyticsEventSchema.safeParse({ ...pageView, sessionId: undefined });
    expect(result.success).toBe(false);
  });

  it('rejects a timestamp that is not ISO 8601', () => {
    const result = analyticsEventSchema.safeParse({ ...pageView, occurredAt: 'yesterday' });
    expect(result.success).toBe(false);
  });

  it('rejects a quantity above the cart line limit', () => {
    const result = analyticsEventSchema.safeParse({ ...addToCart, qty: 1000 });
    expect(result.success).toBe(false);
  });

  it('rejects a page path longer than the limit', () => {
    const result = analyticsEventSchema.safeParse({ ...pageView, path: '/'.repeat(600) });
    expect(result.success).toBe(false);
  });
});

describe('createBatchSchema', () => {
  const batchSchema = createBatchSchema(MAX_BATCH);

  it('accepts a batch within the size limit', () => {
    expect(batchSchema.safeParse({ events: [pageView, checkoutStart] }).success).toBe(true);
  });

  it('rejects an empty batch', () => {
    expect(batchSchema.safeParse({ events: [] }).success).toBe(false);
  });

  it('rejects a batch over the configured maximum', () => {
    const events = [pageView, pageView, pageView, pageView];
    expect(batchSchema.safeParse({ events }).success).toBe(false);
  });

  it('rejects the whole batch when one event is invalid', () => {
    const result = batchSchema.safeParse({ events: [pageView, { ...pageView, type: 'nope' }] });
    expect(result.success).toBe(false);
  });
});
