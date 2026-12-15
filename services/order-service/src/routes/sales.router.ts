import { Router, type Request, type Response } from 'express';
import { fail, ok } from '../http/envelope.js';
import { salesHeatmap, salesSummary } from '../services/sales-report.js';
import { salesRangeSchema } from './sales.schemas.js';

// Mounted only behind the gateway's admin route, which checks the role before the request arrives.
export function createSalesRouter(): Router {
  const router = Router();

  router.get('/summary', async (_req: Request, res: Response) => {
    res.json(ok(await salesSummary(new Date())));
  });

  router.get('/heatmap', async (req: Request, res: Response) => {
    const range = salesRangeSchema.safeParse(req.query);
    if (!range.success) {
      res.status(400).json(fail(range.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }
    res.json(ok(await salesHeatmap(range.data.from, range.data.to)));
  });

  return router;
}
