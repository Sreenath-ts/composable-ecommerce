import { fileURLToPath } from 'node:url';
import { loadGatewayConfig } from '@composable/config';
import { Redis } from 'ioredis';
import { createApp } from './app.js';
import { createRedisRateLimitStore } from './rate-limit/redis-store.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

function main(): void {
  const config = loadGatewayConfig(process.env);
  const redis = new Redis(config.REDIS_URL);

  createApp({
    config,
    rateLimitStore: createRedisRateLimitStore(redis),
    analyticsRateLimitStore: createRedisRateLimitStore(redis, 'rl-analytics:'),
  }).listen(config.GATEWAY_PORT, () => {
    console.info(`gateway listening on port ${config.GATEWAY_PORT}`);
  });
}

try {
  main();
} catch (error: unknown) {
  console.error('gateway failed to start', error);
  process.exitCode = 1;
}
