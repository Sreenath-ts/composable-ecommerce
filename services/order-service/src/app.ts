import express, { type ErrorRequestHandler, type Express } from 'express';
import { fail } from './http/envelope.js';
import { requireUser } from './http/identity.js';
import { createOrderRouter } from './routes/order.router.js';
import { createPaymentsRouter } from './routes/payments.router.js';
import { createSalesRouter } from './routes/sales.router.js';
import type { OrderDeps } from './services/order-deps.js';
import { OrderError } from './services/order-errors.js';

export function createApp(deps: OrderDeps, signingKey: string): Express {
  const app = express();
  app.disable('x-powered-by');

  // Public and raw first: the webhook must reach its raw-body parser before any JSON parser runs.
  app.use('/api/payments', createPaymentsRouter(deps));

  app.use(express.json());
  app.use('/api/orders', requireUser(signingKey), createOrderRouter(deps));
  app.use('/api/admin/sales', createSalesRouter());

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(errorHandler);
  return app;
}

// Express treats a handler as an error handler only when it declares four parameters,
// so the unused next argument has to stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof OrderError) {
    res.status(error.status).json(fail(error.message));
    return;
  }
  if (isMalformedBody(error)) {
    res.status(400).json(fail('Malformed request'));
    return;
  }
  console.error('Unhandled order error', error);
  res.status(500).json(fail('Internal server error'));
};

// Body parsers attach a 4xx status to the error they throw; that is the client's fault, not ours.
function isMalformedBody(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return false;
  }
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500;
}
