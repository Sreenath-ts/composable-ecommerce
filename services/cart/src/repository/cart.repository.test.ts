import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CartModel } from '../models/cart.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createMongooseCartRepository } from './cart.repository.js';

describe('mongoose cart repository', () => {
  let server: MongoMemoryServer;
  const repository = createMongooseCartRepository();

  beforeAll(async () => {
    server = await startTestDatabase();
    await CartModel.init();
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  beforeEach(async () => {
    await CartModel.deleteMany({});
  });

  it('returns an empty cart for a user who never wrote one', async () => {
    const saved = await repository.findLines('u-new');

    expect(saved.lines).toEqual([]);
  });

  it('keeps one document per user across repeated writes', async () => {
    await repository.replaceLines('u-1', [{ sku: 'SKU-A', qty: 1 }]);
    await repository.replaceLines('u-1', [{ sku: 'SKU-A', qty: 3 }]);

    const saved = await repository.findLines('u-1');

    expect(saved.lines).toEqual([{ sku: 'SKU-A', qty: 3 }]);
    expect(await CartModel.countDocuments({ userId: 'u-1' })).toBe(1);
  });
});
