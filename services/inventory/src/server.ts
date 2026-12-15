import { fileURLToPath } from 'node:url';
import { loadInventoryConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger, setActiveLogger } from '@composable/logger';
import { closeHttpServer, installShutdown } from '@composable/service-runtime';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { startOrderPaidConsumer } from './events/order-paid.consumer.js';
import { createStockPublisher } from './events/stock.publisher.js';
import { ProcessedEventModel } from './models/processed-event.model.js';
import { StockModel } from './models/stock.model.js';
import { createStockService } from './services/stock.service.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const runtime = loadRuntimeConfig(process.env);
const logger = createLogger({ service: 'inventory', level: runtime.LOG_LEVEL });
setActiveLogger(logger);

async function main(): Promise<void> {
  const config = loadInventoryConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  await Promise.all([StockModel.init(), ProcessedEventModel.init()]);

  // Commands use the main connection; the blocking consumer read gets its own.
  const redis = new Redis(config.REDIS_URL);
  const publisher = createStockPublisher(redis, {
    stream: config.STREAM_STOCK,
    maxLen: config.STREAM_MAXLEN,
  });
  const stock = createStockService(publisher);

  const consumer = await startOrderPaidConsumer(
    redis.duplicate(),
    {
      stream: config.STREAM_ORDERS,
      group: config.CONSUMER_GROUP,
      consumer: config.CONSUMER_NAME,
      deadLetterStream: config.STREAM_DEAD_LETTER,
      maxRetries: config.CONSUMER_MAX_RETRIES,
      claimIdleMs: config.CONSUMER_CLAIM_IDLE_MS,
      blockMs: config.CONSUMER_BLOCK_MS,
    },
    stock,
  );

  const server = createApp(stock, logger).listen(config.INVENTORY_PORT, () => {
    logger.info('inventory service listening', { port: config.INVENTORY_PORT });
  });

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => closeHttpServer(server),
    cleanup: [
      () => consumer.stop(),
      () => {
        redis.disconnect();
      },
      () => mongoose.disconnect(),
    ],
  });
}

main().catch((error: unknown) => {
  logger.error('inventory service failed to start', { error });
  process.exitCode = 1;
});
