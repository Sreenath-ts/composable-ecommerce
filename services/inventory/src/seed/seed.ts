import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadInventoryConfig } from '@composable/config';
import mongoose from 'mongoose';
import { StockModel } from '../models/stock.model.js';
import { seedStock } from './seed-stock.js';

process.loadEnvFile(fileURLToPath(new URL('../../../../.env', import.meta.url)));

// Dev data only. The SKU list comes from the catalog fixture so the two never drift apart.
const CATALOG_FIXTURE_PATH = new URL(
  '../../../catalog/src/seed/fixtures/products.json',
  import.meta.url,
);
const SEED_ON_HAND = 25;

interface FixtureProduct {
  variants: { sku: string }[];
}

async function readCatalogSkus(): Promise<string[]> {
  const raw: unknown = JSON.parse(await readFile(CATALOG_FIXTURE_PATH, 'utf8'));
  if (!Array.isArray(raw)) {
    throw new Error('catalog products.json must contain a JSON array');
  }
  return (raw as FixtureProduct[]).flatMap((product) =>
    product.variants.map((variant) => variant.sku),
  );
}

async function main(): Promise<void> {
  const config = loadInventoryConfig(process.env);
  const skus = await readCatalogSkus();

  await mongoose.connect(config.MONGO_URI);
  try {
    await StockModel.init();
    const created = await seedStock(skus, SEED_ON_HAND);
    console.info(`stock rows: ${created} created, ${skus.length - created} already present`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('stock seed failed', error);
  process.exitCode = 1;
});
