import { fileURLToPath } from 'node:url';
import { PRODUCT_CATEGORIES } from '@composable/shared-types';
import { loadAnalyticsConfig } from '@composable/config';
import { createCatalogClient } from '../catalog/catalog-client.js';
import { buildSyntheticSessions, seededRandom, type SeedProduct } from './synthetic-sessions.js';

process.loadEnvFile(fileURLToPath(new URL('../../../../.env', import.meta.url)));

// Local development data only. Session ids start with "seed-", so these events can be told apart.
const SEED_SESSIONS = 400;
const SEED_DAYS = 7;
const SEED_VALUE = 20260612;
const MAX_BATCH_EVENTS = 100;

async function main(): Promise<void> {
  const config = loadAnalyticsConfig(process.env);
  const catalog = createCatalogClient(config.SERVICE_URL_CATALOG);

  const products: SeedProduct[] = [];
  for (const category of PRODUCT_CATEGORIES) {
    products.push(...(await catalog.listCategory(category)));
  }

  const events = buildSyntheticSessions(products, {
    sessions: SEED_SESSIONS,
    days: SEED_DAYS,
    now: new Date(),
    random: seededRandom(SEED_VALUE),
  });

  // Sent through the real ingest route, so the stream and the worker are exercised as well.
  const batchSize = Math.min(config.ANALYTICS_MAX_BATCH_EVENTS, MAX_BATCH_EVENTS);
  const url = `http://localhost:${config.ANALYTICS_PORT}/api/analytics/events`;
  for (let start = 0; start < events.length; start += batchSize) {
    const batch = events.slice(start, start + batchSize);
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ events: batch }),
    });
    if (response.status !== 202) {
      throw new Error(`ingest rejected a batch with status ${response.status}`);
    }
  }
  console.info(`sent ${events.length} synthetic events for ${SEED_SESSIONS} sessions`);
}

main().catch((error: unknown) => {
  console.error('analytics seed failed', error);
  process.exitCode = 1;
});
