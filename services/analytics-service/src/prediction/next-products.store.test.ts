import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eventTtlSeconds } from '@composable/config';
import { createAnalyticsEventModel } from '../models/analytics-event.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createNextProductsModel } from './next-products.model.js';
import { createNextProductsStore } from './next-products.store.js';

const NOW = new Date('2026-06-10T12:00:00.000Z');
const SINCE = new Date('2026-06-01T00:00:00.000Z');
const PER_PRODUCT = 3;

let server: MongoMemoryServer;

beforeAll(async () => {
  server = await startTestDatabase();
});

afterAll(async () => {
  await stopTestDatabase(server);
});

const events = createAnalyticsEventModel(eventTtlSeconds(90));
const predictions = createNextProductsModel();
const store = createNextProductsStore(events, predictions, PER_PRODUCT);

beforeEach(async () => {
  await events.deleteMany({});
  await predictions.deleteMany({});
});

let counter = 0;
function view(sessionId: string, productId: string, minute: number, occurredAt?: Date) {
  counter += 1;
  return {
    _id: `ev-${counter}`,
    type: 'product_view' as const,
    sessionId,
    productId,
    slug: `slug-${productId}`,
    occurredAt: occurredAt ?? new Date(Date.UTC(2026, 5, 5, 10, minute)),
    receivedAt: NOW,
  };
}

describe('next-products pairing', () => {
  it('pairs each view with the next view in the same session and stores probabilities', async () => {
    // A -> B twice, A -> C once: the probabilities are 2/3 and 1/3.
    await events.insertMany([
      view('s1', 'A', 0),
      view('s1', 'B', 1),
      view('s2', 'A', 0),
      view('s2', 'B', 1),
      view('s3', 'A', 0),
      view('s3', 'C', 1),
    ]);

    await store.rebuild(SINCE, NOW);
    const next = await store.findNext('A');

    expect(next).toEqual([
      { productId: 'B', slug: 'slug-B', p: 2 / 3 },
      { productId: 'C', slug: 'slug-C', p: 1 / 3 },
    ]);
  });

  it('never pairs a product with itself and never pairs across sessions', async () => {
    await events.insertMany([
      view('s1', 'A', 0),
      view('s1', 'A', 1),
      view('s2', 'A', 0),
      view('s3', 'B', 0),
    ]);

    await store.rebuild(SINCE, NOW);

    expect(await store.findNext('A')).toBeNull();
    expect(await store.findNext('B')).toBeNull();
  });

  it('keeps the total over every pair but stores only the top N next products', async () => {
    // B is followed 1 time, C 2 times, D 3 times, E 4 times.
    const docs = ['B', 'C', 'D', 'E'].flatMap((product, index) =>
      Array.from({ length: index + 1 }, (_, round) => [
        view(`s-${product}-${round}`, 'A', 0),
        view(`s-${product}-${round}`, product, 1),
      ]).flat(),
    );
    await events.insertMany(docs);

    await store.rebuild(SINCE, NOW);
    const next = await store.findNext('A');

    expect(next).toHaveLength(PER_PRODUCT);
    expect(next?.map((entry) => entry.productId)).toEqual(['E', 'D', 'C']);
    // Total is 1+2+3+4 = 10, so E's 4 views give 0.4 even though B was dropped from the top N.
    expect(next?.[0]?.p).toBeCloseTo(0.4);
  });

  it('ignores views older than the lookback window', async () => {
    await events.insertMany([
      view('s1', 'A', 0, new Date('2026-05-01T10:00:00.000Z')),
      view('s1', 'B', 1, new Date('2026-05-01T10:01:00.000Z')),
    ]);

    await store.rebuild(SINCE, NOW);

    expect(await store.findNext('A')).toBeNull();
  });

  it('removes predictions that were not refreshed by the latest rebuild', async () => {
    await events.insertMany([view('s1', 'A', 0), view('s1', 'B', 1)]);
    await store.rebuild(SINCE, NOW);

    await events.deleteMany({});
    await store.rebuild(SINCE, new Date('2026-06-11T12:00:00.000Z'));

    expect(await store.findNext('A')).toBeNull();
  });
});
