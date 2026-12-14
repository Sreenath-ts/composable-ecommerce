import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eventTtlSeconds } from '@composable/config';
import { createAnalyticsEventModel } from '../models/analytics-event.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { computePrefetchMetrics } from './prefetch-metrics.js';
import { createPrefetchMetricsSource } from './prefetch-metrics.source.js';

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await startTestDatabase();
});

afterAll(async () => {
  await stopTestDatabase(server);
});

const events = createAnalyticsEventModel(eventTtlSeconds(90));
const source = createPrefetchMetricsSource(events);
const FROM = new Date('2026-06-01T00:00:00.000Z');
const TO = new Date('2026-06-08T00:00:00.000Z');
const IN_RANGE = new Date('2026-06-02T10:00:00.000Z');

let counter = 0;
function event(fields: Record<string, unknown>) {
  counter += 1;
  return {
    _id: `ev-${counter}`,
    sessionId: 's',
    occurredAt: IN_RANGE,
    receivedAt: IN_RANGE,
    ...fields,
  };
}

beforeEach(async () => {
  await events.deleteMany({});
});

describe('prefetch metrics source', () => {
  it('groups prefetches per session and product and computes waste from the same session', async () => {
    await events.insertMany([
      event({ type: 'prefetch_issued', sessionId: 's1', slug: 'tee-b', bytes: 1024 }),
      event({ type: 'prefetch_issued', sessionId: 's1', slug: 'tee-b', bytes: 1024 }),
      event({ type: 'prefetch_issued', sessionId: 's2', slug: 'tee-c', bytes: 2048 }),
      event({ type: 'product_view', sessionId: 's1', slug: 'tee-b', productId: 'B' }),
      event({ type: 'product_view', sessionId: 's2', slug: 'tee-d', productId: 'D', loadMs: 400 }),
      event({ type: 'prefetch_hit', sessionId: 's1', slug: 'tee-b', loadMs: 5 }),
      event({ type: 'prefetch_hit', sessionId: 's1', slug: 'tee-b', loadMs: 3 }),
    ]);

    const input = await source.load(FROM, TO);
    const metrics = computePrefetchMetrics({ from: FROM, to: TO, ...input });

    expect(metrics.prefetchesIssued).toBe(3);
    // s1's two prefetches of tee-b were opened by s1, so only s2's tee-c is wasted.
    expect(metrics.wastedPrefetches).toBe(1);
    expect(metrics.totalPrefetchKb).toBe(4);
    expect(metrics.wastedKb).toBe(2);
    // Two cache reads of tee-b by s1 are one helpful prefetch, not two.
    expect(metrics.prefetchHits).toBe(1);
    expect(metrics.hitRate).toBeCloseTo(1 / 3, 2);
    expect(metrics.avgHitLoadMs).toBe(4);
    expect(metrics.avgMissLoadMs).toBe(400);
  });

  it('ignores events outside the requested range', async () => {
    await events.insertMany([
      event({
        type: 'prefetch_issued',
        slug: 'tee-b',
        bytes: 1024,
        occurredAt: new Date('2026-05-01T00:00:00.000Z'),
      }),
    ]);

    const input = await source.load(FROM, TO);

    expect(input.issued).toEqual([]);
  });
});
