import type { GatewayEnv } from '@composable/config';
import { createLogger, type Logger } from '@composable/logger';
import { accessLog, createErrorHandler, requestId } from '@composable/service-runtime';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit, type Store } from 'express-rate-limit';
import helmet from 'helmet';
import { buildRoutes } from './config/routes.js';
import { ok, fail } from './http/envelope.js';
import { authenticate, stripForgedIdentity } from './middleware/identity.js';
import { createProxyHandler } from './proxy/proxy.js';

export interface GatewayOptions {
  config: GatewayEnv;
  // Omitted in unit tests, where express-rate-limit uses its in-memory store.
  rateLimitStore?: Store;
  analyticsRateLimitStore?: Store;
  logger?: Logger;
}

const silentLogger = createLogger({ service: 'gateway', level: 'error', silent: true });

// Order matters: each layer assumes the ones above it already ran. See learning/phase-1.4.md.
export function createApp({
  config,
  rateLimitStore,
  analyticsRateLimitStore,
  logger = silentLogger,
}: GatewayOptions): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(helmet());

  // Health is checked before rate limiting and auth so load balancers never get throttled.
  app.get('/health', (_req, res) => {
    res.json(ok({ status: 'ok' }));
  });

  app.use(cors({ origin: config.FRONTEND_ORIGIN, credentials: true }));
  app.use(cookieParser());
  app.use(
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.RATE_LIMIT_MAX,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      store: rateLimitStore,
    }),
  );
  app.use(
    '/api/analytics',
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      limit: config.ANALYTICS_RATE_LIMIT_MAX,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      store: analyticsRateLimitStore,
    }),
  );
  app.use(requestId());
  app.use(accessLog(logger));
  app.use(stripForgedIdentity());
  app.use(authenticate(config.JWT_SECRET));
  app.use(createProxyHandler(buildRoutes(config), config.GATEWAY_SIGNING_KEY));

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(createErrorHandler(logger));
  return app;
}
