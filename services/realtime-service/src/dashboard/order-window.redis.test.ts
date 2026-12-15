import { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createOrderWindow } from './order-window.js';

// Opt-in: needs a real Redis for the sorted set that every realtime instance shares.
const REDIS_URL = process.env.TEST_REDIS_URL;
const TEST_KEY = 'test:dashboard:orders:paid';
const NOW = Date.parse('2026-06-03T10:00:00.000Z');

describe.skipIf(REDIS_URL === undefined)('order window', () => {
  let redis: Redis;

  beforeAll(() => {
    redis = new Redis(REDIS_URL ?? '');
  });

  afterAll(async () => {
    await redis.del(TEST_KEY);
    redis.disconnect();
  });

  beforeEach(async () => {
    await redis.del(TEST_KEY);
  });

  it('counts orders in the last minute and the last hour', async () => {
    const window = createOrderWindow(redis, TEST_KEY);
    await window.record('ord-1', NOW - 30_000);
    await window.record('ord-2', NOW - 10 * 60_000);

    expect(await window.counts(NOW)).toEqual({ ordersLastMinute: 1, ordersLastHour: 2 });
  });

  it('counts a redelivered order once', async () => {
    const window = createOrderWindow(redis, TEST_KEY);
    await window.record('ord-1', NOW - 5_000);
    await window.record('ord-1', NOW - 5_000);

    expect(await window.counts(NOW)).toEqual({ ordersLastMinute: 1, ordersLastHour: 1 });
  });

  it('drops orders older than an hour from the window', async () => {
    const window = createOrderWindow(redis, TEST_KEY);
    await window.record('ord-old', NOW - 2 * 60 * 60_000);
    await window.record('ord-new', NOW);

    expect(await redis.zcard(TEST_KEY)).toBe(1);
  });
});
