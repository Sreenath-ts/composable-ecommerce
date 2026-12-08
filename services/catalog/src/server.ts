import { fileURLToPath } from 'node:url';
import { loadConfig } from '@composable/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createMongooseProductRepository } from './repository/product.repository.js';

// Node 22 reads the root .env directly; throws if the file is missing, so copy .env.example first.
process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  await mongoose.connect(config.MONGO_URI);

  const app = createApp(createMongooseProductRepository());
  app.listen(config.CATALOG_PORT, () => {
    console.info(`catalog service listening on port ${config.CATALOG_PORT}`);
  });
}

main().catch((error: unknown) => {
  console.error('catalog service failed to start', error);
  process.exitCode = 1;
});
