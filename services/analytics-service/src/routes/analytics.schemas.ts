import { CART_MAX_QTY_PER_LINE, SKU_MAX_LENGTH } from '@composable/shared-types';
import { z } from 'zod';
import {
  MAX_LOAD_MS,
  MAX_PREFETCH_BYTES,
  PATH_MAX_LENGTH,
  PRODUCT_ID_MAX_LENGTH,
  SESSION_ID_MAX_LENGTH,
  SLUG_MAX_LENGTH,
} from '../constants.js';

// The browser is untrusted: every field is bounded so one event cannot bloat the stream or the database.
const baseEventShape = {
  sessionId: z.string().min(1).max(SESSION_ID_MAX_LENGTH),
  occurredAt: z.iso.datetime(),
};

const pageViewSchema = z.object({
  ...baseEventShape,
  type: z.literal('page_view'),
  path: z.string().min(1).max(PATH_MAX_LENGTH),
});

const productViewSchema = z.object({
  ...baseEventShape,
  type: z.literal('product_view'),
  productId: z.string().min(1).max(PRODUCT_ID_MAX_LENGTH),
  slug: z.string().min(1).max(SLUG_MAX_LENGTH),
  loadMs: z.number().min(0).max(MAX_LOAD_MS).optional(),
});

const prefetchIssuedSchema = z.object({
  ...baseEventShape,
  type: z.literal('prefetch_issued'),
  slug: z.string().min(1).max(SLUG_MAX_LENGTH),
  bytes: z.number().int().min(0).max(MAX_PREFETCH_BYTES),
  probability: z.number().min(0).max(1).optional(),
});

const prefetchHitSchema = z.object({
  ...baseEventShape,
  type: z.literal('prefetch_hit'),
  slug: z.string().min(1).max(SLUG_MAX_LENGTH),
  loadMs: z.number().min(0).max(MAX_LOAD_MS),
});

const addToCartSchema = z.object({
  ...baseEventShape,
  type: z.literal('add_to_cart'),
  sku: z.string().min(1).max(SKU_MAX_LENGTH),
  qty: z.number().int().min(1).max(CART_MAX_QTY_PER_LINE),
});

const checkoutStartSchema = z.object({
  ...baseEventShape,
  type: z.literal('checkout_start'),
});

// The discriminator must cover every event type in shared-types; the test checks this list.
export const analyticsEventSchema = z.discriminatedUnion('type', [
  pageViewSchema,
  productViewSchema,
  addToCartSchema,
  checkoutStartSchema,
  prefetchIssuedSchema,
  prefetchHitSchema,
]);

export type AnalyticsEventInput = z.output<typeof analyticsEventSchema>;

export function createBatchSchema(maxEvents: number) {
  return z.object({
    events: z.array(analyticsEventSchema).min(1).max(maxEvents),
  });
}
