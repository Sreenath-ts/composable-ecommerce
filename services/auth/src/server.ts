import { fileURLToPath } from 'node:url';
import { loadAuthConfig } from '@composable/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

async function main(): Promise<void> {
  const config = loadAuthConfig(process.env);
  await mongoose.connect(config.MONGO_URI);

  createApp(config).listen(config.AUTH_PORT, () => {
    console.info(`auth service listening on port ${config.AUTH_PORT}`);
  });
}

main().catch((error: unknown) => {
  console.error('auth service failed to start', error);
  process.exitCode = 1;
});
