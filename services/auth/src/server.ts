import { fileURLToPath } from 'node:url';
import { loadAuthConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger } from '@composable/logger';
import { closeHttpServer, installShutdown } from '@composable/service-runtime';
import mongoose from 'mongoose';
import { createApp } from './app.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const runtime = loadRuntimeConfig(process.env);
const logger = createLogger({ service: 'auth', level: runtime.LOG_LEVEL });

async function main(): Promise<void> {
  const config = loadAuthConfig(process.env);
  await mongoose.connect(config.MONGO_URI);

  const server = createApp(config, logger).listen(config.AUTH_PORT, () => {
    logger.info('auth service listening', { port: config.AUTH_PORT });
  });

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => closeHttpServer(server),
    cleanup: [() => mongoose.disconnect()],
  });
}

main().catch((error: unknown) => {
  logger.error('auth service failed to start', { error });
  process.exitCode = 1;
});
