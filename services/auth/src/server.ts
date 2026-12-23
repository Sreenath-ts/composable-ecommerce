import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadAuthConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger } from '@composable/logger';
import {
  closeHttpServer,
  configureHealth,
  installShutdown,
  registerHealthCheck,
} from '@composable/service-runtime';
import mongoose from 'mongoose';
import { createApp } from './app.js';

// Local runs read the root .env; containers have none and receive their env from Compose.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const runtime = loadRuntimeConfig(process.env);
configureHealth({ timeoutMs: runtime.HEALTH_CHECK_TIMEOUT_MS });
const logger = createLogger({ service: 'auth', level: runtime.LOG_LEVEL });



async function main(): Promise<void> {
  const config = loadAuthConfig(process.env);
  await mongoose.connect(config.MONGO_URI);
  registerHealthCheck('mongo', () => mongoose.connection.readyState === 1);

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
