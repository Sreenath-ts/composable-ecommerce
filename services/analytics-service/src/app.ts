import { createLogger, type Logger } from '@composable/logger';
import {
  accessLog,
  createErrorHandler,
  healthRouter,
  requestId,
} from '@composable/service-runtime';
import express, { type Express, type Router } from 'express';
import { fail } from './http/envelope.js';

export interface AppOptions {
  routers: readonly Router[];
  maxBodyBytes: number;
  logger?: Logger;
}

const silentLogger = createLogger({ service: 'analytics', level: 'error', silent: true });

export function createApp({ routers, maxBodyBytes, logger = silentLogger }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRouter());
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(express.json({ limit: maxBodyBytes }));

  for (const router of routers) {
    app.use('/api/analytics', router);
  }

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
