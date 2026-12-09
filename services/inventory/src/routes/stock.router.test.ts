import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ProcessedEventModel } from '../models/processed-event.model.js';
import { StockModel } from '../models/stock.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createStockService, type StockPublisher } from '../services/stock.service.js';

// Route tests check HTTP behaviour; publishing is covered by the service and consumer tests.
const noopPublisher: StockPublisher = {
  publishStockChanged: () => Promise.resolve(),
};

describe('stock routes', () => {
  let server: MongoMemoryServer;
  const app = createApp(createStockService(noopPublisher));

  beforeAll(async () => {
    server = await startTestDatabase();
    await Promise.all([StockModel.init(), ProcessedEventModel.init()]);
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  beforeEach(async () => {
    await StockModel.deleteMany({});
    await StockModel.create({ sku: 'SKU-R', onHand: 3, reserved: 0 });
  });

  it('returns the stock view with available units', async () => {
    const response = await request(app).get('/api/inventory/SKU-R');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { sku: 'SKU-R', onHand: 3, reserved: 0, available: 3 },
      error: null,
    });
  });

  it('returns 404 for an unknown SKU', async () => {
    const response = await request(app).get('/api/inventory/NOPE');

    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Unknown SKU');
  });

  it('reserves units and returns 409 when the request exceeds availability', async () => {
    const ok = await request(app).post('/api/inventory/SKU-R/reserve').send({ qty: 3 });
    const refused = await request(app).post('/api/inventory/SKU-R/reserve').send({ qty: 1 });

    expect(ok.status).toBe(200);
    expect(ok.body.data.available).toBe(0);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('Insufficient stock');
  });

  it('releases reserved units', async () => {
    await request(app).post('/api/inventory/SKU-R/reserve').send({ qty: 2 });

    const response = await request(app).post('/api/inventory/SKU-R/release').send({ qty: 2 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ reserved: 0, available: 3 });
  });

  it('restocks an existing SKU', async () => {
    const response = await request(app).post('/api/inventory/SKU-R/restock').send({ qty: 5 });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ onHand: 8, available: 8 });
  });

  it('rejects a zero or fractional quantity with 400', async () => {
    const zero = await request(app).post('/api/inventory/SKU-R/reserve').send({ qty: 0 });
    const fractional = await request(app).post('/api/inventory/SKU-R/restock').send({ qty: 1.5 });

    expect(zero.status).toBe(400);
    expect(fractional.status).toBe(400);
  });

  it('rejects a malformed JSON body with 400 and a generic message', async () => {
    const response = await request(app)
      .post('/api/inventory/SKU-R/reserve')
      .set('Content-Type', 'application/json')
      .send('{"qty": 1');

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Malformed request');
  });
});
