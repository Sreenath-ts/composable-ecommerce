import { Router, type Request, type Response } from 'express';
import { fail, ok } from '../http/envelope.js';
import { currentUserId } from '../http/identity.js';
import type { CartOutcome, CartService } from '../services/cart.service.js';
import { mergeBodySchema, setLineBodySchema, skuSchema } from './cart.schemas.js';

// Routes run behind requireUser, so every handler can trust currentUserId(res).
export function createCartRouter(cart: CartService): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    sendOutcome(res, await cart.getCart(currentUserId(res)));
  });

  router.put('/lines/:sku', async (req: Request, res: Response) => {
    const sku = skuSchema.safeParse(req.params.sku);
    const body = setLineBodySchema.safeParse(req.body);
    if (!sku.success || !body.success) {
      res.status(400).json(fail('Invalid line'));
      return;
    }
    sendOutcome(res, await cart.setLine(currentUserId(res), sku.data, body.data.qty));
  });

  router.post('/merge', async (req: Request, res: Response) => {
    const body = mergeBodySchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json(fail('Invalid guest cart'));
      return;
    }
    sendOutcome(res, await cart.mergeGuestLines(currentUserId(res), body.data.lines));
  });

  return router;
}

// 503 tells the client the catalog is down, so it keeps its local state and retries later.
function sendOutcome(res: Response, outcome: CartOutcome): void {
  if (outcome.status === 'ok') {
    res.json(ok(outcome.view));
    return;
  }
  if (outcome.status === 'unknown-sku') {
    res.status(400).json(fail(`Unknown SKU: ${outcome.sku}`));
    return;
  }
  res.status(503).json(fail('Catalog unavailable'));
}
