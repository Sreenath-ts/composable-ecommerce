import type { AuthEnv } from '@composable/config';
import { createLogger, type Logger } from '@composable/logger';
import {
  accessLog,
  createErrorHandler,
  healthRouter,
  requestId,
} from '@composable/service-runtime';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { fail } from './http/envelope.js';
import { createAuthRouter } from './routes/auth.router.js';

const silentLogger = createLogger({ service: 'auth', level: 'error', silent: true });

export function createApp(config: AuthEnv, logger: Logger = silentLogger): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(healthRouter());
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(express.json());
  app.use(cookieParser());

  app.use('/api/auth', createAuthRouter(config));

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
