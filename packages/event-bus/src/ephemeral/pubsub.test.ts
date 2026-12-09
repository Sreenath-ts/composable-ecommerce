import { EVENT_NAMES, type CartUpdatedEvent } from '@composable/shared-types';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { encodePayload } from '../codec.js';
import { createPubSub, type PubSub } from './pubsub.js';

// Opt-in: Pub/Sub needs a real Redis, so these run only when TEST_REDIS_URL is set.
const REDIS_URL = process.env.TEST_REDIS_URL;
const cartSchema: z.ZodType<CartUpdatedEvent> = z.object({
  userId: z.string(),
  cartId: z.string(),
  itemCount: z.number(),
  subtotal: z.number(),
  occurredAt: z.string(),
});
const CART_EVENT: CartUpdatedEvent = {
  userId: 'u-1',
  cartId: 'c-1',
  itemCount: 2,
  subtotal: 9800,
  occurredAt: '2026-01-01T00:00:00.000Z',
};

describe.skipIf(REDIS_URL === undefined)('pub/sub', () => {
  let redis: Redis;
  let bus: PubSub;

  beforeAll(() => {
    redis = new Redis(REDIS_URL ?? '');
    bus = createPubSub(redis);
  });

  afterAll(() => {
    bus.close();
    redis.disconnect();
  });

  it('delivers a published message to a live subscriber', async () => {
    const received: CartUpdatedEvent[] = [];
    await bus.subscribe(EVENT_NAMES.cartUpdated, cartSchema, (message) => {
      received.push(message);
    });

    await bus.publish(EVENT_NAMES.cartUpdated, CART_EVENT);

    await waitFor(() => received.length === 1);
    expect(received[0]).toEqual(CART_EVENT);
  });

  it('drops a malformed message without stopping later deliveries', async () => {
    const received: CartUpdatedEvent[] = [];
    await bus.subscribe(EVENT_NAMES.cartUpdated, cartSchema, (message) => {
      received.push(message);
    });

    await redis.publish(EVENT_NAMES.cartUpdated, '{"userId": 42');
    await redis.publish(EVENT_NAMES.cartUpdated, encodePayload(CART_EVENT));

    await waitFor(() => received.length === 1);
    expect(received[0]).toEqual(CART_EVENT);
  });
});

async function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
