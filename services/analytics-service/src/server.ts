import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { eventTtlSeconds, loadAnalyticsConfig, loadRuntimeConfig } from '@composable/config';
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
import { createStreamWriter } from './ingest/stream-writer.js';
import { createAnalyticsEventModel } from './models/analytics-event.model.js';
import { createMongooseEventRepository } from './repository/event.repository.js';
import { createCatalogClient } from './catalog/catalog-client.js';
import { createPrefetchMetricsSource } from './metrics/prefetch-metrics.source.js';
import { NEXT_PRODUCTS_PER_PRODUCT } from './constants.js';
import { createAnalyticsRouter } from './routes/analytics.router.js';
import { createPredictionRouter } from './routes/prediction.router.js';
import { createNextProductsModel } from './prediction/next-products.model.js';
import { createNextProductsStore } from './prediction/next-products.store.js';
import { createPredictionService } from './prediction/next-products.service.js';
import { startNextProductsJob } from './prediction/next-products-job.js';
import { startBulkWorker } from './worker/bulk-worker.js';

const DAY_MS = 86_400_000;

// Local runs read the root .env; containers have none and receive their env from Compose.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const runtime = loadRuntimeConfig(process.env);
configureHealth({ timeoutMs: runtime.HEALTH_CHECK_TIMEOUT_MS });
const logger = createLogger({ service: 'analytics', level: runtime.LOG_LEVEL });


setActiveLogger(logger);

async function main(): Promise<void> {
  const config = loadAnalyticsConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  registerHealthCheck('mongo', () => mongoose.connection.readyState === 1);
  const model = createAnalyticsEventModel(eventTtlSeconds(config.ANALYTICS_EVENT_TTL_DAYS));
  await model.init();

  // Ingest and the worker share one command connection; the worker's blocking read gets its own.
  const redis = new Redis(config.REDIS_URL);
  registerHealthCheck('redis', async () => (await redis.ping()) === 'PONG');
  const writer = createStreamWriter(redis, {
    stream: config.STREAM_ANALYTICS,
    maxLen: config.STREAM_ANALYTICS_MAXLEN,
  });
  const worker = await startBulkWorker(
    redis.duplicate(),
    {
      stream: config.STREAM_ANALYTICS,
      group: config.ANALYTICS_CONSUMER_GROUP,
      consumer: config.ANALYTICS_CONSUMER_NAME,
      deadLetterStream: config.STREAM_DEAD_LETTER,
      maxRetries: config.CONSUMER_MAX_RETRIES,
      claimIdleMs: config.CONSUMER_CLAIM_IDLE_MS,
      blockMs: config.ANALYTICS_BULK_BLOCK_MS,
      bulkSize: config.ANALYTICS_BULK_SIZE,
    },
    createMongooseEventRepository(model),
  );

  const predictions = createNextProductsModel();
  const store = createNextProductsStore(model, predictions, NEXT_PRODUCTS_PER_PRODUCT);
  const learnJob = startNextProductsJob(store, {
    intervalMs: config.NEXT_PRODUCTS_JOB_INTERVAL_MS,
    lookbackDays: config.NEXT_PRODUCTS_LOOKBACK_DAYS,
  });
  const predictionService = createPredictionService({
    store,
    catalog: createCatalogClient(config.SERVICE_URL_CATALOG),
    perProduct: NEXT_PRODUCTS_PER_PRODUCT,
    lookbackMs: config.NEXT_PRODUCTS_LOOKBACK_DAYS * DAY_MS,
    cacheTtlMs: config.NEXT_PRODUCTS_CACHE_TTL_MS,
  });

  const app = createApp({
    routers: [
      createAnalyticsRouter(writer, config.ANALYTICS_MAX_BATCH_EVENTS),
      createPredictionRouter({
        predictions: predictionService,
        metrics: createPrefetchMetricsSource(model),
      }),
    ],
    maxBodyBytes: config.ANALYTICS_MAX_BODY_BYTES,
    logger,
  });
  const server = app.listen(config.ANALYTICS_PORT, () => {
    logger.info('analytics service listening', { port: config.ANALYTICS_PORT });
  });

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => {
      learnJob.stop();
      return closeHttpServer(server);
    },
    cleanup: [
      () => worker.stop(),
      () => {
        redis.disconnect();
      },
      () => mongoose.disconnect(),
    ],
  });
}

main().catch((error: unknown) => {
  logger.error('analytics service failed to start', { error });
  process.exitCode = 1;
});
