import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadOrderConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger, setActiveLogger } from '@composable/logger';
import {
  closeHttpServer,
  configureHealth,
  installShutdown,
  registerHealthCheck,
} from '@composable/service-runtime';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { readCartLines } from './clients/cart-client.js';
import { lookupPrices } from './clients/catalog-client.js';
import { releaseStock, reserveStock } from './clients/inventory-client.js';
import { createRazorpayProvider } from './payments/razorpay-client.js';
import { createOrderEvents } from './events/order-events.js';
import { createMongooseOrderRepository } from './repository/order.repository.js';
import type { OrderDeps } from './services/order-deps.js';
import { reconcileStalePending } from './services/reconcile.js';

// Local runs read the root .env; containers have none and receive their env from Compose.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const CURRENCY = 'INR';

const runtime = loadRuntimeConfig(process.env);
configureHealth({ timeoutMs: runtime.HEALTH_CHECK_TIMEOUT_MS });
const logger = createLogger({ service: 'order-service', level: runtime.LOG_LEVEL });


setActiveLogger(logger);

async function main(): Promise<void> {
  const config = loadOrderConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  registerHealthCheck('mongo', () => mongoose.connection.readyState === 1);

  const redis = new Redis(config.REDIS_URL);

  registerHealthCheck('redis', async () => (await redis.ping()) === 'PONG');
  const deps: OrderDeps = {
    repository: createMongooseOrderRepository(),
    payments: createRazorpayProvider(config.RAZORPAY_KEY_ID, config.RAZORPAY_KEY_SECRET),
    readCart: (headers) => readCartLines(config.SERVICE_URL_CART, headers),
    lookupPrices: (skus) => lookupPrices(config.SERVICE_URL_CATALOG, skus),
    reserve: (sku, qty) => reserveStock(config.SERVICE_URL_INVENTORY, sku, qty),
    release: (sku, qty) => releaseStock(config.SERVICE_URL_INVENTORY, sku, qty),
    events: createOrderEvents(redis, {
      stream: config.STREAM_ORDERS,
      maxLen: config.STREAM_MAXLEN,
    }),
    keyId: config.RAZORPAY_KEY_ID,
    keySecret: config.RAZORPAY_KEY_SECRET,
    webhookSecret: config.RAZORPAY_WEBHOOK_SECRET,
    currency: CURRENCY,
    pendingTtlMs: config.ORDER_PENDING_TTL_MS,
    now: () => new Date(),
    newOrderId: () => crypto.randomUUID(),
  };

  const server = createApp(deps, config.GATEWAY_SIGNING_KEY, logger).listen(
    config.ORDER_PORT,
    () => {
      logger.info('order service listening', { port: config.ORDER_PORT });
    },
  );

  const reconcileTimer = setInterval(() => {
    reconcileStalePending(deps).catch((error: unknown) => {
      logger.error('reconcile run failed', { error });
    });
  }, config.RECONCILE_INTERVAL_MS);

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => {
      clearInterval(reconcileTimer);
      return closeHttpServer(server);
    },
    cleanup: [
      () => {
        redis.disconnect();
      },
      () => mongoose.disconnect(),
    ],
  });
}

main().catch((error: unknown) => {
  logger.error('order service failed to start', { error });
  process.exitCode = 1;
});
