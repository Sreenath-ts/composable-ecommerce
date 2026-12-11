import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OrderModel } from '../models/order.model.js';
import { ProcessedWebhookModel } from '../models/processed-webhook.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createMongooseOrderRepository } from './order.repository.js';

const repository = createMongooseOrderRepository();
// The first start downloads the mongod binary, which can take longer than the default hook timeout.
const MONGO_START_TIMEOUT_MS = 180_000;
let server: MongoMemoryServer;

beforeAll(async () => {
  server = await startTestDatabase();
  await Promise.all([OrderModel.init(), ProcessedWebhookModel.init()]);
}, MONGO_START_TIMEOUT_MS);

afterAll(async () => {
  await stopTestDatabase(server);
});

async function seedOrder(orderId: string) {
  await repository.insertPending({
    orderId,
    userId: 'user-1',
    lines: [{ sku: 'TEE', qty: 1, unitPricePaise: 100, linePaise: 100 }],
    amountPaise: 100,
    currency: 'INR',
    razorpayOrderId: `order_${orderId}`,
    expiresAt: new Date(Date.now() + 60_000),
  });
}

describe('order transitions in MongoDB', () => {
  it('lets only one of two simultaneous payments move a pending order to paid', async () => {
    await seedOrder('ord_race');

    const results = await Promise.all([
      repository.transition('ord_race', ['pending'], 'paid', 'pay_a'),
      repository.transition('ord_race', ['pending'], 'paid', 'pay_b'),
    ]);

    expect(results.filter((result) => result !== null)).toHaveLength(1);
  });

  it('refuses to move a paid order back to failed', async () => {
    await seedOrder('ord_back');
    await repository.transition('ord_back', ['pending'], 'paid', 'pay_c');

    const result = await repository.transition('ord_back', ['pending'], 'failed');

    expect(result).toBeNull();
    expect((await repository.findByOrderId('ord_back'))?.status).toBe('paid');
  });
});

describe('webhook event claims in MongoDB', () => {
  it('accepts an event id once and refuses the second delivery of it', async () => {
    const expiresAt = new Date(Date.now() + 60_000);

    const first = await repository.claimEvent('evt_mongo_1', expiresAt);
    const second = await repository.claimEvent('evt_mongo_1', expiresAt);

    expect(first).toBe(true);
    expect(second).toBe(false);
  });

  it('frees an event id again after release, so a failed attempt can be retried', async () => {
    const expiresAt = new Date(Date.now() + 60_000);
    await repository.claimEvent('evt_mongo_2', expiresAt);

    await repository.releaseEvent('evt_mongo_2');

    expect(await repository.claimEvent('evt_mongo_2', expiresAt)).toBe(true);
  });
});
