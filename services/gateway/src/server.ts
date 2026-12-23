import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGatewayConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger } from '@composable/logger';
import {
  closeHttpServer,
  configureHealth,
  installShutdown,
  registerHealthCheck,
} from '@composable/service-runtime';
import { Redis } from 'ioredis';
import { createApp } from './app.js';
import { createRedisRateLimitStore } from './rate-limit/redis-store.js';

// Local runs read the root .env; containers have none and receive their env from Compose.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const runtime = loadRuntimeConfig(process.env);
configureHealth({ timeoutMs: runtime.HEALTH_CHECK_TIMEOUT_MS });
const logger = createLogger({ service: 'gateway', level: runtime.LOG_LEVEL });



function main(): void {
  const config = loadGatewayConfig(process.env);
  const redis = new Redis(config.REDIS_URL);
  registerHealthCheck('redis', async () => (await redis.ping()) === 'PONG');

  const server = createApp({
    config,
    rateLimitStore: createRedisRateLimitStore(redis),
    analyticsRateLimitStore: createRedisRateLimitStore(redis, 'rl-analytics:'),
    logger,
  }).listen(config.GATEWAY_PORT, () => {
    logger.info('gateway listening', { port: config.GATEWAY_PORT });
  });

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => closeHttpServer(server),
    cleanup: [() => redis.disconnect()],
  });
}

try {
  main();
} catch (error: unknown) {
  logger.error('gateway failed to start', { error });
  process.exitCode = 1;
}
