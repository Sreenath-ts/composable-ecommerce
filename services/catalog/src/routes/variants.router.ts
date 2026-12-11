import { SKU_MAX_LENGTH, type VariantLookupDto } from '@composable/shared-types';
import { Router } from 'express';
import { z } from 'zod';
import { fail, ok } from '../http/envelope.js';
import type { ProductRepository } from '../repository/product.repository.js';

const MAX_LOOKUP_SKUS = 50;

const lookupBodySchema = z.object({
  skus: z.array(z.string().trim().min(1).max(SKU_MAX_LENGTH)).min(1).max(MAX_LOOKUP_SKUS),
});

// The cart service prices a whole cart in one call, so a 10-line cart costs one round trip.
export function createVariantsRouter(repository: ProductRepository): Router {
  const router = Router();

  router.post('/variants/lookup', async (req, res) => {
    const body = lookupBodySchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json(fail('Invalid SKU list'));
      return;
    }
    const variants = await repository.findVariantsBySkus([...new Set(body.data.skus)]);
    const payload: VariantLookupDto = { variants };
    res.json(ok(payload));
  });

  return router;
}
