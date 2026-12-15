import { fileURLToPath } from 'node:url';
import { createPubSub } from '@composable/event-bus';
import { loadCartConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger } from '@composable/logger';
import { closeHttpServer, installShutdown } from '@composable/service-runtime';
import { EVENT_NAMES } from '@composable/shared-types';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { lookupVariants } from './catalog-client.js';
import { startOrderPaidConsumer } from './events/order-paid.consumer.js';
import { CartOrderLedgerModel } from './models/order-ledger.model.js';
import { createMongooseCartRepository } from './repository/cart.repository.js';
import { createMongooseOrderLedger } from './repository/order-ledger.repository.js';
import { createCartService } from './services/cart.service.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const runtime = loadRuntimeConfig(process.env);
const logger = createLogger({ service: 'cart', level: runtime.LOG_LEVEL });

async function main(): Promise<void> {
  const config = loadCartConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  await CartOrderLedgerModel.init();

  // Commands and pub/sub use the main connection; the blocking consumer read gets its own.
  const redis = new Redis(config.REDIS_URL);
  const pubsub = createPubSub(redis);
  const cart = createCartService({
    repository: createMongooseCartRepository(),
    orderLedger: createMongooseOrderLedger(),
    lookupVariants: (skus) => lookupVariants(config.SERVICE_URL_CATALOG, skus),
    publishCartUpdated: (event) => pubsub.publish(EVENT_NAMES.cartUpdated, event),
    now: () => new Date(),
  });

  const consumer = await startOrderPaidConsumer(
    redis.duplicate(),
    {
      stream: config.STREAM_ORDERS,
      group: config.CART_CONSUMER_GROUP,
      consumer: config.CART_CONSUMER_NAME,
      deadLetterStream: config.STREAM_DEAD_LETTER,
      maxRetries: config.CONSUMER_MAX_RETRIES,
      claimIdleMs: config.CONSUMER_CLAIM_IDLE_MS,
      blockMs: config.CONSUMER_BLOCK_MS,
    },
    cart,
  );

  const server = createApp(cart, config.GATEWAY_SIGNING_KEY, logger).listen(
    config.CART_PORT,
    () => {
      logger.info('cart service listening', { port: config.CART_PORT });
    },
  );

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => closeHttpServer(server),
    cleanup: [
      () => consumer.stop(),
      () => pubsub.close(),
      () => {
        redis.disconnect();
      },
      () => mongoose.disconnect(),
    ],
  });
}

main().catch((error: unknown) => {
  logger.error('cart service failed to start', { error });
  process.exitCode = 1;
});
