import type { OrderPaidEvent } from '@composable/shared-types';
import { z } from 'zod';

// reservedQty is listed so zod keeps it; the cart ignores it, but the schema must match the full event type.
const orderLineSchema = z.object({
  sku: z.string().min(1),
  qty: z.number().int().positive(),
  reservedQty: z.number().int().nonnegative().optional(),
});

export const orderPaidSchema: z.ZodType<OrderPaidEvent> = z.object({
  orderId: z.string().min(1),
  userId: z.string().min(1),
  lines: z.array(orderLineSchema).min(1),
  amountTotal: z.number().int().nonnegative(),
  currency: z.string().length(3),
  occurredAt: z.string().min(1),
});
