import {
  STOCK_CHANGE_REASONS,
  type CartUpdatedEvent,
  type OrderPaidEvent,
  type StockChangedEvent,
} from '@composable/shared-types';
import { z } from 'zod';

// Schemas check data that arrives from Redis, which this service does not own.
const isoTimestamp = z.string().min(1);

export const stockChangedSchema: z.ZodType<StockChangedEvent> = z.object({
  sku: z.string().min(1),
  onHand: z.number().int(),
  reserved: z.number().int(),
  delta: z.number().int(),
  reason: z.enum(STOCK_CHANGE_REASONS),
  occurredAt: isoTimestamp,
});

export const orderPaidSchema: z.ZodType<OrderPaidEvent> = z.object({
  orderId: z.string().min(1),
  userId: z.string().min(1),
  lines: z.array(z.object({ sku: z.string().min(1), qty: z.number().int().positive() })),
  amountTotal: z.number().int().nonnegative(),
  currency: z.string().length(3),
  occurredAt: isoTimestamp,
});

export const cartUpdatedSchema: z.ZodType<CartUpdatedEvent> = z.object({
  userId: z.string().min(1),
  cartId: z.string().min(1),
  itemCount: z.number().int().nonnegative(),
  subtotal: z.number().int().nonnegative(),
  occurredAt: isoTimestamp,
});
