import type { OrderPaidEvent } from '@composable/shared-types';
import { z } from 'zod';

// reservedQty is optional because events from before phase 2.3 do not carry it. It must be listed here:
// zod strips unknown keys, and a stripped reservedQty makes inventory clear the full qty.
const orderLineSchema = z.object({
  sku: z.string().min(1),
  qty: z.number().int().positive(),
  reservedQty: z.number().int().nonnegative().optional(),
});

// userId must be listed even though inventory ignores it: zod strips unknown keys, and the cart service needs it.
export const orderPaidSchema: z.ZodType<OrderPaidEvent> = z.object({
  orderId: z.string().min(1),
  userId: z.string().min(1),
  lines: z.array(orderLineSchema).min(1),
  amountTotal: z.number().int().nonnegative(),
  currency: z.string().length(3),
  occurredAt: z.string().min(1),
});
