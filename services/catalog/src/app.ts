import { createLogger, type Logger } from '@composable/logger';
import {
  accessLog,
  createErrorHandler,
  healthRouter,
  requestId,
} from '@composable/service-runtime';
import express, { type Express } from 'express';
import { fail } from './http/envelope.js';
import type { ProductRepository } from './repository/product.repository.js';
import { createProductsRouter } from './routes/products.router.js';
import { createVariantsRouter } from './routes/variants.router.js';

const silentLogger = createLogger({ service: 'catalog', level: 'error', silent: true });

export function createApp(repository: ProductRepository, logger: Logger = silentLogger): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRouter());
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(express.json());

  app.use('/api/catalog', createProductsRouter(repository));
  app.use('/api/catalog', createVariantsRouter(repository));

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
