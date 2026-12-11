import express, { Router, type Request, type Response } from 'express';
import { ok, fail } from '../http/envelope.js';
import { WEBHOOK_BODY_LIMIT } from '../constants.js';
import type { OrderDeps } from '../services/order-deps.js';
import { handleWebhook } from '../services/webhook.service.js';

// Mounted before the app's JSON parser. The signature covers the exact bytes Razorpay sent, so
// this route must receive them untouched.
export function createPaymentsRouter(deps: OrderDeps): Router {
  const router = Router();

  router.post(
    '/webhook',
    express.raw({ type: 'application/json', limit: WEBHOOK_BODY_LIMIT }),
    async (req: Request, res: Response) => {
      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json(fail('Webhook body must be JSON'));
        return;
      }
      const outcome = await handleWebhook(deps, req.body, req.headers);
      res.json(ok({ outcome }));
    },
  );

  return router;
}
