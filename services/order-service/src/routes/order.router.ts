import { Router, type Request, type Response } from 'express';
import { USER_ID_HEADER, USER_SIGNATURE_HEADER } from '@composable/internal-auth';
import { ORDER_LIST_LIMIT } from '../constants.js';
import { fail, ok } from '../http/envelope.js';
import { currentUserId } from '../http/identity.js';
import type { OrderDeps } from '../services/order-deps.js';
import { OrderError } from '../services/order-errors.js';
import { createOrder } from '../services/create-order.js';
import { toOrderDto } from '../services/order-queries.js';
import { verifyPayment } from '../services/verify-payment.js';
import { orderIdSchema, verifyBodySchema } from './order.schemas.js';

// Only the two identity headers are forwarded; nothing else from the browser reaches the cart.
function identityHeaders(req: Request): Record<string, string> {
  const userId = req.headers[USER_ID_HEADER];
  const signature = req.headers[USER_SIGNATURE_HEADER];
  if (typeof userId !== 'string' || typeof signature !== 'string') {
    return {};
  }
  return { [USER_ID_HEADER]: userId, [USER_SIGNATURE_HEADER]: signature };
}

export function createOrderRouter(deps: OrderDeps): Router {
  const router = Router();

  router.post('/', async (req: Request, res: Response) => {
    const result = await createOrder(deps, currentUserId(res), identityHeaders(req));
    res.status(201).json(ok(result));
  });

  router.get('/', async (_req: Request, res: Response) => {
    const records = await deps.repository.findRecentByUser(currentUserId(res), ORDER_LIST_LIMIT);
    res.json(ok(records.map(toOrderDto)));
  });

  router.post('/verify', async (req: Request, res: Response) => {
    const body = verifyBodySchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json(fail('Payment details are incomplete'));
      return;
    }
    res.json(ok(await verifyPayment(deps, currentUserId(res), body.data)));
  });

  router.get('/:orderId', async (req: Request, res: Response) => {
    const orderId = orderIdSchema.safeParse(req.params.orderId);
    if (!orderId.success) {
      res.status(400).json(fail('Invalid order id'));
      return;
    }
    const record = await deps.repository.findByOrderId(orderId.data);
    if (record === null || record.userId !== currentUserId(res)) {
      throw new OrderError(404, 'Order not found');
    }
    res.json(ok(toOrderDto(record)));
  });

  return router;
}
