import { fileURLToPath } from 'node:url';
import { loadConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger } from '@composable/logger';
import { closeHttpServer, installShutdown } from '@composable/service-runtime';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createMongooseProductRepository } from './repository/product.repository.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const runtime = loadRuntimeConfig(process.env);
const logger = createLogger({ service: 'catalog', level: runtime.LOG_LEVEL });

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  await mongoose.connect(config.MONGO_URI);

  const server = createApp(createMongooseProductRepository(), logger).listen(
    config.CATALOG_PORT,
    () => {
      logger.info('catalog service listening', { port: config.CATALOG_PORT });
    },
  );

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => closeHttpServer(server),
    cleanup: [() => mongoose.disconnect()],
  });
}

main().catch((error: unknown) => {
  logger.error('catalog service failed to start', { error });
  process.exitCode = 1;
});
