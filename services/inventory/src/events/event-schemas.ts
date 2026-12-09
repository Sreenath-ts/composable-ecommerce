import type { OrderPaidEvent } from '@composable/shared-types';
import { z } from 'zod';

const orderLineSchema = z.object({
  sku: z.string().min(1),
  qty: z.number().int().positive(),
});

export const orderPaidSchema: z.ZodType<OrderPaidEvent> = z.object({
  orderId: z.string().min(1),
  lines: z.array(orderLineSchema).min(1),
  amountTotal: z.number().int().nonnegative(),
  currency: z.string().length(3),
  occurredAt: z.string().min(1),
});
