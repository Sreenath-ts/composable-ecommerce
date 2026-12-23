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
import { createCartRouter } from './routes/cart.router.js';
import type { CartService } from './services/cart.service.js';

const silentLogger = createLogger({ service: 'cart', level: 'error', silent: true });

export function createApp(
  cart: CartService,
  signingKey: string,
  logger: Logger = silentLogger,
): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRouter());
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(express.json());

  app.use('/api/cart', requireUser(signingKey), createCartRouter(cart));

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
