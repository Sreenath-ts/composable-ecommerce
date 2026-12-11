import { fileURLToPath } from 'node:url';
import { loadOrderConfig } from '@composable/config';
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

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const CURRENCY = 'INR';

async function main(): Promise<void> {
  const config = loadOrderConfig(process.env);
  await mongoose.connect(config.MONGO_URI);

  const redis = new Redis(config.REDIS_URL);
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

  const server = createApp(deps, config.GATEWAY_SIGNING_KEY).listen(config.ORDER_PORT, () => {
    console.info(`order service listening on port ${config.ORDER_PORT}`);
  });

  const reconcileTimer = setInterval(() => {
    reconcileStalePending(deps).catch((error: unknown) => {
      console.error('reconcile run failed', error);
    });
  }, config.RECONCILE_INTERVAL_MS);

  process.once('SIGTERM', () => {
    clearInterval(reconcileTimer);
    server.close();
    redis.disconnect();
  });
}

main().catch((error: unknown) => {
  console.error('order service failed to start', error);
  process.exitCode = 1;
});
