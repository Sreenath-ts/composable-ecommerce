import { createLogger, type Logger } from '@composable/logger';
import {
  accessLog,
  createErrorHandler,
  healthRouter,
  requestId,
} from '@composable/service-runtime';
import express, { type Express } from 'express';
import { fail } from './http/envelope.js';
import { requireUser } from './http/identity.js';
import { createOrderRouter } from './routes/order.router.js';
import { createPaymentsRouter } from './routes/payments.router.js';
import { createSalesRouter } from './routes/sales.router.js';
import type { OrderDeps } from './services/order-deps.js';

const silentLogger = createLogger({ service: 'order-service', level: 'error', silent: true });

export function createApp(
  deps: OrderDeps,
  signingKey: string,
  logger: Logger = silentLogger,
): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRouter());
  app.use(requestId());
  app.use(accessLog(logger));

  // Public and raw first: the webhook must reach its raw-body parser before any JSON parser runs.
  app.use('/api/payments', createPaymentsRouter(deps));

  app.use(express.json());
  app.use('/api/orders', requireUser(signingKey), createOrderRouter(deps));
  app.use('/api/admin/sales', createSalesRouter());

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
