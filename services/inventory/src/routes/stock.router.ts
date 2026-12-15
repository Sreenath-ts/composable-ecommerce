import { Router, type Request, type Response } from 'express';
import { fail, ok } from '../http/envelope.js';
import type { StockOutcome, StockService } from '../services/stock.service.js';
import {
  onHandBodySchema,
  quantityBodySchema,
  skuSchema,
  stockListQuerySchema,
} from './stock.schemas.js';

type QuantityOperation = (sku: string, qty: number) => Promise<StockOutcome>;

export function createStockRouter(stock: StockService): Router {
  const router = Router();

  // Admin-only at the gateway; the list is paged so a large catalog never returns in one response.
  router.get('/', async (req, res) => {
    const query = stockListQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json(fail(query.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }
    res.json(ok(await stock.list(query.data)));
  });

  router.put('/:sku/on-hand', async (req, res) => {
    const sku = parseSku(req, res);
    const body = onHandBodySchema.safeParse(req.body);
    if (sku === null) {
      return;
    }
    if (!body.success) {
      res.status(400).json(fail(body.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }
    const outcome = await stock.setOnHand(sku, body.data.onHand);
    if (outcome.status === 'unknown') {
      res.status(404).json(fail('Unknown SKU'));
      return;
    }
    if (outcome.status === 'below-reserved') {
      res.status(409).json(fail('On hand cannot be below reserved units'));
      return;
    }
    res.json(ok(outcome.stock));
  });

  router.get('/:sku', async (req, res) => {
    const sku = parseSku(req, res);
    if (sku === null) {
      return;
    }
    const view = await stock.get(sku);
    if (view === null) {
      res.status(404).json(fail('Unknown SKU'));
      return;
    }
    res.json(ok(view));
  });

  router.post('/:sku/reserve', quantityRoute(stock.reserve));
  router.post('/:sku/release', quantityRoute(stock.release));

  router.post('/:sku/restock', async (req, res) => {
    const sku = parseSku(req, res);
    const body = quantityBodySchema.safeParse(req.body);
    if (sku === null) {
      return;
    }
    if (!body.success) {
      res.status(400).json(fail(body.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }
    res.json(ok(await stock.restock(sku, body.data.qty)));
  });

  return router;
}

// Reserve and release share one response mapping: 409 when the stock cannot cover the quantity.
function quantityRoute(operation: QuantityOperation) {
  return async (req: Request, res: Response): Promise<void> => {
    const sku = parseSku(req, res);
    const body = quantityBodySchema.safeParse(req.body);
    if (sku === null) {
      return;
    }
    if (!body.success) {
      res.status(400).json(fail(body.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }

    const outcome = await operation(sku, body.data.qty);
    if (outcome.status === 'unknown') {
      res.status(404).json(fail('Unknown SKU'));
      return;
    }
    if (outcome.status === 'insufficient') {
      res.status(409).json(fail('Insufficient stock'));
      return;
    }
    res.json(ok(outcome.stock));
  };
}

// Returns null and sends the 400 itself, so callers only handle the valid case.
function parseSku(req: Request, res: Response): string | null {
  const parsed = skuSchema.safeParse(req.params.sku);
  if (!parsed.success) {
    res.status(400).json(fail('Invalid SKU'));
    return null;
  }
  return parsed.data;
}
