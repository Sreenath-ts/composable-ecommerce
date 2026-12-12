import { EVENT_NAMES, type OrderPaidEvent } from '@composable/shared-types';
import { emit, type StreamConsumer } from '@composable/event-bus';
import { Redis } from 'ioredis';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ProcessedEventModel } from '../models/processed-event.model.js';
import { StockModel } from '../models/stock.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createStockService } from '../services/stock.service.js';
import { createStockPublisher } from './stock.publisher.js';
import { startOrderPaidConsumer } from './order-paid.consumer.js';

// Opt-in: needs Redis (TEST_REDIS_URL). The Mongo part uses mongodb-memory-server as usual.
const REDIS_URL = process.env.TEST_REDIS_URL;

describe.skipIf(REDIS_URL === undefined)('order.paid consumer', () => {
  let server: MongoMemoryServer;
  let redis: Redis;
  let consumer: StreamConsumer | undefined;
  const prefix = `test:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  const ordersStream = `${prefix}:orders`;
  const stockStream = `${prefix}:stock`;

  beforeAll(async () => {
    server = await startTestDatabase();
    await Promise.all([StockModel.init(), ProcessedEventModel.init()]);
    redis = new Redis(REDIS_URL ?? '');

    await StockModel.create({ sku: 'SKU-E', onHand: 10, reserved: 0 });
    const stock = createStockService(
      createStockPublisher(redis, { stream: stockStream, maxLen: 1000 }),
    );
    consumer = await startOrderPaidConsumer(
      redis.duplicate(),
      {
        stream: ordersStream,
        group: 'inventory',
        consumer: 'inventory-test',
        deadLetterStream: `${prefix}:dead-letter`,
        maxRetries: 2,
        claimIdleMs: 1000,
        blockMs: 50,
      },
      stock,
    );
  });

  afterAll(async () => {
    await consumer?.stop();
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
    redis.disconnect();
    await stopTestDatabase(server);
  });

  it('decrements stock once for an order delivered twice and publishes stock.changed', async () => {
    const order: OrderPaidEvent = {
      orderId: 'o-e2e',
      userId: 'u-1',
      lines: [{ sku: 'SKU-E', qty: 4 }],
      amountTotal: 4000,
      currency: 'INR',
      occurredAt: '2026-01-01T00:00:00.000Z',
    };
    await emit(redis, ordersStream, EVENT_NAMES.orderPaid, order, { maxLen: 1000 });
    await emit(redis, ordersStream, EVENT_NAMES.orderPaid, order, { maxLen: 1000 });

    await waitFor(async () => (await redis.xlen(stockStream)) >= 1);
    await waitFor(
      async () => ((await redis.xpending(ordersStream, 'inventory')) as [number])[0] === 0,
    );

    const record = await StockModel.findOne({ sku: 'SKU-E' }).lean();
    expect(record?.onHand).toBe(6);
    expect(await redis.xlen(stockStream)).toBe(1);
  });
});

async function waitFor(check: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
