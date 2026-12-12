import { PRODUCT_CATEGORIES } from '@composable/shared-types';
import { z } from 'zod';

const DEFAULT_PAGE_SIZE = 10;
// Caps the work one request can ask Mongo for.
const MAX_PAGE_SIZE = 100;
// Keeps the search term short; a substring scan over names gets costlier as the term grows.
const MAX_SEARCH_LENGTH = 100;

export const listQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(MAX_SEARCH_LENGTH).optional(),
    category: z.enum(PRODUCT_CATEGORIES).optional(),
    minPricePaise: z.coerce.number().int().min(0).optional(),
    maxPricePaise: z.coerce.number().int().min(0).optional(),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    cursor: z.string().min(1).optional(),
  })
  .refine(
    (query) =>
      query.minPricePaise === undefined ||
      query.maxPricePaise === undefined ||
      query.minPricePaise <= query.maxPricePaise,
    { message: 'minPricePaise must not be greater than maxPricePaise', path: ['minPricePaise'] },
  );

export type ListQueryInput = z.infer<typeof listQuerySchema>;
