import { readFile } from 'node:fs/promises';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createMongooseProductRepository } from '../repository/product.repository.js';
import { seedCatalog } from '../seed/seed-catalog.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';

const ENDPOINT = '/api/catalog/products';
const KNOWN_TERM = 'Basmati';
const NO_MATCH_TERM = 'zzqxnomatch';

interface NameBody {
  name: string;
}

interface SearchBody {
  success: boolean;
  data: { items: NameBody[] } | null;
  error: string | null;
}

const app = createApp(createMongooseProductRepository());
let server: MongoMemoryServer;

beforeAll(async () => {
  server = await startTestDatabase();
  const fixtures: unknown = JSON.parse(
    await readFile(new URL('../seed/fixtures/products.json', import.meta.url), 'utf8'),
  );
  if (!Array.isArray(fixtures)) {
    throw new Error('fixture must be an array');
  }
  await seedCatalog(fixtures);
});

afterAll(async () => {
  await stopTestDatabase(server);
});

describe('GET /api/catalog/products?q=', () => {
  it('returns only products whose name matches the search term', async () => {
    const response = await request(app).get(`${ENDPOINT}?q=${KNOWN_TERM}`);
    const body = response.body as SearchBody;

    expect(response.status).toBe(200);
    expect(body.data?.items.length).toBeGreaterThan(0);
    for (const item of body.data?.items ?? []) {
      expect(item.name).toContain(KNOWN_TERM);
    }
  });

  it('returns an empty page when nothing matches', async () => {
    const response = await request(app).get(`${ENDPOINT}?q=${NO_MATCH_TERM}`);
    const body = response.body as SearchBody;

    expect(response.status).toBe(200);
    expect(body.data?.items).toEqual([]);
  });

  it('matches a partial word regardless of case', async () => {
    const response = await request(app).get(`${ENDPOINT}?q=JEA`);
    const body = response.body as SearchBody;

    expect(response.status).toBe(200);
    expect(body.data?.items.map((item) => item.name)).toContain('Slim Denim Jeans');
  });

  it('treats regex characters in the term as plain text', async () => {
    const response = await request(app).get(`${ENDPOINT}?q=${encodeURIComponent('.*')}`);
    const body = response.body as SearchBody;

    expect(response.status).toBe(200);
    expect(body.data?.items).toEqual([]);
  });

  it('rejects a blank search term instead of matching everything', async () => {
    const response = await request(app).get(`${ENDPOINT}?q=%20%20`);

    expect(response.status).toBe(400);
  });
});
