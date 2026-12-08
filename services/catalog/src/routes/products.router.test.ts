import { readFile } from 'node:fs/promises';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createMongooseProductRepository } from '../repository/product.repository.js';
import { seedCatalog } from '../seed/seed-catalog.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';

const ENDPOINT = '/api/catalog/products';
const FIXTURE_COUNT = 30;
const DEFAULT_PAGE_SIZE = 10;

interface ProductBody {
  id: string;
  slug: string;
  category: string;
  basePricePaise: number;
}

interface PageBody {
  success: boolean;
  data: { items: ProductBody[]; nextCursor: string | null };
  error: string | null;
}

const app = createApp(createMongooseProductRepository());
let server: MongoMemoryServer;

async function fetchPage(query: string): Promise<PageBody> {
  const response = await request(app).get(`${ENDPOINT}?${query}`);
  return response.body as PageBody;
}

// Walks every page; a duplicate or missing id here means the cursor logic is wrong.
async function collectAllIds(pageSize: number): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  do {
    const cursorQuery = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
    const body = await fetchPage(`limit=${pageSize}${cursorQuery}`);
    ids.push(...body.data.items.map((item) => item.id));
    cursor = body.data.nextCursor;
  } while (cursor !== null);
  return ids;
}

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

describe('GET /api/catalog/products', () => {
  it('returns the first page with a cursor when more products exist', async () => {
    const body = await fetchPage('');

    expect(body.success).toBe(true);
    expect(body.data.items).toHaveLength(DEFAULT_PAGE_SIZE);
    expect(body.data.nextCursor).not.toBeNull();
  });

  it('walks all products with a cursor without duplicates or gaps', async () => {
    const ids = await collectAllIds(7);

    expect(ids).toHaveLength(FIXTURE_COUNT);
    expect(new Set(ids).size).toBe(FIXTURE_COUNT);
  });

  it('filters by category', async () => {
    const body = await fetchPage('category=electronics&limit=100');

    expect(body.data.items).toHaveLength(10);
    expect(body.data.items.every((item) => item.category === 'electronics')).toBe(true);
    expect(body.data.nextCursor).toBeNull();
  });

  it('filters by price range in paise', async () => {
    const body = await fetchPage('minPricePaise=0&maxPricePaise=50000&limit=100');

    expect(body.data.items.length).toBeGreaterThan(0);
    expect(body.data.items.every((item) => item.basePricePaise <= 50000)).toBe(true);
  });

  it('rejects a cursor that was not issued by this service', async () => {
    const response = await request(app).get(`${ENDPOINT}?cursor=bm90LWFuLWlk`);

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid cursor');
  });

  it('rejects a page size above the maximum', async () => {
    const response = await request(app).get(`${ENDPOINT}?limit=101`);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it('rejects an unknown category', async () => {
    const response = await request(app).get(`${ENDPOINT}?category=furniture`);

    expect(response.status).toBe(400);
  });

  it('rejects a minimum price above the maximum', async () => {
    const response = await request(app).get(`${ENDPOINT}?minPricePaise=500&maxPricePaise=100`);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/minPricePaise/);
  });
});

describe('GET /api/catalog/products/:slug', () => {
  it('returns the product for a known slug', async () => {
    const response = await request(app).get(`${ENDPOINT}/slim-denim-jeans`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      slug: 'slim-denim-jeans',
      category: 'apparel',
      basePricePaise: 189900,
    });
    expect(response.body.data).not.toHaveProperty('_id');
  });

  it('returns a 404 envelope for an unknown slug', async () => {
    const response = await request(app).get(`${ENDPOINT}/no-such-product`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ success: false, data: null, error: 'Product not found' });
  });
});
