import { fileURLToPath } from 'node:url';
import { loadRealtimeConfig, loadRuntimeConfig } from '@composable/config';
import { createLogger, setActiveLogger } from '@composable/logger';
import { installShutdown } from '@composable/service-runtime';
import { startRealtimeInstance } from './instance.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const runtime = loadRuntimeConfig(process.env);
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
