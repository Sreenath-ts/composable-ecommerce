import { fileURLToPath } from 'node:url';
import { createPubSub } from '@composable/event-bus';
import { loadCartConfig } from '@composable/config';
import { EVENT_NAMES } from '@composable/shared-types';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { lookupVariants } from './catalog-client.js';
import { createMongooseCartRepository } from './repository/cart.repository.js';
import { createCartService } from './services/cart.service.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

async function main(): Promise<void> {
  const config = loadCartConfig(process.env);
  await mongoose.connect(config.MONGO_URI);

  const redis = new Redis(config.REDIS_URL);
  const pubsub = createPubSub(redis);
  const cart = createCartService({
    repository: createMongooseCartRepository(),
    lookupVariants: (skus) => lookupVariants(config.SERVICE_URL_CATALOG, skus),
    publishCartUpdated: (event) => pubsub.publish(EVENT_NAMES.cartUpdated, event),
    now: () => new Date(),
  });

  const server = createApp(cart, config.GATEWAY_SIGNING_KEY).listen(config.CART_PORT, () => {
    console.info(`cart service listening on port ${config.CART_PORT}`);
  });

  process.once('SIGTERM', () => {
    server.close();
    pubsub.close();
    redis.disconnect();
  });
}

main().catch((error: unknown) => {
  console.error('cart service failed to start', error);
  process.exitCode = 1;
});
