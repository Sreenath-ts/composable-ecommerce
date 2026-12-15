import { z } from 'zod';

// A single request cannot move more units than this; bulk moves belong in a batch job.
const MAX_QUANTITY_PER_REQUEST = 10_000;
const MAX_SKU_LENGTH = 64;
const MAX_ON_HAND = 1_000_000;
const MAX_SEARCH_LENGTH = 64;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export const skuSchema = z.string().trim().min(1).max(MAX_SKU_LENGTH);

export const quantityBodySchema = z.object({
  qty: z.number().int().min(1).max(MAX_QUANTITY_PER_REQUEST),
});

export const stockListQuerySchema = z.object({
  search: z.string().trim().max(MAX_SEARCH_LENGTH).default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export const onHandBodySchema = z.object({
  onHand: z.number().int().min(0).max(MAX_ON_HAND),
});
