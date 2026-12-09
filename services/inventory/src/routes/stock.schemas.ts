import { z } from 'zod';

// A single request cannot move more units than this; bulk moves belong in a batch job.
const MAX_QUANTITY_PER_REQUEST = 10_000;
const MAX_SKU_LENGTH = 64;

export const skuSchema = z.string().trim().min(1).max(MAX_SKU_LENGTH);

export const quantityBodySchema = z.object({
  qty: z.number().int().min(1).max(MAX_QUANTITY_PER_REQUEST),
});
