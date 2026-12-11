import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { StockModel } from '../models/stock.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { seedStock } from './seed-stock.js';

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await startTestDatabase();
  await StockModel.init();
});

afterAll(async () => {
  await stopTestDatabase(server);
});

describe('seedStock', () => {
  it('creates one row per SKU with the seed quantity', async () => {
    const created = await seedStock(['SEED-A', 'SEED-B'], 25);

    const rows = await StockModel.find({ sku: { $in: ['SEED-A', 'SEED-B'] } }).lean();
    expect(created).toBe(2);
    expect(rows.map((row) => [row.sku, row.onHand, row.reserved])).toEqual([
      ['SEED-A', 25, 0],
      ['SEED-B', 25, 0],
    ]);
  });

  it('keeps existing stock, including reservations, when run again', async () => {
    await StockModel.updateOne({ sku: 'SEED-A' }, { $set: { onHand: 7, reserved: 3 } });

    const created = await seedStock(['SEED-A', 'SEED-C'], 25);

    const row = await StockModel.findOne({ sku: 'SEED-A' }).lean();
    expect(created).toBe(1);
    expect(row).toMatchObject({ onHand: 7, reserved: 3 });
  });
});
