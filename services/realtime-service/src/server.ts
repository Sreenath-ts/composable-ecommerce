import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRealtimeConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger, setActiveLogger } from '@composable/logger';
import { configureHealth, installShutdown } from '@composable/service-runtime';
import { startRealtimeInstance } from './instance.js';

// Local runs read the root .env; containers have none and receive their env from Compose.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const runtime = loadRuntimeConfig(process.env);
configureHealth({ timeoutMs: runtime.HEALTH_CHECK_TIMEOUT_MS });
const logger = createLogger({ service: 'realtime', level: runtime.LOG_LEVEL });


setActiveLogger(logger);

async function main(): Promise<void> {
  const config = loadRealtimeConfig(process.env);
  const instance = await startRealtimeInstance(config, config.REALTIME_PORT);
  logger.info('realtime service listening', { port: instance.port });

  installShutdown({
    logger,
    timeoutMs: runtime.SHUTDOWN_TIMEOUT_MS,
    stopAccepting: () => instance.close(),
    cleanup: [],
  });
}

main().catch((error: unknown) => {
  logger.error('realtime service failed to start', { error });
  process.exitCode = 1;
});
