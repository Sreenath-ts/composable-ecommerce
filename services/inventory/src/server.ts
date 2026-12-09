import { fileURLToPath } from 'node:url';
import { loadInventoryConfig } from '@composable/config';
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

  const server = createApp(stock).listen(config.INVENTORY_PORT, () => {
    console.info(`inventory service listening on port ${config.INVENTORY_PORT}`);
  });

  process.once('SIGTERM', () => {
    server.close();
    void consumer.stop().then(() => redis.disconnect());
  });
}

main().catch((error: unknown) => {
  console.error('inventory service failed to start', error);
  process.exitCode = 1;
});
