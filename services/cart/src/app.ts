import express, { type ErrorRequestHandler, type Express } from 'express';
import { fail } from './http/envelope.js';
import { requireUser } from './http/identity.js';
import { createCartRouter } from './routes/cart.router.js';
import type { CartService } from './services/cart.service.js';

export function createApp(cart: CartService, signingKey: string): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/api/cart', requireUser(signingKey), createCartRouter(cart));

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
  if (isMalformedBody(error)) {
    res.status(400).json(fail('Malformed request'));
    return;
  }
  console.error('Unhandled cart error', error);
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
