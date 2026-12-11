import { readFile } from 'node:fs/promises';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createMongooseProductRepository } from '../repository/product.repository.js';
import { seedCatalog } from '../seed/seed-catalog.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';

const app = createApp(createMongooseProductRepository());
let server: MongoMemoryServer;
let knownSku = '';

beforeAll(async () => {
  server = await startTestDatabase();
  const fixtures: unknown = JSON.parse(
    await readFile(new URL('../seed/fixtures/products.json', import.meta.url), 'utf8'),
  );
  if (!Array.isArray(fixtures)) {
    throw new Error('fixture must be an array');
  }
  await seedCatalog(fixtures);
  const first = fixtures[0] as { variants: { sku: string }[] };
  knownSku = first.variants[0]?.sku ?? '';
});

afterAll(async () => {
  await stopTestDatabase(server);
});

describe('variant lookup', () => {
  it('returns the known SKU with its effective price and leaves out unknown SKUs', async () => {
    const response = await request(app)
      .post('/api/catalog/variants/lookup')
      .send({ skus: [knownSku, 'SKU-DOES-NOT-EXIST'] });

    expect(response.status).toBe(200);
    expect(response.body.data.variants).toEqual([
      expect.objectContaining({ sku: knownSku, unitPricePaise: expect.any(Number) }),
    ]);
  });

  it('rejects an empty SKU list', async () => {
    const response = await request(app).post('/api/catalog/variants/lookup').send({ skus: [] });

    expect(response.status).toBe(400);
  });
});
