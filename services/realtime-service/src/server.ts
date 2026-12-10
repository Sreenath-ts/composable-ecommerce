import { fileURLToPath } from 'node:url';
import { loadRealtimeConfig } from '@composable/config';
import { startRealtimeInstance } from './instance.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

async function main(): Promise<void> {
  const config = loadRealtimeConfig(process.env);
  const instance = await startRealtimeInstance(config, config.REALTIME_PORT);
  console.info(`realtime service listening on port ${instance.port}`);

  process.once('SIGTERM', () => {
    void instance.close();
  });
}

main().catch((error: unknown) => {
  console.error('realtime service failed to start', error);
  process.exitCode = 1;
});
