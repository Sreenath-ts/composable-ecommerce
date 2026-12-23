import { createLogger, type Logger } from '@composable/logger';
import {
  accessLog,
  createErrorHandler,
  healthRouter,
  requestId,
} from '@composable/service-runtime';
import express, { type Express } from 'express';
import { fail } from './http/envelope.js';
import { createStockRouter } from './routes/stock.router.js';
import type { StockService } from './services/stock.service.js';

const silentLogger = createLogger({ service: 'inventory', level: 'error', silent: true });

export function createApp(stock: StockService, logger: Logger = silentLogger): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRouter());
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(express.json());

  app.use('/api/inventory', createStockRouter(stock));

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
