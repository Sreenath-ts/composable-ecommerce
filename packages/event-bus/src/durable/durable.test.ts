import { EVENT_NAMES, type OrderPaidEvent } from '@composable/shared-types';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ConsumerSettings, RouteHandler, StreamRoutes } from '../types.js';
import { startConsumer, type StreamConsumer } from './consume.js';
import { emit } from './emit.js';

// Opt-in: Streams need a real Redis, so these run only when TEST_REDIS_URL is set.
const REDIS_URL = process.env.TEST_REDIS_URL;
const EMIT_OPTIONS = { maxLen: 1000 };
const SAMPLE_ORDER: OrderPaidEvent = {
  orderId: 'o-1',
  userId: 'u-1',
  lines: [{ sku: 'SKU-1', qty: 1 }],
  amountTotal: 49900,
  currency: 'INR',
  occurredAt: '2026-01-01T00:00:00.000Z',
};
const orderSchema: z.ZodType<OrderPaidEvent> = z.object({
  orderId: z.string(),
  userId: z.string(),
  lines: z.array(z.object({ sku: z.string(), qty: z.number() })),
  amountTotal: z.number(),
  currency: z.string(),
  occurredAt: z.string(),
});

describe.skipIf(REDIS_URL === undefined)('durable stream consumer', () => {
  let redis: Redis;
  const prefix = `test:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  const consumers: StreamConsumer[] = [];

  beforeAll(() => {
    redis = new Redis(REDIS_URL ?? '');
  });

  afterAll(async () => {
    await Promise.all(consumers.map((consumer) => consumer.stop()));
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
    redis.disconnect();
  });

  function settingsFor(name: string): ConsumerSettings {
    return {
      stream: `${prefix}:${name}`,
      group: 'inventory',
      consumer: 'inventory-1',
      deadLetterStream: `${prefix}:${name}:dead-letter`,
      maxRetries: 2,
      claimIdleMs: 50,
      blockMs: 50,
    };
  }

  async function start(settings: ConsumerSettings, routes: StreamRoutes): Promise<void> {
    consumers.push(await startConsumer(redis.duplicate(), settings, routes));
  }

  async function pendingCount(settings: ConsumerSettings): Promise<number> {
    const [count] = (await redis.xpending(settings.stream, settings.group)) as [number];
    return count;
  }

  async function deadLetterCount(settings: ConsumerSettings): Promise<number> {
    return redis.xlen(settings.deadLetterStream);
  }

  it('delivers an event emitted before the group existed and acknowledges it', async () => {
    const settings = settingsFor('ack');
    const received: OrderPaidEvent[] = [];
    await emit(redis, settings.stream, EVENT_NAMES.orderPaid, SAMPLE_ORDER, EMIT_OPTIONS);

    await start(settings, {
      [EVENT_NAMES.orderPaid]: route(orderSchema, async (event) => {
        received.push(event);
      }),
    });

    await waitFor(() => received.length === 1);
    expect(received[0]).toEqual(SAMPLE_ORDER);
    await waitFor(async () => (await pendingCount(settings)) === 0);
  });

  it('retries a handler that keeps failing, then moves the entry to the dead-letter stream', async () => {
    const settings = settingsFor('dead-letter');
    let calls = 0;
    await emit(redis, settings.stream, EVENT_NAMES.orderPaid, SAMPLE_ORDER, EMIT_OPTIONS);

    await start(settings, {
      [EVENT_NAMES.orderPaid]: route(orderSchema, async () => {
        calls += 1;
        throw new Error('warehouse unreachable');
      }),
    });

    await waitFor(async () => (await deadLetterCount(settings)) === 1);
    // maxRetries 2 means three attempts in total: the first one plus two retries.
    expect(calls).toBe(3);
    expect(await pendingCount(settings)).toBe(0);

    const [dead] = await redis.xrange(settings.deadLetterStream, '-', '+');
    const fields = toObject(dead?.[1]);
    expect(fields).toMatchObject({
      source: settings.stream,
      attempts: '3',
      reason: 'warehouse unreachable',
    });
  });

  it('reclaims an entry whose first attempt failed and acknowledges the successful retry', async () => {
    const settings = settingsFor('retry');
    let calls = 0;
    await emit(redis, settings.stream, EVENT_NAMES.orderPaid, SAMPLE_ORDER, EMIT_OPTIONS);

    await start(settings, {
      [EVENT_NAMES.orderPaid]: route(orderSchema, async () => {
        calls += 1;
        if (calls === 1) {
          throw new Error('transient');
        }
      }),
    });

    await waitFor(() => calls === 2);
    await waitFor(async () => (await pendingCount(settings)) === 0);
    expect(await deadLetterCount(settings)).toBe(0);
  });

  it('acknowledges entries whose name has no route without calling any handler', async () => {
    const settings = settingsFor('skip');
    let calls = 0;
    await emit(
      redis,
      settings.stream,
      EVENT_NAMES.orderCreated,
      { orderId: 'o-2', lines: [], occurredAt: '2026-01-01T00:00:00.000Z' },
      EMIT_OPTIONS,
    );

    await start(settings, {
      [EVENT_NAMES.orderPaid]: route(orderSchema, async () => {
        calls += 1;
      }),
    });

    await waitFor(async () => (await pendingCount(settings)) === 0);
    expect(calls).toBe(0);
  });
});

// The schema is typed for the event, while the route map is keyed loosely by name, so the cast
// is confined to this helper.
function route<T>(
  schema: z.ZodType<T>,
  handle: (event: T) => Promise<void>,
): RouteHandler<unknown> {
  return {
    schema: schema as z.ZodType<unknown>,
    handle: (event) => handle(event as T),
  };
}

function toObject(fields: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  if (!Array.isArray(fields)) {
    return result;
  }
  for (let index = 0; index + 1 < fields.length; index += 2) {
    result[String(fields[index])] = String(fields[index + 1]);
  }
  return result;
}

async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
