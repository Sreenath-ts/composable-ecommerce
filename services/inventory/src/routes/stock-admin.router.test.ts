import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StockChangedEvent } from '@composable/shared-types';
import { createApp } from '../app.js';
import { ProcessedEventModel } from '../models/processed-event.model.js';
import { StockModel } from '../models/stock.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createStockService } from '../services/stock.service.js';

describe('stock admin routes', () => {
  let server: MongoMemoryServer;
  const published: StockChangedEvent[] = [];
  const publisher = {
    publishStockChanged: vi.fn((event: StockChangedEvent) => {
      published.push(event);
      return Promise.resolve();
    }),
  };
  const app = createApp(createStockService(publisher));

  beforeAll(async () => {
    server = await startTestDatabase();
    await Promise.all([StockModel.init(), ProcessedEventModel.init()]);
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  beforeEach(async () => {
    published.length = 0;
    await StockModel.deleteMany({});
    await StockModel.create([
      { sku: 'TEE-BLUE-M', onHand: 10, reserved: 2 },
      { sku: 'TEE-BLUE-L', onHand: 4, reserved: 0 },
      { sku: 'CAP-RED', onHand: 7, reserved: 0 },
    ]);
  });

  it('lists stock sorted by SKU with paging metadata', async () => {
    const response = await request(app).get('/api/inventory?limit=2&page=1');

    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(3);
    expect(response.body.data.items.map((item: { sku: string }) => item.sku)).toEqual([
      'CAP-RED',
      'TEE-BLUE-L',
    ]);
    expect(response.body.data.items[0]).toEqual({
      sku: 'CAP-RED',
      onHand: 7,
      reserved: 0,
      available: 7,
    });
  });

  it('filters by SKU text without treating the search as a regex', async () => {
    const response = await request(app).get('/api/inventory?search=tee-blue');
    const literal = await request(app).get('/api/inventory?search=.*');

    expect(response.body.data.total).toBe(2);
    expect(literal.body.data.total).toBe(0);
  });

  it('rejects a page size above the maximum', async () => {
    const response = await request(app).get('/api/inventory?limit=500');

    expect(response.status).toBe(400);
  });

  it('sets on-hand, reports the change as adjusted, and returns the new view', async () => {
    const response = await request(app)
      .put('/api/inventory/TEE-BLUE-L/on-hand')
      .send({ onHand: 9 });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ sku: 'TEE-BLUE-L', onHand: 9, reserved: 0, available: 9 });
    expect(published).toHaveLength(1);
    expect(published[0]).toMatchObject({ sku: 'TEE-BLUE-L', delta: 5, reason: 'adjusted' });
  });

  it('refuses an on-hand value below the units already reserved', async () => {
    const response = await request(app)
      .put('/api/inventory/TEE-BLUE-M/on-hand')
      .send({ onHand: 1 });
    const stored = await StockModel.findOne({ sku: 'TEE-BLUE-M' }).lean();

    expect(response.status).toBe(409);
    expect(stored?.onHand).toBe(10);
    expect(published).toHaveLength(0);
  });

  it('returns 404 when editing an unknown SKU', async () => {
    const response = await request(app).put('/api/inventory/NOPE/on-hand').send({ onHand: 3 });

    expect(response.status).toBe(404);
  });

  it('rejects a negative or fractional on-hand value', async () => {
    const negative = await request(app).put('/api/inventory/CAP-RED/on-hand').send({ onHand: -1 });
    const fractional = await request(app)
      .put('/api/inventory/CAP-RED/on-hand')
      .send({ onHand: 2.5 });

    expect(negative.status).toBe(400);
    expect(fractional.status).toBe(400);
  });
});
