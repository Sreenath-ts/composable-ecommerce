import type { ProductPageDto } from '@composable/shared-types';
import { Router, type Response } from 'express';
import { fail, ok } from '../http/envelope.js';
import type { ProductRepository } from '../repository/product.repository.js';
import { decodeCursor, encodeCursor } from './cursor.js';
import { listQuerySchema } from './query.js';

export function createProductsRouter(repository: ProductRepository): Router {
  const router = Router();

  router.get('/products', async (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      sendBadRequest(res, parsed.error.issues.map((issue) => issue.message).join('; '));
      return;
    }

    const { cursor, limit, ...filters } = parsed.data;
    const afterId = cursor === undefined ? undefined : decodeCursor(cursor);
    if (cursor !== undefined && afterId === null) {
      sendBadRequest(res, 'Invalid cursor');
      return;
    }

    // One extra row tells us whether another page exists without a count query.
    const rows = await repository.list({
      ...filters,
      afterId: afterId ?? undefined,
      limit: limit + 1,
    });
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const lastItem = items.at(-1);

    const page: ProductPageDto = {
      items,
      nextCursor: hasMore && lastItem ? encodeCursor(lastItem.id) : null,
    };
    res.json(ok(page));
  });

  router.get('/products/:slug', async (req, res) => {
    const product = await repository.findBySlug(req.params.slug);
    if (product === null) {
      res.status(404).json(fail('Product not found'));
      return;
    }
    res.json(ok(product));
  });

  return router;
}

function sendBadRequest(res: Response, message: string): void {
  res.status(400).json(fail(message));
}
