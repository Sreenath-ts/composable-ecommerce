import { CART_MAX_QTY_PER_LINE, SKU_MAX_LENGTH } from '@composable/shared-types';
import { z } from 'zod';
import { MAX_MERGE_LINES } from '../constants.js';

export const skuSchema = z.string().trim().min(1).max(SKU_MAX_LENGTH);

// Zero is allowed: it is how a client removes a line.
export const setLineBodySchema = z.object({
  qty: z.number().int().min(0).max(CART_MAX_QTY_PER_LINE),
});

export const mergeBodySchema = z.object({
  lines: z
    .array(
      z.object({
        sku: skuSchema,
        qty: z.number().int().min(1).max(CART_MAX_QTY_PER_LINE),
      }),
    )
    .max(MAX_MERGE_LINES),
});
