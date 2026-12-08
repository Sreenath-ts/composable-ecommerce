import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '@composable/config';
import mongoose from 'mongoose';
import { seedCatalog } from './seed-catalog.js';

process.loadEnvFile(fileURLToPath(new URL('../../../../.env', import.meta.url)));

const FIXTURE_PATH = new URL('./fixtures/products.json', import.meta.url);

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const raw: unknown = JSON.parse(await readFile(FIXTURE_PATH, 'utf8'));
  if (!Array.isArray(raw)) {
    throw new Error('products.json must contain a JSON array');
  }

  await mongoose.connect(config.MONGO_URI);
  try {
    const count = await seedCatalog(raw);
    console.info(`seeded ${count} products`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('seed failed', error);
  process.exitCode = 1;
});
