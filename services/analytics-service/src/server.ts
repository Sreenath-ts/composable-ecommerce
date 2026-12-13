import { fileURLToPath } from 'node:url';
import { eventTtlSeconds, loadAnalyticsConfig } from '@composable/config';
import { Redis } from 'ioredis';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createStreamWriter } from './ingest/stream-writer.js';
import { createAnalyticsEventModel } from './models/analytics-event.model.js';
import { createMongooseEventRepository } from './repository/event.repository.js';
import { createAnalyticsRouter } from './routes/analytics.router.js';
import { startBulkWorker } from './worker/bulk-worker.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

async function main(): Promise<void> {
  const config = loadAnalyticsConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  const model = createAnalyticsEventModel(eventTtlSeconds(config.ANALYTICS_EVENT_TTL_DAYS));
  await model.init();

  // Ingest and the worker share one command connection; the worker's blocking read gets its own.
  const redis = new Redis(config.REDIS_URL);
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

  const app = createApp({
    router: createAnalyticsRouter(writer, config.ANALYTICS_MAX_BATCH_EVENTS),
    maxBodyBytes: config.ANALYTICS_MAX_BODY_BYTES,
  });
  const server = app.listen(config.ANALYTICS_PORT, () => {
    console.info(`analytics service listening on port ${config.ANALYTICS_PORT}`);
  });

  process.once('SIGTERM', () => {
    server.close();
    void worker.stop().then(async () => {
      redis.disconnect();
      await mongoose.disconnect();
    });
  });
}

main().catch((error: unknown) => {
  console.error('analytics service failed to start', error);
  process.exitCode = 1;
});
